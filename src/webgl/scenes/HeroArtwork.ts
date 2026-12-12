import * as THREE from 'three';
import { ResourceTracker } from '../core/ResourceTracker';
import type { SectionViewportScene, StageId, ViewportContext } from '../core/types';

export type HeroCompositionMode = 'a' | 'b';

interface VoxelNode {
  homePos: THREE.Vector3;
  scatterPos: THREE.Vector3;
  homeRot: THREE.Euler;
  scatterRot: THREE.Euler;
  baseScale: number;
  phase: number;
  driftAmp: number;
  parallaxWeight: number;
  delay: number;
  color: THREE.Color;
}

interface ContourTier {
  mesh: THREE.Mesh;
  line: THREE.LineLoop;
  baseY: number;
  phase: number;
  parallaxWeight: number;
}

interface StrataPlane {
  group: THREE.Group;
  basePos: THREE.Vector3;
  phase: number;
  parallaxWeight: number;
}

interface SignalPulseNode {
  tOffset: number;
  speed: number;
  scale: number;
}

/**
 * Spatial Generative Artwork for the right half of the split Hero (#hero-artwork-viewport).
 * Visually bridges the Creeper voxel blast to spatial engineering:
 * drifting mineral/ivory voxel fragments crystallize into layered topographic GPS
 * contour ribbons and extruded architectural wireframe/ivory strata planes.
 */
export class HeroArtwork implements SectionViewportScene {
  public readonly id: StageId = 'hero';
  public readonly scene = new THREE.Scene();
  public readonly camera = new THREE.PerspectiveCamera(36, 1.15, 0.1, 60);
  public readonly clearColor = 0x0b0c10;
  public readonly clearAlpha = 0;

  private readonly tracker = new ResourceTracker();
  private readonly root = new THREE.Group();
  private readonly datumGroup = new THREE.Group();
  private readonly contourGroup = new THREE.Group();
  private readonly archGroup = new THREE.Group();

  private readonly contourTiers: ContourTier[] = [];
  private readonly strataPlanes: StrataPlane[] = [];
  private readonly voxelNodes: VoxelNode[] = [];
  private readonly signalNodes: SignalPulseNode[] = [];

  private voxelInstanced!: THREE.InstancedMesh;
  private signalInstanced!: THREE.InstancedMesh;
  private primaryCurvePoints: THREE.Vector3[] = [];

  private readonly dummy = new THREE.Object3D();
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpEuler = new THREE.Euler();

  // Critically-damped pointer spring state
  private readonly targetPointer = new THREE.Vector2(0, 0);
  private readonly springPos = new THREE.Vector2(0, 0);
  private readonly springVel = new THREE.Vector2(0, 0);

  private compositionMode: HeroCompositionMode = 'a';
  private crystallizeTime = 0;
  private readonly crystallizeDuration = 1.85;
  private isCrystallizing = true;
  private externalRevealProgress: number | null = null;
  private reducedMotion = false;
  private isMobile = false;
  private isActive = true;
  private localElapsed = 0;

  private readonly baseCamPos = new THREE.Vector3(3.55, 2.38, 5.55);
  private readonly baseLookAt = new THREE.Vector3(0, -0.1, 0.08);

