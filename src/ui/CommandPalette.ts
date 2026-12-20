import { CASE_STUDIES, EXPERIENCE, IDENTITY, TECHNICAL_SKILLS } from '../data/theOtherSideData';
import { CREDENTIALS } from '../data/credentials';

export interface PaletteItem {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  keywords: string;
  run: () => void;
}

export interface CommandPaletteCallbacks {
  navigateSection: (sectionId: string) => void;
  openCaseStudy: (id: 'territory-runner' | '3d-ulpin') => void;
  openResume: () => void;
  openRecruiterBrief: () => void;
  openAntiCheatLab: () => void;
  openNeuralPlayground: () => void;
  openSchemaGuardLab: () => void;
  openArchitectureSim: () => void;
  startDirectorTour: () => void;
  toggleShowcaseOrbit: () => void;
  enterPhotoMode: () => void;
  openTerminal: () => void;
  togglePerfHud: () => void;
  toggleEngineXRay: () => void;
  toggleHeroZeroG: () => void;
  setTheme: (id: 'obsidian' | 'blueprint' | 'phosphor' | 'dojo') => void;
  downloadStudioPass: () => void;
  toggleSynthMode: () => void;
  copyShareViewLink: () => void;
  setLens: (lens: 'all' | 'aiml' | 'spatial') => void;
  togglePlainView: () => void;
  cycleGfxQuality: () => void;
  toggleAudio: () => void;
  replayIntro: () => void;
}

/**
 * Lightweight local search & quick-action palette (Ctrl+K / Cmd+K).
 * Built strictly from verified portfolio metadata; lazy-imported on demand.
 */
export class CommandPalette {
  private readonly items: PaletteItem[];
  private backdrop: HTMLDivElement | null = null;
  private dialog: HTMLDivElement | null = null;
  private input: HTMLInputElement | null = null;
  private listEl: HTMLDivElement | null = null;
  private filtered: PaletteItem[] = [];
  private activeIdx = 0;
  private isOpen = false;
  private previousFocus: HTMLElement | null = null;

