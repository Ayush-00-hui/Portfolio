import './styles/main.css';
import { CASE_STUDIES } from './data/theOtherSideData';
import { CREDENTIALS } from './data/credentials';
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
import {
  setupContactTransmission,
  type ContactTransmissionController,
} from './features/ContactTransmission';
import { CatVibeCanvas } from './ui/CatVibeCanvas';
import { ExperienceChronology } from './ui/ExperienceChronology';
import { answerStudioQuestion } from './ml/studioQa';
import { CursorParticles } from './ui/CursorParticles';
import { EmotionKnob } from './ui/EmotionKnob';
import { ObsidianSpatialField, type ObsidianEnvironment } from './ui/ObsidianSpatialField';
import { RobotWarningOverlay } from './ui/RobotWarningOverlay';
import { VernierScrollRail } from './ui/VernierScrollRail';
import { VoxelContactBg } from './ui/VoxelContactBg';
import { renderStaticContent } from './features/StaticSections';
import {
  setupTerritoryDraw,
  setupTerritoryRepair,
  setupUlpinCustomParcel,
} from './features/ProjectSandboxes';
import {
  buildCaseStudyHtml,
  openRecruiterBriefModal,
  openResumeModal,
} from './features/ModalViews';
import { EngineXRayOverlay } from './features/EngineXRayOverlay';
import { downloadStudioPassPng } from './features/StudioPassGenerator';
import {
  StudioThemeEngine,
  type StudioThemeId,
} from './features/StudioThemeEngine';
import { initAttentionBio } from './features/AttentionBio';
import { ShowcaseOrbitController } from './features/ShowcaseOrbit';
import { MicReactiveController } from './audio/MicReactive';
import {
  NexusEngine,
  type GraphicsQuality,
  type RobotTelemetryInfo,
  type TerminalHoverInfo,
  type TerminalPhysicalAction,
  type TransmissionMode,
  type UlpinUnitHoverInfo,
  type VaultHoverInfo,
  type VaultShaderMode,
} from './webgl/NexusEngine';
import type { StageId, WorkChapterId } from './webgl/core/types';
import type { TerritoryViewMode } from './webgl/scenes/TerritoryRunnerScene';
import type { RobotExpression } from './webgl/scenes/CompanionRobot';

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
  const cleanupAttentionBio = initAttentionBio();
  const cursorParticles = new CursorParticles();
  const fieldCanvas = document.getElementById('obsidian-field-canvas') as HTMLCanvasElement | null;
  const obsidianField = fieldCanvas ? new ObsidianSpatialField(fieldCanvas) : null;
  const robotWarning = new RobotWarningOverlay(reducedMotion);
  const micReactive = new MicReactiveController();

  const applyThemeId = (id: StudioThemeId) => {
    const preset = StudioThemeEngine.setTheme(id);
    obsidianField?.setThemePalette(preset.accentRgb, preset.lineRgb);
    document.querySelectorAll<HTMLButtonElement>('[data-studio-theme]').forEach((b) => {
      b.classList.toggle('is-active', b.getAttribute('data-studio-theme') === id);
    });
    return preset;
  };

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
        onRobotTelemetry: (tel: RobotTelemetryInfo) => {
          const el = document.getElementById('robot-telemetry-bar');
          if (!el) return;
          const signY = tel.yawDeg >= 0 ? `+${tel.yawDeg}` : `${tel.yawDeg}`;
          const signP = tel.pitchDeg >= 0 ? `+${tel.pitchDeg}` : `${tel.pitchDeg}`;
          el.textContent = `YAW ${signY}° · PITCH ${signP}° · IMU ${tel.imuDeg.toFixed(1)}° · SONAR ${tel.sonarCm}cm${tel.tracking ? ' · TRACK LOCK' : ''}${tel.sensorFov ? ' · FOV ON' : ''}`;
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
          contactTransmission?.applyMode(mode, true);
          StudioAudio.playDialDetent();
        },
        onTransmissionAction: (action: TerminalPhysicalAction) => {
          contactTransmission?.handlePhysicalAction(action);
        },
        onTransmissionHover: (hover: TerminalHoverInfo | null) => {
          contactTransmission?.updateHoverUi(hover);
        },
        onSceneHydrated: () => {
          exhibitionRef?.syncLazySceneHydration();
        },
        onDeskThemePrompt: (rawPrompt: string) => {
          const preset = StudioThemeEngine.applyPrompt(rawPrompt);
          if (!preset) return null;
          obsidianField?.setThemePalette(preset.accentRgb, preset.lineRgb);
          document.querySelectorAll<HTMLButtonElement>('[data-studio-theme]').forEach((b) => {
            b.classList.toggle('is-active', b.getAttribute('data-studio-theme') === preset.id);
          });
          return preset.label;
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
  let contactTransmission: ContactTransmissionController | null = null;
  let vernierRail: VernierScrollRail | null = null;
  let currentTopStage = 'hero';
  let currentActiveProject: WorkChapterId = 'territory';
  const visitedStations = new Set<string>(['hero']);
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
      visitedStations.add(project);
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
      visitedStations.add(stage);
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

  document.querySelectorAll<HTMLButtonElement>('[data-vault-shader]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-vault-shader') as VaultShaderMode | null;
      if (!mode) return;
      document.querySelectorAll<HTMLButtonElement>('[data-vault-shader]').forEach((b) => {
        const hit = b === btn;
        b.classList.toggle('is-active', hit);
        b.setAttribute('aria-pressed', String(hit));
      });
      engine?.setVaultShaderMode(mode);
      StudioAudio.playDetentClick();
    });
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

  const openResume = () => openResumeModal(openModal);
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

  const openRecruiterBrief = () => openRecruiterBriefModal(openModal, engine);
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
  const perfXrayBtn = document.getElementById('perf-xray-btn');
  const csXrayBtn = document.getElementById('cs-xray-btn');
  const engineXRay = new EngineXRayOverlay(
    () => engine,
    (active) => {
      perfXrayBtn?.classList.toggle('is-active', active);
      perfXrayBtn?.setAttribute('aria-pressed', String(active));
      csXrayBtn?.classList.toggle('is-active', active);
      csXrayBtn?.setAttribute('aria-pressed', String(active));
    }
  );
  perfXrayBtn?.addEventListener('click', () => {
    engineXRay.toggle();
    StudioAudio.playToggleClick();
  });

  const triggerDownloadStudioPass = () => {
    const diag = engine?.getDiagnostics();
    downloadStudioPassPng({
      visitedSections: Array.from(visitedStations),
      activeLens: activeStudioLens,
      fps: diag?.fps ?? 60,
      effectiveTier: diag?.effectiveTier ?? 'high',
    });
  };

  document.getElementById('cs-pass-btn')?.addEventListener('click', () => {
    triggerDownloadStudioPass();
    setCheatsheetOpen(false);
  });
  document.getElementById('contact-studio-pass-btn')?.addEventListener('click', () => {
    triggerDownloadStudioPass();
  });

  const deskTelemetryInterval = window.setInterval(() => {
    if (!engine || document.hidden || currentTopStage !== 'hero') return;
    const d = engine.getDiagnostics();
    engine.setDeskTelemetry({
      fps: d.fps,
      secrets: DiscoveryTracker.getUnlockedIds().length,
      totalSecrets: DiscoveryTracker.getTotalCount(),
      activeStage: currentTopStage.toUpperCase(),
    });
  }, 1200);

  const showcaseOrbit = new ShowcaseOrbitController({
    navigateTo: (id) => nav?.scrollToSection(id, 'smooth'),
    onStateChange: (active) => {
      document.getElementById('cs-showcase-btn')?.classList.toggle('is-active', active);
    },
  });

  document.getElementById('cs-zerog-btn')?.addEventListener('click', () => {
    const on = engine?.toggleDeskZeroG() ?? false;
    document.getElementById('cs-zerog-btn')?.classList.toggle('is-active', on);
    setCheatsheetOpen(false);
  });
  document.getElementById('cs-showcase-btn')?.addEventListener('click', () => {
    setCheatsheetOpen(false);
    showcaseOrbit.toggle();
  });
  document.querySelectorAll<HTMLButtonElement>('[data-studio-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-studio-theme') as StudioThemeId | null;
      if (id) {
        applyThemeId(id);
        StudioAudio.playDetentClick();
      }
    });
  });

  document.getElementById('cs-xray-btn')?.addEventListener('click', () => {
    engineXRay.toggle();
    setCheatsheetOpen(false);
    StudioAudio.playToggleClick();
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
    if (!isTypingInput && !e.ctrlKey && !e.metaKey && e.shiftKey && e.key.toLowerCase() === 'x') {
      e.preventDefault();
      engineXRay.toggle();
      StudioAudio.playToggleClick();
      return;
    }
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

  const terrDvrSlider = document.getElementById('terr-dvr-slider') as HTMLInputElement | null;
  const terrDvrPct = document.getElementById('terr-dvr-pct');
  terrDvrSlider?.addEventListener('input', () => {
    const p = Number(terrDvrSlider.value);
    if (terrDvrPct) terrDvrPct.textContent = `${Math.round(p * 100)}%`;
    const snap = engine?.scrubTerritoryStory(p);
    if (snap) {
      drawTerritoryRadar(snap.routeTrail, snap.runnerWorldPos, Boolean(snap.previewPolygon));
      if (terrLabelEl) {
        terrLabelEl.textContent = snap.previewPolygon ? 'DVR // LOOP CLOSED' : 'DVR // TRAJECTORY SCRUB';
      }
      if (terrAreaEl) {
        const speedMps = (snap.runnerSpeedWorld * 35.0).toFixed(1);
        terrAreaEl.textContent = `${Math.round(snap.loopProgress * 100)}% · ${speedMps} m/s`;
      }
    }
  });

  document.getElementById('terr-reset-btn')?.addEventListener('click', () => {
    if (terrDvrSlider) terrDvrSlider.value = '0';
    if (terrDvrPct) terrDvrPct.textContent = '0%';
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

  let robotTrackActive = false;
  const robotTrackBtn = document.getElementById('robot-track-btn');
  robotTrackBtn?.addEventListener('click', () => {
    robotTrackActive = !robotTrackActive;
    robotTrackBtn.classList.toggle('is-active', robotTrackActive);
    robotTrackBtn.setAttribute('aria-pressed', String(robotTrackActive));
    engine?.setRobotTargetTracking(robotTrackActive);
    StudioAudio.playToggleClick();
  });

  let robotSensorActive = false;
  const robotSensorBtn = document.getElementById('robot-sensor-btn');
  robotSensorBtn?.addEventListener('click', () => {
    robotSensorActive = !robotSensorActive;
    robotSensorBtn.classList.toggle('is-active', robotSensorActive);
    robotSensorBtn.setAttribute('aria-pressed', String(robotSensorActive));
    engine?.setRobotSensorSchematics(robotSensorActive);
    StudioAudio.playToggleClick();
  });

  exhibition.setEmotionKnob(emotionKnob);
  exhibition.recompute(true);

  // AFTER HOURS — Interactive Cats + Official YouTube Music Lounge Player
  const catCanvas = document.getElementById('cat-vibe-canvas') as HTMLCanvasElement | null;
  const catVibe = catCanvas ? new CatVibeCanvas(catCanvas) : null;
  catVibe?.setOnTurntableScratch(() => StudioAudio.playVinylScratch());

  const robotMicBtn = document.getElementById('robot-mic-btn');
  const afterHoursMicBtn = document.getElementById('after-hours-mic-btn');
  const syncMicButtons = (active: boolean, sim: boolean) => {
    if (robotMicBtn) {
      robotMicBtn.classList.toggle('is-active', active);
      robotMicBtn.setAttribute('aria-pressed', String(active));
      robotMicBtn.textContent = active ? (sim ? 'Mic: Pulse' : 'Mic: Live') : 'Mic React';
    }
    if (afterHoursMicBtn) {
      afterHoursMicBtn.classList.toggle('is-active', active);
      afterHoursMicBtn.setAttribute('aria-pressed', String(active));
      afterHoursMicBtn.textContent = active
        ? sim
          ? 'Mic React: Pulse'
          : 'Mic React: Live'
        : 'Mic React: Off';
    }
  };
  micReactive.subscribe((energy, active) => {
    engine?.setRobotMicLevel(active ? energy : 0);
    catVibe?.setExternalBeatEnergy(active ? energy : 0);
  });
  const handleToggleMic = async () => {
    const res = await micReactive.toggle();
    syncMicButtons(res.active, res.simulated);
    StudioAudio.playToggleClick();
  };
  robotMicBtn?.addEventListener('click', () => void handleToggleMic());
  afterHoursMicBtn?.addEventListener('click', () => void handleToggleMic());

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

  contactTransmission = setupContactTransmission({
    getEngine: () => engine,
    getNav: () => nav,
    reducedMotion,
  });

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
  const runWhoQa = (q: string) => {
    const res = answerStudioQuestion(q);
    if (whoQaAnswer) whoQaAnswer.textContent = res.answer;
    if (whoQaCta) {
      whoQaCta.href = `#${res.targetSection}`;
      whoQaCta.textContent = res.ctaLabel;
    }
    if (whoQaReply) whoQaReply.hidden = false;
    StudioAudio.playToggleClick();
  };
  whoQaForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    runWhoQa(whoQaInput?.value || '');
  });
  document.querySelectorAll<HTMLButtonElement>('[data-qa-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = btn.getAttribute('data-qa-preset') || '';
      if (whoQaInput) whoQaInput.value = q;
      runWhoQa(q);
    });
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

  const openSchemaGuardLab = async () => {
    DiscoveryTracker.unlock('territory-explorer');
    openModal('AI AGENT SANDBOX · LLM SCHEMA GUARD & RETRY LAB', '<p style="color:var(--ink-muted)">Initializing Pydantic contract validator...</p>');
    const mod = await import('./ml/schemaGuardLab');
    if (titleEl) titleEl.textContent = 'AI AGENT SANDBOX · LLM SCHEMA GUARD & RETRY LAB';
    if (bodyEl) {
      bodyEl.innerHTML = mod.buildSchemaGuardLabHtml();
      activeModalCleanup = mod.mountSchemaGuardLab(bodyEl);
    }
  };

  const openArchitectureSim = async () => {
    DiscoveryTracker.unlock('territory-explorer');
    openModal('SYSTEM ARCHITECTURE · CHAOS FAULT SIMULATOR', '<p style="color:var(--ink-muted)">Loading distributed service graph...</p>');
    const mod = await import('./features/ArchitectureSimulator');
    if (titleEl) titleEl.textContent = 'SYSTEM ARCHITECTURE · CHAOS FAULT SIMULATOR';
    if (bodyEl) {
      bodyEl.innerHTML = mod.buildArchitectureSimHtml();
      activeModalCleanup = mod.mountArchitectureSimulator(bodyEl);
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
        openSchemaGuardLab: () => {
          void openSchemaGuardLab();
        },
        openArchitectureSim: () => {
          void openArchitectureSim();
        },
        startDirectorTour: () => {
          director.start();
        },
        toggleShowcaseOrbit: () => {
          showcaseOrbit.toggle();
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
        toggleEngineXRay: () => {
          engineXRay.toggle();
          StudioAudio.playToggleClick();
        },
        toggleHeroZeroG: () => {
          nav?.scrollToSection('hero', 'smooth');
          engine?.toggleDeskZeroG();
        },
        setTheme: (id) => {
          applyThemeId(id);
          StudioAudio.playDetentClick();
        },
        downloadStudioPass: () => {
          triggerDownloadStudioPass();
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
  document.getElementById('open-schema-lab-btn')?.addEventListener('click', () => {
    void openSchemaGuardLab();
  });
  document.getElementById('open-arch-sim-btn')?.addEventListener('click', () => {
    void openArchitectureSim();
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
    if (perfInterval !== null) window.clearInterval(perfInterval);
    window.clearInterval(deskTelemetryInterval);
    engineXRay.dispose();
    showcaseOrbit.dispose();
    micReactive.stop();
    cleanupAttentionBio();
    contactTransmission?.dispose();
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
    expChronology?.dispose();
    engine?.dispose();
  });
}

init();
