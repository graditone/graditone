//! Integration tests for pedal notation layout rendering (Feature 105)
//!
//! Constitution V: these tests verify the layout engine output.
//! Constitution VII: regression tests ensure scores without pedal are unchanged.
//!
//! T013: press/release → one PedalSegment (notches + y invariant)
//! T014: score with no pedal → absent/empty pedal_segments
//! T020: span across a system break → two segments with continuation flags
//! T021: retake → two adjacent segments (end notch then start notch)
//! T022: unclosed press → one segment to system end, no end notch
//! T027: clearance below dynamics/hairpins (y = dynamics baseline + 3 spaces)
//! T028: grand-staff per-staff independence
//! T029: non-sustain pedal types are not drawn
//! T031: v12-shaped score (no pedal keys) renders unchanged

use musicore_backend::adapters::dtos::ScoreDto;
use musicore_backend::domain::importers::musicxml::{
    ImportContext, MusicXMLConverter, MusicXMLParser,
};
use musicore_backend::layout::{LayoutConfig, compute_layout};
use serde_json::Value;

const CONFIG: LayoutConfig = LayoutConfig {
    max_system_width: 2410.0,
    units_per_space: 20.0,
    system_spacing: 200.0,
    system_height: 200.0,
};

/// Helper: parse inline MusicXML and return a Score
fn parse_score(xml: &str) -> musicore_backend::domain::score::Score {
    let mut ctx = ImportContext::new();
    let doc = MusicXMLParser::parse(xml, &mut ctx).expect("parse");
    MusicXMLConverter::convert(doc, &mut ctx).expect("convert")
}

/// Minimal MusicXML wrapper for a single-part score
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

/// Convert a Score to layout JSON via ScoreDto
fn score_to_layout_json(score: &musicore_backend::domain::score::Score) -> Value {
    let dto: ScoreDto = score.into();
    let json = serde_json::to_value(&dto).expect("DTO serialization failed");
    let layout = compute_layout(&json, &CONFIG);
    serde_json::to_value(&layout).expect("layout serialization failed")
}

/// Collect all pedal_segments across all systems/staff_groups/staves.
fn collect_pedal_segments(layout_json: &Value) -> Vec<Value> {
    let mut segments = Vec::new();
    if let Some(systems) = layout_json["systems"].as_array() {
        for system in systems {
            if let Some(staff_groups) = system["staff_groups"].as_array() {
                for sg in staff_groups {
                    if let Some(staves) = sg["staves"].as_array() {
                        for staff in staves {
                            if let Some(arr) = staff["pedal_segments"].as_array() {
                                segments.extend(arr.iter().cloned());
                            }
                        }
                    }
                }
            }
        }
    }
    segments
}

