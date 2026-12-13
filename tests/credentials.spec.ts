import { test, expect } from '@playwright/test';
import * as path from 'node:path';
import {
  attachErrorCollectors,
  skipIntroIfVisible,
  scrollToSection,
  assertNoHorizontalOverflow,
} from './helpers';

const SCRATCH_DIR =
  'C:\\Users\\AYUSH\\.gemini\\antigravity\\brain\\d65f2f86-557a-4f8a-a9e5-22686bc855fa\\scratch';

const EXPECTED_CREDS = [
  {
    id: 'cert-pixel-forge-2026',
    title: 'Pixel Forge — Ignite AI 2K26',
    asset: '02_PIET_Pixel_Forge_Second_Position.webp',
  },
  {
    id: 'cert-sih-internal-2025',
    title: 'Internal Smart India Hackathon 2025',
    asset: '06_PIET_Internal_SIH_Finalist_redacted.webp',
  },
  {
    id: 'cert-oci-ai-2025',
    title: 'Oracle Cloud Infrastructure 2025 Certified AI Foundations Associate',
    asset: '03_Oracle_OCI_AI_Foundations.webp',
  },
  {
    id: 'cert-certed-ml-devops-2026',
    title: 'ML & DevOps Training',
    asset: '01_CertEd_ML_DevOps_Training.webp',
  },
  {
    id: 'cert-google-genai-security-2026',
    title: 'Gen AI Academy 2.0 — Security Track',
    asset: '04_Google_GenAI_Security.webp',
  },
  {
    id: 'cert-google-genai-data-2026',
    title: 'Gen AI Academy 2.0 — Data Track',
    asset: '05_Google_GenAI_Data.webp',
  },
] as const;

