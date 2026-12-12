import { expect, type Page } from '@playwright/test';
import * as path from 'node:path';
import * as fs from 'node:fs';

export const RELEASE_V2_DIR = path.resolve(process.cwd(), 'docs/swarm-review/release-v2');
export const SCREENSHOTS_V2_DIR = path.join(RELEASE_V2_DIR, 'screenshots');
export const RECORDINGS_V2_DIR = path.join(RELEASE_V2_DIR, 'recordings');
export const BRAIN_DIR =
  'C:\\Users\\AYUSH\\.gemini\\antigravity\\brain\\3606ff7e-7ff3-4589-b5af-205bf40664b4';

export function ensureDirs() {
  fs.mkdirSync(RELEASE_V2_DIR, { recursive: true });
  fs.mkdirSync(SCREENSHOTS_V2_DIR, { recursive: true });
  fs.mkdirSync(RECORDINGS_V2_DIR, { recursive: true });
  fs.mkdirSync(BRAIN_DIR, { recursive: true });
}

export async function saveReviewScreenshot(page: Page, filename: string, alsoToBrain = false) {
  ensureDirs();
  const outPath = path.join(SCREENSHOTS_V2_DIR, filename);
  await page.screenshot({ path: outPath });
  if (alsoToBrain) {
    const brainPath = path.join(BRAIN_DIR, filename);
    await page.screenshot({ path: brainPath });
  }
  return outPath;
}

export function attachErrorCollectors(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message || String(err));
  });
  return { consoleErrors, pageErrors };
}

export async function skipIntroIfVisible(page: Page) {
  const skipBtn = page.locator('#skip-intro-btn');
  try {
    if (await skipBtn.isVisible({ timeout: 2000 })) {
      await skipBtn.click();
      await expect(skipBtn).toBeHidden({ timeout: 2500 });
      await page.waitForTimeout(250);
    }
  } catch {
    // Intro may already be complete or bypassed via reduced-motion / hash
  }
}

/**
 * Scrolls cleanly to a top-level section or a Selected Work chapter
 * (routing to [data-chapter-step] on desktop sticky mode, or article on <=900px stacked mode).
 */
export async function scrollToSection(page: Page, sectionId: string) {
  await page.evaluate((id) => {
    const isChapter = id === 'territory' || id === 'ulpin' || id === 'robot';
    if (isChapter) {
      const step = document.querySelector<HTMLElement>(`[data-chapter-step="${id}"]`);
      if (step && step.getBoundingClientRect().height > 2) {
        const y = step.getBoundingClientRect().top + window.scrollY;
        window.scrollTo({ top: Math.max(0, y), behavior: 'instant' as ScrollBehavior });
        return;
      }
    }
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'instant', block: 'start' });
    }
  }, sectionId);
  await page.waitForTimeout(450);
}

export async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return {
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      diff: doc.scrollWidth - doc.clientWidth,
    };
  });
  expect(
    overflow.diff,
    `Horizontal overflow detected: scrollWidth=${overflow.scrollWidth}, clientWidth=${overflow.clientWidth}`
  ).toBeLessThanOrEqual(1);
}

export async function assertHeaderNotClipped(page: Page) {
  const check = await page.evaluate(() => {
    const vw = window.innerWidth;
    const header = document.querySelector<HTMLElement>('.top-bar, .site-nav');
    const plainBtn = document.getElementById('plain-view-btn');
    const brand = document.querySelector<HTMLElement>('.brand');
    if (!header || !plainBtn || !brand) {
      return { ok: false, reason: 'Missing header/plain-view-btn/brand', vw };
    }
    const hRect = header.getBoundingClientRect();
    const pRect = plainBtn.getBoundingClientRect();
    const bRect = brand.getBoundingClientRect();
    const ok =
      hRect.left >= -1 &&
      hRect.right <= vw + 1 &&
      bRect.left >= 0 &&
      pRect.left >= 0 &&
      pRect.right <= vw - 2 &&
      pRect.width > 40 &&
      pRect.height > 20;
    return {
      ok,
      vw,
      headerRight: hRect.right,
      plainRight: pRect.right,
      plainLeft: pRect.left,
      brandLeft: bRect.left,
    };
  });
  expect(check.ok, `Header / Plain View clipped: ${JSON.stringify(check)}`).toBe(true);
}

export async function measureFrameTiming(page: Page, sampleMs = 1000) {
  return page.evaluate(
    (ms) =>
      new Promise<{ frames: number; avgFrameMs: number; maxFrameMs: number; fps: number }>((resolve) => {
        const deltas: number[] = [];
        let last = performance.now();
        const start = last;
        function tick(now: number) {
          deltas.push(now - last);
          last = now;
          if (now - start >= ms) {
            const sum = deltas.reduce((a, b) => a + b, 0);
            const avg = sum / deltas.length;
            const max = Math.max(...deltas);
            resolve({
              frames: deltas.length,
              avgFrameMs: Number(avg.toFixed(2)),
              maxFrameMs: Number(max.toFixed(2)),
              fps: Number((1000 / avg).toFixed(1)),
            });
          } else {
            requestAnimationFrame(tick);
          }
        }
        requestAnimationFrame(tick);
      }),
    sampleMs
  );
}
