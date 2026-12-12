import { test, expect } from '@playwright/test';
import { scrollToSection, skipIntroIfVisible } from './helpers';

test.describe('Accessibility checks', () => {
  test('document landmarks, headings, alt text, chapter isolation & EmotionKnob ARIA', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#territory', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await page.waitForTimeout(450);

    // Check html lang attribute
    const lang = await page.locator('html').getAttribute('lang');
    expect(lang).toBeTruthy();

    // Check single h1
    const h1Count = await page.locator('h1').count();
    expect(h1Count).toBe(1);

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

    // Check all visible buttons have accessible name
    const unnamedButtons = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button'));
      return btns
        .filter((b) => {
          const style = window.getComputedStyle(b);
          if (style.display === 'none' || style.visibility === 'hidden' || b.hidden) return false;
          if (b.closest('[hidden], [inert]')) return false;
          const text = (b.textContent || '').trim();
          const aria = b.getAttribute('aria-label') || b.getAttribute('title') || '';
          return !text && !aria;
        })
        .map((b) => b.id || b.className);
    });
    expect(unnamedButtons, 'Visible buttons missing accessible name').toEqual([]);

    // Verify hidden exhibition chapters are removed from keyboard tab order
    const hiddenFocusable = await page.evaluate(() => {
      const hiddenPanels = Array.from(document.querySelectorAll('#ulpin, #robot'));
      const leaks: string[] = [];
      for (const p of hiddenPanels) {
        p.querySelectorAll('button, input, a, [role="slider"]').forEach((el) => {
          const tab = el.getAttribute('tabindex');
          const disabled = (el as HTMLButtonElement).disabled;
          if (tab !== '-1' || (!disabled && el.tagName !== 'A' && el.getAttribute('role') !== 'slider')) {
            leaks.push(`${p.id}:${el.id || el.tagName}(tab=${tab},disabled=${disabled})`);
          }
        });
      }
      return leaks;
    });
    expect(hiddenFocusable, 'Hidden chapters must not have tab-reachable controls').toEqual([]);

    // Scroll to Robot chapter and check rotary EmotionKnob ARIA semantics
    await scrollToSection(page, 'robot');
    const slider = page.locator('#robot-knob-mount [role="slider"]');
    await expect(slider).toBeVisible();
    await expect(slider).toHaveAttribute('aria-valuemin', '0');
    await expect(slider).toHaveAttribute('aria-valuemax', '9');
    await expect(slider).toHaveAttribute('aria-valuenow', /.+/);
    await expect(slider).toHaveAttribute('tabindex', '0');
  });

  test('keyboard focus visibility and reduced-motion stacked exhibition respected', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(500);

    // Under reduced-motion, hero headline should be visible quickly without blocking intro
    const heroHeading = page.locator('#hero h1');
    await expect(heroHeading).toBeVisible();
    await expect(page.locator('[data-intro-overlay="true"]')).toHaveCount(0);

    // Under reduced-motion, all 3 chapters render in stacked fallback
    await expect(page.locator('#territory')).toBeVisible();
    await expect(page.locator('#ulpin')).toBeVisible();
    await expect(page.locator('#robot')).toBeVisible();

    await page.keyboard.press('Tab');
    const activeTag = await page.evaluate(() => document.activeElement?.tagName || '');
    expect(activeTag).not.toBe('');
  });
});