  constructor(cb: CommandPaletteCallbacks) {
    this.items = [
      {
        id: 'sec-hero',
        category: 'Section',
        title: "Home · The Builder's Desk",
        subtitle: IDENTITY.heroRole,
        keywords: 'hero home studio workspace ayush arya',
        run: () => cb.navigateSection('hero'),
      },
      {
        id: 'proj-territory',
        category: 'Project',
        title: 'Territory Runner (3D Simulation)',
        subtitle: CASE_STUDIES['territory-runner'].oneLiner,
        keywords: 'territory runner flutter go postgis gps territory conquest',
        run: () => cb.navigateSection('territory'),
      },
      {
        id: 'proj-territory-study',
        category: 'Case Study',
        title: 'Territory Runner · Architecture & Case Study',
        subtitle: 'Read problem statement, Go + PostGIS backend, and anti-cheat stack',
        keywords: 'territory runner case study architecture postgis lightgbm',
        run: () => cb.openCaseStudy('territory-runner'),
      },
      {
        id: 'ml-anticheat',
        category: 'ML Lab',
        title: 'GPS Anti-Cheat ML Intelligence Lab',
        subtitle: 'Evaluated LightGBM trajectory inference vs rule baseline on synthetic splits',
        keywords: 'ml machine learning anti cheat lightgbm pytorch trajectory kinematic',
        run: () => cb.openAntiCheatLab(),
      },
      {
        id: 'ml-neural-playground',
        category: 'ML Lab',
        title: 'Interactive 2D Neural Network Playground',
        subtitle: 'Train a real MLP on XOR, Clusters, or Rings with live weights & BCE loss',
        keywords: 'neural network mlp playground xor backpropagation decision boundary',
        run: () => cb.openNeuralPlayground(),
      },
      {
        id: 'proj-ulpin',
        category: 'Project',
        title: '3D ULPIN Architectural Digital Twin',
        subtitle: CASE_STUDIES['3d-ulpin'].oneLiner,
        keywords: '3d ulpin geospatial threejs fastapi postgis cadastral volumetric',
        run: () => cb.navigateSection('ulpin'),
      },
      {
        id: 'proj-ulpin-study',
        category: 'Case Study',
        title: '3D ULPIN · Architecture & Case Study',
        subtitle: 'Inspect volumetric parcel validation and Gemini Vision structural workflow',
        keywords: 'ulpin case study architecture fastapi gemini',
        run: () => cb.openCaseStudy('3d-ulpin'),
      },
      {
        id: 'proj-robot',
        category: 'Project',
        title: 'Companion Robotics Concept (In Progress)',
        subtitle: 'Interactive OLED companion robot & rotary emotion wheel',
        keywords: 'robot companion robotics oled wheel poke',
        run: () => cb.navigateSection('robot'),
      },
      {
        id: 'act-resume',
        category: 'Action',
        title: 'View Résumé Summary',
        subtitle: 'Experience timeline, education at PIET, and credentials summary',
        keywords: 'resume cv experience education piet',
        run: () => cb.openResume(),
      },
      {
        id: 'act-hiring-brief',
        category: 'Recruiter',
        title: '15-Second Hiring Brief · Engineering Spec Sheet',
        subtitle: 'Scannable verified summary, systems built & one-click team intro',
        keywords: 'recruiter hiring brief spec sheet summary tldr team share copy',
        run: () => cb.openRecruiterBrief(),
      },
      {
        id: 'act-contact',
        category: 'Section',
        title: 'Contact & Social Links',
        subtitle: `${IDENTITY.email} · GitHub · LinkedIn · Discord`,
        keywords: 'contact email github linkedin discord hire',
        run: () => cb.navigateSection('contact'),
      },
      {
        id: 'act-afterhours',
        category: 'Section',
        title: 'After Hours · Music & Animated Cats',
        subtitle: 'YouTube Music playlist & headphone cat duo',
        keywords: 'music after hours playlist cats youtube',
        run: () => cb.navigateSection('after-hours'),
      },
      {
        id: 'act-terminal',
        category: 'Action',
        title: 'Open Studio Terminal',
        subtitle: 'Interactive read-only command shell on the Builder\'s Desk monitor',
        keywords: 'terminal shell cli help whoami projects skills contact monitor',
        run: () => cb.openTerminal(),
      },
      {
        id: 'act-plain',
        category: 'Setting',
        title: 'Toggle Plain View',
        subtitle: 'Switch between 3D spatial viewports and lightweight reading mode',
        keywords: 'plain view accessibility lightweight pause webgl',
        run: () => cb.togglePlainView(),
      },
      {
        id: 'act-gfx',
        category: 'Setting',
        title: 'Cycle 3D Graphics Quality (Auto / Medium / High / Ultra / Low)',
        subtitle: 'Adjust pixel ratio scaling and shadow quality tier',
        keywords: 'graphics quality performance dpr shadows auto medium high ultra low',
        run: () => cb.cycleGfxQuality(),
      },
      {
        id: 'act-director',
        category: 'Experience',
        title: 'Start Guided Director Tour',
        subtitle: 'Optional sequenced tour through Hero, 3D Projects, Music, and Contact',
        keywords: 'director tour walkthrough showcase guide camera',
        run: () => cb.startDirectorTour(),
      },
      {
        id: 'act-photo',
        category: 'Action',
        title: 'Enter Photo Mode (Capture 3D Scene PNG)',
        subtitle: 'Temporarily hide overlays and export a crisp local PNG snapshot',
        keywords: 'photo mode screenshot capture png camera studio',
        run: () => cb.enterPhotoMode(),
      },
      {
        id: 'act-audio',
        category: 'Setting',
        title: 'Toggle Studio Procedural Interaction Audio',
        subtitle: 'Soft Web Audio mechanical clicks and chimes (Default Off)',
        keywords: 'audio sound effects sfx mechanical clicks mute toggle',
        run: () => cb.toggleAudio(),
      },
      {
        id: 'ml-schema-guard',
        category: 'ML Lab',
        title: 'LLM Agent Schema Guard & Retry Lab',
        subtitle: 'Test CampaignBriefV2 strict JSON contract repair & FastAPI dispatch trace',
        keywords: 'llm agent schema guard pydantic json repair fastapi prompt validation',
        run: () => cb.openSchemaGuardLab(),
      },
      {
        id: 'arch-chaos-sim',
        category: 'Systems',
        title: 'System Architecture Chaos Fault Simulator',
        subtitle: 'Inject node failures & watch circuit breakers across Territory, ULPIN & LLM Agent',
        keywords: 'architecture chaos system design simulator postgis go fastapi fault tolerance',
        run: () => cb.openArchitectureSim(),
      },
      {
        id: 'act-zerog',
        category: 'Desk Physics',
        title: "Toggle Hero Builder's Desk Zero-G Field",
        subtitle: 'Float mouse, coffee mug, notebook & Creeper gently in bounded 3D space',
        keywords: 'zerog quake physics float desk hero props',
        run: () => cb.toggleHeroZeroG(),
      },
      {
        id: 'act-showcase',
        category: 'Experience',
        title: 'Start Ambient Showcase Orbit (Screensaver)',
        subtitle: 'Autopilot glide across all 3D exhibitions until pointer or key input',
        keywords: 'showcase screensaver orbit autopilot demo mode',
        run: () => cb.toggleShowcaseOrbit(),
      },
      {
        id: 'theme-obsidian',
        category: 'Theme',
        title: 'Prompt Theme · Obsidian Bronze (Default)',
        subtitle: 'Warm antique bronze accents on deep #08090B obsidian surfaces',
        keywords: 'theme obsidian default bronze dark luxury',
        run: () => cb.setTheme('obsidian'),
      },
      {
        id: 'theme-blueprint',
        category: 'Theme',
        title: 'Prompt Theme · Blueprint CAD Cyan',
        subtitle: 'Morph CSS tokens and spatial torch glyphs into technical cyan',
        keywords: 'theme blueprint cad cyan architectural blue',
        run: () => cb.setTheme('blueprint'),
      },
      {
        id: 'theme-phosphor',
        category: 'Theme',
        title: 'Prompt Theme · Phosphor CRT Green',
        subtitle: 'Matrix / green monochrome terminal palette across UI & spatial field',
        keywords: 'theme phosphor green matrix terminal crt',
        run: () => cb.setTheme('phosphor'),
      },
      {
        id: 'theme-dojo',
        category: 'Theme',
        title: 'Prompt Theme · Cyber Dojo Violet',
        subtitle: 'Electric violet arcade theme paired with ObsidianSpatialField',
        keywords: 'theme dojo violet purple arcade cyber',
        run: () => cb.setTheme('dojo'),
      },
      {
        id: 'act-perf',
        category: 'Diagnostics',
        title: 'Toggle Live WebGL2 Performance Profiler HUD',
        subtitle: 'Display live FPS, frame time, draw calls, triangles & GPU textures',
        keywords: 'perf fps profiler diagnostics gpu draw calls webgl2 telemetry',
        run: () => cb.togglePerfHud(),
      },
      {
        id: 'act-engine-xray',
        category: 'Diagnostics',
        title: 'Toggle Engine Scissor X-Ray Overlay (Shift+X)',
        subtitle: 'Visualize SharedRenderer single-context WebGL2 scissor viewports live',
        keywords: 'xray engine scissor debug webgl2 shared renderer viewports',
        run: () => cb.toggleEngineXRay(),
      },
      {
        id: 'act-studio-pass',
        category: 'Collectible',
        title: 'Download Obsidian Studio Explorer Pass PNG',
        subtitle: 'Export verified session exploration card with secrets, stations & FPS metrics',
        keywords: 'pass badge png download receipt card secrets explorer',
        run: () => cb.downloadStudioPass(),
      },
      {
        id: 'act-synth',
        category: 'Desk Audio',
        title: 'Toggle Mechanical Keyboard Ambient Synth Mode',
        subtitle: 'Play pentatonic Rhodes synth chords live when typing on Hero desk',
        keywords: 'synth music piano keyboard mechanical chords audio hero',
        run: () => cb.toggleSynthMode(),
      },
      {
        id: 'act-share-view',
        category: 'Action',
        title: 'Copy Exact 3D Scene Deep-Link URL',
        subtitle: 'Share URL preserving active project, 3D ULPIN settings & portfolio lens',
        keywords: 'share link deep url copy state 3d ulpin territory',
        run: () => cb.copyShareViewLink(),
      },
      {
        id: 'lens-aiml',
        category: 'Role Lens',
        title: 'Focus Lens · AI/ML Engineering & LLM Pipelines',
        subtitle: 'Highlight PyTorch, LightGBM, FastAPI & 300+ req/day LLM automation work',
        keywords: 'lens ai ml machine learning pytorch llm fastapi',
        run: () => cb.setLens('aiml'),
      },
      {
        id: 'lens-spatial',
        category: 'Role Lens',
        title: 'Focus Lens · Spatial 3D & Systems Engineering',
        subtitle: 'Highlight Three.js, PostGIS, Clipper2, Go & volumetric cadastral twins',
        keywords: 'lens spatial 3d threejs postgis systems go',
        run: () => cb.setLens('spatial'),
      },
      {
        id: 'lens-all',
        category: 'Role Lens',
        title: 'Restore Lens · Full Studio Overview',
        subtitle: 'Show all verified projects, systems & research experience equally',
        keywords: 'lens reset overview all',
        run: () => cb.setLens('all'),
      },
      {
        id: 'act-replay',
        category: 'Action',
        title: 'Replay Opening Creeper Cinematic',
        subtitle: 'Restart the page to watch the opening voxel encounter again',
        keywords: 'replay intro creeper blast animation',
        run: () => cb.replayIntro(),
      },
      ...EXPERIENCE.map((e) => ({
        id: e.id,
        category: 'Experience',
        title: `${e.role} · ${e.organization}`,
        subtitle: `${e.period} · ${e.location}`,
        keywords: `${e.role} ${e.organization} ${e.technologies.join(' ')} experience`,
        run: () => cb.navigateSection('experience'),
      })),
      ...TECHNICAL_SKILLS.map((s) => ({
        id: `skill-${s.group}`,
        category: 'Skills',
        title: s.group,
        subtitle: s.items.join(' · '),
        keywords: `${s.group} ${s.items.join(' ')} skills tech`,
        run: () => cb.navigateSection('experience'),
      })),
      ...CREDENTIALS.map((c) => ({
        id: c.id,
        category: 'Credential',
        title: c.title,
        subtitle: `${c.organization} · ${c.achievement ? `${c.achievement} · ` : ''}${c.issuedAt}`,
        keywords: `${c.title} ${c.organization} ${c.categoryLabel} ${c.achievement ?? ''} certificate`,
        run: () => cb.navigateSection('credentials'),
      })),
    ];
  }

