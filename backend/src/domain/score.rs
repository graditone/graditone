use crate::domain::{
    difficulty::DifficultyRating,
    errors::DomainError,
    events::{
        dynamics::{DynamicMarking, GradualDynamic},
        global::GlobalStructuralEvent,
        pedal::{PedalMarking, PedalSpan},
        tempo::TempoEvent,
        time_signature::TimeSignatureEvent,
    },
    ids::ScoreId,
    instrument::Instrument,
    phrases::PhraseRegion,
    repeat::{RepeatBarline, VoltaBracket},
    value_objects::{BPM, Tick},
};
use serde::{Deserialize, Serialize};

/// Octave-shift region (8va, 8vb, 15ma, etc.) for display transposition
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OctaveShiftRegion {
    /// Start tick (inclusive)
    pub start_tick: u32,
    /// End tick (exclusive)
    pub end_tick: u32,
    /// Semitones to shift display pitch: -12 for 8va, +12 for 8vb, -24 for 15ma
    pub display_shift: i8,
    /// Staff index (0-based) within the instrument
    pub staff_index: usize,
}

/// Score is the aggregate root containing all musical elements
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Score {
    pub id: ScoreId,
    pub global_structural_events: Vec<GlobalStructuralEvent>,
    pub instruments: Vec<Instrument>,
    /// Repeat barlines parsed from the score source (Feature 041)
    #[serde(default)]
    pub repeat_barlines: Vec<RepeatBarline>,
    /// Volta brackets (first/second endings) parsed from the score source (Feature 047)
    #[serde(default)]
    pub volta_brackets: Vec<VoltaBracket>,
    /// Duration of pickup/anacrusis measure in ticks (0 = no pickup)
    #[serde(default)]
    pub pickup_ticks: u32,
    /// Actual cumulative tick at the end of each measure, computed from content.
    /// Used for shortened measures (e.g. first endings with pickup).
    /// Empty = fall back to formula-based calculation.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub measure_end_ticks: Vec<u32>,
    /// Octave-shift regions (8va/8vb brackets) per staff
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub octave_shift_regions: Vec<OctaveShiftRegion>,
    /// Computed difficulty rating based on note density (Feature 055)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub difficulty_rating: Option<DifficultyRating>,
    /// Detected phrase regions per instrument (Feature 062)
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub phrases: Vec<PhraseRegion>,
    /// Dynamic markings extracted from MusicXML (Feature 063)
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub dynamics: Vec<DynamicMarking>,
    /// Gradual dynamics (crescendo/diminuendo) from MusicXML (Feature 063)
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub gradual_dynamics: Vec<GradualDynamic>,
    /// Raw pedal instructions extracted from MusicXML (Feature 105)
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub pedal_markings: Vec<PedalMarking>,
    /// Resolved pedal press→release ranges (Feature 105)
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub pedal_spans: Vec<PedalSpan>,
}

impl Score {
    /// Create a new score with default tempo (120 BPM) and time signature (4/4) at tick 0
    pub fn new() -> Self {
        let mut score = Self {
            id: ScoreId::new(),
            global_structural_events: Vec::new(),
            instruments: Vec::new(),
            repeat_barlines: Vec::new(),
            volta_brackets: Vec::new(),
            pickup_ticks: 0,
            measure_end_ticks: Vec::new(),
            octave_shift_regions: Vec::new(),
            difficulty_rating: None,
            phrases: Vec::new(),
            dynamics: Vec::new(),
            gradual_dynamics: Vec::new(),
            pedal_markings: Vec::new(),
            pedal_spans: Vec::new(),
        };

        // Add default tempo (120 BPM) at tick 0
        let tempo_event = TempoEvent::new(Tick::new(0), BPM::new(120).unwrap());
        score
            .global_structural_events
            .push(GlobalStructuralEvent::Tempo(tempo_event));

        // Add default time signature (4/4) at tick 0
        let time_sig_event = TimeSignatureEvent::new(Tick::new(0), 4, 4);
        score
            .global_structural_events
            .push(GlobalStructuralEvent::TimeSignature(time_sig_event));

        score
    }

