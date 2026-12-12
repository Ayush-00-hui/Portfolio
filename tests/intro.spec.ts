import { test, expect } from '@playwright/test';
import {
  assertHeaderNotClipped,
  assertNoHorizontalOverflow,
  attachErrorCollectors,
  saveReviewScreenshot,
  scrollToSection,
} from './helpers';

test.describe('Fullscreen Intro ("THE UNEXPECTED ENCOUNTER") & Split Spatial Hero', () => {
  test('plays fullscreen Creeper intro without early hero bleed, shows OH NO., reveals Split Hero + HeroArtwork, and never replays', async ({
    page,
  }) => {
    const { pageErrors } = attachErrorCollectors(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const skipBtn = page.locator('#skip-intro-btn');
    const heroName = page.locator('#hero .hero-name');
    const introOverlay = page.locator('[data-intro-overlay="true"]');

    // Early phase check: while skip button / intro overlay is active, hero-content MUST remain hidden (no early text over Creeper)
    if (await skipBtn.isVisible({ timeout: 2500 }).catch(() => false)) {
      await expect(introOverlay).toBeVisible();
      await expect(introOverlay).toContainText('THE UNEXPECTED ENCOUNTER');
      const heroEarly = await page.locator('#hero .hero-content').evaluate((el) => {
        const st = window.getComputedStyle(el);
        return {
          opacity: parseFloat(st.opacity),
          pointerEvents: st.pointerEvents,
          revealed: document.body.classList.contains('intro-revealed'),
        };
      });
      if (!heroEarly.revealed) {
        expect(heroEarly.opacity).toBeLessThan(0.1);
        expect(heroEarly.pointerEvents).toBe('none');
      }
      await saveReviewScreenshot(page, 'intro-encounter-active.png');
    }

    // Wait for intro to complete (~3.5s sim time, up to ~18s under software WebGL) and reveal Split Hero
    await expect(skipBtn).toBeHidden({ timeout: 18_000 });
    await expect(introOverlay).toHaveCount(0, { timeout: 5_000 });
    await page.waitForTimeout(550);

    await expect(heroName).toContainText('AYUSH');
    await expect(heroName).toContainText('ARYA.');
    await expect(page.locator('#hero .hero-role')).toContainText('AI/ML Engineering');
    await expect(page.locator('#hero .hero-lead')).toContainText(
      'I turn ideas into intelligent systems, spatial experiences and working software.'
    );
    await expect(page.locator('#hero .scroll-invite')).toContainText(/SCROLL TO DISCOVER/i);

    // Lower-edge exhibition strip links
    await expect(page.locator('.hero-exhibition-strip')).toContainText('01 TERRITORY RUNNER');
    await expect(page.locator('.hero-exhibition-strip')).toContainText('02 3D ULPIN');
    await expect(page.locator('.hero-exhibition-strip')).toContainText('03 ROBOTICS CONCEPT');

    // Legacy #hero-viewport and #poke-creeper-btn must remain removed; new #hero-artwork-viewport must be bounded & visible
    await expect(page.locator('#hero-viewport')).toHaveCount(0);
    await expect(page.locator('#poke-creeper-btn')).toHaveCount(0);

    const artBox = await page.locator('#hero-artwork-viewport').boundingBox();
    expect(artBox).not.toBeNull();
    expect(artBox!.width).toBeGreaterThan(220);
    expect(artBox!.height).toBeGreaterThan(220);

    // Ensure #hero and #hero-artwork-viewport do not paint an opaque background over #nexus-canvas
    const heroTransparent = await page.evaluate(() => {
      const hero = document.getElementById('hero');
      const bg = hero ? window.getComputedStyle(hero).backgroundColor : '';
      const m = bg.match(/rgba?\([^,]+,[^,]+,[^,]+(?:,\s*([\d.]+))?\)/);
      const alpha = m && m[1] !== undefined ? parseFloat(m[1]) : 0;
      return alpha < 0.2;
    });
    expect(heroTransparent, '#hero must keep transparent background over #nexus-canvas').toBe(true);

    // Ensure no left-side clipping on hero headline & no right-edge clipping on Plain View
    const nameBox = await heroName.boundingBox();
    expect(nameBox).not.toBeNull();
    expect(nameBox!.x).toBeGreaterThanOrEqual(0);
    await assertNoHorizontalOverflow(page);
    await assertHeaderNotClipped(page);

    // Ensure zero <audio> or <video> elements are autoplaying with sound
    const playingAudio = await page.evaluate(() => {
      const media = Array.from(document.querySelectorAll('audio, video')) as HTMLMediaElement[];
      return media.filter((m) => !m.paused && !m.muted).length;
    });
    expect(playingAudio).toBe(0);

    await saveReviewScreenshot(page, 'intro-complete-split-hero.png', true);

    // Navigate to #territory and back to #hero -> intro must NOT replay
    await page.locator('.hero-exhibition-strip a[href="#territory"]').click();
    await page.waitForTimeout(600);
    await scrollToSection(page, 'hero');
    await page.waitForTimeout(350);
    await expect(skipBtn).toBeHidden();
    await expect(introOverlay).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });

  test('Skip Intro immediately completes intro and removes overlay', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const skipBtn = page.locator('#skip-intro-btn');
    if (await skipBtn.isVisible({ timeout: 2500 }).catch(() => false)) {
      await skipBtn.click();
      await expect(skipBtn).toBeHidden({ timeout: 2500 });
    }
    await expect(page.locator('[data-intro-overlay="true"]')).toHaveCount(0);
    await expect(page.locator('#hero .hero-name')).toBeVisible();
  });

  test('prefers-reduced-motion bypasses blocking cinematic', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(450);
    await expect(page.locator('#skip-intro-btn')).toBeHidden();
    await expect(page.locator('[data-intro-overlay="true"]')).toHaveCount(0);
    await expect(page.locator('#hero .hero-name')).toBeVisible();
  });

  test('direct anchor navigation bypasses intro and preserves target hash', async ({ page }) => {
    await page.goto('/#ulpin', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(550);
    await expect(page.locator('#skip-intro-btn')).toBeHidden();
    await expect(page.locator('[data-intro-overlay="true"]')).toHaveCount(0);
    expect(page.url()).toContain('#ulpin');
    await expect(page.locator('#selected-work')).toHaveAttribute('data-active-project', 'ulpin');
  });
});
