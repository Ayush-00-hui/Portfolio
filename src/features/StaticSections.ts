import {
  EXPERIENCE,
  TECHNICAL_SKILLS,
  type SkillCategory,
} from '../data/theOtherSideData';
import { CREDENTIALS, type CredentialCategory } from '../data/credentials';
import { StudioAudio } from '../audio/StudioAudio';

const SKILL_ICONS: Record<SkillCategory['icon'], string> = {
  code: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
  brain: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M4.9 4.9l2.1 2.1m10 10 2.1 2.1M2 12h3m14 0h3M4.9 19.1 7 17m10-10 2.1-2.1"/></svg>',
  layers: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/></svg>',
  cube: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
  server: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="3" width="20" height="7" rx="1"/><rect x="2" y="14" width="20" height="7" rx="1"/><line x1="6" y1="6.5" x2="6.01" y2="6.5"/><line x1="6" y1="17.5" x2="6.01" y2="17.5"/></svg>',
  database: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/><path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3"/></svg>',
};

const CRED_ICONS: Record<CredentialCategory, string> = {
  competition:
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>',
  hackathon:
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
  certification:
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>',
  training:
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><polyline points="7 10 10 13 7 16"/><line x1="12" y1="16" x2="17" y2="16"/></svg>',
  course:
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>',
};

const SKILL_PROVENANCE: Record<string, { where: string; href: string; cta: string }> = {
  python: {
    where: 'Territory Runner anti-cheat telemetry · 3D ULPIN FastAPI backend · Max Power Nutrition agent (300+ req/day) · Swaptech & Brain Hub internships.',
    href: '#experience',
    cta: 'See Applied Roles ↑',
  },
  pytorch: {
    where: 'Applied machine learning training pipelines during Data Science internship at The Brain Hub.',
    href: '#experience',
    cta: 'Brain Hub Role ↑',
  },
  'scikit-learn': {
    where: 'Tabular feature evaluation and classical ML baselines alongside Territory Runner LightGBM benchmarking.',
    href: '#territory',
    cta: 'Territory Runner →',
  },
  'llm agents': {
    where: 'Production marketing & content automation agent for Max Power Nutrition handling 300+ daily requests.',
    href: '#experience',
    cta: 'Max Power Role ↑',
  },
  flutter: {
    where: 'Cross-platform GPS mobile client in Territory Runner (live trajectory stream, polygon loop capture & daily standings).',
    href: '#territory',
    cta: 'Inspect Territory →',
  },
  go: {
    where: 'High-concurrency backend API & loop-closure adjudication engine powering Territory Runner.',
    href: '#territory',
    cta: 'Inspect Territory →',
  },
  fastapi: {
    where: 'Volumetric extrusion spatial service in 3D ULPIN and production automation APIs at Max Power Nutrition.',
    href: '#ulpin',
    cta: 'Inspect 3D ULPIN →',
  },
  'three.js': {
    where: 'Powering every 3D scene across this portfolio & 3D ULPIN’s multi-storey cadastral twin.',
    href: '#ulpin',
    cta: 'Open 3D ULPIN →',
  },
  'webgl / glsl': {
    where: 'Single shared WebGL2 scissor/viewport renderer with custom Fresnel & shadow shader choreography.',
    href: '#hero',
    cta: 'Hero Desk ↑',
  },
  postgis: {
    where: 'Polygon overlap checks in Territory Runner and 3D parcel envelope validation in 3D ULPIN.',
    href: '#territory',
    cta: 'Inspect Territory →',
  },
  'postgis 3.4': {
    where: 'Spatial indexing and geometric containment queries inside PostgreSQL 16 for Territory Runner & 3D ULPIN.',
    href: '#territory',
    cta: 'Inspect Territory →',
  },
  'postgresql 16': {
    where: 'Primary geospatial & transactional persistence layer paired with PostGIS 3.4.',
    href: '#ulpin',
    cta: 'Open 3D ULPIN →',
  },
  blender: {
    where: 'Blender 5.3 OptiX Cycles modeling, rigging, and contact AO texture baking across all hero & vault 3D assets.',
    href: '#credentials',
    cta: 'Achievement Vault ↓',
  },
  docker: {
    where: 'Containerized CI/CD pipelines and reproducible ML workflows built during PIET DevOps & MLOps training.',
    href: '#experience',
    cta: 'DevOps Role ↑',
  },
  'github actions': {
    where: 'Automated build validation & deployment pipelines paired with Docker container workflows.',
    href: '#experience',
    cta: 'DevOps Role ↑',
  },
  playwright: {
    where: 'End-to-end headless Chromium regression & multi-viewport visual suite verifying this portfolio.',
    href: '#hero',
    cta: 'Top of Studio ↑',
  },
};

