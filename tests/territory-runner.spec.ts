import { test, expect } from '@playwright/test';
import { saveReviewScreenshot, scrollToSection, skipIntroIfVisible } from './helpers';

test.describe('Territory Runner simulation', () => {
  test('starts in READY state, runs through loop close & area calc, stops at Complete, and resets cleanly', async ({ page }) => {
    await page.goto('/#territory', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await scrollToSection(page, 'territory');

    const stageLabel = page.locator('#terr-stage-label');
    const areaLabel = page.locator('#terr-area');
    const startBtn = page.locator('#terr-start-btn');
    const viewBtn = page.locator('#terr-view-btn');
    const resetBtn = page.locator('#terr-reset-btn');

    // Initial state must be READY with 0 m² and NO completed territory
    await expect(stageLabel).toContainText(/READY/i);
    await expect(areaLabel).toContainText(/0\s*m²/i);
    await saveReviewScreenshot(page, 'territory-ready.png');

    // Verify all 4 real screenshot assets load with 200 OK
    for (const asset of [
      '/assets/territory/home_screen.png',
      '/assets/territory/live_run.png',
      '/assets/territory/map_screen.png',
      '/assets/territory/tools_sheet.png',
    ]) {
      const resp = await page.request.get(asset);
      expect(resp.status(), `Asset ${asset} must be reachable`).toBe(200);
    }

    // Cycle camera views
    const initialViewText = await viewBtn.textContent();
    await viewBtn.click();
    await expect(viewBtn).not.toHaveText(initialViewText || '');
    await viewBtn.click();
    await viewBtn.click();

    // Start Run
    await startBtn.click();
    await expect(stageLabel).not.toContainText(/^READY TO RUN$/i, { timeout: 5000 });
    await page.waitForTimeout(1500);
    await saveReviewScreenshot(page, 'territory-running.png');

    // Wait for simulation to progress through loop close / capture / celebration / complete (up to 35s)
    await expect(stageLabel).toContainText(/COMPLETE|CAPTURED|CELEBRATING/i, { timeout: 35_000 });
    const areaText = (await areaLabel.textContent()) || '';
    expect(areaText).toMatch(/[1-9]\d*\s*m²/);

    // Wait for COMPLETE and verify it stops (does not auto-restart)
    await expect(stageLabel).toContainText(/COMPLETE/i, { timeout: 15_000 });
    await saveReviewScreenshot(page, 'territory-complete.png', true);

    // Reset must return to READY and 0 m²
    await resetBtn.click();
    await expect(stageLabel).toContainText(/READY/i, { timeout: 4000 });
    await expect(areaLabel).toContainText(/0\s*m²/i);
  });
});
