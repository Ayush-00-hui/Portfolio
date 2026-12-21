import { test, expect } from '@playwright/test';
import { attachErrorCollectors } from './helpers';

const INDEXABLE_PAGES = [
  {
    path: '/',
    canonical: 'https://www.ayusharya.online/',
    requiredTypes: ['WebSite', 'Person', 'ProfilePage'],
    expectedTitle: /Ayush Arya \| AI\/ML & Software Engineering Portfolio/,
    checkInProgress: true,
  },
  {
    path: '/about/',
    canonical: 'https://www.ayusharya.online/about',
    requiredTypes: ['WebSite', 'Person', 'ProfilePage', 'BreadcrumbList'],
    expectedTitle: /About Ayush Arya/,
    checkInProgress: true,
  },
  {
    path: '/projects/territory-runner/',
    canonical: 'https://www.ayusharya.online/projects/territory-runner',
    requiredTypes: ['WebSite', 'Person', 'SoftwareSourceCode', 'WebPage', 'BreadcrumbList'],
    expectedTitle: /Territory Runner — Case Study/,
    checkInProgress: false,
  },
  {
    path: '/projects/3d-ulpin/',
    canonical: 'https://www.ayusharya.online/projects/3d-ulpin',
    requiredTypes: ['WebSite', 'Person', 'SoftwareSourceCode', 'WebPage', 'BreadcrumbList'],
    expectedTitle: /3D ULPIN — Case Study/,
    checkInProgress: false,
  },
];

test.describe('Technical SEO, Structured Data, Privacy & Responsive Audit', () => {
  test('all indexable pages have unique titles, descriptions, canonicals, OG/Twitter tags, valid JSON-LD, and privacy hygiene', async ({
    page,
  }) => {
    const titles = new Set<string>();
    const descriptions = new Set<string>();

    for (const p of INDEXABLE_PAGES) {
      const { consoleErrors, pageErrors } = attachErrorCollectors(page);
      const response = await page.goto(p.path, { waitUntil: 'domcontentloaded' });
      expect(response?.status(), `${p.path} HTTP status`).toBe(200);

      await expect(page).toHaveTitle(p.expectedTitle);
      const title = await page.title();
      expect(titles.has(title), `Duplicate title on ${p.path}: ${title}`).toBe(false);
      titles.add(title);

      const desc = await page.locator('meta[name="description"]').getAttribute('content');
      expect(desc && desc.length >= 60, `Meta description too short on ${p.path}`).toBe(true);
      expect(descriptions.has(desc!), `Duplicate description on ${p.path}`).toBe(false);
      descriptions.add(desc!);

      const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
      expect(canonical).toBe(p.canonical);

      // OG & Twitter verification
      await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /.+/);
      await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', /.+/);
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', p.canonical);
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /^https:\/\/www\.ayusharya\.online\//);
      await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute('content', '1200');
      await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute('content', '630');
      await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');

      // Heading check
      await expect(page.locator('h1')).toHaveCount(1);

      // Verify JSON-LD structured data & sameAs entity linking
      const ldTexts = await page.locator('script[type="application/ld+json"]').allTextContents();
      expect(ldTexts.length).toBeGreaterThanOrEqual(1);
      const types = new Set<string>();
      const sameAs = new Set<string>();
      for (const raw of ldTexts) {
        const parsed = JSON.parse(raw);
        expect(parsed['@context']).toBe('https://schema.org');
        const nodes = Array.isArray(parsed['@graph']) ? parsed['@graph'] : [parsed];
        for (const node of nodes) {
          if (node['@type']) types.add(node['@type']);
          if (Array.isArray(node.sameAs)) {
            node.sameAs.forEach((u: string) => sameAs.add(u));
          }
        }
      }
      for (const t of p.requiredTypes) {
        expect(types.has(t), `${p.path} missing JSON-LD @type ${t}`).toBe(true);
      }
      expect(sameAs.has('https://github.com/Ayush-00-hui')).toBe(true);
      expect(sameAs.has('https://www.linkedin.com/in/ayush-arya-0b7b89331')).toBe(true);

      // Privacy & scope checks
      const rawHtml = await response!.text();
      expect(rawHtml).not.toMatch(/\bindra\b/i);
      expect(rawHtml).not.toMatch(/\/certificates\//i);

      if (p.checkInProgress) {
        expect(rawHtml).toMatch(/in progress/i);
      }

      // Confirm OG image actually resolves to 200 OK
      const ogImg = await page.locator('meta[property="og:image"]').getAttribute('content');
      const relOg = ogImg!.replace('https://www.ayusharya.online', '');
      const imgResp = await page.request.get(relOg);
      expect(imgResp.status(), `OG image ${relOg} failed`).toBe(200);

      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    }
  });

  test('about page is lightweight, WebGL-free, accessible, and responsive on desktop and mobile', async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    // Desktop check + timing
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/about/', { waitUntil: 'load' });
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(page.locator('h1')).toHaveText('Ayush Arya');
    await expect(page.locator('main')).toContainText('Panipat Institute of Engineering and Technology (PIET)');
    await expect(page.locator('main')).toContainText('Max Power Nutrition');
    await expect(page.locator('main')).toContainText('Territory Runner');
    await expect(page.locator('main')).toContainText('3D ULPIN');
    await expect(page.locator('main')).toContainText('Upcoming Project — In Progress');
    await expect(page.locator('main')).not.toContainText(/INDRA/i);

    const navTiming = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
      return nav ? { dcl: Math.round(nav.domContentLoadedEventEnd), load: Math.round(nav.loadEventEnd) } : null;
    });
    expect(navTiming?.load ?? 0).toBeLessThan(5000);

    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(desktopOverflow).toBe(false);

    // Mobile check across /about and both project pages
    await page.setViewportSize({ width: 390, height: 844 });
    for (const p of ['/about/', '/projects/territory-runner/', '/projects/3d-ulpin/']) {
      await page.goto(p, { waitUntil: 'load' });
      const mobileOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(mobileOverflow, `Horizontal overflow on mobile for ${p}`).toBe(false);
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('robots.txt and sitemap.xml are served cleanly and exclude private certificates', async ({
    request,
  }) => {
    const robotsResp = await request.get('/robots.txt');
    expect(robotsResp.status()).toBe(200);
    const robotsText = await robotsResp.text();
    expect(robotsText).toContain('Disallow: /certificates/');
    expect(robotsText).toContain('Sitemap: https://www.ayusharya.online/sitemap.xml');

    const sitemapResp = await request.get('/sitemap.xml');
    expect(sitemapResp.status()).toBe(200);
    const sitemapText = await sitemapResp.text();
    expect(sitemapText).toContain('https://www.ayusharya.online/');
    expect(sitemapText).toContain('https://www.ayusharya.online/about');
    expect(sitemapText).toContain('https://www.ayusharya.online/projects/territory-runner');
    expect(sitemapText).toContain('https://www.ayusharya.online/projects/3d-ulpin');
    expect(sitemapText).not.toContain('/certificates/');
  });
});
