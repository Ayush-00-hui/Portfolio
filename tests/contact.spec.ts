import { test, expect } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  attachErrorCollectors,
  assertNoHorizontalOverflow,
  scrollToSection,
  skipIntroIfVisible,
} from './helpers';

const SCRATCH_DIR =
  'C:\\Users\\AYUSH\\.gemini\\antigravity\\brain\\d65f2f86-557a-4f8a-a9e5-22686bc855fa\\scratch';

test.describe('THE FINAL TRANSMISSION — Contact Exhibition & Station', () => {
  test('renders full-width editorial composition, modes, vCard, draft composer, torch backdrop, Copy Email & utilities', async ({
    page,
    context,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);

    const terminalRequests: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('transmission_terminal.glb') || req.url().includes('FinalTransmissionScene')) {
        terminalRequests.push(req.url());
      }
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#hero', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    // Lazy loading check: terminal stage must not load on initial Hero screen
    expect(terminalRequests).toEqual([]);

    await scrollToSection(page, 'contact');
    await page.waitForTimeout(1400);

    const stage = page.locator('#contact .transmission-stage');
    await expect(stage).toBeVisible();
    await expect(stage.locator('.sec-kicker').first()).toHaveText('CONTACT / FINAL TRANSMISSION');
    await expect(stage.locator('.footer-meta-chips .meta-chip')).toHaveCount(2);
    await expect(stage.locator('.footer-title')).toContainText("LET'S BUILD");
    await expect(stage.locator('.footer-title')).toContainText('TOGETHER.');

    // Interactive 3D communication terminal visible on desktop
    await expect(page.locator('#transmission-viewport')).toBeVisible();
    expect(terminalRequests.some((u) => u.includes('transmission_terminal.glb'))).toBe(true);

    // Torch-reactive schematic illumination in upper-right quadrant
    const bgCanvas = page.locator('#contact-voxel-canvas');
    await expect(bgCanvas).toBeVisible();
    const box = await bgCanvas.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.35, { steps: 6 });
      await page.waitForTimeout(300);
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

    // Move torch gently over 3D terminal deck & capture Desktop AFTER screenshot
    const tvBox = await page.locator('#transmission-viewport').boundingBox();
    if (tvBox) {
      await page.mouse.move(tvBox.x + tvBox.width * 0.45, tvBox.y + tvBox.height * 0.52, { steps: 6 });
      await page.waitForTimeout(350);
    }
    await page.screenshot({ path: path.join(SCRATCH_DIR, 'after_contact_desktop.png') });

    // Switch across all 3 accessible contact modes
    const emailCta = page.locator('#transmission-mail-cta');
    await expect(emailCta).toHaveAttribute('href', /mailto:ayusharya\.25a@gmail\.com/);
    await page.locator('#mode-tab-collab').click();
    await expect(page.locator('#transmission-cta-label')).toHaveText('Propose Collaboration');
    await expect(emailCta).toHaveAttribute('href', /Collaboration/);

    await page.locator('#mode-tab-hello').click();
    await expect(page.locator('#transmission-cta-label')).toHaveText('Say Hello');

    await page.locator('#mode-tab-hire').click();
    await expect(page.locator('#transmission-cta-label')).toHaveText('Email About a Role');

    // Copy Email success + clipboard verification + reset
    const copyBtn = page.locator('#copy-email-btn');
    await expect(copyBtn).toHaveAttribute('data-copied', 'false');
    await copyBtn.click();
    await expect(copyBtn).toHaveAttribute('data-copied', 'true');
    await expect(copyBtn).toHaveClass(/is-copied/);
    await expect(copyBtn.locator('.copy-label')).toHaveText('Copied');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('ayusharya.25a@gmail.com');
    await expect(page.locator('#copy-sr-status')).toContainText('Copied ayusharya.25a@gmail.com');
    await expect(copyBtn.locator('.copy-label')).toHaveText('Copy Email', { timeout: 3500 });
    await expect(copyBtn).toHaveAttribute('data-copied', 'false');

    // Save Contact (.vcf) downloads verified local vCard with zero private info
    const downloadPromise = page.waitForEvent('download');
    await page.locator('#save-vcard-btn').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('Ayush_Arya.vcf');
    const vcfPath = await download.path();
    expect(vcfPath).not.toBeNull();
    if (vcfPath) {
      const vcfContent = fs.readFileSync(vcfPath, 'utf8');
      expect(vcfContent).toContain('BEGIN:VCARD');
      expect(vcfContent).toContain('FN:Ayush Arya');
      expect(vcfContent).toContain('EMAIL;TYPE=INTERNET:ayusharya.25a@gmail.com');
      expect(vcfContent).toContain('URL:https://www.ayusharya.online');
      expect(vcfContent).not.toContain('TEL');
    }

    // Optional Draft Composer: toggle, compose, copy fallback & screenshot
    await page.locator('#toggle-composer-btn').click();
    await expect(page.locator('#transmission-composer')).toBeVisible();
    await page.locator('#draft-name').fill('Recruiting Engineering');
    await page.locator('#draft-message').fill('Would love to discuss systems & ML collaboration.');
    await page.locator('#composer-copy-msg').click();
    await expect(page.locator('#composer-status')).toContainText('Draft message copied');
    const copiedDraft = await page.evaluate(() => navigator.clipboard.readText());
    expect(copiedDraft).toContain('Would love to discuss systems & ML collaboration.');
    await page.screenshot({ path: path.join(SCRATCH_DIR, 'after_contact_composer.png') });
    await page.locator('#toggle-composer-btn').click();
    await expect(page.locator('#transmission-composer')).toBeHidden();

    // Verify 3 connection ports with zero fabricated "Fastest Reply" claims
    const cards = stage.locator('.contact-card');
    await expect(cards).toHaveCount(3);
    const contactText = await stage.innerText();
    expect(contactText).not.toContain('Fastest Reply');
    for (let i = 0; i < 3; i++) {
      await expect(cards.nth(i).locator('.contact-card-label')).toBeVisible();
      await expect(cards.nth(i).locator('.contact-card-val')).toBeVisible();
      await expect(cards.nth(i).locator('.contact-card-helper')).toBeVisible();
      await expect(cards.nth(i).locator('.contact-card-arrow svg')).toBeVisible();
    }

    // Resume modal opens cleanly from Contact
    await page.locator('#footer-resume-btn').click();
    await expect(page.locator('#modal-backdrop')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#modal-backdrop')).toBeHidden();

    // Utility controls remain present & accessible
    await expect(page.locator('#gfx-quality-btn')).toBeVisible();
    await expect(page.locator('#studio-sound-btn')).toBeVisible();
    await expect(page.locator('#director-start-btn')).toBeVisible();
    await expect(page.locator('#replay-intro-btn')).toBeVisible();

    // Return to Studio scrolls smoothly back near top
    await page.locator('#return-to-studio-btn').click();
    await expect(async () => {
      const y = await page.evaluate(() => window.scrollY);
      expect(y).toBeLessThan(120);
    }).toPass({ timeout: 4000 });

    await assertNoHorizontalOverflow(page);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('handles mobile layout, Plain View, Reduced Motion, WebGL failure & Clipboard failure cleanly', async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    const mobileGlbRequests: string[] = [];

    page.on('request', (req) => {
      if (req.url().includes('transmission_terminal.glb')) {
        mobileGlbRequests.push(req.url());
      }
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#contact', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await scrollToSection(page, 'contact');
    await page.waitForTimeout(450);

    // Essential actions visible & desktop 3D viewport hidden in favor of lightweight OptiX artwork
    await expect(page.locator('#transmission-viewport-frame')).toBeHidden();
    await expect(page.locator('.transmission-fallback-card')).toBeVisible();
    await expect(page.locator('#transmission-mail-cta')).toBeVisible();
    await expect(page.locator('#save-vcard-btn')).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await page.screenshot({ path: path.join(SCRATCH_DIR, 'after_contact_mobile.png') });
    expect(mobileGlbRequests).toEqual([]);

    // Plain View & WebGL failure preserve all functionality
    await page.locator('#plain-view-btn').click();
    await expect(page.locator('body')).toHaveClass(/plain-view/);
    await expect(page.locator('#mode-tab-collab')).toBeVisible();
    await page.evaluate(() => document.body.classList.add('webgl-fallback'));
    await expect(page.locator('.transmission-fallback-card')).toBeVisible();

    // Clipboard failure shows honest non-deceptive fallback without crashing
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: () => Promise.reject(new Error('Clipboard blocked')),
        },
      });
    });
    const copyBtn = page.locator('#copy-email-btn');
    await copyBtn.click();
    await expect(copyBtn).toHaveAttribute('data-copied', 'false');
    await expect(copyBtn.locator('.copy-label')).toHaveText('Copy unavailable — select email');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
