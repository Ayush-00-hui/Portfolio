import './styles/main.css';
import {
  CASE_STUDIES,
  EXPERIENCE,
  IDENTITY,
  TECHNICAL_SKILLS,
  type SkillCategory,
} from './data/theOtherSideData';
import { CREDENTIALS, type CredentialCategory } from './data/credentials';
import { SectionLifecycle } from './core/SectionLifecycle';
import {
  NavigationController,
  type CaseStudyId,
} from './core/NavigationController';
import { WorkExhibitionController } from './core/WorkExhibitionController';
import { DirectorController } from './core/DirectorController';
import { DiscoveryTracker } from './core/DiscoveryTracker';
import { StudioAudio } from './audio/StudioAudio';
import { PlaylistPlayer } from './services/PlaylistPlayer';
import { CatThumbsUpToast } from './ui/CatThumbsUpToast';
import { CatVibeCanvas } from './ui/CatVibeCanvas';
import { ExperienceChronology } from './ui/ExperienceChronology';
import { answerStudioQuestion } from './ml/studioQa';
import { CursorParticles } from './ui/CursorParticles';
import { EmotionKnob } from './ui/EmotionKnob';
import { ObsidianSpatialField, type ObsidianEnvironment } from './ui/ObsidianSpatialField';
import { RobotWarningOverlay } from './ui/RobotWarningOverlay';
import { VernierScrollRail } from './ui/VernierScrollRail';
import { VoxelContactBg } from './ui/VoxelContactBg';
import {
  NexusEngine,
  type GraphicsQuality,
  type TerminalHoverInfo,
  type TerminalPhysicalAction,
  type TransmissionMode,
  type UlpinUnitHoverInfo,
  type VaultHoverInfo,
} from './webgl/NexusEngine';
import type { StageId, WorkChapterId } from './webgl/core/types';
import type { TerritoryViewMode } from './webgl/scenes/TerritoryRunnerScene';
import type { RobotExpression } from './webgl/scenes/CompanionRobot';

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