  public open(triggerEl?: HTMLElement | null): void {
    this.ensureDom();
    this.previousFocus = triggerEl ?? (document.activeElement as HTMLElement | null);
    this.isOpen = true;
    this.activeIdx = 0;
    if (this.input) this.input.value = '';
    this.updateResults('');
    if (this.backdrop) {
      this.backdrop.hidden = false;
      requestAnimationFrame(() => this.backdrop?.classList.add('is-open'));
    }
    this.input?.focus({ preventScroll: true });
  }

  public close(restoreFocus = true): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.backdrop?.classList.remove('is-open');
    if (this.backdrop) this.backdrop.hidden = true;
    if (restoreFocus) {
      this.previousFocus?.focus({ preventScroll: true });
      this.previousFocus = null;
    }
  }

  public toggle(triggerEl?: HTMLElement | null): void {
    if (this.isOpen) this.close();
    else this.open(triggerEl);
  }

  private scoreItem(item: PaletteItem, q: string): number {
    if (!q) return 1;
    const t = item.title.toLowerCase();
    const k = `${item.category} ${item.subtitle} ${item.keywords}`.toLowerCase();
    const tokens = q.split(/\s+/).filter(Boolean);
    let score = 0;
    for (const tok of tokens) {
      if (t.startsWith(tok)) score += 6;
      else if (t.includes(tok)) score += 4;
      else if (k.includes(tok)) score += 2;
      else return 0;
    }
    return score;
  }

  private updateResults(rawQuery: string): void {
    if (!this.listEl) return;
    const q = rawQuery.trim().toLowerCase();
    this.filtered = this.items
      .map((item) => ({ item, score: this.scoreItem(item, q) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .map((x) => x.item);

    this.activeIdx = 0;

    if (this.filtered.length === 0) {
      this.listEl.innerHTML = `<div class="cmd-empty">No verified portfolio record matches "${escapeHtml(rawQuery)}".</div>`;
      return;
    }

    this.listEl.innerHTML = this.filtered
      .map(
        (item, i) => `
      <button type="button" class="cmd-item${i === 0 ? ' is-selected' : ''}" role="option" aria-selected="${i === 0}" data-cmd-idx="${i}">
        <span class="cmd-item-cat">${escapeHtml(item.category)}</span>
        <span class="cmd-item-body">
          <strong>${escapeHtml(item.title)}</strong>
          <small>${escapeHtml(item.subtitle)}</small>
        </span>
      </button>`
      )
      .join('');
  }

  private moveSelection(delta: number): void {
    if (!this.listEl || this.filtered.length === 0) return;
    this.activeIdx = (this.activeIdx + delta + this.filtered.length) % this.filtered.length;
    const nodes = this.listEl.querySelectorAll<HTMLElement>('.cmd-item');
    nodes.forEach((n, i) => {
      n.classList.toggle('is-selected', i === this.activeIdx);
      n.setAttribute('aria-selected', String(i === this.activeIdx));
      if (i === this.activeIdx) n.scrollIntoView({ block: 'nearest' });
    });
  }

  private executeSelected(): void {
    const item = this.filtered[this.activeIdx];
    if (!item) return;
    this.close(false);
    item.run();
  }

  private ensureDom(): void {
    if (this.backdrop) return;
    const backdrop = document.createElement('div');
    backdrop.id = 'cmd-palette-backdrop';
    backdrop.className = 'cmd-palette-backdrop';
    backdrop.hidden = true;
    backdrop.innerHTML = `
      <div class="cmd-palette-dialog" role="dialog" aria-modal="true" aria-label="Portfolio Command Palette">
        <div class="cmd-palette-head">
          <input type="search" id="cmd-palette-input" class="cmd-palette-input" placeholder="Search projects, skills, experience, credentials, or actions..." autocomplete="off" aria-label="Search portfolio" />
          <button type="button" class="pill-btn" id="cmd-palette-close">Esc</button>
        </div>
        <div class="cmd-palette-list" id="cmd-palette-list" role="listbox"></div>
      </div>
    `;

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        this.close();
        return;
      }
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-cmd-idx]');
      if (btn) {
        const idx = Number(btn.getAttribute('data-cmd-idx'));
        if (!Number.isNaN(idx)) {
          this.activeIdx = idx;
          this.executeSelected();
        }
      }
    });

    document.body.appendChild(backdrop);
    this.backdrop = backdrop;
    this.dialog = backdrop.querySelector('.cmd-palette-dialog');
    this.input = backdrop.querySelector('#cmd-palette-input');
    this.listEl = backdrop.querySelector('#cmd-palette-list');

    backdrop.querySelector('#cmd-palette-close')?.addEventListener('click', () => this.close());
    this.input?.addEventListener('input', () => this.updateResults(this.input?.value ?? ''));
    this.dialog?.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        this.moveSelection(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.moveSelection(-1);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        this.executeSelected();
      }
    });
  }

  public dispose(): void {
    this.close(false);
    this.backdrop?.remove();
    this.backdrop = null;
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