test.describe('The Achievement Vault & Lazy Certificate Viewer', () => {
  test('never preloads certificate documents and renders the 3D desktop exhibition cleanly', async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    const certRequests: string[] = [];
    const vaultModelRequests: string[] = [];

    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('/certificates/') || url.includes('CertificateViewer')) {
        certRequests.push(url);
      }
      if (url.includes('/models/achievements/') || url.includes('AchievementVaultScene')) {
        vaultModelRequests.push(url);
      }
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);

    await expect(page.locator('#hero-artwork-viewport')).toBeVisible();
    // Vault scene & GLBs must remain lazy before scrolling down
    expect(vaultModelRequests).toEqual([]);

    await scrollToSection(page, 'experience');
    await page.waitForTimeout(300);
    await expect(page.locator('#exp-list .timeline-item')).toHaveCount(4);
    await expect(page.locator('#skills-grid .skill-col')).toHaveCount(6);

    await scrollToSection(page, 'credentials');
    await page.waitForTimeout(1600);

    await expect(page.locator('#credentials .sec-kicker')).toContainText('THE ACHIEVEMENT VAULT');
    await expect(page.locator('#credentials .cred-headline')).toHaveText('Beyond the code.');
    await expect(page.locator('#credentials .cred-subtitle')).toHaveText(
      'A collection of milestones, challenges and lessons along the way.'
    );

    await expect(page.locator('#vault-stage-shell')).toBeVisible();
    await expect(page.locator('#vault-viewport')).toBeVisible();

    const cards = page.locator('#cred-grid .cred-card');
    await expect(cards).toHaveCount(6);
    await expect(page.locator('#cred-grid .cert-trigger-btn')).toHaveCount(6);
    // Desktop exhibition relies on live 3D WebGL sculptures; portrait fallbacks stay hidden
    await expect(page.locator('#cred-grid .cred-portrait-wrap').first()).toBeHidden();

    // Privacy check: team name must never appear; public redaction boilerplate stays out of gallery
    const credsText = await page.locator('#credentials').innerText();
    expect(credsText.toUpperCase()).not.toContain('XR-TRIBE');
    expect(credsText).not.toContain('team name redacted');

    // Featured tier checks
    await expect(page.locator('[data-cred-id="cert-pixel-forge-2026"]')).toHaveClass(/is-gold/);
    await expect(page.locator('[data-cred-id="cert-sih-internal-2025"]')).toHaveClass(/is-featured/);
    await expect(page.locator('[data-cred-id="cert-oci-ai-2025"]')).toHaveClass(/is-featured/);

    // Capture Desktop Overview screenshot
    await page.mouse.move(720, 400, { steps: 6 });
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SCRATCH_DIR, 'after_vault_overview.png') });

    // Rapid switching + focus inspection across exhibits, then restore via Escape
    await page.locator('#vault-next-btn').click();
    await expect(page.locator('#vault-stage-pos')).toHaveText('01 / 06');
    await page.locator('#vault-next-btn').click();
    await expect(page.locator('#vault-stage-pos')).toHaveText('02 / 06');
    await page.waitForTimeout(650);
    await page.screenshot({ path: path.join(SCRATCH_DIR, 'after_vault_focused_sih.png') });

    await page.keyboard.press('Escape');
    await expect(page.locator('#vault-stage-pos')).toHaveText('01 – 06');

    // Capture Archive Index cards layout below the 3D stage
    await page.locator('#cred-grid').scrollIntoViewIfNeeded();
    await page.waitForTimeout(950);
    await page.screenshot({ path: path.join(SCRATCH_DIR, 'after_vault_index.png') });

    await scrollToSection(page, 'contact');
    await page.waitForTimeout(250);
    await expect(page.locator('#contact-voxel-canvas')).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Strict lazy loading: ZERO certificate assets or viewer chunk before clicking View Certificate
    expect(certRequests).toEqual([]);
    expect(vaultModelRequests.some((u) => u.includes('ach_pixel_forge.glb'))).toBe(true);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('opens all 6 certificate viewers individually on click with zoom, resize, retry & focus restoration', async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    const loadedUrls: string[] = [];

    page.on('request', (req) => {
      if (req.url().includes('/certificates/')) {
        loadedUrls.push(req.url());
      }
    });

    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/#credentials', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await scrollToSection(page, 'credentials');
    await page.waitForTimeout(550);

    // Zero loads prior to interaction
    expect(loadedUrls).toEqual([]);

    for (let i = 0; i < EXPECTED_CREDS.length; i++) {
      const item = EXPECTED_CREDS[i];
      const trigger = page.locator(`#cred-grid [data-view-cert="${item.id}"]`);
      await trigger.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);

      const scrollBefore = await page.evaluate(() => Math.round(window.scrollY));
      const countBefore = loadedUrls.length;

      await trigger.click();

      await expect(page.locator('#cert-modal-backdrop')).toBeVisible();
      await expect(page.locator('#cert-modal-title')).toHaveText(item.title);

      if (item.id === 'cert-sih-internal-2025') {
        await expect(page.locator('#cert-privacy-note')).toBeVisible();
        await expect(page.locator('#cert-privacy-note')).toContainText('team name redacted');
      } else {
        await expect(page.locator('#cert-privacy-note')).toBeHidden();
      }

      const img = page.locator('#cert-modal-stage img.cert-image-doc');
      await expect(img).toBeVisible();

      const dims = await img.evaluate((el) => {
        const im = el as HTMLImageElement;
        return { w: im.naturalWidth, h: im.naturalHeight };
      });
      expect(dims.w, `${item.asset} naturalWidth`).toBeGreaterThan(500);
      expect(dims.h, `${item.asset} naturalHeight`).toBeGreaterThan(350);

      const newUrls = loadedUrls.slice(countBefore);
      expect(newUrls.some((u) => u.includes(item.asset))).toBe(true);

      if (i === 0) {
        await expect(page.locator('#cert-pos-val')).toHaveText('01 / 06');
        await expect(page.locator('#cert-open-original')).toContainText('Open Display Copy');
        await page.locator('[data-cert-action="zoom-in"]').click();
        await expect(page.locator('#cert-zoom-val')).toHaveText('125%');
        await page.screenshot({ path: path.join(SCRATCH_DIR, 'after_cert_viewer_zoomed.png') });
        await page.locator('[data-cert-action="zoom-out"]').click();
        await expect(page.locator('#cert-zoom-val')).toHaveText('100%');
        await page.locator('[data-cert-action="fit-width"]').click();
        await expect(page.locator('#cert-zoom-val')).toHaveText(/^\d+%$/);
        await page.locator('[data-cert-action="actual-size"]').click();
        await expect(page.locator('#cert-zoom-val')).toHaveText(/^\d+%$/);

        // Ensure resize keeps image bounded cleanly
        await page.setViewportSize({ width: 1080, height: 760 });
        await page.waitForTimeout(120);
        await page.locator('[data-cert-action="zoom-reset"]').click();
        await expect(page.locator('#cert-zoom-val')).toHaveText('100%');
        await page.setViewportSize({ width: 1280, height: 860 });

        await page.locator('[data-cert-action="next-cert"]').click();
        await expect(page.locator('#cert-pos-val')).toHaveText('02 / 06');
        await page.locator('[data-cert-action="prev-cert"]').click();
        await expect(page.locator('#cert-pos-val')).toHaveText('01 / 06');
      }

      if (i % 2 === 0) {
        await page.keyboard.press('Escape');
      } else {
        await page.locator('#cert-close-btn').click();
      }
      await expect(page.locator('#cert-modal-backdrop')).toBeHidden();

      const restored = await page.evaluate(() => ({
        scrollY: Math.round(window.scrollY),
        credId: (document.activeElement as HTMLElement | null)?.getAttribute('data-view-cert') ?? '',
      }));
      expect(Math.abs(restored.scrollY - scrollBefore)).toBeLessThanOrEqual(4);
      expect(restored.credId).toBe(item.id);
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('renders dedicated vertical museum gallery on mobile without loading 3D vault GLBs or preloading certificates', async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    const glbOrCertRequests: string[] = [];

    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('/models/achievements/') || url.includes('/certificates/')) {
        glbOrCertRequests.push(url);
      }
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#credentials', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await scrollToSection(page, 'credentials');
    await page.waitForTimeout(550);

    await expect(page.locator('#vault-stage-shell')).toBeHidden();
    await expect(page.locator('#cred-grid .cred-card')).toHaveCount(6);
    await expect(page.locator('#cred-grid .cred-portrait-wrap').first()).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.screenshot({ path: path.join(SCRATCH_DIR, 'after_vault_mobile.png') });

    expect(glbOrCertRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('supports Plain View, Reduced Motion, WebGL fallback, and clean network retry inside CertificateViewer', async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto('/#credentials', { waitUntil: 'domcontentloaded' });
    await scrollToSection(page, 'credentials');
    await page.waitForTimeout(300);

    // Reduced motion automatically bypasses 3D stage and presents semantic museum cards + portraits
    await expect(page.locator('#vault-stage-shell')).toBeHidden();
    await expect(page.locator('#cred-grid .cred-portrait-wrap').first()).toBeVisible();

    // Plain View keeps semantic cards accessible without errors
    await page.locator('#plain-view-btn').click();
    await expect(page.locator('body')).toHaveClass(/plain-view/);
    await expect(page.locator('#cred-grid .cert-trigger-btn')).toHaveCount(6);

    // WebGL failure class simulation hides 3D shell gracefully
    await page.evaluate(() => document.body.classList.add('webgl-fallback'));
    await expect(page.locator('#vault-stage-shell')).toBeHidden();

    // Network failure test & inline Retry recovery in CertificateViewer
    let failOnce = true;
    await page.route('**/certificates/02_PIET_Pixel_Forge_Second_Position.webp', async (route) => {
      if (failOnce) {
        failOnce = false;
        await route.abort('failed');
      } else {
        await route.continue();
      }
    });

    await page.locator('#cred-grid [data-view-cert="cert-pixel-forge-2026"]').click();
    await expect(page.locator('#cert-modal-stage .cert-error')).toBeVisible();
    await page.locator('[data-cert-action="retry"]').click();
    await expect(page.locator('#cert-modal-stage img.cert-image-doc')).toBeVisible();
    await page.keyboard.press('Escape');

    expect(pageErrors).toEqual([]);
    // Ignore the intentional simulated aborted fetch console error
    const unexpectedErrors = consoleErrors.filter((msg) => !msg.includes('ERR_FAILED'));
    expect(unexpectedErrors).toEqual([]);
  });
});
