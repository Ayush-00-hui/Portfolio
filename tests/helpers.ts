import { expect, type Page } from '@playwright/test';
import * as path from 'node:path';
import * as fs from 'node:fs';

export const AFTER_DIR = path.resolve(process.cwd(), 'docs/swarm-review/after');
export const RECORDINGS_DIR = path.resolve(process.cwd(), 'docs/swarm-review/recordings');
export const BRAIN_DIR =
  'C:\\Users\\AYUSH\\.gemini\\antigravity\\brain\\eb524da1-36c2-455e-b905-25dcbbdf0e09';

export function ensureDirs() {
  fs.mkdirSync(AFTER_DIR, { recursive: true });
  fs.mkdirSync(RECORDINGS_DIR, { recursive: true });
  fs.mkdirSync(BRAIN_DIR, { recursive: true });
}

export async function saveReviewScreenshot(page: Page, filename: string, alsoToBrain = false) {
  ensureDirs();
  const afterPath = path.join(AFTER_DIR, filename);
  await page.screenshot({ path: afterPath });
  if (alsoToBrain) {
    const brainPath = path.join(BRAIN_DIR, filename);
    await page.screenshot({ path: brainPath });
  }
  return afterPath;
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
  const skipBtn = page.locator('#skip-intro-btn, [data-skip-intro], button:has-text("Skip")').first();
  try {
    if (await skipBtn.isVisible({ timeout: 2500 })) {
      await skipBtn.click();
      await page.waitForTimeout(300);
    }
  } catch {
    // Intro may already be complete or skipped via reduced-motion / hash
  }
}

export async function scrollToSection(page: Page, sectionId: string) {
  await page.evaluate((id) => {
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
