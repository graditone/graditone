//! Pedal marking and pedal span domain types.
//!
//! Feature: 105-pedal-notation
//! Models pedal instructions (sustain / sostenuto / soft) extracted from
//! MusicXML scores, and the resolved press→release ranges used for score
//! display. Mirrors the structure of `events::dynamics` (Feature 063).

use crate::domain::value_objects::Tick;
use serde::{Deserialize, Serialize};

/// The kind of a single MusicXML pedal instruction.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum PedalKind {
    /// Pedal press (MusicXML `type="start"`).
    Start,
    /// Pedal release (MusicXML `type="stop"`).
    Stop,
    /// Retake: release + immediate press at the same tick (MusicXML `type="change"`).
    Change,
    /// Line continues without a new press (MusicXML `type="continue"`).
    Continue,
}

impl PedalKind {
    /// Maps a MusicXML pedal `type` attribute to a domain kind.
    /// Returns `None` for unrecognised values.
    pub fn from_musicxml(name: &str) -> Option<Self> {
        match name {
            "start" => Some(PedalKind::Start),
            "stop" => Some(PedalKind::Stop),
            "change" => Some(PedalKind::Change),
            "continue" => Some(PedalKind::Continue),
            _ => None,
        }
    }
}

/// The physical pedal addressed by an instruction.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum PedalType {
    /// Right pedal (MusicXML default, `sustain`).
    Sustain,
    /// Middle pedal (MusicXML `sostenuto`) — recognised but not drawn distinctly.
    Sostenuto,
    /// Left pedal (MusicXML `soft` / `una corda`) — recognised but not drawn distinctly.
    Soft,
}

impl PedalType {
    /// Maps a MusicXML pedal type attribute to a domain value.
    /// An absent/empty attribute (or an unrecognised value) defaults to `Sustain`.
    pub fn from_musicxml(name: &str) -> Self {
        match name {
            "sostenuto" => PedalType::Sostenuto,
            "soft" | "una corda" => PedalType::Soft,
            _ => PedalType::Sustain,
        }
    }
}

/// A single pedal instruction at a tick position on a staff (raw, un-resolved).
///
/// This is the faithful record imported from MusicXML; it is preserved on the
/// score so pedal-driven playback can consume it in a later feature (FR-012).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PedalMarking {
    /// Start / Stop / Change / Continue.
    pub kind: PedalKind,
    /// Sustain (default), Sostenuto, Soft.
    pub pedal_type: PedalType,
    /// Absolute tick position of the event (960 PPQ).
    pub tick: Tick,
    /// 1-based staff number within the instrument.
    pub staff: u8,
    /// MusicXML pedal `number` (used to match start/stop pairs).
    pub number: u8,
}

impl PedalMarking {
    pub fn new(kind: PedalKind, pedal_type: PedalType, tick: Tick, staff: u8, number: u8) -> Self {
        Self {
            kind,
            pedal_type,
            tick,
            staff,
            number,
        }
    }
}

/// A resolved press→release pedal range on a staff.
///
/// The visual unit for the pedal line: a span that crosses a system line break
/// is split into per-system segments by the layout engine.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PedalSpan {
    /// Pedal kind for the span (only `Sustain` is drawn — FR-011).
    pub pedal_type: PedalType,
    /// Tick where the pedal is pressed.
    pub start_tick: Tick,
    /// Tick where the pedal is released; `None` = unclosed (no matching release).
    pub stop_tick: Option<u32>,
    /// 1-based staff number within the instrument.
    pub staff: u8,
    /// Matching `number` (carried for diagnostics/playback).
    pub number: u8,
}

impl PedalSpan {
    pub fn new(
        pedal_type: PedalType,
        start_tick: Tick,
        stop_tick: Option<u32>,
        staff: u8,
        number: u8,
    ) -> Self {
        Self {
            pedal_type,
            start_tick,
            stop_tick,
            staff,
            number,
        }
    }

    /// True when no matching release was found before the end of the score.
    pub fn is_unclosed(&self) -> bool {
        self.stop_tick.is_none()
    }
}
