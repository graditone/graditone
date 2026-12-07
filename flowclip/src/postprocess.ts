/**
 * Post-processing, stage one: mux the video with the parallel audio track.
 *
 * The audio was recorded in the page (see audioCapture.ts) and starts when the
 * app first built its audio graph, not when the video did, so we delay it by
 * the measured difference. After this the file is a normal video with sound and
 * can be handed to DemoClip.
 */

import { execFile, type ExecFileOptions } from 'node:child_process';
import { rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import type { CaptureTimeline, FlowPaths } from './types.ts';

export interface CommandResult {
  stdout: string;
  stderr: string;
}

export function runCommand(
  command: string,
  args: string[],
  options: ExecFileOptions = {},
): Promise<CommandResult> {
  return new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      // `utf8` (the default) keeps the result strings rather than buffers.
      { maxBuffer: 1 << 26, ...options, encoding: 'utf8' as const },
      (error, stdout, stderr) => {
        if (error) reject(new Error(`${command} failed:\n${stderr || error.message}`));
        else resolve({ stdout, stderr });
      },
    );
  });
}

export function ffmpeg(args: string[]): Promise<CommandResult> {
  return runCommand('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args]);
}

/**
 * Where in the video the audio file's first sample belongs, in milliseconds.
 *
 * The audio's own t=0 is the first sound the tap carried (`firstSoundAt`), or —
 * if nothing was ever heard — when the recorder started. Both are wall-clock
 * marks taken in the page, on the same clock as the video's start mark.
 */
export function audioDelayMs(timeline: CaptureTimeline | null, videoStartMs: number): number {
  if (!timeline) return 0;
  const start = timeline.firstSoundAt || timeline.recorderStartAt || timeline.contextAt;
  if (!start) return 0;
  return Math.max(0, Math.round(start - videoStartMs));
}

/** The numbers `loudnorm` reports in its first (measuring) pass, as strings. */
interface MeasuredLoudness {
  input_i: string;
  input_tp: string;
  input_lra: string;
  input_thresh: string;
  target_offset: string;
}

/** Measure a track's EBU R128 loudness, for a proper (two-pass) normalisation. */
async function measureLoudness(audio: string): Promise<MeasuredLoudness | null> {
  const { stderr } = await runCommand('ffmpeg', [
    '-hide_banner',
    '-i', audio,
    '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json',
    '-f', 'null', '-',
  ]);
  const json = stderr.match(/\{[\s\S]*?"input_i"[\s\S]*?\}/);
  if (!json) return null;
  const measured = JSON.parse(json[0]) as MeasuredLoudness;
  // A silent or unmeasurable input reports -inf, which the linear pass refuses.
  if (!Number.isFinite(Number(measured.input_i))) return null;
  return measured;
}

export interface MuxResult {
  out: string;
  delayMs: number;
  hasAudio: boolean;
  normalised?: boolean;
}

export interface MuxInput {
  video: string;
  audio: string | null;
  delayMs?: number;
}

/** Combine `video` and `audio` into `out`, shifting the audio by `delayMs`. */
export async function muxWithAudio({ video, audio, delayMs = 0 }: MuxInput, out: string): Promise<MuxResult> {
  if (!audio) {
    await ffmpeg(['-i', video, '-c', 'copy', out]);
    return { out, delayMs: 0, hasAudio: false };
  }

  // The app's own output is quiet (it plays scores at their written dynamic, often
  // pp), so we bring the track to a broadcast loudness the way any player would.
  // Two passes, so the gain is linear over the whole clip rather than pumped.
  const measured = await measureLoudness(audio).catch(() => null);
  const norm = measured
    ? 'loudnorm=I=-16:TP=-1.5:LRA=11:linear=true' +
      `:measured_I=${measured.input_i}:measured_TP=${measured.input_tp}` +
      `:measured_LRA=${measured.input_lra}:measured_thresh=${measured.input_thresh}` +
      `:offset=${measured.target_offset}`
    : 'loudnorm=I=-16:TP=-1.5:LRA=11';

  const filter = `[1:a]adelay=${delayMs}|${delayMs},aresample=async=1,${norm}[a]`;
  await ffmpeg([
    '-i', video,
    '-i', audio,
    '-filter_complex', filter,
    '-map', '0:v', '-map', '[a]',
    '-c:v', 'copy',
    '-c:a', 'libopus', '-b:a', '192k',
    out,
  ]);
  return { out, delayMs, hasAudio: true, normalised: Boolean(measured) };
}

/** The media file's duration in seconds (via ffprobe); 0 when it cannot be read. */
export async function probeDurationSec(file: string): Promise<number> {
  const { stdout } = await runCommand('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1',
    file,
  ]);
  const seconds = Number.parseFloat(stdout.trim());
  return Number.isFinite(seconds) ? seconds : 0;
}

