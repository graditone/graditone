//! Pedal notation layout computation
//!
//! Computes (x, y) positions for pedal-line segments (a continuous line with a
//! down-notch at each press and an up-notch at each release) from pedal spans in
//! the score data. Called per-staff in the layout pipeline after dynamics.
//!
//! Feature: 105-pedal-notation

use std::collections::HashMap;

use crate::layout::types::PedalSegment;

/// Minimum clearance between the lowest below-staff content (ledger lines,
/// below-staff fingerings, dynamics, hairpins) and the pedal line, in staff
/// spaces. Also the offset below the bottom staff line when nothing sits below
/// (FR-007 / SC-005).
const PEDAL_CLEARANCE_SPACES: f32 = 2.0;

/// Compute pedal-line segments for a single staff within one system.
///
/// # Arguments
/// * `score` - The full score JSON value
/// * `staff_number` - 1-based staff number for filtering pedal spans
/// * `tick_start` - Start tick of the current system (inclusive)
/// * `tick_end` - End tick of the current system (exclusive)
/// * `units_per_space` - Logical units per staff space (typically 20.0)
/// * `note_positions` - Tick-to-x mapping from the note positioning pass
/// * `system_end_x` - Right edge x coordinate of the system
/// * `left_margin` - Left margin x coordinate
/// * `below_staff_floor_y` - Lowest y occupied by below-staff content on this
///   staff in this system (ledger lines, below-staff fingerings, dynamics,
///   hairpins); the pedal line is placed below it so it never collides
#[allow(clippy::too_many_arguments)]
pub(crate) fn render_pedal(
    score: &serde_json::Value,
    staff_number: u8,
    tick_start: u32,
    tick_end: u32,
    units_per_space: f32,
    note_positions: &HashMap<u32, f32>,
    system_end_x: f32,
    left_margin: f32,
    below_staff_floor_y: f32,
) -> Vec<PedalSegment> {
    let spans = match score["pedal_spans"].as_array() {
        Some(arr) => arr,
        None => return Vec::new(),
    };

    let y = below_staff_floor_y + PEDAL_CLEARANCE_SPACES * units_per_space;

    let mut segments: Vec<PedalSegment> = Vec::new();

    for span in spans {
        // Only the sustain pedal is drawn as distinct notation (FR-011).
        if span["pedal_type"].as_str() != Some("Sustain") {
            continue;
        }

        let staff = span["staff"].as_u64().unwrap_or(0) as u8;
        if staff != staff_number {
            continue;
        }

        let span_start = span["start_tick"].as_u64().unwrap_or(0) as u32;
        let span_stop = span["stop_tick"].as_u64();
        let unclosed = span_stop.is_none();
        // Unclosed spans are drawn only in the system containing the press.
        let stop_tick = span_stop.unwrap_or(span_start as u64) as u32;

        // Skip spans that do not intersect this system.
        let intersects = if unclosed {
            span_start >= tick_start && span_start < tick_end
        } else {
            stop_tick > tick_start && span_start < tick_end
        };
        if !intersects {
            continue;
        }

        let spans_system_start = span_start < tick_start;
        let spans_system_end = !unclosed && stop_tick > tick_end;

        // x_start: left margin for a continuation, else the press position.
        let x_start = if spans_system_start {
            left_margin
        } else {
            match find_x_for_tick(span_start, note_positions) {
                Some(x) => x,
                None => continue,
            }
        };

        // x_end: system end when the span continues or is unclosed, else the
        // release position (exactly at the releasing note, so the release mark
        // sits before the next measure's press rather than overlapping it).
        let x_end = if unclosed || spans_system_end {
            system_end_x
        } else {
            match find_x_for_tick(stop_tick, note_positions) {
                Some(x) => x,
                None => system_end_x,
            }
        };

        if x_start >= x_end {
            continue;
        }

        segments.push(PedalSegment {
            x_start,
            x_end,
            y,
            start_notch: !spans_system_start,
            end_notch: !unclosed && !spans_system_end,
            continues_left: spans_system_start,
            continues_right: spans_system_end,
        });
    }

    // Sort by ascending x_start (contract requirement).
    segments.sort_by(|a, b| {
        a.x_start
            .partial_cmp(&b.x_start)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    segments
}

/// Find the x coordinate for a given tick using floor-scan (largest tick <= target).
fn find_x_for_tick(tick: u32, note_positions: &HashMap<u32, f32>) -> Option<f32> {
    if let Some(&x) = note_positions.get(&tick) {
        return Some(x);
    }

    let mut best: Option<(u32, f32)> = None;
    for (&t, &x) in note_positions.iter() {
        if t <= tick {
            match best {
                Some((best_t, _)) if t > best_t => best = Some((t, x)),
                None => best = Some((t, x)),
                _ => {}
            }
        }
    }
    best.map(|(_, x)| x)
}
