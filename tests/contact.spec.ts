import { test, expect } from '@playwright/test';
import { scrollToSection, skipIntroIfVisible } from './helpers';

test.describe('Contact section final CTA & interactive backdrop', () => {
  test('renders refined hierarchy, metadata chips, 3 social tiles, Copy Email feedback, and torch-reactive canvas', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/#contact', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await scrollToSection(page, 'contact');

    const footerStage = page.locator('#contact .footer-stage');
    await expect(footerStage).toBeVisible();

    // Eyebrow & restrained metadata chips
    await expect(footerStage.locator('.sec-kicker')).toHaveText('CONTACT');
    await expect(footerStage.locator('.footer-meta-chips .meta-chip')).toHaveCount(4);

    // Primary Email CTA, Copy Email, and View Résumé
    const emailCta = footerStage.locator('.footer-primary-cta');
    await expect(emailCta).toHaveAttribute('href', 'mailto:ayusharya.25a@gmail.com');

    const copyBtn = page.locator('#copy-email-btn');
    await expect(copyBtn).toHaveAttribute('data-copied', 'false');
    await copyBtn.click();
    await expect(copyBtn).toHaveAttribute('data-copied', 'true');
    await expect(copyBtn).toHaveClass(/is-copied/);
    await expect(copyBtn.locator('.copy-label')).toHaveText('Copied');
    await expect(copyBtn.locator('.copy-label')).toHaveText('Copy Email', { timeout: 3500 });
    await expect(copyBtn).toHaveAttribute('data-copied', 'false');

    // 3 social tiles with label, bold value, helper text, and directional SVG arrow
    const cards = footerStage.locator('.contact-card');
    await expect(cards).toHaveCount(3);
    for (let i = 0; i < 3; i++) {
      await expect(cards.nth(i).locator('.contact-card-label')).toBeVisible();
      await expect(cards.nth(i).locator('.contact-card-val')).toBeVisible();
      await expect(cards.nth(i).locator('.contact-card-helper')).toBeVisible();
      await expect(cards.nth(i).locator('.contact-card-arrow svg')).toBeVisible();
    }

    // Subtle torch-reactive architectural backdrop
    const bgCanvas = page.locator('#contact-voxel-canvas');
    await expect(bgCanvas).toBeVisible();
    const box = await bgCanvas.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.35);
      await page.waitForTimeout(260);
      const hasLitPixels = await bgCanvas.evaluate((el) => {
        const c = el as HTMLCanvasElement;
        const ctx = c.getContext('2d');
        if (!ctx) return false;
        const data = ctx.getImageData(
          Math.floor(c.width * 0.65),
          Math.floor(c.height * 0.12),
          Math.max(10, Math.floor(c.width * 0.3)),
          Math.max(10, Math.floor(c.height * 0.5))
        ).data;
        let maxWarm = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] > 20 && data[i] > data[i + 2] + 8) {
            maxWarm = Math.max(maxWarm, data[i]);
          }
        }
        return maxWarm > 100;
      });
      expect(hasLitPixels).toBeTruthy();
    }

    // Closing note and utility footer pills remain present
    await expect(footerStage.locator('.footer-closing-note')).toContainText('Built with curiosity');
    await expect(page.locator('#gfx-quality-btn')).toBeVisible();
    await expect(page.locator('#replay-intro-btn')).toBeVisible();
  });
});
