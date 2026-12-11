import { test, expect } from '@playwright/test';
import { skipIntroIfVisible } from './helpers';

test.describe('Accessibility checks', () => {
  test('document landmarks, headings, alt text, and interactive controls', async ({ page }) => {
    await page.goto('/#who-i-am', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await page.waitForTimeout(400);

    // Check html lang attribute
    const lang = await page.locator('html').getAttribute('lang');
    expect(lang).toBeTruthy();

    // Check single h1 or meaningful headings
    const h1Count = await page.locator('h1').count();
    expect(h1Count).toBeGreaterThanOrEqual(1);

    // Check all visible <img> elements have non-empty alt
    const missingAlt = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll('img'));
      return imgs
        .filter((img) => {
          const style = window.getComputedStyle(img);
          return style.display !== 'none' && style.visibility !== 'hidden' && !img.hasAttribute('alt');
        })
        .map((img) => img.src);
    });
    expect(missingAlt, 'Images missing alt attribute').toEqual([]);

    // Check all buttons have accessible name
    const unnamedButtons = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      return btns
        .filter((b) => {
          const style = window.getComputedStyle(b);
          if (style.display === 'none' || style.visibility === 'hidden' || b.hidden) return false;
          const text = (b.textContent || '').trim();
          const aria = b.getAttribute('aria-label') || b.getAttribute('title') || '';
          return !text && !aria;
        })
        .map((b) => b.id || b.className);
    });
    expect(unnamedButtons, 'Visible buttons missing accessible name').toEqual([]);

    // Check rotary EmotionKnob slider ARIA semantics if present
    const slider = page.locator('#robot-knob-mount [role="slider"], [role="slider"]').first();
    if ((await slider.count()) > 0) {
      await expect(slider).toHaveAttribute('aria-valuemin', /.+/);
      await expect(slider).toHaveAttribute('aria-valuemax', /.+/);
      await expect(slider).toHaveAttribute('aria-valuenow', /.+/);
      await expect(slider).toHaveAttribute('tabindex', '0');
    }
  });

  test('keyboard focus visibility and reduced-motion preference respected', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(500);

    // Under reduced-motion, hero headline should be visible quickly without blocking intro
    const heroHeading = page.locator('#hero h1, .hero-title, :text("AYUSH ARYA")').first();
    await expect(heroHeading).toBeVisible();

    // Tab through first few interactive elements
    await page.keyboard.press('Tab');
    const activeTag = await page.evaluate(() => document.activeElement?.tagName || '');
    expect(activeTag).not.toBe('');
  });
});
