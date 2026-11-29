/**
 * Play Score Plugin — Main Component (T011)
 * Feature 033: Play Score Plugin
 *
 * Manages screen state ('selection' | 'player'), subscribes to scorePlayer
 * state changes, and renders the appropriate screen.
 *
 * Screen transitions:
 *   'selection' → 'player' : user picks a score from the catalogue or loads a file
 *   'player' → 'selection' : user taps the Back button
 *
 * US1: Selection screen, player view, Back button behaviour (T011)
 * US2: Playback controls wired in T016
 * US3: Note seeking wired in T018
 * US4: Pin/loop wired in T020–T021
 * US5: Return-to-start wired in T023
 * US6: File loading wired in T025
 * US7: Tempo control wired in T027
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import type { PluginContext, ScorePlayerState, PluginPlaybackStatus, MetronomeState, MetronomeSubdivision } from '../../src/plugin-api/index';

import { PlaybackToolbar } from './playbackToolbar';
import { useTranslation } from '../../src/i18n';
import './PlayScorePlugin.css';

export interface PlayScorePluginProps {
  context: PluginContext;
}

// ---------------------------------------------------------------------------
// Initial state
// ---------------------------------------------------------------------------

const INITIAL_PLAYER_STATE: ScorePlayerState = {
  status: 'idle' as PluginPlaybackStatus,
  currentTick: 0,
  totalDurationTicks: 0,
  highlightedNoteIds: new Set<string>(),
  activeNotePitches: new Set<number>(),
  bpm: 120,
  exactBpm: 120,
  pickupTicks: 0,
  title: null,
  error: null,
  staffCount: 0,
  timeSignature: { numerator: 4, denominator: 4 },
};

const INITIAL_METRONOME_STATE: MetronomeState = {
  active: false,
  armed: false,
  beatIndex: -1,
  isDownbeat: false,
  bpm: 0,
  subdivision: 1,
  subBeatIndex: 0,
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function PlayScorePlugin({ context }: PlayScorePluginProps) {
  const { t } = useTranslation();
  // ─── Screen state ─────────────────────────────────────────────────────────
  const [screen, setScreen] = useState<'selection' | 'player'>('selection');

  // ─── Feature 104: reusable virtual keyboard panel ─────────────────────────
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const handleToggleKeyboard = useCallback(() => setKeyboardOpen(prev => !prev), []);

  // ─── Subscribed scorePlayer state ─────────────────────────────────────────
  const [playerState, setPlayerState] = useState<ScorePlayerState>(INITIAL_PLAYER_STATE);

  // Subscribe to scorePlayer state changes
  useEffect(() => {
    const unsubscribe = context.scorePlayer.subscribe(state => {
      setPlayerState(state);
    });
    return unsubscribe;
  }, [context.scorePlayer]);

  // ─── Feature 104: score pitch range (sizes the keyboard to the piece) ─────
  // Recomputed only when the loaded score changes.
  const [pitchRange, setPitchRange] = useState<{ min: number; max: number } | null>(null);
  useEffect(() => {
    const r = context.scorePlayer.getScorePitchRange();
    setPitchRange(r ? { min: r.minMidi, max: r.maxMidi } : null);
  }, [playerState.status, playerState.title, context.scorePlayer]);

  // ─── Metronome state (Feature 035) ────────────────────────────────────────
  const [metronomeState, setMetronomeState] = useState<MetronomeState>(INITIAL_METRONOME_STATE);
  // Subdivision is tracked separately so the toolbar icon updates immediately
  // when the user picks from the dropdown — without waiting for the next engine
  // beat emission (which only fires when the engine is active).
  const [metronomeSubdivision, setMetronomeSubdivision] = useState<MetronomeSubdivision>(1);

  useEffect(() => {
    const unsubscribe = context.metronome.subscribe((state) => {
      setMetronomeState(state);
      // Keep local subdivision in sync with engine state (e.g. after restart).
      if (state.subdivision !== undefined) setMetronomeSubdivision(state.subdivision);
    });
    return unsubscribe;
  }, [context.metronome]);

  // T030: Audio teardown guarantee — stop all audio when plugin unmounts (SC-005)
  useEffect(() => {
    return () => {
      context.scorePlayer.stop();
      context.stopPlayback();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─── US4/T020: Pin/loop state machine ────────────────────────────────────
  type PinState = { tick: number; noteId: string };
  const [loopStart, setLoopStart] = useState<PinState | null>(null);
  const [loopEndPin, setLoopEndPin] = useState<PinState | null>(null);
  const [tempoMultiplier, setTempoMultiplier] = useState(1.0);

  // Two-tap state: first tap seeks (arms play), second tap resumes.
  const [pendingPlay, setPendingPlay] = useState(false);

  // Clear pendingPlay whenever playback leaves the 'paused' state
  // (resumed → 'playing', reset → 'ready'/'idle', error, etc.).
  useEffect(() => {
    if (playerState.status !== 'paused') {
      setPendingPlay(false);
    }
  }, [playerState.status]);

  // T021: Derive pinnedNoteIds and loopRegion from pin state
  const pinnedNoteIds = useMemo<ReadonlySet<string>>(() => {
    const ids = new Set<string>();
    if (loopStart) ids.add(loopStart.noteId);
    if (loopEndPin) ids.add(loopEndPin.noteId);
    return ids;
  }, [loopStart, loopEndPin]);

  const loopRegion = useMemo(() => {
    if (!loopStart || !loopEndPin || loopStart.tick === loopEndPin.tick) return null;
    return {
      startTick: Math.min(loopStart.tick, loopEndPin.tick),
      endTick: Math.max(loopStart.tick, loopEndPin.tick),
    };
  }, [loopStart, loopEndPin]);

  // ─── Handlers ─────────────────────────────────────────────────────────────

  const handleSelectScore = useCallback((catalogueId: string) => {
    setScreen('player');
    context.scorePlayer.loadScore({ kind: 'catalogue', catalogueId });
  }, [context.scorePlayer]);

  const handleLoadFile = useCallback((file: File) => {
    setScreen('player');
    context.scorePlayer.loadScore({ kind: 'file', file });
  }, [context.scorePlayer]);

  // Feature 045: Load a user-uploaded score from IndexedDB
  const handleSelectUserScore = useCallback((scoreId: string) => {
    setScreen('player');
    context.scorePlayer.loadScore({ kind: 'userScore', scoreId });
  }, [context.scorePlayer]);

  const handleBack = useCallback(() => {
    context.close();
  }, [context]);

  // US2 handlers (wired in T016)
  const handlePlay = useCallback(() => { context.scorePlayer.play(); }, [context.scorePlayer]);
  const handlePause = useCallback(() => { context.scorePlayer.pause(); }, [context.scorePlayer]);
  const handleStop = useCallback(() => { context.scorePlayer.stop(); }, [context.scorePlayer]);
  const handleTempoChange = useCallback((m: number) => {
    setTempoMultiplier(m);
    context.scorePlayer.setTempoMultiplier(m);
  }, [context.scorePlayer]);

  // Feature 035: Metronome toggle handler
  const handleMetronomeToggle = useCallback(() => {
    context.metronome.toggle().catch((e) => {
      console.error('[PlayScorePlugin] metronome.toggle failed:', e);
    });
  }, [context.metronome]);

  // Feature 035: Metronome subdivision change handler
  const handleMetronomeSubdivisionChange = useCallback((s: MetronomeSubdivision) => {
    // Update local state immediately so the toolbar icon reflects the selection
    // without waiting for the next engine beat subscription call.
    setMetronomeSubdivision(s);
    context.metronome.setSubdivision(s).catch((e) => {
      console.error('[PlayScorePlugin] metronome.setSubdivision failed:', e);
    });
  }, [context.metronome]);

  // US3 (wired in T018): two-tap seek-then-play state machine.
  //   First tap while paused  → seek (highlight the note), arm pendingPlay.
  //   Second tap while paused → seek to new position and resume playback.
  //   Tap while playing       → seek only (mid-playback note navigation).
  const handleNoteShortTap = useCallback((tick: number) => {
    if (playerState.status !== 'playing') {
      context.scorePlayer.seekToTick(tick);
      if (pendingPlay) {
        // Second tap: resume from newly seeked position.
        context.scorePlayer.play();
        // pendingPlay will be cleared by the useEffect once status → 'playing'.
      } else {
        // First tap: arm the play trigger.
        setPendingPlay(true);
      }
      return;
    }
    // Playing: seek without interrupting playback.
    context.scorePlayer.seekToTick(tick);
  }, [context.scorePlayer, playerState.status, pendingPlay]);

  // US4 (wired in T020): pin/loop long-press state machine
  const handleNoteLongPress = useCallback((tick: number, noteId: string | null) => {
    const isPlaying = playerState.status === 'playing';

    // If a full loop region is active and tick falls inside it → clear all pins
    if (loopRegion && tick >= loopRegion.startTick && tick <= loopRegion.endTick) {
      setLoopStart(null);
      setLoopEndPin(null);
      context.scorePlayer.setPinnedStart(null);
      context.scorePlayer.setLoopEnd(null);
      return;
    }

    if (loopStart === null) {
      // First long-press: pin the start
      const id = noteId ?? '';
      setLoopStart({ tick, noteId: id });
      if (!isPlaying) context.scorePlayer.setPinnedStart(tick);
    } else if (loopStart.noteId === noteId) {
      // Same note again: unpin
      setLoopStart(null);
      setLoopEndPin(null);
      context.scorePlayer.setPinnedStart(null);
    } else if (loopStart.tick === tick) {
      // Degenerate region (same tick as start): unpin
      setLoopStart(null);
      setLoopEndPin(null);
      context.scorePlayer.setPinnedStart(null);
    } else {
      // Second long-press on a different note: create loop end
      const id = noteId ?? '';
      setLoopEndPin({ tick, noteId: id });
      if (!isPlaying) {
        // Sync pinnedStart to loop region start (min of both ticks) so playback
        // always begins from the visual start of the loop, regardless of pin order.
        const regionStart = Math.min(loopStart.tick, tick);
        const regionEnd = Math.max(loopStart.tick, tick);
        context.scorePlayer.setPinnedStart(regionStart);
        context.scorePlayer.setLoopEnd(regionEnd);
      }
    }
  }, [context.scorePlayer, loopStart, loopRegion, playerState.status]);

  // US2 (wired in T016): canvas tap toggles play/pause
  const handleCanvasTap = useCallback(() => {
    if (playerState.status === 'playing') {
      context.scorePlayer.pause();
    } else {
      context.scorePlayer.play();
    }
  }, [context.scorePlayer, playerState.status]);

  // US5 (wired in T023): return to start — seeks to pin if set, else tick 0
  const handleReturnToStart = useCallback(() => {
    const startTick = loopRegion ? loopRegion.startTick : (loopStart?.tick ?? 0);
    context.scorePlayer.seekToTick(startTick);
  }, [context.scorePlayer, loopStart, loopRegion]);

  // ─── Selection screen ──────────────────────────────────────────────────────
  const { ScoreSelector, ScoreRenderer: ScoreRendererComponent, VirtualKeyboard } = context.components;

  if (screen === 'selection') {
    return (
      <div className="play-score-plugin play-score-plugin--selection">
        <ScoreSelector
          catalogue={context.scorePlayer.getCatalogue()}
          isLoading={playerState.status === 'loading'}
          error={playerState.error}
          onSelectScore={handleSelectScore}
          onLoadFile={handleLoadFile}
          onCancel={handleBack}
          onSelectUserScore={handleSelectUserScore}
        />
      </div>
    );
  }

  // ─── Player view ──────────────────────────────────────────────────────────
  const { status, title, error, currentTick, totalDurationTicks, bpm, highlightedNoteIds } = playerState;
  const ScoreRenderer = ScoreRendererComponent;

  return (
    <div className="play-score-plugin play-score-plugin--player">
      {/* Toolbar with Back button (hidden before score loaded — Back always shown in player per spec) */}
      <PlaybackToolbar
        showBack={true}
        scoreTitle={title}
        status={status}
        currentTick={currentTick}
        totalDurationTicks={totalDurationTicks}
        bpm={bpm}
        tempoMultiplier={tempoMultiplier}
        onBack={handleBack}
        onPlay={handlePlay}
        onPause={handlePause}
        onStop={handleStop}
        onTempoChange={handleTempoChange}
        metronomeActive={metronomeState.active}
        metronomeBeatIndex={metronomeState.beatIndex}
        metronomeIsDownbeat={metronomeState.isDownbeat}
        onMetronomeToggle={handleMetronomeToggle}
        metronomeSubdivision={metronomeSubdivision}
        onMetronomeSubdivisionChange={handleMetronomeSubdivisionChange}
        metronomeSubBeatIndex={metronomeState.subBeatIndex}
        keyboardOpen={keyboardOpen}
        onToggleKeyboard={handleToggleKeyboard}
      />

      {/* Loading indicator */}
      {status === 'loading' && (
        <div className="play-score__loading" role="status" aria-label={t('play_score.loading_aria')}>
          <span className="play-score__loading-spinner">🎼</span>
          <p>{t('play_score.loading')}</p>
        </div>
      )}

      {/* Error banner */}
      {status === 'error' && error && (
        <div className="play-score__error-banner" role="alert">
          <p>{error}</p>
        </div>
      )}

      {/* Score renderer — only rendered when score is ready */}
      {(status === 'ready' || status === 'playing' || status === 'paused') && (
        <div className="play-score__score-area">
          <ScoreRenderer
            currentTick={currentTick}
            highlightedNoteIds={highlightedNoteIds}
            loopRegion={loopRegion}
            pinnedNoteIds={pinnedNoteIds}
            onNoteShortTap={handleNoteShortTap}
            onNoteLongPress={handleNoteLongPress}
            onCanvasTap={handleCanvasTap}
            onReturnToStart={handleReturnToStart}
          />
        </div>
      )}

      {/* Feature 104: reusable on-screen keyboard — passive follow-along display
          of the notes currently sounding, and playable by hand. */}
      {keyboardOpen && (
        <div className="play-score__keyboard-panel" data-testid="play-score-keyboard-panel">
          <VirtualKeyboard
            activeMidiNotes={playerState.activeNotePitches}
            playNote={context.playNote}
            fitMidiRange={pitchRange ?? undefined}
          />
        </div>
      )}
    </div>
  );
}
