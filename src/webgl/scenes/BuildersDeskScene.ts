import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ResourceTracker } from '../core/ResourceTracker';
import type { SectionViewportScene, StageId, ViewportContext, WorkChapterId } from '../core/types';

export interface BuildersDeskOptions {
  reducedMotion?: boolean;
  onSelectProject?: (chapter: WorkChapterId) => void;
  onUnlockSandbox?: () => void;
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
    accentHex: '#d4a259',
    accentColor: 0xd4a259,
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
  private monitorHitBox: THREE.Object3D | null = null;
  private keyboardRgbMat: THREE.MeshStandardMaterial | null = null;
  private headphoneGroup: THREE.Object3D | null = null;
  private screenGlowLight!: THREE.PointLight;
  private hemiLight!: THREE.HemisphereLight;
  private warmKeyLight!: THREE.DirectionalLight;
  private coolRimLight!: THREE.DirectionalLight;
  private lampPoolLight!: THREE.PointLight;
  private lampBulbMat: THREE.MeshStandardMaterial | null = null;
  private readonly lampMeshes: THREE.Object3D[] = [];
  private readonly keyboardHitMeshes: THREE.Object3D[] = [];
  private readonly keycapEntries: Array<{ mesh: THREE.Mesh; baseY: number; phaseOffset: number }> = [];
  private isDaylightStudio = false;
  private lampBlend = 0;
  private keyWaveTimer = 0;
  private creeperClickCount = 0;
  private creeperLastClickAt = 0;

  // Monitor Dynamic Screen Texture
  private readonly screenCanvas: HTMLCanvasElement;
  private readonly screenCtx: CanvasRenderingContext2D | null;
  private readonly screenTex: THREE.CanvasTexture;
  private readonly slides: ProjectSlide[];
  private slideIndex = 0;
  private slideTimer = 0;
  private readonly slideDuration = 4.6;
  private lastScreenDraw = -1;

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
  private isMobile = false;
  private isActive = true;
  private isHoveringInteractive = false;
  private disposed = false;
  private localElapsed = 0;

  private readonly baseCamPos = new THREE.Vector3(2.46, 2.08, 3.36);
  private readonly baseLookAt = new THREE.Vector3(0.0, 0.30, -0.04);
  private readonly monitorFocusPos = new THREE.Vector3(0.08, 0.88, 1.28);
  private readonly monitorFocusLook = new THREE.Vector3(-0.08, 0.72, -0.44);

  private readonly onSelectProject?: (chapter: WorkChapterId) => void;
  private readonly onUnlockSandbox?: () => void;

