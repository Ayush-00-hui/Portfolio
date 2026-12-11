import { test, expect } from '@playwright/test';
import {
  assertNoHorizontalOverflow,
  attachErrorCollectors,
  saveReviewScreenshot,
  skipIntroIfVisible,
} from './helpers';

const VIEWPORTS = [
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '1536x864', width: 1536, height: 864 },
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1366x768', width: 1366, height: 768 },
  { name: '768x1024', width: 768, height: 1024 },
  { name: '390x844', width: 390, height: 844 },
  { name: '360x800', width: 360, height: 800 },
] as const;

const SECTIONS = ['hero', 'who-i-am', 'territory', 'ulpin', 'robot', 'after-hours', 'experience', 'contact'];

test.describe('Responsive layout across 7 viewports', () => {
  for (const vp of VIEWPORTS) {
    test(`zero horizontal overflow and bounded sections at ${vp.name}`, async ({ page }) => {
      const { consoleErrors, pageErrors } = attachErrorCollectors(page);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/#who-i-am', { waitUntil: 'domcontentloaded' });
      await skipIntroIfVisible(page);
      await page.waitForTimeout(400);

      await assertNoHorizontalOverflow(page);

      for (const id of SECTIONS) {
        const exists = await page.locator(`#${id}`).count();
        if (exists > 0) {
          await page.evaluate((secId) => {
            document.getElementById(secId)?.scrollIntoView({ behavior: 'instant', block: 'start' });
          }, id);
          await page.waitForTimeout(250);
          await assertNoHorizontalOverflow(page);
        }
      }

      if (vp.name === '1440x900' || vp.name === '390x844') {
        await page.evaluate(() => {
          document.getElementById('robot')?.scrollIntoView({ behavior: 'instant', block: 'start' });
        });
        await page.waitForTimeout(300);
        await saveReviewScreenshot(page, `responsive-robot-${vp.name}.png`);
      }

      expect(pageErrors, `Uncaught page errors at ${vp.name}`).toEqual([]);
      // Allow zero console errors (filter out external network errors if offline)
      const fatalConsole = consoleErrors.filter((e) => !e.includes('youtube.com') && !e.includes('ERR_NAME_NOT_RESOLVED'));
      expect(fatalConsole, `Console errors at ${vp.name}`).toEqual([]);
    });
  }
});