    /// Add a tempo event with duplicate tick validation
    pub fn add_tempo_event(&mut self, event: TempoEvent) -> Result<(), DomainError> {
        // Check for duplicate tempo event at the same tick
        for existing_event in &self.global_structural_events {
            if let GlobalStructuralEvent::Tempo(existing_tempo) = existing_event {
                if existing_tempo.tick == event.tick {
                    return Err(DomainError::DuplicateError(format!(
                        "Tempo event already exists at tick {}",
                        event.tick.value()
                    )));
                }
            }
        }

        self.global_structural_events
            .push(GlobalStructuralEvent::Tempo(event));
        Ok(())
    }

    /// Add a time signature event with duplicate tick validation
    pub fn add_time_signature_event(
        &mut self,
        event: TimeSignatureEvent,
    ) -> Result<(), DomainError> {
        // Check for duplicate time signature event at the same tick
        for existing_event in &self.global_structural_events {
            if let GlobalStructuralEvent::TimeSignature(existing_time_sig) = existing_event {
                if existing_time_sig.tick == event.tick {
                    return Err(DomainError::DuplicateError(format!(
                        "Time signature event already exists at tick {}",
                        event.tick.value()
                    )));
                }
            }
        }

        self.global_structural_events
            .push(GlobalStructuralEvent::TimeSignature(event));
        Ok(())
    }

    /// Add an instrument to the score
    pub fn add_instrument(&mut self, instrument: Instrument) {
        self.instruments.push(instrument);
    }

    /// Remove a tempo event at a specific tick
    pub fn remove_tempo_event(&mut self, tick: Tick) -> Result<(), DomainError> {
        if tick == Tick::new(0) {
            return Err(DomainError::ConstraintViolation(
                "Cannot delete required tempo event at tick 0".to_string(),
            ));
        }

        let len_before = self.global_structural_events.len();
        self.global_structural_events
            .retain(|e| !matches!(e, GlobalStructuralEvent::Tempo(te) if te.tick == tick));

        if self.global_structural_events.len() == len_before {
            return Err(DomainError::NotFound(format!(
                "Tempo event not found at tick {}",
                tick.value()
            )));
        }

        Ok(())
    }

    /// Remove a time signature event at a specific tick
    pub fn remove_time_signature_event(&mut self, tick: Tick) -> Result<(), DomainError> {
        if tick == Tick::new(0) {
            return Err(DomainError::ConstraintViolation(
                "Cannot delete required time signature event at tick 0".to_string(),
            ));
        }

        let len_before = self.global_structural_events.len();
        self.global_structural_events
            .retain(|e| !matches!(e, GlobalStructuralEvent::TimeSignature(te) if te.tick == tick));

        if self.global_structural_events.len() == len_before {
            return Err(DomainError::NotFound(format!(
                "Time signature event not found at tick {}",
                tick.value()
            )));
        }

        Ok(())
    }

    /// Query structural events within a tick range
    pub fn query_structural_events_in_range(
        &self,
        start_tick: Tick,
        end_tick: Tick,
    ) -> Vec<&GlobalStructuralEvent> {
        self.global_structural_events
            .iter()
            .filter(|e| {
                let event_tick = match e {
                    GlobalStructuralEvent::Tempo(te) => te.tick,
                    GlobalStructuralEvent::TimeSignature(te) => te.tick,
                };
                event_tick >= start_tick && event_tick <= end_tick
            })
            .collect()
    }

    /// Get the active tempo at a specific tick
    pub fn get_tempo_at(&self, tick: Tick) -> Option<&TempoEvent> {
        self.global_structural_events
            .iter()
            .filter_map(|e| match e {
                GlobalStructuralEvent::Tempo(te) if te.tick <= tick => Some(te),
                _ => None,
            })
            .max_by_key(|te| te.tick)
    }

    /// Get the active time signature at a specific tick
    pub fn get_time_signature_at(&self, tick: Tick) -> Option<&TimeSignatureEvent> {
        self.global_structural_events
            .iter()
            .filter_map(|e| match e {
                GlobalStructuralEvent::TimeSignature(te) if te.tick <= tick => Some(te),
                _ => None,
            })
            .max_by_key(|te| te.tick)
    }
}

impl Default for Score {
    fn default() -> Self {
        Self::new()
    }
}
