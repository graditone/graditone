/**
 * The app server a run drives, and the two questions asked of it: is something
 * answering, and is it **our** app.
 *
 * The server is started only when nothing answers, and an already-answering one is
 * left alone — so a batch outlives any one demo and a person's own dev server is
 * never taken over. What keeps that safe is the identity check: when a project
 * declares `app.expect`, a server that answers but is not the app is refused with the
 * mismatch, rather than driven and failing later on a selector.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { describeExpect, matchesExpect, titleOf, type SeenPage } from './app-expect.ts';
import type { ResolvedDemoConfig } from './config.ts';

/** Whether something HTTP answers at `url` — deliberately loose; the caller checks identity. */
export async function reachable(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    return res.status < 500;
  } catch {
    return false;
  }
}

/** The page served at `url` — its title and HTML — or null when nothing answers. */
export async function fetchPage(url: string): Promise<SeenPage | null> {
  try {
    const res = await fetch(url);
    if (res.status >= 500) return null;
    const html = await res.text();
    return { title: titleOf(html), html };
  } catch {
    return null;
  }
}

/**
 * The dev server a run drives. It starts one when nothing answers on the base URL — and,
 * because a batch outlives any one demo, checks again before each demo and starts a fresh
 * one if the server it found or started has gone (a stale process, a crash, another run
 * stopping the server it shared). Without that, one dead server fails every demo after it.
 */
export class DevServer {
  private child: ChildProcess | null = null;
  private readonly app: ResolvedDemoConfig['app'];

  constructor(app: ResolvedDemoConfig['app']) {
    this.app = app;
  }

  async ensure(): Promise<void> {
    if (await reachable(this.app.url)) {
      await this.assertIsApp();
      return;
    }
    if (!this.app.command?.length) {
      throw new Error(
        `nothing is answering at ${this.app.url}, and the config gives no app.command to start it`,
      );
    }
    const restarting = this.child !== null;
    this.child?.kill();
    this.child = null;
    console.log(
      restarting
        ? `· the app stopped answering; starting it again at ${this.app.url}…`
        : `· starting the app at ${this.app.url}…`,
    );
    const [program, ...args] = this.app.command;
    const child = spawn(program!, args, {
      cwd: this.app.cwd,
      env: { ...process.env, ...this.app.env },
      stdio: 'ignore',
    });
    for (let i = 0; i < 160; i += 1) {
      await new Promise((r) => setTimeout(r, 500));
      if (await reachable(this.app.url)) {
        this.child = child;
        await this.assertIsApp();
        return;
      }
      if (child.exitCode !== null) break;
    }
    throw new Error(`the app did not come up at ${this.app.url}`);
  }

  /** Stop the server this run started. One it found already answering is left alone. */
  stop(): void {
    this.child?.kill();
    this.child = null;
  }

  /**
   * Start over after the server has gone: stop the child this run started, wait for the
   * port to stop answering (a dying process may hold it for a moment), then ensure a
   * fresh one. A server the run only found answering is left to come back on its own.
   */
  async restart(): Promise<void> {
    this.child?.kill();
    this.child = null;
    for (let i = 0; i < 40 && (await reachable(this.app.url)); i += 1) {
      await new Promise((r) => setTimeout(r, 250));
    }
    await this.ensure();
  }

  /**
   * A server is answering — but is it the app? Only a project that declares
   * `app.expect` can answer; without one there is nothing to check against.
   */
  private async assertIsApp(): Promise<void> {
    const expect = this.app.expect;
    if (!expect) return;
    const seen = await fetchPage(this.app.url);
    if (seen && !matchesExpect(expect, seen)) {
      throw new Error(
        `something else is answering at ${this.app.url}: expected ${describeExpect(expect)}, ` +
          `got <title>${seen.title || '(none)'}</title>. Another server may own the port — ` +
          `free it, or point DEMO_BASE_URL at where the app really is.`,
      );
    }
  }
}

/** Whether an error is the app's server being gone, rather than a flow that did not match. */
export function isServerGone(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /ERR_CONNECTION_REFUSED|ECONNREFUSED/.test(message);
}
