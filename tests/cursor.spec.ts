import { test, expect } from '@playwright/test';
import { attachErrorCollectors, skipIntroIfVisible } from './helpers';

test.describe('Minecraft Torch Custom Cursor & Micro-Interactions', () => {
  test('serves 32x32 torch PNGs, applies animated torch/bright cursors with 3 3 hotspot, preserves utility cursors, and spawns ember clicks', async ({
    page,
  }) => {
    const { pageErrors } = attachErrorCollectors(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);

    // 1. Verify all 4 torch PNGs load HTTP 200 with 32x32 dimensions & no arrow assets remain
    const assetChecks = await page.evaluate(async () => {
      const urls = [
        '/cursors/torch-0.png',
        '/cursors/torch-1.png',
        '/cursors/torch-bright-0.png',
        '/cursors/torch-bright-1.png',
      ];
      return Promise.all(
        urls.map(
          (url) =>
            new Promise<{ url: string; status: number; width: number; height: number }>((resolve) => {
              fetch(url).then((res) => {
                const img = new Image();
                img.onload = () =>
                  resolve({ url, status: res.status, width: img.naturalWidth, height: img.naturalHeight });
                img.onerror = () => resolve({ url, status: res.status, width: 0, height: 0 });
                img.src = url;
              });
            })
        )
      );
    });
    for (const a of assetChecks) {
      expect(a.status).toBe(200);
      expect(a.width).toBe(32);
      expect(a.height).toBe(32);
    }

    // 2. Verify CSS cursor rules across default, clickable, robot/creeper, and preserved UI states
    const heroCursors = await page.evaluate(() => {
      const bodyCursor = getComputedStyle(document.body).cursor;
      const ctaBtn = document.querySelector<HTMLElement>('.hero-cta a, .hero-cta button');
      const searchBtn = document.getElementById('cmd-palette-btn');
      const probe = document.createElement('div');
      probe.setAttribute('data-cursor', 'creeper');
      document.body.appendChild(probe);
      const creeperCursor = getComputedStyle(probe).cursor;
      probe.remove();
      return {
        bodyCursor,
        ctaCursor: ctaBtn ? getComputedStyle(ctaBtn).cursor : '',
        searchCursor: searchBtn ? getComputedStyle(searchBtn).cursor : '',
        creeperCursor,
      };
    });

    expect(heroCursors.bodyCursor).toMatch(/torch-(0|1)\.png/);
    expect(heroCursors.bodyCursor).toContain('3 3');
    expect(heroCursors.bodyCursor).not.toContain('arrow-');
    expect(heroCursors.ctaCursor).toMatch(/torch-bright-(0|1)\.png/);
    expect(heroCursors.searchCursor).toMatch(/torch-bright-(0|1)\.png/);
    expect(heroCursors.creeperCursor).toMatch(/torch-bright-(0|1)\.png/);

    // Scroll to Territory Runner for crosshair canvas check
    await page.locator('a.nav-link[href="#selected-work"]').click();
    await page.waitForTimeout(700);
    const drawCursor = await page.evaluate(() => {
      const el = document.getElementById('terr-draw-canvas');
      return el ? getComputedStyle(el).cursor : '';
    });
    expect(drawCursor).toBe('crosshair');

    // Switch to 3D ULPIN for range slider resize cursor
    await page.locator('.work-tab[data-chapter-target="ulpin"]').click();
    await page.waitForTimeout(700);
    const sliderCursor = await page.evaluate(() => {
      const el = document.getElementById('ulpin-explode');
      return el ? getComputedStyle(el).cursor : '';
    });
    expect(sliderCursor).toBe('ew-resize');

    // Switch to Companion Robot chapter -> EmotionKnob keeps grab, Poke button uses bright torch
    await page.locator('.work-tab[data-chapter-target="robot"]').click();
    await page.waitForTimeout(1000);
    const robotCursors = await page.evaluate(() => {
      const pokeBtn = document.getElementById('robot-poke-btn');
      const knobInner = document.querySelector<HTMLElement>('.emotion-knob-inner');
      return {
        pokeCursor: pokeBtn ? getComputedStyle(pokeBtn).cursor : '',
        knobCursor: knobInner ? getComputedStyle(knobInner).cursor : '',
      };
    });
    expect(robotCursors.pokeCursor).toMatch(/torch-bright-(0|1)\.png/);
    expect(robotCursors.knobCursor).toBe('grab');

    // 3. Clicking triggers lightweight #cursor-particles-canvas embers cleanly
    await page.mouse.click(240, 220);
    await expect(page.locator('#cursor-particles-canvas')).toBeAttached();

    // 4. Standalone project page check (trailing slash required on vite preview; Vercel cleanUrls handles both)
    await page.goto('/projects/territory-runner/', { waitUntil: 'domcontentloaded' });
    const standalone = await page.evaluate(() => {
      const link = document.querySelector<HTMLElement>('a[href]');
      return {
        body: getComputedStyle(document.body).cursor,
        link: link ? getComputedStyle(link).cursor : '',
      };
    });
    expect(standalone.body).toContain('torch-0.png');
    expect(standalone.body).toContain('3 3');
    expect(standalone.link).toContain('torch-bright-0.png');
    expect(standalone.link).toContain('3 3');

    expect(pageErrors).toHaveLength(0);
  });

  test('disables flame particles and animations under prefers-reduced-motion and skips custom cursor on coarse touch devices', async ({
    browser,
  }) => {
    const rmContext = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: 'reduce',
    });
    const rmPage = await rmContext.newPage();
    await rmPage.goto('/', { waitUntil: 'domcontentloaded' });
    await rmPage.mouse.click(200, 200);
    await expect(rmPage.locator('#cursor-particles-canvas')).toHaveCount(0);
    const rmAnim = await rmPage.evaluate(() => getComputedStyle(document.body).animationName);
    expect(rmAnim).toBe('none');
    await rmContext.close();

    const touchContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const touchPage = await touchContext.newPage();
    await touchPage.goto('/#hero', { waitUntil: 'domcontentloaded' });
    const touchBodyCursor = await touchPage.evaluate(() => getComputedStyle(document.body).cursor);
    expect(touchBodyCursor).not.toContain('torch-');
    await expect(touchPage.locator('#cursor-particles-canvas')).toHaveCount(0);
    await touchContext.close();
  });

  test('renders Obsidian Spatial Field at z-index 0 with localized torch illumination and Plain View toggle', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#hero', { waitUntil: 'domcontentloaded' });
    await page.locator('#skip-intro-btn').click().catch(() => {});
    await page.waitForTimeout(350);

    const layerCheck = await page.evaluate(() => {
      const field = document.getElementById('obsidian-field-canvas') as HTMLCanvasElement | null;
      const nexus = document.getElementById('nexus-canvas') as HTMLCanvasElement | null;
      const main = document.querySelector('main');
      if (!field || !nexus || !main) return null;
      const fs = getComputedStyle(field);
      const ns = getComputedStyle(nexus);
      const ms = getComputedStyle(main);
      return {
        fieldZ: Number(fs.zIndex),
        nexusZ: Number(ns.zIndex),
        mainZ: Number(ms.zIndex),
        pointerEvents: fs.pointerEvents,
        w: field.width,
        h: field.height,
      };
    });
    expect(layerCheck).not.toBeNull();
    expect(layerCheck!.pointerEvents).toBe('none');
    expect(layerCheck!.fieldZ).toBeLessThan(layerCheck!.nexusZ);
    expect(layerCheck!.nexusZ).toBeLessThan(layerCheck!.mainZ);
    expect(layerCheck!.w).toBeGreaterThan(300);

    // Move torch across Hero & verify canvas updates locally around cursor
    await page.mouse.move(420, 420);
    await page.waitForTimeout(260);
    const hasLitAmberPixels = await page.evaluate(() => {
      const field = document.getElementById('obsidian-field-canvas') as HTMLCanvasElement;
      const ctx = field.getContext('2d');
      if (!ctx) return false;
      const data = ctx.getImageData(0, 0, field.width, field.height).data;
      let warmCount = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] > 20 && data[i] > data[i + 2] + 18) warmCount++;
      }
      return warmCount > 25;
    });
    expect(hasLitAmberPixels).toBe(true);

    // Plain View hides Obsidian Spatial Field cleanly
    const plainBtn = page.locator('#plain-view-btn');
    await plainBtn.click();
    await expect(page.locator('#obsidian-field-canvas')).toBeHidden();
    await plainBtn.click();
    await expect(page.locator('#obsidian-field-canvas')).toBeVisible();
  });
});
