import { CASE_STUDIES, EXPERIENCE, IDENTITY } from '../data/theOtherSideData';
import { CREDENTIALS } from '../data/credentials';
import type { CaseStudyId } from '../core/NavigationController';
import { StudioAudio } from '../audio/StudioAudio';
import type { NexusEngine } from '../webgl/NexusEngine';

export function buildCaseStudyHtml(id: CaseStudyId): { title: string; html: string } {
  const s = CASE_STUDIES[id];
  return {
    title: `${s.index} // ${s.title}`,
    html: `
      <p style="color:var(--ink);font-size:15.5px;"><strong>${s.oneLiner}</strong></p>
      <div class="study-shots">
        ${s.screenshots
          .map(
            (sc) =>
              `<figure><img src="${sc.src}" alt="${sc.caption}" loading="lazy" /><figcaption>${sc.caption}</figcaption></figure>`
          )
          .join('')}
      </div>
      <h4 style="color:var(--amber);margin:14px 0 4px;">Problem &amp; Objective</h4><p>${s.problem}</p>
      <h4 style="color:var(--amber);margin:14px 0 4px;">User Workflow</h4><p>${s.workflow}</p>
      <h4 style="color:var(--amber);margin:14px 0 4px;">Architecture</h4><ul>${s.architecture
        .map((a) => `<li>${a}</li>`)
        .join('')}</ul>
      <h4 style="color:var(--amber);margin:14px 0 4px;">Technical Challenges</h4><p>${s.challenges}</p>
      <h4 style="color:var(--amber);margin:14px 0 4px;">Verified Contribution</h4><p>${s.contribution}</p>
      <p style="font-family:var(--font-mono);font-size:12px;">Technologies: ${s.technologies.join(' · ')}</p>
      <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:12px;">
        <a href="${s.repoUrl}" target="_blank" rel="noopener noreferrer" class="btn-solid sm">Open Repository ↗</a>
        ${id === 'territory-runner' ? '<button type="button" class="btn-outline" id="open-anticheat-lab-btn">GPS Anti-Cheat ML Lab</button>' : ''}
      </div>
    `,
  };
}

export function openResumeModal(openModal: (title: string, html: string) => void): void {
  openModal(
    'AYUSH ARYA — VERIFIED RÉSUMÉ',
    `
      <p><strong>${IDENTITY.heroRole}</strong><br/>Delhi, India · B.Tech CSE (AI &amp; ML), PIET (Expected 2028)</p>
      <h4 style="color:var(--amber);margin:14px 0 6px;">Experience</h4>
      ${EXPERIENCE.map((e) => `<p><strong>${e.role}</strong> — ${e.organization} (${e.period})<br/>${e.summary}</p>`).join('')}
      <h4 style="color:var(--amber);margin:14px 0 6px;">Credentials &amp; Achievements</h4>
      ${CREDENTIALS.map((c) => `<p>◆ <strong>${c.title}</strong> — ${c.organization} (${c.achievement ? `${c.achievement}, ` : ''}${c.issuedAt})</p>`).join('')}
      <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:14px;">
        <button type="button" class="btn-solid sm" id="print-resume-btn">Print Résumé</button>
        <a href="${IDENTITY.github}" target="_blank" rel="noopener noreferrer" class="btn-outline">GitHub ↗</a>
        <a href="${IDENTITY.linkedin}" target="_blank" rel="noopener noreferrer" class="btn-outline">LinkedIn ↗</a>
      </div>
    `
  );
  document.getElementById('print-resume-btn')?.addEventListener('click', () => {
    window.print();
  });
}

export function openRecruiterBriefModal(
  openModal: (title: string, html: string) => void,
  engine: NexusEngine | null
): void {
  const teamIntroSummary = [
    `${IDENTITY.name} — ${IDENTITY.heroRole}`,
    `Education: ${IDENTITY.whoMeta}`,
    `Core Systems: Territory Runner (Flutter + Go + PostGIS + LightGBM anti-cheat) | 3D ULPIN (Three.js + FastAPI + PostGIS volumetric land twin) | Companion Robotics Concept`,
    `Experience: ${EXPERIENCE.map((e) => `${e.role} @ ${e.organization} (${e.period})`).join(' | ')}`,
    `Selected Credentials: ${CREDENTIALS.slice(0, 3).map((c) => c.title).join(' · ')}`,
    `Contact: ${IDENTITY.email} | GitHub: ${IDENTITY.github} | Portfolio: https://www.ayusharya.online`,
  ].join('\n');

  openModal(
    '15-SECOND HIRING BRIEF // AYUSH ARYA',
    `
      <p style="font-family:var(--font-mono);font-size:11px;color:var(--amber);letter-spacing:0.08em;margin-top:0;">VERIFIED ENGINEERING SPEC SHEET · ZERO FLUFF</p>
      <p><strong>${IDENTITY.name}</strong> — ${IDENTITY.whoMeta} (${IDENTITY.heroRole}). Focused on AI/ML pipelines, spatial Three.js systems, Go/FastAPI services, and applied automation.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin:14px 0;">
        <div style="padding:12px;border:1px solid var(--border-subtle);background:rgba(16,18,22,0.85);">
          <strong style="color:var(--ink-paper);display:block;margin-bottom:4px;">01 · Systems Built</strong>
          <span style="font-size:13px;color:var(--ink-muted);">• Territory Runner (Go + PostGIS + Flutter)<br/>• 3D ULPIN Twin (Three.js + FastAPI)<br/>• Production LLM Automation (Python + FastAPI)</span>
        </div>
        <div style="padding:12px;border:1px solid var(--border-subtle);background:rgba(16,18,22,0.85);">
          <strong style="color:var(--ink-paper);display:block;margin-bottom:4px;">02 · Recognized Work</strong>
          <span style="font-size:13px;color:var(--ink-muted);">• Pixel Forge Ignite AI 2K26 — 2nd Position<br/>• Oracle OCI AI Foundations Associate<br/>• PIET Internal SIH 2025 Finalist</span>
        </div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:16px;">
        <button type="button" class="btn-solid sm" id="copy-brief-summary-btn">Copy Intro Summary for Team</button>
        <a href="mailto:${IDENTITY.email}" class="btn-outline">Email ${IDENTITY.email} ↗</a>
        <a href="${IDENTITY.github}" target="_blank" rel="noopener noreferrer" class="btn-outline">GitHub ↗</a>
        <a href="${IDENTITY.linkedin}" target="_blank" rel="noopener noreferrer" class="btn-outline">LinkedIn ↗</a>
      </div>
      <p id="brief-copy-status" role="status" aria-live="polite" style="font-family:var(--font-mono);font-size:11px;color:#4ade80;margin-top:10px;" hidden>Copied candidate brief to clipboard!</p>
    `
  );

  document.getElementById('copy-brief-summary-btn')?.addEventListener('click', async () => {
    const status = document.getElementById('brief-copy-status');
    try {
      await navigator.clipboard.writeText(teamIntroSummary);
      if (status) {
        status.textContent = 'Copied verified team summary to clipboard!';
        status.hidden = false;
      }
      engine?.triggerDeskCelebration();
      StudioAudio.playConfirm();
    } catch {
      if (status) {
        status.textContent = `Clipboard unavailable — email ${IDENTITY.email}.`;
        status.hidden = false;
      }
    }
  });
}