  constructor(options: BuildersDeskOptions = {}) {
    this.reducedMotion =
      options.reducedMotion ??
      (typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    this.onSelectProject = options.onSelectProject;
    this.onUnlockSandbox = options.onUnlockSandbox;

    this.slides = SLIDES.map((s) => ({ ...s, imageEl: null, imageLoaded: false }));
    this.preloadSlideScreenshots();

    this.screenCanvas = document.createElement('canvas');
    this.screenCanvas.width = 1024;
    this.screenCanvas.height = 576;
    this.screenCtx = this.screenCanvas.getContext('2d');
    this.screenTex = this.tracker.trackTexture(new THREE.CanvasTexture(this.screenCanvas));
    this.screenTex.flipY = false;
    this.screenTex.colorSpace = THREE.SRGBColorSpace;
    this.screenTex.anisotropy = 4;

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
    this.loadAssets();

    this.drawMonitorScreen(0, 0);
    this.drawMiniRobotOled(0, false);
    this.applyCameraPose(0);
  }

  public init(ctx: ViewportContext): void {
    this.reducedMotion = ctx.reducedMotion;
    this.isMobile = ctx.isMobile;
    if (ctx.envTexture) {
      this.scene.environment = ctx.envTexture;
      this.scene.environmentIntensity = 0.55;
    }
    this.applyCameraPose(0);
  }

  public resize(_width: number, _height: number, _dpr: number, aspect: number): void {
    const safeAspect = Math.max(0.25, aspect);
    this.camera.aspect = safeAspect;
    this.camera.fov = safeAspect < 0.95 ? 40 : 35;
    this.camera.updateProjectionMatrix();
  }

  public setActive(active: boolean): void {
    this.isActive = active;
    if (!active) {
      this.targetPointer.set(0, 0);
      this.isHoveringInteractive = false;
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
      const now = performance.now();
      if (now - this.creeperLastClickAt <= 2600) {
        this.creeperClickCount += 1;
      } else {
        this.creeperClickCount = 1;
      }
      this.creeperLastClickAt = now;
      if (this.creeperClickCount >= 3) {
        this.creeperClickCount = 0;
        this.onUnlockSandbox?.();
      }
      return null;
    }

    if (this.miniRobotRoot.children.length > 0 && this.raycaster.intersectObject(this.miniRobotRoot, true).length > 0) {
      this.robotExcitedTimer = 1.6;
      return null;
    }

    if (this.lampMeshes.length > 0 && this.raycaster.intersectObjects(this.lampMeshes, true).length > 0) {
      this.isDaylightStudio = !this.isDaylightStudio;
      return null;
    }

    if (this.keyboardHitMeshes.length > 0 && this.raycaster.intersectObjects(this.keyboardHitMeshes, true).length > 0) {
      this.keyWaveTimer = 1.8;
      return null;
    }

    return null;
  }

  /** Returns true when cursor hovers clickable monitor, lamp, keyboard, or desk figurines. */
  public checkHover(nx: number, ny: number): boolean {
    if (!this.isActive) return false;
    this.pointerNdc.set(nx, ny);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const targets: THREE.Object3D[] = [];
    if (this.monitorHitBox) targets.push(this.monitorHitBox);
    if (this.miniCreeperRoot.children.length) targets.push(this.miniCreeperRoot);
    if (this.miniRobotRoot.children.length) targets.push(this.miniRobotRoot);
    targets.push(...this.lampMeshes, ...this.keyboardHitMeshes);
    this.isHoveringInteractive =
      targets.length > 0 && this.raycaster.intersectObjects(targets, true).length > 0;
    return this.isHoveringInteractive;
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
    this.hemiLight = new THREE.HemisphereLight(0xf8f6f0, 0x161922, 0.85);
    this.warmKeyLight = new THREE.DirectionalLight(0xffe9c8, 1.55);
    this.warmKeyLight.position.set(-2.4, 3.8, 2.2);
    this.warmKeyLight.castShadow = true;
    this.warmKeyLight.shadow.mapSize.set(512, 512);
    this.warmKeyLight.shadow.camera.near = 0.5;
    this.warmKeyLight.shadow.camera.far = 12;
    this.warmKeyLight.shadow.camera.left = -2.4;
    this.warmKeyLight.shadow.camera.right = 2.4;
    this.warmKeyLight.shadow.camera.top = 2.4;
    this.warmKeyLight.shadow.camera.bottom = -2.0;
    this.warmKeyLight.shadow.bias = -0.0005;

    this.coolRimLight = new THREE.DirectionalLight(0x93c5fd, 0.72);
    this.coolRimLight.position.set(3.2, 2.2, -2.6);

    // Subtle desk lamp warm pool on left-front mat & mug
    this.lampPoolLight = new THREE.PointLight(0xffcf88, 1.15, 3.2, 1.8);
    this.lampPoolLight.position.set(-0.98, 0.70, -0.36);

    // Soft monitor screen bounce light onto mechanical keyboard
    this.screenGlowLight = new THREE.PointLight(0x4ade80, 0.52, 2.6, 1.6);
    this.screenGlowLight.position.set(-0.08, 0.65, -0.18);

    this.scene.add(this.hemiLight, this.warmKeyLight, this.coolRimLight, this.lampPoolLight, this.screenGlowLight);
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
    const origin = new THREE.Vector3(0.92, 0.24, -0.22);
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
        }
        if (n.includes('keyboard')) {
          this.keyboardHitMeshes.push(obj);
        }
        if (n.startsWith('key') && !n.includes('keyboard') && obj instanceof THREE.Mesh) {
          this.keycapEntries.push({
            mesh: obj,
            baseY: obj.position.y,
            phaseOffset: obj.position.x * 2.4 + obj.position.z * 1.7,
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
    });

    // 2. Miniature Companion Robot on Desk (left-rear next to monitor)
    loader.load('./models/companion_robot.glb', (gltf) => {
      if (this.disposed) return;
      gltf.scene.rotation.y = Math.PI;
      gltf.scene.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        child.castShadow = true;
        child.receiveShadow = true;
      });
      const oledPlane = new THREE.Mesh(
        this.tracker.trackGeometry(new THREE.PlaneGeometry(0.74, 0.44)),
        this.tracker.trackMaterial(new THREE.MeshBasicMaterial({ map: this.robotOledTex }))
      );
      oledPlane.position.set(0, 0.82, 0.506);

      this.tracker.trackObject(gltf.scene);
      this.miniRobotRoot.add(gltf.scene, oledPlane);
      this.miniRobotRoot.position.set(-1.12, 0.0, -0.02);
      this.miniRobotRoot.rotation.y = 0.46;
      this.miniRobotRoot.scale.setScalar(0.32);
    });

