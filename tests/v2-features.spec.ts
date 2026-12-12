import { test, expect } from '@playwright/test';
import { attachErrorCollectors, scrollToSection, skipIntroIfVisible } from './helpers';

test.describe('Portfolio V2.0 — Standalone Case Studies, Command Palette, Play Demo, X-Ray & Anti-Cheat ML Lab', () => {
  test('standalone crawlable project pages render complete content with self-referencing canonicals', async ({
    page,
  }) => {
    const { pageErrors } = attachErrorCollectors(page);

    await page.goto('/projects/territory-runner/', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveTitle(/Territory Runner — Case Study/);
    const trCanonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(trCanonical).toBe('https://www.ayusharya.online/projects/territory-runner');
    await expect(page.locator('h1')).toHaveText('Territory Runner');
    await expect(page.locator('figure img')).toHaveCount(3);

    await page.goto('/projects/3d-ulpin/', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveTitle(/3D ULPIN — Case Study/);
    const ulCanonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(ulCanonical).toBe('https://www.ayusharya.online/projects/3d-ulpin');
    await expect(page.locator('h1')).toHaveText('3D ULPIN');
    await expect(page.locator('figure img')).toHaveCount(1);

    expect(pageErrors).toEqual([]);
  });

  test('Command Palette lazy-loads on Ctrl+K, searches verified data, and launches Anti-Cheat ML Lab', async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    const lazyChunks: string[] = [];
    page.on('request', (req) => {
      const u = req.url();
      if (u.includes('CommandPalette') || u.includes('antiCheatLab')) {
        lazyChunks.push(u);
      }
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#hero', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await page.waitForTimeout(300);

    // Zero ML or Command Palette chunks fetched prior to user action
    expect(lazyChunks).toEqual([]);

    // Open Command Palette via Ctrl+K
    await page.keyboard.press('Control+k');
    await expect(page.locator('#cmd-palette-backdrop')).toBeVisible();
    expect(lazyChunks.some((u) => u.includes('CommandPalette'))).toBe(true);

    // Unmatched query must honestly show empty result without inventing info
    const searchInput = page.locator('#cmd-palette-input');
    await searchInput.fill('nonexistentquantumcompilerxyz');
    await expect(page.locator('#cmd-palette-list .cmd-empty')).toContainText(
      /No verified portfolio record matches/i
    );

    // Search for ML Lab and launch it cleanly
    await searchInput.fill('Anti-Cheat ML');
    await expect(page.locator('#cmd-palette-list .cmd-item').first()).toContainText(
      /GPS Anti-Cheat ML Intelligence Lab/i
    );
    await page.locator('#cmd-palette-list .cmd-item').first().click();

    await expect(page.locator('#modal-backdrop')).toBeVisible();
    await expect(page.locator('#ml-anticheat-lab')).toBeVisible();
    expect(lazyChunks.some((u) => u.includes('antiCheatLab'))).toBe(true);

    // Compare Normal vs GPS Jump vs Vehicle live inference
    const verdict = page.locator('#ml-verdict-box .ml-verdict-title');
    await expect(verdict).toContainText(/Consistent with Foot Movement/i);

    await page.locator('[data-ml-preset="gpsJump"]').click();
    await expect(verdict).toContainText(/Anomalous Kinematics/i);

    await page.locator('[data-ml-preset="vehicle"]').click();
    await expect(verdict).toContainText(/Anomalous Kinematics/i);

    await page.keyboard.press('Escape');
    await expect(page.locator('#modal-backdrop')).toBeHidden();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Territory Runner Play Demo WASD controls and 3D ULPIN X-Ray toggle work without page scroll bleed', async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#territory', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await page.waitForTimeout(450);

    // Activate Play Demo
    const playBtn = page.locator('#terr-play-btn');
    await playBtn.click();
    await expect(playBtn).toHaveText('Exit Play');
    await expect(page.locator('#terr-play-pad')).toBeVisible();

    const scrollBefore = await page.evaluate(() => Math.round(window.scrollY));
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(450);
    await page.keyboard.up('KeyW');
    await page.keyboard.down('ArrowDown');
    await page.waitForTimeout(250);
    await page.keyboard.up('ArrowDown');
    const scrollAfter = await page.evaluate(() => Math.round(window.scrollY));
    expect(Math.abs(scrollAfter - scrollBefore)).toBeLessThanOrEqual(4);
    await expect(page.locator('#terr-area')).not.toHaveText('0 m² · Ready');

    await playBtn.click();
    await expect(playBtn).toHaveText('Play Demo');

    // Scroll to 3D ULPIN and test X-Ray toggle
    await scrollToSection(page, 'ulpin');
    const xrayBtn = page.locator('#ulpin-xray-btn');
    await xrayBtn.click();
    await expect(xrayBtn).toHaveClass(/active/);
    await xrayBtn.click();
    await expect(xrayBtn).not.toHaveClass(/active/);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
