import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { IntroController, type IntroSnapshot } from '../../core/IntroController';
import { ResourceTracker } from '../core/ResourceTracker';
import type { SectionViewportScene, StageId, ViewportContext } from '../core/types';

interface VoxelDebris {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  scale: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
  gravity: number;
}

interface SmokeVoxel {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  startScale: number;
  maxScale: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

interface DriftVoxel {
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  ctrlPos: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  baseScale: number;
  delay: number;
  color: THREE.Color;
}

interface CloudCluster {
  group: THREE.Group;
  baseX: number;
  speed: number;
}

export interface CreeperHeroOptions {
  reducedMotion?: boolean;
  introController?: IntroController;
  onBubble?: (msg: string | null) => void;
  onIntroComplete?: (skipped: boolean) => void;
}

const DISSOLVE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const DISSOLVE_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D tWorld;
  uniform float uProgress;
  uniform float uAspect;
  uniform float uBlastWave;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    vec2 aspectUv = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.48);
    float radialDist = length(aspectUv);

    // Multi-scale chunky voxel grid (aspect-square cells)
    vec2 gridCoarse = floor(vec2(vUv.x * 26.0 * uAspect, vUv.y * 26.0));
    vec2 gridFine = floor(vec2(vUv.x * 52.0 * uAspect, vUv.y * 52.0));
    float nCoarse = hash21(gridCoarse);
    float nFine = hash21(gridFine + 19.37);

    // Subtle radial shockwave UV ripple right before block cutout
    float ringDist = abs(radialDist - uBlastWave * 1.15);
    float ripple = exp(-ringDist * 18.0) * (1.0 - smoothstep(0.65, 1.0, uProgress)) * 0.014;
    vec2 dir = radialDist > 0.001 ? normalize(aspectUv) : vec2(0.0);
    vec2 sampleUv = clamp(vUv + dir * ripple, 0.002, 0.998);

    vec4 worldTexel = texture2D(tWorld, sampleUv);

    // Outward radial feathered voxel dissolve (smooth alpha ramp instead of harsh snap cutoff)
    float threshold = clamp(radialDist * 0.48 + nCoarse * 0.28 + nFine * 0.14, 0.0, 0.92);
    float sweep = uProgress * 1.18;

    float revealAlpha = 1.0 - smoothstep(threshold - 0.12, threshold + 0.11, sweep);
    if (revealAlpha <= 0.004) {
      discard;
    }

    // Subtle warm ivory & soft sage atmospheric glow along dissolving voxel edge
    float edgeBand = smoothstep(threshold - 0.14, threshold - 0.01, sweep) * (1.0 - smoothstep(threshold, threshold + 0.11, sweep));
    vec3 edgeColor = mix(vec3(0.42, 0.88, 0.68), vec3(0.95, 0.89, 0.74), nFine);
    vec3 finalRgb = mix(worldTexel.rgb, edgeColor, edgeBand * 0.42);

    gl_FragColor = vec4(finalRgb, revealAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSunDir;
  varying vec3 vWorldDir;

  void main() {
    vec3 d = normalize(vWorldDir);
    float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
    float up = clamp(d.y, 0.0, 1.0);

    vec3 horizon = vec3(0.95, 0.87, 0.72);
    vec3 midSky = vec3(0.50, 0.76, 0.94);
    vec3 zenith = vec3(0.24, 0.52, 0.84);

    vec3 sky = mix(horizon, midSky, smoothstep(0.0, 0.32, up));
    sky = mix(sky, zenith, smoothstep(0.26, 0.88, up));

    // Soft warm sun halo
    float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
    sky += vec3(1.0, 0.88, 0.64) * pow(sunAmt, 14.0) * 0.42;
    sky += vec3(1.0, 0.96, 0.86) * smoothstep(0.996, 0.9992, sunAmt) * 0.75;

    // Subtle below-horizon warm mist blend
    sky = mix(vec3(0.84, 0.90, 0.92), sky, smoothstep(0.42, 0.52, h));

    gl_FragColor = vec4(sky, 1.0);
  }
`;

/**
 * Fullscreen opening cinematic: "THE UNEXPECTED ENCOUNTER" (0.0-3.5s wall-clock).
 *
 * Choreography:
 * - 0.0-0.7s Arrival: sweeping camera reveal of sunny voxel diorama (stepped grass/dirt/stone,
 *   oak tree canopy, pixel flowers, drifting cumulus clouds, depth fog, golden sunlight).
 * - 0.7-1.5s Encounter: Creeper spots camera, tilts head, walks briskly in 4-legged alternation.
 * - 1.5-2.3s Suspense: foreground pause, swell, gentle tremor + controlled brightness charge,
 *   subtle camera retreat, bold "OH NO." cue.
 * - 2.3-2.9s Explosion: multi-layer GPU-instanced textured grass/dirt/stone debris + creeper shards +
 *   pixelated smoke puffs + radial pressure wave + fullscreen GLSL block-dissolve shader mask.
 * - 2.9-3.5s Identity Reveal: debris clears while trailing voxels drift toward right-hand HeroArtwork
 *   as AYUSH ARYA. reveals (REVEAL -> COMPLETE). Full GPU & DOM cleanup on finish/skip.
 */
export class CreeperHero implements SectionViewportScene {
  public readonly id: StageId = 'intro';
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;
  public clearColor: THREE.ColorRepresentation = 0x0b0c10;
  public clearAlpha = 1;
  public readonly intro: IntroController;

  private readonly tracker = new ResourceTracker();
  private readonly worldGroup = new THREE.Group();
  private readonly dioramaGroup = new THREE.Group();
  private readonly creeperRoot = new THREE.Group();
  private readonly fxGroup = new THREE.Group();

  private bodyPivot: THREE.Object3D | null = null;
  private torsoPivot: THREE.Object3D | null = null;
  private headPivot: THREE.Object3D | null = null;
  private legFL: THREE.Object3D | null = null;
  private legFR: THREE.Object3D | null = null;
  private legBL: THREE.Object3D | null = null;
  private legBR: THREE.Object3D | null = null;
  private readonly creeperMats: THREE.MeshStandardMaterial[] = [];

  private renderer: THREE.WebGLRenderer | null = null;
  private worldFog: THREE.Fog | null = null;
  private skyDome: THREE.Mesh | null = null;
  private contactShadow: THREE.Mesh | null = null;
  private blastFlashLight: THREE.PointLight | null = null;
  private shockwaveRing: THREE.Mesh | null = null;
  private shockwaveMat: THREE.MeshBasicMaterial | null = null;

  private dissolveRT: THREE.WebGLRenderTarget | null = null;
  private dissolveQuad: THREE.Mesh | null = null;
  private dissolveUniforms: {
    tWorld: { value: THREE.Texture | null };
    uProgress: { value: number };
    uAspect: { value: number };
    uBlastWave: { value: number };
  } | null = null;
  private snapshotCaptured = false;

  // Multi-layer GPU-instanced blast systems
  private grassDebrisMesh: THREE.InstancedMesh | null = null;
  private dirtDebrisMesh: THREE.InstancedMesh | null = null;
  private stoneDebrisMesh: THREE.InstancedMesh | null = null;
  private shardDebrisMesh: THREE.InstancedMesh | null = null;
  private smokeInstanced: THREE.InstancedMesh | null = null;
  private driftInstanced: THREE.InstancedMesh | null = null;

  private readonly grassDebris: VoxelDebris[] = [];
  private readonly dirtDebris: VoxelDebris[] = [];
  private readonly stoneDebris: VoxelDebris[] = [];
  private readonly shardDebris: VoxelDebris[] = [];
  private readonly smokeParticles: SmokeVoxel[] = [];
  private readonly driftVoxels: DriftVoxel[] = [];
  private readonly clouds: CloudCluster[] = [];

  private readonly dummy = new THREE.Object3D();
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpCamPos = new THREE.Vector3();
  private readonly tmpLookAt = new THREE.Vector3();
  private readonly hoverRaycaster = new THREE.Raycaster();
  private readonly hoverNdc = new THREE.Vector2();

  private reducedMotion: boolean;
  private isMobile = false;
  private localElapsed = 0;
  private blastFired = false;
  private driftSpawned = false;
  private hasCleanedUpCinematic = false;
  private viewportWidth = 1280;
  private viewportHeight = 720;
  private viewportAspect = 16 / 9;
  private targetParallaxX = 0;
  private targetParallaxY = 0;
  private parallaxX = 0;
  private parallaxY = 0;

  constructor(options: CreeperHeroOptions = {}) {
    this.reducedMotion =
      options.reducedMotion ??
      (typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 80);
    this.camera.position.set(0.12, 1.48, 4.75);
    this.camera.lookAt(0, 0.92, -1.2);

    this.intro =
      options.introController ??
      new IntroController({
        reducedMotion: this.reducedMotion,
        waitForReady: true,
        readyTimeoutMs: 1500,
        onComplete: options.onIntroComplete,
      });

    if (this.intro.isComplete()) {
      this.hasCleanedUpCinematic = true;
      this.clearAlpha = 0;
      return;
    }

    this.worldFog = new THREE.Fog(0xdbe8ec, 9.5, 27);
    this.scene.fog = this.worldFog;
    this.scene.add(this.worldGroup, this.fxGroup);

    this.buildSkyAndLighting();
    this.buildDiorama();
    this.buildContactShadow();
    this.buildExplosionLayers();
    this.buildDissolveMask();

    this.creeperRoot.position.set(0.18, 0, -2.95);
    this.creeperRoot.rotation.y = 0.44;
    this.dioramaGroup.add(this.creeperRoot);
    this.worldGroup.add(this.dioramaGroup);

    this.loadCreeperModel();
  }

  public init(ctx: ViewportContext): void {
    this.renderer = ctx.renderer;
    this.reducedMotion = ctx.reducedMotion;
    this.isMobile = ctx.isMobile;
    if (this.hasCleanedUpCinematic) return;
    if (ctx.envTexture) {
      this.scene.environment = ctx.envTexture;
      this.scene.environmentIntensity = 0.35;
    }
    this.prewarmShaders();
  }

  private prewarmShaders(): void {
    if (!this.renderer || this.hasCleanedUpCinematic) return;
    if (!this.dissolveRT) {
      const rtW = Math.min(960, Math.max(320, Math.round(this.viewportWidth * 0.75)));
      const rtH = Math.min(540, Math.max(240, Math.round(this.viewportHeight * 0.75)));
      this.dissolveRT = new THREE.WebGLRenderTarget(rtW, rtH, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
      });
    }
    if (this.dissolveQuad && this.dissolveUniforms) {
      this.dissolveUniforms.tWorld.value = this.dissolveRT.texture;
      const prevVis = this.dissolveQuad.visible;
      this.dissolveQuad.visible = true;
      void this.renderer.compileAsync(this.scene, this.camera).finally(() => {
        if (!this.hasCleanedUpCinematic && this.dissolveQuad) {
          this.dissolveQuad.visible = prevVis;
        }
      });
    }
  }

  public setActive(_active: boolean): void {
    // Wall-clock intro runs independently of scroll state and active section.
  }

  public isFullscreenActive(): boolean {
    if (this.hasCleanedUpCinematic) return false;
    return !this.intro.isComplete();
  }

  public resize(width: number, height: number, _dpr: number, aspect: number): void {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    this.isMobile = width < 768;
    const safeAspect = aspect > 0 ? aspect : this.viewportWidth / this.viewportHeight;
    this.viewportAspect = safeAspect;
    this.camera.fov = this.getFramingProfile().fov;
    this.camera.aspect = safeAspect;
    this.camera.updateProjectionMatrix();
    if (this.dissolveUniforms) {
      this.dissolveUniforms.uAspect.value = safeAspect;
    }
  }

  public setPointer(nx: number, ny: number): void {
    if (this.isMobile || this.reducedMotion) {
      this.targetParallaxX = 0;
      this.targetParallaxY = 0;
      return;
    }
    this.targetParallaxX = THREE.MathUtils.clamp(nx, -1, 1);
    this.targetParallaxY = THREE.MathUtils.clamp(ny, -1, 1);
  }

  private getFramingProfile(): {
    fov: number;
    zOffset: number;
    yOffset: number;
    lookYOffset: number;
    arrivalStartX: number;
  } {
    const w = this.viewportWidth;
    const a = this.viewportAspect;
    if (w < 640 || a < 0.72) {
      const narrowExtra = Math.min(0.85, Math.max(0, (0.68 - a) * 2.0));
      return {
        fov: 52,
        zOffset: 1.5 + narrowExtra,
        yOffset: 0.18,
        lookYOffset: 0.14,
        arrivalStartX: -0.45,
      };
    }
    if (w < 1024 || a < 1.15) {
      const portraitPad = a < 0.95 ? 1.15 : 0.55;
      return {
        fov: 45,
        zOffset: portraitPad,
        yOffset: a < 0.95 ? 0.14 : 0.06,
        lookYOffset: a < 0.95 ? 0.09 : 0.04,
        arrivalStartX: -0.72,
      };
    }
    return {
      fov: 40,
      zOffset: 0,
      yOffset: 0,
      lookYOffset: 0,
      arrivalStartX: -1.05,
    };
  }

  /** Returns true when cursor hovers the intro Creeper character before blast. */
  public checkHover(nx: number, ny: number): boolean {
    if (this.hasCleanedUpCinematic || !this.worldGroup.visible || !this.creeperRoot.visible) {
      return false;
    }
    const snap = this.intro.getSnapshot();
    if (snap.state === 'BLAST' || snap.state === 'REVEAL' || snap.state === 'COMPLETE') {
      return false;
    }
    this.hoverNdc.set(nx, ny);
    this.hoverRaycaster.setFromCamera(this.hoverNdc, this.camera);
    return this.hoverRaycaster.intersectObject(this.creeperRoot, true).length > 0;
  }

  /** Retained for safe backwards compatibility. */
  public poke(): boolean {
    return false;
  }

  public skipIntro(): void {
    this.intro.skip();
    this.cleanupCinematic();
  }

  public update(_elapsed: number, dt: number, reducedMotion: boolean): void {
    this.reducedMotion = reducedMotion;
    if (this.hasCleanedUpCinematic) return;

    const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);
    this.localElapsed += clampedDt;

    const snap = this.intro.update(clampedDt);
    if (this.intro.isComplete() || snap.state === 'COMPLETE' || snap.skipped) {
      this.cleanupCinematic();
      return;
    }

    this.updateClouds(clampedDt);
    this.updateIntroChoreography(snap, clampedDt);
    this.updateParticleLayers(clampedDt, snap);
    this.updateContactShadow();
  }

  private buildSkyAndLighting(): void {
    const skyGeo = this.tracker.trackGeometry(new THREE.SphereGeometry(42, 24, 16));
    const sunDir = new THREE.Vector3(-6.5, 9.2, 5.2).normalize();
    const skyMat = this.tracker.trackMaterial(
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX_SHADER,
        fragmentShader: SKY_FRAGMENT_SHADER,
        uniforms: {
          uSunDir: { value: sunDir },
        },
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      })
    );
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.skyDome.renderOrder = -10;
    this.worldGroup.add(this.skyDome);

    const hemi = new THREE.HemisphereLight(0xbbe2fa, 0x5c4734, 0.88);
    const sun = new THREE.DirectionalLight(0xfff0cc, 1.85);
    sun.position.set(-6.5, 9.2, 5.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(512, 512);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 26;
    sun.shadow.camera.left = -7;
    sun.shadow.camera.right = 7;
    sun.shadow.camera.top = 7;
    sun.shadow.camera.bottom = -7;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;

    const coolRim = new THREE.DirectionalLight(0xa5d8ff, 0.45);
    coolRim.position.set(5.5, 4.2, -5.0);

    this.worldGroup.add(hemi, sun, coolRim);
  }

  private createPixelTexture(
    size: number,
    pixelFn: (x: number, y: number, rng: () => number) => number,
    seed = 1337
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(size, size);

    let s = seed >>> 0;
    const rng = () => {
      s = (1664525 * s + 1013904223) >>> 0;
      return s / 4294967296;
    };

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const hex = pixelFn(x, y, rng);
        const idx = (y * size + x) * 4;
        img.data[idx] = (hex >> 16) & 255;
        img.data[idx + 1] = (hex >> 8) & 255;
        img.data[idx + 2] = hex & 255;
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return this.tracker.trackTexture(tex);
  }

  private buildVoxelMaterials(): {
    grassMats: THREE.MeshStandardMaterial[];
    dirtMat: THREE.MeshStandardMaterial;
    stoneMat: THREE.MeshStandardMaterial;
    oakBarkMat: THREE.MeshStandardMaterial;
    oakLeafMat: THREE.MeshStandardMaterial;
  } {
    const grassTopColors = [0x4c9e35, 0x56ab3d, 0x428b2c, 0x62b846, 0x3b7e26];
    const dirtColors = [0x704b32, 0x5f3e28, 0x7e573b, 0x503421];
    const stoneColors = [0x767874, 0x646662, 0x868883, 0x555753];
    const barkColors = [0x68482d, 0x543821, 0x765436, 0x452d19];
    const leafColors = [0x357d26, 0x439631, 0x29621d, 0x52a83d, 0x204d16];

    const grassTopTex = this.createPixelTexture(
      16,
      (_x, _y, rng) => grassTopColors[Math.floor(rng() * grassTopColors.length)],
      101
    );
    const dirtTex = this.createPixelTexture(
      16,
      (_x, _y, rng) => dirtColors[Math.floor(rng() * dirtColors.length)],
      202
    );
    const grassSideTex = this.createPixelTexture(
      16,
      (x, y, rng) => {
        const overhang = 3 + ((x * 5 + (x % 3)) % 3);
        if (y < overhang) {
          return grassTopColors[Math.floor(rng() * grassTopColors.length)];
        }
        return dirtColors[Math.floor(rng() * dirtColors.length)];
      },
      303
    );
    const stoneTex = this.createPixelTexture(
      16,
      (x, y, rng) => {
        if (y % 4 === 0 && rng() < 0.45) return 0x585a56;
        return stoneColors[Math.floor(rng() * stoneColors.length)] + (x % 2 === 0 ? 0 : 0);
      },
      404
    );
    const barkTex = this.createPixelTexture(
      16,
      (x, _y, rng) => (x % 3 === 0 ? barkColors[1] : barkColors[Math.floor(rng() * barkColors.length)]),
      505
    );
    const leafTex = this.createPixelTexture(
      16,
      (_x, _y, rng) => leafColors[Math.floor(rng() * leafColors.length)],
      606
    );

    const grassSideMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ map: grassSideTex, roughness: 0.88, metalness: 0.02 })
    );
    const grassTopMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ map: grassTopTex, roughness: 0.85, metalness: 0.02 })
    );
    const dirtMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ map: dirtTex, roughness: 0.92, metalness: 0.01 })
    );
    const stoneMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.86, metalness: 0.04 })
    );
    const oakBarkMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.9, metalness: 0.02 })
    );
    const oakLeafMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ map: leafTex, roughness: 0.84, metalness: 0.01 })
    );

    return {
      grassMats: [grassSideMat, grassSideMat, grassTopMat, dirtMat, grassSideMat, grassSideMat],
      dirtMat,
      stoneMat,
      oakBarkMat,
      oakLeafMat,
    };
  }

  private buildDiorama(): void {
    const B = 0.5;
    const mats = this.buildVoxelMaterials();
    const blockGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(B, B, B));

    const grassBlocks: { x: number; y: number; z: number; tint: number }[] = [];
    const dirtBlocks: { x: number; y: number; z: number; tint: number }[] = [];
    const stoneBlocks: { x: number; y: number; z: number; tint: number }[] = [];
    const barkBlocks: { x: number; y: number; z: number }[] = [];
    const leafBlocks: { x: number; y: number; z: number; tint: number }[] = [];

    const heightAt = (gx: number, gz: number): number => {
      // Wide sunlit central meadow clearing so Creeper walks naturally with open vista
      if (Math.abs(gx) <= 3 && gz >= -7 && gz <= 8) return 0;

      let h = 0;
      if (gx <= -4) {
        h = Math.min(2, Math.floor((-gx - 3) * 0.65) + (gz < -5 ? 1 : 0));
      } else if (gx >= 4) {
        h = Math.min(2, Math.floor((gx - 3) * 0.6) + (gz < -4 ? 1 : 0));
      }

      if (gz <= -8) {
        const ridge = Math.floor((-gz - 7) * 0.52) + Math.round(Math.sin(gx * 0.5) * 0.9 + 0.7);
        h = Math.max(h, Math.min(4, ridge));
      }

      if (gz >= 4 && Math.abs(gx) >= 4) {
        h = Math.max(0, h - 1);
      }
      return h;
    };

    const grassTints = [0xffffff, 0xf3faef, 0xe8f3e3, 0xfafdf8];
    const stoneTints = [0xffffff, 0xebede9, 0xd8dcd6];

    for (let gx = -8; gx <= 8; gx++) {
      for (let gz = -12; gz <= 8; gz++) {
        const h = heightAt(gx, gz);
        const wx = gx * B;
        const wz = gz * B;
        const topY = (h - 0.5) * B;

        const isRockyOutcrop = gx >= 4 && gz >= -5 && gz <= 0 && h >= 1 && (gx + gz) % 3 !== 0;
        if (isRockyOutcrop) {
          stoneBlocks.push({
            x: wx,
            y: topY,
            z: wz,
            tint: stoneTints[Math.abs(gx + gz) % stoneTints.length],
          });
        } else {
          grassBlocks.push({
            x: wx,
            y: topY,
            z: wz,
            tint: grassTints[Math.abs(gx * 5 + gz * 9) % grassTints.length],
          });
        }

        // Fill exposed vertical steps so terrain is solid multi-stepped earth
        const minNeighbor = Math.min(
          heightAt(gx - 1, gz),
          heightAt(gx + 1, gz),
          heightAt(gx, gz - 1),
          heightAt(gx, gz + 1)
        );
        const fillBottom = Math.min(0, minNeighbor);
        for (let sy = h - 1; sy >= fillBottom; sy--) {
          const wy = (sy - 0.5) * B;
          if (sy <= -1 || isRockyOutcrop) {
            stoneBlocks.push({ x: wx, y: wy, z: wz, tint: 0xe6e8e3 });
          } else {
            dirtBlocks.push({ x: wx, y: wy, z: wz, tint: 0xf4ece4 });
          }
        }
      }
    }

    // Small mossy boulder cluster on right outcrop
    stoneBlocks.push(
      { x: 4 * B, y: (heightAt(4, -2) + 0.5) * B, z: -2 * B, tint: 0xf0f2ee },
      { x: 5 * B, y: (heightAt(5, -2) + 0.5) * B, z: -2 * B, tint: 0xdce0da },
      { x: 4 * B, y: (heightAt(4, -1) + 0.5) * B, z: -1 * B, tint: 0xe6eae4 }
    );

    // Voxel Oak Tree framed cleanly in midground left (-2.5m, z = -4.5m) with full canopy visible
    const tx = -5;
    const tz = -9;
    const baseH = heightAt(tx, tz);
    for (let ty = 0; ty < 4; ty++) {
      barkBlocks.push({ x: tx * B, y: (baseH + ty + 0.5) * B, z: tz * B });
    }
    const canopyTiers = [
      { dy: 2, radius: 2, skipCorners: true },
      { dy: 3, radius: 2, skipCorners: false },
      { dy: 4, radius: 1, skipCorners: false },
      { dy: 5, radius: 1, skipCorners: true },
    ];
    const leafTints = [0xffffff, 0xecf7e8, 0xdcf0d6];
    for (const tier of canopyTiers) {
      for (let lx = -tier.radius; lx <= tier.radius; lx++) {
        for (let lz = -tier.radius; lz <= tier.radius; lz++) {
          if (lx === 0 && lz === 0 && tier.dy <= 4) continue;
          const isCorner = Math.abs(lx) === tier.radius && Math.abs(lz) === tier.radius;
          if (tier.skipCorners && isCorner) continue;
          if (!tier.skipCorners && isCorner && (lx + lz + tier.dy) % 2 === 0) continue;
          leafBlocks.push({
            x: (tx + lx) * B,
            y: (baseH + tier.dy + 0.5) * B,
            z: (tz + lz) * B,
            tint: leafTints[Math.abs(lx * 3 + lz * 7 + tier.dy) % leafTints.length],
          });
        }
      }
    }

    // Secondary smaller background birch/oak crown on far right ridge
    const rtx = 7;
    const rtz = -11;
    const rBaseH = heightAt(rtx, rtz);
    for (let ty = 0; ty < 3; ty++) {
      barkBlocks.push({ x: rtx * B, y: (rBaseH + ty + 0.5) * B, z: rtz * B });
    }
    for (let lx = -1; lx <= 1; lx++) {
      for (let lz = -1; lz <= 1; lz++) {
        for (let ly = 2; ly <= 3; ly++) {
          if (lx === 0 && lz === 0 && ly === 2) continue;
          leafBlocks.push({
            x: (rtx + lx) * B,
            y: (rBaseH + ly + 0.5) * B,
            z: (rtz + lz) * B,
            tint: leafTints[Math.abs(lx + lz + ly) % leafTints.length],
          });
        }
      }
    }

    const addInstancedLayer = (
      mat: THREE.Material | THREE.Material[],
      items: { x: number; y: number; z: number; tint?: number }[],
      castShadow = true,
      receiveShadow = true
    ) => {
      if (items.length === 0) return;
      const mesh = new THREE.InstancedMesh(blockGeo, mat, items.length);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      const col = new THREE.Color();
      for (let i = 0; i < items.length; i++) {
        const b = items[i];
        this.dummy.position.set(b.x, b.y, b.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix);
        col.setHex(b.tint ?? 0xffffff);
        mesh.setColorAt(i, col);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.dioramaGroup.add(mesh);
    };

    addInstancedLayer(mats.grassMats, grassBlocks, false, true);
    addInstancedLayer(mats.dirtMat, dirtBlocks, false, true);
    addInstancedLayer(mats.stoneMat, stoneBlocks, false, true);
    addInstancedLayer(mats.oakBarkMat, barkBlocks, false, true);
    addInstancedLayer(mats.oakLeafMat, leafBlocks, false, true);

    // Pixel Flowers (Red poppies & yellow dandelions) + Voxel tall grass tufts
    this.buildFlowersAndFoliage(B, heightAt);
    this.buildCumulusClouds();
  }

  private buildFlowersAndFoliage(B: number, heightAt: (gx: number, gz: number) => number): void {
    const flowerSpecs: { gx: number; gz: number; petal: number; center: number }[] = [
      { gx: -2, gz: -4, petal: 0xe11d48, center: 0x1e1b18 },
      { gx: 2, gz: -5, petal: 0xfacc15, center: 0xfef9c3 },
      { gx: -2, gz: 1, petal: 0xfacc15, center: 0xfef9c3 },
      { gx: 2, gz: 0, petal: 0xe11d48, center: 0x1e1b18 },
      { gx: -3, gz: -2, petal: 0xe11d48, center: 0x1e1b18 },
      { gx: 3, gz: -3, petal: 0xfacc15, center: 0xfef9c3 },
      { gx: 1, gz: -6, petal: 0xfacc15, center: 0xfef9c3 },
      { gx: -1, gz: -2, petal: 0xe11d48, center: 0x1e1b18 },
    ];

    const stemGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.055, 0.22, 0.055));
    const leafGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.11, 0.04, 0.05));
    const petalGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.17, 0.075, 0.17));
    const centerGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.08, 0.09, 0.08));

    const stemMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x3b8c32, roughness: 0.85 })
    );
    const redMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.68 })
    );
    const yellowMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.65 })
    );
    const darkCenterMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.85 })
    );
    const creamCenterMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.72 })
    );

    for (let i = 0; i < flowerSpecs.length; i++) {
      const f = flowerSpecs[i];
      const baseY = heightAt(f.gx, f.gz) * B;
      const fx = f.gx * B + ((i % 2 === 0 ? 1 : -1) * 0.11);
      const fz = f.gz * B + ((i % 3 === 0 ? -1 : 1) * 0.09);

      const group = new THREE.Group();
      group.position.set(fx, baseY, fz);
      group.rotation.y = i * 0.4;

      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.position.y = 0.11;
      stem.castShadow = true;

      const smallLeaf = new THREE.Mesh(leafGeo, stemMat);
      smallLeaf.position.set(0.05, 0.09, 0);
      smallLeaf.rotation.z = 0.35;

      const petal = new THREE.Mesh(petalGeo, f.petal === 0xe11d48 ? redMat : yellowMat);
      petal.position.y = 0.24;
      petal.castShadow = true;

      const center = new THREE.Mesh(centerGeo, f.petal === 0xe11d48 ? darkCenterMat : creamCenterMat);
      center.position.y = 0.255;

      group.add(stem, smallLeaf, petal, center);
      this.dioramaGroup.add(group);
    }

    // Crisp pixel tall-grass tufts around edges
    const bladeGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.055, 0.24, 0.055));
    const bladeMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0x52ad40, roughness: 0.85 })
    );
    const grassSpots: [number, number][] = [
      [-3, -5], [-4, -3], [3, -4], [4, -4], [-2, -6], [2, -2], [-3, 1], [3, 1],
    ];
    for (let i = 0; i < grassSpots.length; i++) {
      const [gx, gz] = grassSpots[i];
      const baseY = heightAt(gx, gz) * B;
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(bladeGeo, bladeMat);
        blade.position.set(
          gx * B + (b - 1) * 0.1,
          baseY + 0.1 + (b === 1 ? 0.04 : 0),
          gz * B + ((b % 2) - 0.5) * 0.12
        );
        blade.rotation.z = (b - 1) * 0.14;
        blade.castShadow = true;
        this.dioramaGroup.add(blade);
      }
    }
  }

  private buildCumulusClouds(): void {
    const cloudTopMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xfff8eb,
        emissiveIntensity: 0.14,
        roughness: 0.9,
      })
    );
    const cloudUnderMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xdbeafe,
        roughness: 0.95,
      })
    );
    const slabGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(1, 0.38, 1));

    const cloudSpecs: { x: number; y: number; z: number; sx: number; sz: number; speed: number }[] = [
      { x: -6.5, y: 4.8, z: -14.5, sx: 2.8, sz: 1.7, speed: 0.14 },
      { x: 1.5, y: 5.4, z: -16.5, sx: 3.4, sz: 1.9, speed: 0.11 },
      { x: 7.2, y: 4.5, z: -13.0, sx: 2.4, sz: 1.5, speed: 0.16 },
      { x: -2.8, y: 4.3, z: -10.5, sx: 2.1, sz: 1.3, speed: 0.18 },
      { x: 4.4, y: 5.6, z: -15.0, sx: 2.9, sz: 1.6, speed: 0.13 },
    ];

    for (const spec of cloudSpecs) {
      const group = new THREE.Group();
      group.position.set(spec.x, spec.y, spec.z);

      const lower = new THREE.Mesh(slabGeo, cloudUnderMat);
      lower.scale.set(spec.sx, 0.72, spec.sz);

      const upper = new THREE.Mesh(slabGeo, cloudTopMat);
      upper.position.set(spec.sx * 0.08, 0.28, 0);
      upper.scale.set(spec.sx * 0.68, 0.86, spec.sz * 0.78);

      const wing = new THREE.Mesh(slabGeo, cloudTopMat);
      wing.position.set(-spec.sx * 0.25, 0.12, spec.sz * 0.14);
      wing.scale.set(spec.sx * 0.45, 0.75, spec.sz * 0.62);

      group.add(lower, upper, wing);
      this.worldGroup.add(group);
      this.clouds.push({ group, baseX: spec.x, speed: spec.speed });
    }
  }

  private buildContactShadow(): void {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
    grad.addColorStop(0, 'rgba(12, 18, 12, 0.65)');
    grad.addColorStop(0.55, 'rgba(12, 18, 12, 0.28)');
    grad.addColorStop(1, 'rgba(12, 18, 12, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    const tex = this.tracker.trackTexture(new THREE.CanvasTexture(c));
    const geo = this.tracker.trackGeometry(new THREE.PlaneGeometry(1.15, 1.15));
    const mat = this.tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      })
    );
    this.contactShadow = new THREE.Mesh(geo, mat);
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.set(0.18, 0.015, -2.95);
    this.dioramaGroup.add(this.contactShadow);
  }

  private buildExplosionLayers(): void {
    const debrisGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.24, 0.24, 0.24));
    const mats = this.buildVoxelMaterials();

    this.grassDebrisMesh = new THREE.InstancedMesh(debrisGeo, mats.grassMats, 90);
    this.grassDebrisMesh.count = 0;
    this.grassDebrisMesh.frustumCulled = false;

    this.dirtDebrisMesh = new THREE.InstancedMesh(debrisGeo, mats.dirtMat, 75);
    this.dirtDebrisMesh.count = 0;
    this.dirtDebrisMesh.frustumCulled = false;

    this.stoneDebrisMesh = new THREE.InstancedMesh(debrisGeo, mats.stoneMat, 55);
    this.stoneDebrisMesh.count = 0;
    this.stoneDebrisMesh.frustumCulled = false;

    const shardGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.16, 0.16, 0.16));
    const shardMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0.06 })
    );
    this.shardDebrisMesh = new THREE.InstancedMesh(shardGeo, shardMat, 84);
    this.shardDebrisMesh.count = 0;
    this.shardDebrisMesh.frustumCulled = false;

    const smokeGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.36, 0.36, 0.36));
    const smokeMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x1e293b,
        emissiveIntensity: 0.12,
        roughness: 0.96,
        transparent: true,
        opacity: 0.72,
      })
    );
    this.smokeInstanced = new THREE.InstancedMesh(smokeGeo, smokeMat, 54);
    this.smokeInstanced.count = 0;
    this.smokeInstanced.frustumCulled = false;

    const driftGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.11, 0.11, 0.11));
    const driftMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xd8d2c5,
        emissiveIntensity: 0.24,
        roughness: 0.35,
        metalness: 0.22,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.driftInstanced = new THREE.InstancedMesh(driftGeo, driftMat, 32);
    this.driftInstanced.count = 0;
    this.driftInstanced.frustumCulled = false;

    // Expanding radial shockwave ring
    const ringGeo = this.tracker.trackGeometry(new THREE.RingGeometry(0.88, 1.0, 48));
    this.shockwaveMat = this.tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0xeaffb0,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.shockwaveRing = new THREE.Mesh(ringGeo, this.shockwaveMat);
    this.shockwaveRing.visible = false;
    this.shockwaveRing.renderOrder = 25;

    // Brief warm explosion light
    this.blastFlashLight = new THREE.PointLight(0xfde68a, 0, 14, 1.6);
    this.blastFlashLight.position.set(0, 1.1, 1.6);

    // Ensure debris stays illuminated even after worldGroup turns off during dissolve
    const fxAmbient = new THREE.AmbientLight(0xdce8ec, 0.95);
    const fxKey = new THREE.DirectionalLight(0xfff1d0, 1.55);
    fxKey.position.set(-4, 7, 5);

    this.fxGroup.add(
      fxAmbient,
      fxKey,
      this.blastFlashLight,
      this.grassDebrisMesh,
      this.dirtDebrisMesh,
      this.stoneDebrisMesh,
      this.shardDebrisMesh,
      this.smokeInstanced,
      this.driftInstanced,
      this.shockwaveRing
    );
  }

  private buildDissolveMask(): void {
    const quadGeo = this.tracker.trackGeometry(new THREE.PlaneGeometry(2, 2));
    this.dissolveUniforms = {
      tWorld: { value: null },
      uProgress: { value: 0 },
      uAspect: { value: 16 / 9 },
      uBlastWave: { value: 0 },
    };

    const quadMat = this.tracker.trackMaterial(
      new THREE.ShaderMaterial({
        vertexShader: DISSOLVE_VERTEX_SHADER,
        fragmentShader: DISSOLVE_FRAGMENT_SHADER,
        uniforms: this.dissolveUniforms,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      })
    );

    this.dissolveQuad = new THREE.Mesh(quadGeo, quadMat);
    this.dissolveQuad.frustumCulled = false;
    this.dissolveQuad.renderOrder = 5;
    this.dissolveQuad.visible = false;
    this.scene.add(this.dissolveQuad);
  }

  private captureWorldSnapshot(): void {
    if (this.snapshotCaptured || !this.renderer || !this.dissolveQuad || !this.dissolveUniforms) {
      return;
    }
    this.snapshotCaptured = true;

    const rtW = Math.min(960, Math.max(320, Math.round(this.viewportWidth * 0.75)));
    const rtH = Math.min(540, Math.max(240, Math.round(this.viewportHeight * 0.75)));
    if (!this.dissolveRT || this.dissolveRT.width !== rtW || this.dissolveRT.height !== rtH) {
      this.dissolveRT?.dispose();
      this.dissolveRT = new THREE.WebGLRenderTarget(rtW, rtH, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
      });
    }

    const prevTarget = this.renderer.getRenderTarget();
    const prevAutoClear = this.renderer.autoClear;
    const prevScissorTest = this.renderer.getScissorTest();
    const prevToneMapping = this.renderer.toneMapping;

    const prevFxVisible = this.fxGroup.visible;
    const prevQuadVisible = this.dissolveQuad.visible;
    this.fxGroup.visible = false;
    this.dissolveQuad.visible = false;
    this.worldGroup.visible = true;

    this.renderer.setRenderTarget(this.dissolveRT);
    this.renderer.setScissorTest(false);
    this.renderer.autoClear = true;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.clear(true, true, true);
    this.renderer.render(this.scene, this.camera);

    this.renderer.setRenderTarget(prevTarget);
    this.renderer.autoClear = prevAutoClear;
    this.renderer.setScissorTest(prevScissorTest);
    this.renderer.toneMapping = prevToneMapping;

    this.fxGroup.visible = prevFxVisible;
    this.dissolveQuad.visible = prevQuadVisible;
    this.dissolveUniforms.tWorld.value = this.dissolveRT.texture;
  }

  private loadCreeperModel(): void {
    const loader = new GLTFLoader();
    loader.load(
      './models/creeper.glb',
      (gltf) => {
        if (this.hasCleanedUpCinematic) return;
        gltf.scene.traverse((obj) => {
          if (obj.name === 'BodyPivot') this.bodyPivot = obj;
          if (obj.name === 'TorsoPivot') this.torsoPivot = obj;
          if (obj.name === 'HeadPivot') this.headPivot = obj;
          if (obj.name === 'LegFLPivot') this.legFL = obj;
          if (obj.name === 'LegFRPivot') this.legFR = obj;
          if (obj.name === 'LegBLPivot') this.legBL = obj;
          if (obj.name === 'LegBRPivot') this.legBR = obj;

          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) {
              if (m instanceof THREE.MeshStandardMaterial) {
                if (m.map) {
                  m.map.magFilter = THREE.NearestFilter;
                  m.map.minFilter = THREE.NearestFilter;
                  m.map.generateMipmaps = false;
                  m.map.needsUpdate = true;
                  m.emissiveMap = m.map;
                }
                this.creeperMats.push(m);
              }
            }
          }
        });
        this.tracker.trackObject(gltf.scene);
        this.creeperRoot.add(gltf.scene);
        this.intro.notifyModelReady();
      },
      undefined,
      () => {
        this.intro.notifyModelReady();
      }
    );
  }

  private updateClouds(dt: number): void {
    if (!this.worldGroup.visible) return;
    for (const c of this.clouds) {
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > 11) {
        c.group.position.x = -11;
      }
    }
  }

  private updateIntroChoreography(snap: IntroSnapshot, dt: number): void {
    const p = snap.phaseProgress;
    let chargeGlow = 0;

    const framing = this.getFramingProfile();
    const parallaxScale = !this.isMobile && !this.reducedMotion && snap.state === 'PLAYING' ? 1 : 0;
    const pLerp = Math.min(1, dt * 5.5);
    this.parallaxX += (this.targetParallaxX * parallaxScale - this.parallaxX) * pLerp;
    this.parallaxY += (this.targetParallaxY * parallaxScale - this.parallaxY) * pLerp;
    const px = this.parallaxX * 0.14;
    const py = this.parallaxY * 0.06;

    // Camera baseline setup per subPhase
    if (snap.state === 'LOADING' || snap.subPhase === 'arrival') {
      // 0.0-0.7s Arrival: sweeping crane/dolly reveal of sunny voxel diorama
      this.clearAlpha = 1;
      this.clearColor = 0x090a0c;
      this.worldGroup.visible = true;
      this.scene.fog = this.worldFog;
      if (this.dissolveQuad) this.dissolveQuad.visible = false;

      this.creeperRoot.visible = true;
      this.creeperRoot.position.set(0.14, 0, -2.9);
      this.creeperRoot.rotation.set(0, 0.4, 0);
      this.creeperRoot.scale.setScalar(1);
      this.setLegWalkPose(0);
      if (this.bodyPivot) {
        this.bodyPivot.position.y = 0.375 + Math.sin(this.localElapsed * 2.6) * 0.008;
      }
      if (this.headPivot) {
        this.headPivot.rotation.set(0.03, -0.14, 0.04);
      }

      const ease = THREE.MathUtils.smoothstep(p, 0, 1);
      this.tmpCamPos.set(
        THREE.MathUtils.lerp(framing.arrivalStartX, 0.08, ease) + px,
        THREE.MathUtils.lerp(2.26 + framing.yOffset, 1.44 + framing.yOffset, ease) + py,
        THREE.MathUtils.lerp(6.05 + framing.zOffset, 4.82 + framing.zOffset, ease)
      );
      this.tmpLookAt.set(
        THREE.MathUtils.lerp(-0.22, 0.0, ease),
        THREE.MathUtils.lerp(1.0 + framing.lookYOffset, 0.94 + framing.lookYOffset, ease),
        THREE.MathUtils.lerp(-2.4, -1.15, ease)
      );
    } else if (snap.subPhase === 'encounter') {
      // 0.7-1.5s Encounter: spots camera, tilts head, walks forward centered in frame
      this.clearAlpha = 1;
      this.worldGroup.visible = true;
      this.scene.fog = this.worldFog;
      if (this.dissolveQuad) this.dissolveQuad.visible = false;

      this.creeperRoot.visible = true;
      const spotP = THREE.MathUtils.smoothstep(p, 0, 0.3);
      const walkP = THREE.MathUtils.clamp((p - 0.26) / 0.74, 0, 1);

      const startX = THREE.MathUtils.lerp(0.14, 0, spotP);
      const z = THREE.MathUtils.lerp(-2.9, 1.5, THREE.MathUtils.smoothstep(walkP, 0, 1));
      const stridePhase = walkP * Math.PI * 6.5;

      this.creeperRoot.position.set(startX, Math.abs(Math.sin(stridePhase)) * 0.045 * (walkP > 0 ? 1 : 0), z);
      this.creeperRoot.rotation.set(0, THREE.MathUtils.lerp(0.4, 0, spotP), 0);
      this.creeperRoot.scale.setScalar(1);

      this.setLegWalkPose(walkP > 0 ? stridePhase : 0);
      if (this.torsoPivot) {
        this.torsoPivot.rotation.x = walkP > 0 ? 0.065 : 0;
      }
      if (this.bodyPivot) {
        this.bodyPivot.position.y = 0.375 + (walkP > 0 ? Math.sin(stridePhase * 2) * 0.014 : 0);
      }
      if (this.headPivot) {
        const curiousTilt = Math.sin(spotP * Math.PI) * 0.16 + (1 - walkP) * 0.08;
        this.headPivot.rotation.set(
          -0.04 * walkP,
          THREE.MathUtils.lerp(-0.14, 0, spotP),
          curiousTilt
        );
      }

      this.tmpCamPos.set(
        THREE.MathUtils.lerp(0.08, 0, walkP) + px,
        THREE.MathUtils.lerp(1.44 + framing.yOffset, 1.32 + framing.yOffset, walkP) + py,
        THREE.MathUtils.lerp(4.82 + framing.zOffset, 4.55 + framing.zOffset, walkP)
      );
      this.tmpLookAt.set(
        0,
        THREE.MathUtils.lerp(0.94 + framing.lookYOffset, 0.98 + framing.lookYOffset, walkP),
        THREE.MathUtils.lerp(-1.15, 0.65, walkP)
      );
    } else if (snap.subPhase === 'suspense') {
      // 1.5-2.3s Suspense: centered foreground pause, swell, gentle tremor, subtle zoom back, "OH NO."
      this.clearAlpha = 1;
      this.worldGroup.visible = true;
      this.scene.fog = this.worldFog;
      if (this.dissolveQuad) this.dissolveQuad.visible = false;

      this.creeperRoot.visible = true;
      const swell = 1 + THREE.MathUtils.smoothstep(p, 0, 1) * 0.22;
      const tremor = (0.25 + p * 0.75) * 0.02;
      this.creeperRoot.position.set(
        Math.sin(this.localElapsed * 56) * tremor,
        0,
        1.5 + Math.cos(this.localElapsed * 48) * tremor * 0.5
      );
      this.creeperRoot.rotation.set(0, 0, 0);
      this.creeperRoot.scale.set(swell * 1.04, 1 + (swell - 1) * 0.65, swell * 1.04);

      this.setLegWalkPose(0);
      if (this.torsoPivot) this.torsoPivot.rotation.x = 0;
      if (this.bodyPivot) this.bodyPivot.position.y = 0.375;
      if (this.headPivot) this.headPivot.rotation.set(-0.04, 0, Math.sin(this.localElapsed * 18) * 0.02);

      chargeGlow = snap.chargeGlow;

      const retreat = THREE.MathUtils.smoothstep(p, 0, 1);
      this.tmpCamPos.set(
        px * 0.5,
        THREE.MathUtils.lerp(1.32 + framing.yOffset, 1.4 + framing.yOffset, retreat) + py * 0.5,
        THREE.MathUtils.lerp(4.55 + framing.zOffset, 5.05 + framing.zOffset, retreat)
      );
      this.tmpLookAt.set(
        0,
        THREE.MathUtils.lerp(0.98 + framing.lookYOffset, 1.04 + framing.lookYOffset, retreat),
        THREE.MathUtils.lerp(0.65, 1.12, retreat)
      );
    } else if (snap.state === 'BLAST') {
      // 2.3-2.9s Explosion: multi-layer voxel blast + smoke + shockwave + transparent block-dissolve portal
      this.clearColor = 0x090a0c;

      if (!this.blastFired) {
        this.blastFired = true;
        this.spawnBlastLayers(new THREE.Vector3(0, 0.95, 1.5));
      }

      this.creeperRoot.visible = false;

      if (snap.dissolveProgress > 0) {
        this.captureWorldSnapshot();
        this.clearAlpha = 0;
        this.worldGroup.visible = false;
        this.scene.fog = null;
        if (this.dissolveQuad && this.dissolveUniforms) {
          this.dissolveQuad.visible = true;
          this.dissolveUniforms.uProgress.value = snap.dissolveProgress;
          this.dissolveUniforms.uBlastWave.value = snap.blastWave;
        }
      } else {
        this.clearAlpha = 1;
        this.worldGroup.visible = true;
        this.scene.fog = this.worldFog;
        if (this.dissolveQuad) this.dissolveQuad.visible = false;
      }

      const imp = snap.cameraImpulse;
      this.tmpCamPos.set(
        Math.sin(this.localElapsed * 52) * 0.14 * imp,
        1.4 + framing.yOffset + Math.cos(this.localElapsed * 44) * 0.1 * imp,
        5.05 + framing.zOffset + imp * 0.34
      );
      this.tmpLookAt.set(0, 1.02 + framing.lookYOffset, 1.12);
    } else if (snap.state === 'REVEAL') {
      // 2.9-3.5s Identity Reveal: HeroArtwork + AYUSH ARYA. show underneath; trailing voxels drift right
      this.clearAlpha = 0;
      if (!this.snapshotCaptured) {
        this.captureWorldSnapshot();
      }
      this.worldGroup.visible = false;
      this.creeperRoot.visible = false;
      this.scene.fog = null;

      if (!this.driftSpawned) {
        this.driftSpawned = true;
        this.spawnTrailingHeroVoxels();
      }

      if (this.dissolveQuad && this.dissolveUniforms) {
        const stillDissolving = snap.dissolveProgress < 0.995;
        this.dissolveQuad.visible = stillDissolving;
        this.dissolveUniforms.uProgress.value = snap.dissolveProgress;
        this.dissolveUniforms.uBlastWave.value = 1;
      }

      this.tmpCamPos.set(0, 1.4 + framing.yOffset, 5.05 + framing.zOffset);
      this.tmpLookAt.set(0, 1.02 + framing.lookYOffset, 1.12);
    }

    this.applyChargeGlow(chargeGlow);
    this.camera.position.copy(this.tmpCamPos);
    this.camera.lookAt(this.tmpLookAt);
  }

  private setLegWalkPose(phase: number): void {
    const swing = phase === 0 ? 0 : Math.sin(phase) * 0.56;
    if (this.legFL) this.legFL.rotation.x = swing;
    if (this.legBR) this.legBR.rotation.x = swing;
    if (this.legFR) this.legFR.rotation.x = -swing;
    if (this.legBL) this.legBL.rotation.x = -swing;
  }

  private applyChargeGlow(intensity: number): void {
    for (const mat of this.creeperMats) {
      if (intensity > 0.01) {
        const isFace = mat.name === 'CreeperFaceMat';
        mat.emissive.setHex(0xd9f99d);
        mat.emissiveIntensity = intensity * (isFace ? 0.52 : 0.72);
      } else {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
    }
  }

  private spawnBlastLayers(origin: THREE.Vector3): void {
    const mobileScale = this.isMobile ? 0.6 : 1;
    const pushDebris = (
      list: VoxelDebris[],
      cap: number,
      tints: number[],
      speedBase: number,
      scaleMin: number,
      scaleMax: number,
      biasTowardCamera: number
    ) => {
      const scaledCap = Math.max(12, Math.round(cap * mobileScale));
      for (let i = 0; i < scaledCap; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI * 0.72;
        const spd = speedBase * (0.42 + Math.random() * 0.88);
        const vx = Math.sin(phi) * Math.cos(theta) * spd * 1.35;
        const vy = Math.cos(phi) * spd * 0.82 + 1.8 + Math.random() * 2.2;
        const vz = Math.sin(phi) * Math.sin(theta) * spd + biasTowardCamera * Math.random();

        list.push({
          pos: origin.clone().add(
            new THREE.Vector3(
              (Math.random() - 0.5) * 0.9,
              (Math.random() - 0.4) * 0.8,
              (Math.random() - 0.5) * 0.7
            )
          ),
          vel: new THREE.Vector3(vx, vy, vz),
          rot: new THREE.Euler(Math.random() * 3, Math.random() * 3, Math.random() * 3),
          rotVel: new THREE.Vector3(
            (Math.random() - 0.5) * 12,
            (Math.random() - 0.5) * 12,
            (Math.random() - 0.5) * 12
          ),
          scale: scaleMin + Math.random() * (scaleMax - scaleMin),
          life: 0,
          maxLife: 0.65 + Math.random() * 0.48,
          color: new THREE.Color(tints[i % tints.length]),
          gravity: 12.5 + Math.random() * 4.5,
        });
      }
    };

    pushDebris(this.grassDebris, 90, [0xffffff, 0xf2faec, 0xe2f0dc], 7.8, 0.65, 1.25, 2.4);
    pushDebris(this.dirtDebris, 75, [0xffffff, 0xf2e8de, 0xe3d6ca], 7.2, 0.6, 1.18, 2.0);
    pushDebris(this.stoneDebris, 55, [0xffffff, 0xe8eae6, 0xd4d7d2], 6.8, 0.55, 1.12, 1.8);
    pushDebris(
      this.shardDebris,
      84,
      [0x4ade80, 0x3b8c32, 0x5cc44b, 0x1a2619, 0xd8d2c5],
      8.8,
      0.5,
      1.05,
      2.8
    );

    const smokeColors = [0xf3f1eb, 0xdce8e0, 0xcbd5d0, 0xa7c9b6];
    const smokeCount = this.isMobile ? 30 : 54;
    for (let i = 0; i < smokeCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const spd = 2.6 * (0.35 + Math.random() * 0.9);
      this.smokeParticles.push({
        pos: origin.clone().add(
          new THREE.Vector3((Math.random() - 0.5) * 0.7, (Math.random() - 0.4) * 0.6, 0)
        ),
        vel: new THREE.Vector3(
          Math.cos(theta) * spd * 1.2,
          1.1 + Math.random() * 1.9,
          Math.sin(theta) * spd + 0.8
        ),
        rot: new THREE.Euler(Math.random() * 2, Math.random() * 2, 0),
        rotVel: new THREE.Vector3((Math.random() - 0.5) * 2.2, (Math.random() - 0.5) * 2.2, 0),
        startScale: 0.45 + Math.random() * 0.35,
        maxScale: 1.35 + Math.random() * 1.15,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.42,
        color: new THREE.Color(smokeColors[i % smokeColors.length]),
      });
    }

    if (this.blastFlashLight) {
      this.blastFlashLight.intensity = 5.6;
    }
    if (this.shockwaveRing) {
      this.shockwaveRing.visible = true;
      this.shockwaveRing.position.set(0, 0.98, 1.72);
      this.shockwaveRing.scale.setScalar(0.35);
    }
  }

  private spawnTrailingHeroVoxels(): void {
    if (this.driftVoxels.length > 0) return;
    const palette = [0x4ade80, 0x2e7d52, 0xb59b75, 0xe8e6e0, 0x86efac];

    for (let i = 0; i < 30; i++) {
      const spreadY = ((i % 7) - 3) * 0.3;
      const startX = -0.9 + (i % 5) * 0.34;
      const startPos = new THREE.Vector3(startX, 0.85 + spreadY * 0.8, 1.85);
      const endPos = new THREE.Vector3(
        0.75 + (i % 6) * 0.32,
        0.48 + spreadY * 0.52,
        1.15 + ((i % 4) - 1.5) * 0.25
      );
      const ctrlPos = new THREE.Vector3(
        (startPos.x + endPos.x) * 0.5,
        Math.max(startPos.y, endPos.y) + 0.32 + (i % 3) * 0.12,
        1.5
      );

      this.driftVoxels.push({
        startPos,
        endPos,
        ctrlPos,
        rot: new THREE.Euler(i * 0.4, i * 0.7, i * 0.3),
        rotVel: new THREE.Vector3(2.2, 3.1, 1.8),
        baseScale: 0.72 + (i % 4) * 0.22,
        delay: (i / 30) * 0.24,
        color: new THREE.Color(palette[i % palette.length]),
      });
    }
  }

  private updateDebrisPool(
    list: VoxelDebris[],
    mesh: THREE.InstancedMesh | null,
    dt: number
  ): void {
    if (!mesh) return;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        list.splice(i, 1);
        continue;
      }
      p.vel.multiplyScalar(Math.pow(0.88, dt * 60));
      p.vel.y -= p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.rot.x += p.rotVel.x * dt;
      p.rot.y += p.rotVel.y * dt;
      p.rot.z += p.rotVel.z * dt;
    }

    mesh.count = list.length;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const t = p.life / p.maxLife;
      const easeIn = Math.min(1, t / 0.14);
      const fade = (1 - Math.pow(t, 1.7)) * easeIn;
      this.dummy.position.copy(p.pos);
      this.dummy.rotation.copy(p.rot);
      this.dummy.scale.setScalar(Math.max(0.001, p.scale * fade));
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
      mesh.setColorAt(i, p.color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  private updateParticleLayers(dt: number, snap: IntroSnapshot): void {
    this.updateDebrisPool(this.grassDebris, this.grassDebrisMesh, dt);
    this.updateDebrisPool(this.dirtDebris, this.dirtDebrisMesh, dt);
    this.updateDebrisPool(this.stoneDebris, this.stoneDebrisMesh, dt);
    this.updateDebrisPool(this.shardDebris, this.shardDebrisMesh, dt);

    // Stylized pixelated smoke puffs
    if (this.smokeInstanced) {
      for (let i = this.smokeParticles.length - 1; i >= 0; i--) {
        const s = this.smokeParticles[i];
        s.life += dt;
        if (s.life >= s.maxLife) {
          this.smokeParticles.splice(i, 1);
          continue;
        }
        s.pos.addScaledVector(s.vel, dt);
        s.vel.multiplyScalar(0.94);
        s.rot.x += s.rotVel.x * dt;
        s.rot.y += s.rotVel.y * dt;
      }

      this.smokeInstanced.count = this.smokeParticles.length;
      for (let i = 0; i < this.smokeParticles.length; i++) {
        const s = this.smokeParticles[i];
        const t = s.life / s.maxLife;
        const grow = THREE.MathUtils.lerp(s.startScale, s.maxScale, Math.sin(t * Math.PI * 0.5));
        const sc = grow * (1 - Math.pow(t, 1.8));
        this.dummy.position.copy(s.pos);
        this.dummy.rotation.copy(s.rot);
        this.dummy.scale.setScalar(Math.max(0.001, sc));
        this.dummy.updateMatrix();
        this.smokeInstanced.setMatrixAt(i, this.dummy.matrix);
        this.smokeInstanced.setColorAt(i, s.color);
      }
      this.smokeInstanced.instanceMatrix.needsUpdate = true;
      if (this.smokeInstanced.instanceColor) this.smokeInstanced.instanceColor.needsUpdate = true;
    }

    // Blast flash decay & radial shockwave ring
    if (this.blastFlashLight) {
      this.blastFlashLight.intensity =
        snap.state === 'BLAST' ? Math.max(0, 9.0 * (1 - snap.stateProgress * 2.8)) : 0;
    }

    if (this.shockwaveRing && this.shockwaveMat) {
      if (snap.state === 'BLAST' && snap.stateProgress < 0.55) {
        const w = snap.stateProgress / 0.55;
        this.shockwaveRing.visible = true;
        this.shockwaveRing.scale.setScalar(0.35 + w * 9.5);
        this.shockwaveMat.opacity = (1 - w) * 0.48;
      } else {
        this.shockwaveRing.visible = false;
        this.shockwaveMat.opacity = 0;
      }
    }

    // Trailing voxels drifting toward right-hand HeroArtwork during REVEAL
    if (this.driftInstanced) {
      if (snap.state === 'REVEAL' && this.driftVoxels.length > 0) {
        const rp = snap.revealProgress;
        this.driftInstanced.count = this.driftVoxels.length;
        for (let i = 0; i < this.driftVoxels.length; i++) {
          const d = this.driftVoxels[i];
          const localT = THREE.MathUtils.clamp((rp - d.delay) / (1 - d.delay), 0, 1);
          const eased = 1 - Math.pow(1 - localT, 2.6);
          const inv = 1 - eased;

          // Quadratic Bezier drift curve toward right-hand HeroArtwork
          this.tmpVec.set(
            inv * inv * d.startPos.x + 2 * inv * eased * d.ctrlPos.x + eased * eased * d.endPos.x,
            inv * inv * d.startPos.y + 2 * inv * eased * d.ctrlPos.y + eased * eased * d.endPos.y,
            inv * inv * d.startPos.z + 2 * inv * eased * d.ctrlPos.z + eased * eased * d.endPos.z
          );

          const fadeScale =
            localT <= 0
              ? 0.001
              : d.baseScale * Math.sin(localT * Math.PI) * (1 - localT * 0.4);

          this.dummy.position.copy(this.tmpVec);
          this.dummy.rotation.set(
            d.rot.x + d.rotVel.x * rp,
            d.rot.y + d.rotVel.y * rp,
            d.rot.z + d.rotVel.z * rp
          );
          this.dummy.scale.setScalar(Math.max(0.001, fadeScale));
          this.dummy.updateMatrix();
          this.driftInstanced.setMatrixAt(i, this.dummy.matrix);
          this.driftInstanced.setColorAt(i, d.color);
        }
        this.driftInstanced.instanceMatrix.needsUpdate = true;
        if (this.driftInstanced.instanceColor) {
          this.driftInstanced.instanceColor.needsUpdate = true;
        }
      } else {
        this.driftInstanced.count = 0;
      }
    }
  }

  private updateContactShadow(): void {
    if (!this.contactShadow) return;
    this.contactShadow.visible = this.creeperRoot.visible && this.worldGroup.visible;
    this.contactShadow.position.set(
      this.creeperRoot.position.x,
      0.015,
      this.creeperRoot.position.z
    );
    this.contactShadow.scale.setScalar(this.creeperRoot.scale.x);
  }

  private cleanupCinematic(): void {
    if (this.hasCleanedUpCinematic) return;
    this.hasCleanedUpCinematic = true;
    this.clearAlpha = 0;
    this.worldGroup.visible = false;
    this.fxGroup.visible = false;
    this.scene.fog = null;
    if (this.dissolveQuad) this.dissolveQuad.visible = false;

    if (this.grassDebrisMesh) this.grassDebrisMesh.count = 0;
    if (this.dirtDebrisMesh) this.dirtDebrisMesh.count = 0;
    if (this.stoneDebrisMesh) this.stoneDebrisMesh.count = 0;
    if (this.shardDebrisMesh) this.shardDebrisMesh.count = 0;
    if (this.smokeInstanced) this.smokeInstanced.count = 0;
    if (this.driftInstanced) this.driftInstanced.count = 0;

    this.grassDebris.length = 0;
    this.dirtDebris.length = 0;
    this.stoneDebris.length = 0;
    this.shardDebris.length = 0;
    this.smokeParticles.length = 0;
    this.driftVoxels.length = 0;
    this.clouds.length = 0;

    if (this.dissolveRT) {
      this.dissolveRT.dispose();
      this.dissolveRT = null;
    }
    this.tracker.disposeAll();
  }

  public dispose(): void {
    this.intro.dispose();
    this.cleanupCinematic();
  }
}