  constructor(options: { reducedMotion?: boolean; composition?: HeroCompositionMode } = {}) {
    this.reducedMotion =
      options.reducedMotion ??
      (typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    if (options.composition) {
      this.compositionMode = options.composition;
    } else if (
      typeof window !== 'undefined' &&
      (window.location.search.includes('heroComp=b') ||
        document.body?.classList.contains('hero-comp-b'))
    ) {
      this.compositionMode = 'b';
    }

    if (this.reducedMotion) {
      this.crystallizeTime = this.crystallizeDuration;
      this.isCrystallizing = false;
    }

    this.scene.add(this.root);
    this.root.add(this.datumGroup, this.contourGroup, this.archGroup);

    this.setupLighting();
    this.buildDatumGrid();
    this.buildTopographicContours();
    this.buildArchitecturalStrata();
    this.buildCrystallizingVoxels();
    this.buildGpsSignalNodes();

    this.applyCompositionPreset();
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(this.baseLookAt);
    this.updateSceneTransforms(0, 1);
  }

  public init(ctx: ViewportContext): void {
    this.reducedMotion = ctx.reducedMotion;
    this.isMobile = ctx.isMobile;
    if (ctx.envTexture) {
      this.scene.environment = ctx.envTexture;
    }
    if (this.reducedMotion) {
      this.crystallizeTime = this.crystallizeDuration;
      this.isCrystallizing = false;
    }
    this.applyCompositionPreset();
  }

  public resize(_width: number, _height: number, _dpr: number, aspect: number): void {
    const safeAspect = Math.max(0.25, aspect);
    this.camera.aspect = safeAspect;
    // Slightly widen FOV on tall portrait viewports so artwork never clips horizontally
    const baseFov = this.compositionMode === 'b' ? 35 : 37;
    this.camera.fov = safeAspect < 0.9 ? baseFov + 6 : baseFov;
    this.camera.updateProjectionMatrix();
  }

  public setActive(active: boolean): void {
    this.isActive = active;
    if (!active) {
      this.targetPointer.set(0, 0);
    }
  }

  public setPointer(nx: number, ny: number): void {
    if (!this.isActive || this.reducedMotion) return;
    this.targetPointer.set(
      THREE.MathUtils.clamp(nx, -1, 1),
      THREE.MathUtils.clamp(ny, -1, 1)
    );
  }

  /**
   * Triggers a fresh crystallization settle from dispersed Creeper-blast voxels
   * into the topographic contour + architectural plane equilibrium.
   */
  public triggerCrystallize(): void {
    this.externalRevealProgress = null;
    if (this.reducedMotion) {
      this.crystallizeTime = this.crystallizeDuration;
      this.isCrystallizing = false;
      return;
    }
    this.crystallizeTime = 0;
    this.isCrystallizing = true;
  }

  /**
   * Optional deterministic hook for IntroController REVEAL synchronization (0..1).
   */
  public setRevealProgress(t: number): void {
    if (this.reducedMotion) {
      this.externalRevealProgress = 1;
      return;
    }
    this.externalRevealProgress = THREE.MathUtils.clamp(t, 0, 1);
    if (this.externalRevealProgress >= 1) {
      this.crystallizeTime = this.crystallizeDuration;
      this.isCrystallizing = false;
    }
  }

  public setComposition(mode: HeroCompositionMode): void {
    this.compositionMode = mode;
    this.applyCompositionPreset();
    this.camera.updateProjectionMatrix();
  }

  private applyCompositionPreset(): void {
    if (this.compositionMode === 'b') {
      this.baseCamPos.set(3.28, 2.18, 5.05);
      this.baseLookAt.set(-0.04, -0.06, 0.08);
      this.root.rotation.y = -0.18;
      this.camera.fov = this.camera.aspect < 0.9 ? 41 : 35;
    } else {
      const mobileScale = this.isMobile ? 1.12 : 1;
      this.baseCamPos.set(3.55 * mobileScale, 2.38 * mobileScale, 5.55 * mobileScale);
      this.baseLookAt.set(0, -0.1, 0.08);
      this.root.rotation.y = -0.08;
      this.camera.fov = this.camera.aspect < 0.9 ? 43 : 37;
    }
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xf3f1eb, 0x102018, 0.85);
    const key = new THREE.DirectionalLight(0xfff7e8, 1.4);
    key.position.set(4.5, 6.5, 4.2);

    const mineralRim = new THREE.DirectionalLight(0x4ade80, 0.9);
    mineralRim.position.set(-4.2, 1.8, -3.6);

    const ivoryFill = new THREE.DirectionalLight(0xd8d2c5, 0.55);
    ivoryFill.position.set(-2.5, 4.0, 3.0);

    this.scene.add(hemi, key, mineralRim, ivoryFill);
  }

