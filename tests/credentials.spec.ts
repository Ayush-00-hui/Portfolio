import { test, expect } from '@playwright/test';
import {
  attachErrorCollectors,
  skipIntroIfVisible,
  scrollToSection,
  assertNoHorizontalOverflow,
} from './helpers';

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

test.describe('Credentials & Achievements Gallery and Lazy Certificate Viewer', () => {
  test('never preloads certificate images before click and shows all 6 verified cards cleanly', async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);
    const certRequests: string[] = [];

    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('/certificates/') || url.includes('CertificateViewer')) {
        certRequests.push(url);
      }
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);

    await expect(page.locator('#hero-artwork-viewport')).toBeVisible();

    await scrollToSection(page, 'experience');
    await page.waitForTimeout(250);
    await expect(page.locator('#exp-list .timeline-item')).toHaveCount(4);
    await expect(page.locator('#skills-grid .skill-col')).toHaveCount(6);

    await scrollToSection(page, 'credentials');
    await page.waitForTimeout(550);

    await expect(page.locator('#credentials .cred-headline')).toHaveText('Beyond the code.');
    await expect(page.locator('#credentials .cred-subtitle')).toHaveText('Learning, building and competing.');

    const cards = page.locator('#cred-grid .cred-card');
    await expect(cards).toHaveCount(6);
    await expect(page.locator('#cred-grid .cert-trigger-btn')).toHaveCount(6);
    await expect(page.locator('#cred-grid img')).toHaveCount(0);

    // Team name must never appear in portfolio copy
    const bodyText = await page.locator('body').innerText();
    expect(bodyText.toUpperCase()).not.toContain('XR-TRIBE');

    // Featured tier checks
    await expect(page.locator('[data-cred-id="cert-pixel-forge-2026"]')).toHaveClass(/is-gold/);
    await expect(page.locator('[data-cred-id="cert-sih-internal-2025"]')).toHaveClass(/is-featured/);
    await expect(page.locator('[data-cred-id="cert-oci-ai-2025"]')).toHaveClass(/is-featured/);

    await scrollToSection(page, 'contact');
    await page.waitForTimeout(250);
    await expect(page.locator('#contact-voxel-canvas')).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Strict lazy loading: ZERO certificate assets or viewer chunk before clicking View Certificate
    expect(certRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('opens all 6 certificate viewers individually on click with zoom, Escape, and scroll/focus restoration', async ({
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
    await page.waitForTimeout(500);

    // Zero loads prior to interaction
    expect(loadedUrls).toEqual([]);

    for (let i = 0; i < EXPECTED_CREDS.length; i++) {
      const item = EXPECTED_CREDS[i];
      const trigger = page.locator(`[data-view-cert="${item.id}"]`);
      await trigger.scrollIntoViewIfNeeded();
      await page.waitForTimeout(120);

      const scrollBefore = await page.evaluate(() => Math.round(window.scrollY));
      const countBefore = loadedUrls.length;

      await trigger.click();

      await expect(page.locator('#cert-modal-backdrop')).toBeVisible();
      await expect(page.locator('#cert-modal-title')).toHaveText(item.title);

      const img = page.locator('#cert-modal-stage img.cert-image-doc');
      await expect(img).toBeVisible();

      const dims = await img.evaluate((el) => {
        const im = el as HTMLImageElement;
        return { w: im.naturalWidth, h: im.naturalHeight };
      });
      expect(dims.w, `${item.asset} naturalWidth`).toBeGreaterThan(500);
      expect(dims.h, `${item.asset} naturalHeight`).toBeGreaterThan(350);

      // Verify exactly this certificate URL was requested after clicking
      const newUrls = loadedUrls.slice(countBefore);
      expect(newUrls.some((u) => u.includes(item.asset))).toBe(true);

      if (i === 0) {
        await expect(page.locator('#cert-pos-val')).toHaveText('01 / 06');
        await expect(page.locator('#cert-open-original')).toContainText('Open Display Copy');
        await page.locator('[data-cert-action="zoom-in"]').click();
        await expect(page.locator('#cert-zoom-val')).toHaveText('125%');
        await page.locator('[data-cert-action="zoom-out"]').click();
        await expect(page.locator('#cert-zoom-val')).toHaveText('100%');
        await page.locator('[data-cert-action="fit-width"]').click();
        await expect(page.locator('#cert-zoom-val')).toHaveText(/^\d+%$/);
        await page.locator('[data-cert-action="actual-size"]').click();
        await expect(page.locator('#cert-zoom-val')).toHaveText(/^\d+%$/);
        await page.locator('[data-cert-action="zoom-reset"]').click();
        await expect(page.locator('#cert-zoom-val')).toHaveText('100%');
        await page.locator('[data-cert-action="next-cert"]').click();
        await expect(page.locator('#cert-pos-val')).toHaveText('02 / 06');
        await page.locator('[data-cert-action="prev-cert"]').click();
        await expect(page.locator('#cert-pos-val')).toHaveText('01 / 06');
      }

      // Close via Escape on odd items, Close button on even items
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
});