    // 3. Miniature Creeper Figurine on Desk (right of keyboard/mouse)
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
      this.miniCreeperRoot.position.set(0.92, 0.0, -0.22);
      this.miniCreeperRoot.rotation.y = -0.42;
      this.miniCreeperRoot.scale.setScalar(0.24);
    });
  }

  private drawMonitorScreen(slideProgress: number, _t: number): void {
    const ctx = this.screenCtx;
    if (!ctx) return;

    const slide = this.slides[this.slideIndex];
    const nextSlide = this.slides[(this.slideIndex + 1) % this.slides.length];
    const W = 1024;
    const H = 576;

    // Background dark studio bezel canvas
    ctx.fillStyle = '#0d1016';
    ctx.fillRect(0, 0, W, H);

    // Subtle top window chrome bar
    ctx.fillStyle = '#151923';
    ctx.fillRect(0, 0, W, 46);
    const dotColors = ['#ef4444', '#f59e0b', '#10b981'];
    dotColors.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(28 + i * 20, 23, 5.5, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.font = '600 17px "IBM Plex Mono", monospace';
    ctx.fillStyle = '#9ca3af';
    ctx.textAlign = 'center';
    ctx.fillText(`www.ayusharya.online // ${slide.id}`, W * 0.5, 29);

    ctx.fillStyle = slide.accentHex;
    ctx.textAlign = 'right';
    ctx.fillText('CLICK SCREEN TO OPEN →', W - 26, 29);

    // Crossfade transition near end of slide
    const crossAlpha = slideProgress > 0.88 ? (slideProgress - 0.88) / 0.12 : 0;

    const drawProjectCard = (s: ProjectSlide, alpha: number) => {
      if (alpha <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = alpha;

      // Project image frame on right half if screenshot exists
      if (s.imageLoaded && s.imageEl) {
        const imgW = s.imageEl.width || 1;
        const imgH = s.imageEl.height || 1;
        const boxX = 500;
        const boxY = 74;
        const boxW = 492;
        const boxH = 446;
        const scale = Math.min(boxW / imgW, boxH / imgH);
        const dw = imgW * scale;
        const dh = imgH * scale;
        const dx = boxX + (boxW - dw) * 0.5;
        const dy = boxY + (boxH - dh) * 0.5;

        ctx.fillStyle = '#161b26';
        ctx.fillRect(boxX, boxY, boxW, boxH);
        ctx.drawImage(s.imageEl, dx, dy, dw, dh);
        ctx.strokeStyle = 'rgba(216, 210, 197, 0.22)';
        ctx.lineWidth = 2;
        ctx.strokeRect(boxX, boxY, boxW, boxH);
      } else {
        // Companion robotics schematic preview inside monitor
        ctx.fillStyle = '#121620';
        ctx.fillRect(500, 74, 492, 446);
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(500, 74, 492, 446);

        // Mini stylized OLED expression preview inside monitor
        ctx.fillStyle = '#05070b';
        ctx.fillRect(584, 174, 324, 210);
        ctx.strokeStyle = '#d4a259';
        ctx.strokeRect(584, 174, 324, 210);

        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(690, 268, 28, Math.PI, 0);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(802, 268, 28, Math.PI, 0);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(746, 304, 24, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();

        ctx.font = '600 18px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#f87171';
        ctx.textAlign = 'center';
        ctx.fillText('10 OLED EXPRESSIONS · POKE x5', 746, 448);
      }

      // Left typography inside monitor screen
      ctx.textAlign = 'left';
      ctx.font = '600 19px "IBM Plex Mono", monospace';
      ctx.fillStyle = s.accentHex;
      ctx.fillText(s.code, 42, 136);

      ctx.font = '800 44px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#f3f1eb';
      const words = s.title.split(' ');
      let line = '';
      let ly = 212;
      for (const w of words) {
        const test = line ? `${line} ${w}` : w;
        if (ctx.measureText(test).width > 420 && line) {
          ctx.fillText(line, 42, ly);
          line = w;
          ly += 54;
        } else {
          line = test;
        }
      }
      if (line) ctx.fillText(line, 42, ly);

      ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#a8a397';
      ctx.fillText(s.subtitle, 42, ly + 58);

      // Interactive CTA badge inside screen
      ctx.fillStyle = s.accentHex;
      ctx.fillRect(42, 434, 232, 52);
      ctx.fillStyle = '#080b10';
      ctx.font = '700 19px "IBM Plex Mono", monospace';
      ctx.fillText('EXPLORE PROJECT →', 60, 467);

      ctx.restore();
    };

    drawProjectCard(slide, 1 - crossAlpha);
    if (crossAlpha > 0) {
      drawProjectCard(nextSlide, crossAlpha);
    }

    // Bottom slide progress bar
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, H - 6, W, 6);
    ctx.fillStyle = slide.accentHex;
    ctx.fillRect(0, H - 6, W * slideProgress, 6);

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
    const mobileScale = this.isMobile ? 1.14 : 1;
    const zoom = THREE.MathUtils.smoothstep(this.smoothScrollProgress, 0, 1);

    const restPos = new THREE.Vector3(
      this.baseCamPos.x * mobileScale + px * 0.24,
      this.baseCamPos.y * mobileScale + py * 0.14 + Math.sin(t * 0.45) * (this.reducedMotion ? 0 : 0.014),
      this.baseCamPos.z * mobileScale - px * 0.08
    );
    const restLook = new THREE.Vector3(
      this.baseLookAt.x + px * 0.04,
      this.baseLookAt.y,
      this.baseLookAt.z
    );

    this.camera.position.lerpVectors(restPos, this.monitorFocusPos, zoom);
    const finalLook = new THREE.Vector3().lerpVectors(restLook, this.monitorFocusLook, zoom);
    this.camera.lookAt(finalLook);
  }

  public update(_elapsed: number, dt: number, reducedMotion: boolean): void {
    this.reducedMotion = reducedMotion;

    if (!reducedMotion) {
      this.localElapsed += dt;
      this.slideTimer += dt;
      if (this.slideTimer >= this.slideDuration) {
        this.slideTimer = 0;
        this.slideIndex = (this.slideIndex + 1) % this.slides.length;
      }
    }

    // Smooth camera scroll dolly toward monitor
    this.smoothScrollProgress = THREE.MathUtils.lerp(
      this.smoothScrollProgress,
      this.scrollMonitorProgress,
      Math.min(1, dt * 8)
    );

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

    // Mechanical keyboard calm RGB color breathe + subtle typing keycap wave + lamp/screen sync
    const slide = this.slides[this.slideIndex];
    if (this.keyWaveTimer > 0) {
      this.keyWaveTimer = Math.max(0, this.keyWaveTimer - dt);
    }
    const isTyping = this.keyWaveTimer > 0 || (!reducedMotion && Math.sin(this.localElapsed * 0.45) > 0.72);
    if (this.keyboardRgbMat && !reducedMotion) {
      const hue = (0.42 + Math.sin(this.localElapsed * 0.35) * 0.09 + 1) % 1;
      this.keyboardRgbMat.color.setHSL(hue, 0.7, 0.56);
      this.keyboardRgbMat.emissive.setHSL(hue, 0.72, 0.52);
      const pulseBoost = this.keyWaveTimer > 0 ? 0.55 : 0;
      this.keyboardRgbMat.emissiveIntensity = 1.15 + Math.sin(this.localElapsed * 1.4) * 0.25 + pulseBoost;
    }
    if (this.keycapEntries.length > 0 && !reducedMotion) {
      for (const k of this.keycapEntries) {
        if (isTyping) {
          const w = Math.max(0, Math.sin(this.localElapsed * 11.5 + k.phaseOffset));
          k.mesh.position.y = k.baseY - w * w * 0.0045;
        } else {
          k.mesh.position.y = THREE.MathUtils.lerp(k.mesh.position.y, k.baseY, Math.min(1, dt * 12));
        }
      }
    }

    // Smooth Night-Studio <-> Daylight-Studio desk lamp transition
    const targetLampBlend = this.isDaylightStudio ? 1 : 0;
    this.lampBlend = THREE.MathUtils.lerp(this.lampBlend, targetLampBlend, Math.min(1, dt * 5));
    if (this.hemiLight && this.warmKeyLight && this.lampPoolLight && this.coolRimLight) {
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.85, 1.38, this.lampBlend);
      this.warmKeyLight.intensity = THREE.MathUtils.lerp(1.55, 1.95, this.lampBlend);
      this.warmKeyLight.color.setRGB(
        THREE.MathUtils.lerp(1.0, 0.96, this.lampBlend),
        THREE.MathUtils.lerp(0.914, 0.97, this.lampBlend),
        THREE.MathUtils.lerp(0.784, 1.0, this.lampBlend)
      );
      this.coolRimLight.intensity = THREE.MathUtils.lerp(0.72, 1.12, this.lampBlend);
      this.lampPoolLight.intensity = THREE.MathUtils.lerp(1.15, 0.18, this.lampBlend);
      if (this.lampBulbMat) {
        this.lampBulbMat.emissiveIntensity = THREE.MathUtils.lerp(2.6, 0.35, this.lampBlend);
      }
    }

    if (this.screenGlowLight) {
      this.screenGlowLight.color.setHex(slide.accentColor);
      this.screenGlowLight.intensity = 0.45 + Math.sin(this.localElapsed * 1.2) * 0.08;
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

    // Mini Creeper occasional curious head tilt
    if (this.miniCreeperHead && !reducedMotion) {
      this.miniCreeperHead.rotation.z = Math.sin(this.localElapsed * 0.85) * 0.11;
      this.miniCreeperHead.rotation.y = -0.1 + this.springPos.x * 0.18;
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