/** Renders static Experience timeline (with pipeline replay/fault drawer), Skills matrix, and Credentials cards. */
export function renderStaticContent(): void {
  const expList = document.getElementById('exp-list');
  if (expList) {
    const pipelineNodesFor = (idx: number): string[] =>
      idx === 0
        ? ['Event Cron', 'LLM Router', 'Schema Guard', 'FastAPI', 'Dispatch']
        : ['Git Commit', 'Docker Build', 'ML Train', 'CI Gate', 'Prod Sync'];

    expList.innerHTML = EXPERIENCE.map((e, i) => {
      const nodes = pipelineNodesFor(i);
      return `
      <article class="timeline-item${i === 0 ? ' is-current' : ''}" data-exp-text="${`${e.role} ${e.organization} ${e.technologies.join(' ')}`.toLowerCase()}">
        <div class="timeline-rail" aria-hidden="true">
          <span class="timeline-node"></span>
          <span class="timeline-stem"></span>
        </div>
        <div class="timeline-card">
          <div class="timeline-meta">
            <span class="timeline-period">${e.period}</span>
            <span class="timeline-org">${e.organization} · ${e.location}</span>
          </div>
          <h3 class="timeline-role">${e.role}</h3>
          <p class="timeline-sum">${e.summary}</p>
          ${i === 0 ? `<div class="exp-pipeline-trace" aria-hidden="true"><span class="exp-pipe-dot"></span><span>TRIGGER → PROMPT LOGIC → FASTAPI → DAILY DISPATCH (ACTIVE)</span></div>` : ''}
          <div class="exp-xray-bar">
            <button type="button" class="pill-btn exp-xray-toggle" data-exp-xray="${i}" aria-expanded="false">Inspect Pipeline</button>
          </div>
          <div class="exp-xray-drawer" id="exp-xray-drawer-${i}" hidden>
            <div class="exp-xray-nodes" data-exp-nodes="${i}">
              ${nodes
                .map(
                  (label, ni) => `
                <span class="exp-node" data-node-idx="${ni}">
                  <span class="exp-node-dot"></span>
                  <span>${label}</span>
                </span>
                ${ni < nodes.length - 1 ? '<span class="exp-edge" aria-hidden="true"><span class="exp-packet"></span></span>' : ''}`
                )
                .join('')}
            </div>
            <div class="exp-xray-foot">
              <span class="exp-xray-status" id="exp-xray-status-${i}">NOMINAL // THROUGHPUT OK</span>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="pill-btn" data-exp-replay="${i}">Step Replay ▶</button>
                <button type="button" class="pill-btn exp-fault-btn" data-exp-fault="${i}">Simulate Failure → Auto-Recover</button>
              </div>
            </div>
          </div>
          <div class="timeline-foot">
            <div class="timeline-tags">
              ${e.highlight ? `<span class="exp-hl">${e.highlight}</span>` : ''}
              ${e.technologies.map((t) => `<button type="button" class="tech-tag tech-tag-btn" data-exp-tag="${t.toLowerCase()}">${t}</button>`).join('')}
            </div>
          </div>
        </div>
      </article>`;
    }).join('');

    expList.querySelectorAll<HTMLButtonElement>('[data-exp-xray]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = btn.getAttribute('data-exp-xray');
        const drawer = idx ? document.getElementById(`exp-xray-drawer-${idx}`) : null;
        if (!drawer) return;
        const nextOpen = drawer.hidden;
        drawer.hidden = !nextOpen;
        btn.setAttribute('aria-expanded', String(nextOpen));
        btn.textContent = nextOpen ? 'Hide Pipeline' : 'Inspect Pipeline';
        StudioAudio.playToggleClick();
      });
    });

    expList.querySelectorAll<HTMLButtonElement>('[data-exp-replay]').forEach((btn) => {
      let timer: number | null = null;
      btn.addEventListener('click', () => {
        const idx = btn.getAttribute('data-exp-replay');
        if (!idx) return;
        const nodesWrap = document.querySelector(`[data-exp-nodes="${idx}"]`);
        const statusEl = document.getElementById(`exp-xray-status-${idx}`);
        if (!nodesWrap || !statusEl) return;
        const nodes = Array.from(nodesWrap.querySelectorAll<HTMLElement>('.exp-node'));
        if (nodes.length === 0) return;

        if (timer !== null) window.clearInterval(timer);
        nodes.forEach((n) => n.classList.remove('is-replay-node'));

        const latencies = [14, 38, 285, 19, 24];
        let step = 0;
        const advance = () => {
          nodes.forEach((n, ni) => n.classList.toggle('is-replay-node', ni === step));
          const label = nodes[step]?.textContent?.trim() || `Stage ${step + 1}`;
          const ms = latencies[step % latencies.length];
          statusEl.textContent = `TRACE ${step + 1}/${nodes.length} · ${label} (${ms}ms) → OK`;
          StudioAudio.playKeyTap(-0.4 + (step / Math.max(1, nodes.length - 1)) * 0.8);
          step++;
          if (step >= nodes.length && timer !== null) {
            window.clearInterval(timer);
            timer = null;
            window.setTimeout(() => {
              nodes.forEach((n) => n.classList.remove('is-replay-node'));
              statusEl.textContent = '✓ PIPELINE TRACE COMPLETE (TOTAL 380ms · 0 ERRORS)';
              StudioAudio.playConfirm();
            }, 650);
          }
        };
        advance();
        timer = window.setInterval(advance, 560);
      });
    });

    expList.querySelectorAll<HTMLButtonElement>('[data-exp-fault]').forEach((btn) => {
      let busy = false;
      btn.addEventListener('click', () => {
        if (busy) return;
        const idx = btn.getAttribute('data-exp-fault');
        if (!idx) return;
        const drawer = document.getElementById(`exp-xray-drawer-${idx}`);
        const statusEl = document.getElementById(`exp-xray-status-${idx}`);
        if (!drawer || !statusEl) return;

        busy = true;
        btn.disabled = true;
        drawer.classList.remove('is-retrying', 'is-recovered');
        drawer.classList.add('is-fault');
        statusEl.textContent = '⚠ 502 UPSTREAM TIMEOUT @ NODE 3 → OPENING GUARD';
        StudioAudio.playToggleClick();

        window.setTimeout(() => {
          drawer.classList.remove('is-fault');
          drawer.classList.add('is-retrying');
          statusEl.textContent = '↻ BACKOFF RETRY #1 (400ms JITTER) → RE-ROUTING';
        }, 700);

        window.setTimeout(() => {
          drawer.classList.remove('is-retrying');
          drawer.classList.add('is-recovered');
          statusEl.textContent = '✓ CIRCUIT CLOSED · AUTO-RECOVERED (0 DROPPED)';
          StudioAudio.playConfirm();
          window.setTimeout(() => {
            drawer.classList.remove('is-recovered');
            statusEl.textContent = 'NOMINAL // THROUGHPUT OK';
            btn.disabled = false;
            busy = false;
          }, 1600);
        }, 1500);
      });
    });
  }

  const skillsGrid = document.getElementById('skills-grid');
  if (skillsGrid) {
    skillsGrid.innerHTML = TECHNICAL_SKILLS.map(
      (s, idx) => `
      <div class="skill-col" data-skill-domain-idx="${idx}" data-skill-text="${`${s.group} ${s.items.join(' ')}`.toLowerCase()}">
        <div class="skill-col-top">
          <div class="skill-col-head">
            <span class="skill-icon">${SKILL_ICONS[s.icon]}</span>
            <h4>${s.group}</h4>
          </div>
          <span class="skill-col-idx">0${idx + 1}</span>
        </div>
        <div class="skill-chips">
          ${s.items
            .map(
              (item) =>
                `<button type="button" class="skill-chip" data-skill-chip="${item.toLowerCase()}" aria-pressed="false">${item}</button>`
            )
            .join('')}
        </div>
        ${s.projectLink ? `<a href="${s.projectLink.href}" class="skill-link">${s.projectLink.label} →</a>` : ''}
      </div>`
    ).join('');

    const domainBtns = document.querySelectorAll<HTMLButtonElement>('[data-skill-domain]');
    const skillCols = Array.from(skillsGrid.querySelectorAll<HTMLElement>('.skill-col'));
    const skillChips = Array.from(skillsGrid.querySelectorAll<HTMLButtonElement>('[data-skill-chip]'));
    const provDock = document.getElementById('skills-provenance-dock');
    const provKicker = document.getElementById('skills-prov-kicker');
    const provText = document.getElementById('skills-prov-text');
    const provLink = document.getElementById('skills-prov-link') as HTMLAnchorElement | null;
    const clearBtn = document.getElementById('skills-clear-btn') as HTMLButtonElement | null;
    const countLabel = document.getElementById('skills-count-label');

    let activeDomain = 'all';
    let activeToken: string | null = null;

    const syncSkillsUi = () => {
      domainBtns.forEach((b) => {
        const match = b.getAttribute('data-skill-domain') === activeDomain;
        b.classList.toggle('is-active', match);
        b.setAttribute('aria-pressed', String(match));
      });

      let visibleTools = 0;
      skillCols.forEach((col, cIdx) => {
        const domainMatch = activeDomain === 'all' || Number(activeDomain) === cIdx;
        const txt = col.getAttribute('data-skill-text') || '';
        const tokenMatch = !activeToken || txt.includes(activeToken);
        const lit = domainMatch && tokenMatch;
        if (lit) visibleTools += TECHNICAL_SKILLS[cIdx].items.length;

        col.classList.toggle('is-constellation-match', Boolean(activeToken && tokenMatch));
        col.classList.toggle('is-skill-dim', !lit);
      });

      skillChips.forEach((chip) => {
        const isHit = activeToken !== null && chip.getAttribute('data-skill-chip') === activeToken;
        chip.classList.toggle('is-active', isHit);
        chip.setAttribute('aria-pressed', String(isHit));
      });

      if (provDock && provKicker && provText && provLink) {
        if (activeToken) {
          const hitCol = TECHNICAL_SKILLS.find((s) =>
            s.items.some((item) => item.toLowerCase() === activeToken)
          );
          const custom = SKILL_PROVENANCE[activeToken];
          provKicker.textContent = `PROVENANCE // ${activeToken.toUpperCase()}`;
          provText.textContent =
            custom?.where ??
            `Part of Ayush's ${hitCol?.group ?? 'engineering'} stack — shipped across verified portfolio projects & internships.`;
          provLink.href = custom?.href ?? hitCol?.projectLink?.href ?? '#selected-work';
          provLink.textContent = custom?.cta ?? `${hitCol?.projectLink?.label ?? 'Explore Work'} →`;
          provDock.hidden = false;
        } else {
          provDock.hidden = true;
        }
      }

      if (clearBtn) {
        clearBtn.hidden = activeDomain === 'all' && activeToken === null;
      }
      if (countLabel) {
        countLabel.textContent =
          activeToken
            ? `FOCUSED // ${activeToken.toUpperCase()}`
            : activeDomain === 'all'
              ? '06 DOMAINS // 34 TOOLS'
              : `DOMAIN 0${Number(activeDomain) + 1} // ${visibleTools} TOOLS`;
      }
    };

    domainBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        activeDomain = btn.getAttribute('data-skill-domain') || 'all';
        activeToken = null;
        StudioAudio.playToggleClick();
        syncSkillsUi();
      });
    });

    skillChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        const tok = chip.getAttribute('data-skill-chip');
        if (!tok) return;
        activeToken = activeToken === tok ? null : tok;
        StudioAudio.playDetentClick();
        syncSkillsUi();
      });
    });

    clearBtn?.addEventListener('click', () => {
      activeDomain = 'all';
      activeToken = null;
      StudioAudio.playToggleClick();
      syncSkillsUi();
    });

    skillCols.forEach((col) => {
      col.addEventListener('pointermove', (e: PointerEvent) => {
        const rect = col.getBoundingClientRect();
        col.style.setProperty('--sk-mx', `${(((e.clientX - rect.left) / Math.max(1, rect.width)) * 100).toFixed(1)}%`);
        col.style.setProperty('--sk-my', `${(((e.clientY - rect.top) / Math.max(1, rect.height)) * 100).toFixed(1)}%`);
      });
    });
  }

  const credGrid = document.getElementById('cred-grid');
  if (credGrid) {
    credGrid.innerHTML = CREDENTIALS.map((c, idx) => {
      const tierClass =
        c.accent === 'gold'
          ? ' is-featured is-gold'
          : c.accent === 'featured'
            ? ' is-featured'
            : '';
      const achievementBadge = c.achievement
        ? `<span class="cred-achievement" data-accent="${c.accent}">${c.achievement}</span>`
        : '';
      const metaRows = [
        c.trainingPeriod ? `<span>Training period: ${c.trainingPeriod}</span>` : '',
        `<span>${c.dateLabel ?? 'Issued'}: ${c.issuedAt}</span>`,
        c.expiresAt ? `<span>Valid until: ${c.expiresAt}</span>` : '',
      ]
        .filter(Boolean)
        .join('');
      return `
      <article class="cred-card${tierClass}" style="--stagger-i: ${idx};" data-cred-id="${c.id}">
        <div class="cred-portrait-wrap" aria-hidden="true">
          <img
            src="${c.portraitUrl}"
            alt=""
            class="cred-portrait-img"
            loading="lazy"
            decoding="async"
            width="240"
            height="240"
          />
        </div>
        <div class="cred-card-body">
          <div class="cred-card-top">
            <span class="cred-cat" data-cat="${c.category}">
              <span class="cred-cat-index">${c.index}</span>
              <span class="cred-cat-icon">${CRED_ICONS[c.category]}</span>
              <span>${c.categoryLabel}</span>
            </span>
            ${achievementBadge}
          </div>
          <h3 class="cred-title">${c.title}</h3>
          <div class="cred-org">${c.organization}</div>
          <p class="cred-sculpture-note">${c.sculptureTitle}</p>
          <div class="cred-meta-list">${metaRows}</div>
          <div class="cred-actions">
            <button type="button" class="pill-btn cred-focus-btn" data-focus-vault="${c.id}">
              Inspect 3D
            </button>
            <button type="button" class="btn-solid sm cert-trigger-btn" data-view-cert="${c.id}">
              <span>View Certificate</span>
              <span class="cred-btn-arrow" aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      </article>`;
    }).join('');
  }
}
