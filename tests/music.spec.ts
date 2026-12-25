import * as path from 'node:path';
import { test, expect } from '@playwright/test';
import {
  ensureDirs,
  saveReviewScreenshot,
  SCREENSHOTS_V2_DIR,
  scrollToSection,
  skipIntroIfVisible,
} from './helpers';

const MOCK_YT_SHUFFLE_SCRIPT = `
  window.__ytCalls = [];
  window.YT = {
    PlayerState: { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 },
    Player: function(el, opts) {
      window.__mockYtOpts = opts;
      window.__mockYtPlayer = this;
      const baseTracks = [
        { video_id: 'dQw4w9WgXcQ', title: 'Midnight Track One', author: 'Studio Session - Topic' },
        { video_id: '9bZkp7q19f0', title: 'Late Night Track Two', author: 'Lounge Collective' },
        { video_id: '3JZ_D3ELwOQ', title: 'Dawn Velvet Three', author: 'Midnight LoFi' }
      ];
      let queue = [...baseTracks];
      let idx = 0;
      const container = typeof el === 'string' ? document.getElementById(el) : el;
      if (container) {
        const f = document.createElement('iframe');
        f.title = 'Mock YouTube Playlist Player';
        f.style.width = '100%';
        f.style.height = '100%';
        container.appendChild(f);
      }
      this.setShuffle = (flag) => {
        window.__ytCalls.push({ fn: 'setShuffle', flag });
        if (flag) {
          queue = [baseTracks[2], baseTracks[0], baseTracks[1]];
        }
      };
      this.setLoop = (flag) => { window.__ytCalls.push({ fn: 'setLoop', flag }); };
      this.getPlaylist = () => queue.map((t) => t.video_id);
      this.getVideoData = () => queue[idx];
      this.getPlaylistIndex = () => idx;
      this.playVideoAt = (i) => {
        idx = i % queue.length;
        window.__ytCalls.push({ fn: 'playVideoAt', index: idx, videoId: queue[idx].video_id });
        setTimeout(() => opts.events?.onStateChange?.({ data: 1 }), 35);
      };
      this.playVideo = () => {
        window.__ytCalls.push({ fn: 'playVideo', index: idx, videoId: queue[idx].video_id });
        setTimeout(() => opts.events?.onStateChange?.({ data: 1 }), 35);
      };
      this.pauseVideo = () => {
        window.__ytCalls.push({ fn: 'pauseVideo', index: idx });
        setTimeout(() => opts.events?.onStateChange?.({ data: 2 }), 25);
      };
      this.nextVideo = () => {
        idx = (idx + 1) % queue.length;
        window.__ytCalls.push({ fn: 'nextVideo', index: idx, videoId: queue[idx].video_id });
        setTimeout(() => opts.events?.onStateChange?.({ data: 1 }), 35);
      };
      this.previousVideo = () => {
        idx = (idx - 1 + queue.length) % queue.length;
        window.__ytCalls.push({ fn: 'previousVideo', index: idx, videoId: queue[idx].video_id });
        setTimeout(() => opts.events?.onStateChange?.({ data: 1 }), 35);
      };
      this.destroy = () => {};
      setTimeout(() => opts.events?.onReady?.({ target: this }), 25);
    }
  };
  if (typeof window.onYouTubeIframeAPIReady === 'function') {
    window.onYouTubeIframeAPIReady();
  }
`;

