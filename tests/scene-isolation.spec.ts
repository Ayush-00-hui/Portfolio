import { test, expect } from '@playwright/test';
import { scrollToSection, skipIntroIfVisible } from './helpers';

test.describe('Scene isolation, bounded viewports & reversible project transitions', () => {
  test('each 3D section has a bounded viewport, TransitionOverlay is non-blocking, and rapid/reverse scroll never overlaps', async ({ page }) => {
    await page.goto('/#hero', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await page.waitForTimeout(400);

    const viewports = ['#territory-viewport', '#ulpin-viewport', '#robot-viewport'];
    for (const sel of viewports) {
      const box = await page.locator(sel).boundingBox();
      expect(box, `Viewport ${sel} must have non-zero bounding box`).not.toBeNull();
      expect(box!.width).toBeGreaterThan(100);
      expect(box!.height).toBeGreaterThan(100);
    }

    // TransitionOverlay canvas must have pointer-events: none if mounted
    const overlayStyle = await page.evaluate(() => {
      const c = document.querySelector('canvas[data-transition-overlay="true"]') as HTMLElement | null;
      if (!c) return { exists: false, pointerEvents: 'none' };
      return { exists: true, pointerEvents: window.getComputedStyle(c).pointerEvents };
    });
    expect(overlayStyle.pointerEvents).toBe('none');

    // Territory viewport must not overlap Territory heading/controls
    await scrollToSection(page, 'territory');
    const terrOverlap = await page.evaluate(() => {
      const vp = document.getElementById('territory-viewport')?.getBoundingClientRect();
      const title = document.querySelector('#territory .product-title')?.getBoundingClientRect();
      const bar = document.querySelector('#territory .product-bar')?.getBoundingClientRect();
      if (!vp || !title || !bar) return { ok: false, reason: 'missing elements' };
      const overlapsTitle = !(vp.top >= title.bottom - 2 || vp.bottom <= title.top + 2);
      const overlapsBar = !(vp.top >= bar.bottom - 2 || vp.bottom <= bar.top + 2);
      return { ok: !overlapsTitle && !overlapsBar };
    });
    expect(terrOverlap.ok).toBe(true);

    // Smoothly scroll through Territory -> ULPIN -> Robot and reverse
    await page.evaluate(() => {
      const u = document.getElementById('ulpin');
      if (u) window.scrollTo({ top: u.offsetTop - 200, behavior: 'instant' });
    });
    await page.waitForTimeout(150);

    await scrollToSection(page, 'ulpin');
    const ulpinOverlap = await page.evaluate(() => {
      const vp = document.getElementById('ulpin-viewport')?.getBoundingClientRect();
      const topbar = document.querySelector('#ulpin .arch-topbar')?.getBoundingClientRect();
      const dock = document.querySelector('#ulpin .arch-dock')?.getBoundingClientRect();
      if (!vp || !topbar || !dock) return { ok: false };
      return { ok: vp.top >= topbar.bottom - 2 && vp.bottom <= dock.top + 2 };
    });
    expect(ulpinOverlap.ok).toBe(true);

    // Robot section must NOT contain any ULPIN controls
    await scrollToSection(page, 'robot');
    await expect(page.locator('#robot #ulpin-explode')).toHaveCount(0);
    await expect(page.locator('#robot [data-ulpin-floor]')).toHaveCount(0);

    // Rapid forward and reverse scroll stress check
    const order = ['hero', 'territory', 'ulpin', 'robot', 'after-hours', 'robot', 'ulpin', 'territory', 'hero'];
    for (const id of order) {
      await page.evaluate((sec) => {
        document.getElementById(sec)?.scrollIntoView({ behavior: 'instant', block: 'start' });
      }, id);
      await page.waitForTimeout(80);
    }
    await expect(page.locator('#nexus-canvas')).toBeVisible();
  });
});
