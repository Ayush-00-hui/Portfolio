import { test, expect } from '@playwright/test';
import { scrollToSection, skipIntroIfVisible } from './helpers';

test.describe('Navigation, hash state & case study restore', () => {
  test('deterministic active section on nav click, hash reload, and browser back/forward', async ({ page }) => {
    await page.goto('/#territory', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await page.waitForTimeout(500);

    // Active nav link should reflect Work (#selected-work)
    const workNav = page.locator('.main-nav a[data-sec="selected-work"]');
    await expect(workNav).toHaveClass(/active/);
    await expect(page.locator('#selected-work')).toHaveAttribute('data-active-project', 'territory');

    // Click #after-hours nav link
    const afterNav = page.locator('.main-nav a[data-sec="after-hours"]');
    await afterNav.click();
    await page.waitForTimeout(600);
    expect(page.url()).toContain('#after-hours');
    await expect(afterNav).toHaveClass(/active/);

    // Navigate to #ulpin and reload -> stays on #ulpin
    await page.goto('/#ulpin', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(550);
    expect(page.url()).toContain('#ulpin');
    await expect(page.locator('#selected-work')).toHaveAttribute('data-active-project', 'ulpin');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(550);
    expect(page.url()).toContain('#ulpin');
    await expect(page.locator('#selected-work')).toHaveAttribute('data-active-project', 'ulpin');

    // Navigate to #robot directly -> activates Robot chapter
    await page.goto('/#robot', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(550);
    expect(page.url()).toContain('#robot');
    await expect(page.locator('#selected-work')).toHaveAttribute('data-active-project', 'robot');

    // Browser back -> returns to #ulpin
    await page.goBack();
    await page.waitForTimeout(550);
    expect(page.url()).toContain('#ulpin');

    // Browser forward -> returns to #robot
    await page.goForward();
    await page.waitForTimeout(550);
    expect(page.url()).toContain('#robot');
  });

  test('case study modal restores #ulpin for 3D ULPIN and #territory for Territory Runner', async ({ page }) => {
    await page.goto('/#ulpin', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await scrollToSection(page, 'ulpin');

    // Open 3D ULPIN case study
    await page.locator('#ulpin [data-open-study="3d-ulpin"]').click();
    await expect(page.locator('#modal-backdrop')).toBeVisible();
    await expect(page.locator('#modal-title')).toContainText(/ULPIN/i);
    expect(page.url()).toContain('#case-study=3d-ulpin');

    // Close modal -> MUST restore #ulpin, NOT #territory
    await page.locator('#modal-close-btn').click();
    await expect(page.locator('#modal-backdrop')).toBeHidden();
    await page.waitForTimeout(300);
    expect(page.url()).toContain('#ulpin');
    expect(page.url()).not.toContain('#territory');

    // Switch to Territory Runner and test Territory Runner case study -> restores #territory
    await page.locator('.work-tab[data-chapter-target="territory"]').click();
    await page.waitForTimeout(650);
    await page.locator('#territory [data-open-study="territory-runner"]').click();
    await expect(page.locator('#modal-backdrop')).toBeVisible();
    expect(page.url()).toContain('#case-study=territory-runner');

    await page.locator('#modal-close-btn').click();
    await expect(page.locator('#modal-backdrop')).toBeHidden();
    await page.waitForTimeout(300);
    expect(page.url()).toContain('#territory');
  });
});