test.describe('After Hours Compact Listening Lounge, Auto-Shuffle & Interactive Cats', () => {
  test('auto-shuffles via official setShuffle(true), starts randomized, follows shuffled order, preserves on pause/resume, and caps errors', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Math.random = () => 0.42;
    });
    await page.route('https://www.youtube.com/iframe_api', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: MOCK_YT_SHUFFLE_SCRIPT,
      });
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#after-hours', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await scrollToSection(page, 'after-hours');

    const playBtn = page.locator('#play-music-btn');
    const prevBtn = page.locator('#prev-music-btn');
    const nextBtn = page.locator('#next-music-btn');
    const retryBtn = page.locator('#retry-music-btn');
    const ytPanel = page.locator('#yt-player-panel');
    const ytLink = page.locator('#open-yt-music-link');
    const catCanvas = page.locator('#cat-vibe-canvas');
    const trackTitle = page.locator('#player-track-title');
    const trackArtist = page.locator('#player-track-artist');
    const trackArtImg = page.locator('#player-art-img');

    // Zero autoplay, zero visible shuffle button, zero obsolete Glass Case trigger
    await expect(playBtn).toHaveAttribute('data-state', 'IDLE');
    await expect(page.locator('[aria-label*="shuffle" i], button:has-text("Shuffle")')).toHaveCount(0);
    await expect(page.locator('#open-sandbox-btn')).toHaveCount(0);
    await expect(ytLink).toHaveAttribute('href', /list=PLUEgsaImtsUk/);

    // Explicit first Play -> setShuffle(true) called once + randomized starting track
    await playBtn.click();
    await expect(playBtn).toHaveAttribute('data-state', 'PLAYING', { timeout: 5000 });
    const startTitle = (await trackTitle.textContent())?.trim();
    expect(startTitle).toBe('Midnight Track One');
    await expect(trackArtist).toHaveText('Studio Session');
    await expect(trackArtImg).toHaveAttribute('src', /dQw4w9WgXcQ/);
    await expect(ytPanel).toBeVisible();
    const ytBox = await ytPanel.boundingBox();
    expect(ytBox).not.toBeNull();
    expect(ytBox!.width).toBeGreaterThanOrEqual(200);
    expect(ytBox!.height).toBeGreaterThanOrEqual(200);

    const shuffleCountAfterStart = await page.evaluate(
      () => (window as any).__ytCalls.filter((c: any) => c.fn === 'setShuffle').length
    );
    expect(shuffleCountAfterStart).toBe(1);

    // Pause -> Resume does NOT reshuffle and preserves current track
    await playBtn.click();
    await expect(playBtn).toHaveAttribute('data-state', 'PAUSED', { timeout: 4000 });
    await playBtn.click();
    await expect(playBtn).toHaveAttribute('data-state', 'PLAYING', { timeout: 4000 });
    await expect(trackTitle).toHaveText('Midnight Track One');
    const shuffleCountAfterResume = await page.evaluate(
      () => (window as any).__ytCalls.filter((c: any) => c.fn === 'setShuffle').length
    );
    expect(shuffleCountAfterResume).toBe(1);

    // Normal page scroll away and back preserves active playback
    await scrollToSection(page, 'contact');
    await scrollToSection(page, 'after-hours');
    await expect(playBtn).toHaveAttribute('data-state', 'PLAYING');

    // Interactive cat clicks never interrupt playback
    const box = await catCanvas.boundingBox();
    expect(box).not.toBeNull();
    for (let i = 0; i < 4; i++) {
      await page.mouse.click(box!.x + box!.width * (184 / 560), box!.y + box!.height * (196 / 300));
    }
    await expect(playBtn).toHaveAttribute('data-state', 'PLAYING');

    // Next & Previous follow shuffled playlist queue order [Dawn Velvet Three, Midnight Track One, Late Night Track Two]
    // Unverified uploader channels (without '- Topic') are qualified honestly as 'YouTube · ...'
    await nextBtn.click();
    await expect(trackTitle).toHaveText('Late Night Track Two', { timeout: 4000 });
    await expect(trackArtist).toHaveText('YouTube · Lounge Collective');
    await expect(trackArtImg).toHaveAttribute('src', /9bZkp7q19f0/);

    await prevBtn.click();
    await expect(trackTitle).toHaveText('Midnight Track One', { timeout: 4000 });

    await saveReviewScreenshot(page, 'music-playing-cats.png', true);

    // Individual track completion (idx 1,2 played so far; idx 0 unplayed) advances WITHOUT premature reshuffle
    await page.evaluate(() => {
      (window as any).__mockYtOpts?.events?.onStateChange?.({ data: 0 });
    });
    await expect(playBtn).toHaveAttribute('data-state', 'PLAYING', { timeout: 4000 });
    await expect(trackTitle).toHaveText('Dawn Velvet Three', { timeout: 4000 });
    const shuffleCountMidCycle = await page.evaluate(
      () => (window as any).__ytCalls.filter((c: any) => c.fn === 'setShuffle').length
    );
    expect(shuffleCountMidCycle).toBe(1);

    // Final track of the shuffled cycle completes (all 3 played) -> triggers full-cycle reshuffle
    await page.evaluate(() => {
      (window as any).__mockYtOpts?.events?.onStateChange?.({ data: 0 });
    });
    await expect(playBtn).toHaveAttribute('data-state', 'PLAYING', { timeout: 4000 });
    const shuffleCountAfterCycle = await page.evaluate(
      () => (window as any).__ytCalls.filter((c: any) => c.fn === 'setShuffle').length
    );
    expect(shuffleCountAfterCycle).toBe(2);

    // Unavailable track: first error skips once gracefully, second consecutive error stops cleanly at ERROR (no infinite loop)
    await page.evaluate(() => {
      (window as any).__mockYtOpts?.events?.onError?.({ data: 150 });
    });
    await expect(playBtn).toHaveAttribute('data-state', 'PLAYING', { timeout: 4000 });
    await page.evaluate(() => {
      (window as any).__mockYtOpts?.events?.onError?.({ data: 150 });
    });
    await expect(retryBtn).toBeVisible({ timeout: 3000 });
    await expect(page.locator('#playlist-note')).toBeVisible();
  });

  test('starts on different randomized tracks across fresh browser sessions', async ({ browser }) => {
    const startIds: string[] = [];
    for (const rVal of [0.05, 0.85]) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const p = await ctx.newPage();
      await p.addInitScript((val: number) => {
        Math.random = () => val;
      }, rVal);
      await p.route('https://www.youtube.com/iframe_api', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/javascript',
          body: MOCK_YT_SHUFFLE_SCRIPT,
        });
      });
      await p.goto('/#after-hours', { waitUntil: 'domcontentloaded' });
      await skipIntroIfVisible(p);
      await p.locator('#play-music-btn').click();
      await expect(p.locator('#play-music-btn')).toHaveAttribute('data-state', 'PLAYING', { timeout: 5000 });
      const title = (await p.locator('#player-track-title').textContent())?.trim() ?? '';
      startIds.push(title);
      await ctx.close();
    }
    expect(startIds[0]).not.toBe(startIds[1]);
  });

  test('activates hidden 8s Doge Party Mode on 7 cat clicks only while music is playing', async ({ page }) => {
    test.setTimeout(35000);
    const gifdbRequests: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('gifdb.com')) gifdbRequests.push(req.url());
    });

    await page.route('https://www.youtube.com/iframe_api', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: MOCK_YT_SHUFFLE_SCRIPT,
      });
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#after-hours', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await scrollToSection(page, 'after-hours');

    const playBtn = page.locator('#play-music-btn');
    const catCanvas = page.locator('#cat-vibe-canvas');
    const box = await catCanvas.boundingBox();
    expect(box).not.toBeNull();

    const clickCat = async (ratioX: number, ratioY: number, times: number) => {
      for (let i = 0; i < times; i++) {
        await page.mouse.click(box!.x + box!.width * ratioX, box!.y + box!.height * ratioY);
      }
    };

    // 7 clicks while music is NOT playing must NOT activate Doge Party Mode
    await expect(playBtn).toHaveAttribute('data-state', 'IDLE');
    await clickCat(368 / 560, 200 / 300, 7);
    await expect(catCanvas).not.toHaveAttribute('data-party', 'active');

    // Start music playback
    await playBtn.click();
    await expect(playBtn).toHaveAttribute('data-state', 'PLAYING', { timeout: 5000 });

    // 7 clicks on either cat while playing activates Doge Party Mode
    await clickCat(184 / 560, 196 / 300, 7);
    await expect(catCanvas).toHaveAttribute('data-party', 'active', { timeout: 2000 });
    await expect(playBtn).toHaveAttribute('data-state', 'PLAYING');

    // Allow entrance transition to settle and capture visual check
    await page.waitForTimeout(700);
    ensureDirs();
    await page.locator('#after-hours .lounge-wrap').screenshot({
      path: path.join(SCREENSHOTS_V2_DIR, 'doge-party-active.png'),
    });

    // Repeated clicks while active do not interrupt music or stack triggers
    await clickCat(398 / 560, 200 / 300, 7);
    await expect(catCanvas).toHaveAttribute('data-party', 'active');
    await expect(playBtn).toHaveAttribute('data-state', 'PLAYING');

    // Auto-deactivates after 8 seconds while music stays uninterrupted
    await expect(catCanvas).not.toHaveAttribute('data-party', 'active', { timeout: 9500 });
    await expect(playBtn).toHaveAttribute('data-state', 'PLAYING');
    expect(gifdbRequests).toEqual([]);
  });

  test('live unmocked YouTube embed check (records real embed outcome honestly)', async ({ page }) => {
    await page.goto('/#after-hours', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await scrollToSection(page, 'after-hours');

    await page.locator('#play-music-btn').click();
    await page.waitForTimeout(3500);

    const status = await page.evaluate(() => {
      const iframe = document.querySelector<HTMLIFrameElement>('#yt-player-mount iframe');
      const playBtn = document.getElementById('play-music-btn');
      return {
        btnState: playBtn?.getAttribute('data-state') || '',
        hasIframe: !!iframe,
        iframeSrc: iframe?.getAttribute('src') || null,
        fallbackHref: document.getElementById('open-yt-music-link')?.getAttribute('href') || null,
      };
    });

    await saveReviewScreenshot(page, 'music-unmocked.png', true);
    expect(status.fallbackHref).toContain('PLUEgsaImtsUk');
    expect(['IDLE', 'WAITING', 'PLAYING', 'PAUSED', 'ERROR']).toContain(status.btnState);
    if (status.iframeSrc) {
      expect(status.iframeSrc).toContain('PLUEgsaImtsUk');
    }
  });
});
