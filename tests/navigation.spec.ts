import { test, expect } from '@playwright/test';
import { skipIntroIfVisible } from './helpers';

test.describe('Navigation, hash state & case study restore', () => {
  test('deterministic active section on nav click, hash reload, and browser back/forward', async ({ page }) => {
    await page.goto('/#territory', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await page.waitForTimeout(450);

    // Active nav link should reflect #territory
    const terrNav = page.locator('.main-nav a[data-sec="territory"]');
    await expect(terrNav).toHaveClass(/active/);

    // Click #after-hours nav link
    const afterNav = page.locator('.main-nav a[data-sec="after-hours"]');
    await afterNav.click();
    await page.waitForTimeout(500);
    expect(page.url()).toContain('#after-hours');
    await expect(afterNav).toHaveClass(/active/);

    // Navigate to #ulpin and reload -> stays on #ulpin
    await page.goto('/#ulpin', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(500);
    expect(page.url()).toContain('#ulpin');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(500);
    expect(page.url()).toContain('#ulpin');

    // Browser back -> returns to #after-hours
    await page.goBack();
    await page.waitForTimeout(450);
    expect(page.url()).toContain('#after-hours');

    // Browser forward -> returns to #ulpin
    await page.goForward();
    await page.waitForTimeout(450);
    expect(page.url()).toContain('#ulpin');
  });

  test('case study modal restores #ulpin for 3D ULPIN and #territory for Territory Runner', async ({ page }) => {
    await page.goto('/#ulpin', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await page.waitForTimeout(400);

    // Open 3D ULPIN case study
    await page.locator('#ulpin [data-open-study="3d-ulpin"]').click();
    await expect(page.locator('#modal-backdrop')).toBeVisible();
    await expect(page.locator('#modal-title')).toContainText(/ULPIN/i);
    expect(page.url()).toContain('#case-study=3d-ulpin');

    // Close modal -> MUST restore #ulpin, NOT #territory
    await page.locator('#modal-close-btn').click();
    await expect(page.locator('#modal-backdrop')).toBeHidden();
    await page.waitForTimeout(250);
    expect(page.url()).toContain('#ulpin');
    expect(page.url()).not.toContain('#territory');

    // Now test Territory Runner case study -> restores #territory
    await page.locator('.main-nav a[data-sec="territory"]').click();
    await page.waitForTimeout(450);
    await page.locator('#territory [data-open-study="territory-runner"]').click();
    await expect(page.locator('#modal-backdrop')).toBeVisible();
    expect(page.url()).toContain('#case-study=territory-runner');

    await page.locator('#modal-close-btn').click();
    await expect(page.locator('#modal-backdrop')).toBeHidden();
    await page.waitForTimeout(250);
    expect(page.url()).toContain('#territory');
  });
});
