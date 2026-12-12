import { test, expect } from '@playwright/test';
import { scrollToSection, skipIntroIfVisible } from './helpers';

test.describe('Midnight Studio: Unreal Edition features & interactive labs', () => {
  test('Reusable Object Inspection, Photo Mode & Terminal diagnostics work cleanly with zero weather/assembly clutter', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/#hero', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await page.waitForTimeout(450);

    // Ensure removed weather buttons and robot explode assembly button do not exist
    await expect(page.locator('[data-atmo]')).toHaveCount(0);
    await expect(page.locator('#robot-assembly-btn')).toHaveCount(0);

    // 1. Inspect 3D Object (Robot) -> verify spec banner opens, Escape closes cleanly
    await page.locator('[data-inspect="robot"]').click();
    const banner = page.locator('#desk-inspect-banner');
    await expect(banner).toBeVisible();
    await expect(page.locator('#desk-inspect-title')).toContainText('Mini Companion Robot');
    await page.keyboard.press('Escape');
    await expect(banner).toBeHidden();

    // 2. Studio Terminal new verified commands (stats + discoveries)
    await page.locator('#studio-terminal-toggle').click();
    await expect(page.locator('#studio-terminal-panel')).toBeVisible();
    await page.locator('[data-term-cmd="stats"]').click();
    await expect(page.locator('#studio-terminal-output')).toContainText(/Quality:/i);
    await page.locator('[data-term-cmd="discoveries"]').click();
    await expect(page.locator('#studio-terminal-output')).toContainText(/Midnight Engineer/i);
    await page.locator('[data-term-cmd="exit"]').click();
    await expect(page.locator('#studio-terminal-panel')).toBeHidden();

    // 3. Photo Mode hides decorative overlays cleanly & exports local PNG
    await page.locator('#hero-photo-btn').click();
    await expect(page.locator('body')).toHaveClass(/photo-mode/);
    await expect(page.locator('#photo-mode-bar')).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#photo-capture-btn').click(),
    ]);
    expect(download.suggestedFilename()).toContain('.png');
    await page.keyboard.press('Escape');
    await expect(page.locator('#photo-mode-bar')).toBeHidden();
    await expect(page.locator('body')).not.toHaveClass(/photo-mode/);

    expect(pageErrors).toEqual([]);
  });

  test('Interactive 2D Neural Playground trains real MLP epochs, updates loss/metrics & cancels cleanly on close', async ({
    page,
  }) => {
    await page.goto('/#who-i-am', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);

    await page.locator('#open-neural-lab-btn').click();
    await expect(page.locator('#modal-backdrop')).toBeVisible();
    await expect(page.locator('#npg-boundary-canvas')).toBeVisible();
    await expect(page.locator('#npg-network-svg')).toBeVisible();
    await expect(page.locator('#npg-loss-canvas')).toBeVisible();

    await expect(page.locator('#npg-metrics')).toContainText('Epoch 0');
    await page.locator('#npg-step-btn').click();
    await expect(page.locator('#npg-metrics')).toContainText('Epoch 10');

    // Run live async training briefly & pause
    await page.locator('#npg-train-btn').click();
    await page.waitForTimeout(350);
    await page.locator('#npg-train-btn').click();
    const metricsAfter = await page.locator('#npg-metrics').textContent();
    expect(metricsAfter).toMatch(/Epoch [1-9]\d+/);

    // Click to add custom point & reset cleanly
    await page.locator('#npg-boundary-canvas').click({ position: { x: 80, y: 80 } });
    await page.locator('#npg-reset-btn').click();
    await expect(page.locator('#npg-metrics')).toContainText('Epoch 0');

    await page.locator('#modal-close-btn').click();
    await expect(page.locator('#modal-backdrop')).toBeHidden();
  });

  test('ULPIN Section Cut, Director Tour, Audio Toggle & 5-Tier Graphics work cleanly', async ({
    page,
  }) => {
    await page.goto('/#ulpin', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await scrollToSection(page, 'ulpin');

    // ULPIN Section Cut slider
    const cutSlider = page.locator('#ulpin-cut');
    await expect(cutSlider).toHaveValue('1');
    await cutSlider.fill('0.55');
    await cutSlider.dispatchEvent('input');
    await expect(cutSlider).toHaveValue('0.55');
    await page.locator('#ulpin-reset-btn').click();
    await expect(cutSlider).toHaveValue('1');

    // Footer utilities: 5-tier Graphics cycle, Default-Off Audio toggle & Director Tour
    await scrollToSection(page, 'contact');
    const gfxBtn = page.locator('#gfx-quality-btn');
    await expect(gfxBtn).toHaveText('Graphics: Auto');
    await gfxBtn.click();
    await expect(gfxBtn).toHaveText('Graphics: Medium');
    await gfxBtn.click();
    await expect(gfxBtn).toHaveText('Graphics: High');
    await gfxBtn.click();
    await expect(gfxBtn).toHaveText('Graphics: Ultra');
    await gfxBtn.click();
    await expect(gfxBtn).toHaveText('Graphics: Low');
    await gfxBtn.click();
    await expect(gfxBtn).toHaveText('Graphics: Auto');

    const soundBtn = page.locator('#studio-sound-btn');
    await expect(soundBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(soundBtn).toHaveText('Audio: Off');
    await soundBtn.click();
    await expect(soundBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(soundBtn).toHaveText('Audio: On');
    await soundBtn.click();
    await expect(soundBtn).toHaveAttribute('aria-pressed', 'false');

    // Guided Director Tour (never auto-runs on load; exits immediately on Escape)
    await expect(page.locator('#director-banner')).toBeHidden();
    await page.locator('#director-start-btn').click();
    await expect(page.locator('#director-banner')).toBeVisible();
    await expect(page.locator('#director-step-label')).toContainText('01 / MIDNIGHT ROOM');
    await page.locator('#director-next-btn').click();
    await expect(page.locator('#director-step-label')).toContainText('02 / TERRITORY RUNNER');
    await page.keyboard.press('Escape');
    await expect(page.locator('#director-banner')).toBeHidden();
  });
});
