import './styles/main.css';
import {
  CASE_STUDIES,
  CERTIFICATIONS,
  EXPERIENCE,
  IDENTITY,
  TECHNICAL_SKILLS,
} from './data/theOtherSideData';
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
import { NexusEngine } from './webgl/NexusEngine';
import type { WorkChapterId } from './webgl/core/types';
import type { TerritoryViewMode } from './webgl/scenes/TerritoryRunnerScene';
import type { RobotExpression } from './webgl/scenes/CompanionRobot';

function renderStaticContent(): void {
  const expList = document.getElementById('exp-list');
  if (expList) {
    expList.innerHTML = EXPERIENCE.map(
      (e) => `
      <div class="exp-row">
        <div class="exp-period">${e.period}</div>
        <div>
          <h3 class="exp-role">${e.role}</h3>
          <div class="exp-org">${e.organization} · ${e.location}</div>
          <p class="exp-sum">${e.summary}</p>
          ${e.highlight ? `<span class="exp-hl">${e.highlight}</span>` : ''}
        </div>
      </div>`
    ).join('');
  }

  const skillsGrid = document.getElementById('skills-grid');
  if (skillsGrid) {
    skillsGrid.innerHTML = TECHNICAL_SKILLS.map(
      (s) => `
      <div class="skill-col">
        <h4>${s.group}</h4>
        <p>${s.items.join(' · ')}</p>
      </div>`
    ).join('');
  }

  const certsStack = document.getElementById('certs-stack');
  if (certsStack) {
    certsStack.innerHTML = CERTIFICATIONS.map(
      (c) => `<div class="cert-row">◆ ${c}</div>`
    ).join('');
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
          document.body.classList.add('intro-revealed');
          skipBtn?.classList.add('hidden');
        },
        onRobotBubble: (msg) => {
          if (!robotBubble) return;
          if (msg) {
            const isWarning = msg.toUpperCase().includes('STOP IT BROOO');
            robotBubble.setAttribute('aria-live', isWarning ? 'off' : 'polite');
            robotBubble.textContent = msg;
            robotBubble.hidden = false;
          } else {
            robotBubble.setAttribute('aria-live', 'polite');
            robotBubble.hidden = true;
          }
        },
        onRobotExpressionChange: (exp) => {
          emotionKnob?.setValue(exp, false);
        },
        onRobotWarning: () => {
          robotWarning.trigger(2000);
        },
      });
    } catch {
      document.body.classList.add('plain-view');
      skipBtn?.classList.add('hidden');
    }
  }

  // Mount Intro Overlay & subscribe to state for Skip button / hero reveal
  if (engine) {
    const intro = engine.getIntroController();
    intro.mountOverlay(document.body);
    intro.subscribe((snap) => {
      if (snap.state === 'COMPLETE' || snap.state === 'REVEAL') {
        document.body.classList.add('intro-revealed');
      }
      if (snap.state === 'COMPLETE') {
        skipBtn?.classList.add('hidden');
      }
    });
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

  document.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-open-study]');
    const id = btn?.getAttribute('data-open-study') as CaseStudyId | null;
    if (id && CASE_STUDIES[id]) {
      nav?.openCaseStudy(id);
    }
  });

  const openResume = () => {
    openModal(
      'AYUSH ARYA — VERIFIED RÉSUMÉ',
      `
      <p><strong>${IDENTITY.heroRole}</strong><br/>Delhi, India · B.Tech CSE (AI &amp; ML), PIET (Expected 2028)</p>
      <h4 style="color:var(--amber);margin:14px 0 6px;">Experience</h4>
      ${EXPERIENCE.map((e) => `<p><strong>${e.role}</strong> — ${e.organization} (${e.period})<br/>${e.summary}</p>`).join('')}
      <h4 style="color:var(--amber);margin:14px 0 6px;">Certifications</h4>
      ${CERTIFICATIONS.map((c) => `<p>◆ ${c}</p>`).join('')}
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

  window.addEventListener('beforeunload', () => {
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
