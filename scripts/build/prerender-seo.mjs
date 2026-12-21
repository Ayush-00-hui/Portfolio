import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`SEO validation failed: ${msg}`);
  }
}

function validateBuiltPage(relPath, expectedCanonical, requiredTypes) {
  const fullPath = path.resolve('dist', relPath);
  assert(fs.existsSync(fullPath), `${relPath} missing from dist/`);
  const html = fs.readFileSync(fullPath, 'utf8');

  // Heading sanity
  const h1Matches = html.match(/<h1\b/gi) || [];
  assert(h1Matches.length === 1, `${relPath} expected exactly 1 <h1>, found ${h1Matches.length}`);

  // Core metadata
  assert(/<title>[^<]+<\/title>/i.test(html), `${relPath} missing <title>`);
  assert(/<meta[^>]+name="description"[^>]+content="[^"]+"/i.test(html), `${relPath} missing meta description`);
  const canonicalMatch = html.match(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/i);
  assert(canonicalMatch && canonicalMatch[1] === expectedCanonical, `${relPath} canonical mismatch (got ${canonicalMatch?.[1]})`);
  assert(/<meta[^>]+name="robots"[^>]+content="index,\s*follow/i.test(html), `${relPath} missing index, follow directive`);

  // Privacy & forbidden project checks
  assert(!/\bindra\b/i.test(html), `${relPath} must not contain Project INDRA`);
  assert(!/\/certificates\//i.test(html), `${relPath} must not expose /certificates/ URLs in HTML`);
  assert(!/(01_CertEd|02_PIET|03_Oracle|04_Google|05_Google|06_PIET)/i.test(html), `${relPath} must not expose private certificate filenames`);

  // Structured data JSON-LD validation
  const ldBlocks = [...html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
  assert(ldBlocks.length >= 1, `${relPath} missing JSON-LD structured data`);
  const foundTypes = new Set();
  const sameAs = new Set();
  for (const [, raw] of ldBlocks) {
    const parsed = JSON.parse(raw);
    assert(parsed['@context'] === 'https://schema.org', `${relPath} JSON-LD missing https://schema.org @context`);
    const nodes = Array.isArray(parsed['@graph']) ? parsed['@graph'] : [parsed];
    for (const node of nodes) {
      if (node['@type']) foundTypes.add(node['@type']);
      if (Array.isArray(node.sameAs)) {
        for (const s of node.sameAs) sameAs.add(s);
      }
    }
  }
  for (const t of requiredTypes) {
    assert(foundTypes.has(t), `${relPath} JSON-LD missing @type ${t} (found: ${[...foundTypes].join(', ')})`);
  }
  assert(sameAs.has('https://github.com/Ayush-00-hui'), `${relPath} JSON-LD missing GitHub sameAs`);
  assert(sameAs.has('https://www.linkedin.com/in/ayush-arya-0b7b89331'), `${relPath} JSON-LD missing LinkedIn sameAs`);
}

/**
 * Post-build SEO prerenderer & validator:
 * 1. Injects verified Experience, Skills, and Credentials HTML from `src/data/*.ts` into `dist/index.html`
 *    so search crawlers and JS/WebGL-free browsers read all core content.
 * 2. Validates metadata, canonicals, structured data, privacy rules, and forbidden references across all built pages.
 */
async function run() {
  const distHtmlPath = path.resolve('dist/index.html');
  if (!fs.existsSync(distHtmlPath)) {
    throw new Error('dist/index.html not found; run vite build first.');
  }

  const outFile = path.resolve('.tmp-prerender-data.mjs');
  try {
    await build({
      stdin: {
        contents: `
          export { EXPERIENCE, TECHNICAL_SKILLS } from './src/data/theOtherSideData.ts';
          export { CREDENTIALS } from './src/data/credentials.ts';
        `,
        resolveDir: process.cwd(),
        loader: 'ts',
      },
      bundle: true,
      format: 'esm',
      platform: 'node',
      outfile: outFile,
      logLevel: 'silent',
    });

    const { EXPERIENCE, TECHNICAL_SKILLS, CREDENTIALS } = await import(
      new URL(`file://${outFile.replace(/\\/g, '/')}`).href
    );

    const expHtml = EXPERIENCE.map(
      (e, i) => `
      <article class="timeline-item${i === 0 ? ' is-current' : ''}">
        <div class="timeline-card">
          <div class="timeline-meta">
            <span class="timeline-period">${escapeHtml(e.period)}</span>
            <span class="timeline-org">${escapeHtml(e.organization)} · ${escapeHtml(e.location)}</span>
          </div>
          <h3 class="timeline-role">${escapeHtml(e.role)}</h3>
          <p class="timeline-sum">${escapeHtml(e.summary)}</p>
          <div class="timeline-foot">
            <div class="timeline-tags">
              ${e.highlight ? `<span class="exp-hl">${escapeHtml(e.highlight)}</span>` : ''}
              ${e.technologies.map((t) => `<span class="tech-tag">${escapeHtml(t)}</span>`).join('')}
            </div>
          </div>
        </div>
      </article>`
    ).join('');

    const skillsHtml = TECHNICAL_SKILLS.map(
      (s) => `
      <div class="skill-col">
        <div class="skill-col-head"><h4>${escapeHtml(s.group)}</h4></div>
        <p class="skill-items">${s.items.map(escapeHtml).join(' · ')}</p>
        ${s.projectLink ? `<a href="${escapeHtml(s.projectLink.href)}" class="skill-link">${escapeHtml(s.projectLink.label)} →</a>` : ''}
      </div>`
    ).join('');

    const credsHtml = CREDENTIALS.map(
      (c) => `
      <article class="cred-card">
        <div class="cred-card-top">
          <span class="cred-cat" data-cat="${escapeHtml(c.category)}">${escapeHtml(c.categoryLabel)}</span>
          ${c.achievement ? `<span class="cred-achievement">${escapeHtml(c.achievement)}</span>` : ''}
        </div>
        <h3 class="cred-title">${escapeHtml(c.title)}</h3>
        <div class="cred-org">${escapeHtml(c.organization)}</div>
        <div class="cred-meta-list">
          ${c.trainingPeriod ? `<span>Training period: ${escapeHtml(c.trainingPeriod)}</span>` : ''}
          <span>${escapeHtml(c.dateLabel ?? 'Issued')}: ${escapeHtml(c.issuedAt)}</span>
          ${c.expiresAt ? `<span>Valid until: ${escapeHtml(c.expiresAt)}</span>` : ''}
        </div>
      </article>`
    ).join('');

    let html = fs.readFileSync(distHtmlPath, 'utf8');
    const expRe = /<div\s+class="exp-timeline"\s+id="exp-list">\s*<\/div>/;
    const skillsRe = /<div\s+class="skills-grid"\s+id="skills-grid">\s*<\/div>/;
    const credsRe = /<div\s+class="cred-grid"\s+id="cred-grid">\s*<\/div>/;

    assert(expRe.test(html), 'dist/index.html missing #exp-list mount point');
    assert(skillsRe.test(html), 'dist/index.html missing #skills-grid mount point');
    assert(credsRe.test(html), 'dist/index.html missing #cred-grid mount point');

    html = html
      .replace(expRe, `<div class="exp-timeline" id="exp-list">${expHtml}</div>`)
      .replace(skillsRe, `<div class="skills-grid" id="skills-grid">${skillsHtml}</div>`)
      .replace(credsRe, `<div class="cred-grid" id="cred-grid">${credsHtml}</div>`);

    fs.writeFileSync(distHtmlPath, html, 'utf8');

    // Validate all built indexable pages
    validateBuiltPage('index.html', 'https://www.ayusharya.online/', ['WebSite', 'Person', 'ProfilePage']);
    validateBuiltPage('about/index.html', 'https://www.ayusharya.online/about', ['WebSite', 'Person', 'ProfilePage', 'BreadcrumbList']);
    validateBuiltPage('projects/territory-runner/index.html', 'https://www.ayusharya.online/projects/territory-runner', ['WebSite', 'Person', 'SoftwareSourceCode', 'WebPage', 'BreadcrumbList']);
    validateBuiltPage('projects/3d-ulpin/index.html', 'https://www.ayusharya.online/projects/3d-ulpin', ['WebSite', 'Person', 'SoftwareSourceCode', 'WebPage', 'BreadcrumbList']);

    // Check companion robot status wording on home & about
    assert(/in progress/i.test(fs.readFileSync(distHtmlPath, 'utf8')), 'dist/index.html missing "in progress" label for robotics concept');
    assert(/in progress/i.test(fs.readFileSync(path.resolve('dist/about/index.html'), 'utf8')), 'dist/about/index.html missing "in progress" label for robotics concept');

    // Check robots.txt and sitemap.xml copied cleanly
    const robots = fs.readFileSync(path.resolve('dist/robots.txt'), 'utf8');
    const sitemap = fs.readFileSync(path.resolve('dist/sitemap.xml'), 'utf8');
    assert(robots.includes('Disallow: /certificates/'), 'dist/robots.txt missing /certificates/ disallow');
    assert(robots.includes('https://www.ayusharya.online/sitemap.xml'), 'dist/robots.txt missing sitemap URL');
    for (const loc of [
      'https://www.ayusharya.online/',
      'https://www.ayusharya.online/about',
      'https://www.ayusharya.online/projects/territory-runner',
      'https://www.ayusharya.online/projects/3d-ulpin',
    ]) {
      assert(sitemap.includes(`<loc>${loc}</loc>`), `dist/sitemap.xml missing ${loc}`);
    }
    assert(!sitemap.includes('/certificates/'), 'dist/sitemap.xml must not include /certificates/');

    console.log('Prerendered and validated SEO metadata across all 4 indexable pages.');
  } finally {
    if (fs.existsSync(outFile)) fs.unlinkSync(outFile);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