function renderStaticContent(): void {
  const expList = document.getElementById('exp-list');
  if (expList) {
    const pipelineNodesFor = (idx: number): string[] =>
      idx === 0
        ? ['Event Cron', 'LLM Router', 'Schema Guard', 'FastAPI', 'Dispatch']
        : ['Git Commit', 'Docker Build', 'ML Train', 'CI Gate', 'Prod Sync'];

    expList.innerHTML = EXPERIENCE.map(
      (e, i) => {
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
      }
    ).join('');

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

    // Subtle pointer radial spotlight across skill domain cards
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

function setupTerritoryDraw(engine: NexusEngine | null): void {
  const canvas = document.getElementById('terr-draw-canvas') as HTMLCanvasElement | null;
  const clearBtn = document.getElementById('terr-draw-clear');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const pts: { x: number; y: number }[] = [];
  const redraw = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'rgba(244,241,234,0.08)';
    for (let x = 0; x < canvas.width; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    if (pts.length > 0) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      if (pts.length >= 3) {
        ctx.closePath();
        ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
        ctx.fill();
      }
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.stroke();
      for (const p of pts) {
        ctx.fillStyle = '#f4f1ea';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    pts.push({ x, y });
    redraw();

    if (pts.length >= 3 && engine) {
      const worldCoords: [number, number][] = pts.map((p) => [
        (p.x / canvas.width - 0.5) * 7.5,
        (p.y / canvas.height - 0.5) * 7.5,
      ]);
      engine.extrudeCustomPolygon(worldCoords);
    }
  });

  clearBtn?.addEventListener('click', () => {
    pts.length = 0;
    redraw();
  });
  redraw();
}

function setupTerritoryRepair(engine: NexusEngine | null): void {
  const toggleBtn = document.getElementById('terr-repair-btn');
  const box = document.getElementById('terr-repair-box');
  const canvas = document.getElementById('terr-repair-canvas') as HTMLCanvasElement | null;
  const runBtn = document.getElementById('terr-repair-run-btn');
  const extrudeBtn = document.getElementById('terr-repair-extrude-btn');
  const stageLabel = document.getElementById('terr-repair-stage-label');
  const sqlLine = document.getElementById('terr-repair-sql');
  if (!canvas || !box || !toggleBtn) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Bowtie / Figure-8 self-intersecting GPS capture -> repaired clean polygon
  const rawPts = [
    { x: 64, y: 28 },
    { x: 294, y: 96 },
    { x: 296, y: 28 },
    { x: 66, y: 96 },
  ];
  const cleanPts = [
    { x: 68, y: 26 },
    { x: 180, y: 22 },
    { x: 294, y: 30 },
    { x: 296, y: 96 },
    { x: 180, y: 104 },
    { x: 66, y: 96 },
  ];
  const worldClean: [number, number][] = [
    [-2.4, -1.8],
    [0.0, -2.1],
    [2.4, -1.7],
    [2.5, 1.8],
    [0.0, 2.0],
    [-2.3, 1.7],
  ];

  let repaired = false;
  const render = () => {
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#080b0e';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 36) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y < H; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    const active = repaired ? cleanPts : rawPts;
    ctx.beginPath();
    active.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = repaired ? 'rgba(16, 185, 129, 0.25)' : 'rgba(239, 68, 68, 0.16)';
    ctx.fill();
    ctx.strokeStyle = repaired ? '#34d399' : '#f87171';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    if (!repaired) {
      // Crossed intersection node highlight
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(180, 62, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '600 10px monospace';
      ctx.fillStyle = '#fca5a5';
      ctx.fillText('SELF-INTERSECTION @ ST_IsValid=false', 76, 118);
    } else {
      ctx.font = '600 10px monospace';
      ctx.fillStyle = '#86efac';
      ctx.fillText('VALID POLYGON · 1,640 m² · ST_IsValid=true', 68, 118);
    }
  };

  toggleBtn.addEventListener('click', () => {
    box.hidden = !box.hidden;
    toggleBtn.classList.toggle('active', !box.hidden);
    StudioAudio.playToggleClick();
    if (!box.hidden) render();
  });

  runBtn?.addEventListener('click', () => {
    repaired = !repaired;
    if (stageLabel) {
      stageLabel.textContent = repaired
        ? 'REPAIRED // Clipper2 NonZero + ST_MakeValid Validated'
        : 'RAW TRACE // Self-Intersecting Bowtie Detected';
    }
    if (sqlLine) {
      sqlLine.textContent = repaired
        ? "SELECT ST_IsValid(geom), ROUND(ST_Area(geom::geography)) AS m2; -- true, 1640"
        : "SELECT ST_IsValidReason(ST_MakePolygon(line)); -- Self-intersection [180 62]";
    }
    render();
    StudioAudio.playConfirm();
  });

  extrudeBtn?.addEventListener('click', () => {
    repaired = true;
    render();
    if (stageLabel) stageLabel.textContent = 'EXTRUDED IN 3D STAGE // ST_MakeValid OK';
    engine?.extrudeCustomPolygon(worldClean);
    StudioAudio.playConfirm();
  });

  render();
}

function setupUlpinCustomParcel(engine: NexusEngine | null): void {
  const toggleBtn = document.getElementById('ulpin-custom-btn');
  const box = document.getElementById('ulpin-custom-box');
  const canvas = document.getElementById('ulpin-custom-canvas') as HTMLCanvasElement | null;
  const floorsInput = document.getElementById('ulpin-custom-floors') as HTMLInputElement | null;
  const floorsVal = document.getElementById('ulpin-custom-floors-val');
  const applyBtn = document.getElementById('ulpin-custom-apply-btn');
  const resetBtn = document.getElementById('ulpin-custom-reset-btn');
  if (!canvas || !box || !toggleBtn) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const pts: { x: number; y: number }[] = [
    { x: 96, y: 26 },
    { x: 266, y: 24 },
    { x: 282, y: 98 },
    { x: 112, y: 102 },
  ];

  const render = () => {
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#080b0e';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(180, 154, 118, 0.1)';
    for (let x = 0; x < W; x += 36) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y < H; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    if (pts.length > 0) {
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      if (pts.length >= 3) {
        ctx.closePath();
        ctx.fillStyle = 'rgba(180, 154, 118, 0.22)';
        ctx.fill();
      }
      ctx.strokeStyle = '#B49A76';
      ctx.lineWidth = 2;
      ctx.stroke();
      for (const p of pts) {
        ctx.fillStyle = '#E9E6DF';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  toggleBtn.addEventListener('click', () => {
    box.hidden = !box.hidden;
    toggleBtn.classList.toggle('active', !box.hidden);
    StudioAudio.playToggleClick();
    if (!box.hidden) render();
  });

  floorsInput?.addEventListener('input', () => {
    if (floorsVal) floorsVal.textContent = floorsInput.value;
  });

  canvas.addEventListener('click', (e) => {
    if (pts.length >= 8) pts.length = 0;
    const rect = canvas.getBoundingClientRect();
    pts.push({
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    });
    render();
  });

  applyBtn?.addEventListener('click', () => {
    if (pts.length < 3 || !engine) return;
    const worldCoords: [number, number][] = pts.map((p) => [
      (p.x / canvas.width - 0.5) * 4.4,
      (p.y / canvas.height - 0.5) * 3.6,
    ]);
    const floors = Number(floorsInput?.value || 4);
    engine.setUlpinCustomParcel(worldCoords, floors);
    StudioAudio.playConfirm();
  });

  resetBtn?.addEventListener('click', () => {
    engine?.clearUlpinCustomParcel();
    StudioAudio.playToggleClick();
  });

  render();
}

function buildCaseStudyHtml(id: CaseStudyId): { title: string; html: string } {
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

function init(): void {
  (window as unknown as { __nexusBooted?: boolean }).__nexusBooted = true;
  renderStaticContent();

  const expSectionEl = document.getElementById('experience');
  const expListEl = document.getElementById('exp-list');
  const expChronology =
    expSectionEl && expListEl ? new ExperienceChronology(expSectionEl, expListEl) : null;
  (window as unknown as { __nexusBooted?: boolean }).__nexusBooted = true;

  const canvas = document.getElementById('nexus-canvas') as HTMLCanvasElement | null;
  const skipBtn = document.getElementById('skip-intro-btn');
  const robotBubble = document.getElementById('robot-bubble');
  const plainBtn = document.getElementById('plain-view-btn');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cursorParticles = new CursorParticles();
  const fieldCanvas = document.getElementById('obsidian-field-canvas') as HTMLCanvasElement | null;
  const obsidianField = fieldCanvas ? new ObsidianSpatialField(fieldCanvas) : null;
  const robotWarning = new RobotWarningOverlay(reducedMotion);

  let emotionKnob: EmotionKnob | null = null;
  let engine: NexusEngine | null = null;
  let exhibitionRef: WorkExhibitionController | null = null;

  if (canvas) {
    try {
      engine = new NexusEngine(canvas, {
        onIntroComplete: () => {
          delete document.body.dataset.cursor;
          document.documentElement.classList.remove('intro-pending');
          document.body.classList.remove('intro-active');
          document.body.classList.add('intro-revealed');
          obsidianField?.setIntroSuppressed(false);
          skipBtn?.classList.add('hidden');
        },
        onRobotBubble: (msg) => {
          if (!robotBubble) return;
          if (msg) {
            const isWarning =
              msg.toUpperCase().includes('STOP IT BROOO') ||
              msg.toLowerCase().includes('warning');
            robotBubble.setAttribute('aria-live', msg.toUpperCase().includes('STOP IT BROOO') ? 'off' : 'polite');
            robotBubble.classList.toggle('is-warning', isWarning);
            robotBubble.textContent = msg;
            robotBubble.hidden = false;
          } else {
            robotBubble.setAttribute('aria-live', 'polite');
            robotBubble.classList.remove('is-warning');
            robotBubble.hidden = true;
          }
        },
        onRobotBubblePosition: ({ xPct, yPct }) => {
          if (!robotBubble) return;
          robotBubble.style.setProperty('--bubble-x', `${xPct.toFixed(2)}%`);
          robotBubble.style.setProperty('--bubble-y', `${yPct.toFixed(2)}%`);
        },
        onRobotExpressionChange: (exp) => {
          emotionKnob?.setValue(exp, false);
        },
        onRobotWarning: () => {
          DiscoveryTracker.unlock('robot-annoyer');
          robotWarning.trigger(3200);
        },
        onDeskSelectProject: (chapter) => {
          const hash = `#${chapter}`;
          if (window.location.hash !== hash) {
            history.pushState(null, '', hash);
          }
          nav?.scrollToSection(chapter, 'smooth');
        },
        onDeskPromptGithub: (url) => {
          const promptEl = document.getElementById('desk-github-prompt');
          const openEl = document.getElementById('desk-github-open') as HTMLAnchorElement | null;
          if (openEl) openEl.href = url;
          if (promptEl) promptEl.hidden = false;
        },
        onOpenResume: () => {
          document.getElementById('open-resume-btn')?.click();
        },
        onJumpToSection: (sectionId) => {
          nav?.scrollToSection(sectionId, 'smooth');
        },
        onVaultSelectionChange: (credId) => {
          syncVaultSelectionUi(credId);
        },
        onVaultHoverChange: (hover: VaultHoverInfo | null) => {
          updateVaultHoverUi(hover);
        },
        onUlpinUnitHover: (hover: UlpinUnitHoverInfo | null) => {
          updateUlpinHoverUi(hover);
        },
        onTransmissionModeChange: (mode: TransmissionMode) => {
          applyTransmissionMode(mode, true);
          StudioAudio.playDialDetent();
        },
        onTransmissionAction: (action: TerminalPhysicalAction) => {
          handlePhysicalTerminalAction(action);
        },
        onTransmissionHover: (hover: TerminalHoverInfo | null) => {
          updateTransmissionHoverUi(hover);
        },
        onSceneHydrated: () => {
          exhibitionRef?.syncLazySceneHydration();
        },
      });
    } catch {
      document.documentElement.classList.remove('intro-pending');
      document.body.classList.remove('intro-active');
      document.body.classList.add('plain-view');
      skipBtn?.classList.add('hidden');
    }
  }

  // Mount Intro Overlay & subscribe to state for Skip button / hero reveal
  if (engine) {
    const intro = engine.getIntroController();
    if (!intro.isComplete() && !reducedMotion) {
      document.documentElement.classList.add('intro-pending');
      document.body.classList.add('intro-active');
      obsidianField?.setIntroSuppressed(true);
    } else {
      document.documentElement.classList.remove('intro-pending');
      document.body.classList.add('intro-revealed');
      obsidianField?.setIntroSuppressed(false);
      skipBtn?.classList.add('hidden');
    }
    intro.mountOverlay(document.body);
    intro.subscribe((snap) => {
      if (snap.state === 'COMPLETE' || snap.state === 'REVEAL') {
        document.documentElement.classList.remove('intro-pending');
        document.body.classList.remove('intro-active');
        document.body.classList.add('intro-revealed');
        obsidianField?.setIntroSuppressed(false);
        skipBtn?.classList.add('hidden');
      }
    });
  } else {
    document.documentElement.classList.remove('intro-pending');
    document.body.classList.add('intro-revealed');
  }

  // Modal helpers + Deterministic Navigation, Section Lifecycle & Sticky Work Exhibition
  const backdrop = document.getElementById('modal-backdrop');
  const titleEl = document.getElementById('modal-title');
  const bodyEl = document.getElementById('modal-body');
  let activeModalCleanup: (() => void) | null = null;

  const openModal = (title: string, html: string) => {
    if (!backdrop || !titleEl || !bodyEl) return;
    activeModalCleanup?.();
    activeModalCleanup = null;
    titleEl.textContent = title;
    bodyEl.innerHTML = html;
    backdrop.hidden = false;
  };
  const hideModal = () => {
    activeModalCleanup?.();
    activeModalCleanup = null;
    if (backdrop) backdrop.hidden = true;
  };

  const mapFieldEnv = (stage: string, chapter: WorkChapterId): ObsidianEnvironment => {
    if (stage === 'selected-work' || stage === 'territory' || stage === 'ulpin' || stage === 'robot') {
      return chapter;
    }
    if (
      stage === 'hero' ||
      stage === 'who-i-am' ||
      stage === 'after-hours' ||
      stage === 'experience' ||
      stage === 'credentials' ||
      stage === 'contact'
    ) {
      return stage;
    }
    return 'hero';
  };

  let nav: NavigationController | null = null;
  let vernierRail: VernierScrollRail | null = null;
  let currentTopStage = 'hero';
  let currentActiveProject: WorkChapterId = 'territory';
  const ulpinHoverPill = document.getElementById('ulpin-hover-pill');
  const ulpinHoverLabel = document.getElementById('ulpin-hover-label');
  const updateUlpinHoverUi = (hover: UlpinUnitHoverInfo | null) => {
    if (!ulpinHoverPill) return;
    if (!hover) {
      ulpinHoverPill.hidden = true;
      return;
    }
    ulpinHoverPill.style.setProperty('--vx', `${hover.xPct.toFixed(1)}%`);
    ulpinHoverPill.style.setProperty('--vy', `${hover.yPct.toFixed(1)}%`);
    if (ulpinHoverLabel) ulpinHoverLabel.textContent = hover.label;
    ulpinHoverPill.hidden = false;
  };
  const syncObsidianEnv = () => {
    obsidianField?.setEnvironment(mapFieldEnv(currentTopStage, currentActiveProject));
  };
  const exhibition = new WorkExhibitionController({
    engine,
    onActiveProjectChange: (project) => {
      currentActiveProject = project;
      nav?.setCurrentWorkChapter(project);
      vernierRail?.setActive(project);
      engine?.syncDeskProject(project);
      syncObsidianEnv();
    },
  });
  currentActiveProject = exhibition.getState().activeProject;
  exhibitionRef = exhibition;

  const lifecycle = new SectionLifecycle('main > [data-stage]');
  nav = new NavigationController(lifecycle, {
    onStageSync: (stage) => {
      currentTopStage = stage;
      engine?.setActiveStage(stage);
      vernierRail?.setActive(stage === 'selected-work' ? currentActiveProject : stage);
      syncObsidianEnv();
    },
    onChapterNavigate: (chapter, behavior) => {
      exhibition.notifyChapterNavigate(chapter, behavior);
    },
    onOpenCaseStudy: (id) => {
      const { title, html } = buildCaseStudyHtml(id);
      openModal(title, html);
    },
    onCloseCaseStudy: hideModal,
    onPlainViewChange: (enabled) => {
      engine?.setPlainView(enabled);
      obsidianField?.setPlainView(enabled);
      plainBtn?.setAttribute('aria-pressed', String(enabled));
      exhibition.setPlainView(enabled);
    },
    onDirectHashLoad: (hash) => {
      if (hash && hash !== '#hero') {
        engine?.skipIntro();
        skipBtn?.classList.add('hidden');
      }
    },
  });
  vernierRail = new VernierScrollRail((id) => {
    StudioAudio.playDetentClick();
    nav?.scrollToSection(id, 'smooth');
  });
  nav.setCurrentWorkChapter(exhibition.getState().activeProject);

  document.querySelectorAll<HTMLButtonElement>('.work-tab[data-chapter-target]').forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.getAttribute('data-chapter-target') as WorkChapterId | null;
      if (target) {
        const hash = `#${target}`;
        if (window.location.hash !== hash) {
          history.replaceState(null, '', hash);
        }
        nav?.scrollToSection(target, 'smooth');
      }
    });
  });

  document.getElementById('modal-close-btn')?.addEventListener('click', () => nav?.closeCaseStudy());
  backdrop?.addEventListener('click', (e) => {
    if (e.target === backdrop) nav?.closeCaseStudy();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && backdrop && !backdrop.hidden) {
      nav?.closeCaseStudy();
    }
  });

  let certViewerLoaded = false;
  let activeVaultCredId: string | null = null;

  const vaultHoverPill = document.getElementById('vault-hover-pill');
  const vaultHoverKicker = document.getElementById('vault-hover-kicker');
  const vaultHoverTitle = document.getElementById('vault-hover-title');
  const vaultOverviewBtn = document.getElementById('vault-overview-btn');
  const vaultPrevBtn = document.getElementById('vault-prev-btn');
  const vaultNextBtn = document.getElementById('vault-next-btn');
  const vaultStagePos = document.getElementById('vault-stage-pos');
  const vaultCuratorDock = document.getElementById('vault-curator-dock');

  const updateVaultHoverUi = (hover: VaultHoverInfo | null) => {
    if (!vaultHoverPill) return;
    if (!hover) {
      vaultHoverPill.hidden = true;
      return;
    }
    vaultHoverPill.style.setProperty('--vx', `${hover.xPct.toFixed(1)}%`);
    vaultHoverPill.style.setProperty('--vy', `${hover.yPct.toFixed(1)}%`);
    if (vaultHoverKicker) vaultHoverKicker.textContent = hover.shortLabel;
    if (vaultHoverTitle) vaultHoverTitle.textContent = hover.title;
    vaultHoverPill.hidden = false;
  };

  const renderVaultDock = (credId: string | null) => {
    if (!vaultCuratorDock) return;
    const target = credId ? CREDENTIALS.find((c) => c.id === credId) ?? CREDENTIALS[0] : CREDENTIALS[0];
    const isFocused = Boolean(credId);
    const meta = [
      target.trainingPeriod ? target.trainingPeriod : null,
      `${target.dateLabel ?? 'Issued'}: ${target.issuedAt}`,
      target.expiresAt ? `Valid until: ${target.expiresAt}` : null,
    ]
      .filter(Boolean)
      .join(' · ');

    vaultCuratorDock.innerHTML = `
      <div class="vault-dock-left">
        <div class="vault-dock-eyebrow">
          <span class="vault-dock-idx">${isFocused ? `EXHIBIT ${target.index} / 06` : `FEATURED EXHIBIT // ${target.index}`}</span>
          <span class="cred-cat" data-cat="${target.category}">${target.categoryLabel}</span>
          ${target.achievement ? `<span class="cred-achievement" data-accent="${target.accent}">${target.achievement}</span>` : ''}
        </div>
        <h3 class="vault-dock-title">${target.title}</h3>
        <p class="vault-dock-meta">${target.organization} · ${meta}</p>
        <p class="vault-dock-sculpture">${target.sculptureTitle} — ${target.sculptureCaption}</p>
      </div>
      <div class="vault-dock-actions">
        ${
          isFocused
            ? `<button type="button" class="pill-btn" data-vault-overview="1">Return to Overview (Esc)</button>`
            : `<button type="button" class="pill-btn" data-focus-vault="${target.id}">Inspect Featured Sculpture</button>`
        }
        <button type="button" class="btn-solid sm cert-trigger-btn" data-view-cert="${target.id}">
          <span>View Certificate</span>
          <span class="cred-btn-arrow" aria-hidden="true">→</span>
        </button>
      </div>
    `;
  };

  const syncVaultSelectionUi = (credId: string | null) => {
    activeVaultCredId = credId;
    if (vaultOverviewBtn) {
      const overviewActive = credId === null;
      vaultOverviewBtn.classList.toggle('is-active', overviewActive);
      vaultOverviewBtn.setAttribute('aria-pressed', overviewActive ? 'true' : 'false');
    }
    if (vaultStagePos) {
      const found = credId ? CREDENTIALS.find((c) => c.id === credId) : null;
      vaultStagePos.textContent = found ? `${found.index} / 06` : '01 – 06';
    }
    document.querySelectorAll<HTMLElement>('#cred-grid .cred-card').forEach((card) => {
      const match = credId !== null && card.getAttribute('data-cred-id') === credId;
      card.classList.toggle('is-vault-selected', match);
    });
    renderVaultDock(credId);
  };

  renderVaultDock(null);

  const stepVault = (delta: number) => {
    const curIdx = activeVaultCredId
      ? CREDENTIALS.findIndex((c) => c.id === activeVaultCredId)
      : -1;
    const nextIdx =
      curIdx < 0
        ? (delta > 0 ? 0 : CREDENTIALS.length - 1)
        : (curIdx + delta + CREDENTIALS.length) % CREDENTIALS.length;
    const stereoPan = ((nextIdx / Math.max(1, CREDENTIALS.length - 1)) * 2 - 1) * 0.65;
    StudioAudio.playDetentClick(stereoPan);
    engine?.selectVaultAchievement(CREDENTIALS[nextIdx].id);
  };

  vaultOverviewBtn?.addEventListener('click', () => {
    StudioAudio.playDetentClick();
    engine?.selectVaultAchievement(null);
  });
  vaultPrevBtn?.addEventListener('click', () => stepVault(-1));
  vaultNextBtn?.addEventListener('click', () => stepVault(1));
  const vaultSpinBtn = document.getElementById('vault-spin-btn');
  let vaultSpinOn = false;
  vaultSpinBtn?.addEventListener('click', () => {
    vaultSpinOn = !vaultSpinOn;
    vaultSpinBtn.classList.toggle('is-active', vaultSpinOn);
    vaultSpinBtn.setAttribute('aria-pressed', String(vaultSpinOn));
    engine?.setVaultAutoSpin(vaultSpinOn);
    StudioAudio.playToggleClick();
  });

  window.addEventListener('keydown', (e) => {
    const certOpen = Boolean(document.getElementById('cert-modal-backdrop')?.classList.contains('is-open'));
    const studyOpen = Boolean(backdrop && !backdrop.hidden);
    const paletteOpen = Boolean(document.getElementById('cmd-palette-backdrop')?.classList.contains('is-open'));
    if (e.key === 'Escape') {
      if (!certOpen && !studyOpen && !paletteOpen && activeVaultCredId) {
        engine?.selectVaultAchievement(null);
      }
      return;
    }

    if (certOpen || studyOpen || paletteOpen) return;
    const active = document.activeElement as HTMLElement | null;
    if (
      active &&
      (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable)
    ) {
      return;
    }
    if (currentTopStage !== 'credentials' && !activeVaultCredId) return;

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepVault(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepVault(1);
    } else if (
      e.key === 'Enter' &&
      activeVaultCredId &&
      !(active instanceof HTMLButtonElement || active instanceof HTMLAnchorElement)
    ) {
      const certBtn = document.querySelector<HTMLButtonElement>(
        `[data-view-cert="${activeVaultCredId}"]`
      );
      certBtn?.click();
    }
  });

  document.addEventListener('click', async (e) => {
    const target = e.target as HTMLElement;
    const btn = target.closest<HTMLElement>('[data-open-study]');
    const id = btn?.getAttribute('data-open-study') as CaseStudyId | null;
    if (id && CASE_STUDIES[id]) {
      nav?.openCaseStudy(id);
      return;
    }

    const overviewBtn = target.closest<HTMLElement>('[data-vault-overview]');
    if (overviewBtn) {
      engine?.selectVaultAchievement(null);
      return;
    }

    const focusBtn = target.closest<HTMLElement>('[data-focus-vault]');
    const focusCredId = focusBtn?.getAttribute('data-focus-vault');
    if (focusCredId) {
      engine?.selectVaultAchievement(focusCredId);
      document.getElementById('vault-stage-shell')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }

    const certBtn = target.closest<HTMLElement>('[data-view-cert]');
    const certId = certBtn?.getAttribute('data-view-cert');
    if (certId) {
      const cred = CREDENTIALS.find((c) => c.id === certId);
      if (cred?.assetUrl) {
        certViewerLoaded = true;
        const { getCertificateViewer } = await import('./ui/CertificateViewer');
        await getCertificateViewer().open(cred, certBtn);
      }
    }
  });

  const openResume = () => {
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
  };
  document.getElementById('open-resume-btn')?.addEventListener('click', () => {
    engine?.triggerDeskCelebration();
    openResume();
  });
  document.getElementById('who-resume-btn')?.addEventListener('click', () => {
    engine?.triggerDeskCelebration();
    openResume();
  });
  document.getElementById('footer-resume-btn')?.addEventListener('click', () => {
    engine?.triggerDeskCelebration();
    openResume();
  });

  const openRecruiterBrief = () => {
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
  };
  document.getElementById('open-hiring-brief-btn')?.addEventListener('click', openRecruiterBrief);

  // Restore non-sensitive visitor Plain View / Graphics preferences if explicitly saved
  try {
    if (localStorage.getItem('nexus_plain_view') === '1') {
      nav?.setPlainView(true);
    }
    const savedGfx = localStorage.getItem('nexus_gfx_quality');
    if (savedGfx === 'auto' || savedGfx === 'high' || savedGfx === 'low') {
      engine?.setGraphicsQuality(savedGfx);
      const gfxEl = document.getElementById('gfx-quality-btn');
      if (gfxEl) gfxEl.textContent = `Graphics: ${savedGfx.charAt(0).toUpperCase()}${savedGfx.slice(1)}`;
    }
  } catch {
    // Ignore storage restrictions
  }

  // Interactive Skill Constellation Filter (#who-i-am -> #experience & #skills-grid)
  const whoConstellationStatus = document.getElementById('who-constellation-status');
  let activeSkillFilter: string | null = null;
  const applySkillConstellation = (term: string | null) => {
    activeSkillFilter = term;
    const pills = document.querySelectorAll<HTMLElement>('#who-constellation-pills .who-skill-pill');
    pills.forEach((p) => p.classList.toggle('is-active', p.dataset.skillFilter === term));

    const expItems = document.querySelectorAll<HTMLElement>('#exp-list .timeline-item');
    const skillCols = document.querySelectorAll<HTMLElement>('#skills-grid .skill-col');
    let matchCount = 0;

    for (const el of expItems) {
      const txt = el.dataset.expText || '';
      const isMatch = Boolean(term && txt.includes(term));
      el.classList.toggle('is-constellation-match', isMatch);
      el.classList.toggle('is-constellation-dim', Boolean(term && !isMatch));
      if (isMatch) matchCount++;
    }
    for (const el of skillCols) {
      const txt = el.dataset.skillText || '';
      const isMatch = Boolean(term && txt.includes(term));
      el.classList.toggle('is-constellation-match', isMatch);
      el.classList.toggle('is-constellation-dim', Boolean(term && !isMatch));
      if (isMatch) matchCount++;
    }

    if (whoConstellationStatus) {
      if (term) {
        whoConstellationStatus.textContent = `${matchCount} matched card${matchCount === 1 ? '' : 's'} highlighted below ↓`;
        whoConstellationStatus.hidden = false;
      } else {
        whoConstellationStatus.hidden = true;
      }
    }
  };
  document.getElementById('who-constellation-pills')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-skill-filter]');
    if (!btn) return;
    const key = btn.dataset.skillFilter || null;
    StudioAudio.playToggleClick();
    applySkillConstellation(activeSkillFilter === key ? null : key);
  });

  // Role-Adaptive Portfolio Lens ('all' | 'aiml' | 'spatial') & Shareable 3D Scene Deep-Links
  type StudioLens = 'all' | 'aiml' | 'spatial';
  let activeStudioLens: StudioLens = 'all';
  const lensStatusEl = document.getElementById('studio-lens-status');
  const setPortfolioLens = (lens: StudioLens) => {
    activeStudioLens = lens;
    document.querySelectorAll<HTMLButtonElement>('[data-studio-lens]').forEach((b) => {
      const match = b.getAttribute('data-studio-lens') === lens;
      b.classList.toggle('is-active', match);
      b.setAttribute('aria-pressed', String(match));
    });

    const expItems = document.querySelectorAll<HTMLElement>('#exp-list .timeline-item');
    const skillCols = document.querySelectorAll<HTMLElement>('#skills-grid .skill-col');
    const aimlKeys = ['python', 'pytorch', 'scikit', 'llm', 'fastapi', 'agent', 'automation', 'ml'];
    const spatialKeys = ['three', 'webgl', 'postgis', 'clipper', 'docker', 'go', 'flutter', 'blender'];
    const keys = lens === 'aiml' ? aimlKeys : lens === 'spatial' ? spatialKeys : [];

    for (const el of [...expItems, ...skillCols]) {
      const txt = el.dataset.expText || el.dataset.skillText || '';
      const isMatch = lens === 'all' ? false : keys.some((k) => txt.includes(k));
      el.classList.toggle('is-constellation-match', isMatch);
      el.classList.toggle('is-constellation-dim', lens !== 'all' && !isMatch);
    }

    if (lens === 'aiml') {
      engine?.syncDeskProject('robot');
      if (lensStatusEl) {
        lensStatusEl.textContent = 'AI/ML Lens · Prioritizing PyTorch, LightGBM, FastAPI & 300+ req/day LLM Pipelines';
        lensStatusEl.hidden = false;
      }
    } else if (lens === 'spatial') {
      engine?.syncDeskProject('ulpin');
      if (lensStatusEl) {
        lensStatusEl.textContent = 'Systems & 3D Lens · Prioritizing Three.js, PostGIS, Clipper2 & Go Architecture';
        lensStatusEl.hidden = false;
      }
    } else {
      if (lensStatusEl) lensStatusEl.hidden = true;
    }
  };
  document.getElementById('studio-lens-pills')?.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-studio-lens]');
    const lens = btn?.getAttribute('data-studio-lens') as StudioLens | null;
    if (!lens) return;
    StudioAudio.playToggleClick();
    setPortfolioLens(lens);
  });

  const buildShareViewUrl = (): string => {
    const url = new URL(window.location.href);
    const params = new URLSearchParams();
    if (activeStudioLens !== 'all') params.set('lens', activeStudioLens);
    const activeSec = currentTopStage === 'selected-work' ? currentActiveProject : currentTopStage;
    if (activeSec === 'territory' || activeSec === 'ulpin' || activeSec === 'robot') {
      params.set('work', activeSec);
    }
    const ulpin = engine?.getUlpinState();
    if (ulpin) {
      if (Math.abs(ulpin.explode - 0.2) > 0.04) params.set('explode', ulpin.explode.toFixed(2));
      if (ulpin.isXRay) params.set('xray', '1');
      if (!ulpin.showUnderground) params.set('ug', '0');
    }
    if (DiscoveryTracker.isAllUnlocked()) {
      params.set('hero', 'gold');
    }
    url.search = params.toString();
    url.hash = `#${activeSec || 'hero'}`;
    return url.toString();
  };

  const copyShareViewLink = async () => {
    const shareUrl = buildShareViewUrl();
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // Fallback gracefully when clipboard permission is unavailable
    }
    StudioAudio.playConfirm();
    if (photoStageLabel && photoModeActive) {
      photoStageLabel.textContent = '3D View Deep-Link copied to clipboard ✓';
    } else if (toastEl && !document.body.classList.contains('plain-view')) {
      toastEl.textContent = 'COPIED EXACT 3D VIEW LINK TO CLIPBOARD';
      toastEl.hidden = false;
      toastEl.classList.add('is-visible');
      if (toastTimer !== null) window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => {
        toastEl.classList.remove('is-visible');
        toastEl.hidden = true;
      }, 2600);
    }
  };

  // Header & Hero actions
  skipBtn?.addEventListener('click', () => {
    engine?.skipIntro();
    skipBtn.classList.add('hidden');
  });
  plainBtn?.addEventListener('click', () => {
    const next = !document.body.classList.contains('plain-view');
    nav?.setPlainView(next);
    try {
      localStorage.setItem('nexus_plain_view', next ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  });

  const gfxBtn = document.getElementById('gfx-quality-btn');
  const gfxOrder: GraphicsQuality[] = ['auto', 'medium', 'high', 'ultra', 'low'];
  const updateGfxLabel = (q: GraphicsQuality) => {
    if (!gfxBtn) return;
    const label = q.charAt(0).toUpperCase() + q.slice(1);
    gfxBtn.textContent = `Graphics: ${label}`;
  };
  try {
    const savedGfx = localStorage.getItem('nexus_gfx_quality') as GraphicsQuality | null;
    if (savedGfx && gfxOrder.includes(savedGfx) && engine) {
      engine.setGraphicsQuality(savedGfx);
      updateGfxLabel(savedGfx);
    }
  } catch {
    // Ignore storage read errors
  }
  gfxBtn?.addEventListener('click', () => {
    if (!engine) return;
    const cur = engine.getGraphicsQuality();
    const next = gfxOrder[(gfxOrder.indexOf(cur) + 1) % gfxOrder.length];
    engine.setGraphicsQuality(next);
    updateGfxLabel(next);
    StudioAudio.playToggleClick();
    try {
      localStorage.setItem('nexus_gfx_quality', next);
    } catch {
      // Ignore storage errors
    }
  });

  // Optional Procedural Sound Toggle (Default OFF)
  const soundBtn = document.getElementById('studio-sound-btn');
  const headerSoundBtn = document.getElementById('header-sound-btn');
  const syncSoundBtn = () => {
    const on = StudioAudio.isEnabled();
    if (soundBtn) {
      soundBtn.setAttribute('aria-pressed', String(on));
      soundBtn.textContent = on ? 'Audio: On' : 'Audio: Off';
    }
    if (headerSoundBtn) {
      headerSoundBtn.setAttribute('aria-pressed', String(on));
      headerSoundBtn.textContent = on ? '♪ On' : '♪ Off';
    }
  };
  syncSoundBtn();
  soundBtn?.addEventListener('click', () => {
    StudioAudio.setEnabled(!StudioAudio.isEnabled());
    syncSoundBtn();
  });
  headerSoundBtn?.addEventListener('click', () => {
    soundBtn?.click();
  });

  // Restrained Local Discovery Toast + Header Explorer Counter Subscriber
  const headerExplorerBtn = document.getElementById('header-explorer-btn');
  const syncHeaderExplorer = () => {
    if (!headerExplorerBtn) return;
    const count = DiscoveryTracker.getUnlockedIds().length;
    headerExplorerBtn.textContent = `${count}/5`;
    headerExplorerBtn.classList.toggle('is-complete', count >= 5);
    headerExplorerBtn.title = `Studio Secrets Discovered (${count}/5) — Click to inspect`;
  };
  syncHeaderExplorer();

  const toastEl = document.getElementById('discovery-toast');
  let toastTimer: number | null = null;
  const unsubDiscovery = DiscoveryTracker.subscribe((meta) => {
    syncHeaderExplorer();
    engine?.triggerDeskCelebration();
    const allUnlocked = DiscoveryTracker.isAllUnlocked();
    if (allUnlocked) {
      engine?.triggerDeskMasterKey();
      StudioAudio.playConfirm();
    }
    if (!toastEl || document.body.classList.contains('plain-view')) return;
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastEl.textContent = allUnlocked
      ? `ALL 5/5 SECRETS UNLOCKED // STUDIO MASTER KEY — GOLD PRESET ON!`
      : `DISCOVERY UNLOCKED // ${meta.title}`;
    toastEl.hidden = false;
    toastEl.classList.add('is-visible');
    toastTimer = window.setTimeout(() => {
      toastEl.classList.remove('is-visible');
      toastTimer = window.setTimeout(() => {
        toastEl.hidden = true;
        toastTimer = null;
      }, 280);
    }, 3200);
  });

  // Object Inspection Banner & Photo Mode (accessible via terminal/desk click & Command Palette)
  const inspectBanner = document.getElementById('desk-inspect-banner');
  const inspectKicker = document.getElementById('desk-inspect-kicker');
  const inspectTitle = document.getElementById('desk-inspect-title');
  const inspectDesc = document.getElementById('desk-inspect-desc');

  const unsubInspect = engine?.subscribeDeskInspect((spec) => {
    if (!inspectBanner) return;
    if (spec) {
      if (inspectKicker) inspectKicker.textContent = spec.category;
      if (inspectTitle) inspectTitle.textContent = spec.label;
      if (inspectDesc) inspectDesc.textContent = `${spec.summary} · Drag preview to orbit.`;
      inspectBanner.hidden = false;
    } else {
      inspectBanner.hidden = true;
    }
  });
  document.getElementById('desk-inspect-close')?.addEventListener('click', () => {
    engine?.inspectDeskObject(null);
  });

  const githubPromptEl = document.getElementById('desk-github-prompt');
  document.getElementById('desk-github-cancel')?.addEventListener('click', () => {
    if (githubPromptEl) githubPromptEl.hidden = true;
    StudioAudio.playToggleClick();
  });
  document.getElementById('desk-github-open')?.addEventListener('click', () => {
    if (githubPromptEl) githubPromptEl.hidden = true;
    StudioAudio.playConfirm();
  });

  // Photo Mode (explicit render-and-capture PNG without continuous preserveDrawingBuffer)
  const photoBar = document.getElementById('photo-mode-bar');
  const photoStageLabel = document.getElementById('photo-mode-stage');
  let photoModeActive = false;
  const setPhotoMode = (enabled: boolean) => {
    if (enabled && document.body.classList.contains('plain-view')) {
      nav?.setPlainView(false);
    }
    photoModeActive = enabled;
    document.body.classList.toggle('photo-mode', enabled);
    if (photoBar) photoBar.hidden = !enabled;
    if (enabled && photoStageLabel) {
      const activeStage: StageId =
        currentTopStage === 'selected-work' ? currentActiveProject : (currentTopStage as StageId);
      photoStageLabel.textContent = `Stage ready (${activeStage.toUpperCase()}) · Overlays cleared`;
    }
  };
  document.getElementById('photo-exit-btn')?.addEventListener('click', () => setPhotoMode(false));
  document.getElementById('photo-share-link-btn')?.addEventListener('click', () => {
    void copyShareViewLink();
  });
  document.getElementById('photo-capture-btn')?.addEventListener('click', () => {
    if (!engine) return;
    const captureStage: StageId =
      currentTopStage === 'selected-work'
        ? currentActiveProject
        : currentTopStage === 'hero'
          ? 'hero'
          : currentActiveProject;
    const dataUrl = engine.captureStageSnapshotPng(captureStage);
    if (!dataUrl) {
      if (photoStageLabel) photoStageLabel.textContent = 'Scroll a 3D viewport into view to capture.';
      return;
    }
    StudioAudio.playConfirm();
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `ayush-midnight-studio-${captureStage}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    if (photoStageLabel) photoStageLabel.textContent = `Saved ayush-midnight-studio-${captureStage}.png ✓`;
  });
  // Specular Magnetic CTAs & Shortcut Blueprint HUD (? Key)
  if (!reducedMotion && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    document
      .querySelectorAll<HTMLElement>('.btn-solid, #robot-poke-btn, #copy-email-btn')
      .forEach((btn) => {
        btn.classList.add('is-magnetic-cta');
        btn.addEventListener('pointermove', (ev) => {
          const r = btn.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) return;
          const rx = ev.clientX - r.left;
          const ry = ev.clientY - r.top;
          const magX = Math.max(-2, Math.min(2, ((rx / r.width) - 0.5) * 4));
          const magY = Math.max(-2, Math.min(2, ((ry / r.height) - 0.5) * 4));
          btn.style.setProperty('--btn-mx', `${rx.toFixed(1)}px`);
          btn.style.setProperty('--btn-my', `${ry.toFixed(1)}px`);
          btn.style.setProperty('--mag-x', `${magX.toFixed(2)}px`);
          btn.style.setProperty('--mag-y', `${magY.toFixed(2)}px`);
          btn.style.setProperty('--mag-o', '1');
        });
        btn.addEventListener('pointerleave', () => {
          btn.style.setProperty('--mag-x', '0px');
          btn.style.setProperty('--mag-y', '0px');
          btn.style.setProperty('--mag-o', '0');
        });
      });
  }

  const cheatsheetBackdrop = document.getElementById('studio-cheatsheet');
  const cheatsheetSecretsEl = document.getElementById('cheatsheet-secrets-val');
  const setCheatsheetOpen = (open: boolean) => {
    if (!cheatsheetBackdrop) return;
    if (open && cheatsheetSecretsEl) {
      cheatsheetSecretsEl.textContent = `${DiscoveryTracker.getUnlockedIds().length}/${DiscoveryTracker.getTotalCount()} Discovered`;
    }
    cheatsheetBackdrop.hidden = !open;
    StudioAudio.playToggleClick();
  };
  document.getElementById('cheatsheet-close-btn')?.addEventListener('click', () => setCheatsheetOpen(false));
  cheatsheetBackdrop?.addEventListener('click', (e) => {
    if (e.target === cheatsheetBackdrop) setCheatsheetOpen(false);
  });
  document.getElementById('cs-synth-btn')?.addEventListener('click', () => {
    engine?.toggleDeskSynthMode();
    DiscoveryTracker.unlock('midnight-engineer');
    setCheatsheetOpen(false);
  });
  document.getElementById('cs-perf-btn')?.addEventListener('click', () => {
    togglePerfHud();
    setCheatsheetOpen(false);
  });
  document.getElementById('cs-photo-btn')?.addEventListener('click', () => {
    setCheatsheetOpen(false);
    setPhotoMode(true);
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (cheatsheetBackdrop && !cheatsheetBackdrop.hidden) setCheatsheetOpen(false);
      else if (githubPromptEl && !githubPromptEl.hidden) githubPromptEl.hidden = true;
      else if (photoModeActive) setPhotoMode(false);
      else if (engine?.getInspectedDeskObject()) engine.inspectDeskObject(null);
      return;
    }

    const active = document.activeElement as HTMLElement | null;
    const isTypingInput =
      active &&
      (active.tagName === 'INPUT' ||
        active.tagName === 'TEXTAREA' ||
        active.tagName === 'SELECT' ||
        active.isContentEditable);
    if (!isTypingInput && !e.ctrlKey && !e.metaKey && (e.key === '?' || (e.shiftKey && (e.key === '/' || e.code === 'Slash')))) {
      e.preventDefault();
      setCheatsheetOpen(cheatsheetBackdrop ? cheatsheetBackdrop.hidden : true);
      return;
    }
    if (
      !isTypingInput &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      e.key.length === 1
    ) {
      if (currentTopStage === 'hero' || window.scrollY < 420) {
        engine?.triggerDeskKeystroke(e.key);
      } else if (currentTopStage === 'contact' && (e.key === '.' || e.key === '-')) {
        engine?.transmitMorseSymbol(e.key);
      }
    }
  });

  // Guided Director Mode Tour (user-initiated only, Esc to exit)
  const director = new DirectorController(nav);
  document.getElementById('director-start-btn')?.addEventListener('click', () => {
    StudioAudio.playToggleClick();
    director.start();
  });

  // Territory Runner Controls (driven by TerritorySimulation state)
  const terrLabelEl = document.getElementById('terr-stage-label');
  const terrAreaEl = document.getElementById('terr-area');
  const terrPipelineMetrics = document.getElementById('terr-pipeline-metrics');
  const terrRadarCanvas = document.getElementById('terr-radar-canvas') as HTMLCanvasElement | null;
  const terrRadarCtx = terrRadarCanvas?.getContext('2d') ?? null;
  const terrAnticheatBanner = document.getElementById('terr-anticheat-banner');
  let spoofActive = false;
  const drawTerritoryRadar = (
    trail: readonly [number, number][],
    runnerPos: readonly [number, number],
    captured: boolean,
    overlapActive = false
  ) => {
    const ctx = terrRadarCtx;
    if (!ctx) return;
    const S = 76;
    const mapX = (wx: number) => S * 0.5 + (wx - 1.68) * 7.2;
    const mapY = (wz: number) => S * 0.5 + (wz - 1.68) * 7.2;
    ctx.clearRect(0, 0, S, S);
    ctx.fillStyle = spoofActive ? '#14090b' : overlapActive ? '#171107' : '#070a09';
    ctx.beginPath();
    ctx.arc(S * 0.5, S * 0.5, S * 0.49, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = spoofActive
      ? 'rgba(239, 68, 68, 0.55)'
      : overlapActive
        ? 'rgba(245, 158, 11, 0.65)'
        : 'rgba(52, 211, 153, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(S * 0.5, S * 0.5, 16, 0, Math.PI * 2);
    ctx.stroke();

    if (trail.length > 1) {
      ctx.strokeStyle = spoofActive ? '#f59e0b' : captured ? '#34d399' : '#6ee7b7';
      ctx.fillStyle = spoofActive ? 'rgba(239, 68, 68, 0.16)' : 'rgba(16, 185, 129, 0.24)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      trail.forEach(([px, pz], idx) => {
        const rx = mapX(px);
        const ry = mapY(pz);
        if (idx === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      });
      if (captured) ctx.closePath();
      ctx.stroke();
      if (captured) ctx.fill();
    }

    if (spoofActive) {
      ctx.strokeStyle = '#ef4444';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(mapX(runnerPos[0]), mapY(runnerPos[1]));
      ctx.lineTo(S - 11, 13);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.fillStyle = spoofActive ? '#fca5a5' : '#f8fafc';
    ctx.beginPath();
    ctx.arc(mapX(runnerPos[0]), mapY(runnerPos[1]), 3.5, 0, Math.PI * 2);
    ctx.fill();
  };
  const terrStartBtn = document.getElementById('terr-start-btn');
  const terrPlayBtn = document.getElementById('terr-play-btn');
  const terrPlayPad = document.getElementById('terr-play-pad');
  const heldKeys = new Set<string>();
  const syncManualKeys = () => {
    let ix = 0;
    let iz = 0;
    if (heldKeys.has('KeyW') || heldKeys.has('ArrowUp')) iz -= 1;
    if (heldKeys.has('KeyS') || heldKeys.has('ArrowDown')) iz += 1;
    if (heldKeys.has('KeyA') || heldKeys.has('ArrowLeft')) ix -= 1;
    if (heldKeys.has('KeyD') || heldKeys.has('ArrowRight')) ix += 1;
    engine?.setTerritoryManualInput(ix, iz);
  };
  const onTerrKeyDown = (e: KeyboardEvent) => {
    if (!engine?.isTerritoryManualActive()) return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
      heldKeys.add(e.code);
      syncManualKeys();
    }
  };
  const onTerrKeyUp = (e: KeyboardEvent) => {
    if (heldKeys.delete(e.code)) {
      syncManualKeys();
    }
  };
  window.addEventListener('keydown', onTerrKeyDown);
  window.addEventListener('keyup', onTerrKeyUp);
  document.querySelectorAll<HTMLButtonElement>('[data-dpad]').forEach((btn) => {
    const [dx, dz] = (btn.getAttribute('data-dpad') || '0,0').split(',').map(Number);
    const press = () => engine?.setTerritoryManualInput(dx, dz);
    const release = () => engine?.setTerritoryManualInput(0, 0);
    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointerleave', release);
    btn.addEventListener('pointercancel', release);
  });
  setupTerritoryDraw(engine);
  setupTerritoryRepair(engine);
  setupUlpinCustomParcel(engine);

  engine?.subscribeTerritory((state) => {
    if (terrLabelEl) terrLabelEl.textContent = state.stageLabel;
    if (terrAreaEl) {
      if (state.errorMessage) {
        terrAreaEl.textContent = state.errorMessage;
      } else if (state.areaSqM > 0) {
        terrAreaEl.textContent = `${state.areaSqM.toLocaleString()} m² · ${state.distanceMeters.toFixed(0)} m`;
      } else if (state.phase === 'RUNNING' || state.phase === 'APPROACHING_START') {
        terrAreaEl.textContent = `${state.distanceMeters.toFixed(0)} m run · ${state.distanceToStartMeters.toFixed(0)} m to start`;
      } else {
        terrAreaEl.textContent = '0 m² · Ready';
      }
    }
    if (terrPipelineMetrics) {
      const snapLabel = state.snapToCloseActive ? ' · SNAP READY' : state.areaSqM > 0 ? ' · CLOSED LOOP' : '';
      terrPipelineMetrics.textContent = `${state.distanceMeters.toFixed(0)} m · Gap ${state.distanceToStartMeters.toFixed(0)} m${snapLabel}`;
    }
    drawTerritoryRadar(
      state.routeTrail,
      state.runnerWorldPos,
      state.areaSqM > 0,
      Boolean(state.rivalOverlapActive)
    );
    if (terrAnticheatBanner && !spoofActive) {
      if (state.rivalOverlapActive) {
        terrAnticheatBanner.textContent = 'CONTESTED OVERLAP // ST_Intersection Arbitration Active';
        terrAnticheatBanner.classList.add('is-contested');
        terrAnticheatBanner.hidden = false;
      } else {
        terrAnticheatBanner.classList.remove('is-contested');
        terrAnticheatBanner.textContent =
          'REJECTED // Δv 28.4 m/s > 11.4 m/s cap · Straight-Line GPS Teleport Flagged';
        terrAnticheatBanner.hidden = true;
      }
    }
    if (state.phase === 'COMPLETE' && state.areaSqM > 0) {
      DiscoveryTracker.unlock('territory-explorer');
    }
    if (terrStartBtn) {
      terrStartBtn.textContent =
        state.phase === 'COMPLETE'
          ? 'Run Again'
          : state.phase === 'READY'
            ? 'Start Run'
            : 'Running...';
    }
    if (terrPlayBtn) {
      terrPlayBtn.classList.toggle('active', state.manualPlayActive);
      terrPlayBtn.textContent = state.manualPlayActive ? 'Exit Play' : 'Play Demo';
    }
    if (terrPlayPad) {
      terrPlayPad.hidden = !state.manualPlayActive;
    }
    if (!state.manualPlayActive && heldKeys.size > 0) {
      heldKeys.clear();
    }
  });

  terrStartBtn?.addEventListener('click', () => engine?.startTerritoryDemo());
  terrPlayBtn?.addEventListener('click', () => {
    if (engine?.isTerritoryManualActive()) {
      engine.stopTerritoryManualDemo();
    } else {
      engine?.startTerritoryManualDemo();
    }
  });

  const viewModes: TerritoryViewMode[] = ['overview', 'runner', 'topdown', 'phone'];
  const viewLabels: Record<TerritoryViewMode, string> = {
    overview: 'View: Overview',
    runner: 'View: Follow Runner',
    topdown: 'View: GPS Map',
    phone: 'View: Mobile App',
  };
  let viewIdx = 0;
  document.getElementById('terr-view-btn')?.addEventListener('click', (e) => {
    viewIdx = (viewIdx + 1) % viewModes.length;
    const mode = viewModes[viewIdx];
    engine?.setTerritoryView(mode);
    (e.currentTarget as HTMLElement).textContent = viewLabels[mode];
  });

  document.getElementById('terr-draw-btn')?.addEventListener('click', (e) => {
    const box = document.getElementById('terr-draw-box');
    if (box) {
      box.hidden = !box.hidden;
      (e.currentTarget as HTMLElement).classList.toggle('active', !box.hidden);
    }
  });
  const terrSpoofBtn = document.getElementById('terr-spoof-btn');
  terrSpoofBtn?.addEventListener('click', () => {
    spoofActive = !spoofActive;
    engine?.setTerritorySpoofTest(spoofActive);
    terrSpoofBtn.classList.toggle('active', spoofActive);
    terrSpoofBtn.classList.toggle('is-spoof-on', spoofActive);
    terrSpoofBtn.setAttribute('aria-pressed', String(spoofActive));
    terrSpoofBtn.textContent = spoofActive ? 'Spoof Active' : 'Spoof Test';
    if (terrAnticheatBanner) {
      terrAnticheatBanner.classList.remove('is-contested');
      terrAnticheatBanner.textContent =
        'REJECTED // Δv 28.4 m/s > 11.4 m/s cap · Straight-Line GPS Teleport Flagged';
      terrAnticheatBanner.hidden = !spoofActive;
    }
    const curState = engine?.getTerritoryInfo();
    const rx = curState?.runnerPos ? curState.runnerPos.x : 1.68;
    const rz = curState?.runnerPos ? curState.runnerPos.z : 1.68;
    drawTerritoryRadar([], [rx, rz], false);
    StudioAudio.playToggleClick();
  });

  document.getElementById('terr-reset-btn')?.addEventListener('click', () => {
    spoofActive = false;
    if (terrSpoofBtn) {
      terrSpoofBtn.classList.remove('active', 'is-spoof-on');
      terrSpoofBtn.setAttribute('aria-pressed', 'false');
      terrSpoofBtn.textContent = 'Spoof Test';
    }
    if (terrAnticheatBanner) terrAnticheatBanner.hidden = true;
    engine?.resetTerritory();
  });

  // 3D ULPIN Controls (synchronized via single UlpinState emitter)
  const explodeInput = document.getElementById('ulpin-explode') as HTMLInputElement | null;
  const cutInput = document.getElementById('ulpin-cut') as HTMLInputElement | null;
  const sunInput = document.getElementById('ulpin-sun') as HTMLInputElement | null;
  const ulpin2dBtn = document.getElementById('ulpin-2d-btn');
  const ulpinUgBtn = document.getElementById('ulpin-ug-btn');
  const ulpinXrayBtn = document.getElementById('ulpin-xray-btn');
  const ulpinMeasureBtn = document.getElementById('ulpin-measure-btn');
  const ulpinUnitNote = document.getElementById('ulpin-unit-note');
  const ulpinTelemetryMetrics = document.getElementById('ulpin-telemetry-metrics');
  const ulpinFloorBtns = document.querySelectorAll<HTMLElement>('[data-ulpin-floor]');
  const floorLabelMap = [
    'Ground Level (Illustrative): Commercial Lobby · 240 m² parcel strata',
    'Floor 1 (Illustrative): Residential Unit 101 · North-East Volumetric Wing',
    'Floor 2 (Illustrative): Residential Unit 202 · Cantilever Terrace Strata',
    'Penthouse (Illustrative): Top Terrace Slab · Solar & Structural Core',
  ];
  const edgeMeasureMap = [
    'North Boundary: 54.0 m · Bearing 090° · Plot Footprint 2,268 m²',
    'East Boundary: 42.0 m · Bearing 180° · Plot Footprint 2,268 m²',
    'South Boundary: 54.0 m · Bearing 270° · Plot Footprint 2,268 m²',
    'West Boundary: 42.0 m · Bearing 000° · Plot Footprint 2,268 m²',
  ];

  engine?.subscribeUlpin((st) => {
    if (explodeInput) explodeInput.value = String(st.explode);
    if (cutInput) cutInput.value = String(st.sectionCut ?? 1);
    if (sunInput) sunInput.value = String(st.sunHour);
    ulpin2dBtn?.classList.toggle('active', st.is2D);
    ulpinUgBtn?.classList.toggle('active', st.showUnderground);
    ulpinXrayBtn?.classList.toggle('active', st.isXRay);
    if (ulpinMeasureBtn) {
      const mOn = st.measuredEdge !== null;
      ulpinMeasureBtn.classList.toggle('active', mOn);
      ulpinMeasureBtn.setAttribute('aria-pressed', String(mOn));
      ulpinMeasureBtn.textContent = mOn ? `Edge ${st.measuredEdge! + 1}/4` : 'Measure';
    }
    if (ulpinUnitNote) {
      ulpinUnitNote.textContent =
        st.measuredEdge !== null
          ? edgeMeasureMap[st.measuredEdge]
          : st.selectedFloor !== null && floorLabelMap[st.selectedFloor]
            ? floorLabelMap[st.selectedFloor]
            : 'Illustrative sample twin · Click any floor or unit';
    }
    if (ulpinTelemetryMetrics) {
      const floorName =
        st.selectedFloor === null
          ? 'All Floors'
          : st.selectedFloor === 0
            ? 'Ground'
            : st.selectedFloor === 3
              ? 'Penthouse'
              : `Floor ${st.selectedFloor}`;
      const cutRatio = st.sectionCut ?? 1;
      const cutText = cutRatio >= 0.99 ? 'Full Cut' : `${(cutRatio * 12).toFixed(1)}m Elev`;
      const hh = Math.floor(st.sunHour).toString().padStart(2, '0');
      const mm = st.sunHour % 1 >= 0.5 ? '30' : '00';
      ulpinTelemetryMetrics.textContent = `${floorName} · +${(st.explode * 1.1).toFixed(2)}m · ${cutText} · ☀ ${hh}:${mm}${st.isXRay ? ' · X-Ray' : ''}`;
    }
    ulpinFloorBtns.forEach((btn) => {
      const v = btn.getAttribute('data-ulpin-floor');
      const active =
        (v === 'all' && st.selectedFloor === null) ||
        (v !== 'all' && Number(v) === st.selectedFloor);
      btn.classList.toggle('active', active);
    });
  });

  explodeInput?.addEventListener('input', () => {
    engine?.setUlpinExplode(parseFloat(explodeInput.value));
  });
  cutInput?.addEventListener('input', () => {
    const val = parseFloat(cutInput.value);
    engine?.setUlpinSectionCut(val >= 0.98 ? null : val);
  });
  sunInput?.addEventListener('input', () => {
    engine?.setUlpinSunHour(parseFloat(sunInput.value));
  });
  ulpinMeasureBtn?.addEventListener('click', () => {
    StudioAudio.playToggleClick();
    engine?.cycleUlpinMeasureEdge();
  });
  ulpinFloorBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const v = btn.getAttribute('data-ulpin-floor');
      engine?.selectUlpinFloor(v === 'all' ? null : Number(v));
    });
  });
  ulpin2dBtn?.addEventListener('click', () => {
    const cur = engine?.getUlpinState()?.is2D ?? false;
    engine?.setUlpin2D(!cur);
  });
  ulpinUgBtn?.addEventListener('click', () => {
    const cur = engine?.getUlpinState()?.showUnderground ?? true;
    engine?.setUlpinUnderground(!cur);
  });
  ulpinXrayBtn?.addEventListener('click', () => {
    const cur = engine?.getUlpinState()?.isXRay ?? false;
    engine?.setUlpinXRay(!cur);
  });
  document.getElementById('ulpin-rot-btn')?.addEventListener('click', () => {
    engine?.rotateUlpin(Math.PI / 4);
  });
  document.getElementById('ulpin-reset-btn')?.addEventListener('click', () => {
    engine?.resetUlpin();
  });

  // Companion Robot + Rotary EmotionKnob
  const knobMount = document.getElementById('robot-knob-mount');
  if (knobMount) {
    emotionKnob = new EmotionKnob(knobMount, {
      initial: 'neutral',
      onChange: (exp) => {
        engine?.setRobotExpression(exp as RobotExpression);
      },
    });
  }
  document.getElementById('robot-poke-btn')?.addEventListener('click', () => {
    StudioAudio.playRobotChirp(false);
    engine?.pokeRobot();
  });

  exhibition.setEmotionKnob(emotionKnob);
  exhibition.recompute(true);

  // AFTER HOURS — Interactive Cats + Official YouTube Music Lounge Player
  const catCanvas = document.getElementById('cat-vibe-canvas') as HTMLCanvasElement | null;
  const catVibe = catCanvas ? new CatVibeCanvas(catCanvas) : null;
  catVibe?.setOnTurntableScratch(() => StudioAudio.playVinylScratch());

  const afterHoursRainBtn = document.getElementById('after-hours-rain-btn');
  afterHoursRainBtn?.addEventListener('click', () => {
    const next = !StudioAudio.isRainActive();
    const active = StudioAudio.setRainAmbience(next);
    afterHoursRainBtn.textContent = `Rain Ambience: ${active ? 'On' : 'Off'}`;
    afterHoursRainBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
    afterHoursRainBtn.classList.toggle('is-active', active);
    catVibe?.setRainActive(active);
    const soundBtnEl = document.getElementById('studio-sound-btn');
    if (soundBtnEl) {
      soundBtnEl.textContent = `Audio: ${StudioAudio.isEnabled() ? 'On' : 'Off'}`;
      soundBtnEl.setAttribute('aria-pressed', StudioAudio.isEnabled() ? 'true' : 'false');
    }
  });
  const ytMount = document.getElementById('yt-player-mount');
  const ytPanel = document.getElementById('yt-player-panel');
  const playMusicBtn = document.getElementById('play-music-btn');
  const prevMusicBtn = document.getElementById('prev-music-btn');
  const nextMusicBtn = document.getElementById('next-music-btn');
  const retryMusicBtn = document.getElementById('retry-music-btn');
  const playlistNote = document.getElementById('playlist-note');
  const openYtLink = document.getElementById('open-yt-music-link');
  const trackTitleEl = document.getElementById('player-track-title');
  const trackArtistEl = document.getElementById('player-track-artist');
  const trackArtImg = document.getElementById('player-art-img') as HTMLImageElement | null;
  const trackArtFallback = document.getElementById('player-art-fallback');

  let lastTrackSeq = 0;
  let lastArtUrl: string | null = null;
  const playlistPlayer = ytMount ? new PlaylistPlayer(ytMount) : null;
  if (playlistPlayer) {
    playlistPlayer.subscribe((snap) => {
      if (snap.state === 'PLAYING') {
        DiscoveryTracker.unlock('after-hours-regular');
      }
      engine?.setMusicBeatPlaying(snap.state === 'PLAYING');
      catVibe?.setState(snap.state);
      if (snap.trackSeq !== lastTrackSeq) {
        lastTrackSeq = snap.trackSeq;
        catVibe?.onTrackChange();
      }
      if (ytPanel) ytPanel.hidden = snap.state === 'IDLE';
      if (openYtLink) openYtLink.hidden = snap.state === 'IDLE';
      if (retryMusicBtn) retryMusicBtn.hidden = snap.state !== 'ERROR';
      if (playlistNote) {
        const showError = snap.state === 'ERROR' && Boolean(snap.errorMessage);
        playlistNote.textContent = showError ? snap.errorMessage ?? '' : '';
        playlistNote.hidden = !showError;
      }
      if (trackTitleEl) {
        trackTitleEl.textContent = snap.track.title;
      }
      if (trackArtistEl) {
        trackArtistEl.textContent =
          snap.state === 'WAITING' && !snap.track.videoId
            ? 'Connecting...'
            : snap.state === 'ERROR'
              ? 'Playback unavailable'
              : snap.track.artist;
      }
      if (trackArtImg && trackArtFallback) {
        const url = snap.track.artworkUrl;
        if (url) {
          if (url !== lastArtUrl) {
            lastArtUrl = url;
            trackArtImg.src = url;
          }
          trackArtImg.hidden = false;
          trackArtFallback.setAttribute('hidden', '');
        } else {
          lastArtUrl = null;
          trackArtImg.hidden = true;
          trackArtFallback.removeAttribute('hidden');
        }
      }
      if (playMusicBtn) {
        playMusicBtn.setAttribute('data-state', snap.state);
        playMusicBtn.setAttribute(
          'aria-label',
          snap.state === 'PLAYING'
            ? 'Pause music'
            : snap.state === 'WAITING'
              ? 'Connecting to YouTube Music'
              : 'Play music'
        );
      }
    });
  }

  playMusicBtn?.addEventListener('click', () => playlistPlayer?.toggle());
  prevMusicBtn?.addEventListener('click', () => playlistPlayer?.previous());
  nextMusicBtn?.addEventListener('click', () => playlistPlayer?.next());
  retryMusicBtn?.addEventListener('click', () => playlistPlayer?.retry());
  document.getElementById('cat-a11y-cream')?.addEventListener('click', () => catVibe?.triggerCatInteraction(0));
  document.getElementById('cat-a11y-charcoal')?.addEventListener('click', () => catVibe?.triggerCatInteraction(1));

  document.getElementById('replay-intro-btn')?.addEventListener('click', () => {
    try {
      sessionStorage.removeItem('nexus_intro_seen');
    } catch {
      // Ignore storage failures
    }
    window.location.href = `${window.location.origin}${window.location.pathname}`;
  });

  // Mobile Menu & Copy Email
  const menuBtn = document.getElementById('mobile-menu-btn');
  const drawer = document.getElementById('mobile-drawer');
  menuBtn?.addEventListener('click', () => {
    if (!drawer) return;
    const h = drawer.hidden;
    drawer.hidden = !h;
    menuBtn.setAttribute('aria-expanded', String(h));
  });
  drawer?.querySelectorAll('a').forEach((a) =>
    a.addEventListener('click', () => {
      drawer.hidden = true;
      menuBtn?.setAttribute('aria-expanded', 'false');
    })
  );

  const catThumbsToast = new CatThumbsUpToast();
  const copyBtn = document.getElementById('copy-email-btn');
  const copyLabel = copyBtn?.querySelector<HTMLElement>('.copy-label');
  const copySrStatus = document.getElementById('copy-sr-status');
  let copyResetTimer: number | null = null;
  copyBtn?.addEventListener('click', async () => {
    if (copyResetTimer !== null) {
      window.clearTimeout(copyResetTimer);
      copyResetTimer = null;
    }
    try {
      await navigator.clipboard.writeText(IDENTITY.email);
      copyBtn.dataset.copied = 'true';
      copyBtn.classList.add('is-copied');
      if (copyLabel) copyLabel.textContent = 'Copied';
      else copyBtn.textContent = 'Copied ✓';
      if (copySrStatus) copySrStatus.textContent = `Copied ${IDENTITY.email} to clipboard.`;
      engine?.triggerTransmissionCopy();
      engine?.triggerDeskCelebration();
      catThumbsToast.trigger();
      StudioAudio.playConfirm();
      copyResetTimer = window.setTimeout(() => {
        copyBtn.dataset.copied = 'false';
        copyBtn.classList.remove('is-copied');
        if (copyLabel) copyLabel.textContent = 'Copy Email';
        else copyBtn.textContent = 'Copy Email';
        if (copySrStatus) copySrStatus.textContent = '';
        copyResetTimer = null;
      }, 2200);
    } catch {
      copyBtn.dataset.copied = 'false';
      copyBtn.classList.remove('is-copied');
      if (copyLabel) copyLabel.textContent = 'Copy unavailable — select email';
      else copyBtn.textContent = 'Copy unavailable — select email';
      if (copySrStatus) {
        copySrStatus.textContent = `Clipboard unavailable. Email address is ${IDENTITY.email}.`;
      }
      copyResetTimer = window.setTimeout(() => {
        if (copyLabel) copyLabel.textContent = 'Copy Email';
        else copyBtn.textContent = 'Copy Email';
        if (copySrStatus) copySrStatus.textContent = '';
        copyResetTimer = null;
      }, 3000);
    }
  });

  // THE FINAL TRANSMISSION — Interactive Modes, Draft Composer, vCard, Hover & Farewell Standby
  const TRANSMISSION_MODES: Record<
    TransmissionMode,
    { brief: string; ctaLabel: string; subject: string }
  > = {
    hire: {
      brief:
        'Focused on AI/ML systems, full-stack TypeScript & Python engineering, automation pipelines, and spatial software.',
      ctaLabel: 'Email About a Role',
      subject: 'Engineering Role Inquiry — Ayush Arya',
    },
    collab: {
      brief:
        'Open to project discussions, applied ML experiments, spatial WebGL prototypes, and engineering research collaborations.',
      ctaLabel: 'Propose Collaboration',
      subject: 'Project / Research Collaboration — Ayush Arya',
    },
    hello: {
      brief:
        'Always happy to talk about creative systems engineering, robotics concepts, or interesting technical ideas.',
      ctaLabel: 'Say Hello',
      subject: 'Hello — Ayush Arya Portfolio',
    },
  };

  let activeTransmissionMode: TransmissionMode = 'hire';
  let subjectEditedManually = false;

  const transModeBriefEl = document.getElementById('transmission-mode-brief');
  const transMailCtaEl = document.getElementById('transmission-mail-cta') as HTMLAnchorElement | null;
  const transCtaLabelEl = document.getElementById('transmission-cta-label');
  const transHoverPill = document.getElementById('transmission-hover-pill');
  const transHoverLabel = document.getElementById('transmission-hover-label');
  const draftPurposeSel = document.getElementById('draft-purpose') as HTMLSelectElement | null;
  const draftNameInput = document.getElementById('draft-name') as HTMLInputElement | null;
  const draftSubjectInput = document.getElementById('draft-subject') as HTMLInputElement | null;
  const draftMessageInput = document.getElementById('draft-message') as HTMLTextAreaElement | null;
  const composerBox = document.getElementById('transmission-composer');
  const toggleComposerBtn = document.getElementById('toggle-composer-btn');
  const composerStatus = document.getElementById('composer-status');

  const updateTransmissionHoverUi = (hover: TerminalHoverInfo | null) => {
    if (!transHoverPill) return;
    if (!hover) {
      transHoverPill.hidden = true;
      return;
    }
    transHoverPill.style.setProperty('--vx', `${hover.xPct.toFixed(1)}%`);
    transHoverPill.style.setProperty('--vy', `${hover.yPct.toFixed(1)}%`);
    if (transHoverLabel) transHoverLabel.textContent = hover.label;
    transHoverPill.hidden = false;
  };

  const applyTransmissionMode = (mode: TransmissionMode, fromTerminal = false) => {
    activeTransmissionMode = mode;
    const cfg = TRANSMISSION_MODES[mode];
    document.querySelectorAll<HTMLButtonElement>('[data-trans-mode]').forEach((tab) => {
      const selected = tab.getAttribute('data-trans-mode') === mode;
      tab.classList.toggle('is-active', selected);
      tab.setAttribute('aria-selected', selected ? 'true' : 'false');
    });
    if (transModeBriefEl) transModeBriefEl.textContent = cfg.brief;
    if (transCtaLabelEl) transCtaLabelEl.textContent = cfg.ctaLabel;
    if (transMailCtaEl) {
      transMailCtaEl.href = `mailto:${IDENTITY.email}?subject=${encodeURIComponent(cfg.subject)}`;
    }
    if (draftPurposeSel) draftPurposeSel.value = mode;
    if (draftSubjectInput && !subjectEditedManually) {
      draftSubjectInput.value = cfg.subject;
    }
    if (!fromTerminal) {
      engine?.setTransmissionMode(mode);
    }
  };

  document.querySelectorAll<HTMLButtonElement>('[data-trans-mode]').forEach((tab) => {
    tab.addEventListener('click', () => {
      const mode = tab.getAttribute('data-trans-mode') as TransmissionMode | null;
      if (!mode || !TRANSMISSION_MODES[mode]) return;
      applyTransmissionMode(mode, false);
      StudioAudio.playSwitchThrow();
    });
  });

  draftPurposeSel?.addEventListener('change', () => {
    const val = draftPurposeSel.value as TransmissionMode;
    if (TRANSMISSION_MODES[val]) {
      applyTransmissionMode(val, false);
      StudioAudio.playSwitchThrow();
    }
  });

  draftSubjectInput?.addEventListener('input', () => {
    subjectEditedManually = true;
    engine?.setTransmissionDraftEcho(draftNameInput?.value || '', draftSubjectInput.value);
  });

  draftNameInput?.addEventListener('input', () => {
    engine?.setTransmissionDraftEcho(draftNameInput.value, draftSubjectInput?.value || '');
  });

  transMailCtaEl?.addEventListener('click', () => {
    engine?.triggerTransmissionDraft();
    engine?.pulseTransmissionMorse(activeTransmissionMode);
    StudioAudio.playTerminalChime();
  });

  toggleComposerBtn?.addEventListener('click', () => {
    if (!composerBox) return;
    const nextHidden = !composerBox.hidden;
    composerBox.hidden = nextHidden;
    toggleComposerBtn.setAttribute('aria-expanded', nextHidden ? 'false' : 'true');
    if (!nextHidden) {
      draftMessageInput?.focus({ preventScroll: true });
    }
    StudioAudio.playToggleClick();
  });

  const draftForm = document.getElementById('transmission-draft-form') as HTMLFormElement | null;
  draftForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const subject =
      draftSubjectInput?.value.trim() || TRANSMISSION_MODES[activeTransmissionMode].subject;
    const rawMsg = draftMessageInput?.value.trim() || '';
    const sender = draftNameInput?.value.trim() || '';
    const bodyText = sender && rawMsg ? `${rawMsg}\n\n— ${sender}` : rawMsg || (sender ? `From: ${sender}` : '');
    const params = new URLSearchParams();
    params.set('subject', subject);
    if (bodyText) params.set('body', bodyText);
    const mailtoUrl = `mailto:${IDENTITY.email}?${params.toString().replace(/\+/g, '%20')}`;

    engine?.triggerTransmissionDraft();
    engine?.pulseTransmissionMorse(sender || subject);
    StudioAudio.playTerminalChime();
    window.location.href = mailtoUrl;

    if (composerStatus) {
      composerStatus.textContent =
        'Email draft opened via your mail application. Use Copy Message or Copy Email if no client opens.';
      composerStatus.hidden = false;
    }
  });

  document.getElementById('composer-copy-msg')?.addEventListener('click', async () => {
    const subject =
      draftSubjectInput?.value.trim() || TRANSMISSION_MODES[activeTransmissionMode].subject;
    const body = draftMessageInput?.value.trim() || '';
    const text = body ? `Subject: ${subject}\n\n${body}` : `Subject: ${subject}`;
    try {
      await navigator.clipboard.writeText(text);
      if (composerStatus) {
        composerStatus.textContent = 'Draft message copied to clipboard.';
        composerStatus.hidden = false;
      }
      StudioAudio.playConfirm();
    } catch {
      if (composerStatus) {
        composerStatus.textContent = `Copy unavailable — please select text manually or email ${IDENTITY.email}.`;
        composerStatus.hidden = false;
      }
    }
  });

  document.getElementById('composer-copy-email')?.addEventListener('click', () => {
    copyBtn?.click();
  });

  const downloadPublicVCard = () => {
    const vcardLines = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      'N:Arya;Ayush;;;',
      'FN:Ayush Arya',
      'TITLE:AI/ML Engineering & Software Development',
      `EMAIL;TYPE=INTERNET:${IDENTITY.email}`,
      'URL:https://www.ayusharya.online',
      `NOTE:Portfolio: https://www.ayusharya.online | GitHub: ${IDENTITY.github}`,
      'END:VCARD',
    ].join('\r\n');
    const blob = new Blob([vcardLines], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Ayush_Arya.vcf';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    engine?.triggerTransmissionVCard();
    engine?.triggerDeskCelebration();
    StudioAudio.playConfirm();
  };

  document.getElementById('save-vcard-btn')?.addEventListener('click', downloadPublicVCard);

  const returnToStudio = () => {
    nav?.scrollToSection('hero', 'smooth');
    StudioAudio.playToggleClick();
  };
  document.getElementById('return-to-studio-btn')?.addEventListener('click', returnToStudio);
  document.getElementById('colophon-return-btn')?.addEventListener('click', returnToStudio);

  const morseTapBtn = document.getElementById('morse-tap-btn');
  let morseDownAt = 0;
  let morseHandledPointer = false;
  morseTapBtn?.addEventListener('pointerdown', () => {
    morseDownAt = performance.now();
  });
  morseTapBtn?.addEventListener('pointerup', () => {
    if (!morseDownAt) return;
    const heldMs = performance.now() - morseDownAt;
    morseDownAt = 0;
    morseHandledPointer = true;
    engine?.transmitMorseSymbol(heldMs >= 175 ? '-' : '.');
  });
  morseTapBtn?.addEventListener('click', () => {
    if (morseHandledPointer) {
      morseHandledPointer = false;
      return;
    }
    engine?.transmitMorseSymbol('demo');
  });

  const handlePhysicalTerminalAction = (action: TerminalPhysicalAction) => {
    if (action === 'mail') {
      StudioAudio.playTerminalChime();
      transMailCtaEl?.click();
    } else if (action === 'copy') {
      copyBtn?.click();
    } else if (action === 'vcard') {
      downloadPublicVCard();
    } else if (action === 'return') {
      returnToStudio();
    }
  };

  // Restrained bottom-scroll farewell standby state for the 3D terminal
  const syncTransmissionStandby = () => {
    if (!engine) return;
    const vh = window.innerHeight || 900;
    const docH = document.documentElement.scrollHeight;
    const atBottom = window.scrollY + vh >= docH - 64;
    engine.setTransmissionStandby(atBottom);
  };
  window.addEventListener('scroll', syncTransmissionStandby, { passive: true });

  const contactLinksEl = document.querySelector<HTMLElement>('#contact .contact-links');
  if (contactLinksEl && !reducedMotion) {
    contactLinksEl.addEventListener(
      'pointermove',
      (e: PointerEvent) => {
        if (e.pointerType === 'touch') return;
        const card = (e.target as HTMLElement | null)?.closest<HTMLElement>('.contact-card');
        if (!card) return;
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${(e.clientX - rect.left).toFixed(1)}px`);
        card.style.setProperty('--my', `${(e.clientY - rect.top).toFixed(1)}px`);
      },
      { passive: true }
    );
  }

  // Builder's Desk Interactive Studio Terminal (synchronized with 3D monitor canvas)
  const termPanel = document.getElementById('studio-terminal-panel');
  const termToggle = document.getElementById('studio-terminal-toggle');
  const termClose = document.getElementById('studio-terminal-close');
  const termOutput = document.getElementById('studio-terminal-output');
  const termForm = document.getElementById('studio-terminal-form') as HTMLFormElement | null;
  const termInput = document.getElementById('studio-terminal-input') as HTMLInputElement | null;
  const heroArtworkShell = document.querySelector<HTMLElement>('.hero-artwork-shell');

  const syncTerminalOutput = () => {
    if (!termOutput || !engine) return;
    termOutput.replaceChildren();
    for (const entry of engine.getTerminalBuffer()) {
      const line = document.createElement('div');
      line.className = 'studio-term-line';
      line.dataset.tone = entry.tone;
      line.textContent = entry.text;
      termOutput.appendChild(line);
    }
    termOutput.scrollTop = termOutput.scrollHeight;
  };

  const setTerminalOpen = (open: boolean) => {
    if (!termPanel) return;
    if (open && document.body.classList.contains('plain-view')) {
      nav?.setPlainView(false);
    }
    termPanel.hidden = !open;
    heroArtworkShell?.classList.toggle('is-terminal-open', open);
    termToggle?.setAttribute('aria-expanded', String(open));
    engine?.setStudioTerminal(open);
    if (open) {
      syncTerminalOutput();
      termInput?.focus({ preventScroll: true });
    }
  };

  const submitTerminalCmd = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (trimmed.toLowerCase() === 'perf') {
      togglePerfHud();
    }
    const res = engine?.runTerminalCommand(trimmed);
    if (res?.action === 'exit') {
      setTerminalOpen(false);
      return;
    }
    syncTerminalOutput();
  };

  // Live WebGL2 Performance Profiler HUD (Ctrl+Shift+P, Terminal "perf", or Command Palette)
  const perfHudEl = document.getElementById('studio-perf-hud');
  const perfMetricsEl = document.getElementById('perf-hud-metrics');
  const perfCloseBtn = document.getElementById('perf-hud-close');
  let perfInterval: number | null = null;
  const updatePerfHud = () => {
    if (!perfMetricsEl || !engine) return;
    const d = engine.getDiagnostics();
    perfMetricsEl.textContent = `${d.fps} FPS · ${d.renderMs.toFixed(1)}ms · ${d.drawCalls} draws · ${(d.triangles / 1000).toFixed(1)}k tris · ${d.effectiveTier.toUpperCase()}`;
  };
  const togglePerfHud = (force?: boolean) => {
    if (!perfHudEl) return;
    const nextVisible = force !== undefined ? force : perfHudEl.hidden;
    perfHudEl.hidden = !nextVisible;
    if (perfInterval !== null) {
      window.clearInterval(perfInterval);
      perfInterval = null;
    }
    if (nextVisible) {
      updatePerfHud();
      perfInterval = window.setInterval(updatePerfHud, 450);
    }
  };
  perfCloseBtn?.addEventListener('click', () => togglePerfHud(false));

  // Deterministic Local Q&A ("Ask Stack") inside #who-i-am
  const whoQaForm = document.getElementById('who-qa-form');
  const whoQaInput = document.getElementById('who-qa-input') as HTMLInputElement | null;
  const whoQaReply = document.getElementById('who-qa-reply');
  const whoQaAnswer = document.getElementById('who-qa-answer');
  const whoQaCta = document.getElementById('who-qa-cta') as HTMLAnchorElement | null;
  whoQaForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const res = answerStudioQuestion(whoQaInput?.value || '');
    if (whoQaAnswer) whoQaAnswer.textContent = res.answer;
    if (whoQaCta) {
      whoQaCta.href = `#${res.targetSection}`;
      whoQaCta.textContent = res.ctaLabel;
    }
    if (whoQaReply) whoQaReply.hidden = false;
    StudioAudio.playToggleClick();
  });

  termToggle?.addEventListener('click', () => {
    const next = termPanel ? termPanel.hidden : true;
    if (next) nav?.scrollToSection('hero', 'smooth');
    setTerminalOpen(next);
  });
  headerExplorerBtn?.addEventListener('click', () => {
    nav?.scrollToSection('hero', 'smooth');
    setTerminalOpen(true);
    submitTerminalCmd('secrets');
  });
  termClose?.addEventListener('click', () => setTerminalOpen(false));
  termForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!termInput) return;
    const val = termInput.value;
    termInput.value = '';
    submitTerminalCmd(val);
  });
  termPanel?.querySelectorAll<HTMLButtonElement>('[data-term-cmd]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cmd = btn.getAttribute('data-term-cmd') || '';
      submitTerminalCmd(cmd);
    });
  });

  // Hero Builder's Desk subtle camera focus dolly as visitor scrolls toward Selected Work
  const heroSectionEl = document.getElementById('hero');
  const syncHeroScrollCamera = () => {
    if (!engine || !heroSectionEl) return;
    const rect = heroSectionEl.getBoundingClientRect();
    const h = Math.max(1, rect.height);
    const t = Math.min(1, Math.max(0, -rect.top / (h * 0.72)));
    engine.setHeroScrollTransition(t);
  };
  window.addEventListener('scroll', syncHeroScrollCamera, { passive: true });

  // Contact voxel-to-envelope constellation canvas
  const contactCanvas = document.getElementById('contact-voxel-canvas') as HTMLCanvasElement | null;
  const contactBg = contactCanvas ? new VoxelContactBg(contactCanvas) : null;

  // Smooth scroll-triggered section entrance for calm editorial sections
  const revealTargets = Array.from(
    document.querySelectorAll<HTMLElement>('#who-i-am, #after-hours, #experience, #credentials, #contact')
  );
  if (!reducedMotion && 'IntersectionObserver' in window) {
    const revealObs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-inview');
            revealObs.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.02, rootMargin: '0px 0px 80px 0px' }
    );
    revealTargets.forEach((el) => {
      el.classList.add('reveal-section');
      revealObs.observe(el);
    });
  } else {
    revealTargets.forEach((el) => el.classList.add('reveal-section', 'is-inview'));
  }

  // Subtle staggered scroll reveal for Credentials & Achievements gallery cards
  const credGridEl = document.getElementById('cred-grid');
  if (credGridEl) {
    if (!reducedMotion && 'IntersectionObserver' in window) {
      credGridEl.classList.add('has-stagger-reveal');
      const credObs = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              credGridEl.classList.add('is-visible');
              credObs.unobserve(credGridEl);
              break;
            }
          }
        },
        { threshold: 0.06, rootMargin: '0px 0px 40px 0px' }
      );
      credObs.observe(credGridEl);
    } else {
      credGridEl.classList.add('is-visible');
    }
  }

  let paletteInstance: import('./ui/CommandPalette').CommandPalette | null = null;
  const openAntiCheatLab = async () => {
    DiscoveryTracker.unlock('territory-explorer');
    openModal('TERRITORY RUNNER · GPS ANTI-CHEAT ML LAB', '<p style="color:var(--ink-muted)">Loading evaluated trajectory model...</p>');
    const mod = await import('./ml/antiCheatLab');
    if (titleEl) titleEl.textContent = 'TERRITORY RUNNER · GPS ANTI-CHEAT ML LAB';
    if (bodyEl) {
      bodyEl.innerHTML = mod.buildAntiCheatLabHtml();
      mod.mountAntiCheatLab(bodyEl);
    }
  };

  const openNeuralPlayground = async () => {
    DiscoveryTracker.unlock('territory-explorer');
    openModal('INTERACTIVE ML LAB · 2D NEURAL PLAYGROUND', '<p style="color:var(--ink-muted)">Initializing pure-TS neural network...</p>');
    const mod = await import('./ml/neuralPlayground');
    if (titleEl) titleEl.textContent = 'INTERACTIVE ML LAB · 2D NEURAL PLAYGROUND';
    if (bodyEl) {
      activeModalCleanup = mod.mountNeuralPlayground(bodyEl);
    }
  };

  const openCommandPalette = async (triggerEl?: HTMLElement | null) => {
    if (!paletteInstance) {
      const { CommandPalette } = await import('./ui/CommandPalette');
      paletteInstance = new CommandPalette({
        navigateSection: (secId) => {
          nav?.scrollToSection(secId, 'smooth');
        },
        openCaseStudy: (id) => {
          nav?.openCaseStudy(id);
        },
        openResume: () => {
          document.getElementById('open-resume-btn')?.click();
        },
        openRecruiterBrief: () => {
          openRecruiterBrief();
        },
        openAntiCheatLab: () => {
          void openAntiCheatLab();
        },
        openNeuralPlayground: () => {
          void openNeuralPlayground();
        },
        startDirectorTour: () => {
          director.start();
        },
        enterPhotoMode: () => {
          setPhotoMode(true);
        },
        openTerminal: () => {
          nav?.scrollToSection('hero', 'smooth');
          setTerminalOpen(true);
          DiscoveryTracker.unlock('midnight-engineer');
        },
        togglePerfHud: () => {
          togglePerfHud();
        },
        toggleSynthMode: () => {
          nav?.scrollToSection('hero', 'smooth');
          engine?.toggleDeskSynthMode();
          DiscoveryTracker.unlock('midnight-engineer');
        },
        copyShareViewLink: () => {
          void copyShareViewLink();
        },
        setLens: (lens) => {
          setPortfolioLens(lens);
          nav?.scrollToSection('who-i-am', 'smooth');
        },
        togglePlainView: () => {
          const next = !document.body.classList.contains('plain-view');
          nav?.setPlainView(next);
          try {
            localStorage.setItem('nexus_plain_view', next ? '1' : '0');
          } catch {
            // Ignore storage errors
          }
        },
        cycleGfxQuality: () => {
          document.getElementById('gfx-quality-btn')?.click();
        },
        toggleAudio: () => {
          document.getElementById('studio-sound-btn')?.click();
        },
        replayIntro: () => {
          document.getElementById('replay-intro-btn')?.click();
        },
      });
    }
    paletteInstance.toggle(triggerEl);
  };

  const onPaletteShortcut = (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      togglePerfHud();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      void openCommandPalette(document.getElementById('cmd-palette-btn'));
    }
  };
  window.addEventListener('keydown', onPaletteShortcut);
  document.getElementById('cmd-palette-btn')?.addEventListener('click', (e) => {
    void openCommandPalette(e.currentTarget as HTMLElement);
  });
  document.getElementById('mobile-cmd-btn')?.addEventListener('click', () => {
    if (drawer) drawer.hidden = true;
    menuBtn?.setAttribute('aria-expanded', 'false');
    void openCommandPalette(menuBtn);
  });
  document.getElementById('open-neural-lab-btn')?.addEventListener('click', () => {
    void openNeuralPlayground();
  });

  document.addEventListener('click', (e) => {
    const labBtn = (e.target as HTMLElement).closest('#open-anticheat-lab-btn');
    if (labBtn) {
      void openAntiCheatLab();
    }
  });

  const onHashIntroSkip = () => {
    const h = window.location.hash;
    if (h && h !== '#hero' && engine && !engine.getIntroController().isComplete()) {
      engine.skipIntro();
      skipBtn?.classList.add('hidden');
    }
  };
  window.addEventListener('hashchange', onHashIntroSkip);

  // Hydrate optional Shareable 3D Scene Deep-Link query params (?lens=aiml&work=ulpin&explode=0.7&xray=1)
  const urlParams = new URLSearchParams(window.location.search);
  const paramLens = urlParams.get('lens') as StudioLens | null;
  if (paramLens === 'aiml' || paramLens === 'spatial' || paramLens === 'all') {
    setPortfolioLens(paramLens);
  }
  const paramWork = urlParams.get('work');
  if (paramWork === 'territory' || paramWork === 'ulpin' || paramWork === 'robot') {
    if (engine && !engine.getIntroController().isComplete()) {
      engine.skipIntro();
      skipBtn?.classList.add('hidden');
    }
    const explodeVal = parseFloat(urlParams.get('explode') || '');
    if (!Number.isNaN(explodeVal)) engine?.setUlpinExplode(Math.max(0, Math.min(1, explodeVal)));
    if (urlParams.get('xray') === '1') engine?.setUlpinXRay(true);
    if (urlParams.get('ug') === '0') engine?.setUlpinUnderground(false);
    window.setTimeout(() => nav?.scrollToSection(paramWork, 'instant'), 120);
  }
  if (urlParams.get('hero') === 'gold' && DiscoveryTracker.isAllUnlocked()) {
    engine?.triggerDeskMasterKey();
  }

  window.addEventListener('beforeunload', () => {
    window.removeEventListener('scroll', syncHeroScrollCamera);
    window.removeEventListener('scroll', syncTransmissionStandby);
    window.removeEventListener('keydown', onTerrKeyDown);
    window.removeEventListener('keyup', onTerrKeyUp);
    window.removeEventListener('keydown', onPaletteShortcut);
    window.removeEventListener('hashchange', onHashIntroSkip);
    paletteInstance?.dispose();
    director.dispose();
    unsubDiscovery();
    unsubInspect?.();
    activeModalCleanup?.();
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    if (copyResetTimer !== null) window.clearTimeout(copyResetTimer);
    if (perfInterval !== null) window.clearInterval(perfInterval);
    contactBg?.dispose();
    if (certViewerLoaded) {
      import('./ui/CertificateViewer').then((m) => m.disposeCertificateViewer()).catch(() => {});
    }
    nav?.dispose();
    vernierRail?.dispose();
    exhibition.dispose();
    lifecycle.dispose();
    robotWarning.dispose();
    cursorParticles.dispose();
    obsidianField?.dispose();
    emotionKnob?.dispose();
    playlistPlayer?.dispose();
    catVibe?.dispose();
    catThumbsToast.dispose();
    expChronology?.dispose();
    engine?.dispose();
  });
}

init();
