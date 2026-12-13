//! Tests for pedal parsing and span resolution (Feature 105)
//!
//! Constitution V: these tests are written to verify the importer behaviour.
//!
//! T012: static press/release → one PedalSpan (stop_tick = Some)
//! T019: change → two adjacent spans; continue keeps a span open; unclosed press;
//!       stray stop ignored
//! T029: non-sustain pedal types are imported (marked with their PedalType)

use musicore_backend::domain::events::pedal::{PedalKind, PedalType};
use musicore_backend::domain::importers::musicxml::{
    ImportContext, MusicXMLConverter, MusicXMLParser,
};

/// Fixture file (also used for manual validation per quickstart.md).
const FIXTURE: &str = include_str!("../../tests/fixtures/musicxml/pedal_sustain.musicxml");

/// Helper: parse inline MusicXML and return a Score
fn parse_score(xml: &str) -> musicore_backend::domain::score::Score {
    let mut ctx = ImportContext::new();
    let doc = MusicXMLParser::parse(xml, &mut ctx).expect("parse");
    MusicXMLConverter::convert(doc, &mut ctx).expect("convert")
}

/// Minimal MusicXML wrapper for a single-part, single-staff score
fn wrap_musicxml(measures_xml: &str) -> String {
    format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="3.1">
  <part-list>
    <score-part id="P1">
      <part-name>Piano</part-name>
    </score-part>
  </part-list>
  <part id="P1">
    {measures_xml}
  </part>
</score-partwise>"#
    )
}

// ---------------------------------------------------------------------------
// T012: press/release → one resolved span
// ---------------------------------------------------------------------------

#[test]
fn test_pedal_start_stop_produces_one_span() {
    let measures = r#"
    <measure number="1">
      <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <direction placement="below">
        <direction-type><pedal type="start" line="yes"/></direction-type>
      </direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>
    <measure number="2">
      <note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>
    <measure number="3">
      <direction placement="below">
        <direction-type><pedal type="stop"/></direction-type>
      </direction>
      <note><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>"#;

    let score = parse_score(&wrap_musicxml(measures));

    assert_eq!(score.pedal_markings.len(), 2, "start + stop = 2 markings");
    assert_eq!(
        score.pedal_spans.len(),
        1,
        "expected exactly one resolved span"
    );

    let span = &score.pedal_spans[0];
    assert_eq!(
        span.pedal_type,
        PedalType::Sustain,
        "default type is Sustain"
    );
    assert_eq!(span.start_tick.value(), 0, "press at tick 0");
    assert_eq!(span.stop_tick, Some(7680), "release at measure 3 start");
    assert!(
        span.stop_tick.unwrap() > span.start_tick.value(),
        "stop_tick must be greater than start_tick"
    );
    assert_eq!(span.staff, 1, "staff 1 by default");
}

// ---------------------------------------------------------------------------
// T019a: change (retake) → two adjacent spans
// ---------------------------------------------------------------------------

#[test]
fn test_pedal_change_produces_two_adjacent_spans() {
    let measures = r#"
    <measure number="1">
      <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <direction placement="below">
        <direction-type><pedal type="start" line="yes"/></direction-type>
      </direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>
    <measure number="2">
      <direction placement="below">
        <direction-type><pedal type="change"/></direction-type>
      </direction>
      <note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>
    <measure number="3">
      <direction placement="below">
        <direction-type><pedal type="stop"/></direction-type>
      </direction>
      <note><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>"#;

    let score = parse_score(&wrap_musicxml(measures));

    assert_eq!(
        score.pedal_spans.len(),
        2,
        "change closes + reopens: 2 spans"
    );
    assert_eq!(score.pedal_spans[0].start_tick.value(), 0);
    assert_eq!(score.pedal_spans[0].stop_tick, Some(3840));
    assert_eq!(score.pedal_spans[1].start_tick.value(), 3840);
    assert_eq!(score.pedal_spans[1].stop_tick, Some(7680));
}

// ---------------------------------------------------------------------------
// T019b: continue keeps the span open (no new span)
// ---------------------------------------------------------------------------

