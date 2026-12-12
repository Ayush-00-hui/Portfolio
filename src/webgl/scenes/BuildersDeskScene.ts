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
    label: '21:9 Studio Ultrawide',
    category: 'DISPLAY // INTERACTIVE TERMINAL',
    summary: 'Cycles verified Territory Runner, 3D ULPIN, and Robotics previews alongside the read-only Studio Terminal.',
    target: [-0.05, 0.56, -0.44],
    distance: 1.55,
    baseYaw: 0.14,
    basePitch: 0.14,
  },
  keyboard: {
    id: 'keyboard',
    label: '60% Mechanical Board',
    category: 'INPUT // ANIMATED KEYCAPS',
    summary: 'UV-mapped legend atlas with 10 independently actuated switches driven during Studio Terminal typing bursts.',
    target: [-0.04, 0.04, 0.22],
    distance: 0.85,
    baseYaw: 0.22,
    basePitch: 0.52,
  },
  robot: {
    id: 'robot',
    label: 'Mini Companion Robot',
    category: 'ROBOTICS // DESK EDITION',
    summary: 'Blender-crafted ceramic housing with 256×160 OLED expression surface tied to pointer spring tracking.',
    target: [-1.08, 0.24, -0.02],
    distance: 0.78,
    baseYaw: 0.42,
    basePitch: 0.26,
  },
  creeper: {
    id: 'creeper',
    label: 'Creeper Collectible',
    category: 'VOXEL // DESK PROP',
    summary: 'Signature Minecraft-inspired figurine with localized pixel-burst click celebration and hover head tilt.',
    target: [0.96, 0.24, 0.10],
    distance: 0.78,
    baseYaw: -0.42,
    basePitch: 0.24,
  },
  headphones: {
    id: 'headphones',
    label: 'Over-Ear Studio Cans',
    category: 'AUDIO // AFTER HOURS SHORTCUT',
    summary: 'Anodized Y-yokes and acoustic pads resting on brushed aluminum stand — jumps straight to After Hours.',
    target: [1.04, 0.28, -0.34],
    distance: 0.92,
    baseYaw: -0.52,
    basePitch: 0.28,
  },
  notebook: {
    id: 'notebook',
    label: 'Field Engineering Notebook',
    category: 'NOTES // ARCHITECTURE SKETCHES',
    summary: 'Verified field notes covering Territory Runner loop closure, 3D ULPIN strata validation, and ML kinematics.',
    target: [-0.92, 0.04, 0.34],
    distance: 0.84,
    baseYaw: 0.34,
    basePitch: 0.54,
  },
  pc: {
    id: 'pc',
    label: 'SFF Workstation Tower',
    category: 'COMPUTE // LOCAL RENDER RIG',
    summary: 'Brushed titanium SFF chassis inspired by the Ryzen 9 8940HX + RTX 5070 Laptop GPU production pipeline.',
    target: [1.38, 0.22, -0.52],
    distance: 1.05,
    baseYaw: -0.58,
    basePitch: 0.28,
  },
};

export interface BuildersDeskOptions {
  reducedMotion?: boolean;
  onSelectProject?: (chapter: WorkChapterId) => void;
  onOpenResume?: () => void;
  onJumpToSection?: (sectionId: string) => void;
  onReadDiagnostics?: () => string[];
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
  private keyboardRgbMat: THREE.MeshStandardMaterial | null = null;
  private headphoneGroup: THREE.Object3D | null = null;
  private screenGlowLight!: THREE.PointLight;
  private hemiLight!: THREE.HemisphereLight;
  private warmKeyLight!: THREE.DirectionalLight;
  private coolRimLight!: THREE.DirectionalLight;
  private lampPoolLight!: THREE.PointLight;
  private lampBulbMat: THREE.MeshStandardMaterial | null = null;
  private lampSwitchObj: THREE.Object3D | null = null;
  private readonly lampMeshes: THREE.Object3D[] = [];
  private readonly keyboardHitMeshes: THREE.Object3D[] = [];
  private readonly headphoneHitMeshes: THREE.Object3D[] = [];
  private readonly notebookHitMeshes: THREE.Object3D[] = [];
  private readonly pcHitMeshes: THREE.Object3D[] = [];
  private readonly keycapEntries: Array<{ mesh: THREE.Mesh; baseY: number; phaseOffset: number }> = [];
  private isDaylightStudio = false;
  private lampBlend = 0;
  private keyWaveTimer = 0;

