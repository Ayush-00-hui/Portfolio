import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CREDENTIALS } from '../../data/credentials';
import { EXPERIENCE, IDENTITY, TECHNICAL_SKILLS } from '../../data/theOtherSideData';
import { DiscoveryTracker } from '../../core/DiscoveryTracker';
import { StudioAudio } from '../../audio/StudioAudio';
import { fitCameraToBounds } from '../core/CameraFraming';
import { ResourceTracker } from '../core/ResourceTracker';
import type { SectionViewportScene, StageId, ViewportContext, WorkChapterId } from '../core/types';

export type DeskInspectTarget =
  | 'monitor'
  | 'keyboard'
  | 'robot'
  | 'creeper'
  | 'headphones'
  | 'notebook'
  | 'pc';

export interface InspectObjectSpec {
  id: DeskInspectTarget;
  label: string;
  category: string;
  summary: string;
  target: [number, number, number];
  distance: number;
  baseYaw: number;
  basePitch: number;
}

export const DESK_INSPECT_SPECS: Record<DeskInspectTarget, InspectObjectSpec> = {
  monitor: {
    id: 'monitor',
    label: 'Curved 21:9 Studio Ultrawide',
    category: 'DISPLAY // INTERACTIVE TERMINAL',
    summary: 'Cycles verified Territory Runner, 3D ULPIN, and Robotics previews alongside the read-only Studio Terminal.',
    target: [-0.18, 0.72, -0.56],
    distance: 1.62,
    baseYaw: 0.14,
    basePitch: 0.14,
  },
  keyboard: {
    id: 'keyboard',
    label: '60% RGB Mechanical Board & Mouse',
    category: 'INPUT // ANIMATED KEYCAPS & RGB',
    summary: 'Custom gasket board with glowing WASD switches, coiled GX16 aviator cable, and stealth RGB gaming mouse.',
    target: [-0.04, 0.04, 0.26],
    distance: 0.92,
    baseYaw: 0.20,
    basePitch: 0.52,
  },
  robot: {
    id: 'robot',
    label: 'Mini Companion Robot',
    category: 'ROBOTICS // DESK EDITION',
    summary: 'Blender-crafted ceramic housing on magnetic dock — toggle the Arcade Switch to watch it hop up and game!',
    target: [-1.22, 0.24, -0.02],
    distance: 0.82,
    baseYaw: 0.42,
    basePitch: 0.26,
  },
  creeper: {
    id: 'creeper',
    label: 'Creeper Collectible',
    category: 'VOXEL // DESK PROP',
    summary: 'Signature Minecraft-inspired figurine on machined plinth with localized pixel-burst click celebration.',
    target: [0.96, 0.24, 0.14],
    distance: 0.78,
    baseYaw: -0.42,
    basePitch: 0.24,
  },
  headphones: {
    id: 'headphones',
    label: 'Over-Ear Studio Cans',
    category: 'AUDIO // AFTER HOURS SHORTCUT',
    summary: 'Anodized Y-yokes and acoustic pads resting on brushed aluminum stand — jumps straight to After Hours.',
    target: [1.56, 0.28, 0.34],
    distance: 0.90,
    baseYaw: -0.52,
    basePitch: 0.28,
  },
  notebook: {
    id: 'notebook',
    label: 'Field Engineering Notebook',
    category: 'NOTES // ARCHITECTURE SKETCHES',
    summary: 'Open archival spread with hand-drawn Territory loop closure & ULPIN kinematics beside titanium pen.',
    target: [-1.28, 0.04, 0.58],
    distance: 0.82,
    baseYaw: 0.34,
    basePitch: 0.54,
  },
  pc: {
    id: 'pc',
    label: 'SFF Mesh Workstation Tower',
    category: 'COMPUTE // LOCAL RENDER RIG',
    summary: 'Perforated anodized aluminum chassis with bronze heatsink fins inspired by the RTX 5070 pipeline.',
    target: [1.72, 0.22, -0.46],
    distance: 1.04,
    baseYaw: -0.58,
    basePitch: 0.28,
  },
};

export interface BuildersDeskOptions {
  reducedMotion?: boolean;
  deferAssets?: boolean;
  onSelectProject?: (chapter: WorkChapterId) => void;
  onPromptExternalLink?: (url: string) => void;
  onOpenResume?: () => void;
  onJumpToSection?: (sectionId: string) => void;
  onReadDiagnostics?: () => string[];
  onThemePrompt?: (prompt: string) => string | null;
}

interface ProjectSlide {
  id: WorkChapterId;
  code: string;
  title: string;
  subtitle: string;
  accentHex: string;
  accentColor: number;
  imageUrl?: string;
  imageEl: HTMLImageElement | null;
  imageLoaded: boolean;
}

interface MiniBurstParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  scale: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

const SLIDES: Omit<ProjectSlide, 'imageEl' | 'imageLoaded'>[] = [
  {
    id: 'territory',
    code: '01 / TERRITORY RUNNER',
    title: 'GPS Territory Conquest',
    subtitle: 'Run · Close the loop · Claim turf',
    accentHex: '#4ade80',
    accentColor: 0x4ade80,
    imageUrl: './assets/territory/tex_map.webp',
  },
  {
    id: 'ulpin',
    code: '02 / 3D ULPIN',
    title: 'Volumetric Architectural Twin',
    subtitle: '2D Parcel -> Multi-storey strata & utilities',
    accentHex: '#b59b75',
    accentColor: 0xb59b75,
    imageUrl: './assets/ulpin/tex_snapshot.webp',
  },
  {
    id: 'robot',
    code: '03 / ROBOTICS CONCEPT',
    title: 'Expressive Companion Robot',
    subtitle: 'OLED emotions · Rotary control · In Progress',
    accentHex: '#ef4444',
    accentColor: 0xef4444,
  },
];

/**
 * Interactive Hero 3D Workspace: "THE BUILDER'S DESK".
 * Replaces abstract monument rings with a Blender-crafted miniature developer desk:
 * beveled walnut tabletop, widescreen monitor cycling real project previews (clickable
 * to jump straight to that chapter), mechanical keyboard with calm RGB glow, sculpted
 * mouse, headphones on stand, warm architect lamp, plus interactive mini Companion Robot
 * and Creeper figurine.
 */
export class BuildersDeskScene implements SectionViewportScene {
  public readonly id: StageId = 'hero';
  public readonly scene = new THREE.Scene();
  public readonly camera = new THREE.PerspectiveCamera(35, 1.25, 0.1, 45);
  public readonly clearColor = 0x0b0c10;
  public readonly clearAlpha = 0;

  private readonly tracker = new ResourceTracker();
  private readonly workspaceRoot = new THREE.Group();
  private readonly deskHolder = new THREE.Group();
  private readonly miniRobotRoot = new THREE.Group();
  private readonly miniCreeperRoot = new THREE.Group();

