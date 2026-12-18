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

/**
 * Post-build SEO prerenderer: injects verified Experience, Skills, and Credentials HTML
 * generated from `src/data/theOtherSideData.ts` + `src/data/credentials.ts` directly
 * into `dist/index.html` so search crawlers and JS/WebGL-free browsers read all core content.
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
    html = html
      .replace(/<div\s+class="exp-timeline"\s+id="exp-list">\s*<\/div>/, `<div class="exp-timeline" id="exp-list">${expHtml}</div>`)
      .replace(/<div\s+class="skills-grid"\s+id="skills-grid">\s*<\/div>/, `<div class="skills-grid" id="skills-grid">${skillsHtml}</div>`)
      .replace(/<div\s+class="cred-grid"\s+id="cred-grid">\s*<\/div>/, `<div class="cred-grid" id="cred-grid">${credsHtml}</div>`);

    fs.writeFileSync(distHtmlPath, html, 'utf8');
    console.log('Prerendered SEO content into dist/index.html cleanly.');
  } finally {
    if (fs.existsSync(outFile)) fs.unlinkSync(outFile);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
