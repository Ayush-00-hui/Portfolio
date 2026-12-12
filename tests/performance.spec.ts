import { test, expect } from '@playwright/test';
import { measureFrameTiming, RELEASE_V2_DIR, scrollToSection, skipIntroIfVisible } from './helpers';
import * as fs from 'node:fs';
import * as path from 'node:path';

test.describe('Performance, frame timing, asset sizes & Plain View pause', () => {
  test('measures load time, frame timing across Hero & Selected Work chapters, and Plain View WebGL pause', async ({
    page,
  }) => {
    await page.goto('/#hero', { waitUntil: 'load' });
    await skipIntroIfVisible(page);
    await page.waitForTimeout(500);

    const navTiming = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
      return nav
        ? {
            domContentLoadedMs: Math.round(nav.domContentLoadedEventEnd),
            loadEventMs: Math.round(nav.loadEventEnd),
          }
        : null;
    });
    expect(navTiming).not.toBeNull();
    expect(navTiming!.loadEventMs).toBeLessThan(15_000);

    const heroTiming = await measureFrameTiming(page, 900);
    expect(heroTiming.frames).toBeGreaterThan(5);

    await scrollToSection(page, 'territory');
    const territoryTiming = await measureFrameTiming(page, 900);
    expect(territoryTiming.frames).toBeGreaterThan(5);

    await scrollToSection(page, 'ulpin');
    const ulpinTiming = await measureFrameTiming(page, 900);
    expect(ulpinTiming.frames).toBeGreaterThan(5);

    await scrollToSection(page, 'robot');
    const robotTiming = await measureFrameTiming(page, 900);
    expect(robotTiming.frames).toBeGreaterThan(5);

    // Toggle Plain View -> WebGL canvas should hide / pause
    const plainBtn = page.locator('#plain-view-btn');
    await plainBtn.click();
    await expect(plainBtn).toHaveAttribute('aria-pressed', 'true');
    const canvasHidden = await page.evaluate(() => {
      const c = document.getElementById('nexus-canvas');
      if (!c) return false;
      const st = window.getComputedStyle(c);
      return st.display === 'none' || st.visibility === 'hidden' || document.body.classList.contains('plain-view');
    });
    expect(canvasHidden).toBe(true);

    // Toggle Plain View back off
    await plainBtn.click();
    await expect(plainBtn).toHaveAttribute('aria-pressed', 'false');

    // Write raw perf metrics to docs/swarm-review/release-v2/perf-metrics.json (merge dev & preview keys if run separately)
    const modelsDir = path.resolve(process.cwd(), 'public/models');
    const modelSizes: Record<string, number> = {};
    if (fs.existsSync(modelsDir)) {
      for (const f of fs.readdirSync(modelsDir)) {
        modelSizes[f] = fs.statSync(path.join(modelsDir, f)).size;
      }
    }
    fs.mkdirSync(RELEASE_V2_DIR, { recursive: true });
    const metricsPath = path.join(RELEASE_V2_DIR, 'perf-metrics.json');
    const mode = process.env.PW_PREVIEW === '1' ? 'preview' : 'dev';
    let existing: Record<string, unknown> = {};
    if (fs.existsSync(metricsPath)) {
      try {
        existing = JSON.parse(fs.readFileSync(metricsPath, 'utf8'));
      } catch {
        existing = {};
      }
    }
    existing[mode] = {
      capturedAt: new Date().toISOString(),
      navTiming,
      heroTiming,
      territoryTiming,
      ulpinTiming,
      robotTiming,
    };
    existing.modelSizes = modelSizes;
    fs.writeFileSync(metricsPath, JSON.stringify(existing, null, 2));
  });
});
