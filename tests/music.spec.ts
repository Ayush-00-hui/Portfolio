import { test, expect } from '@playwright/test';
import { saveReviewScreenshot, scrollToSection, skipIntroIfVisible } from './helpers';

test.describe('After Hours YouTube Music & Cat Animation', () => {
  test('uses exact playlist ID PLUEgsaImtsUk, does not autoplay, and syncs mocked YT events with cats & UI', async ({
    page,
  }) => {
    await page.route('https://www.youtube.com/iframe_api', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: `
          window.YT = {
            PlayerState: { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 },
            Player: function(el, opts) {
              window.__mockYtOpts = opts;
              window.__mockYtPlayer = this;
              const container = typeof el === 'string' ? document.getElementById(el) : el;
              if (container) {
                const f = document.createElement('iframe');
                f.title = 'Mock YouTube Playlist Player';
                f.style.width = '100%';
                f.style.height = '200px';
                container.appendChild(f);
              }
              this.playVideo = () => {
                setTimeout(() => opts.events?.onStateChange?.({ data: 1 }), 50);
              };
              this.pauseVideo = () => {
                setTimeout(() => opts.events?.onStateChange?.({ data: 2 }), 30);
              };
              this.destroy = () => {};
              setTimeout(() => opts.events?.onReady?.({ target: this }), 40);
            }
          };
          if (typeof window.onYouTubeIframeAPIReady === 'function') {
            window.onYouTubeIframeAPIReady();
          }
        `,
      });
    });

    await page.goto('/#after-hours', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await scrollToSection(page, 'after-hours');

    const playBtn = page.locator('#play-music-btn');
    const retryBtn = page.locator('#retry-music-btn');
    const ytPanel = page.locator('#yt-player-panel');
    const ytLink = page.locator('#open-yt-music-link');
    const catCanvas = page.locator('#cat-vibe-canvas');

    // No autoplay on load/scroll
    await expect(playBtn).toHaveText(/PLAY MUSIC/i);
    await expect(retryBtn).toBeHidden();
    await expect(ytPanel).toBeHidden();
    await expect(catCanvas).toBeVisible();
    await expect(ytLink).toHaveAttribute('href', /list=PLUEgsaImtsUk/);

    // Click PLAY MUSIC -> WAITING -> mocked YT PLAYING
    await playBtn.click();
    await expect(playBtn).toHaveText(/PAUSE MUSIC/i, { timeout: 5000 });
    await expect(retryBtn).toBeHidden();
    await expect(ytPanel).toBeVisible();

    const panelBox = await ytPanel.boundingBox();
    expect(panelBox).not.toBeNull();
    expect(panelBox!.width).toBeGreaterThanOrEqual(200);
    expect(panelBox!.height).toBeGreaterThanOrEqual(150);

    // Verify exact YT player options
    const ytOpts = await page.evaluate(() => (window as any).__mockYtOpts);
    expect(ytOpts.playerVars.listType).toBe('playlist');
    expect(ytOpts.playerVars.list).toBe('PLUEgsaImtsUk');
    expect(ytOpts.playerVars.autoplay).toBe(0);

    await saveReviewScreenshot(page, 'music-playing-cats.png', true);

    // Click PAUSE MUSIC -> PAUSED
    await playBtn.click();
    await expect(playBtn).toHaveText(/PLAY MUSIC/i, { timeout: 4000 });

    // Trigger mocked YT onError -> ERROR state & retry button visible
    await page.evaluate(() => {
      (window as any).__mockYtOpts?.events?.onError?.({ data: 150 });
    });
    await expect(retryBtn).toBeVisible({ timeout: 3000 });
    await expect(page.locator('#playlist-note')).toBeVisible();
  });

  test('live unmocked YouTube embed check (records real embed outcome honestly)', async ({ page }) => {
    await page.goto('/#after-hours', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await scrollToSection(page, 'after-hours');

    await page.locator('#play-music-btn').click();
    await page.waitForTimeout(4000);

    const status = await page.evaluate(() => {
      const iframe = document.querySelector<HTMLIFrameElement>('#yt-player-mount iframe');
      return {
        btnText: document.getElementById('play-music-btn')?.textContent?.trim(),
        note: document.getElementById('playlist-note')?.textContent?.trim(),
        hasIframe: !!iframe,
        iframeSrc: iframe?.getAttribute('src') || null,
        fallbackHref: document.getElementById('open-yt-music-link')?.getAttribute('href') || null,
      };
    });

    await saveReviewScreenshot(page, 'music-unmocked.png', true);
    expect(status.fallbackHref).toContain('PLUEgsaImtsUk');
    expect(['PLAY MUSIC', 'CONNECTING...', 'PAUSE MUSIC']).toContain(status.btnText);
    if (status.iframeSrc) {
      expect(status.iframeSrc).toContain('PLUEgsaImtsUk');
    }
  });
});