  // Reusable Object Inspection Camera State
  private inspectedTarget: DeskInspectTarget | null = null;
  private inspectBlend = 0;
  private inspectOrbitYaw = 0;
  private inspectOrbitPitch = 0;
  private readonly inspectListeners = new Set<(spec: InspectObjectSpec | null) => void>();

  // Lightweight Procedural Coffee Steam Wisps
  private steamMesh!: THREE.InstancedMesh;
  private steamMat!: THREE.MeshBasicMaterial;

  // Monitor Dynamic Screen Texture & Studio Terminal State
  private readonly screenCanvas: HTMLCanvasElement;
  private readonly screenCtx: CanvasRenderingContext2D | null;
  private readonly screenTex: THREE.CanvasTexture;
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
    new THREE.Vector3(-1.45, -0.05, -0.82),
    new THREE.Vector3(1.45, 1.08, 0.72)
  );
  private viewportAspect = 1.25;
  private readonly viewDir = new THREE.Vector3(2.58, 1.98, 3.58).normalize();
  private readonly fittedBasePos = new THREE.Vector3(2.58, 2.16, 3.58);
  private readonly fittedBaseLook = new THREE.Vector3(0.05, 0.28, -0.02);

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

  private readonly monitorFocusPos = new THREE.Vector3(0.08, 0.88, 1.28);
  private readonly monitorFocusLook = new THREE.Vector3(-0.08, 0.72, -0.44);

  private readonly onSelectProject?: (chapter: WorkChapterId) => void;
  private readonly onOpenResume?: () => void;
  private readonly onJumpToSection?: (sectionId: string) => void;
  private readonly onReadDiagnostics?: () => string[];

  constructor(options: BuildersDeskOptions = {}) {
    this.reducedMotion =
      options.reducedMotion ??
      (typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    this.onSelectProject = options.onSelectProject;
    this.onOpenResume = options.onOpenResume;
    this.onJumpToSection = options.onJumpToSection;
    this.onReadDiagnostics = options.onReadDiagnostics;

    this.slides = SLIDES.map((s) => ({ ...s, imageEl: null, imageLoaded: false }));
    this.preloadSlideScreenshots();

    this.screenCanvas = document.createElement('canvas');
    this.screenCanvas.width = 1280;
    this.screenCanvas.height = 540;
    this.screenCtx = this.screenCanvas.getContext('2d');
    this.screenTex = this.tracker.trackTexture(new THREE.CanvasTexture(this.screenCanvas));
    this.screenTex.flipY = false;
    this.screenTex.colorSpace = THREE.SRGBColorSpace;
    this.screenTex.anisotropy = 8;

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
    this.loadAssets();

    this.drawMonitorScreen(0, 0);
    this.drawMiniRobotOled(0, false);
    this.applyCameraPose(0);
  }

  public init(ctx: ViewportContext): void {
    this.reducedMotion = ctx.reducedMotion;
    if (ctx.envTexture) {
      this.scene.environment = ctx.envTexture;
      this.scene.environmentIntensity = 0.55;
    }
    this.applyCameraPose(0);
  }

  public resize(_width: number, _height: number, _dpr: number, aspect: number): void {
    const safeAspect = Math.max(0.25, aspect);
    this.viewportAspect = safeAspect;
    this.camera.aspect = safeAspect;
    this.camera.fov = safeAspect < 0.75 ? 41 : safeAspect < 1.0 ? 38 : 35;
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
    const padding = this.viewportAspect < 0.8 ? 1.28 : this.viewportAspect < 1.1 ? 1.2 : 1.12;
    const tempCam = this.camera.clone();
    const fit = fitCameraToBounds(tempCam, this.computedBounds, this.viewportAspect, {
      padding,
      viewDirection: this.viewDir,
      targetYOffsetRatio: this.viewportAspect < 0.8 ? 0.04 : 0.02,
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
              'Commands: help | whoami | projects | skills | resume',
              '          experience | credentials | contact | inspect <item>',
              '          stats | discoveries | clear | exit',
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
          outputLines: pushOut(['Brewing dark roast at -1.24x · Keep scrolling.'], 'muted'),
        };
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
    this.inspectOrbitYaw = THREE.MathUtils.clamp(this.inspectOrbitYaw - dx * 0.008, -1.65, 1.65);
    this.inspectOrbitPitch = THREE.MathUtils.clamp(this.inspectOrbitPitch + dy * 0.006, 0.06, 1.05);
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
      this.isDaylightStudio = !this.isDaylightStudio;
      DiscoveryTracker.unlock('torchbearer');
      StudioAudio.playToggleClick();
      return null;
    }

    if (this.keyboardHitMeshes.length > 0 && this.raycaster.intersectObjects(this.keyboardHitMeshes, true).length > 0) {
      this.keyWaveTimer = 1.8;
      StudioAudio.playKeyTap();
      return null;
    }

    if (this.headphoneHitMeshes.length > 0 && this.raycaster.intersectObjects(this.headphoneHitMeshes, true).length > 0) {
      DiscoveryTracker.unlock('midnight-engineer');
      StudioAudio.playToggleClick();
      this.onJumpToSection?.('after-hours');
      return null;
    }

    if (this.notebookHitMeshes.length > 0 && this.raycaster.intersectObjects(this.notebookHitMeshes, true).length > 0) {
      this.inspectObject('notebook');
      return null;
    }

    if (this.pcHitMeshes.length > 0 && this.raycaster.intersectObjects(this.pcHitMeshes, true).length > 0) {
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
      ...this.lampMeshes,
      ...this.keyboardHitMeshes,
      ...this.headphoneHitMeshes,
      ...this.notebookHitMeshes,
      ...this.pcHitMeshes,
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
    this.hemiLight = new THREE.HemisphereLight(0xedeae2, 0x16181f, 0.88);
    this.warmKeyLight = new THREE.DirectionalLight(0xffe9ca, 1.55);
    this.warmKeyLight.position.set(-2.4, 3.9, 2.3);
    this.warmKeyLight.castShadow = true;
    this.warmKeyLight.shadow.mapSize.set(1024, 1024);
    this.warmKeyLight.shadow.camera.near = 0.5;
    this.warmKeyLight.shadow.camera.far = 12;
    this.warmKeyLight.shadow.camera.left = -2.4;
    this.warmKeyLight.shadow.camera.right = 2.4;
    this.warmKeyLight.shadow.camera.top = 2.4;
    this.warmKeyLight.shadow.camera.bottom = -2.0;
    this.warmKeyLight.shadow.bias = -0.0004;
    this.warmKeyLight.shadow.normalBias = 0.018;

    this.coolRimLight = new THREE.DirectionalLight(0xc2d8f2, 0.76);
    this.coolRimLight.position.set(3.4, 2.2, -2.8);

    // Warm industrial desk lamp pool over left mat, mug & notebook
    this.lampPoolLight = new THREE.PointLight(0xffcb84, 1.65, 3.6, 1.7);
    this.lampPoolLight.position.set(-0.96, 0.62, -0.34);

    // Soft ultrawide display bounce onto mechanical keyboard & walnut grain
    this.screenGlowLight = new THREE.PointLight(0xb59b75, 0.42, 2.8, 1.6);
    this.screenGlowLight.position.set(-0.06, 0.66, -0.18);

    this.scene.add(this.hemiLight, this.warmKeyLight, this.coolRimLight, this.lampPoolLight, this.screenGlowLight);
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
    this.steamMesh = new THREE.InstancedMesh(geo, this.steamMat, 6);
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

    // 1. Handcrafted Blender Desk
    loader.load('./models/builders_desk.glb', (gltf) => {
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
        obj.castShadow = !n.includes('deskmat');
        obj.receiveShadow = true;

        if (n.startsWith('lamp')) {
          this.lampMeshes.push(obj);
          if (n.includes('switch')) {
            this.lampSwitchObj = obj;
          }
        }
        if (n.includes('keyboard')) {
          this.keyboardHitMeshes.push(obj);
        }
        if (n.includes('headphone')) {
          this.headphoneHitMeshes.push(obj);
        }
        if (n.includes('notebook') || n.includes('pen')) {
          this.notebookHitMeshes.push(obj);
        }
        if (n.includes('workstationpc')) {
          this.pcHitMeshes.push(obj);
        }
        if (n.startsWith('keytype_') && obj instanceof THREE.Mesh) {
          const idxMatch = n.match(/keytype_(\d+)/);
          const idxNum = idxMatch ? Number(idxMatch[1]) : this.keycapEntries.length;
          this.keycapEntries.push({
            mesh: obj,
            baseY: obj.position.y,
            phaseOffset: idxNum * 1.63,
          });
        }

        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial) {
            if (m.name.includes('KeyboardRGB')) {
              this.keyboardRgbMat = m;
            } else if (m.name.includes('LampBulb')) {
              this.lampBulbMat = m;
            }
          }
        }
      });
      const hp = gltf.scene.getObjectByName('HeadphonesGroup');
      if (hp) this.headphoneGroup = hp;

      this.tracker.trackObject(gltf.scene);
      this.deskHolder.add(gltf.scene);
      this.recomputeBoundsAndFit();
    });

    // 2. Miniature Companion Robot on Desk (left beside monitor & lamp, front visor faces camera cleanly)
    loader.load('./models/companion_robot.glb', (gltf) => {
      if (this.disposed) return;
      gltf.scene.traverse((child) => {
        if (child.name.startsWith('Internal_')) {
          child.visible = false;
          return;
        }
        if (!(child instanceof THREE.Mesh)) return;
        child.castShadow = true;
        child.receiveShadow = true;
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

      this.tracker.trackObject(gltf.scene);
      this.miniRobotRoot.add(gltf.scene, oledPlane);
      this.miniRobotRoot.position.set(-1.08, 0.0, -0.02);
      this.miniRobotRoot.rotation.y = 0.46;
      this.miniRobotRoot.scale.setScalar(0.32);
      this.recomputeBoundsAndFit();
    });

    // 3. Miniature Creeper Figurine on Desk (right edge near headphones, clear of ultrawide monitor)
    loader.load('./models/creeper.glb', (gltf) => {
      if (this.disposed) return;
      gltf.scene.traverse((child) => {
        if (child.name === 'HeadPivot') this.miniCreeperHead = child;
        if (!(child instanceof THREE.Mesh)) return;
        child.castShadow = true;
        child.receiveShadow = true;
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
      this.miniCreeperRoot.position.set(0.96, 0.0, 0.10);
      this.miniCreeperRoot.rotation.y = -0.48;
      this.miniCreeperRoot.scale.setScalar(0.24);
      this.recomputeBoundsAndFit();
    });
  }

  private drawMonitorScreen(slideProgress: number, t: number): void {
    const ctx = this.screenCtx;
    if (!ctx) return;

    const W = 1280;
    const H = 540;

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

    this.screenTex.needsUpdate = true;
  }

  private drawMiniRobotOled(t: number, excited: boolean): void {
    const ctx = this.robotOledCtx;
    if (!ctx) return;

    ctx.fillStyle = '#05070c';
    ctx.fillRect(0, 0, 256, 160);

    const blinking = Math.sin(t * 2.1) > 0.965;
    ctx.strokeStyle = excited ? '#fde047' : '#34d399';
    ctx.fillStyle = excited ? '#fde047' : '#34d399';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';

    if (blinking) {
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
      this.fittedBasePos.z - px * 0.06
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

    // Gentle reveal settle entrance
    const revEase = THREE.MathUtils.smoothstep(this.revealProgress, 0, 1);
    this.workspaceRoot.position.y = (1 - revEase) * -0.18;

    this.applyCameraPose(this.localElapsed);

    // Occasional tactile keystrokes + warm bronze underglow breathe (zero harsh RGB rainbow)
    const slide = this.slides[this.slideIndex];
    if (this.keyWaveTimer > 0) {
      this.keyWaveTimer = Math.max(0, this.keyWaveTimer - dt);
    }
    const isTypingBurst = this.keyWaveTimer > 0 || (!reducedMotion && Math.sin(this.localElapsed * 0.42) > 0.78);
    if (this.keyboardRgbMat && !reducedMotion) {
      this.keyboardRgbMat.color.setHex(0xb59b75);
      this.keyboardRgbMat.emissive.setHex(0xb59b75);
      const pulseBoost = this.keyWaveTimer > 0 ? 0.35 : 0;
      this.keyboardRgbMat.emissiveIntensity = 0.62 + Math.sin(this.localElapsed * 1.1) * 0.12 + pulseBoost;
    }
    if (this.keycapEntries.length > 0 && !reducedMotion) {
      for (const k of this.keycapEntries) {
        if (isTypingBurst) {
          const strike = Math.max(0, Math.sin(this.localElapsed * 13.5 + k.phaseOffset));
          const tap = Math.pow(strike, 6);
          k.mesh.position.y = k.baseY - tap * 0.0065;
        } else {
          k.mesh.position.y = THREE.MathUtils.lerp(k.mesh.position.y, k.baseY, Math.min(1, dt * 14));
        }
      }
    }

    // Smooth Warm Lamp On <-> Soft Studio Daylight Lamp Off transition
    const targetLampBlend = this.isDaylightStudio ? 1 : 0;
    this.lampBlend = THREE.MathUtils.lerp(this.lampBlend, targetLampBlend, Math.min(1, dt * 5));
    if (this.lampSwitchObj) {
      this.lampSwitchObj.rotation.y = this.lampBlend * Math.PI * 0.65;
    }
    if (this.hemiLight && this.warmKeyLight && this.lampPoolLight && this.coolRimLight) {
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.88, 1.32, this.lampBlend);
      this.warmKeyLight.intensity = THREE.MathUtils.lerp(1.55, 1.88, this.lampBlend);
      this.warmKeyLight.color.setRGB(
        THREE.MathUtils.lerp(1.0, 0.96, this.lampBlend),
        THREE.MathUtils.lerp(0.914, 0.97, this.lampBlend),
        THREE.MathUtils.lerp(0.784, 1.0, this.lampBlend)
      );
      this.coolRimLight.intensity = THREE.MathUtils.lerp(0.76, 1.08, this.lampBlend);
      this.lampPoolLight.intensity = THREE.MathUtils.lerp(1.65, 0.14, this.lampBlend);
      if (this.lampBulbMat) {
        this.lampBulbMat.emissiveIntensity = THREE.MathUtils.lerp(2.6, 0.24, this.lampBlend);
      }
    }

    if (this.screenGlowLight) {
      this.screenGlowLight.color.setHex(slide.accentColor);
      this.screenGlowLight.intensity = 0.36 + Math.sin(this.localElapsed * 1.1) * 0.05;
    }

    // Restrained procedural coffee steam wisps above stoneware mug (-1.24, y, 0.34)
    if (this.steamMesh) {
      if (!this.isActive || reducedMotion) {
        this.steamMesh.count = 0;
      } else {
        this.steamMesh.count = 6;
        for (let i = 0; i < 6; i++) {
          const cycle = (this.localElapsed * 0.32 + i / 6) % 1;
          const fade = Math.sin(cycle * Math.PI);
          this.dummy.position.set(
            -1.24 + Math.sin(cycle * 5.2 + i * 1.7) * 0.024,
            0.165 + cycle * 0.17,
            0.34 + Math.cos(cycle * 4.1 + i * 1.1) * 0.018
          );
          this.dummy.rotation.set(0, this.camera.rotation.y, cycle * 0.8 + i);
          this.dummy.scale.setScalar(Math.max(0.01, (0.55 + cycle * 0.85) * fade));
          this.dummy.updateMatrix();
          this.steamMesh.setMatrixAt(i, this.dummy.matrix);
        }
        this.steamMesh.instanceMatrix.needsUpdate = true;
      }
    }

    // Monitor texture refresh (~15Hz while active for crisp progress bar without spamming uploads)
    const nowBucket = Math.floor(this.localElapsed * 15);
    if (nowBucket !== this.lastScreenDraw) {
      this.lastScreenDraw = nowBucket;
      this.drawMonitorScreen(this.slideTimer / this.slideDuration, this.localElapsed);
    }

    // Mini Robot curious idle & blink
    if (this.miniRobotRoot.children.length > 0 && !reducedMotion) {
      if (this.robotExcitedTimer > 0) this.robotExcitedTimer = Math.max(0, this.robotExcitedTimer - dt);
      const excited = this.robotExcitedTimer > 0;
      const bounce = excited ? Math.abs(Math.sin(this.localElapsed * 12)) * 0.045 : Math.sin(this.localElapsed * 1.9) * 0.006;
      this.miniRobotRoot.position.y = bounce;
      this.miniRobotRoot.rotation.y = 0.46 + Math.sin(this.localElapsed * 0.9) * 0.08 + this.springPos.x * 0.14;
      this.robotBlinkTimer += dt;
      if (this.robotBlinkTimer > 0.12) {
        this.robotBlinkTimer = 0;
        this.drawMiniRobotOled(this.localElapsed, excited);
      }
    }

    // Mini Creeper occasional curious head tilt + subtle attentive look on torch hover
    if (this.miniCreeperHead && !reducedMotion) {
      const targetHover = this.isCreeperHovered ? 1 : 0;
      this.creeperHoverBlend = THREE.MathUtils.lerp(this.creeperHoverBlend, targetHover, Math.min(1, dt * 8));
      this.miniCreeperHead.rotation.z = Math.sin(this.localElapsed * 0.85) * 0.11 + this.creeperHoverBlend * 0.14;
      this.miniCreeperHead.rotation.x = -this.creeperHoverBlend * 0.16;
      this.miniCreeperHead.rotation.y = -0.1 + this.springPos.x * 0.18 + this.creeperHoverBlend * 0.18;
    }

    // Headphones gentle settle micro-sway
    if (this.headphoneGroup && !reducedMotion) {
      this.headphoneGroup.rotation.y = Math.sin(this.localElapsed * 0.7) * 0.03;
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

  public dispose(): void {
    this.disposed = true;
    this.miniBurstPool.length = 0;
    this.tracker.disposeAll();
  }
}
