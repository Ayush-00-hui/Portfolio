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
import { PlaylistPlayer } from './services/PlaylistPlayer';
import { CatVibeCanvas } from './ui/CatVibeCanvas';
import { EmotionKnob } from './ui/EmotionKnob';
import { RobotWarningOverlay } from './ui/RobotWarningOverlay';
import { VoxelContactBg } from './ui/VoxelContactBg';
import { NexusEngine } from './webgl/NexusEngine';
import type { WorkChapterId } from './webgl/core/types';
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
    expList.innerHTML = EXPERIENCE.map(
      (e, i) => `
      <article class="timeline-item${i === 0 ? ' is-current' : ''}">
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
          <div class="timeline-foot">
            <div class="timeline-tags">
              ${e.highlight ? `<span class="exp-hl">${e.highlight}</span>` : ''}
              ${e.technologies.map((t) => `<span class="tech-tag">${t}</span>`).join('')}
            </div>
          </div>
        </div>
      </article>`
    ).join('');
  }

  const skillsGrid = document.getElementById('skills-grid');
  if (skillsGrid) {
    skillsGrid.innerHTML = TECHNICAL_SKILLS.map(
      (s) => `
      <div class="skill-col">
        <div class="skill-col-head">
          <span class="skill-icon">${SKILL_ICONS[s.icon]}</span>
          <h4>${s.group}</h4>
        </div>
        <p class="skill-items">${s.items.join(' · ')}</p>
        ${s.projectLink ? `<a href="${s.projectLink.href}" class="skill-link">${s.projectLink.label} →</a>` : ''}
      </div>`
    ).join('');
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
        c.redactedNotice ? `<span class="cred-redacted-note">${c.redactedNotice}</span>` : '',
      ]
        .filter(Boolean)
        .join('');
      return `
      <article class="cred-card${tierClass}" style="--stagger-i: ${idx};" data-cred-id="${c.id}">
        <div class="cred-card-top">
          <span class="cred-cat" data-cat="${c.category}">
            <span class="cred-cat-icon">${CRED_ICONS[c.category]}</span>
            <span>${c.categoryLabel}</span>
          </span>
          ${achievementBadge}
        </div>
        <h3 class="cred-title">${c.title}</h3>
        <div class="cred-org">${c.organization}</div>
        <div class="cred-meta-list">${metaRows}</div>
        <div class="cred-actions">
          <button type="button" class="btn-solid sm cert-trigger-btn" data-view-cert="${c.id}">
            <span>View Certificate</span>
            <span class="cred-btn-arrow" aria-hidden="true">→</span>
          </button>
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
      <a href="${s.repoUrl}" target="_blank" rel="noopener noreferrer" class="btn-solid sm" style="margin-top:10px;">Open Repository ↗</a>
    `,
  };
}