#[test]
fn test_pedal_continue_keeps_span_open() {
    let measures = r#"
    <measure number="1">
      <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <direction placement="below">
        <direction-type><pedal type="start" line="yes"/></direction-type>
      </direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>
    <measure number="2">
      <direction placement="below">
        <direction-type><pedal type="continue" line="yes"/></direction-type>
      </direction>
      <note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>
    <measure number="3">
      <direction placement="below">
        <direction-type><pedal type="stop"/></direction-type>
      </direction>
      <note><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>"#;

    let score = parse_score(&wrap_musicxml(measures));

    assert_eq!(
        score.pedal_spans.len(),
        1,
        "continue must not open a new span"
    );
    assert_eq!(score.pedal_spans[0].start_tick.value(), 0);
    assert_eq!(score.pedal_spans[0].stop_tick, Some(7680));
}

// ---------------------------------------------------------------------------
// T019c: unclosed press → stop_tick = None
// ---------------------------------------------------------------------------

#[test]
fn test_pedal_unclosed_press_has_no_stop() {
    let measures = r#"
    <measure number="1">
      <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <direction placement="below">
        <direction-type><pedal type="start" line="yes"/></direction-type>
      </direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>"#;

    let score = parse_score(&wrap_musicxml(measures));

    assert_eq!(score.pedal_spans.len(), 1, "unclosed span still emitted");
    assert_eq!(score.pedal_spans[0].stop_tick, None, "no release was found");
    assert!(score.pedal_spans[0].is_unclosed());
}

// ---------------------------------------------------------------------------
// T019d: stray stop with no open span is ignored
// ---------------------------------------------------------------------------

#[test]
fn test_stray_pedal_stop_is_ignored() {
    let measures = r#"
    <measure number="1">
      <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <direction placement="below">
        <direction-type><pedal type="stop"/></direction-type>
      </direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>"#;

    let score = parse_score(&wrap_musicxml(measures));

    assert_eq!(score.pedal_markings.len(), 1, "the stop is still a marking");
    assert!(
        score.pedal_spans.is_empty(),
        "a stray stop produces no span"
    );
}

// ---------------------------------------------------------------------------
// T029a: non-sustain pedal types are imported with their PedalType
// ---------------------------------------------------------------------------

#[test]
fn test_non_sustain_pedal_types_are_imported() {
    let measures = r#"
    <measure number="1">
      <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <direction placement="below">
        <direction-type><pedal type="start">sostenuto</pedal></direction-type>
      </direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>
    <measure number="2">
      <direction placement="below">
        <direction-type><pedal type="stop">sostenuto</pedal></direction-type>
      </direction>
      <note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>"#;

    let score = parse_score(&wrap_musicxml(measures));

    assert_eq!(score.pedal_markings.len(), 2, "start + stop");
    assert_eq!(
        score.pedal_markings[0].kind,
        PedalKind::Start,
        "first marking is a start"
    );
    assert_eq!(
        score.pedal_markings[0].pedal_type,
        PedalType::Sostenuto,
        "sostenuto is recognised"
    );
    assert_eq!(score.pedal_spans.len(), 1, "the span is still resolved");
    assert_eq!(score.pedal_spans[0].pedal_type, PedalType::Sostenuto);
}

// ---------------------------------------------------------------------------
// T011/T012: fixture file parses into markings + spans
// ---------------------------------------------------------------------------

#[test]
fn test_fixture_file_parses() {
    let score = parse_score(FIXTURE);

    // starts at m1, m4, m7 (3); stops at m3, m6, m9 (3); continue at m5 (1); change at m8 (1)
    assert_eq!(
        score.pedal_markings.len(),
        8,
        "8 pedal markings in the fixture"
    );
    // spans: 0→7680, 11520→19200, 23040→26880 (change), 26880→30720
    assert_eq!(
        score.pedal_spans.len(),
        4,
        "4 resolved spans in the fixture"
    );

    assert_eq!(score.pedal_spans[0].start_tick.value(), 0);
    assert_eq!(score.pedal_spans[0].stop_tick, Some(7680));
    assert_eq!(score.pedal_spans[1].start_tick.value(), 11520);
    assert_eq!(score.pedal_spans[1].stop_tick, Some(19200));
    assert_eq!(score.pedal_spans[2].start_tick.value(), 23040);
    assert_eq!(score.pedal_spans[2].stop_tick, Some(26880));
    assert_eq!(score.pedal_spans[3].start_tick.value(), 26880);
    assert_eq!(score.pedal_spans[3].stop_tick, Some(30720));
}
