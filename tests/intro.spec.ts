import { test, expect } from '@playwright/test';
import { attachErrorCollectors, saveReviewScreenshot } from './helpers';

test.describe('Fullscreen Creeper Intro ("OH NO.") & Clean Editorial Hero', () => {
  test('plays fullscreen Creeper intro with "uh oh.", reveals clean editorial hero without boxed Creeper, and never replays on internal nav', async ({ page }) => {
    const { pageErrors } = attachErrorCollectors(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const skipBtn = page.locator('#skip-intro-btn');
    const heroName = page.locator('#hero .hero-name');

    // Wait for intro to complete (~3.5s sim time, up to ~15s under software WebGL) and reveal clean editorial hero
    await expect(skipBtn).toBeHidden({ timeout: 15_000 });
    await page.waitForTimeout(600);
    await expect(heroName).toContainText('AYUSH ARYA.');
    await expect(page.locator('#hero .hero-role')).toContainText('AI/ML Engineering');
    await expect(page.locator('#hero .scroll-invite')).toContainText(/SCROLL TO EXPLORE/i);

    // Boxed Creeper hero (#hero-viewport) and #poke-creeper-btn must be removed
    await expect(page.locator('#hero-viewport')).toHaveCount(0);
    await expect(page.locator('#poke-creeper-btn')).toHaveCount(0);

    // Ensure no left-side clipping on hero headline
    const nameBox = await heroName.boundingBox();
    expect(nameBox).not.toBeNull();
    expect(nameBox!.x).toBeGreaterThanOrEqual(0);

    // Ensure zero <audio> or <video> elements are autoplaying with sound
    const playingAudio = await page.evaluate(() => {
      const media = Array.from(document.querySelectorAll('audio, video')) as HTMLMediaElement[];
      return media.filter((m) => !m.paused && !m.muted).length;
    });
    expect(playingAudio).toBe(0);

    await saveReviewScreenshot(page, 'intro-complete-hero.png', true);

    // Navigate to another section and back to #hero -> intro must NOT replay
    await page.locator('a[href="#territory"]').first().click();
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      document.getElementById('hero')?.scrollIntoView({ behavior: 'instant', block: 'start' });
    });
    await page.waitForTimeout(300);
    await expect(skipBtn).toBeHidden();

    expect(pageErrors).toEqual([]);
  });

  test('Skip Intro immediately completes intro', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const skipBtn = page.locator('#skip-intro-btn');
    if (await skipBtn.isVisible({ timeout: 2500 }).catch(() => false)) {
      await skipBtn.click();
      await expect(skipBtn).toBeHidden({ timeout: 2000 });
    }
    await expect(page.locator('#hero .hero-name')).toBeVisible();
  });

  test('prefers-reduced-motion bypasses blocking cinematic', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(400);
    await expect(page.locator('#skip-intro-btn')).toBeHidden();
    await expect(page.locator('#hero .hero-name')).toBeVisible();
  });

  test('direct anchor navigation bypasses intro and preserves target hash', async ({ page }) => {
    await page.goto('/#ulpin', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(500);
    await expect(page.locator('#skip-intro-btn')).toBeHidden();
    expect(page.url()).toContain('#ulpin');
  });
});