function init(): void {
  renderStaticContent();

  const canvas = document.getElementById('nexus-canvas') as HTMLCanvasElement | null;
  const skipBtn = document.getElementById('skip-intro-btn');
  const robotBubble = document.getElementById('robot-bubble');
  const plainBtn = document.getElementById('plain-view-btn');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const robotWarning = new RobotWarningOverlay(reducedMotion);

  let emotionKnob: EmotionKnob | null = null;
  let engine: NexusEngine | null = null;

  if (canvas) {
    try {
      engine = new NexusEngine(canvas, {
        onIntroComplete: () => {
          document.documentElement.classList.remove('intro-pending');
          document.body.classList.remove('intro-active');
          document.body.classList.add('intro-revealed');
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
          robotWarning.trigger(2000);
        },
        onDeskSelectProject: (chapter) => {
          const hash = `#${chapter}`;
          if (window.location.hash !== hash) {
            history.pushState(null, '', hash);
          }
          nav?.scrollToSection(chapter, 'smooth');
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
    } else {
      document.documentElement.classList.remove('intro-pending');
      document.body.classList.add('intro-revealed');
      skipBtn?.classList.add('hidden');
    }
    intro.mountOverlay(document.body);
    intro.subscribe((snap) => {
      if (snap.state === 'COMPLETE' || snap.state === 'REVEAL') {
        document.documentElement.classList.remove('intro-pending');
        document.body.classList.remove('intro-active');
        document.body.classList.add('intro-revealed');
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

  const openModal = (title: string, html: string) => {
    if (!backdrop || !titleEl || !bodyEl) return;
    titleEl.textContent = title;
    bodyEl.innerHTML = html;
    backdrop.hidden = false;
  };
  const hideModal = () => {
    if (backdrop) backdrop.hidden = true;
  };

  let nav: NavigationController | null = null;
  const exhibition = new WorkExhibitionController({
    engine,
    onActiveProjectChange: (project) => nav?.setCurrentWorkChapter(project),
  });

  const lifecycle = new SectionLifecycle('main > [data-stage]');
  nav = new NavigationController(lifecycle, {
    onStageSync: (stage) => {
      engine?.setActiveStage(stage);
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

  document.addEventListener('click', async (e) => {
    const target = e.target as HTMLElement;
    const btn = target.closest<HTMLElement>('[data-open-study]');
    const id = btn?.getAttribute('data-open-study') as CaseStudyId | null;
    if (id && CASE_STUDIES[id]) {
      nav?.openCaseStudy(id);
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
      <div style="display:flex;gap:10px;margin-top:14px;">
        <a href="${IDENTITY.github}" target="_blank" rel="noopener noreferrer" class="btn-solid sm">GitHub ↗</a>
        <a href="${IDENTITY.linkedin}" target="_blank" rel="noopener noreferrer" class="btn-outline">LinkedIn ↗</a>
      </div>
    `
    );
  };
  document.getElementById('open-resume-btn')?.addEventListener('click', openResume);
  document.getElementById('who-resume-btn')?.addEventListener('click', openResume);
  document.getElementById('footer-resume-btn')?.addEventListener('click', openResume);

  // Header & Hero actions
  skipBtn?.addEventListener('click', () => {
    engine?.skipIntro();
    skipBtn.classList.add('hidden');
  });
  plainBtn?.addEventListener('click', () => {
    const next = !document.body.classList.contains('plain-view');
    nav?.setPlainView(next);
  });

  // Territory Runner Controls (driven by TerritorySimulation state)
  const terrLabelEl = document.getElementById('terr-stage-label');
  const terrAreaEl = document.getElementById('terr-area');
  const terrStartBtn = document.getElementById('terr-start-btn');
  setupTerritoryDraw(engine);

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
    if (terrStartBtn) {
      terrStartBtn.textContent =
        state.phase === 'COMPLETE'
          ? 'Run Again'
          : state.phase === 'READY'
            ? 'Start Run'
            : 'Running...';
    }
  });

  terrStartBtn?.addEventListener('click', () => engine?.startTerritoryDemo());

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
  document.getElementById('terr-reset-btn')?.addEventListener('click', () => engine?.resetTerritory());

  // 3D ULPIN Controls (synchronized via single UlpinState emitter)
  const explodeInput = document.getElementById('ulpin-explode') as HTMLInputElement | null;
  const ulpin2dBtn = document.getElementById('ulpin-2d-btn');
  const ulpinUgBtn = document.getElementById('ulpin-ug-btn');
  const ulpinFloorBtns = document.querySelectorAll<HTMLElement>('[data-ulpin-floor]');

  engine?.subscribeUlpin((st) => {
    if (explodeInput) explodeInput.value = String(st.explode);
    ulpin2dBtn?.classList.toggle('active', st.is2D);
    ulpinUgBtn?.classList.toggle('active', st.showUnderground);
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
  ulpinFloorBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const v = btn.getAttribute('data-ulpin-floor');
      engine?.selectUlpinFloor(v === 'all' ? null : Number(v));
    });
  });
  ulpin2dBtn?.addEventListener('click', () => {
    const cur = engine?.getUlpinState().is2D ?? false;
    engine?.setUlpin2D(!cur);
  });
  ulpinUgBtn?.addEventListener('click', () => {
    const cur = engine?.getUlpinState().showUnderground ?? true;
    engine?.setUlpinUnderground(!cur);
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
    engine?.pokeRobot();
  });

  exhibition.setEmotionKnob(emotionKnob);
  exhibition.recompute(true);

  // AFTER HOURS — Cute Cats + Official YouTube Music Playlist Player
  const catCanvas = document.getElementById('cat-vibe-canvas') as HTMLCanvasElement | null;
  const catVibe = catCanvas ? new CatVibeCanvas(catCanvas) : null;
  const ytMount = document.getElementById('yt-player-mount');
  const ytPanel = document.getElementById('yt-player-panel');
  const playMusicBtn = document.getElementById('play-music-btn');
  const retryMusicBtn = document.getElementById('retry-music-btn');
  const playlistNote = document.getElementById('playlist-note');
  const openYtLink = document.getElementById('open-yt-music-link');

  const playlistPlayer = ytMount ? new PlaylistPlayer(ytMount) : null;
  if (playlistPlayer) {
    playlistPlayer.subscribe((snap) => {
      catVibe?.setState(snap.state);
      if (ytPanel) ytPanel.hidden = snap.state === 'IDLE';
      if (openYtLink) openYtLink.hidden = snap.state === 'IDLE';
      if (retryMusicBtn) retryMusicBtn.hidden = snap.state !== 'ERROR';
      if (playlistNote) {
        playlistNote.textContent = snap.statusText;
        playlistNote.hidden = !snap.statusText;
      }
      if (playMusicBtn) {
        playMusicBtn.textContent =
          snap.state === 'PLAYING'
            ? 'PAUSE MUSIC'
            : snap.state === 'WAITING'
              ? 'CONNECTING...'
              : 'PLAY MUSIC';
      }
    });
  }

  playMusicBtn?.addEventListener('click', () => playlistPlayer?.toggle());
  retryMusicBtn?.addEventListener('click', () => playlistPlayer?.retry());

  // Glass Display Case Easter Egg
  const sbHud = document.getElementById('sandbox-hud');
  document.getElementById('open-sandbox-btn')?.addEventListener('click', () => {
    lifecycle.setOverrideStage('sandbox');
    document.body.classList.add('sandbox-mode');
    if (sbHud) sbHud.hidden = false;
    window.dispatchEvent(new Event('resize'));
  });
  document.getElementById('exit-sandbox-btn')?.addEventListener('click', () => {
    lifecycle.setOverrideStage(null);
    document.body.classList.remove('sandbox-mode');
    if (sbHud) sbHud.hidden = true;
  });
  document.getElementById('sb-add-btn')?.addEventListener('click', () => engine?.sandboxAdd());
  document.getElementById('sb-rem-btn')?.addEventListener('click', () => engine?.sandboxRemove());
  document.getElementById('sb-light-btn')?.addEventListener('click', () => engine?.sandboxDayNight());
  document.getElementById('sb-rot-btn')?.addEventListener('click', () => engine?.sandboxRotate());
  document.getElementById('sb-reset-btn')?.addEventListener('click', () => engine?.sandboxReset());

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

  const copyBtn = document.getElementById('copy-email-btn');
  copyBtn?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(IDENTITY.email);
      copyBtn.textContent = 'Copied ✓';
      setTimeout(() => {
        copyBtn.textContent = 'Copy Email';
      }, 2000);
    } catch {
      copyBtn.textContent = IDENTITY.email;
    }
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

  window.addEventListener('beforeunload', () => {
    window.removeEventListener('scroll', syncHeroScrollCamera);
    contactBg?.dispose();
    if (certViewerLoaded) {
      import('./ui/CertificateViewer').then((m) => m.disposeCertificateViewer()).catch(() => {});
    }
    nav?.dispose();
    exhibition.dispose();
    lifecycle.dispose();
    robotWarning.dispose();
    emotionKnob?.dispose();
    playlistPlayer?.dispose();
    catVibe?.dispose();
    engine?.dispose();
  });
}

init();