  private buildDatumGrid(): void {
    const gridRadius = 2.65;
    const step = 0.38;
    const count = Math.floor((gridRadius * 2) / step);
    const positions: number[] = [];
    const colors: number[] = [];
    const centerColor = new THREE.Color(0x525763);
    const edgeColor = new THREE.Color(0x0b0c10);
    const tmpCol = new THREE.Color();

    const pushSegment = (x1: number, z1: number, x2: number, z2: number) => {
      const d1 = Math.min(1, Math.hypot(x1, z1) / gridRadius);
      const d2 = Math.min(1, Math.hypot(x2, z2) / gridRadius);
      if (d1 > 0.98 && d2 > 0.98) return;

      positions.push(x1, -1.08, z1, x2, -1.08, z2);
      tmpCol.copy(centerColor).lerp(edgeColor, Math.pow(d1, 1.45));
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
      tmpCol.copy(centerColor).lerp(edgeColor, Math.pow(d2, 1.45));
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    };

    for (let i = -count / 2; i <= count / 2; i++) {
      const coord = i * step;
      for (let j = -count / 2; j < count / 2; j++) {
        const a = j * step;
        const b = (j + 1) * step;
        pushSegment(coord, a, coord, b);
        pushSegment(a, coord, b, coord);
      }
    }

    const gridGeo = this.tracker.trackGeometry(new THREE.BufferGeometry());
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    gridGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

    const gridMat = this.tracker.trackMaterial(
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.52,
      })
    );
    const gridLines = new THREE.LineSegments(gridGeo, gridMat);
    this.datumGroup.add(gridLines);

    // Vertical architectural survey risers connecting base datum to upper planes
    const riserCoords: [number, number, number, number][] = [
      [-0.78, -0.52, -0.95, 1.18],
      [0.88, -0.44, -0.95, 0.94],
      [-0.42, 0.72, -0.95, 0.76],
      [0.64, 0.56, -0.95, 1.32],
    ];
    const riserPos: number[] = [];
    for (const [rx, rz, y0, y1] of riserCoords) {
      riserPos.push(rx, y0, rz, rx, y1, rz);
    }
    const riserGeo = this.tracker.trackGeometry(new THREE.BufferGeometry());
    riserGeo.setAttribute('position', new THREE.Float32BufferAttribute(riserPos, 3));
    const riserMat = this.tracker.trackMaterial(
      new THREE.LineBasicMaterial({
        color: 0x736f66,
        transparent: true,
        opacity: 0.42,
      })
    );
    this.datumGroup.add(new THREE.LineSegments(riserGeo, riserMat));
  }

  private sampleContourLoop(tierIndex: number, totalTiers: number, segments = 96): THREE.Vector3[] {
    const t = tierIndex / Math.max(1, totalTiers - 1);
    const baseRadius = THREE.MathUtils.lerp(1.92, 0.66, Math.pow(t, 0.92));
    const phaseShift = tierIndex * 0.48;
    const pts: THREE.Vector3[] = [];

    for (let i = 0; i < segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      const harmonic =
        1 +
        0.16 * Math.sin(theta * 2 + 0.5 + phaseShift * 0.4) +
        0.09 * Math.cos(theta * 3 - 0.8 + phaseShift * 0.3) +
        0.05 * Math.sin(theta * 5 + phaseShift * 0.7);
      const r = baseRadius * harmonic;
      const x = Math.cos(theta) * r * 1.12;
      const z = Math.sin(theta) * r * 0.86;
      const waveY = Math.sin(theta * 2 + phaseShift) * 0.035 * (1 - t * 0.4);
      pts.push(new THREE.Vector3(x, waveY, z));
    }
    return pts;
  }

  private buildTopographicContours(): void {
    const tierCount = 9;
    const mineralDeep = new THREE.Color(0x1f5c3e);
    const mineralMid = new THREE.Color(0x2f855a);
    const mineralBright = new THREE.Color(0x4ade80);
    const ivoryHighlight = new THREE.Color(0xd8d2c5);

    for (let tier = 0; tier < tierCount; tier++) {
      const frac = tier / (tierCount - 1);
      const baseY = THREE.MathUtils.lerp(-0.92, 0.34, frac);
      const loopPts = this.sampleContourLoop(tier, tierCount, 96);

      if (tier === 4) {
        this.primaryCurvePoints = loopPts.map((p) => new THREE.Vector3(p.x, baseY + p.y + 0.03, p.z));
      }

      // Build thin vertical contour ribbon strip
      const ribbonHeight = THREE.MathUtils.lerp(0.055, 0.032, frac);
      const n = loopPts.length;
      const positions = new Float32Array((n + 1) * 2 * 3);
      const indices: number[] = [];

      for (let i = 0; i <= n; i++) {
        const p = loopPts[i % n];
        const idx = i * 6;
        positions[idx] = p.x;
        positions[idx + 1] = p.y;
        positions[idx + 2] = p.z;

        positions[idx + 3] = p.x * 0.992;
        positions[idx + 4] = p.y + ribbonHeight;
        positions[idx + 5] = p.z * 0.992;

        if (i < n) {
          const a = i * 2;
          const b = i * 2 + 1;
          const c = (i + 1) * 2;
          const d = (i + 1) * 2 + 1;
          indices.push(a, c, b, b, c, d);
        }
      }

      const ribbonGeo = this.tracker.trackGeometry(new THREE.BufferGeometry());
      ribbonGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      ribbonGeo.setIndex(indices);
      ribbonGeo.computeVertexNormals();

      const ribbonColor = mineralDeep.clone().lerp(mineralMid, frac);
      if (frac > 0.72) {
        ribbonColor.lerp(mineralBright, (frac - 0.72) * 2.2);
      }

      const ribbonMat = this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: ribbonColor,
          emissive: ribbonColor,
          emissiveIntensity: THREE.MathUtils.lerp(0.14, 0.28, frac),
          roughness: 0.42,
          metalness: 0.14,
          transparent: true,
          opacity: THREE.MathUtils.lerp(0.36, 0.7, frac),
          side: THREE.DoubleSide,
        })
      );

      const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
      ribbonMesh.position.y = baseY;

      // Crisp upper ridge LineLoop
      const ridgePts = loopPts.map(
        (p) => new THREE.Vector3(p.x * 0.992, p.y + ribbonHeight + 0.004, p.z * 0.992)
      );
      const lineGeo = this.tracker.trackGeometry(new THREE.BufferGeometry().setFromPoints(ridgePts));
      const lineColor =
        tier === tierCount - 1
          ? ivoryHighlight
          : mineralMid.clone().lerp(mineralBright, Math.min(1, frac * 1.15));

      const lineMat = this.tracker.trackMaterial(
        new THREE.LineBasicMaterial({
          color: lineColor,
          transparent: true,
          opacity: THREE.MathUtils.lerp(0.62, 0.98, frac),
        })
      );
      const lineLoop = new THREE.LineLoop(lineGeo, lineMat);
      lineLoop.position.y = baseY;

      // Multi-pixel physical TubeGeometry rim on key contour terraces so ANGLE/Chrome WebGL lines stay bold
      if (tier === 2 || tier === 5 || tier === 8) {
        const curve = new THREE.CatmullRomCurve3(ridgePts, true);
        const tubeGeo = this.tracker.trackGeometry(
          new THREE.TubeGeometry(curve, 96, tier === 5 ? 0.014 : 0.01, 6, true)
        );
        const tubeMat = this.tracker.trackMaterial(
          new THREE.MeshStandardMaterial({
            color: lineColor,
            emissive: lineColor,
            emissiveIntensity: tier === 5 ? 0.55 : 0.28,
            roughness: 0.35,
            metalness: 0.1,
            transparent: true,
            opacity: tier === 8 ? 0.92 : 0.85,
          })
        );
        const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
        ribbonMesh.add(tubeMesh);
      }

      this.contourGroup.add(ribbonMesh, lineLoop);
      this.contourTiers.push({
        mesh: ribbonMesh,
        line: lineLoop,
        baseY,
        phase: tier * 0.55,
        parallaxWeight: 0.35 + frac * 0.45,
      });
    }
  }

  private buildArchitecturalStrata(): void {
    const specs: {
      pos: [number, number, number];
      size: [number, number, number];
      rotY: number;
      solid: boolean;
      edgeColor: number;
      edgeOpacity: number;
      fillColor: number;
      fillOpacity: number;
      parallaxWeight: number;
    }[] = [
      {
        pos: [-0.14, 0.18, 0.06],
        size: [1.82, 0.032, 1.24],
        rotY: 0.14,
        solid: false,
        edgeColor: 0xd8d2c5,
        edgeOpacity: 0.62,
        fillColor: 0x161a22,
        fillOpacity: 0.32,
        parallaxWeight: 0.55,
      },
      {
        pos: [0.18, 0.56, -0.08],
        size: [1.38, 0.03, 0.96],
        rotY: -0.08,
        solid: false,
        edgeColor: 0xf3f1eb,
        edgeOpacity: 0.78,
        fillColor: 0x1f242e,
        fillOpacity: 0.24,
        parallaxWeight: 0.78,
      },
      {
        pos: [-0.26, 0.88, 0.14],
        size: [0.96, 0.045, 0.72],
        rotY: 0.08,
        solid: true,
        edgeColor: 0xf3f1eb,
        edgeOpacity: 0.9,
        fillColor: 0xd8d2c5,
        fillOpacity: 0.92,
        parallaxWeight: 0.98,
      },
      {
        pos: [0.34, 1.16, -0.18],
        size: [1.14, 0.022, 0.84],
        rotY: 0.22,
        solid: false,
        edgeColor: 0x4ade80,
        edgeOpacity: 0.7,
        fillColor: 0x12221a,
        fillOpacity: 0.14,
        parallaxWeight: 1.15,
      },
      // Vertical architectural wing / section cut plane
      {
        pos: [0.54, 0.68, 0.2],
        size: [0.024, 0.86, 0.74],
        rotY: 0.14,
        solid: false,
        edgeColor: 0xd8d2c5,
        edgeOpacity: 0.55,
        fillColor: 0x20242d,
        fillOpacity: 0.18,
        parallaxWeight: 0.86,
      },
    ];

    specs.forEach((s, idx) => {
      const planeGroup = new THREE.Group();
      planeGroup.position.set(...s.pos);
      planeGroup.rotation.y = s.rotY;

      const boxGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(...s.size));
      const mat = this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: s.fillColor,
          roughness: s.solid ? 0.68 : 0.28,
          metalness: s.solid ? 0.06 : 0.18,
          transparent: !s.solid,
          opacity: s.fillOpacity,
          depthWrite: s.solid,
        })
      );
      const slab = new THREE.Mesh(boxGeo, mat);

      const edgesGeo = this.tracker.trackGeometry(new THREE.EdgesGeometry(boxGeo));
      const edgeMat = this.tracker.trackMaterial(
        new THREE.LineBasicMaterial({
          color: s.edgeColor,
          transparent: true,
          opacity: s.edgeOpacity,
        })
      );
      const wireframe = new THREE.LineSegments(edgesGeo, edgeMat);

      planeGroup.add(slab, wireframe);

      // Physical thin architectural mullions along horizontal planes for crisp anti-aliased edge clarity
      if (s.size[1] < 0.1) {
        const barThick = 0.013;
        const barMat = this.tracker.trackMaterial(
          new THREE.MeshStandardMaterial({
            color: s.edgeColor,
            emissive: s.edgeColor,
            emissiveIntensity: 0.18,
            roughness: 0.4,
            metalness: 0.12,
            transparent: true,
            opacity: Math.min(1, s.edgeOpacity + 0.12),
          })
        );
        const xBarGeo = this.tracker.trackGeometry(
          new THREE.BoxGeometry(s.size[0], barThick, barThick)
        );
        const zBarGeo = this.tracker.trackGeometry(
          new THREE.BoxGeometry(barThick, barThick, s.size[2])
        );
        const frontBar = new THREE.Mesh(xBarGeo, barMat);
        frontBar.position.set(0, s.size[1] * 0.5, s.size[2] * 0.5);
        const backBar = new THREE.Mesh(xBarGeo, barMat);
        backBar.position.set(0, s.size[1] * 0.5, -s.size[2] * 0.5);
        const leftBar = new THREE.Mesh(zBarGeo, barMat);
        leftBar.position.set(-s.size[0] * 0.5, s.size[1] * 0.5, 0);
        const rightBar = new THREE.Mesh(zBarGeo, barMat);
        rightBar.position.set(s.size[0] * 0.5, s.size[1] * 0.5, 0);
        planeGroup.add(frontBar, backBar, leftBar, rightBar);
      }

      // Subtle architectural crosshairs on horizontal strata corners
      if (s.size[1] < 0.1) {
        const crossPts = [
          -s.size[0] * 0.5 - 0.06, 0, -s.size[2] * 0.5,
          -s.size[0] * 0.5 + 0.06, 0, -s.size[2] * 0.5,
          -s.size[0] * 0.5, 0, -s.size[2] * 0.5 - 0.06,
          -s.size[0] * 0.5, 0, -s.size[2] * 0.5 + 0.06,
        ];
        const crossGeo = this.tracker.trackGeometry(new THREE.BufferGeometry());
        crossGeo.setAttribute('position', new THREE.Float32BufferAttribute(crossPts, 3));
        const crossMat = this.tracker.trackMaterial(
          new THREE.LineBasicMaterial({
            color: 0x4ade80,
            transparent: true,
            opacity: 0.72,
          })
        );
        planeGroup.add(new THREE.LineSegments(crossGeo, crossMat));
      }

      this.archGroup.add(planeGroup);
      this.strataPlanes.push({
        group: planeGroup,
        basePos: new THREE.Vector3(...s.pos),
        phase: idx * 0.85,
        parallaxWeight: s.parallaxWeight,
      });
    });
  }

  private buildCrystallizingVoxels(): void {
    const count = 156;
    const voxelGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(1, 1, 1));
    const voxelMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.45,
        metalness: 0.12,
      })
    );

    this.voxelInstanced = new THREE.InstancedMesh(voxelGeo, voxelMat, count);
    this.voxelInstanced.frustumCulled = false;

    const greenColors = [0x4ade80, 0x2f855a, 0x226243, 0x6ee7b7];
    const archColors = [0xd8d2c5, 0xf3f1eb, 0x3b4252, 0x9ca3af];

    // Deterministic pseudo-random helper so HeroArtwork stays reproducible
    const hash = (i: number, salt: number) => {
      const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
      return s - Math.floor(s);
    };

    for (let i = 0; i < count; i++) {
      const h1 = hash(i, 1);
      const h2 = hash(i, 2);
      const h3 = hash(i, 3);
      const h4 = hash(i, 4);

      let homePos: THREE.Vector3;
      let colorHex: number;

      if (i < 96) {
        // Cluster A: Follow topographic contour terraces (lower-to-mid mineral voxels)
        const tier = i % 9;
        const frac = tier / 8;
        const baseY = THREE.MathUtils.lerp(-0.92, 0.36, frac);
        const theta = (i / 96) * Math.PI * 2 * 3.0 + h1 * 0.4;
        const baseR = THREE.MathUtils.lerp(1.94, 0.68, Math.pow(frac, 0.92));
        const r =
          baseR *
          (1 + 0.15 * Math.sin(theta * 2 + tier * 0.2) + 0.08 * Math.cos(theta * 3)) +
          (h2 - 0.5) * 0.14;
        homePos = new THREE.Vector3(
          Math.cos(theta) * r * 1.12,
          baseY + 0.05 + (h3 - 0.5) * 0.08,
          Math.sin(theta) * r * 0.86
        );
        colorHex = greenColors[i % greenColors.length];
      } else {
        // Cluster B: Rising architectural micro-voxels around cantilevered ivory planes
        const anchorPlane = this.strataPlanes[i % this.strataPlanes.length];
        const spreadX = (h1 - 0.5) * 1.75;
        const spreadY = (h2 - 0.35) * 0.72;
        const spreadZ = (h3 - 0.5) * 1.35;
        homePos = new THREE.Vector3(
          anchorPlane.basePos.x + spreadX,
          anchorPlane.basePos.y + spreadY,
          anchorPlane.basePos.z + spreadZ
        );
        colorHex = i % 4 === 0 ? 0x4ade80 : archColors[i % archColors.length];
      }

      // Scatter position biases toward left/back so crystallization visually arrives from Creeper blast
      const scatterPos = new THREE.Vector3(
        homePos.x - 1.65 - h1 * 1.8,
        homePos.y + (h2 - 0.35) * 1.9,
        homePos.z + (h3 - 0.5) * 2.2
      );

      const baseScale = i < 96 ? 0.036 + h4 * 0.036 : 0.032 + h4 * 0.044;
      const color = new THREE.Color(colorHex);

      this.voxelNodes.push({
        homePos,
        scatterPos,
        homeRot: new THREE.Euler(0, (i % 4) * (Math.PI * 0.25), 0),
        scatterRot: new THREE.Euler(h1 * 4, h2 * 4, h3 * 4),
        baseScale,
        phase: h1 * Math.PI * 2,
        driftAmp: 0.018 + h2 * 0.032,
        parallaxWeight: 0.45 + h3 * 0.75,
        delay: (i / count) * 0.28,
        color,
      });

      this.voxelInstanced.setColorAt(i, color);
    }

    if (this.voxelInstanced.instanceColor) {
      this.voxelInstanced.instanceColor.needsUpdate = true;
    }
    this.root.add(this.voxelInstanced);
  }

  private buildGpsSignalNodes(): void {
    const pulseCount = 16;
    const nodeGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.055, 0.055, 0.055));
    const nodeMat = this.tracker.trackMaterial(
      new THREE.MeshBasicMaterial({
        color: 0xf3f1eb,
        transparent: true,
        opacity: 0.9,
      })
    );
    this.signalInstanced = new THREE.InstancedMesh(nodeGeo, nodeMat, pulseCount);
    this.signalInstanced.frustumCulled = false;

    for (let i = 0; i < pulseCount; i++) {
      this.signalNodes.push({
        tOffset: i / pulseCount,
        speed: 0.055,
        scale: i % 4 === 0 ? 1.15 : 0.72,
      });
    }
    this.contourGroup.add(this.signalInstanced);
  }

  public update(_elapsed: number, dt: number, reducedMotion: boolean): void {
    this.reducedMotion = reducedMotion;

    if (!reducedMotion) {
      this.localElapsed += dt;
      if (this.isCrystallizing && this.externalRevealProgress === null) {
        this.crystallizeTime = Math.min(this.crystallizeDuration, this.crystallizeTime + dt);
        if (this.crystallizeTime >= this.crystallizeDuration) {
          this.isCrystallizing = false;
        }
      }
    }

    // Critically-damped pointer spring
    const stiffness = 56;
    const damping = 12.5;
    const ax = (this.targetPointer.x - this.springPos.x) * stiffness - this.springVel.x * damping;
    const ay = (this.targetPointer.y - this.springPos.y) * stiffness - this.springVel.y * damping;
    this.springVel.x += ax * dt;
    this.springVel.y += ay * dt;
    this.springPos.x += this.springVel.x * dt;
    this.springPos.y += this.springVel.y * dt;

    const rawCrystal =
      this.externalRevealProgress !== null
        ? this.externalRevealProgress
        : this.reducedMotion
          ? 1
          : this.crystallizeTime / this.crystallizeDuration;

    this.updateSceneTransforms(this.localElapsed, rawCrystal);
  }

  private updateSceneTransforms(t: number, crystalProgress: number): void {
    const px = this.reducedMotion ? 0 : this.springPos.x;
    const py = this.reducedMotion ? 0 : this.springPos.y;
    const calmBreath = this.reducedMotion ? 0 : Math.sin(t * 0.42) * 0.035;

    // Gentle orbital camera parallax without spinning
    this.camera.position.set(
      this.baseCamPos.x + px * 0.58 + calmBreath * 1.4,
      this.baseCamPos.y + py * 0.36 + Math.cos(t * 0.35) * (this.reducedMotion ? 0 : 0.03),
      this.baseCamPos.z - px * 0.16
    );
    this.camera.lookAt(this.baseLookAt);

    // Topographic contours: delicate stratified levitation & pointer response
    for (let i = 0; i < this.contourTiers.length; i++) {
      const tier = this.contourTiers[i];
      const wave = this.reducedMotion ? 0 : Math.sin(t * 0.72 + tier.phase) * 0.022;
      const y = tier.baseY + wave;
      const offsetX = px * 0.06 * tier.parallaxWeight;
      const offsetZ = -py * 0.06 * tier.parallaxWeight;
      tier.mesh.position.set(offsetX, y, offsetZ);
      tier.line.position.set(offsetX, y, offsetZ);
    }

    // Extruded architectural strata planes: poised equilibrium & subtle parallax depth
    for (let i = 0; i < this.strataPlanes.length; i++) {
      const p = this.strataPlanes[i];
      const hover = this.reducedMotion ? 0 : Math.sin(t * 0.65 + p.phase) * 0.026;
      const settleLift = (1 - THREE.MathUtils.smoothstep(crystalProgress, 0, 1)) * 0.25;
      p.group.position.set(
        p.basePos.x + px * 0.12 * p.parallaxWeight,
        p.basePos.y + hover + settleLift,
        p.basePos.z - py * 0.1 * p.parallaxWeight
      );
    }

    // Crystallizing voxels settle gracefully into equilibrium
    for (let i = 0; i < this.voxelNodes.length; i++) {
      const v = this.voxelNodes[i];
      const localP = THREE.MathUtils.clamp(
        (crystalProgress - v.delay) / Math.max(0.05, 1 - v.delay),
        0,
        1
      );
      const eased = 1 - Math.pow(1 - localP, 3);

      this.tmpVec.lerpVectors(v.scatterPos, v.homePos, eased);

      if (!this.reducedMotion) {
        const eqDrift = eased;
        this.tmpVec.y += Math.sin(t * 0.95 + v.phase) * v.driftAmp * eqDrift;
        this.tmpVec.x += Math.cos(t * 0.7 + v.phase) * v.driftAmp * 0.6 * eqDrift;
        // Subtle parallax shift proportional to depth weight
        this.tmpVec.x += px * 0.14 * v.parallaxWeight * eqDrift;
        this.tmpVec.y += py * 0.09 * v.parallaxWeight * eqDrift;
      }

      this.tmpEuler.set(
        THREE.MathUtils.lerp(v.scatterRot.x, v.homeRot.x, eased),
        THREE.MathUtils.lerp(v.scatterRot.y, v.homeRot.y, eased),
        THREE.MathUtils.lerp(v.scatterRot.z, v.homeRot.z, eased)
      );

      this.dummy.position.copy(this.tmpVec);
      this.dummy.rotation.copy(this.tmpEuler);
      this.dummy.scale.setScalar(v.baseScale * (0.65 + 0.35 * eased));
      this.dummy.updateMatrix();
      this.voxelInstanced.setMatrixAt(i, this.dummy.matrix);
    }
    this.voxelInstanced.instanceMatrix.needsUpdate = true;

    // GPS signal beads gliding calmly along primary contour loop
    if (this.primaryCurvePoints.length > 0) {
      const len = this.primaryCurvePoints.length;
      const offsetX = px * 0.06 * 0.58;
      const offsetZ = -py * 0.06 * 0.58;
      const wave = this.reducedMotion ? 0 : Math.sin(t * 0.72 + 4 * 0.55) * 0.022;

      for (let i = 0; i < this.signalNodes.length; i++) {
        const s = this.signalNodes[i];
        const progress = this.reducedMotion ? s.tOffset : (s.tOffset + t * s.speed) % 1;
        const exactIdx = progress * len;
        const idxA = Math.floor(exactIdx) % len;
        const idxB = (idxA + 1) % len;
        const alpha = exactIdx - Math.floor(exactIdx);

        this.tmpVec.lerpVectors(
          this.primaryCurvePoints[idxA],
          this.primaryCurvePoints[idxB],
          alpha
        );
        this.dummy.position.set(
          this.tmpVec.x + offsetX,
          this.tmpVec.y + wave,
          this.tmpVec.z + offsetZ
        );
        this.dummy.rotation.set(0, progress * Math.PI * 2, 0);
        this.dummy.scale.setScalar(s.scale * THREE.MathUtils.smoothstep(crystalProgress, 0.35, 1));
        this.dummy.updateMatrix();
        this.signalInstanced.setMatrixAt(i, this.dummy.matrix);
      }
      this.signalInstanced.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.tracker.disposeAll();
  }
}