  private miniCreeperHead: THREE.Object3D | null = null;
  private isCreeperHovered = false;
  private creeperHoverBlend = 0;
  private monitorHitBox: THREE.Object3D | null = null;
  private laptopHitBox: THREE.Object3D | null = null;
  private readonly laptopHitMeshes: THREE.Object3D[] = [];
  private keyboardRgbMat: THREE.MeshStandardMaterial | null = null;
  private mouseRgbMat: THREE.MeshStandardMaterial | null = null;
  private switchLedMat: THREE.MeshStandardMaterial | null = null;
  private headphoneGroup: THREE.Object3D | null = null;
  private readonly hpRestPos = new THREE.Vector3(1.56, 0.272, 0.33);
  private readonly hpRestQuat = new THREE.Quaternion();
  private readonly hpRestScale = new THREE.Vector3(1, 1, 1);
  private readonly hpTargetPos = new THREE.Vector3();
  private readonly hpTargetQuat = new THREE.Quaternion();
  private readonly hpTargetScale = new THREE.Vector3();
  private readonly hpTiltQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, 0, 0));
  private readonly hpTmpCol = new THREE.Color();
  private hpRestCaptured = false;
  private gyroRingOuter: THREE.Object3D | null = null;
  private gyroRingInner: THREE.Object3D | null = null;
  private gyroRotor: THREE.Object3D | null = null;
  private pcFanObj: THREE.Object3D | null = null;
  private gameSwitchPivot: THREE.Object3D | null = null;
  private robotGamepadGroup: THREE.Group | null = null;
  private padThumbL: THREE.Mesh | null = null;
  private padThumbR: THREE.Mesh | null = null;
  private readonly padButtons: Array<{ mesh: THREE.Mesh; baseZ: number; mat: THREE.MeshBasicMaterial; phase: number }> = [];
  private gyroSpinBoost = 0;
  private rgbBurstTimer = 0;
  private coffeeBoostTimer = 0;
  private recentTyped = '';
  private lastTypedMs = 0;
  private fxGlowLight!: THREE.PointLight;
  private hemiLight!: THREE.HemisphereLight;
  private warmKeyLight!: THREE.DirectionalLight;
  private coolRimLight!: THREE.DirectionalLight;
  private lampPoolLight!: THREE.PointLight;
  private assetsStarted = false;
  private rendererRef: THREE.WebGLRenderer | null = null;
  private lastMonitorKey = '';
  private lastLaptopIdleKey = '';
  private shadowFightBgCanvas: HTMLCanvasElement | null = null;
  private lampBulbMat: THREE.MeshStandardMaterial | null = null;
  private lampSwitchObj: THREE.Object3D | null = null;
  private readonly lampMeshes: THREE.Object3D[] = [];
  private readonly keyboardHitMeshes: THREE.Object3D[] = [];
  private readonly mouseHitMeshes: THREE.Object3D[] = [];
  private readonly gameSwitchHitMeshes: THREE.Object3D[] = [];
  private readonly headphoneHitMeshes: THREE.Object3D[] = [];
  private readonly notebookHitMeshes: THREE.Object3D[] = [];
  private readonly pcHitMeshes: THREE.Object3D[] = [];
  private readonly gyroHitMeshes: THREE.Object3D[] = [];
  private readonly coffeeHitMeshes: THREE.Object3D[] = [];
  private readonly keycapEntries: Array<{ mesh: THREE.Mesh; baseY: number; phaseOffset: number; hitTimer: number }> = [];
  private isLampOn = true;
  private lampBlend = 1;
  private isGameMode = false;
  private gameModeBlend = 0;
  private gameSwitchBlend = 0;
  private keyWaveTimer = 0;
  private isZeroG = false;
  private zeroGBlend = 0;
  private readonly zeroGProps: Array<{
    mesh: THREE.Object3D;
    baseY: number;
    baseRotX: number;
    baseRotZ: number;
    phase: number;
  }> = [];

  // Reusable Object Inspection Camera State
  private inspectedTarget: DeskInspectTarget | null = null;
  private inspectBlend = 0;
  private inspectOrbitYaw = 0;
  private inspectOrbitPitch = 0;
  private inspectYawVel = 0;
  private inspectPitchVel = 0;
  private revealFovBase = 33;
  private revealFovLast = -1;
  private musicBeatActive = false;
  private readonly inspectListeners = new Set<(spec: InspectObjectSpec | null) => void>();

  // Lightweight Procedural Coffee Steam Wisps
  private steamMesh!: THREE.InstancedMesh;
  private steamMat!: THREE.MeshBasicMaterial;

  // Dynamic Hand-Drawn Engineering Notebook Spread (3 interactive pages) + Gold Mode Reward
  private readonly notebookCanvas: HTMLCanvasElement;
  private readonly notebookCtx: CanvasRenderingContext2D | null;
  private readonly notebookTex: THREE.CanvasTexture;
  private notebookPageIdx = 0;
  private isGoldMode = false;
  private goldBlend = 0;
  private isSynthMode = false;
  private telemetryState = {
    fps: 60,
    secrets: 0,
    totalSecrets: 5,
    activeStage: 'HERO',
  };

  public setStudioTelemetry(info: Partial<{
    fps: number;
    secrets: number;
    totalSecrets: number;
    activeStage: string;
  }>): void {
    Object.assign(this.telemetryState, info);
  }

  // Monitor Dynamic Screen Texture, Laptop Screen & Studio Terminal State
  private readonly screenCanvas: HTMLCanvasElement;
  private readonly screenCtx: CanvasRenderingContext2D | null;
  private readonly screenTex: THREE.CanvasTexture;
  private readonly laptopCanvas: HTMLCanvasElement;
  private readonly laptopCtx: CanvasRenderingContext2D | null;
  private readonly laptopTex: THREE.CanvasTexture;
  private readonly slides: ProjectSlide[];
  private slideIndex = 0;
  private slideTimer = 0;
  private readonly slideDuration = 4.6;
  private lastScreenDraw = -1;
  private isMonitorHovered = false;
  private terminalActive = false;
  private readonly terminalLines: Array<{ text: string; tone: 'prompt' | 'ivory' | 'green' | 'bronze' | 'muted' }> = [
    { text: 'MIDNIGHT STUDIO // INTERACTIVE SHELL (READ-ONLY)', tone: 'bronze' },
    { text: 'Type "help" to list verified portfolio commands.', tone: 'muted' },
  ];
  private readonly computedBounds = new THREE.Box3(
    new THREE.Vector3(-2.1, -0.52, -1.15),
    new THREE.Vector3(2.1, 1.18, 1.15)
  );
  private viewportAspect = 1.25;
  private readonly viewDir = new THREE.Vector3(2.42, 1.86, 3.35).normalize();
  private readonly fittedBasePos = new THREE.Vector3(2.42, 1.86, 3.35);
  private readonly fittedBaseLook = new THREE.Vector3(0.02, 0.24, -0.04);

  // Mini Companion Robot OLED Face
  private readonly robotOledCanvas: HTMLCanvasElement;
  private readonly robotOledCtx: CanvasRenderingContext2D | null;
  private readonly robotOledTex: THREE.CanvasTexture;
  private robotBlinkTimer = 0;
  private robotExcitedTimer = 0;

  // Mini Creeper Voxel Burst (local click celebration)
  private readonly miniBurstPool: MiniBurstParticle[] = [];
  private miniBurstMesh!: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();

  // Pointer Spring & Camera Scroll Dolly
  private readonly targetPointer = new THREE.Vector2(0, 0);
  private readonly springPos = new THREE.Vector2(0, 0);
  private readonly springVel = new THREE.Vector2(0, 0);
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();

  private revealProgress = 1;
  private scrollMonitorProgress = 0;
  private smoothScrollProgress = 0;
  private reducedMotion = false;
  private isActive = true;
  private disposed = false;
  private localElapsed = 0;

  private readonly monitorFocusPos = new THREE.Vector3(-0.08, 0.88, 1.25);
  private readonly monitorFocusLook = new THREE.Vector3(-0.18, 0.72, -0.56);

  private readonly onSelectProject?: (chapter: WorkChapterId) => void;
  private readonly onPromptExternalLink?: (url: string) => void;
  private readonly onOpenResume?: () => void;
  private readonly onJumpToSection?: (sectionId: string) => void;
  private readonly onReadDiagnostics?: () => string[];
  private readonly onThemePrompt?: (prompt: string) => string | null;

  constructor(options: BuildersDeskOptions = {}) {
    this.reducedMotion =
      options.reducedMotion ??
      (typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    this.onSelectProject = options.onSelectProject;
    this.onPromptExternalLink = options.onPromptExternalLink;
    this.onOpenResume = options.onOpenResume;
    this.onJumpToSection = options.onJumpToSection;
    this.onReadDiagnostics = options.onReadDiagnostics;
    this.onThemePrompt = options.onThemePrompt;

    this.slides = SLIDES.map((s) => ({ ...s, imageEl: null, imageLoaded: false }));
    this.preloadSlideScreenshots();

    this.screenCanvas = document.createElement('canvas');
    this.screenCanvas.width = 960;
    this.screenCanvas.height = 405;
    this.screenCtx = this.screenCanvas.getContext('2d');
    this.screenCtx?.scale(0.75, 0.75);
    this.screenTex = this.tracker.trackTexture(new THREE.CanvasTexture(this.screenCanvas));
    this.screenTex.flipY = false;
    this.screenTex.colorSpace = THREE.SRGBColorSpace;
    this.screenTex.anisotropy = 2;

    this.laptopCanvas = document.createElement('canvas');
    this.laptopCanvas.width = 480;
    this.laptopCanvas.height = 300;
    this.laptopCtx = this.laptopCanvas.getContext('2d');
    this.laptopCtx?.scale(0.75, 0.75);
    this.laptopTex = this.tracker.trackTexture(new THREE.CanvasTexture(this.laptopCanvas));
    this.laptopTex.flipY = false;
    this.laptopTex.colorSpace = THREE.SRGBColorSpace;
    this.laptopTex.anisotropy = 2;

    this.notebookCanvas = document.createElement('canvas');
    this.notebookCanvas.width = 512;
    this.notebookCanvas.height = 360;
    this.notebookCtx = this.notebookCanvas.getContext('2d');
    this.notebookTex = this.tracker.trackTexture(new THREE.CanvasTexture(this.notebookCanvas));
    this.notebookTex.flipY = false;
    this.notebookTex.colorSpace = THREE.SRGBColorSpace;
    this.notebookTex.anisotropy = 2;
    this.drawNotebookPage();

    this.robotOledCanvas = document.createElement('canvas');
    this.robotOledCanvas.width = 256;
    this.robotOledCanvas.height = 160;
    this.robotOledCtx = this.robotOledCanvas.getContext('2d');
    this.robotOledTex = this.tracker.trackTexture(new THREE.CanvasTexture(this.robotOledCanvas));
    this.robotOledTex.colorSpace = THREE.SRGBColorSpace;

    this.scene.add(this.workspaceRoot);
    this.workspaceRoot.add(this.deskHolder, this.miniRobotRoot, this.miniCreeperRoot);

    this.setupLighting();
    this.buildMiniBurstInstanced();
    this.buildCoffeeSteamInstanced();
    if (!options.deferAssets) {
      this.ensureAssetsLoaded();
    }

    this.drawMonitorScreen(0, 0);
    this.drawLaptopScreen(0);
    this.drawMiniRobotOled(0, false, false);
    this.applyCameraPose(0);
  }

  public init(ctx: ViewportContext): void {
    this.rendererRef = ctx.renderer;
    this.reducedMotion = ctx.reducedMotion;
    if (ctx.envTexture) {
      this.scene.environment = ctx.envTexture;
      this.scene.environmentIntensity = 0.55;
    }
    this.applyCameraPose(0);
  }

  public ensureAssetsLoaded(): void {
    if (this.assetsStarted || this.disposed) return;
    this.assetsStarted = true;
    this.loadAssets();
  }

  public resize(_width: number, _height: number, _dpr: number, aspect: number): void {
    const safeAspect = Math.max(0.25, aspect);
    this.viewportAspect = safeAspect;
    this.camera.aspect = safeAspect;
    this.revealFovBase = safeAspect < 0.75 ? 40 : safeAspect < 1.0 ? 36 : 33;
    this.camera.fov = this.revealFovBase;
    this.revealFovLast = this.revealFovBase;
    this.camera.updateProjectionMatrix();
    this.recomputeFittedPose();
    this.applyCameraPose(this.localElapsed);
  }

  private recomputeBoundsAndFit(): void {
    const box = new THREE.Box3();
    let hasMesh = false;
    for (const root of [this.deskHolder, this.miniRobotRoot, this.miniCreeperRoot]) {
      if (root.children.length > 0) {
        box.expandByObject(root);
        hasMesh = true;
      }
    }
    if (hasMesh && !box.isEmpty()) {
      this.computedBounds.copy(box);
    }
    this.recomputeFittedPose();
  }

  private recomputeFittedPose(): void {
    const padding = this.viewportAspect < 0.8 ? 1.02 : this.viewportAspect < 1.1 ? 0.92 : 0.78;
    const tempCam = this.camera.clone();
    const fit = fitCameraToBounds(tempCam, this.computedBounds, this.viewportAspect, {
      padding,
      viewDirection: this.viewDir,
      targetYOffsetRatio: this.viewportAspect < 0.8 ? 0.04 : 0.015,
    });
    this.fittedBasePos.copy(fit.position);
    this.fittedBaseLook.copy(fit.target);
  }

  public isTerminalActive(): boolean {
    return this.terminalActive;
  }

  public setTerminalMode(enabled: boolean): void {
    if (this.terminalActive === enabled) return;
    this.terminalActive = enabled;
    this.lastScreenDraw = -1;
    if (enabled) {
      this.keyWaveTimer = Math.max(this.keyWaveTimer, 0.55);
    }
    this.drawMonitorScreen(this.slideTimer / this.slideDuration, this.localElapsed);
    this.drawLaptopScreen(this.localElapsed);
  }

  public syncProjectSlide(project: WorkChapterId): void {
    const idx = this.slides.findIndex((s) => s.id === project);
    if (idx < 0 || idx === this.slideIndex) return;
    this.slideIndex = idx;
    this.slideTimer = 0;
    this.lastScreenDraw = -1;
    this.drawMonitorScreen(0, this.localElapsed);
  }

  public triggerHappyCelebration(): void {
    this.robotExcitedTimer = Math.max(this.robotExcitedTimer, 2.4);
    this.rgbBurstTimer = Math.max(this.rgbBurstTimer, 1.4);
  }

  public getTerminalBuffer(): readonly { text: string; tone: string }[] {
    return this.terminalLines;
  }

  public runTerminalCommand(rawInput: string): {
    outputLines: string[];
    action?: 'clear' | 'exit';
  } {
    const cmd = rawInput.trim().toLowerCase().split(/\s+/)[0] || '';
    if (!cmd) return { outputLines: [] };

    if (cmd === 'clear') {
      this.terminalLines.length = 0;
      this.terminalLines.push(
        { text: 'MIDNIGHT STUDIO // INTERACTIVE SHELL (READ-ONLY)', tone: 'bronze' },
        { text: 'Buffer cleared. Type "help" for commands.', tone: 'muted' }
      );
      this.terminalActive = true;
      this.lastScreenDraw = -1;
      this.keyWaveTimer = 0.45;
      this.drawMonitorScreen(this.slideTimer / this.slideDuration, this.localElapsed);
      return { outputLines: [], action: 'clear' };
    }

    if (cmd === 'exit') {
      this.setTerminalMode(false);
      return { outputLines: ['Returning to project monitor slideshow.'], action: 'exit' };
    }

    this.terminalActive = true;
    this.terminalLines.push({ text: `> ${cmd}`, tone: 'green' });
    this.keyWaveTimer = 0.9;

    const pushOut = (lines: string[], tone: 'ivory' | 'bronze' | 'muted' = 'ivory') => {
      for (const l of lines) this.terminalLines.push({ text: l, tone });
      while (this.terminalLines.length > 18) this.terminalLines.shift();
      this.lastScreenDraw = -1;
      this.drawMonitorScreen(this.slideTimer / this.slideDuration, this.localElapsed);
      return lines;
    };

    switch (cmd) {
      case 'help':
        return {
          outputLines: pushOut(
            [
              'Commands: help | whoami | projects | skills | resume | stats',
              '          experience | credentials | contact | inspect <item>',
              '          lamp | synth | quake | theme <obsidian|blueprint|phosphor|dojo> | clear | exit',
            ],
            'bronze'
          ),
        };
      case 'whoami':
        return {
          outputLines: pushOut([
            `${IDENTITY.name} — ${IDENTITY.heroRole}`,
            `${IDENTITY.whoMeta} · B.Tech CSE (AI & ML) at PIET`,
            'Building spatial apps, ML systems & automation pipelines.',
          ]),
        };
      case 'projects':
        return {
          outputLines: pushOut([
            '01. Territory Runner — Flutter + Go + PostGIS GPS turf conquest',
            '02. 3D ULPIN — Volumetric 3D cadastral building twin (Three.js)',
            '03. Companion Robotics Concept — In Progress (10 OLED states)',
          ]),
        };
      case 'skills':
        return {
          outputLines: pushOut(
            TECHNICAL_SKILLS.slice(0, 4).map((g) => `${g.group}: ${g.items.slice(0, 4).join(', ')}`)
          ),
        };
      case 'experience':
        return {
          outputLines: pushOut(
            EXPERIENCE.map((e) => `${e.period} · ${e.role} @ ${e.organization}`)
          ),
        };
      case 'credentials':
        return {
          outputLines: pushOut(
            CREDENTIALS.map((c) => `${c.title}${c.achievement ? ` (${c.achievement})` : ''} — ${c.organization}`)
          ),
        };
      case 'contact':
        return {
          outputLines: pushOut([
            `Email: ${IDENTITY.email}`,
            `GitHub: ${IDENTITY.github}`,
            `LinkedIn: ${IDENTITY.linkedin}`,
          ]),
        };
      case 'resume':
        this.onOpenResume?.();
        return {
          outputLines: pushOut(['Opening Verified Résumé modal...'], 'bronze'),
        };
      case 'inspect': {
        const arg = rawInput.trim().toLowerCase().split(/\s+/)[1] as DeskInspectTarget | undefined;
        if (!arg || !(arg in DESK_INSPECT_SPECS)) {
          return {
            outputLines: pushOut(
              ['Usage: inspect monitor|keyboard|robot|creeper|headphones|notebook|pc'],
              'muted'
            ),
          };
        }
        this.inspectObject(arg);
        const spec = DESK_INSPECT_SPECS[arg];
        return {
          outputLines: pushOut([`Inspecting: ${spec.label} (${spec.category})`], 'bronze'),
        };
      }
      case 'stats': {
        const diag = this.onReadDiagnostics?.() ?? ['Renderer diagnostics active in HUD.'];
        return { outputLines: pushOut(diag, 'bronze') };
      }
      case 'discoveries': {
        const items = DiscoveryTracker.getStatusList();
        return {
          outputLines: pushOut(
            items.map((d) => `[${d.unlocked ? 'UNLOCKED' : 'LOCKED  '}] ${d.title} — ${d.hint}`),
            'bronze'
          ),
        };
      }
      case 'coffee':
        return {
          outputLines: pushOut(['Brewing dark roast at -1.68x · Keep scrolling.'], 'muted'),
        };
      case 'synth': {
        const on = this.toggleSynthMode();
        DiscoveryTracker.unlock('midnight-engineer');
        return {
          outputLines: pushOut(
            [
              on
                ? 'Ambient Mechanical Synth ENGAGED · Type on Hero to play pentatonic chords.'
                : 'Ambient Mechanical Synth OFF · Standard tactile key switches restored.',
            ],
            on ? 'bronze' : 'muted'
          ),
        };
      }
      case 'lamp':
        this.isLampOn = !this.isLampOn;
        DiscoveryTracker.unlock('torchbearer');
        StudioAudio.playToggleClick(-0.5);
        return {
          outputLines: pushOut([`Architect Lamp turned ${this.isLampOn ? 'ON' : 'OFF (full dark)'}.`], 'bronze'),
        };
      case 'gold':
        if (!DiscoveryTracker.isAllUnlocked()) {
          return {
            outputLines: pushOut(
              [`Master Key locked (${DiscoveryTracker.getUnlockedIds().length}/${DiscoveryTracker.getTotalCount()} secrets). Unlock all secrets to activate Midnight Gold.`],
              'muted'
            ),
          };
        }
        this.isGoldMode = !this.isGoldMode;
        this.triggerGoldConfetti();
        StudioAudio.playConfirm();
        return {
          outputLines: pushOut([`Midnight Gold Master Preset ${this.isGoldMode ? 'ENGAGED' : 'OFF'}.`], 'bronze'),
        };
      case 'play':
      case 'game':
        this.isGameMode = !this.isGameMode;
        this.lastScreenDraw = -1;
        this.keyWaveTimer = 1.4;
        this.rgbBurstTimer = 1.4;
        StudioAudio.playSwitchThrow();
        return {
          outputLines: pushOut([`Arcade Bot Mode ${this.isGameMode ? 'ENGAGED' : 'DISENGAGED'}.`], 'bronze'),
        };
      case 'quake':
      case 'zerog': {
        const on = this.toggleZeroG();
        DiscoveryTracker.unlock('midnight-engineer');
        return {
          outputLines: pushOut(
            [
              on
                ? 'ZERO-G FIELD ENGAGED · Desk props drifting inside bounded spring envelope.'
                : 'GRAVITY RESTORED · Desk props settled cleanly back to rest datum.',
            ],
            on ? 'bronze' : 'muted'
          ),
        };
      }
      case 'theme': {
        const arg = rawInput.trim().slice(cmd.length).trim();
        const applied = this.onThemePrompt?.(arg);
        if (!applied) {
          return {
            outputLines: pushOut(
              ['Usage: theme obsidian | blueprint | phosphor | dojo'],
              'muted'
            ),
          };
        }
        return {
          outputLines: pushOut([`STUDIO THEME SWITCHED -> ${applied.toUpperCase()}`], 'bronze'),
        };
      }
      case 'ping':
        return {
          outputLines: pushOut(['PONG · MIDNIGHT STUDIO KERNEL READY (READ-ONLY SHELL).'], 'bronze'),
        };
      default:
        return {
          outputLines: pushOut([`Unknown command "${cmd}". Try "help".`], 'muted'),
        };
    }
  }

  public toggleSynthMode(enabled?: boolean): boolean {
    this.isSynthMode = enabled ?? !this.isSynthMode;
    this.lastScreenDraw = -1;
    this.rgbBurstTimer = 1.4;
    if (this.isSynthMode) {
      StudioAudio.playSynthNote(4, 0);
    } else {
      StudioAudio.playToggleClick(0);
    }
    return this.isSynthMode;
  }

  public isSynthModeEnabled(): boolean {
    return this.isSynthMode;
  }

  public inspectObject(target: DeskInspectTarget | null): InspectObjectSpec | null {
    this.inspectedTarget = target;
    if (target) {
      const spec = DESK_INSPECT_SPECS[target];
      this.inspectOrbitYaw = spec.baseYaw;
      this.inspectOrbitPitch = spec.basePitch;
      DiscoveryTracker.unlock('midnight-engineer');
      StudioAudio.playToggleClick();
      for (const cb of this.inspectListeners) cb(spec);
      return spec;
    }
    for (const cb of this.inspectListeners) cb(null);
    return null;
  }

  public getInspectedObject(): InspectObjectSpec | null {
    return this.inspectedTarget ? DESK_INSPECT_SPECS[this.inspectedTarget] : null;
  }

  public orbitInspection(dx: number, dy: number): void {
    if (!this.inspectedTarget) return;
    const dYaw = -dx * 0.008;
    const dPitch = dy * 0.006;
    this.inspectOrbitYaw = THREE.MathUtils.clamp(this.inspectOrbitYaw + dYaw, -1.65, 1.65);
    this.inspectOrbitPitch = THREE.MathUtils.clamp(this.inspectOrbitPitch + dPitch, 0.06, 1.05);
    this.inspectYawVel = THREE.MathUtils.clamp(dYaw * 24, -3.2, 3.2);
    this.inspectPitchVel = THREE.MathUtils.clamp(dPitch * 24, -2.2, 2.2);
  }

  public setMusicBeatPlaying(playing: boolean): void {
    this.musicBeatActive = playing;
  }

  public subscribeInspect(cb: (spec: InspectObjectSpec | null) => void): () => void {
    this.inspectListeners.add(cb);
    return () => this.inspectListeners.delete(cb);
  }

  public setActive(active: boolean): void {
    this.isActive = active;
    if (!active) {
      this.targetPointer.set(0, 0);
      this.isCreeperHovered = false;
      if (this.steamMesh) this.steamMesh.count = 0;
      if (this.inspectedTarget) {
        this.inspectObject(null);
      }
    }
  }

  public setPointer(nx: number, ny: number): void {
    if (!this.isActive || this.reducedMotion) return;
    this.targetPointer.set(
      THREE.MathUtils.clamp(nx, -1, 1),
      THREE.MathUtils.clamp(ny, -1, 1)
    );
  }

  public setRevealProgress(t: number): void {
    this.revealProgress = THREE.MathUtils.clamp(t, 0, 1);
  }

  /** Called when visitor scrolls from Hero toward Selected Work for subtle monitor focus. */
  public setScrollTransitionProgress(t: number): void {
    this.scrollMonitorProgress = THREE.MathUtils.clamp(t, 0, 1);
  }

  /** Raycasts pointer click inside `#hero-artwork-viewport` for monitor/figurine interaction. */
  public handleClick(nx: number, ny: number): WorkChapterId | null {
    if (!this.isActive) return null;
    this.pointerNdc.set(nx, ny);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    if (this.monitorHitBox && this.raycaster.intersectObject(this.monitorHitBox, true).length > 0) {
      const target = this.slides[this.slideIndex].id;
      this.onSelectProject?.(target);
      return target;
    }

    if (this.gameSwitchHitMeshes.length > 0 && this.raycaster.intersectObjects(this.gameSwitchHitMeshes, true).length > 0) {
      this.isGameMode = !this.isGameMode;
      this.terminalActive = false;
      this.lastScreenDraw = -1;
      this.keyWaveTimer = 1.4;
      this.rgbBurstTimer = 1.4;
      DiscoveryTracker.unlock('midnight-engineer');
      StudioAudio.playSwitchThrow();
      if (this.isGameMode) {
        StudioAudio.playRobotChirp(true);
      }
      return null;
    }

    if (
      (this.laptopHitBox && this.raycaster.intersectObject(this.laptopHitBox, true).length > 0) ||
      (this.laptopHitMeshes.length > 0 &&
        this.raycaster.intersectObjects(this.laptopHitMeshes, true).length > 0)
    ) {
      StudioAudio.playKeyTap();
      this.onPromptExternalLink?.('https://github.com/Ayush-00-hui');
      return null;
    }

    if (this.miniCreeperRoot.children.length > 0 && this.raycaster.intersectObject(this.miniCreeperRoot, true).length > 0) {
      this.spawnMiniCreeperBurst();
      StudioAudio.playVoxelPop();
      return null;
    }

    if (this.miniRobotRoot.children.length > 0 && this.raycaster.intersectObject(this.miniRobotRoot, true).length > 0) {
      this.robotExcitedTimer = 1.6;
      StudioAudio.playRobotChirp(true);
      return null;
    }

    if (this.lampMeshes.length > 0 && this.raycaster.intersectObjects(this.lampMeshes, true).length > 0) {
      this.isLampOn = !this.isLampOn;
      DiscoveryTracker.unlock('torchbearer');
      StudioAudio.playToggleClick();
      return null;
    }

    const pan = THREE.MathUtils.clamp(nx * 0.72, -0.82, 0.82);

    if (this.mouseHitMeshes.length > 0 && this.raycaster.intersectObjects(this.mouseHitMeshes, true).length > 0) {
      this.rgbBurstTimer = 2.0;
      StudioAudio.playKeyTap(pan);
      return null;
    }

    if (this.gyroHitMeshes.length > 0 && this.raycaster.intersectObjects(this.gyroHitMeshes, true).length > 0) {
      this.gyroSpinBoost = 5.4;
      StudioAudio.playToggleClick(pan);
      return null;
    }

    if (this.coffeeHitMeshes.length > 0 && this.raycaster.intersectObjects(this.coffeeHitMeshes, true).length > 0) {
      this.coffeeBoostTimer = 3.4;
      this.lastScreenDraw = -1;
      DiscoveryTracker.unlock('midnight-engineer');
      StudioAudio.playConfirm(pan);
      return null;
    }

    if (this.keyboardHitMeshes.length > 0 && this.raycaster.intersectObjects(this.keyboardHitMeshes, true).length > 0) {
      this.keyWaveTimer = 1.8;
      this.rgbBurstTimer = 1.6;
      StudioAudio.playKeyTap(pan);
      return null;
    }

    if (this.headphoneHitMeshes.length > 0 && this.raycaster.intersectObjects(this.headphoneHitMeshes, true).length > 0) {
      DiscoveryTracker.unlock('midnight-engineer');
      StudioAudio.playToggleClick(pan);
      this.onJumpToSection?.('after-hours');
      return null;
    }

    if (this.notebookHitMeshes.length > 0 && this.raycaster.intersectObjects(this.notebookHitMeshes, true).length > 0) {
      this.notebookPageIdx = (this.notebookPageIdx + 1) % 3;
      this.drawNotebookPage();
      StudioAudio.playToggleClick(pan);
      this.inspectObject('notebook');
      return null;
    }

    if (this.pcHitMeshes.length > 0 && this.raycaster.intersectObjects(this.pcHitMeshes, true).length > 0) {
      StudioAudio.playConfirm(pan);
      this.inspectObject('pc');
      return null;
    }

    return null;
  }

  public setCreeperHovered(hovered: boolean): void {
    this.isCreeperHovered = hovered;
  }

  /** Identifies whether the pointer hovers the mini Creeper, mini Robot, or desk hardware. */
  public getHoverTarget(nx: number, ny: number): 'creeper' | 'robot' | 'interactive' | null {
    if (!this.isActive) {
      this.isCreeperHovered = false;
      this.isMonitorHovered = false;
      return null;
    }
    this.pointerNdc.set(nx, ny);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const hitMon = Boolean(
      this.monitorHitBox && this.raycaster.intersectObject(this.monitorHitBox, true).length > 0
    );
    this.isMonitorHovered = hitMon;

    if (
      this.miniCreeperRoot.children.length > 0 &&
      this.raycaster.intersectObject(this.miniCreeperRoot, true).length > 0
    ) {
      this.isCreeperHovered = true;
      return 'creeper';
    }
    this.isCreeperHovered = false;
    if (
      this.miniRobotRoot.children.length > 0 &&
      this.raycaster.intersectObject(this.miniRobotRoot, true).length > 0
    ) {
      return 'robot';
    }
    if (hitMon) return 'interactive';
    const hardware: THREE.Object3D[] = [
      ...(this.laptopHitBox ? [this.laptopHitBox] : []),
      ...this.laptopHitMeshes,
      ...this.gameSwitchHitMeshes,
      ...this.lampMeshes,
      ...this.keyboardHitMeshes,
      ...this.mouseHitMeshes,
      ...this.headphoneHitMeshes,
      ...this.notebookHitMeshes,
      ...this.pcHitMeshes,
      ...this.gyroHitMeshes,
      ...this.coffeeHitMeshes,
    ];
    return hardware.length > 0 && this.raycaster.intersectObjects(hardware, true).length > 0
      ? 'interactive'
      : null;
  }

  /** Returns true when cursor hovers clickable monitor, lamp, keyboard, or desk figurines. */
  public checkHover(nx: number, ny: number): boolean {
    return this.getHoverTarget(nx, ny) !== null;
  }

  private preloadSlideScreenshots(): void {
    for (const s of this.slides) {
      if (!s.imageUrl) continue;
      const img = new Image();
      img.onload = () => {
        if (!this.disposed) {
          s.imageEl = img;
          s.imageLoaded = true;
          this.lastScreenDraw = -1;
        }
      };
      img.src = s.imageUrl;
    }
  }

  private setupLighting(): void {
    this.hemiLight = new THREE.HemisphereLight(0xedeae2, 0x16181f, 0.92);
    this.warmKeyLight = new THREE.DirectionalLight(0xffe9ca, 1.45);
    this.warmKeyLight.position.set(1.4, 4.4, 2.5);
    this.warmKeyLight.castShadow = true;
    this.warmKeyLight.shadow.mapSize.set(512, 512);
    this.warmKeyLight.shadow.camera.near = 0.5;
    this.warmKeyLight.shadow.camera.far = 11;
    this.warmKeyLight.shadow.camera.left = -2.3;
    this.warmKeyLight.shadow.camera.right = 2.3;
    this.warmKeyLight.shadow.camera.top = 2.2;
    this.warmKeyLight.shadow.camera.bottom = -1.8;
    this.warmKeyLight.shadow.bias = -0.0005;
    this.warmKeyLight.shadow.normalBias = 0.02;

    this.coolRimLight = new THREE.DirectionalLight(0xc2d8f2, 0.85);
    this.coolRimLight.position.set(3.4, 2.2, -2.8);

    // Warm industrial desk lamp pool over left desk corner, notebook & mug
    this.lampPoolLight = new THREE.PointLight(0xffcb84, 1.85, 3.8, 1.6);
    this.lampPoolLight.position.set(-1.32, 0.68, 0.04);

    // Unified dynamic workspace light (handles RGB glow, screen bounce & purple gaming wash cleanly)
    this.fxGlowLight = new THREE.PointLight(0x4ade80, 0.82, 4.8, 1.5);
    this.fxGlowLight.position.set(0.08, 0.86, 0.14);

    this.scene.add(
      this.hemiLight,
      this.warmKeyLight,
      this.coolRimLight,
      this.lampPoolLight,
      this.fxGlowLight
    );
  }

  private buildCoffeeSteamInstanced(): void {
    const geo = this.tracker.trackGeometry(new THREE.PlaneGeometry(0.036, 0.036));
    this.steamMat = this.tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0xe8e6e0,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.steamMesh = new THREE.InstancedMesh(geo, this.steamMat, 14);
    this.steamMesh.count = 0;
    this.steamMesh.frustumCulled = false;
    this.workspaceRoot.add(this.steamMesh);
  }

  private buildMiniBurstInstanced(): void {
    const geo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.045, 0.045, 0.045));
    const mat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.08 })
    );
    this.miniBurstMesh = new THREE.InstancedMesh(geo, mat, 24);
    this.miniBurstMesh.count = 0;
    this.miniBurstMesh.frustumCulled = false;
    this.workspaceRoot.add(this.miniBurstMesh);
  }

  private spawnMiniCreeperBurst(): void {
    const palette = [0x4ade80, 0x2f855a, 0x86efac, 0xd8d2c5];
    const origin = new THREE.Vector3(0.96, 0.24, 0.10);
    for (let i = 0; i < 16; i++) {
      if (this.miniBurstPool.length >= 24) break;
      const a = (i / 16) * Math.PI * 2 + Math.random() * 0.35;
      const spd = 0.65 + Math.random() * 0.8;
      this.miniBurstPool.push({
        pos: origin.clone(),
        vel: new THREE.Vector3(Math.cos(a) * spd, 1.1 + Math.random() * 1.1, Math.sin(a) * spd),
        rot: new THREE.Euler(Math.random() * 3, Math.random() * 3, 0),
        scale: 0.65 + Math.random() * 0.5,
        life: 0,
        maxLife: 0.72 + Math.random() * 0.25,
        color: new THREE.Color(palette[i % palette.length]),
      });
    }
  }

  private loadAssets(): void {
    const loader = new GLTFLoader();
    const texLoader = new THREE.TextureLoader();

    // Blender 5.3 Cycles GPU baked 1024x1024 soft contact ambient occlusion decal
    texLoader.load('./assets/desk_contact_ao.webp', (aoTex) => {
      if (this.disposed) {
        aoTex.dispose();
        return;
      }
      this.tracker.trackTexture(aoTex);
      aoTex.anisotropy = 4;
      const aoGeo = this.tracker.trackGeometry(new THREE.PlaneGeometry(4.12, 2.18));
      aoGeo.rotateX(-Math.PI / 2);
      const aoMat = this.tracker.trackMaterial(
        new THREE.MeshBasicMaterial({
          map: aoTex,
          color: 0xffffff,
          blending: THREE.MultiplyBlending,
          transparent: true,
          opacity: 0.46,
          depthWrite: false,
        })
      );
      const aoMesh = new THREE.Mesh(aoGeo, aoMat);
      aoMesh.position.y = 0.0014;
      aoMesh.renderOrder = 2;
      this.deskHolder.add(aoMesh);
    });

    // 1. Handcrafted Blender Desk (cache-busted so returning visitors always get updated GLB geometry)
    loader.load('./models/builders_desk.glb?v=20261213-2', (gltf) => {
      if (this.disposed) return;
      gltf.scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const n = obj.name.toLowerCase();
        if (n.includes('monitorscreen')) {
          this.monitorHitBox = obj;
          const scrMat = this.tracker.trackMaterial(
            new THREE.MeshBasicMaterial({
              map: this.screenTex,
              toneMapped: false,
            })
          );
          obj.material = scrMat;
          return;
        }
        if (n.includes('laptopscreenpanel')) {
          this.laptopHitBox = obj;
          const lapMat = this.tracker.trackMaterial(
            new THREE.MeshBasicMaterial({
              map: this.laptopTex,
              toneMapped: false,
            })
          );
          obj.material = lapMat;
          return;
        }

        const isFlatSurface =
          n.includes('tabletop') ||
          n.includes('deskmat') ||
          n.includes('deskriser') ||
          n.includes('chargingpad') ||
          n.includes('plinth') ||
          n.includes('coffeecoaster');
        const isPrimarySilhouette =
          n.includes('monitorchassis') ||
          n.includes('monitorarm') ||
          n.includes('laptopbase') ||
          n.includes('laptoplid') ||
          n.includes('workstationpc') ||
          n.includes('headphonecup') ||
          n.includes('headphoneband') ||
          n.includes('lampshade');
        obj.castShadow = isPrimarySilhouette;
        obj.receiveShadow = isFlatSurface;

        if (n.startsWith('lamp')) {
          this.lampMeshes.push(obj);
          if (n.includes('switch')) {
            this.lampSwitchObj = obj;
          }
        }
        if (n.includes('keyboard')) {
          this.keyboardHitMeshes.push(obj);
        }
        if (n.startsWith('mouse')) {
          this.mouseHitMeshes.push(obj);
          this.zeroGProps.push({
            mesh: obj,
            baseY: obj.position.y,
            baseRotX: obj.rotation.x,
            baseRotZ: obj.rotation.z,
            phase: 0.7,
          });
        }
        if (n.startsWith('gameswitch')) {
          this.gameSwitchHitMeshes.push(obj);
        }
        if (n.startsWith('laptop')) {
          this.laptopHitMeshes.push(obj);
        }
        if (n.includes('headphone')) {
          this.headphoneHitMeshes.push(obj);
        }
        if (n.includes('notebook') || n.includes('pen') || n.includes('architectscale')) {
          this.notebookHitMeshes.push(obj);
          if (obj instanceof THREE.Mesh) {
            this.zeroGProps.push({
              mesh: obj,
              baseY: obj.position.y,
              baseRotX: obj.rotation.x,
              baseRotZ: obj.rotation.z,
              phase: 1.9,
            });
          }
        }
        if (n.includes('workstationpc')) {
          this.pcHitMeshes.push(obj);
          if (n.includes('fan') && !n.includes('ring')) {
            this.pcFanObj = obj;
          }
        }
        if (n.startsWith('gyro')) {
          this.gyroHitMeshes.push(obj);
          if (n.includes('ringouter')) this.gyroRingOuter = obj;
          else if (n.includes('ringinner')) this.gyroRingInner = obj;
          else if (n.includes('rotor')) this.gyroRotor = obj;
        }
        if (n.startsWith('coffee')) {
          this.coffeeHitMeshes.push(obj);
          if (obj instanceof THREE.Mesh) {
            this.zeroGProps.push({
              mesh: obj,
              baseY: obj.position.y,
              baseRotX: obj.rotation.x,
              baseRotZ: obj.rotation.z,
              phase: 3.1,
            });
          }
        }
        if (n.startsWith('keytype_') && obj instanceof THREE.Mesh) {
          const idxMatch = n.match(/keytype_(\d+)/);
          const idxNum = idxMatch ? Number(idxMatch[1]) : this.keycapEntries.length;
          this.keycapEntries.push({
            mesh: obj,
            baseY: obj.position.y,
            phaseOffset: idxNum * 1.63,
            hitTimer: 0,
          });
        }

        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial) {
            if (m.map) {
              m.map.anisotropy = 2;
              m.map.needsUpdate = true;
            }
            if (m.name.includes('KeyboardRGB')) {
              this.keyboardRgbMat = m;
            } else if (m.name.includes('MouseRGBMat')) {
              this.mouseRgbMat = m;
            } else if (m.name.includes('GameSwitchLEDMat')) {
              this.switchLedMat = m;
            } else if (m.name.includes('LampBulb')) {
              this.lampBulbMat = m;
            } else if (m.name.includes('NotebookSpreadMat')) {
              m.map = this.notebookTex;
              m.needsUpdate = true;
            } else if (m.name.includes('SmokedGlass')) {
              m.transparent = true;
              m.opacity = 0.42;
              m.roughness = 0.08;
              m.depthWrite = false;
            }
          }
        }
      });
      const hp = gltf.scene.getObjectByName('HeadphonesGroup');
      if (hp) {
        this.headphoneGroup = hp;
        this.hpRestPos.copy(hp.position);
        this.hpRestQuat.copy(hp.quaternion);
        this.hpRestScale.copy(hp.scale);
        this.hpRestCaptured = true;
      }
      const gsp = gltf.scene.getObjectByName('GameSwitchLeverPivot');
      if (gsp) this.gameSwitchPivot = gsp;

      // Generous invisible raycast volumes so Lamp & Arcade Switch click effortlessly on first try
      const invMat = this.tracker.trackMaterial(new THREE.MeshBasicMaterial({ visible: false }));
      const lampHitBox = new THREE.Mesh(
        this.tracker.trackGeometry(new THREE.BoxGeometry(0.62, 0.88, 0.52)),
        invMat
      );
      lampHitBox.position.set(-1.52, 0.44, -0.06);
      this.deskHolder.add(lampHitBox);
      this.lampMeshes.push(lampHitBox);

      const switchHitBox = new THREE.Mesh(
        this.tracker.trackGeometry(new THREE.BoxGeometry(0.42, 0.28, 0.42)),
        invMat
      );
      switchHitBox.position.set(1.62, 0.09, 0.76);
      this.deskHolder.add(switchHitBox);
      this.gameSwitchHitMeshes.push(switchHitBox);

      const laptopVolumeHit = new THREE.Mesh(
        this.tracker.trackGeometry(new THREE.BoxGeometry(0.66, 0.48, 0.56)),
        invMat
      );
      laptopVolumeHit.position.set(1.05, 0.24, -0.44);
      this.deskHolder.add(laptopVolumeHit);
      this.laptopHitMeshes.push(laptopVolumeHit);

      const coffeeVolumeHit = new THREE.Mesh(
        this.tracker.trackGeometry(new THREE.CylinderGeometry(0.16, 0.16, 0.28, 12)),
        invMat
      );
      coffeeVolumeHit.position.set(-1.68, 0.12, 0.26);
      this.deskHolder.add(coffeeVolumeHit);
      this.coffeeHitMeshes.push(coffeeVolumeHit);

      this.tracker.trackObject(gltf.scene);
      this.deskHolder.add(gltf.scene);
      this.recomputeBoundsAndFit();
      void this.rendererRef?.compileAsync?.(this.scene, this.camera);
    });

    // 2. Miniature Companion Robot on futuristic magnetic dock pad (+ handheld mini Gamepad for Arcade mode!)
    loader.load('./models/companion_robot.glb', (gltf) => {
      if (this.disposed) return;
      gltf.scene.traverse((child) => {
        if (child.name.startsWith('Internal_')) {
          child.visible = false;
          return;
        }
        if (!(child instanceof THREE.Mesh)) return;
        child.castShadow = true;
        child.receiveShadow = false;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial) {
            if (m.metalness > 0.45) {
              m.roughness = Math.min(m.roughness, 0.28);
            } else {
              m.roughness = Math.max(0.32, m.roughness);
            }
          }
        }
      });
      const oledPlane = new THREE.Mesh(
        this.tracker.trackGeometry(new THREE.PlaneGeometry(0.74, 0.44)),
        this.tracker.trackMaterial(new THREE.MeshBasicMaterial({ map: this.robotOledTex }))
      );
      oledPlane.position.set(0, 0.82, 0.506);

      // Sleek handheld gamepad with clickable A/B/X/Y buttons + articulated clicking thumbs
      const padGroup = new THREE.Group();
      const padMat = this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({ color: 0x161224, roughness: 0.28, metalness: 0.72 })
      );
      const padBody = new THREE.Mesh(
        this.tracker.trackGeometry(new THREE.BoxGeometry(0.60, 0.24, 0.12)),
        padMat
      );
      const stickMat = this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({ color: 0xc084fc, roughness: 0.25, metalness: 0.65, emissive: 0x7e22ce, emissiveIntensity: 0.45 })
      );
      const stickL = new THREE.Mesh(
        this.tracker.trackGeometry(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 14)),
        stickMat
      );
      stickL.rotation.x = Math.PI / 2;
      stickL.position.set(-0.17, 0.02, 0.07);
      const dpadCross = new THREE.Mesh(
        this.tracker.trackGeometry(new THREE.BoxGeometry(0.11, 0.04, 0.04)),
        stickMat
      );
      dpadCross.position.set(-0.17, -0.04, 0.065);

      padGroup.add(padBody, stickL, dpadCross);

      const btnOffsets: Array<[number, number, number]> = [
        [0.14, 0.05, 0.075],
        [0.21, 0.0, 0.075],
        [0.14, -0.05, 0.075],
        [0.07, 0.0, 0.075],
      ];
      btnOffsets.forEach(([bx, by, bz], idx) => {
        const bMat = this.tracker.trackMaterial(new THREE.MeshBasicMaterial({ color: 0xc084fc }));
        const bMesh = new THREE.Mesh(
          this.tracker.trackGeometry(new THREE.CylinderGeometry(0.028, 0.028, 0.036, 12)),
          bMat
        );
        bMesh.rotation.x = Math.PI / 2;
        bMesh.position.set(bx, by, bz);
        padGroup.add(bMesh);
        this.padButtons.push({ mesh: bMesh, baseZ: bz, mat: bMat, phase: idx * 1.45 });
      });

      const thumbMat = this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({ color: 0xe8e6e0, roughness: 0.3, metalness: 0.2 })
      );
      const tGeo = this.tracker.trackGeometry(new THREE.SphereGeometry(0.055, 12, 10));
      const tL = new THREE.Mesh(tGeo, thumbMat);
      tL.position.set(-0.17, 0.03, 0.145);
      const tR = new THREE.Mesh(tGeo, thumbMat);
      tR.position.set(0.15, 0.02, 0.145);
      this.padThumbL = tL;
      this.padThumbR = tR;
      padGroup.add(tL, tR);

      padGroup.position.set(0, 0.44, 0.72);
      padGroup.rotation.x = -0.36;
      padGroup.scale.setScalar(0.0001);
      this.robotGamepadGroup = padGroup;

      this.tracker.trackObject(gltf.scene);
      this.miniRobotRoot.add(gltf.scene, oledPlane, padGroup);
      this.miniRobotRoot.position.set(-1.22, 0.006, -0.02);
      this.miniRobotRoot.rotation.y = 0.46;
      this.miniRobotRoot.scale.setScalar(0.32);
      this.recomputeBoundsAndFit();
    });

    // 3. Miniature Creeper Figurine on machined basalt display plinth
    loader.load('./models/creeper.glb', (gltf) => {
      if (this.disposed) return;
      gltf.scene.traverse((child) => {
        if (child.name === 'HeadPivot') this.miniCreeperHead = child;
        if (!(child instanceof THREE.Mesh)) return;
        child.castShadow = true;
        child.receiveShadow = false;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial && m.map) {
            m.map.magFilter = THREE.NearestFilter;
            m.map.minFilter = THREE.NearestFilter;
            m.map.generateMipmaps = false;
            m.map.needsUpdate = true;
          }
        }
      });
      this.tracker.trackObject(gltf.scene);
      this.miniCreeperRoot.add(gltf.scene);
      this.miniCreeperRoot.position.set(0.96, 0.007, 0.14);
      this.miniCreeperRoot.rotation.y = -0.48;
      this.miniCreeperRoot.scale.setScalar(0.24);
      this.recomputeBoundsAndFit();
    });
  }

  private drawLaptopScreen(t: number): void {
    const ctx = this.laptopCtx;
    if (!ctx) return;

    const W = 640;
    const H = 400;

    if (this.isGameMode || this.gameModeBlend > 0.35) {
      // Gaming Mode Overdrive Deck (runs live purple spectrum, controller mash log & bot telemetry)
      ctx.fillStyle = '#090612';
      ctx.fillRect(0, 0, W, H);

      const glow = ctx.createRadialGradient(W * 0.5, 40, 20, W * 0.5, 190, 320);
      glow.addColorStop(0, 'rgba(168, 85, 247, 0.22)');
      glow.addColorStop(1, 'rgba(9, 6, 18, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      // Top Purple Overdrive Bar
      ctx.fillStyle = '#140C24';
      ctx.fillRect(0, 0, W, 44);
      ctx.fillStyle = '#7E22CE';
      ctx.fillRect(0, 44, W, 1.5);

      ctx.fillStyle = '#C084FC';
      ctx.beginPath();
      ctx.arc(24, 22, 5.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '700 14px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#F3E8FF';
      ctx.textAlign = 'left';
      ctx.fillText('VIOLET OVERDRIVE // GAME DECK', 40, 27);

      ctx.font = '600 12px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#C084FC';
      ctx.textAlign = 'right';
      ctx.fillText('LIVE · 240 FPS', W - 24, 27);
      ctx.textAlign = 'left';

      // Left Panel: Live Button-Mashing Grid + Rig Stats
      ctx.fillStyle = '#120C20';
      ctx.strokeStyle = '#581C87';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(24, 62, 286, 178, 8);
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 12px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#D8B4FE';
      ctx.fillText('CONTROLLER // RAPID INPUTS', 40, 86);

      const keys = ['X', 'Y', 'A', 'B', 'LB', 'RB'];
      keys.forEach((k, idx) => {
        const kx = 40 + (idx % 3) * 86;
        const ky = 104 + Math.floor(idx / 3) * 56;
        const active = Math.sin(t * 15 + idx * 1.9) > 0.15;
        ctx.fillStyle = active ? '#9333EA' : '#1E1433';
        ctx.strokeStyle = active ? '#E9D5FF' : '#4C1D95';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(kx, ky + (active ? 2 : 0), 72, 40, 6);
        ctx.fill();
        ctx.stroke();
        ctx.font = '700 15px "IBM Plex Mono", monospace';
        ctx.fillStyle = active ? '#FFFFFF' : '#A855F7';
        ctx.textAlign = 'center';
        ctx.fillText(k, kx + 36, ky + 26 + (active ? 2 : 0));
      });
      ctx.textAlign = 'left';

      // Right Panel: Companion Bot Sync Status
      ctx.fillStyle = '#120C20';
      ctx.strokeStyle = '#581C87';
      ctx.beginPath();
      ctx.roundRect(330, 62, 286, 178, 8);
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 12px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#D8B4FE';
      ctx.fillText('COMPANION BOT // TELEMETRY', 346, 86);

      const rows = [
        ['HEADSET', 'EQUIPPED (BT-ANC)', '#C084FC'],
        ['TARGET', 'ULTRAWIDE DISPLAY', '#E9D5FF'],
        ['FOCUS', 'SERIOUS // LOCKED', '#F472B6'],
        ['VIBE', 'PURPLE RGB SWEEP', '#A855F7'],
      ];
      rows.forEach(([label, val, col], idx) => {
        const ry = 116 + idx * 32;
        ctx.font = '600 11px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#8B7BA8';
        ctx.fillText(label, 346, ry);
        ctx.fillStyle = col;
        ctx.textAlign = 'right';
        ctx.fillText(val, 598, ry);
        ctx.textAlign = 'left';
      });

      // Bottom Equalizer Waveform (28 animated purple visualizer bars)
      ctx.fillStyle = '#120C20';
      ctx.strokeStyle = '#581C87';
      ctx.beginPath();
      ctx.roundRect(24, 254, W - 48, 94, 8);
      ctx.fill();
      ctx.stroke();

      const bars = 26;
      for (let b = 0; b < bars; b++) {
        const bh = 16 + Math.abs(Math.sin(t * 7.5 + b * 0.55) * Math.cos(t * 3.1 - b * 0.3)) * 58;
        const bx = 42 + b * 21.5;
        const gradBar = ctx.createLinearGradient(0, 336 - bh, 0, 336);
        gradBar.addColorStop(0, '#E9D5FF');
        gradBar.addColorStop(0.45, '#A855F7');
        gradBar.addColorStop(1, '#581C87');
        ctx.fillStyle = gradBar;
        ctx.fillRect(bx, 336 - bh, 14, bh);
      }

      ctx.fillStyle = '#140C24';
      ctx.fillRect(0, H - 38, W, 38);
      ctx.font = '600 12px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#C084FC';
      ctx.textAlign = 'center';
      ctx.fillText('CLICK LAPTOP -> OPEN GITHUB.COM/AYUSH-00-HUI ->', W * 0.5, H - 14);
      ctx.textAlign = 'left';

      this.laptopTex.needsUpdate = true;
      return;
    }

    if (this.terminalActive) {
      // Mirrored Studio Shell telemetry on secondary 3D laptop display
      ctx.fillStyle = '#090B0E';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#12151B';
      ctx.fillRect(0, 0, W, 38);
      ctx.fillStyle = '#B59B75';
      ctx.fillRect(0, 38, W, 1);

      ctx.fillStyle = '#4ADE80';
      ctx.beginPath();
      ctx.arc(20, 19, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 13px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#E8E6E0';
      ctx.textAlign = 'left';
      ctx.fillText('SHELL MIRROR // LIVE BUFFER', 34, 24);
      ctx.fillStyle = '#858990';
      ctx.textAlign = 'right';
      ctx.fillText(`KEY WAVE ${this.keyWaveTimer > 0 ? 'ACTIVE' : 'READY'}`, W - 20, 24);
      ctx.textAlign = 'left';

      const tail = this.terminalLines.slice(-7);
      let ty = 74;
      ctx.font = '500 13px "IBM Plex Mono", monospace';
      for (const entry of tail) {
        ctx.fillStyle =
          entry.tone === 'green'
            ? '#4ADE80'
            : entry.tone === 'bronze'
              ? '#C49A62'
              : entry.tone === 'muted'
                ? '#858990'
                : '#E8E6E0';
        ctx.fillText(entry.text.slice(0, 52), 24, ty);
        ty += 38;
      }

      const blink = Math.floor(t * 2.4) % 2 === 0;
      ctx.fillStyle = '#4ADE80';
      ctx.fillText('>_', 24, H - 24);
      if (blink) {
        ctx.fillStyle = '#E8E6E0';
        ctx.fillRect(46, H - 36, 9, 15);
      }

      this.laptopTex.needsUpdate = true;
      return;
    }

    // GitHub Dark Mode Profile UI (@Ayush-00-hui)
    ctx.fillStyle = '#0D1117';
    ctx.fillRect(0, 0, W, H);

    // Top browser / GitHub navbar
    ctx.fillStyle = '#161B22';
    ctx.fillRect(0, 0, W, 42);
    ctx.fillStyle = '#30363D';
    ctx.fillRect(0, 42, W, 1);

    // Octocat-style profile mark + URL bar
    ctx.fillStyle = '#F0F6FC';
    ctx.beginPath();
    ctx.arc(24, 21, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0D1117';
    ctx.beginPath();
    ctx.arc(21, 20, 2.2, 0, Math.PI * 2);
    ctx.arc(27, 20, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0D1117';
    ctx.strokeStyle = '#30363D';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(44, 9, 360, 24, 6);
    ctx.fill();
    ctx.stroke();

    ctx.font = '600 13px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#E6EDF3';
    ctx.textAlign = 'left';
    ctx.fillText('github.com/Ayush-00-hui', 56, 26);

    // Live status pill top-right
    ctx.fillStyle = this.isGameMode ? 'rgba(74, 222, 128, 0.16)' : 'rgba(181, 155, 117, 0.14)';
    ctx.beginPath();
    ctx.roundRect(W - 178, 10, 160, 22, 11);
    ctx.fill();
    ctx.fillStyle = this.isGameMode ? '#4ADE80' : '#C49A62';
    ctx.beginPath();
    ctx.arc(W - 164, 21, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '600 11px "IBM Plex Mono", monospace';
    ctx.fillText(this.isGameMode ? 'DUEL // BOT SYNC' : 'OPEN GITHUB ->', W - 154, 25);

    // Left Profile Column
    ctx.fillStyle = '#161B22';
    ctx.strokeStyle = '#B59B75';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(92, 110, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 28px "Syne", sans-serif';
    ctx.fillStyle = '#E8E6E0';
    ctx.textAlign = 'center';
    ctx.fillText('AA', 92, 120);

    ctx.textAlign = 'left';
    ctx.font = '700 20px "Syne", sans-serif';
    ctx.fillStyle = '#F0F6FC';
    ctx.fillText('Ayush Arya', 28, 182);

    ctx.font = '500 14px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#8B949E';
    ctx.fillText('@Ayush-00-hui', 28, 204);

    ctx.font = '500 12px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#C9D1D9';
    ctx.fillText('AI/ML · Systems', 28, 234);
    ctx.fillText('Geospatial & Robotics', 28, 252);
    ctx.fillStyle = '#8B949E';
    ctx.fillText('Delhi, India', 28, 278);

    // Contribution Heatmap (lower-left compact grid)
    const greens = ['#161B22', '#0E4429', '#006D32', '#26A641', '#39D353'];
    for (let c = 0; c < 13; c++) {
      for (let r = 0; r < 5; r++) {
        const wave = Math.sin(c * 0.7 + r * 1.1 + t * 2.2);
        const level = wave > 0.55 ? 4 : wave > 0.1 ? 3 : wave > -0.35 ? 2 : 1;
        ctx.fillStyle = greens[level];
        ctx.fillRect(28 + c * 11, 296 + r * 11, 8, 8);
      }
    }

    // Right Column: Pinned Verified Repositories
    ctx.font = '600 12px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#8B949E';
    ctx.fillText('PINNED REPOSITORIES', 214, 72);

    const pinned = [
      {
        name: 'Territory-Runner',
        desc: 'GPS Loop Capture · Anti-Cheat ML',
        lang: 'TypeScript',
        dot: '#3178C6',
      },
      {
        name: '3D-ULPIN',
        desc: '3D Parcel Twin · Geospatial Viewer',
        lang: 'Three.js',
        dot: '#4ADE80',
      },
      {
        name: 'Portfolio',
        desc: 'Midnight Studio · Blender + WebGL',
        lang: 'WebGL',
        dot: '#B59B75',
      },
    ];

    pinned.forEach((repo, idx) => {
      const y = 84 + idx * 86;
      ctx.fillStyle = '#161B22';
      ctx.strokeStyle = '#30363D';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(214, y, 398, 74, 8);
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 16px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#58A6FF';
      ctx.fillText(repo.name, 232, y + 27);

      ctx.font = '500 13px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#8B949E';
      ctx.fillText(repo.desc, 232, y + 51);

      ctx.fillStyle = repo.dot;
      ctx.beginPath();
      ctx.arc(522, y + 24, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '500 12px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#C9D1D9';
      ctx.fillText(repo.lang, 534, y + 28);
    });

    // Bottom prompt CTA + Live Studio Telemetry readout
    ctx.fillStyle = '#161B22';
    ctx.fillRect(0, H - 40, W, 40);
    ctx.fillStyle = '#30363D';
    ctx.fillRect(0, H - 40, W, 1);
    ctx.fillStyle = '#4ADE80';
    ctx.beginPath();
    ctx.arc(20, H - 20, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '600 12px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#C49A62';
    ctx.textAlign = 'left';
    ctx.fillText(
      `TEL // ${this.telemetryState.fps} FPS · SECRETS ${this.telemetryState.secrets}/${this.telemetryState.totalSecrets} · ${this.isLampOn ? 'LAMP ON' : 'DARK'}${this.isSynthMode ? ' · SYNTH' : ''}`,
      32,
      H - 16
    );
    ctx.fillStyle = '#58A6FF';
    ctx.textAlign = 'right';
    ctx.fillText('GITHUB ↗', W - 20, H - 16);
    ctx.textAlign = 'left';

    this.laptopTex.needsUpdate = true;
  }

  private drawShadowFighter(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    facing: 1 | -1,
    pose: {
      crouch: number;
      lunge: number;
      torsoLean: number;
      armAngle: number;
      kickLift: number;
      headbandWave: number;
      bladeGlow: string;
    },
    isGhost = false
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing, 1);

    const bodyCol = isGhost ? 'rgba(5, 6, 8, 0.35)' : '#050608';
    const rimCol = isGhost ? 'rgba(245, 158, 11, 0.25)' : 'rgba(232, 230, 224, 0.38)';
    const hipY = -72 + pose.crouch * 22;
    const shoulderY = hipY - 58;
    const torsoX = pose.torsoLean * 26;

    // Headband ribbons blowing dynamically in wind
    ctx.strokeStyle = bodyCol;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(torsoX - 6, shoulderY - 22);
    ctx.quadraticCurveTo(
      torsoX - 38,
      shoulderY - 26 + pose.headbandWave * 12,
      torsoX - 68,
      shoulderY - 14 - pose.headbandWave * 10
    );
    ctx.stroke();

    // Back leg
    ctx.strokeStyle = bodyCol;
    ctx.lineWidth = 17;
    ctx.beginPath();
    ctx.moveTo(-4, hipY);
    ctx.lineTo(-26 - pose.lunge * 14, hipY + 34);
    ctx.lineTo(-34 - pose.lunge * 18, 0);
    ctx.stroke();

    // Front leg or high kick
    ctx.beginPath();
    ctx.moveTo(6, hipY);
    if (pose.kickLift > 0.15) {
      const kx = 54 + pose.kickLift * 36;
      const ky = hipY - pose.kickLift * 54;
      ctx.lineTo(kx * 0.55, hipY - pose.kickLift * 20);
      ctx.lineTo(kx, ky);
    } else {
      ctx.lineTo(28 + pose.lunge * 18, hipY + 32);
      ctx.lineTo(36 + pose.lunge * 22, 0);
    }
    ctx.stroke();

    // Torso
    ctx.lineWidth = 24;
    ctx.beginPath();
    ctx.moveTo(0, hipY + 4);
    ctx.lineTo(torsoX, shoulderY);
    ctx.stroke();

    // Crisp rim accent along chest & shoulder so silhouette pops against twilight sun
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(10, hipY - 4);
    ctx.lineTo(torsoX + 10, shoulderY);
    ctx.stroke();

    // Head
    ctx.fillStyle = bodyCol;
    ctx.beginPath();
    ctx.arc(torsoX + 4, shoulderY - 18, 17, 0, Math.PI * 2);
    ctx.fill();

    // Fierce glowing eye slit
    if (!isGhost) {
      ctx.fillStyle = pose.bladeGlow;
      ctx.beginPath();
      ctx.ellipse(torsoX + 14, shoulderY - 19, 4.5, 1.8, -0.15, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sword Arm + Katana Blade
    const shX = torsoX + 6;
    const shY = shoulderY + 6;
    const handX = shX + Math.cos(pose.armAngle) * 44;
    const handY = shY + Math.sin(pose.armAngle) * 44;

    ctx.strokeStyle = bodyCol;
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // Katana handle & curved gleaming edge
    const bladeAng = pose.armAngle - 0.35;
    const tipX = handX + Math.cos(bladeAng) * 84;
    const tipY = handY + Math.sin(bladeAng) * 84;
    ctx.strokeStyle = '#050608';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    ctx.strokeStyle = pose.bladeGlow;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(handX + Math.cos(bladeAng) * 14, handY + Math.sin(bladeAng) * 14);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    ctx.restore();
  }

  private getShadowFightBg(): HTMLCanvasElement {
    if (this.shadowFightBgCanvas) return this.shadowFightBgCanvas;
    const W = 1280;
    const H = 540;
    const floorY = 442;
    const bg = document.createElement('canvas');
    bg.width = 960;
    bg.height = 405;
    const ctx = bg.getContext('2d');
    if (!ctx) return bg;
    ctx.scale(0.75, 0.75);

    const sky = ctx.createLinearGradient(0, 0, 0, floorY);
    sky.addColorStop(0, '#07080C');
    sky.addColorStop(0.45, '#1B1118');
    sky.addColorStop(0.78, '#6B2118');
    sky.addColorStop(1, '#C2591B');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, floorY);

    const sunGrad = ctx.createRadialGradient(W * 0.5, 295, 18, W * 0.5, 295, 210);
    sunGrad.addColorStop(0, 'rgba(254, 240, 138, 0.92)');
    sunGrad.addColorStop(0.35, 'rgba(245, 158, 11, 0.58)');
    sunGrad.addColorStop(0.75, 'rgba(194, 65, 12, 0.18)');
    sunGrad.addColorStop(1, 'rgba(194, 65, 12, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(W * 0.5, 295, 210, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(10, 11, 16, 0.72)';
    ctx.fillRect(90, 270, 14, floorY - 270);
    ctx.fillRect(140, 230, 10, floorY - 230);
    ctx.fillRect(W - 140, 240, 12, floorY - 240);
    ctx.fillRect(W - 95, 280, 10, floorY - 280);

    ctx.fillStyle = 'rgba(8, 9, 13, 0.82)';
    ctx.fillRect(W * 0.5 - 170, 228, 340, 18);
    ctx.fillRect(W * 0.5 - 140, 260, 280, 12);
    ctx.fillRect(W * 0.5 - 118, 228, 22, floorY - 228);
    ctx.fillRect(W * 0.5 + 96, 228, 22, floorY - 228);

    const floorGrad = ctx.createLinearGradient(0, floorY, 0, H);
    floorGrad.addColorStop(0, '#1C110E');
    floorGrad.addColorStop(1, '#060709');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, floorY, W, H - floorY);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
    ctx.fillRect(0, floorY, W, 2);

    this.shadowFightBgCanvas = bg;
    return bg;
  }

  private drawArcadeGameOnMonitor(t: number, activeSlide: ProjectSlide): void {
    const ctx = this.screenCtx;
    if (!ctx) return;

    const W = 1280;
    const H = 540;
    const floorY = 442;

    // 1. Cached Twilight Shadow Fight Dojo Backdrop (zero per-frame gradient allocations)
    ctx.drawImage(this.getShadowFightBg(), 0, 0, W, H);

    // 2. Combat Choreography Loop (4.0s cinematic martial-arts exchange)
    const cycle = t % 4.0;
    const breath = Math.sin(t * 4.5);
    let shadowX = W * 0.5 - 140;
    let shadowY = floorY;
    let roninX = W * 0.5 + 140;
    let roninY = floorY;
    let sArm = -0.35;
    let rArm = -0.6;
    let sKick = 0;
    let rKick = 0;
    let sLean = 0.25;
    let rLean = 0.2;
    let combo = 1;
    let clashX = 0;
    let clashY = 0;
    let clashIntensity = 0;

    if (cycle < 1.0) {
      // Phase 1: Circling guard stance
      shadowX = W * 0.5 - 145 + Math.sin(cycle * Math.PI) * 38;
      roninX = W * 0.5 + 145 - Math.sin(cycle * Math.PI) * 30;
      sArm = -0.45 + breath * 0.08;
      rArm = -0.55 - breath * 0.08;
    } else if (cycle < 1.7) {
      // Phase 2: Shadow Katana Dash + Parry Sparks
      const p = (cycle - 1.0) / 0.7;
      shadowX = W * 0.5 - 125 + Math.sin(p * Math.PI) * 95;
      roninX = W * 0.5 + 115;
      sLean = 0.68;
      sArm = -1.25 + p * 2.1;
      rArm = -1.05;
      clashX = (shadowX + roninX) * 0.5 + 10;
      clashY = floorY - 108;
      clashIntensity = Math.sin(p * Math.PI);
      combo = 2;
    } else if (cycle < 2.6) {
      // Phase 3: Ronin Spinning High Kick Counter
      const p = (cycle - 1.7) / 0.9;
      shadowX = W * 0.5 - 135;
      roninX = W * 0.5 + 110 - Math.sin(p * Math.PI) * 75;
      rKick = Math.sin(p * Math.PI);
      rLean = -0.2;
      sLean = -0.3;
      combo = 2;
    } else if (cycle < 3.45) {
      // Phase 4: Airborne Shadow Strike Crit!
      const p = (cycle - 2.6) / 0.85;
      shadowX = W * 0.5 - 120 + p * 185;
      shadowY = floorY - Math.sin(p * Math.PI) * 86;
      roninX = W * 0.5 + 110 + Math.max(0, p - 0.4) * 55;
      sLean = 0.75;
      sArm = -1.5 + p * 2.5;
      rLean = -0.35;
      clashX = roninX - 18;
      clashY = shadowY - 96;
      clashIntensity = p > 0.35 && p < 0.75 ? 1 : 0;
      combo = 4;
    } else {
      // Phase 5: Crisp recovery
      const p = (cycle - 3.45) / 0.55;
      shadowX = W * 0.5 + 40 - p * 180;
      roninX = W * 0.5 + 135;
      combo = 1;
    }

    // Trailing shadow afterimage during aerial Shadow Strike
    if (cycle >= 2.6 && cycle < 3.45) {
      this.drawShadowFighter(
        ctx,
        shadowX - 42,
        shadowY + 12,
        1,
        {
          crouch: 0.15,
          lunge: 0.55,
          torsoLean: sLean,
          armAngle: sArm - 0.3,
          kickLift: 0,
          headbandWave: Math.sin(t * 9),
          bladeGlow: '#C084FC',
        },
        true
      );
    }

    // Draw Shadow (Ayush Bot) Left Fighter & Ronin Right Fighter
    this.drawShadowFighter(ctx, shadowX, shadowY, 1, {
      crouch: 0.2 + Math.max(0, breath * 0.05),
      lunge: cycle >= 1.0 && cycle < 1.7 ? 0.65 : 0.25,
      torsoLean: sLean,
      armAngle: sArm,
      kickLift: sKick,
      headbandWave: Math.sin(t * 7.2),
      bladeGlow: '#C084FC',
    });

    this.drawShadowFighter(ctx, roninX, roninY, -1, {
      crouch: 0.22 - Math.max(0, breath * 0.05),
      lunge: 0.28,
      torsoLean: rLean,
      armAngle: rArm,
      kickLift: rKick,
      headbandWave: Math.cos(t * 6.5),
      bladeGlow: '#F87171',
    });

    // Sweeping Slash Crescent Arc & Collision Spark Burst
    if (clashIntensity > 0.08) {
      ctx.save();
      ctx.strokeStyle = cycle >= 2.6 ? 'rgba(192, 132, 252, 0.9)' : 'rgba(245, 158, 11, 0.85)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(shadowX + 34, shadowY - 96, 86, -1.1, 0.65);
      ctx.stroke();

      for (let s = 0; s < 12; s++) {
        const ang = (s / 12) * Math.PI * 2 + t * 8;
        const rad = 18 + (1 - clashIntensity * 0.4) * 58;
        ctx.strokeStyle = s % 2 === 0 ? '#FEF08A' : '#C084FC';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(clashX + Math.cos(ang) * 8, clashY + Math.sin(ang) * 8);
        ctx.lineTo(clashX + Math.cos(ang) * rad, clashY + Math.sin(ang) * rad);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Shadow Fight HUD (Health Bars, Timer, Combo)
    ctx.fillStyle = 'rgba(7, 8, 12, 0.78)';
    ctx.fillRect(0, 0, W, 86);
    ctx.fillStyle = '#A855F7';
    ctx.fillRect(0, 86, W, 2);

    // Left Health Bar: AYUSH // SHADOW
    ctx.font = '700 16px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#E8E6E0';
    ctx.textAlign = 'left';
    ctx.fillText('AYUSH // SHADOW BOT', 36, 30);

    ctx.fillStyle = '#181B22';
    ctx.fillRect(36, 40, 440, 18);
    ctx.fillStyle = '#A855F7';
    ctx.fillRect(38, 42, 392, 14);

    // Right Health Bar: RONIN
    const roninPct = Math.max(0.32, 0.92 - ((cycle / 4.0) * 0.42));
    ctx.font = '700 16px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#E8E6E0';
    ctx.textAlign = 'right';
    ctx.fillText('CYBER DOJO // RONIN', W - 36, 30);

    ctx.fillStyle = '#181B22';
    ctx.fillRect(W - 476, 40, 440, 18);
    ctx.fillStyle = '#EF4444';
    const rW = Math.floor(436 * roninPct);
    ctx.fillRect(W - 38 - rW, 42, rW, 14);

    // Center Round Timer
    ctx.textAlign = 'center';
    ctx.font = '700 13px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#C49A62';
    ctx.fillText('ROUND 01 // SHADOW FIGHT', W * 0.5, 28);
    const timerVal = 99 - (Math.floor(t) % 35);
    ctx.font = '700 30px "Syne", sans-serif';
    ctx.fillStyle = '#F0F6FC';
    ctx.fillText(String(timerVal), W * 0.5, 64);

    // Combo Badge
    if (combo >= 2) {
      ctx.textAlign = 'left';
      ctx.font = '700 22px "Syne", sans-serif';
      ctx.fillStyle = combo >= 4 ? '#C084FC' : '#F59E0B';
      ctx.fillText(`${combo}× SHADOW COMBO!`, 42, 134);
    }

    // Bottom thin prompt bar (subtle reference to active theme accent)
    ctx.fillStyle = 'rgba(7, 8, 12, 0.85)';
    ctx.fillRect(0, H - 36, W, 36);
    ctx.fillStyle = activeSlide.accentHex;
    ctx.fillRect(0, H - 36, 6, 36);
    ctx.font = '600 14px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#D8B4FE';
    ctx.textAlign = 'left';
    ctx.fillText('VIOLET OVERDRIVE · GAMEPAD MASHING SYNCED', 32, H - 13);
    ctx.fillStyle = '#C084FC';
    ctx.textAlign = 'right';
    ctx.fillText('CLICK BOTTOM-RIGHT SWITCH TO EXIT ->', W - 32, H - 13);

    this.screenTex.needsUpdate = true;
  }

  private drawMonitorScreen(slideProgress: number, t: number): void {
    const ctx = this.screenCtx;
    if (!ctx) return;

    const W = 1280;
    const H = 540;

    if (!this.terminalActive && this.gameModeBlend > 0.35) {
      this.drawArcadeGameOnMonitor(t, this.slides[this.slideIndex]);
      return;
    }

    if (this.terminalActive) {
      ctx.fillStyle = '#08090B';
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = '#101114';
      ctx.fillRect(0, 0, W, 44);
      ctx.fillStyle = '#292B30';
      ctx.fillRect(0, 44, W, 1);

      const dotColors = ['#525760', '#70757f', '#B49A76'];
      dotColors.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(30 + i * 20, 22, 5, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.font = '500 16px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#96999F';
      ctx.textAlign = 'center';
      ctx.fillText('ayush@midnight-studio:~ — studio terminal', W * 0.5, 28);

      ctx.fillStyle = '#4ADE80';
      ctx.textAlign = 'right';
      ctx.fillText('TYPE COMMAND BELOW OR EXIT →', W - 28, 28);

      ctx.textAlign = 'left';
      ctx.font = '500 20px "IBM Plex Mono", monospace';
      const visibleLines = this.terminalLines.slice(-11);
      let y = 92;
      for (const entry of visibleLines) {
        ctx.fillStyle =
          entry.tone === 'green'
            ? '#4ADE80'
            : entry.tone === 'bronze'
              ? '#B49A76'
              : entry.tone === 'muted'
                ? '#96999F'
                : '#E9E6DF';
        ctx.fillText(entry.text.slice(0, 86), 44, y);
        y += 34;
      }

      const blinkOn = Math.floor(t * 2.2) % 2 === 0;
      ctx.fillStyle = '#4ADE80';
      ctx.fillText('$_', 44, Math.min(H - 36, y + 6));
      if (blinkOn) {
        ctx.fillStyle = '#E9E6DF';
        ctx.fillRect(78, Math.min(H - 54, y - 12), 12, 22);
      }

      this.screenTex.needsUpdate = true;
      return;
    }

    const slide = this.slides[this.slideIndex];
    const nextSlide = this.slides[(this.slideIndex + 1) % this.slides.length];
    // Background deep studio matte screen canvas
    ctx.fillStyle = '#08090B';
    ctx.fillRect(0, 0, W, H);

    // Subtle top window chrome bar
    ctx.fillStyle = '#111316';
    ctx.fillRect(0, 0, W, 44);
    ctx.fillStyle = '#282b30';
    ctx.fillRect(0, 44, W, 1);
    const dotColors = ['#525760', '#70757f', '#b59b75'];
    dotColors.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(30 + i * 20, 22, 5, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.font = '500 16px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#858990';
    ctx.textAlign = 'center';
    ctx.fillText(`ayusharya.online // ${slide.id}`, W * 0.5, 28);

    ctx.fillStyle = slide.accentHex;
    ctx.textAlign = 'right';
    ctx.fillText('CLICK SCREEN TO OPEN →', W - 30, 28);

    // Subtle pulsing webcam status indicator dot centered in bezel chrome
    const camPulse = 0.55 + Math.sin(t * 2.6) * 0.35;
    ctx.fillStyle = `rgba(74, 222, 128, ${camPulse.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(W * 0.5 - 120, 22, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Crossfade transition near end of slide
    const crossAlpha = slideProgress > 0.88 ? (slideProgress - 0.88) / 0.12 : 0;

    const drawProjectCard = (s: ProjectSlide, alpha: number) => {
      if (alpha <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = alpha;

      const boxX = 636;
      const boxY = 74;
      const boxW = 602;
      const boxH = 420;

      // Project image frame on right half if screenshot exists
      if (s.imageLoaded && s.imageEl) {
        const imgW = s.imageEl.width || 1;
        const imgH = s.imageEl.height || 1;
        const scale = Math.min(boxW / imgW, boxH / imgH);
        const dw = imgW * scale;
        const dh = imgH * scale;
        const dx = boxX + (boxW - dw) * 0.5;
        const dy = boxY + (boxH - dh) * 0.5;

        ctx.fillStyle = '#111316';
        ctx.fillRect(boxX, boxY, boxW, boxH);
        ctx.drawImage(s.imageEl, dx, dy, dw, dh);
        ctx.strokeStyle = '#282b30';
        ctx.lineWidth = 2;
        ctx.strokeRect(boxX, boxY, boxW, boxH);
      } else {
        // Companion robotics schematic preview inside ultrawide monitor
        ctx.fillStyle = '#111316';
        ctx.fillRect(boxX, boxY, boxW, boxH);
        ctx.strokeStyle = '#282b30';
        ctx.lineWidth = 2;
        ctx.strokeRect(boxX, boxY, boxW, boxH);

        ctx.fillStyle = '#06070a';
        ctx.fillRect(boxX + 120, boxY + 86, 362, 210);
        ctx.strokeStyle = '#b59b75';
        ctx.strokeRect(boxX + 120, boxY + 86, 362, 210);

        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        const cxMid = boxX + boxW * 0.5;
        ctx.beginPath();
        ctx.arc(cxMid - 56, boxY + 178, 28, Math.PI, 0);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cxMid + 56, boxY + 178, 28, Math.PI, 0);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cxMid, boxY + 214, 24, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();

        ctx.font = '600 17px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#a4a6aa';
        ctx.textAlign = 'center';
        ctx.fillText('10 OLED EXPRESSIONS · INTERACTIVE CONCEPT', cxMid, boxY + 356);
      }

      // Left typography inside ultrawide monitor screen
      ctx.textAlign = 'left';
      ctx.font = '600 18px "IBM Plex Mono", monospace';
      ctx.fillStyle = s.accentHex;
      ctx.fillText(s.code, 48, 128);

      ctx.font = '800 48px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#e8e6e0';
      const words = s.title.split(' ');
      let line = '';
      let ly = 204;
      for (const w of words) {
        const test = line ? `${line} ${w}` : w;
        if (ctx.measureText(test).width > 540 && line) {
          ctx.fillText(line, 48, ly);
          line = w;
          ly += 56;
        } else {
          line = test;
        }
      }
      if (line) ctx.fillText(line, 48, ly);

      ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#a4a6aa';
      ctx.fillText(s.subtitle, 48, ly + 52);

      // Restrained Ivory CTA pill inside monitor screen
      ctx.fillStyle = '#e8e6e0';
      ctx.fillRect(48, 422, 246, 52);
      ctx.fillStyle = '#090a0c';
      ctx.font = '700 18px "IBM Plex Mono", monospace';
      ctx.fillText('EXPLORE PROJECT →', 70, 454);

      ctx.restore();
    };

    drawProjectCard(slide, 1 - crossAlpha);
    if (crossAlpha > 0) {
      drawProjectCard(nextSlide, crossAlpha);
    }

    // Bottom slide progress bar
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(0, H - 5, W, 5);
    ctx.fillStyle = slide.accentHex;
    ctx.fillRect(0, H - 5, W * slideProgress, 5);

    // Razor-subtle glass reflection + OLED micro-scanline sheen
    const glassGrad = ctx.createLinearGradient(0, 0, W * 0.72, H);
    glassGrad.addColorStop(0, 'rgba(255,255,255,0.032)');
    glassGrad.addColorStop(0.42, 'rgba(255,255,255,0.004)');
    glassGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glassGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = 'rgba(255,255,255,0.016)';
    for (let sy = 46; sy < H - 6; sy += 6) {
      ctx.fillRect(0, sy, W, 1);
    }

    this.screenTex.needsUpdate = true;
  }

  private drawMiniRobotOled(t: number, excited: boolean, gaming: boolean): void {
    const ctx = this.robotOledCtx;
    if (!ctx) return;

    ctx.fillStyle = gaming ? '#070410' : '#05070c';
    ctx.fillRect(0, 0, 256, 160);

    const blinking = Math.sin(t * 2.1) > 0.965;
    const col = gaming ? '#c084fc' : excited ? '#fde047' : '#34d399';
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';

    if (gaming) {
      // Subtle cyber scanline glow frame during serious gaming focus
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(10, 10, 236, 140);

      // Sharp furrowed serious brows angled fiercely inward
      ctx.strokeStyle = '#e9d5ff';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(46, 46);
      ctx.lineTo(106, 62);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(210, 46);
      ctx.lineTo(150, 62);
      ctx.stroke();

      // Locked-in narrowed glowing focus eyes tracking combat action on screen
      const gazeShift = Math.sin(t * 6.5) * 4;
      ctx.fillStyle = '#a855f7';
      ctx.beginPath();
      ctx.roundRect(54, 68, 48, 22, 5);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(154, 68, 48, 22, 5);
      ctx.fill();

      // Bright focused iris highlights darting across duel
      ctx.fillStyle = '#f3e8ff';
      ctx.fillRect(74 + gazeShift, 73, 16, 12);
      ctx.fillRect(174 + gazeShift, 73, 16, 12);

      // Tight, serious gamer grit mouth with micro twitch on button mash
      const gritTwitch = Math.sin(t * 18) > 0.7 ? 2 : 0;
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(96, 124 + gritTwitch);
      ctx.lineTo(128, 120);
      ctx.lineTo(160, 124 + gritTwitch);
      ctx.stroke();

      this.robotOledTex.needsUpdate = true;
      return;
    } else if (blinking) {
      ctx.fillRect(62, 74, 42, 8);
      ctx.fillRect(152, 74, 42, 8);
    } else if (excited) {
      ctx.beginPath();
      ctx.arc(84, 78, 22, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(172, 78, 22, Math.PI, 0);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.roundRect(66, 56, 36, 42, 14);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(154, 56, 36, 42, 14);
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(128, 108, 18, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    this.robotOledTex.needsUpdate = true;
  }

  private applyCameraPose(t: number): void {
    const px = this.reducedMotion ? 0 : this.springPos.x;
    const py = this.reducedMotion ? 0 : this.springPos.y;
    const zoom = THREE.MathUtils.smoothstep(this.smoothScrollProgress, 0, 1);

    const restPos = new THREE.Vector3(
      this.fittedBasePos.x + px * 0.16,
      this.fittedBasePos.y + py * 0.1 + Math.sin(t * 0.45) * (this.reducedMotion ? 0 : 0.012),
      this.fittedBasePos.z - px * 0.06 + (1 - THREE.MathUtils.smoothstep(this.revealProgress, 0, 1)) * 0.28
    );
    const restLook = new THREE.Vector3(
      this.fittedBaseLook.x + px * 0.03,
      this.fittedBaseLook.y,
      this.fittedBaseLook.z
    );

    const deskPos = new THREE.Vector3().lerpVectors(restPos, this.monitorFocusPos, zoom);
    const deskLook = new THREE.Vector3().lerpVectors(restLook, this.monitorFocusLook, zoom);

    if (this.inspectBlend > 0.002 && this.inspectedTarget) {
      const spec = DESK_INSPECT_SPECS[this.inspectedTarget];
      const inspLook = new THREE.Vector3(...spec.target);
      const cosP = Math.cos(this.inspectOrbitPitch);
      const inspPos = new THREE.Vector3(
        inspLook.x + Math.sin(this.inspectOrbitYaw) * cosP * spec.distance,
        inspLook.y + Math.sin(this.inspectOrbitPitch) * spec.distance,
        inspLook.z + Math.cos(this.inspectOrbitYaw) * cosP * spec.distance
      );
      const b = THREE.MathUtils.smoothstep(this.inspectBlend, 0, 1);
      this.camera.position.lerpVectors(deskPos, inspPos, b);
      const finalLook = new THREE.Vector3().lerpVectors(deskLook, inspLook, b);
      this.camera.lookAt(finalLook);
      return;
    }

    this.camera.position.copy(deskPos);
    this.camera.lookAt(deskLook);
  }

  public triggerGoldConfetti(): void {
    const palette = [0xdfaa5d, 0xfbbf24, 0x4ade80, 0xfaf7ef];
    const origin = new THREE.Vector3(-0.1, 0.45, 0.05);
    for (let i = 0; i < 20; i++) {
      if (this.miniBurstPool.length >= 24) break;
      const a = (i / 20) * Math.PI * 2;
      const spd = 0.8 + Math.random() * 1.1;
      this.miniBurstPool.push({
        pos: origin.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.1, 0, (Math.random() - 0.5) * 0.4)),
        vel: new THREE.Vector3(Math.cos(a) * spd, 1.3 + Math.random() * 1.2, Math.sin(a) * spd),
        rot: new THREE.Euler(Math.random() * 3, Math.random() * 3, 0),
        scale: 0.72 + Math.random() * 0.48,
        life: 0,
        maxLife: 0.95 + Math.random() * 0.35,
        color: new THREE.Color(palette[i % palette.length]),
      });
    }
  }

  public setGoldMode(enabled: boolean): void {
    this.isGoldMode = enabled;
    if (enabled) this.triggerGoldConfetti();
  }

  private drawNotebookPage(): void {
    const ctx = this.notebookCtx;
    if (!ctx) return;

    const W = 512;
    const H = 360;
    ctx.fillStyle = '#EFE9DD';
    ctx.fillRect(0, 0, W, H);

    // Subtle lined paper + central spine crease
    ctx.strokeStyle = 'rgba(74, 86, 112, 0.14)';
    ctx.lineWidth = 1;
    for (let y = 34; y < H - 18; y += 22) {
      ctx.beginPath();
      ctx.moveTo(20, y);
      ctx.lineTo(W - 20, y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(30, 32, 38, 0.16)';
    ctx.fillRect(W * 0.5 - 2, 0, 4, H);

    ctx.font = '700 13px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#1E2430';
    ctx.fillText(`FIELD NOTES // 0${this.notebookPageIdx + 1}/03`, 26, 26);

    ctx.strokeStyle = '#1A365D';
    ctx.lineWidth = 2.2;
    if (this.notebookPageIdx === 0) {
      // Sketch 01: Territory Runner GPS Loop Closure Diagram
      ctx.beginPath();
      ctx.moveTo(64, 210);
      ctx.quadraticCurveTo(96, 86, 194, 128);
      ctx.quadraticCurveTo(222, 232, 124, 250);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = 'rgba(16, 185, 129, 0.24)';
      ctx.fill();

      ctx.font = '600 12px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#14532D';
      ctx.fillText('ST_Union(turf)', 282, 112);
      ctx.fillText('Δv <= 11.4 m/s', 282, 146);
      ctx.fillText('Snap R = 18m', 282, 180);
    } else if (this.notebookPageIdx === 1) {
      // Sketch 02: 3D ULPIN Multi-Storey Strata Extrusion
      for (let f = 0; f < 3; f++) {
        ctx.strokeRect(72, 198 - f * 48, 128, 34);
      }
      ctx.font = '600 12px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#78350F';
      ctx.fillText('2D PARCEL -> 3D', 282, 112);
      ctx.fillText('FastAPI + PostGIS', 282, 146);
      ctx.fillText('Subsurface Pipes', 282, 180);
    } else {
      // Sketch 03: Production LLM Pipeline
      [74, 152, 230].forEach((bx) => {
        ctx.strokeRect(bx, 132, 54, 42);
      });
      ctx.font = '600 12px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#1E2430';
      ctx.fillText('300+ REQ / DAY', 282, 124);
      ctx.fillText('Schema Guard -> Retry', 282, 158);
      ctx.fillText('Click page to flip', 282, 260);
    }

    this.notebookTex.needsUpdate = true;
  }

  /** Depresses matching 3D keycaps live as the visitor types and triggers "gg" Game Mode shortcut. */
  public handlePhysicalKeystroke(rawKey: string): boolean {
    if (!this.isActive || this.disposed || this.terminalActive) return false;
    if (this.keycapEntries.length > 0 && rawKey.length === 1) {
      const code = rawKey.charCodeAt(0);
      const idx = code % this.keycapEntries.length;
      this.keycapEntries[idx].hitTimer = 0.22;
      const neighbor = this.keycapEntries[(idx + 1) % this.keycapEntries.length];
      neighbor.hitTimer = Math.max(neighbor.hitTimer, 0.12);
      this.rgbBurstTimer = Math.max(this.rgbBurstTimer, 0.85);
      const keyPan = (((code % 7) - 3) / 3) * 0.24;
      if (this.isSynthMode) {
        this.keyWaveTimer = Math.max(this.keyWaveTimer, 0.9);
        StudioAudio.playSynthNote(code, keyPan * 2.2);
      } else {
        StudioAudio.playKeyTap(keyPan);
      }
    }

    if (/^[a-zA-Z]$/.test(rawKey)) {
      const now = performance.now();
      if (now - this.lastTypedMs > 1400) {
        this.recentTyped = '';
      }
      this.lastTypedMs = now;
      this.recentTyped = (this.recentTyped + rawKey.toLowerCase()).slice(-8);
      if (this.recentTyped.endsWith('gg')) {
        this.recentTyped = '';
        this.isGameMode = !this.isGameMode;
        this.terminalActive = false;
        this.lastScreenDraw = -1;
        this.keyWaveTimer = 1.4;
        this.rgbBurstTimer = 1.6;
        DiscoveryTracker.unlock('midnight-engineer');
        StudioAudio.playSwitchThrow();
        if (this.isGameMode) {
          StudioAudio.playRobotChirp(true);
        }
        return true;
      }
    }
    return false;
  }

  public update(_elapsed: number, dt: number, reducedMotion: boolean): void {
    this.reducedMotion = reducedMotion;

    if (!reducedMotion) {
      this.localElapsed += dt;
      if (!this.isMonitorHovered && !this.terminalActive && !this.inspectedTarget) {
        this.slideTimer += dt;
        if (this.slideTimer >= this.slideDuration) {
          this.slideTimer = 0;
          this.slideIndex = (this.slideIndex + 1) % this.slides.length;
        }
      }
    }

    // Smooth camera scroll dolly toward monitor + reusable Object Inspection lerp
    this.smoothScrollProgress = THREE.MathUtils.lerp(
      this.smoothScrollProgress,
      this.scrollMonitorProgress,
      Math.min(1, dt * 8)
    );
    const targetInspect = this.inspectedTarget ? 1 : 0;
    this.inspectBlend = reducedMotion
      ? targetInspect
      : THREE.MathUtils.lerp(this.inspectBlend, targetInspect, Math.min(1, dt * 7.5));

    // Critically-damped pointer spring
    const ax = (this.targetPointer.x - this.springPos.x) * 48 - this.springVel.x * 11.5;
    const ay = (this.targetPointer.y - this.springPos.y) * 48 - this.springVel.y * 11.5;
    this.springVel.x += ax * dt;
    this.springVel.y += ay * dt;
    this.springPos.x += this.springVel.x * dt;
    this.springPos.y += this.springVel.y * dt;

    // Gentle reveal settle entrance + optical FOV dolly settle (Creeper -> Builder's Desk handoff)
    const revEase = THREE.MathUtils.smoothstep(this.revealProgress, 0, 1);
    this.workspaceRoot.position.y = (1 - revEase) * -0.18;
    if (!reducedMotion) {
      const targetFov = THREE.MathUtils.lerp(this.revealFovBase + 6.5, this.revealFovBase, revEase);
      if (Math.abs(targetFov - this.revealFovLast) > 0.025) {
        this.camera.fov = targetFov;
        this.camera.updateProjectionMatrix();
        this.revealFovLast = targetFov;
      }
      if (this.inspectedTarget && (Math.abs(this.inspectYawVel) > 0.002 || Math.abs(this.inspectPitchVel) > 0.002)) {
        this.inspectOrbitYaw = THREE.MathUtils.clamp(this.inspectOrbitYaw + this.inspectYawVel * dt, -1.65, 1.65);
        this.inspectOrbitPitch = THREE.MathUtils.clamp(this.inspectOrbitPitch + this.inspectPitchVel * dt, 0.06, 1.05);
        const dampVel = Math.exp(-6.5 * dt);
        this.inspectYawVel *= dampVel;
        this.inspectPitchVel *= dampVel;
      }
    }

    this.applyCameraPose(this.localElapsed);

    // Smooth RGB Keyboard + Stealth RGB Mouse spectrum wave + full Lamp ON/OFF + Arcade Switch Robot transition
    const slide = this.slides[this.slideIndex];
    if (this.keyWaveTimer > 0) this.keyWaveTimer = Math.max(0, this.keyWaveTimer - dt);
    if (this.rgbBurstTimer > 0) this.rgbBurstTimer = Math.max(0, this.rgbBurstTimer - dt);
    if (this.coffeeBoostTimer > 0) this.coffeeBoostTimer = Math.max(0, this.coffeeBoostTimer - dt);

    const targetGame = this.isGameMode ? 1 : 0;
    this.gameModeBlend = reducedMotion
      ? targetGame
      : THREE.MathUtils.lerp(this.gameModeBlend, targetGame, Math.min(1, dt * 4.5));
    const targetGold = this.isGoldMode ? 1 : 0;
    this.goldBlend = reducedMotion
      ? targetGold
      : THREE.MathUtils.lerp(this.goldBlend, targetGold, Math.min(1, dt * 4.2));
    this.gameSwitchBlend = reducedMotion
      ? targetGame
      : THREE.MathUtils.lerp(this.gameSwitchBlend, targetGame, Math.min(1, dt * 12));

    if (this.gameSwitchPivot) {
      this.gameSwitchPivot.rotation.x = THREE.MathUtils.lerp(-0.45, 0.45, this.gameSwitchBlend);
    }
    if (this.switchLedMat) {
      this.switchLedMat.color.setHex(this.isGameMode ? 0xc084fc : 0xb59b75);
      this.switchLedMat.emissive.setHex(this.isGameMode ? 0xa855f7 : 0xb59b75);
      this.switchLedMat.emissiveIntensity = this.isGameMode ? 2.6 : 1.05;
    }

    const isTypingBurst =
      this.keyWaveTimer > 0 ||
      this.gameModeBlend > 0.35 ||
      (!reducedMotion && Math.sin(this.localElapsed * 0.42) > 0.78);

    const gEase = THREE.MathUtils.smoothstep(this.gameModeBlend, 0, 1);

    if (!reducedMotion || gEase > 0.01) {
      const idleRgbSpeed = this.rgbBurstTimer > 0 ? 0.34 : 0.14;
      const idleHueKb = (0.44 + Math.sin(this.localElapsed * idleRgbSpeed) * 0.12 + 1) % 1;
      const idleHueMouse = (0.50 + Math.cos(this.localElapsed * idleRgbSpeed * 1.15) * 0.18 + 1) % 1;

      // Running Violet-Purple-Orchid Gaming Sweep (0.74 -> 0.84) when Switch is engaged!
      const purpleHueKb = 0.76 + Math.sin(this.localElapsed * 2.8) * 0.05;
      const purpleHueMouse = 0.79 + Math.cos(this.localElapsed * 3.4) * 0.055;
      const hueKb = THREE.MathUtils.lerp(idleHueKb, purpleHueKb, gEase);
      const hueMouse = THREE.MathUtils.lerp(idleHueMouse, purpleHueMouse, gEase);
      const boost = (this.rgbBurstTimer > 0 ? 0.65 : 0) + gEase * 1.05;

      if (this.keyboardRgbMat) {
        this.keyboardRgbMat.color.setHSL(hueKb, 0.84, 0.56);
        this.keyboardRgbMat.emissive.setHSL(hueKb, 0.90, 0.52);
        this.keyboardRgbMat.emissiveIntensity = 1.15 + Math.sin(this.localElapsed * (this.isGameMode ? 4.2 : 1.5)) * 0.22 + boost;
      }
      if (this.mouseRgbMat) {
        this.mouseRgbMat.color.setHSL(hueMouse, 0.88, 0.58);
        this.mouseRgbMat.emissive.setHSL(hueMouse, 0.92, 0.55);
        this.mouseRgbMat.emissiveIntensity = 1.65 + Math.sin(this.localElapsed * (this.isGameMode ? 4.8 : 2.1)) * 0.28 + boost;
      }
    }

    if (this.keycapEntries.length > 0 && !reducedMotion) {
      for (const k of this.keycapEntries) {
        if (k.hitTimer > 0) {
          k.hitTimer = Math.max(0, k.hitTimer - dt);
          k.mesh.position.y = k.baseY - 0.011 * Math.min(1, k.hitTimer * 8);
        } else if (isTypingBurst) {
          const strike = Math.max(0, Math.sin(this.localElapsed * (this.isGameMode ? 17.0 : 13.5) + k.phaseOffset));
          const tap = Math.pow(strike, 6);
          k.mesh.position.y = k.baseY - tap * 0.007;
        } else {
          k.mesh.position.y = THREE.MathUtils.lerp(k.mesh.position.y, k.baseY, Math.min(1, dt * 14));
        }
      }
    }

    // Complete Lamp ON <-> Lamp Completely OFF (true dark-room studio cutoff) + Whole Setup Purple Vibe
    const targetLampBlend = this.isLampOn ? 1 : 0;
    this.lampBlend = reducedMotion
      ? targetLampBlend
      : THREE.MathUtils.lerp(this.lampBlend, targetLampBlend, Math.min(1, dt * 8.5));
    if (this.lampSwitchObj) {
      this.lampSwitchObj.rotation.y = (1 - this.lampBlend) * Math.PI * 0.75;
    }
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.16, 0.55, this.lampBlend) + gEase * 0.14;
    if (this.hemiLight && this.warmKeyLight && this.lampPoolLight && this.coolRimLight) {
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.24, 0.92, this.lampBlend) + gEase * 0.22;
      this.hemiLight.color.setRGB(
        THREE.MathUtils.lerp(0.929, 0.76, gEase),
        THREE.MathUtils.lerp(0.918, 0.52, gEase),
        THREE.MathUtils.lerp(0.886, 0.98, gEase)
      );
      this.warmKeyLight.intensity = THREE.MathUtils.lerp(0.28, 1.45, this.lampBlend) * THREE.MathUtils.lerp(1.0, 0.52, gEase);
      this.warmKeyLight.color.setRGB(
        THREE.MathUtils.lerp(0.76, 1.0, this.lampBlend),
        THREE.MathUtils.lerp(0.84, 0.914, this.lampBlend),
        THREE.MathUtils.lerp(0.98, 0.784, this.lampBlend)
      );
      this.coolRimLight.intensity = THREE.MathUtils.lerp(0.45, 0.82, this.lampBlend) + gEase * 1.45;
      this.coolRimLight.color.setRGB(
        THREE.MathUtils.lerp(0.76, 0.74, gEase),
        THREE.MathUtils.lerp(0.85, 0.36, gEase),
        THREE.MathUtils.lerp(0.95, 1.0, gEase)
      );
      // True 0% cutoff when lamp is turned OFF (also disable light shader branch when fully off)
      const lampInt = 1.95 * this.lampBlend * THREE.MathUtils.lerp(1.0, 0.45, gEase);
      this.lampPoolLight.intensity = lampInt;
      this.lampPoolLight.visible = lampInt > 0.01;
      if (this.lampBulbMat) {
        this.lampBulbMat.emissiveIntensity = 2.8 * this.lampBlend;
        this.lampBulbMat.color.setScalar(0.18 + 0.82 * this.lampBlend);
      }
    }

    if (this.fxGlowLight) {
      this.hpTmpCol.setHex(slide.accentColor).lerp(new THREE.Color(0xa855f7), gEase);
      if (this.goldBlend > 0.01) {
        this.hpTmpCol.lerp(new THREE.Color(0xdfaa5d), this.goldBlend * (1 - gEase));
      }
      this.fxGlowLight.color.copy(this.hpTmpCol);
      const pulse = reducedMotion ? 1 : 1 + Math.sin(this.localElapsed * (this.isGameMode ? 3.2 : 1.3)) * 0.12;
      this.fxGlowLight.intensity = (THREE.MathUtils.lerp(0.78, 2.35, gEase) + this.goldBlend * 0.45) * pulse;
    }

    // Restrained procedural coffee steam wisps above stoneware mug (-1.68, y, 0.26) — surges on espresso click
    if (this.steamMesh) {
      if (!this.isActive || reducedMotion) {
        this.steamMesh.count = 0;
      } else {
        const boosting = this.coffeeBoostTimer > 0;
        const wispCount = boosting ? 14 : 6;
        const speedMult = boosting ? 0.68 : 0.32;
        const riseHeight = boosting ? 0.34 : 0.17;
        this.steamMesh.count = wispCount;
        this.steamMat.opacity = boosting ? 0.34 : 0.16;
        for (let i = 0; i < wispCount; i++) {
          const cycle = (this.localElapsed * speedMult + i / wispCount) % 1;
          const fade = Math.sin(cycle * Math.PI);
          this.dummy.position.set(
            -1.68 + Math.sin(cycle * 5.6 + i * 1.7) * (boosting ? 0.042 : 0.024),
            0.175 + cycle * riseHeight,
            0.26 + Math.cos(cycle * 4.4 + i * 1.1) * (boosting ? 0.032 : 0.018)
          );
          this.dummy.rotation.set(0, this.camera.rotation.y, cycle * 0.8 + i);
          this.dummy.scale.setScalar(Math.max(0.01, ((boosting ? 0.85 : 0.55) + cycle * 0.95) * fade));
          this.dummy.updateMatrix();
          this.steamMesh.setMatrixAt(i, this.dummy.matrix);
        }
        this.steamMesh.instanceMatrix.needsUpdate = true;
      }
    }

    // Smart dirty screen refreshes: 18Hz only during animated Game Mode or active fade; ~4Hz idle bar; 0Hz static laptop!
    const isGameVis = this.isGameMode || this.gameModeBlend > 0.02;
    const slideProg = this.slideTimer / this.slideDuration;
    const isFading = slideProg > 0.88;
    const monRate = isGameVis ? 18 : isFading ? 16 : this.terminalActive ? 3 : 4;
    const monBucket = Math.floor(this.localElapsed * monRate);
    const monKey = `${monBucket}_${this.slideIndex}_${this.terminalActive}_${this.isGameMode}_${this.isMonitorHovered}`;
    if (this.lastScreenDraw < 0 || monKey !== this.lastMonitorKey) {
      this.lastMonitorKey = monKey;
      this.drawMonitorScreen(slideProg, this.localElapsed);
    }

    if (isGameVis) {
      const lapBucket = Math.floor(this.localElapsed * 16);
      const lapKey = `game_${lapBucket}`;
      if (lapKey !== this.lastLaptopIdleKey || this.lastScreenDraw < 0) {
        this.lastLaptopIdleKey = lapKey;
        this.drawLaptopScreen(this.localElapsed);
      }
    } else if (this.terminalActive) {
      const lapKey = `term_${this.terminalLines.length}_${Math.floor(this.localElapsed * 3)}`;
      if (lapKey !== this.lastLaptopIdleKey || this.lastScreenDraw < 0) {
        this.lastLaptopIdleKey = lapKey;
        this.drawLaptopScreen(this.localElapsed);
      }
    } else {
      const telKey = `tel_${this.telemetryState.fps}_${this.telemetryState.secrets}_${this.isLampOn ? 1 : 0}_${this.isSynthMode ? 1 : 0}`;
      if (telKey !== this.lastLaptopIdleKey || this.lastScreenDraw < 0) {
        this.lastLaptopIdleKey = telKey;
        this.drawLaptopScreen(this.localElapsed);
      }
    }
    this.lastScreenDraw = monBucket;

    // Mini Robot hops to gaming position, faces Ultrawide Monitor with serious OLED eyes & mashes gamepad!
    if (this.miniRobotRoot.children.length > 0) {
      if (this.robotExcitedTimer > 0) this.robotExcitedTimer = Math.max(0, this.robotExcitedTimer - dt);
      const excited = this.robotExcitedTimer > 0;
      const transitionHop = reducedMotion ? 0 : Math.sin(gEase * Math.PI) * 0.24;
      const gamingModeActive = gEase > 0.45;
      const playBounce = reducedMotion
        ? 0
        : gamingModeActive
          ? Math.abs(Math.sin(this.localElapsed * 9.5)) * 0.012
          : excited
            ? Math.abs(Math.sin(this.localElapsed * 12)) * 0.045
            : this.musicBeatActive
              ? Math.abs(Math.sin(this.localElapsed * 6.5)) * 0.022
              : Math.sin(this.localElapsed * 1.9) * 0.005;

      this.miniRobotRoot.position.x = THREE.MathUtils.lerp(-1.22, -0.88, gEase);
      this.miniRobotRoot.position.z = THREE.MathUtils.lerp(-0.02, 0.18, gEase);
      this.miniRobotRoot.position.y = 0.006 + gEase * 0.012 + transitionHop + playBounce;

      // Turn robot toward curved ultrawide screen (-0.18, -0.56) while keeping serious OLED & pad visible at 3/4 view!
      const idleYaw = reducedMotion ? 0.46 : 0.46 + Math.sin(this.localElapsed * 0.9) * 0.08 + this.springPos.x * 0.14;
      const playYaw = 1.72 + (reducedMotion ? 0 : Math.sin(this.localElapsed * 5.2) * 0.06);
      this.miniRobotRoot.rotation.y = THREE.MathUtils.lerp(idleYaw, playYaw, gEase);
      this.miniRobotRoot.rotation.x = THREE.MathUtils.lerp(0, -0.14, gEase);
      this.miniRobotRoot.rotation.z =
        gamingModeActive && !reducedMotion
          ? Math.sin(this.localElapsed * 7.8) * 0.045
          : this.musicBeatActive && !reducedMotion
            ? Math.sin(this.localElapsed * 3.25) * 0.042
            : 0;

      if (this.robotGamepadGroup) {
        const padScale = THREE.MathUtils.smoothstep(this.gameModeBlend, 0.25, 0.9);
        this.robotGamepadGroup.scale.setScalar(Math.max(0.0001, padScale));
        if (!reducedMotion && padScale > 0.1) {
          // Rapid controller recoil + intense combo mashing on A/B/X/Y + bouncing thumbs!
          this.robotGamepadGroup.position.y = 0.44 + Math.sin(this.localElapsed * 20) * 0.024 * padScale;
          this.robotGamepadGroup.rotation.x = -0.36 + Math.sin(this.localElapsed * 16) * 0.10;
          this.robotGamepadGroup.rotation.z = Math.cos(this.localElapsed * 14) * 0.09;

          for (const btn of this.padButtons) {
            const press = Math.max(0, Math.sin(this.localElapsed * 22 + btn.phase));
            const pushed = Math.pow(press, 4);
            btn.mesh.position.z = btn.baseZ - pushed * 0.026;
            btn.mat.color.setHex(pushed > 0.35 ? 0xf3e8ff : 0x9333ea);
          }
          if (this.padThumbL) {
            this.padThumbL.position.x = -0.17 + Math.sin(this.localElapsed * 13) * 0.04;
            this.padThumbL.position.z = 0.145 - Math.max(0, Math.cos(this.localElapsed * 19)) * 0.032;
          }
          if (this.padThumbR) {
            const mashR = Math.max(0, Math.sin(this.localElapsed * 24));
            this.padThumbR.position.y = 0.02 + Math.sin(this.localElapsed * 12) * 0.045;
            this.padThumbR.position.z = 0.145 - mashR * 0.045;
          }
        }
      }

      this.robotBlinkTimer += dt;
      if (this.robotBlinkTimer > 0.12) {
        this.robotBlinkTimer = 0;
        this.drawMiniRobotOled(this.localElapsed, excited, gamingModeActive);
      }
    }

    // Gyroscope gimbal precession & PC fan rotation
    if (!reducedMotion) {
      if (this.gyroSpinBoost > 0) {
        this.gyroSpinBoost = Math.max(0, this.gyroSpinBoost - dt * 1.8);
      }
      if (this.gyroRingOuter) this.gyroRingOuter.rotation.y += dt * (0.28 + this.gyroSpinBoost * 0.8);
      if (this.gyroRingInner) this.gyroRingInner.rotation.x += dt * (0.42 + this.gyroSpinBoost * 1.1);
      if (this.gyroRotor) this.gyroRotor.rotation.z += dt * (1.45 + this.gyroSpinBoost * 3.2);
      if (this.pcFanObj) this.pcFanObj.rotation.x += dt * 3.4;
    }

    // Mini Creeper occasional curious head tilt + subtle attentive look on torch hover
    if (this.miniCreeperHead && !reducedMotion) {
      const targetHover = this.isCreeperHovered ? 1 : 0;
      this.creeperHoverBlend = THREE.MathUtils.lerp(this.creeperHoverBlend, targetHover, Math.min(1, dt * 8));
      this.miniCreeperHead.rotation.z = Math.sin(this.localElapsed * 0.85) * 0.11 + this.creeperHoverBlend * 0.14;
      this.miniCreeperHead.rotation.x = -this.creeperHoverBlend * 0.16;
      this.miniCreeperHead.rotation.y = -0.1 + this.springPos.x * 0.18 + this.creeperHoverBlend * 0.18;
    }

    // Zero-G / Desk Quake bounded spring float physics
    const targetZG = !reducedMotion && this.isZeroG ? 1 : 0;
    this.zeroGBlend += (targetZG - this.zeroGBlend) * Math.min(1, dt * 6);
    if (this.zeroGBlend > 0.002 && this.zeroGProps.length > 0) {
      for (const zp of this.zeroGProps) {
        const wave = Math.sin(this.localElapsed * 2.1 + zp.phase);
        const tilt = Math.cos(this.localElapsed * 1.7 + zp.phase);
        zp.mesh.position.y = zp.baseY + (0.22 + wave * 0.11) * this.zeroGBlend;
        zp.mesh.rotation.x = zp.baseRotX + tilt * 0.16 * this.zeroGBlend;
        zp.mesh.rotation.z = zp.baseRotZ + wave * 0.18 * this.zeroGBlend;
      }
      if (this.miniCreeperRoot.children.length > 0) {
        this.miniCreeperRoot.position.y = (0.28 + Math.sin(this.localElapsed * 2.4) * 0.12) * this.zeroGBlend;
      }
    } else if (this.zeroGProps.length > 0) {
      for (const zp of this.zeroGProps) {
        zp.mesh.position.y = zp.baseY;
        zp.mesh.rotation.x = zp.baseRotX;
        zp.mesh.rotation.z = zp.baseRotZ;
      }
      if (this.miniCreeperRoot.children.length > 0 && Math.abs(this.miniCreeperRoot.position.y) > 0.001) {
        this.miniCreeperRoot.position.y = 0;
      }
    }

    // Headphones smooth aerial animation: fly from desk stand onto Robot's head during Game Mode!
    if (this.headphoneGroup && this.hpRestCaptured) {
      if (gEase <= 0.002) {
        this.headphoneGroup.position.copy(this.hpRestPos);
        this.headphoneGroup.quaternion.copy(this.hpRestQuat);
        this.headphoneGroup.scale.copy(this.hpRestScale);
        if (!reducedMotion) {
          this.headphoneGroup.rotation.y += Math.sin(this.localElapsed * 0.7) * 0.03;
        }
      } else if (this.miniRobotRoot.children.length > 0) {
        const hpFlight = THREE.MathUtils.smoothstep(this.gameModeBlend, 0.05, 0.88);
        this.hpTargetPos
          .set(0, 0.88, 0.01)
          .multiply(this.miniRobotRoot.scale)
          .applyQuaternion(this.miniRobotRoot.quaternion)
          .add(this.miniRobotRoot.position);

        this.headphoneGroup.position.lerpVectors(this.hpRestPos, this.hpTargetPos, hpFlight);
        if (!reducedMotion) {
          this.headphoneGroup.position.y += Math.sin(hpFlight * Math.PI) * 0.56;
        }

        this.hpTargetQuat.copy(this.miniRobotRoot.quaternion).multiply(this.hpTiltQuat);
        this.headphoneGroup.quaternion.copy(this.hpRestQuat).slerp(this.hpTargetQuat, hpFlight);

        this.hpTargetScale.copy(this.hpRestScale).multiplyScalar(1.38);
        this.headphoneGroup.scale.lerpVectors(this.hpRestScale, this.hpTargetScale, hpFlight);
      }
    }

    // Mini Creeper voxel burst pool
    if (this.miniBurstPool.length > 0) {
      for (let i = this.miniBurstPool.length - 1; i >= 0; i--) {
        const p = this.miniBurstPool[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          this.miniBurstPool.splice(i, 1);
          continue;
        }
        p.vel.y -= 5.2 * dt;
        p.pos.addScaledVector(p.vel, dt);
        p.rot.x += 4.5 * dt;
        p.rot.y += 3.8 * dt;
      }
      this.miniBurstMesh.count = this.miniBurstPool.length;
      for (let i = 0; i < this.miniBurstPool.length; i++) {
        const p = this.miniBurstPool[i];
        const fade = 1 - Math.pow(p.life / p.maxLife, 1.8);
        this.dummy.position.copy(p.pos);
        this.dummy.rotation.copy(p.rot);
        this.dummy.scale.setScalar(Math.max(0.001, p.scale * fade));
        this.dummy.updateMatrix();
        this.miniBurstMesh.setMatrixAt(i, this.dummy.matrix);
        this.miniBurstMesh.setColorAt(i, p.color);
      }
      this.miniBurstMesh.instanceMatrix.needsUpdate = true;
      if (this.miniBurstMesh.instanceColor) this.miniBurstMesh.instanceColor.needsUpdate = true;
    } else if (this.miniBurstMesh.count !== 0) {
      this.miniBurstMesh.count = 0;
    }
  }

  public toggleZeroG(force?: boolean): boolean {
    this.isZeroG = force !== undefined ? force : !this.isZeroG;
    if (this.isZeroG) {
      StudioAudio.playVoxelPop();
    } else {
      StudioAudio.playToggleClick();
    }
    return this.isZeroG;
  }

  public isZeroGActive(): boolean {
    return this.isZeroG;
  }

  public dispose(): void {
    this.disposed = true;
    this.miniBurstPool.length = 0;
    this.tracker.disposeAll();
  }
}
