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

  test('Studio Terminal interactive shell runs verified commands & standalone Share Link works', async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#hero', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await page.waitForTimeout(450);

    // Open Studio Terminal via discreet toggle button
    const toggleBtn = page.locator('#studio-terminal-toggle');
    const panel = page.locator('#studio-terminal-panel');
    await expect(panel).toBeHidden();
    await toggleBtn.click();
    await expect(panel).toBeVisible();

    const input = page.locator('#studio-terminal-input');
    const output = page.locator('#studio-terminal-output');
    await input.fill('whoami');
    await input.press('Enter');
    await expect(output).toContainText('AYUSH ARYA');
    await expect(output).toContainText('PIET');

    await input.fill('projects');
    await input.press('Enter');
    await expect(output).toContainText('Territory Runner');
    await expect(output).toContainText('3D ULPIN');

    await input.fill('exit');
    await input.press('Enter');
    await expect(panel).toBeHidden();

    // Check standalone project page Share / Copy Link button
    await page.goto('/projects/territory-runner/', { waitUntil: 'domcontentloaded' });
    const shareBtn = page.locator('#share-study-btn');
    await expect(shareBtn).toBeVisible();
    await shareBtn.click();
    await expect(shareBtn).toHaveText('Link Copied ✓');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Engine X-Ray (Shift+X), Ask Stack presets, LLM Schema Guard Lab, Robot Tracking/FOV, Vault Shader Pass & Studio Pass', async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#who-i-am', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await page.waitForTimeout(450);

    // 1. Ask Stack Quick Preset Pill
    const presetBtn = page.locator('[data-qa-preset]').first();
    await presetBtn.click();
    await expect(page.locator('#who-qa-reply')).toBeVisible();
    await expect(page.locator('#who-qa-answer')).toContainText('3D ULPIN');

    // 2. LLM Agent Schema Guard & Retry Lab Modal
    await page.locator('#open-schema-lab-btn').click();
    const verdict = page.locator('#sg-verdict');
    await expect(verdict).toBeVisible();
    await page.locator('[data-sg-preset="malformed"]').click();
    await page.waitForTimeout(320);
    await expect(verdict).toContainText('SCHEMA ISSUE');
    await page.locator('[data-sg-preset="clean"]').click();
    await page.waitForTimeout(320);
    await expect(verdict).toContainText('FIRST-PASS VALID');
    await page.locator('#modal-close-btn').click();

    // 3. Engine X-Ray Scissor Overlay (Shift+X)
    await page.keyboard.press('Shift+X');
    await expect(page.locator('#studio-engine-xray')).toBeVisible();
    await expect(page.locator('.xray-global-badge')).toContainText('ENGINE X-RAY');
    await page.keyboard.press('Shift+X');
    await expect(page.locator('#studio-engine-xray')).toBeHidden();

    // 4. Companion Robot Target Tracking + Sensor FOV + Telemetry
    await scrollToSection(page, 'robot');
    await page.locator('#robot-track-btn').click();
    await expect(page.locator('#robot-track-btn')).toHaveClass(/is-active/);
    await page.locator('#robot-sensor-btn').click();
    await expect(page.locator('#robot-sensor-btn')).toHaveClass(/is-active/);
    await page.waitForTimeout(250);
    await expect(page.locator('#robot-telemetry-bar')).toContainText('TRACK LOCK');
    await expect(page.locator('#robot-telemetry-bar')).toContainText('FOV ON');

    // 5. Achievement Vault Inspection Shaders (Wireframe / AO / PBR)
    await scrollToSection(page, 'credentials');
    const wfBtn = page.locator('[data-vault-shader="wireframe"]');
    await wfBtn.click();
    await expect(wfBtn).toHaveClass(/is-active/);
    await page.locator('[data-vault-shader="ao"]').click();
    await expect(page.locator('[data-vault-shader="ao"]')).toHaveClass(/is-active/);
    await page.locator('[data-vault-shader="pbr"]').click();

    // 6. Obsidian Studio Explorer Pass PNG download
    await scrollToSection(page, 'contact');
    const downloadPromise = page.waitForEvent('download');
    await page.locator('#contact-studio-pass-btn').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('Ayush_Arya_Studio_Pass.png');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('10/10 Suite: Attention Bio, Architecture Chaos Sim, GeoJSON/SVG Export, DVR Scrubber, Zero-G, Theme Switcher & Mic React', async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#who-i-am', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await page.waitForTimeout(450);

    // 1. Attention Bio hover token
    const attnTok = page.locator('.attn-token').first();
    await expect(attnTok).toBeVisible();
    await attnTok.hover();
    await expect(page.locator('#who-attention-pill')).toBeVisible();

    // 2. System Architecture Chaos Simulator modal
    await page.locator('#open-arch-sim-btn').click();
    await expect(page.locator('[data-arch-sim]')).toBeVisible();
    await page.locator('[data-arch-node]').first().click();
    await expect(page.locator('#arch-tel-status')).toContainText('DEGRADED');
    await page.locator('#modal-close-btn').click();

    // 3. Territory Runner GeoJSON Preset + DVR Scrubber
    await scrollToSection(page, 'territory');
    await page.locator('#terr-draw-btn').click();
    await page.locator('#terr-geo-preset-btn').click();
    await expect(page.locator('#terr-geo-status')).toContainText('India Gate');
    const dvr = page.locator('#terr-dvr-slider');
    await dvr.fill('0.9');
    await dvr.dispatchEvent('input');
    await expect(page.locator('#terr-dvr-pct')).toHaveText('90%');

    // 4. 3D ULPIN CyberHub GeoJSON + Floorplate CAD SVG Export
    await scrollToSection(page, 'ulpin');
    await page.locator('#ulpin-custom-btn').click();
    await page.locator('#ulpin-geo-preset-btn').click();
    await expect(page.locator('#ulpin-geo-status')).toContainText('Extruded');
    const svgDlPromise = page.waitForEvent('download');
    await page.locator('#ulpin-export-svg-btn').click();
    const svgDl = await svgDlPromise;
    expect(svgDl.suggestedFilename()).toBe('3D_ULPIN_Floorplate_CAD.svg');

    // 5. Companion Robot Mic React (graceful pulse fallback in headless Chromium)
    await scrollToSection(page, 'robot');
    await page.locator('#robot-mic-btn').click();
    await expect(page.locator('#robot-mic-btn')).toHaveClass(/is-active/);
    await page.locator('#robot-mic-btn').click();

    // 6. Hero Zero-G Quake & Prompt-to-Theme via Terminal
    await scrollToSection(page, 'hero');
    await page.locator('#studio-terminal-toggle').click();
    const termIn = page.locator('#studio-terminal-input');
    await termIn.fill('quake');
    await termIn.press('Enter');
    await expect(page.locator('#studio-terminal-output')).toContainText('ZERO-G FIELD ENGAGED');
    await termIn.fill('theme blueprint');
    await termIn.press('Enter');
    await expect(page.locator('body')).toHaveAttribute('data-studio-theme', 'blueprint');
    await termIn.fill('quake');
    await termIn.press('Enter');
    await termIn.fill('theme obsidian');
    await termIn.press('Enter');
    await expect(page.locator('body')).toHaveAttribute('data-studio-theme', 'obsidian');
    await termIn.fill('exit');
    await termIn.press('Enter');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
