import { test, expect } from '@playwright/test';
import { measureFrameTiming, scrollToSection, skipIntroIfVisible } from './helpers';
import * as fs from 'node:fs';
import * as path from 'node:path';

test.describe('Performance, frame timing, asset sizes & Plain View pause', () => {
  test('measures load time, frame timing on 3D sections, and Plain View WebGL pause', async ({ page }) => {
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
    const terrTiming = await measureFrameTiming(page, 900);
    expect(terrTiming.frames).toBeGreaterThan(5);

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

    // Write raw perf metrics to docs/swarm-review/perf-metrics.json for final report
    const modelsDir = path.resolve(process.cwd(), 'public/models');
    const modelSizes: Record<string, number> = {};
    if (fs.existsSync(modelsDir)) {
      for (const f of fs.readdirSync(modelsDir)) {
        modelSizes[f] = fs.statSync(path.join(modelsDir, f)).size;
      }
    }
    fs.mkdirSync(path.resolve(process.cwd(), 'docs/swarm-review'), { recursive: true });
    fs.writeFileSync(
      path.resolve(process.cwd(), 'docs/swarm-review/perf-metrics.json'),
      JSON.stringify({ navTiming, heroTiming, terrTiming, modelSizes }, null, 2)
    );
  });
});
