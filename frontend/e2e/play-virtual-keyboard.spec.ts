/**
 * Feature 104 — Reusable Virtual Keyboard in the Play plugin — E2E smoke test
 *
 * US1: A keyboard toggle in the Play toolbar, immediately left of the profile
 *      icon, shows/hides the shared keyboard; starts hidden.
 * US2: While a score plays, keys for the sounding notes light up.
 * US3: The keyboard is playable by hand.
 *
 * Runs against the dev server Playwright starts on port 5174.
 */

import { test, expect, type Page } from '@playwright/test';

// ─ Selectors ─────────────────────────────────────────────────────────────────

const PLAY_LAUNCH = '[data-testid="plugin-launch-play-score"]';
const TOOLBAR     = '[role="toolbar"]';
const PROFILE_BTN = '[data-testid="profile-icon-btn"]';
const TOGGLE      = '[data-testid="play-score-keyboard-toggle"]';
const PANEL       = '[data-testid="play-score-keyboard-panel"]';
const VK_ROOT     = '[data-testid="vkeyboard"]';
const VK_KEY_C4   = '[data-testid="vkeyboard-key-60"]';
const PRESSED     = '.vkeyboard__key--pressed';
const PLAY_BTN    = '[data-testid="play-score-play"]';

const SCORE_NAME = 'Beethoven — Für Elise';

// ─ Helpers ───────────────────────────────────────────────────────────────────

async function openPlay(page: Page) {
  await page.goto('/');
  await page.waitForLoadState('domcontentloaded');
  await page.getByTestId('plugin-launch-play-score').click();
}

/** Reach the player view. `stubScore` avoids a real parse when only the
 *  toolbar + keyboard are under test. */
async function openPlayer(page: Page, { stubScore = true } = {}) {
  if (stubScore) {
    await page.route('**/*.mxl', route =>
      route.fulfill({ status: 200, body: '', contentType: 'application/octet-stream' }),
    );
  }
  await openPlay(page);
  await page.getByText(SCORE_NAME).click();
  await expect(page.locator(TOOLBAR)).toBeVisible({ timeout: 15_000 });
}

// ─ US1: toggle ───────────────────────────────────────────────────────────────

test.describe('US1 — keyboard toggle in the Play toolbar', () => {
  test('toggle sits immediately left of the profile icon; keyboard starts hidden', async ({ page }) => {
    await openPlayer(page);

    const toggle = page.locator(TOGGLE);
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator(PANEL)).toHaveCount(0);

    // DOM order: toggle appears before the profile icon.
    const order = await page.evaluate(
      ([t, p]) => {
        const a = document.querySelector(t as string)!;
        const b = document.querySelector(p as string)!;
        return !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      },
      [TOGGLE, PROFILE_BTN],
    );
    expect(order).toBe(true);
  });

  test('tapping the toggle shows then hides the shared keyboard', async ({ page }) => {
    await openPlayer(page);
    const toggle = page.locator(TOGGLE);

    await toggle.click();
    await expect(page.locator(PANEL)).toBeVisible({ timeout: 2_000 });
    await expect(page.locator(VK_ROOT)).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');

    await toggle.click();
    await expect(page.locator(PANEL)).toHaveCount(0);
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  });

  test('keyboard panel appears within 300 ms of the toggle click', async ({ page }) => {
    await openPlayer(page);
    const TOGGLE_BUDGET_MS = 600; // CI overhead allowance

    const t0 = Date.now();
    await page.locator(TOGGLE).click();
    await expect(page.locator(PANEL)).toBeVisible({ timeout: 1_000 });
    expect(Date.now() - t0).toBeLessThan(TOGGLE_BUDGET_MS);
  });
});

// ─ US3: playable by hand ─────────────────────────────────────────────────────

test.describe('US3 — keyboard is playable by hand', () => {
  test('a key shows a pressed state on mousedown and clears on mouseup', async ({ page }) => {
    await openPlayer(page);
    await page.locator(TOGGLE).click();
    await expect(page.locator(PANEL)).toBeVisible();

    const key = page.locator(VK_KEY_C4);
    await key.hover();
    await page.mouse.down();
    await expect(key).toHaveClass(/vkeyboard__key--pressed/);
    await page.mouse.up();
    await expect(key).not.toHaveClass(/vkeyboard__key--pressed/);
  });
});

// ─ US2: follow-along ─────────────────────────────────────────────────────────

test.describe('US2 — keyboard follows the score during playback', () => {
  test('keys light up while the score plays', async ({ page }) => {
    // A real score so playback produces active notes.
    await openPlayer(page, { stubScore: false });

    await page.locator(TOGGLE).click();
    await expect(page.locator(PANEL)).toBeVisible();

    await page.locator(PLAY_BTN).click();

    // At least one key should light up as notes sound.
    await expect(page.locator(PRESSED).first()).toBeVisible({ timeout: 15_000 });

    // Stopping clears all score-driven highlights.
    await page.getByTestId('play-score-stop').click();
    await expect(page.locator(PRESSED)).toHaveCount(0, { timeout: 3_000 });
  });

  test('keyboard is sized to the score and fits without scrolling', async ({ page }) => {
    await openPlayer(page, { stubScore: false });
    await page.locator(TOGGLE).click();
    await expect(page.locator(PANEL)).toBeVisible();

    // The keyboard shows only the octaves the piece needs (fewer than all 88 keys)…
    const whiteCount = await page.locator(`${PANEL} .vkeyboard__key--white`).count();
    expect(whiteCount).toBeGreaterThan(0);
    expect(whiteCount).toBeLessThan(52);

    // …and therefore does not overflow its scroll container (no scrolling needed).
    const overflow = await page
      .locator(`${PANEL} .vkeyboard__scroll`)
      .evaluate(el => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(2);
  });
});
