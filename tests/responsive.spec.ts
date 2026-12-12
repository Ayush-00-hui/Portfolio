import { test, expect } from '@playwright/test';
import {
  assertHeaderNotClipped,
  assertNoHorizontalOverflow,
  attachErrorCollectors,
  saveReviewScreenshot,
  scrollToSection,
  skipIntroIfVisible,
} from './helpers';

const VIEWPORTS = [
  { name: '2560x1440', width: 2560, height: 1440 },
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1366x768', width: 1366, height: 768 },
  { name: '768x1024', width: 768, height: 1024 },
  { name: '430x932', width: 430, height: 932 },
  { name: '390x844', width: 390, height: 844 },
  { name: '360x800', width: 360, height: 800 },
] as const;

const SECTIONS = ['hero', 'who-i-am', 'territory', 'ulpin', 'robot', 'after-hours', 'experience', 'credentials', 'contact'];

test.describe('Responsive layout across all 6 required viewports', () => {
  for (const vp of VIEWPORTS) {
    test(`zero overflow, zero header Plain View clipping, bounded viewports & evidence at ${vp.name}`, async ({
      page,
    }) => {
      const { consoleErrors, pageErrors } = attachErrorCollectors(page);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/#who-i-am', { waitUntil: 'domcontentloaded' });
      await skipIntroIfVisible(page);
      await page.waitForTimeout(450);

      await assertNoHorizontalOverflow(page);
      await assertHeaderNotClipped(page);

      // Scroll through Hero and save Hero evidence per viewport
      await scrollToSection(page, 'hero');
      await page.waitForTimeout(350);
      await assertNoHorizontalOverflow(page);
      await assertHeaderNotClipped(page);
      await saveReviewScreenshot(page, `vp-hero-${vp.name}.png`);

      // Check all sections + capture Selected Work evidence
      for (const id of SECTIONS) {
        if (id === 'hero') continue;
        await scrollToSection(page, id);
        await page.waitForTimeout(250);
        await assertNoHorizontalOverflow(page);
        await assertHeaderNotClipped(page);

        if (id === 'territory') {
          await saveReviewScreenshot(page, `vp-territory-${vp.name}.png`);
        } else if (id === 'robot') {
          await saveReviewScreenshot(page, `vp-robot-${vp.name}.png`);
        }
      }

      // On <= 900px viewports verify stacked mobile viewports; on > 900px verify #work-stage-viewport
      if (vp.width <= 900) {
        await scrollToSection(page, 'territory');
        await expect(page.locator('#territory-mobile-viewport')).toBeVisible();
        await expect(page.locator('#ulpin-mobile-viewport')).toBeVisible();
        await expect(page.locator('#robot-mobile-viewport')).toBeVisible();
      } else {
        await scrollToSection(page, 'territory');
        await expect(page.locator('#work-stage-viewport')).toBeVisible();
      }

      expect(pageErrors, `Uncaught page errors at ${vp.name}`).toEqual([]);
      const fatalConsole = consoleErrors.filter(
        (e) => !e.includes('youtube.com') && !e.includes('ERR_NAME_NOT_RESOLVED')
      );
      expect(fatalConsole, `Console errors at ${vp.name}`).toEqual([]);
    });
  }
});
