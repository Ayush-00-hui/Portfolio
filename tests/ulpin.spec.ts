import { test, expect } from '@playwright/test';
import { saveReviewScreenshot, scrollToSection, skipIntroIfVisible } from './helpers';

test.describe('3D ULPIN architectural twin', () => {
  test('floors, max explode framing, 2D parcel, underground, rotate, and reset sync UI & 3D state', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#ulpin', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await scrollToSection(page, 'ulpin');

    const explodeSlider = page.locator('#ulpin-explode');
    const btn2d = page.locator('#ulpin-2d-btn');
    const btnUg = page.locator('#ulpin-ug-btn');
    const btnRot = page.locator('#ulpin-rot-btn');
    const btnReset = page.locator('#ulpin-reset-btn');
    const floor1Btn = page.locator('[data-ulpin-floor="1"]');
    const allFloorBtn = page.locator('[data-ulpin-floor="all"]');

    // Max explode
    await explodeSlider.fill('1');
    await explodeSlider.dispatchEvent('input');
    await page.waitForTimeout(550);
    expect(await explodeSlider.inputValue()).toBe('1');
    await saveReviewScreenshot(page, 'ulpin-exploded.png', true);

    // Select Floor 1
    await floor1Btn.click();
    await expect(floor1Btn).toHaveClass(/active/);
    await page.waitForTimeout(300);

    // Toggle 2D Parcel
    await btn2d.click();
    await expect(btn2d).toHaveClass(/active/);
    await page.waitForTimeout(350);

    // Toggle Underground
    const wasUgActive = await btnUg.evaluate((el) => el.classList.contains('active'));
    await btnUg.click();
    if (wasUgActive) {
      await expect(btnUg).not.toHaveClass(/active/);
    } else {
      await expect(btnUg).toHaveClass(/active/);
    }

    // Rotate
    await btnRot.click();
    await page.waitForTimeout(300);

    // Reset must synchronize DOM UI back to default
    await btnReset.click();
    await page.waitForTimeout(450);
    await expect(allFloorBtn).toHaveClass(/active/);
    await expect(btn2d).not.toHaveClass(/active/);
    await expect(btnUg).toHaveClass(/active/);
    expect(Number(await explodeSlider.inputValue())).toBeCloseTo(0.2, 1);

    await saveReviewScreenshot(page, 'ulpin-reset.png');
  });
});