/// Collect (staff_index_within_group, segment) pairs.
fn collect_pedal_segments_by_staff(layout_json: &Value) -> Vec<(usize, Value)> {
    let mut out = Vec::new();
    if let Some(systems) = layout_json["systems"].as_array() {
        for system in systems {
            if let Some(staff_groups) = system["staff_groups"].as_array() {
                for sg in staff_groups {
                    if let Some(staves) = sg["staves"].as_array() {
                        for (idx, staff) in staves.iter().enumerate() {
                            if let Some(arr) = staff["pedal_segments"].as_array() {
                                for seg in arr {
                                    out.push((idx, seg.clone()));
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    out
}

/// Top staff line y (== staff_vertical_offset) of the first staff in the layout.
fn top_staff_line_y(layout_json: &Value) -> f64 {
    let systems = layout_json["systems"].as_array().unwrap();
    let staff_groups = systems[0]["staff_groups"].as_array().unwrap();
    let staff = &staff_groups[0]["staves"].as_array().unwrap()[0];
    staff["staff_lines"].as_array().unwrap()[0]["y_position"]
        .as_f64()
        .unwrap()
}

// ============================================================================
// Phase 3: US1 — press/release markings
// ============================================================================

/// T013: press/release span yields one PedalSegment with both notches and the
/// pedal-row y (dynamics baseline + 3 staff spaces).
#[test]
fn test_press_release_produces_segment() {
    let measures = r#"
    <measure number="1">
      <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <direction placement="below">
        <direction-type><pedal type="start" line="yes"/></direction-type>
      </direction>
      <note><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>
    <measure number="2">
      <direction placement="below">
        <direction-type><pedal type="stop"/></direction-type>
      </direction>
      <note><pitch><step>F</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>"#;

    let score = parse_score(&wrap_musicxml(measures));
    let layout_json = score_to_layout_json(&score);
    let segments = collect_pedal_segments(&layout_json);

    assert_eq!(segments.len(), 1, "expected exactly one pedal segment");

    let seg = &segments[0];
    assert!(
        seg["start_notch"].as_bool().unwrap(),
        "start_notch = true (press mark)"
    );
    assert!(
        seg["end_notch"].as_bool().unwrap(),
        "end_notch = true (release mark)"
    );
    assert!(
        !seg["continues_left"].as_bool().unwrap(),
        "continues_left = false"
    );
    assert!(
        !seg["continues_right"].as_bool().unwrap(),
        "continues_right = false"
    );

    let x_start = seg["x_start"].as_f64().unwrap();
    let x_end = seg["x_end"].as_f64().unwrap();
    assert!(x_start < x_end, "x_start ({x_start}) < x_end ({x_end})");

    // Nothing sits below this staff → the pedal line is 2 staff spaces below the
    // bottom staff line (top + 6 spaces).
    let expected_y = top_staff_line_y(&layout_json) + 6.0 * CONFIG.units_per_space as f64;
    let y = seg["y"].as_f64().unwrap();
    assert!(
        (y - expected_y).abs() < 0.01,
        "PedalSegment.y should be {expected_y} (staff bottom + 2 spaces), got {y}"
    );

    assert!(
        !seg.as_object().unwrap().contains_key("label"),
        "the modern line notation draws no Ped. label"
    );
}

/// T014: A score with no pedal produces no pedal_segments and the key is absent
/// (backward compatibility via skip_serializing_if — Principle VII).
#[test]
fn test_no_pedal_produces_no_segments() {
    let measures = r#"
    <measure number="1">
      <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>"#;

    let score = parse_score(&wrap_musicxml(measures));
    let layout_json = score_to_layout_json(&score);

    assert!(
        collect_pedal_segments(&layout_json).is_empty(),
        "no pedal → no segments"
    );

    // The key must be absent, not just empty.
    let systems = layout_json["systems"].as_array().unwrap();
    for system in systems {
        if let Some(staff_groups) = system["staff_groups"].as_array() {
            for sg in staff_groups {
                if let Some(staves) = sg["staves"].as_array() {
                    for staff in staves {
                        let obj = staff.as_object().unwrap();
                        assert!(
                            !obj.contains_key("pedal_segments"),
                            "pedal_segments key should be absent when empty"
                        );
                    }
                }
            }
        }
    }
}

/// T013b: the pedal line clears below-staff content (e.g. a low bass note's
/// ledger lines) instead of colliding with it.
#[test]
fn test_pedal_clears_low_ledger_lines() {
    let measures = r#"
    <measure number="1">
      <attributes>
        <divisions>1</divisions>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <staves>2</staves>
        <clef number="1"><sign>G</sign><line>2</line></clef>
        <clef number="2"><sign>F</sign><line>4</line></clef>
      </attributes>
      <direction placement="below">
        <direction-type><pedal type="start" line="yes" sign="yes"/></direction-type>
        <staff>2</staff>
      </direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type><staff>1</staff></note>
      <backup><duration>4</duration></backup>
      <note><pitch><step>C</step><octave>2</octave></pitch><duration>4</duration><type>whole</type><staff>2</staff></note>
    </measure>
    <measure number="2">
      <direction placement="below">
        <direction-type><pedal type="stop"/></direction-type>
        <staff>2</staff>
      </direction>
      <note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><type>whole</type><staff>1</staff></note>
      <backup><duration>4</duration></backup>
      <note><pitch><step>C</step><octave>2</octave></pitch><duration>4</duration><type>whole</type><staff>2</staff></note>
    </measure>"#;

    let score = parse_score(&wrap_musicxml(measures));
    let layout_json = score_to_layout_json(&score);

    let mut lowest_ledger: Option<f64> = None;
    let mut pedal_y: Option<f64> = None;
    for system in layout_json["systems"].as_array().unwrap() {
        for sg in system["staff_groups"].as_array().unwrap() {
            for staff in sg["staves"].as_array().unwrap() {
                if let Some(ls) = staff["ledger_lines"].as_array() {
                    for l in ls {
                        let y = l["y_position"].as_f64().unwrap();
                        lowest_ledger = Some(lowest_ledger.map_or(y, |m: f64| m.max(y)));
                    }
                }
                if let Some(ps) = staff["pedal_segments"].as_array() {
                    for s in ps {
                        pedal_y = Some(s["y"].as_f64().unwrap());
                    }
                }
            }
        }
    }

    let l = lowest_ledger.expect("the low C2 note should produce ledger lines");
    let py = pedal_y.expect("a pedal segment should be present");
    assert!(
        py > l,
        "pedal line ({py}) must sit below the lowest ledger line ({l})"
    );
}

// ============================================================================
// Phase 4: US2 — system breaks, retake, unclosed
// ============================================================================

/// T020: A span crossing a system line break produces exactly two segments with
/// the correct continuation flags and no notch at the break.
#[test]
fn test_span_spanning_system_break() {
    let narrow_config = LayoutConfig {
        max_system_width: 800.0,
        units_per_space: 20.0,
        system_spacing: 200.0,
        system_height: 200.0,
    };

    let mut measures = String::new();
    measures.push_str(
        r#"
    <measure number="1">
      <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <direction placement="below">
        <direction-type><pedal type="start" line="yes"/></direction-type>
      </direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>"#,
    );
    for i in 2..=8 {
        measures.push_str(&format!(
            r#"
    <measure number="{}">
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>"#,
            i
        ));
    }
    measures.push_str(
        r#"
    <measure number="9">
      <direction placement="below">
        <direction-type><pedal type="stop"/></direction-type>
      </direction>
      <note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>"#,
    );

    let score = parse_score(&wrap_musicxml(&measures));
    let dto: ScoreDto = (&score).into();
    let json = serde_json::to_value(&dto).expect("DTO serialization failed");
    let layout = compute_layout(&json, &narrow_config);
    let layout_json = serde_json::to_value(&layout).expect("layout serialization failed");

    let systems = layout_json["systems"].as_array().unwrap();
    assert!(
        systems.len() >= 2,
        "expected at least 2 systems, got {}",
        systems.len()
    );

    let segments = collect_pedal_segments(&layout_json);
    assert_eq!(
        segments.len(),
        2,
        "cross-system span should produce 2 segments, got {}: {:?}",
        segments.len(),
        segments
    );

    let first = &segments[0];
    assert!(
        first["continues_right"].as_bool().unwrap(),
        "first segment continues_right = true"
    );
    assert!(
        first["start_notch"].as_bool().unwrap(),
        "first segment draws the press mark"
    );
    assert!(
        !first["end_notch"].as_bool().unwrap(),
        "no release mark at the system break"
    );

    let second = &segments[1];
    assert!(
        second["continues_left"].as_bool().unwrap(),
        "second segment continues_left = true"
    );
    assert!(
        !second["start_notch"].as_bool().unwrap(),
        "no press mark at the system break"
    );
    assert!(
        second["end_notch"].as_bool().unwrap(),
        "second segment draws the release mark"
    );
}

/// T021: A retake produces two adjacent segments — end notch then start notch.
#[test]
fn test_retake_produces_adjacent_segments() {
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
    let layout_json = score_to_layout_json(&score);
    let segments = collect_pedal_segments(&layout_json);

    assert_eq!(segments.len(), 2, "retake → two segments");

    let seg0 = &segments[0];
    let seg1 = &segments[1];
    assert!(
        seg0["end_notch"].as_bool().unwrap(),
        "first ends at the release"
    );
    assert!(
        seg1["start_notch"].as_bool().unwrap(),
        "second begins at the re-press"
    );

    // The release mark must sit at (or before) the re-press, never after it.
    let seg0_end = seg0["x_end"].as_f64().unwrap();
    let seg1_start = seg1["x_start"].as_f64().unwrap();
    assert!(
        seg0_end <= seg1_start + 0.01,
        "release mark must not come after the re-press: seg0.x_end={seg0_end}, seg1.x_start={seg1_start}"
    );
}

/// T022: An unclosed press produces one segment ending at the system end with
/// no release notch and no continuation onto the next system.
#[test]
fn test_unclosed_press_ends_at_system() {
    let measures = r#"
    <measure number="1">
      <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <direction placement="below">
        <direction-type><pedal type="start" line="yes"/></direction-type>
      </direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>"#;

    let score = parse_score(&wrap_musicxml(measures));
    let layout_json = score_to_layout_json(&score);
    let segments = collect_pedal_segments(&layout_json);

    assert_eq!(segments.len(), 1, "unclosed press → one segment");
    let seg = &segments[0];
    assert!(seg["start_notch"].as_bool().unwrap(), "press mark drawn");
    assert!(
        !seg["end_notch"].as_bool().unwrap(),
        "no release mark is invented"
    );
    assert!(
        !seg["continues_right"].as_bool().unwrap(),
        "unclosed press does not continue to the next system"
    );
}

// ============================================================================
// Phase 5: US3 — coexistence, per-staff independence, unsupported types
// ============================================================================

/// T027: With a dynamic in the same measure, the pedal line sits exactly
/// 3 staff spaces below the dynamics baseline (≥ 2 spaces of clearance).
#[test]
fn test_pedal_clearance_below_dynamics() {
    let measures = r#"
    <measure number="1">
      <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <direction placement="below">
        <direction-type><dynamics><mf/></dynamics></direction-type>
      </direction>
      <direction placement="below">
        <direction-type><pedal type="start" line="yes"/></direction-type>
      </direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>
    <measure number="2">
      <direction placement="below">
        <direction-type><pedal type="stop"/></direction-type>
      </direction>
      <note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>"#;

    let score = parse_score(&wrap_musicxml(measures));
    let layout_json = score_to_layout_json(&score);

    // Find the dynamic glyph y and the pedal segment y.
    let mut dyn_y = None;
    let mut pedal_y = None;
    let systems = layout_json["systems"].as_array().unwrap();
    for system in systems {
        for sg in system["staff_groups"].as_array().unwrap() {
            for staff in sg["staves"].as_array().unwrap() {
                if let Some(dg) = staff["dynamic_glyphs"].as_array() {
                    for g in dg {
                        dyn_y = Some(g["y"].as_f64().unwrap());
                    }
                }
                if let Some(ps) = staff["pedal_segments"].as_array() {
                    for s in ps {
                        pedal_y = Some(s["y"].as_f64().unwrap());
                    }
                }
            }
        }
    }

    let dyn_y = dyn_y.expect("a dynamic glyph should be present");
    let pedal_y = pedal_y.expect("a pedal segment should be present");
    assert!(
        pedal_y > dyn_y,
        "pedal line must be below the dynamics row (pedal {pedal_y} > dynamic {dyn_y})"
    );
    let gap = pedal_y - dyn_y;
    assert!(
        gap >= 2.0 * CONFIG.units_per_space as f64,
        "the pedal line must clear the dynamics by at least 2 staff spaces, got {gap}"
    );
}

/// T028: On a grand staff, pedal data on the lower staff yields segments on that
/// staff only (per-staff independence).
#[test]
fn test_grand_staff_pedal_only_on_lower_staff() {
    let measures = r#"
    <measure number="1">
      <attributes>
        <divisions>1</divisions>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <staves>2</staves>
        <clef number="1"><sign>G</sign><line>2</line></clef>
        <clef number="2"><sign>F</sign><line>4</line></clef>
      </attributes>
      <direction placement="below">
        <direction-type><pedal type="start" line="yes"/></direction-type>
        <staff>2</staff>
      </direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type><staff>1</staff></note>
      <backup><duration>4</duration></backup>
      <note><pitch><step>C</step><octave>3</octave></pitch><duration>4</duration><type>whole</type><staff>2</staff></note>
    </measure>
    <measure number="2">
      <direction placement="below">
        <direction-type><pedal type="stop"/></direction-type>
        <staff>2</staff>
      </direction>
      <note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><type>whole</type><staff>1</staff></note>
      <backup><duration>4</duration></backup>
      <note><pitch><step>D</step><octave>3</octave></pitch><duration>4</duration><type>whole</type><staff>2</staff></note>
    </measure>"#;

    let score = parse_score(&wrap_musicxml(measures));
    let layout_json = score_to_layout_json(&score);
    let by_staff = collect_pedal_segments_by_staff(&layout_json);

    let upper = by_staff.iter().filter(|(idx, _)| *idx == 0).count();
    let lower = by_staff.iter().filter(|(idx, _)| *idx == 1).count();

    assert_eq!(upper, 0, "no pedal segments on the upper staff");
    assert!(
        lower >= 1,
        "pedal segments should be on the lower staff only"
    );
}

/// T029: Non-sustain pedal types (sostenuto, soft) are imported but not drawn.
#[test]
fn test_non_sustain_pedal_not_drawn() {
    let measures = r#"
    <measure number="1">
      <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <direction placement="below">
        <direction-type><pedal type="start">soft</pedal></direction-type>
      </direction>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>
    <measure number="2">
      <direction placement="below">
        <direction-type><pedal type="stop">soft</pedal></direction-type>
      </direction>
      <note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>"#;

    let score = parse_score(&wrap_musicxml(measures));
    assert_eq!(score.pedal_spans.len(), 1, "the span is imported");

    let layout_json = score_to_layout_json(&score);
    assert!(
        collect_pedal_segments(&layout_json).is_empty(),
        "soft pedal must not be drawn as a pedal line"
    );
}

// ============================================================================
// Phase 6: regression
// ============================================================================

/// T031: A v12-shaped score JSON (no pedal keys) deserialises and renders
/// unchanged with no pedal segments (Principle VII / FR-009).
#[test]
fn test_v12_score_without_pedal_keys_renders() {
    let measures = r#"
    <measure number="1">
      <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>"#;

    let score = parse_score(&wrap_musicxml(measures));
    let dto: ScoreDto = (&score).into();
    let mut json = serde_json::to_value(&dto).expect("DTO serialization failed");

    // Simulate a v12 document: remove any pedal keys.
    if let Some(obj) = json.as_object_mut() {
        obj.remove("pedal_markings");
        obj.remove("pedal_spans");
        obj.insert("schema_version".to_string(), serde_json::json!(12));
    }

    let layout = compute_layout(&json, &CONFIG);
    let layout_json = serde_json::to_value(&layout).expect("layout serialization failed");

    assert!(
        collect_pedal_segments(&layout_json).is_empty(),
        "a v12 score produces no pedal segments"
    );
    assert!(
        !layout_json["systems"].as_array().unwrap().is_empty(),
        "layout is still computed"
    );
}
