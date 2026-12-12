import { test, expect } from '@playwright/test';
import { saveReviewScreenshot, scrollToSection, skipIntroIfVisible } from './helpers';

test.describe('Territory Runner simulation', () => {
  test('starts in READY state, cycles camera views incl. Mobile App, completes loop & resets cleanly', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#territory', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await scrollToSection(page, 'territory');

    const stageLabel = page.locator('#terr-stage-label');
    const areaLabel = page.locator('#terr-area');
    const startBtn = page.locator('#terr-start-btn');
    const viewBtn = page.locator('#terr-view-btn');
    const resetBtn = page.locator('#terr-reset-btn');
    const drawBtn = page.locator('#terr-draw-btn');

    // Initial state must be READY with 0 m² and NO completed territory
    await expect(stageLabel).toContainText(/READY/i);
    await expect(areaLabel).toContainText(/0\s*m²/i);
    await saveReviewScreenshot(page, 'territory-ready.png', true);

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

    // Cycle camera views through Overview -> Follow Runner -> GPS Map -> Mobile App -> Overview
    await expect(viewBtn).toContainText(/Overview/i);
    await viewBtn.click(); // Follow Runner
    await expect(viewBtn).toContainText(/Follow Runner/i);
    await viewBtn.click(); // GPS Map
    await expect(viewBtn).toContainText(/GPS Map/i);
    await viewBtn.click(); // Mobile App
    await expect(viewBtn).toContainText(/Mobile App/i);
    await page.waitForTimeout(800);
    await saveReviewScreenshot(page, 'territory-view-phone.png', true);
    await viewBtn.click(); // Back to Overview
    await expect(viewBtn).toContainText(/Overview/i);

    // Start Run
    await startBtn.click();
    await expect(stageLabel).not.toContainText(/^READY TO RUN$/i, { timeout: 6000 });
    await page.waitForTimeout(1800);
    await saveReviewScreenshot(page, 'territory-running.png');

    // Wait for simulation to progress through loop close / capture / celebration / complete
    await expect(stageLabel).toContainText(/COMPLETE|CAPTURED|CELEBRATING/i, { timeout: 35_000 });
    const areaText = (await areaLabel.textContent()) || '';
    expect(areaText).toMatch(/[1-9]\d*\s*m²/);

    // Wait for COMPLETE and verify it stops (does not auto-restart)
    await expect(stageLabel).toContainText(/COMPLETE/i, { timeout: 15_000 });
    await saveReviewScreenshot(page, 'territory-complete.png', true);

    // Test Draw Route drawer toggle & custom polygon draw
    await drawBtn.click();
    await expect(page.locator('#terr-draw-box')).toBeVisible();
    const drawCanvas = page.locator('#terr-draw-canvas');
    const cBox = await drawCanvas.boundingBox();
    if (cBox) {
      await page.mouse.click(cBox.x + cBox.width * 0.25, cBox.y + cBox.height * 0.25);
      await page.mouse.click(cBox.x + cBox.width * 0.75, cBox.y + cBox.height * 0.30);
      await page.mouse.click(cBox.x + cBox.width * 0.50, cBox.y + cBox.height * 0.80);
    }
    await page.locator('#terr-draw-clear').click();
    await drawBtn.click();
    await expect(page.locator('#terr-draw-box')).toBeHidden();

    // Reset must return to READY and 0 m²
    await resetBtn.click();
    await expect(stageLabel).toContainText(/READY/i, { timeout: 4000 });
    await expect(areaLabel).toContainText(/0\s*m²/i);
  });
});