/** The first video stream's nominal and average frame rates, as ffprobe reports them. */
export interface FrameRates {
  /** `r_frame_rate` — the rate the container claims. */
  nominal: string;
  /** `avg_frame_rate` — the rate the frames actually average to. */
  average: string;
}

/** A frame rate as `n/d`, or null when ffprobe gave something unreadable. */
function parseRate(value: string): number | null {
  const match = /^(\d+)\/(\d+)$/.exec(value.trim());
  if (!match) return null;
  const denominator = Number(match[2]);
  return denominator > 0 ? Number(match[1]) / denominator : null;
}

/**
 * Is the video variable-rate? A movie whose frames do not share one duration plays in
 * QuickTime but shows **no time** and cannot be scrubbed, so a finished clip is
 * rewritten at a constant rate. The threshold is a fortieth of a second: the
 * difference between one 25 fps frame and one 30 fps frame.
 */
export function needsConstantFrameRate({ nominal, average }: FrameRates): boolean {
  const declared = parseRate(nominal);
  const measured = parseRate(average);
  if (declared === null || measured === null || declared <= 0) return false;
  return Math.abs(declared - measured) > 0.025;
}

/**
 * The constant rate to rewrite at. The declared rate is used when it is credible; an
 * implausible one is ignored — Train's clip declared **150 fps** while its frames
 * average 25, and encoding at the declaration would triple the file for nothing.
 */
export function targetFrameRate({ nominal, average }: FrameRates): number {
  const declared = parseRate(nominal);
  const measured = parseRate(average);
  const credible = declared !== null && declared > 0 && declared <= 60 ? declared : null;
  const chosen = credible ?? measured ?? 30;
  return Math.max(1, Math.min(60, Math.round(chosen)));
}

/** ffprobe's frame rates for the first video stream, or null when it cannot be read. */
export async function probeFrameRates(file: string): Promise<FrameRates | null> {
  try {
    const { stdout } = await runCommand('ffprobe', [
      '-v', 'error',
      '-select_streams', 'v:0',
      '-show_entries', 'stream=r_frame_rate,avg_frame_rate',
      '-of', 'csv=p=0',
      file,
    ]);
    const [nominal, average] = stdout.trim().split(',');
    return nominal && average ? { nominal, average } : null;
  } catch {
    return null;
  }
}

/**
 * Rewrite a finished clip as a constant-frame-rate H.264 MP4, in place — the file a
 * person can scrub, and roughly a third the size. Returns the rate it used, or null
 * when the clip was already constant, unreadable, or ffmpeg refused.
 */
export async function makeConstantFrameRate(file: string): Promise<string | null> {
  if (process.env.DEMO_NO_CFR === '1') return null;
  const rates = await probeFrameRates(file);
  if (!rates || !needsConstantFrameRate(rates)) return null;

  const fps = targetFrameRate(rates);
  const rewritten = `${file}.cfr.mp4`;
  try {
    await ffmpeg([
      '-i', file,
      '-c:v', 'libx264',
      '-crf', '18',
      '-preset', 'medium',
      '-pix_fmt', 'yuv420p',
      '-fps_mode', 'cfr',
      '-r', String(fps),
      '-c:a', 'copy',
      '-movflags', '+faststart',
      rewritten,
    ]);
  } catch {
    await unlink(rewritten).catch(() => undefined);
    return null;
  }
  await rename(rewritten, file);
  return `${fps} fps`;
}

export function defaultPaths(outDir: string, flowId: string): FlowPaths {
  const raw = path.join(outDir, 'raw', flowId);
  return {
    rawDir: raw,
    video: path.join(raw, `${flowId}.video.webm`),
    audio: path.join(raw, `${flowId}.audio.webm`),
    muxed: path.join(outDir, `${flowId}.webm`),
  };
}
