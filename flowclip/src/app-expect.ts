/**
 * Telling the app on a port from anything else answering there.
 *
 * The commonest way a run fails is not a bad flow: it is another dev server — often
 * the same app on the other scheme, https while the config polls http — holding the
 * port, so the run drives the wrong page and dies on its first selector. A project
 * declares `app.expect` (a `<title>` substring or a marker in the served HTML), and
 * the runner checks it before it starts, turning that timeout into a sentence.
 *
 * Pure: the caller fetches the page. `selector` is not matched here — it needs a
 * browser, so only `--check` (which has one) verifies it.
 */
import type { AppExpect } from './config.ts';

/** What a fetched page tells the matcher. */
export interface SeenPage {
  title: string;
  html: string;
}

/** Whether the page answers everything the marker can check without a browser. */
export function matchesExpect(expect: AppExpect, seen: SeenPage): boolean {
  if (expect.title && !seen.title.toLowerCase().includes(expect.title.toLowerCase())) return false;
  if (expect.contains && !seen.html.includes(expect.contains)) return false;
  return true;
}

/** The marker in words, for a failure message. */
export function describeExpect(expect: AppExpect): string {
  const parts: string[] = [];
  if (expect.title) parts.push(`<title> containing "${expect.title}"`);
  if (expect.contains) parts.push(`HTML containing "${expect.contains}"`);
  if (expect.selector) parts.push(`a "${expect.selector}" element`);
  return parts.join(' and ');
}

/** The `<title>` of an HTML string, whitespace collapsed. */
export function titleOf(html: string): string {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return (m?.[1] ?? '').replace(/\s+/g, ' ').trim();
}
