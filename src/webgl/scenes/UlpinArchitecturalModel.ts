import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type {
  StageId,
  UlpinExhibitionScene,
  ViewportContext,
  WorkChapterId,
} from '../core/types';
import { ResourceTracker } from '../core/ResourceTracker';

export interface UlpinState {
  explode: number;
  selectedFloor: number | null;
  is2D: boolean;
  isXRay: boolean;
  showUnderground: boolean;
  sectionCut: number | null;
  yaw: number;
  sunHour: number;
  measuredEdge: number | null;
}

export interface UlpinUnitHoverInfo {
  floorIndex: number;
  label: string;
  xPct: number;
  yPct: number;
}

export type UlpinStateListener = (state: Readonly<UlpinState>) => void;

interface MaterialEntry {
  mat: THREE.Material;
  baseOpacity: number;
  baseTransparent: boolean;
  baseDepthWrite: boolean;
}

interface AnnotationTick {
  group: THREE.Group;
  lineMat: THREE.LineBasicMaterial;
  pipMat: THREE.MeshBasicMaterial;
  baseX: number;
}

const DEFAULT_STATE: UlpinState = {
  explode: 0.2,
  selectedFloor: null,
  is2D: false,
  isXRay: false,
  showUnderground: true,
  sectionCut: null,
  yaw: 0.45,
  sunHour: 13.5,
  measuredEdge: null,
};

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * 3D ULPIN Architectural Digital Twin
 * Integrates the Blender-modeled multi-storey building (matte concrete slabs,
 * structural H-columns, mullions, clear reflective glazing, cantilevered balconies,
 * rooftop solar & pergola), 2D cadastral parcel boundary, volumetric property units,
 * subsurface utility conduits, architectural annotations, wireframe construction rig,
 * and deterministic in-viewport entrance/exit transitions inside #work-stage-viewport.
 */
export class UlpinArchitecturalModel implements UlpinExhibitionScene {
  public readonly id: StageId = 'ulpin';
  public readonly group = new THREE.Group();
  public readonly scene = new THREE.Scene();
  public readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  public readonly clearColor = 0x090a0c;
  public readonly clearAlpha = 0;

  private readonly tracker = new ResourceTracker();

  private readonly buildingRoot = new THREE.Group();
  private readonly floorGroups: THREE.Group[] = [
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
  ];
  private readonly roofGroup = new THREE.Group();
  private readonly unitMeshes: THREE.Mesh[] = [];
  private readonly undergroundGroup = new THREE.Group();
  private readonly parcelGroup = new THREE.Group();

  // Architectural wireframe construction rig (for ULPIN -> Robot morph)
  private readonly wireframeRoot = new THREE.Group();
  private readonly wireFloorGroups: THREE.Group[] = [
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
  ];
  private readonly wireRoofGroup = new THREE.Group();
  private readonly fallbackWireGroup = new THREE.Group();
  private readonly wireMatEntries: { mat: THREE.LineBasicMaterial; baseOpacity: number }[] = [];
  private readonly wireParcelFrameGroup = new THREE.Group();

  // Architectural annotation ticks, section-cut plane & cadastral datum lines
  private readonly annotationGroup = new THREE.Group();
  private readonly annotationTicks: AnnotationTick[] = [];
  private readonly parcelDimMats: THREE.LineBasicMaterial[] = [];
  private readonly sectionPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 10);
  private sectionCutFrame!: THREE.LineLoop;
  private clippingApplied = false;

  // Material baselines per logical layer for clean reversible fades
  private readonly floorMatEntries: MaterialEntry[][] = [[], [], [], []];
  private readonly roofMatEntries: MaterialEntry[] = [];
  private readonly undergroundMatEntries: MaterialEntry[] = [];
  private parcelGroundMat!: THREE.MeshStandardMaterial;
  private parcelGroundMesh!: THREE.Mesh;
  private parcelBorderMat!: THREE.LineBasicMaterial;
  private parcelBorderLoop!: THREE.LineLoop;
  private parcelMarkerMat!: THREE.MeshStandardMaterial;
  private readonly parcelMarkers: THREE.Mesh[] = [];
  private readonly parcelEdgeLines: THREE.Line[] = [];
  private readonly parcelEdgeMats: THREE.LineBasicMaterial[] = [];
  private readonly customTwinGroup = new THREE.Group();
  private customFloors: {
    group: THREE.Group;
    mat: THREE.MeshStandardMaterial;
    wireMat: THREE.LineBasicMaterial;
    idx: number;
  }[] = [];
  private customBorder: THREE.LineLoop | null = null;
  private usingCustomParcel = false;
  private keyLight!: THREE.DirectionalLight;

  private glbLoaded = false;
  private maxHorizontalSpan = 7.0;
  private disposed = false;

  private state: UlpinState = { ...DEFAULT_STATE };
  private readonly listeners = new Set<UlpinStateListener>();

  // Story & Transition Drivers
  private storyProgress = 0;
  private hasManualOverride = false;
  private entranceProgress = 1;
  private exitProgress = 0;

  private currentExplode = DEFAULT_STATE.explode;
  private currentScaleY = 1.0;
  private currentYaw = DEFAULT_STATE.yaw;
  private currentCamPos = new THREE.Vector3(6.5, 4.8, 7.5);
  private currentLookAt = new THREE.Vector3(0, 1.8, 0);
  private hasFittedOnce = false;
  private containerAspect = 16 / 10;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly tmpProj = new THREE.Vector3();
  private hoveredUnitIdx: number | null = null;
  private readonly unitSlideOffsets = [0, 0, 0, 0];
  private onUnitHover?: (info: UlpinUnitHoverInfo | null) => void;

  constructor() {
    this.setupLighting();
    this.buildParcelAndGround();
    this.buildPropertyUnits();
    this.buildUndergroundConduits();
    this.buildAnnotations();
    this.buildWireframeFallback();
    this.loadBuildingModel();

    this.buildingRoot.add(this.roofGroup, this.customTwinGroup);
    this.customTwinGroup.visible = false;
    for (let i = 0; i < 4; i++) {
      this.wireframeRoot.add(this.wireFloorGroups[i]);
    }
    this.wireframeRoot.add(this.wireRoofGroup, this.fallbackWireGroup, this.wireParcelFrameGroup);
    this.wireframeRoot.visible = false;

    this.group.add(
      this.parcelGroup,
      this.buildingRoot,
      this.undergroundGroup,
      this.annotationGroup,
      this.wireframeRoot
    );
    this.scene.add(this.group);

    this.applyTransitionVisuals();
    this.fitCameraToBounds(this.camera, this.containerAspect, true);
  }

  public init(ctx: ViewportContext): void {
    this.scene.environment = ctx.envTexture;
    this.scene.environmentIntensity = 0.55;
  }

  public resize(width: number, height: number, _dpr: number, aspect: number): void {
    if (width <= 0 || height <= 0) return;
    this.containerAspect = Math.max(0.25, aspect);
    this.camera.aspect = this.containerAspect;
    this.camera.updateProjectionMatrix();
    this.fitCameraToBounds(this.camera, this.containerAspect, true);
  }

  public setActive(active: boolean): void {
    if (!active && this.hoveredUnitIdx !== null) {
      this.hoveredUnitIdx = null;
      this.onUnitHover?.(null);
    }
  }

  public setOnUnitHover(cb: (info: UlpinUnitHoverInfo | null) => void): void {
    this.onUnitHover = cb;
  }

  public setPointer(_nx: number, _ny: number): void {
    // Reserved for optional subtle inspection tilt
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xe8e6e0, 0x161920, 0.72);
    const key = new THREE.DirectionalLight(0xfff4e2, 1.08);
    key.position.set(6.5, 9.8, 6.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 30;
    key.shadow.camera.left = -5.5;
    key.shadow.camera.right = 5.5;
    key.shadow.camera.top = 7.8;
    key.shadow.camera.bottom = -4.5;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.015;
    key.shadow.radius = 3;
    this.keyLight = key;

    const fill = new THREE.DirectionalLight(0xd0e2f6, 0.44);
    fill.position.set(-6.5, 4.5, 5.0);

    const rim = new THREE.DirectionalLight(0xb59b75, 0.40);
    rim.position.set(0, 5.0, -7.0);

    this.scene.add(hemi, key, fill, rim);
    this.applySunPosition(this.state.sunHour);
  }

  private applySunPosition(hour: number): void {
    if (!this.keyLight) return;
    const h = Math.max(6, Math.min(18, hour));
    const norm = (h - 6) / 12; // 0 (6am) -> 1 (6pm)
    const azimuth = lerp(-1.15, 1.15, norm);
    const elev = Math.sin(norm * Math.PI);
    this.keyLight.position.set(
      Math.sin(azimuth) * 9.5,
      3.4 + elev * 8.6,
      Math.cos(azimuth) * 7.2
    );
    const warmth = 1 - Math.sin(norm * Math.PI); // warmer sunrise/sunset
    this.keyLight.color.setHex(0xfff5e8).lerp(new THREE.Color(0xffb470), warmth * 0.58);
    this.keyLight.intensity = 0.92 + elev * 0.36;
  }

  private buildParcelAndGround(): void {
    const parcelPts = [
      new THREE.Vector3(-2.7, 0.02, -2.1),
      new THREE.Vector3(2.7, 0.02, -2.1),
      new THREE.Vector3(2.7, 0.02, 2.1),
      new THREE.Vector3(-2.7, 0.02, 2.1),
    ];
    const pGeo = this.tracker.trackGeometry(new THREE.BufferGeometry().setFromPoints(parcelPts));
    this.parcelBorderMat = this.tracker.trackMaterial(
      new THREE.LineBasicMaterial({ color: 0xb59b75, transparent: true, opacity: 0.92 })
    );
    this.parcelBorderLoop = new THREE.LineLoop(pGeo, this.parcelBorderMat);
    this.parcelGroup.add(this.parcelBorderLoop);

    const groundGeo = this.tracker.trackGeometry(new THREE.PlaneGeometry(5.8, 4.6));
    this.parcelGroundMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x111316,
        roughness: 0.92,
        metalness: 0.04,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
      })
    );
    this.parcelGroundMesh = new THREE.Mesh(groundGeo, this.parcelGroundMat);
    this.parcelGroundMesh.rotation.x = -Math.PI / 2;
    this.parcelGroundMesh.receiveShadow = true;
    this.parcelGroup.add(this.parcelGroundMesh);

    const markerGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(0.13, 0.055, 0.13));
    this.parcelMarkerMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xd98a3c,
        roughness: 0.55,
        metalness: 0.25,
        transparent: true,
        opacity: 1,
      })
    );

    for (const pt of parcelPts) {
      const marker = new THREE.Mesh(markerGeo, this.parcelMarkerMat);
      marker.position.set(pt.x, 0.028, pt.z);
      this.parcelMarkers.push(marker);
      this.parcelGroup.add(marker);
    }

    // Individual selectable cadastral boundary edges (North, East, South, West)
    for (let i = 0; i < 4; i++) {
      const a = parcelPts[i];
      const b = parcelPts[(i + 1) % 4];
      const eGeo = this.tracker.trackGeometry(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(a.x, 0.048, a.z),
          new THREE.Vector3(b.x, 0.048, b.z),
        ])
      );
      const eMat = this.tracker.trackMaterial(
        new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0 })
      );
      const line = new THREE.Line(eGeo, eMat);
      line.visible = false;
      this.parcelEdgeLines.push(line);
      this.parcelEdgeMats.push(eMat);
      this.parcelGroup.add(line);
    }
  }

  private buildPropertyUnits(): void {
    const unitGeo = this.tracker.trackGeometry(new THREE.BoxGeometry(1.24, 0.54, 1.10));

    for (let f = 0; f < 4; f++) {
      const isPenthouse = f === 3;
      const uMat = this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: isPenthouse ? 0xd98a3c : 0x10b981,
          emissive: isPenthouse ? 0x78350f : 0x064e3b,
          emissiveIntensity: 0.05,
          roughness: 0.48,
          metalness: 0.05,
          transparent: true,
          opacity: 0.56,
        })
      );

      const unit = new THREE.Mesh(unitGeo, uMat);
      unit.position.set(f % 2 === 0 ? -0.92 : 0.92, 0.44, 0.38);
      this.unitMeshes.push(unit);
      this.floorGroups[f].add(unit);
      this.buildingRoot.add(this.floorGroups[f]);
    }
  }

  private buildUndergroundConduits(): void {
    const pipeGeo = this.tracker.trackGeometry(new THREE.CylinderGeometry(0.065, 0.065, 5.1, 14));
    pipeGeo.rotateZ(Math.PI / 2);

    const riserGeo = this.tracker.trackGeometry(new THREE.CylinderGeometry(0.045, 0.045, 0.45, 10));

    const makeConduitMat = (color: number, emissive: number): THREE.MeshStandardMaterial => {
      const m = this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color,
          emissive,
          emissiveIntensity: 0.09,
          roughness: 0.45,
          metalness: 0.2,
          transparent: false,
          opacity: 1,
        })
      );
      this.undergroundMatEntries.push({
        mat: m,
        baseOpacity: 1,
        baseTransparent: false,
        baseDepthWrite: true,
      });
      return m;
    };

    const wMat = makeConduitMat(0x3b82f6, 0x1d4ed8);
    const eMat = makeConduitMat(0xd98a3c, 0x92400e);
    const fMat = makeConduitMat(0x10b981, 0x047857);

    const specs: Array<{ y: number; z: number; mat: THREE.MeshStandardMaterial; rx: number }> = [
      { y: -0.45, z: -0.8, mat: wMat, rx: -1.1 },
      { y: -0.7, z: 0.0, mat: eMat, rx: 0.0 },
      { y: -0.95, z: 0.8, mat: fMat, rx: 1.1 },
    ];

    for (const s of specs) {
      const pipe = new THREE.Mesh(pipeGeo, s.mat);
      pipe.position.set(0, s.y, s.z);
      const riser = new THREE.Mesh(riserGeo, s.mat);
      riser.position.set(s.rx, s.y + 0.225, s.z);
      this.undergroundGroup.add(pipe, riser);
    }
  }

  private buildAnnotations(): void {
    const tickGeo = this.tracker.trackGeometry(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0.04, 0),
        new THREE.Vector3(0.54, 0.04, 0),
      ])
    );
    const pipGeo = this.tracker.trackGeometry(new THREE.SphereGeometry(0.036, 8, 6));

    for (let i = 0; i < 4; i++) {
      const tickGroup = new THREE.Group();
      const baseX = 2.02;
      tickGroup.position.set(baseX, 0.08 + i * 0.95, 1.32);

      const lineMat = this.tracker.trackMaterial(
        new THREE.LineBasicMaterial({
          color: i === 3 ? 0xd98a3c : 0xe2dfd7,
          transparent: true,
          opacity: 0.68,
        })
      );
      const pipMat = this.tracker.trackMaterial(
        new THREE.MeshBasicMaterial({
          color: i === 3 ? 0xd98a3c : 0x10b981,
          transparent: true,
          opacity: 0.9,
        })
      );

      const line = new THREE.Line(tickGeo, lineMat);
      const pip = new THREE.Mesh(pipGeo, pipMat);
      pip.position.set(0.54, 0.04, 0);

      tickGroup.add(line, pip);
      this.annotationGroup.add(tickGroup);
      this.annotationTicks.push({ group: tickGroup, lineMat, pipMat, baseX });
    }

    // Parcel cadastral dimension ticks along front & west border
    const makeDimLine = (pts: THREE.Vector3[], color: number) => {
      const geo = this.tracker.trackGeometry(new THREE.BufferGeometry().setFromPoints(pts));
      const mat = this.tracker.trackMaterial(
        new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.45 })
      );
      this.parcelDimMats.push(mat);
      this.annotationGroup.add(new THREE.LineSegments(geo, mat));
    };

    makeDimLine(
      [
        new THREE.Vector3(-2.7, 0.03, 2.34),
        new THREE.Vector3(2.7, 0.03, 2.34),
        new THREE.Vector3(-2.7, 0.03, 2.24),
        new THREE.Vector3(-2.7, 0.03, 2.44),
        new THREE.Vector3(2.7, 0.03, 2.24),
        new THREE.Vector3(2.7, 0.03, 2.44),
      ],
      0xd98a3c
    );

    makeDimLine(
      [
        new THREE.Vector3(-2.96, 0.03, -2.1),
        new THREE.Vector3(-2.96, 0.03, 2.1),
        new THREE.Vector3(-3.06, 0.03, -2.1),
        new THREE.Vector3(-2.86, 0.03, -2.1),
        new THREE.Vector3(-3.06, 0.03, 2.1),
        new THREE.Vector3(-2.86, 0.03, 2.1),
      ],
      0x94a3b8
    );

    // Interactive horizontal section-cut datum perimeter
    const cutPts = [
      new THREE.Vector3(-2.25, 0, -1.75),
      new THREE.Vector3(2.25, 0, -1.75),
      new THREE.Vector3(2.25, 0, 1.75),
      new THREE.Vector3(-2.25, 0, 1.75),
    ];
    const cutGeo = this.tracker.trackGeometry(new THREE.BufferGeometry().setFromPoints(cutPts));
    const cutMat = this.tracker.trackMaterial(
      new THREE.LineBasicMaterial({ color: 0xe29b4d, transparent: true, opacity: 0.92 })
    );
    this.sectionCutFrame = new THREE.LineLoop(cutGeo, cutMat);
    this.sectionCutFrame.visible = false;
    this.group.add(this.sectionCutFrame);
  }

  private buildWireframeFallback(): void {
    const addWireBox = (
      parent: THREE.Group,
      w: number,
      h: number,
      d: number,
      y: number,
      color: number,
      opacity: number
    ) => {
      const box = new THREE.BoxGeometry(w, h, d);
      const edges = this.tracker.trackGeometry(new THREE.EdgesGeometry(box));
      box.dispose();
      const mat = this.tracker.trackMaterial(
        new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false })
      );
      const segs = new THREE.LineSegments(edges, mat);
      segs.position.y = y;
      parent.add(segs);
      this.wireMatEntries.push({ mat, baseOpacity: opacity });
    };

    for (let f = 0; f < 4; f++) {
      addWireBox(this.fallbackWireGroup, 3.84, 0.84, 2.84, 0.08 + f * 1.15 + 0.42, 0xf4f1ea, 0.65);
    }

    // Outer CAD blueprint datum circle & parcel construction frame
    const ringPts: THREE.Vector3[] = [];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      ringPts.push(new THREE.Vector3(Math.cos(a) * 3.1, 0.04, Math.sin(a) * 3.1));
    }
    const ringGeo = this.tracker.trackGeometry(new THREE.BufferGeometry().setFromPoints(ringPts));
    const ringMat = this.tracker.trackMaterial(
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45, depthWrite: false })
    );
    this.wireParcelFrameGroup.add(new THREE.LineLoop(ringGeo, ringMat));
    this.wireMatEntries.push({ mat: ringMat, baseOpacity: 0.45 });
  }

  private buildGlbWireframe(gltfObj: THREE.Object3D, targetWireGroup: THREE.Group): void {
    gltfObj.updateMatrixWorld(true);
    const invParent = new THREE.Matrix4().copy(gltfObj.matrixWorld).invert();
    const relMatrix = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();

    gltfObj.traverse((child) => {
      if (!(child instanceof THREE.Mesh) || !child.geometry) return;
      relMatrix.multiplyMatrices(invParent, child.matrixWorld);
      relMatrix.decompose(pos, quat, scale);

      const isGlass = child.name.toLowerCase().includes('glass');
      const isRoof = child.name.toLowerCase().includes('roof');
      const color = isGlass ? 0x38bdf8 : isRoof ? 0xd98a3c : 0xf4f1ea;
      const opacity = isGlass ? 0.34 : 0.72;

      const edgesGeo = this.tracker.trackGeometry(new THREE.EdgesGeometry(child.geometry, 14));
      const edgeMat = this.tracker.trackMaterial(
        new THREE.LineBasicMaterial({
          color,
          transparent: true,
          opacity,
          depthWrite: false,
        })
      );
      const segs = new THREE.LineSegments(edgesGeo, edgeMat);
      segs.position.copy(pos).add(gltfObj.position);
      segs.quaternion.copy(quat);
      segs.scale.copy(scale);

      targetWireGroup.add(segs);
      this.wireMatEntries.push({ mat: edgeMat, baseOpacity: opacity });
    });
  }

  private loadBuildingModel(): void {
    const loader = new GLTFLoader();
    loader.load('./models/ulpin_building.glb', (gltf) => {
      if (this.disposed) return;

      const children = [...gltf.scene.children];
      for (const obj of children) {
        const name = obj.name;
        let matEntries: MaterialEntry[] = this.floorMatEntries[0];
        let targetFloorGroup: THREE.Group = this.floorGroups[0];
        let targetWireGroup: THREE.Group = this.wireFloorGroups[0];

        if (name === 'RoofGroup' || name.startsWith('Roof') || name.startsWith('Pergola')) {
          obj.position.y -= 3.8;
          targetFloorGroup = this.roofGroup;
          targetWireGroup = this.wireRoofGroup;
          matEntries = this.roofMatEntries;
        } else {
          const floorMatch = name.match(/Floor_(\d+)|_(\d+)/);
          const idx = floorMatch
            ? Math.min(3, Math.max(0, parseInt(floorMatch[1] ?? floorMatch[2], 10)))
            : 0;
          obj.position.y -= idx * 0.95;
          targetFloorGroup = this.floorGroups[idx];
          targetWireGroup = this.wireFloorGroups[idx];
          matEntries = this.floorMatEntries[idx];
        }

        this.refineArchitecturalMaterials(obj, matEntries);
        targetFloorGroup.add(obj);
        this.buildGlbWireframe(obj, targetWireGroup);
      }

      this.tracker.trackObject(gltf.scene);
      this.glbLoaded = true;
      this.fallbackWireGroup.visible = false;

      // Measure horizontal footprint cleanly across full rotation
      const spanBox = new THREE.Box3();
      spanBox.expandByObject(this.parcelGroup);
      spanBox.expandByObject(this.buildingRoot);
      const size = new THREE.Vector3();
      spanBox.getSize(size);
      if (size.x > 0 && size.z > 0) {
        this.maxHorizontalSpan = Math.max(6.9, Math.hypot(size.x, size.z));
      }

      this.applyTransitionVisuals();
      this.fitCameraToBounds(this.camera, this.containerAspect, true);
    });
  }

  private refineArchitecturalMaterials(
    root: THREE.Object3D,
    registry: MaterialEntry[]
  ): void {
    const matCloneCache = new Map<string, THREE.Material>();

    root.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;

      const refineOne = (srcMat: THREE.Material): THREE.Material => {
        let mat = matCloneCache.get(srcMat.uuid);
        if (!mat) {
          mat = this.tracker.trackMaterial(srcMat.clone());
          matCloneCache.set(srcMat.uuid, mat);

          if (mat instanceof THREE.MeshStandardMaterial) {
            const matName = mat.name.toLowerCase();
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = 0;

            if (matName.includes('glass')) {
              mat.transparent = true;
              mat.opacity = 0.24;
              mat.roughness = 0.05;
              mat.metalness = 0.08;
              mat.depthWrite = false;
              mat.side = THREE.DoubleSide;
              mat.envMapIntensity = 0.78;
            } else if (matName.includes('concrete')) {
              mat.roughness = 0.90;
              mat.metalness = 0.02;
              mat.envMapIntensity = 0.30;
            } else {
              mat.envMapIntensity = 0.58;
            }
          }

          registry.push({
            mat,
            baseOpacity: mat.opacity,
            baseTransparent: mat.transparent,
            baseDepthWrite: mat.depthWrite,
          });
        }

        const isGlass = mat.name.toLowerCase().includes('glass');
        child.castShadow = !isGlass;
        child.receiveShadow = !isGlass;
        return mat;
      };

      if (Array.isArray(child.material)) {
        child.material = child.material.map(refineOne);
      } else if (child.material) {
        child.material = refineOne(child.material);
      }
    });
  }

  private setLayerOpacity(entries: MaterialEntry[], alpha: number): void {
    const a = clamp01(alpha);
    for (const entry of entries) {
      if (a >= 0.995) {
        entry.mat.transparent = entry.baseTransparent;
        entry.mat.opacity = entry.baseOpacity;
        entry.mat.depthWrite = entry.baseDepthWrite;
      } else {
        entry.mat.transparent = true;
        entry.mat.opacity = entry.baseOpacity * a;
        entry.mat.depthWrite = a >= 0.55 ? entry.baseDepthWrite : false;
      }
    }
  }

  private applyTransitionVisuals(): void {
    const ent = this.entranceProgress;
    const ext = this.exitProgress;

    const effectiveExplode = this.hasManualOverride
      ? this.currentExplode
      : clamp01(this.currentExplode + this.storyProgress * 0.42);
    const floorPitch = 0.95 + effectiveExplode * 0.65;

    // Exit phases (synchronized cleanly with CompanionRobot entrance across 0.36..0.90):
    // - 0.00..0.24: annotations retract & fade out
    // - 0.02..0.30: units & underground fade out
    // - 0.08..0.38: solid concrete/glass fades cleanly out before Robot wireframe appears
    // - 0.38..0.68: architectural wireframe contracts & fades cleanly out as Robot coalesces
    const exitSolidFade = 1 - smoothstep(0.08, 0.38, ext);
    const exitParcelFade = 1 - smoothstep(0.32, 0.62, ext);
    const exitUgFade = 1 - smoothstep(0.02, 0.28, ext);
    const exitUnitFade = 1 - smoothstep(0.02, 0.30, ext);
    const exitAnnotRetract = smoothstep(0.0, 0.24, ext);

    // 1. Parcel footprint & corner markers
    const entParcelBorder = smoothstep(0.0, 0.34, ent);
    const entParcelGround = smoothstep(0.12, 0.50, ent);
    const parcelBorderAlpha = entParcelBorder * exitParcelFade;
    const parcelGroundAlpha = entParcelGround * exitParcelFade;

    this.parcelBorderLoop.visible = parcelBorderAlpha > 0.01;
    this.parcelBorderMat.opacity = parcelBorderAlpha;
    this.parcelGroundMesh.visible = parcelGroundAlpha > 0.01;
    this.parcelGroundMat.opacity = 0.84 * parcelGroundAlpha;
    this.parcelMarkerMat.opacity = parcelBorderAlpha;
    for (const marker of this.parcelMarkers) {
      marker.visible = parcelBorderAlpha > 0.01;
    }

    // 2. Underground utility conduits
    const entUg = smoothstep(0.20, 0.66, ent);
    const ugAlpha = entUg * exitUgFade;
    const ugVisible = this.state.showUnderground && ugAlpha > 0.01;
    this.undergroundGroup.visible = ugVisible;
    this.undergroundGroup.position.y =
      -effectiveExplode * 0.45 - (1 - entUg) * 0.32;
    this.setLayerOpacity(this.undergroundMatEntries, ugAlpha);

    // 3. Floors 0..3 & Roof extrusion from parcel boundary
    const baseScaleY = this.currentScaleY;
    this.buildingRoot.scale.y = baseScaleY;

    for (let i = 0; i < 4; i++) {
      const tStart = 0.20 + i * 0.12;
      const tEnd = tStart + 0.30;
      const floorEnt = smoothstep(tStart, tEnd, ent);
      const restY = 0.08 + i * floorPitch;
      const startY = 0.02 + i * 0.18;

      const fg = this.floorGroups[i];
      fg.position.y = lerp(startY, restY, floorEnt);
      fg.scale.y = Math.max(0.02, floorEnt);

      const floorAlpha =
        smoothstep(0.0, 0.45, floorEnt) * exitSolidFade * (this.state.isXRay ? 0.22 : 1.0);
      fg.visible = !this.usingCustomParcel && floorAlpha > 0.01;
      this.setLayerOpacity(this.floorMatEntries[i], floorAlpha);

      // Sync matching wireframe floor height
      const wfg = this.wireFloorGroups[i];
      wfg.position.y = fg.position.y;
      wfg.scale.y = fg.scale.y;

      // Volumetric property units
      const uMesh = this.unitMeshes[i];
      const uMat = uMesh.material as THREE.MeshStandardMaterial;
      const isSel = this.state.selectedFloor === i;
      const baseUnitOp = this.state.selectedFloor === null ? 0.56 : isSel ? 0.80 : 0.16;
      const unitEnt = smoothstep(0.60, 0.94, ent);
      const unitAlpha = unitEnt * exitUnitFade;
      uMesh.visible = !this.usingCustomParcel && unitAlpha > 0.01;
      uMat.emissiveIntensity = isSel ? 0.18 : 0.05;
      uMat.opacity = baseUnitOp * unitAlpha;
    }

    if (this.usingCustomParcel) {
      this.customTwinGroup.visible = exitSolidFade > 0.01;
      for (const cf of this.customFloors) {
        const restY = 0.08 + cf.idx * (0.94 + effectiveExplode * 0.72);
        cf.group.position.y = restY;
        const isSel = this.state.selectedFloor === cf.idx;
        const op = this.state.isXRay ? 0.28 : isSel ? 0.96 : this.state.selectedFloor !== null ? 0.44 : 0.84;
        cf.mat.opacity = op * exitSolidFade;
        cf.mat.emissiveIntensity = isSel ? 0.22 : 0.06;
        cf.wireMat.opacity = (isSel || this.state.isXRay ? 0.9 : 0.48) * exitSolidFade;
      }
    } else {
      this.customTwinGroup.visible = false;
    }

    const activeCut =
      this.state.sectionCut !== null &&
      this.state.sectionCut > 0.04 &&
      this.state.sectionCut < 0.98 &&
      !this.state.is2D &&
      ext < 0.05;
    const roofTopY = 0.08 + 4 * floorPitch + 0.55;
    const cutY = lerp(0.18, roofTopY, this.state.sectionCut ?? 1);
    this.sectionPlane.set(new THREE.Vector3(0, -1, 0), cutY);

    if (this.sectionCutFrame) {
      this.sectionCutFrame.visible = activeCut;
      this.sectionCutFrame.position.y = cutY;
      this.sectionCutFrame.rotation.y = this.group.rotation.y;
    }

    if (activeCut !== this.clippingApplied) {
      this.clippingApplied = activeCut;
      const planes = activeCut ? [this.sectionPlane] : [];
      for (const arr of this.floorMatEntries) {
        for (const e of arr) {
          e.mat.clippingPlanes = planes;
          e.mat.clipShadows = activeCut;
          e.mat.needsUpdate = true;
        }
      }
      for (const e of this.roofMatEntries) {
        e.mat.clippingPlanes = planes;
        e.mat.clipShadows = activeCut;
        e.mat.needsUpdate = true;
      }
      for (const u of this.unitMeshes) {
        const m = u.material as THREE.Material;
        m.clippingPlanes = planes;
        m.needsUpdate = true;
      }
    }

    const roofEnt = smoothstep(0.68, 0.96, ent);
    const roofRestY = 0.08 + 4 * floorPitch - 0.1;
    this.roofGroup.position.y = lerp(0.55, roofRestY, roofEnt);
    this.roofGroup.scale.y = Math.max(0.02, roofEnt);
    const roofAlpha =
      smoothstep(0.0, 0.45, roofEnt) * exitSolidFade * (this.state.isXRay ? 0.22 : 1.0);
    this.roofGroup.visible = !this.usingCustomParcel && roofAlpha > 0.01;
    this.setLayerOpacity(this.roofMatEntries, roofAlpha);

    this.wireRoofGroup.position.y = this.roofGroup.position.y;
    this.wireRoofGroup.scale.y = this.roofGroup.scale.y;

    // 4. Architectural Annotations (fade in on entrance; retract & fade out first on exit)
    const annotEnt = smoothstep(0.64, 0.96, ent);
    const annotAlpha = annotEnt * (1 - exitAnnotRetract);
    this.annotationGroup.visible = annotAlpha > 0.01 && !this.state.is2D;
    if (this.annotationGroup.visible) {
      const retractScale = 1 - exitAnnotRetract * 0.85;
      for (let i = 0; i < this.annotationTicks.length; i++) {
        const tick = this.annotationTicks[i];
        tick.group.position.y = this.floorGroups[i].position.y + 0.35;
        tick.group.position.x = lerp(tick.baseX, 0.65, exitAnnotRetract);
        tick.group.scale.x = retractScale;
        tick.lineMat.opacity = 0.68 * annotAlpha;
        tick.pipMat.opacity = 0.9 * annotAlpha;
      }
      for (const dimMat of this.parcelDimMats) {
        dimMat.opacity = 0.45 * annotAlpha;
      }
    }

    // 5. Wireframe Architectural Construction Lines (active during ULPIN -> Robot exit)
    const wireIn = smoothstep(0.06, 0.28, ext);
    const wireOut = 1 - smoothstep(0.38, 0.68, ext);
    const xrayWireAlpha = this.state.isXRay ? 0.42 : 0;
    const wireAlpha = ext > 0.005 ? Math.max(xrayWireAlpha, wireIn * wireOut) : xrayWireAlpha;
    this.wireframeRoot.visible = wireAlpha > 0.01;
    if (this.wireframeRoot.visible) {
      this.fallbackWireGroup.visible = !this.glbLoaded;
      const contract = smoothstep(0.36, 0.68, ext);
      this.wireframeRoot.scale.set(
        lerp(1.0, 0.72, contract),
        lerp(baseScaleY, 0.78 * baseScaleY, contract),
        lerp(1.0, 0.72, contract)
      );
      for (const entry of this.wireMatEntries) {
        entry.mat.opacity = entry.baseOpacity * wireAlpha;
      }
    }
  }

  // --- Unified State & Event Emitter ---

  public getState(): Readonly<UlpinState> {
    return { ...this.state };
  }

  public onStateChange(listener: UlpinStateListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitState(): void {
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  public setExplode(v: number): void {
    const clamped = clamp01(v);
    this.hasManualOverride = true;
    this.storyProgress = 0;
    if (this.state.explode === clamped) return;
    this.state.explode = clamped;
    this.emitState();
  }

  public set2DMode(enabled: boolean): void {
    this.hasManualOverride = true;
    this.storyProgress = 0;
    if (this.state.is2D === enabled) return;
    this.state.is2D = enabled;
    this.emitState();
  }

  public setXRay(enabled: boolean): void {
    this.hasManualOverride = true;
    this.storyProgress = 0;
    if (this.state.isXRay === enabled) return;
    this.state.isXRay = enabled;
    this.applyTransitionVisuals();
    this.emitState();
  }

  /** Returns true when cursor hovers clickable building units or floor strata. */
  public checkHover(nx: number, ny: number): boolean {
    if (!this.group.visible) {
      if (this.hoveredUnitIdx !== null) {
        this.hoveredUnitIdx = null;
        this.onUnitHover?.(null);
      }
      return false;
    }
    this.pointerNdc.set(nx, ny);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    if (!this.usingCustomParcel && this.unitMeshes.length > 0) {
      const unitHits = this.raycaster.intersectObjects(this.unitMeshes, false);
      if (unitHits.length > 0) {
        const idx = this.unitMeshes.indexOf(unitHits[0].object as THREE.Mesh);
        if (idx >= 0) {
          this.hoveredUnitIdx = idx;
          unitHits[0].object.getWorldPosition(this.tmpProj);
          this.tmpProj.y += 0.36;
          this.tmpProj.project(this.camera);
          const labels = [
            'GROUND // 240 m² COMMERCIAL LOBBY',
            'UNIT 101 // RESIDENTIAL WING (118 m²)',
            'UNIT 202 // TERRACE STRATA (124 m²)',
            'PENTHOUSE // SOLAR & CORE VOLUME',
          ];
          this.onUnitHover?.({
            floorIndex: idx,
            label: labels[idx] || `FLOOR ${idx}`,
            xPct: Math.max(14, Math.min(86, (this.tmpProj.x * 0.5 + 0.5) * 100)),
            yPct: Math.max(12, Math.min(82, (-this.tmpProj.y * 0.5 + 0.5) * 100)),
          });
          return true;
        }
      }
    }
    if (this.hoveredUnitIdx !== null) {
      this.hoveredUnitIdx = null;
      this.onUnitHover?.(null);
    }
    return this.floorGroups.some((fg) => this.raycaster.intersectObject(fg, true).length > 0);
  }

  public handleClick(nx: number, ny: number): number | null {
    this.pointerNdc.set(nx, ny);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const markerHits = this.raycaster.intersectObjects(this.parcelMarkers, false);
    if (markerHits.length > 0) {
      const idx = this.parcelMarkers.indexOf(markerHits[0].object as THREE.Mesh);
      if (idx >= 0) {
        this.setMeasuredEdge(this.state.measuredEdge === idx ? null : idx);
        return this.state.selectedFloor;
      }
    }

    const unitHits = this.raycaster.intersectObjects(this.unitMeshes, false);
    if (unitHits.length > 0) {
      const idx = this.unitMeshes.indexOf(unitHits[0].object as THREE.Mesh);
      if (idx >= 0) {
        this.setSelectedFloor(this.state.selectedFloor === idx ? null : idx);
        return this.state.selectedFloor;
      }
    }

    for (let i = 0; i < this.floorGroups.length; i++) {
      if (this.raycaster.intersectObject(this.floorGroups[i], true).length > 0) {
        this.setSelectedFloor(this.state.selectedFloor === i ? null : i);
        return this.state.selectedFloor;
      }
    }
    return this.state.selectedFloor;
  }

  public setSelectedFloor(idx: number | null): void {
    this.hasManualOverride = true;
    this.storyProgress = 0;
    const normalized = idx === null ? null : Math.max(0, Math.min(3, idx));
    if (this.state.selectedFloor === normalized) return;
    this.state.selectedFloor = normalized;
    this.emitState();
  }

  public setShowUnderground(show: boolean): void {
    this.hasManualOverride = true;
    this.storyProgress = 0;
    if (this.state.showUnderground === show) return;
    this.state.showUnderground = show;
    this.applyTransitionVisuals();
    this.emitState();
  }

  public rotateBy(delta: number): void {
    this.hasManualOverride = true;
    this.storyProgress = 0;
    this.state.yaw += delta;
    this.emitState();
  }

  public setSectionCut(ratio: number | null): void {
    this.hasManualOverride = true;
    this.storyProgress = 0;
    const next = ratio === null || ratio >= 0.98 ? null : clamp01(ratio);
    if (this.state.sectionCut === next) return;
    this.state.sectionCut = next;
    this.applyTransitionVisuals();
    this.emitState();
  }

  public setSunHour(hour: number): void {
    const h = Math.max(6, Math.min(18, Number(hour.toFixed(1))));
    if (this.state.sunHour === h) return;
    this.state.sunHour = h;
    this.applySunPosition(h);
    this.emitState();
  }

  public setMeasuredEdge(edgeIdx: number | null): void {
    const next = edgeIdx === null ? null : ((edgeIdx % 4) + 4) % 4;
    this.state.measuredEdge = next;
    this.parcelEdgeLines.forEach((line, idx) => {
      const active = next === idx;
      line.visible = active;
      this.parcelEdgeMats[idx].opacity = active ? 0.96 : 0;
    });
    this.emitState();
  }

  public cycleMeasuredEdge(): number | null {
    const next = this.state.measuredEdge === null ? 0 : this.state.measuredEdge < 3 ? this.state.measuredEdge + 1 : null;
    this.setMeasuredEdge(next);
    return next;
  }

  public setCustomParcel(coords: readonly [number, number][], floorCount: number): void {
    if (coords.length < 3) return;
    this.disposeCustomParcelObjects();
    this.hasManualOverride = true;
    this.storyProgress = 0;

    const clampedFloors = Math.max(2, Math.min(6, Math.round(floorCount)));
    const shape = new THREE.Shape();
    coords.forEach(([x, z], idx) => (idx === 0 ? shape.moveTo(x, -z) : shape.lineTo(x, -z)));
    shape.closePath();

    const borderPts = coords.map(([x, z]) => new THREE.Vector3(x, 0.04, z));
    const bGeo = new THREE.BufferGeometry().setFromPoints(borderPts);
    const bMat = new THREE.LineBasicMaterial({ color: 0xb59b75, transparent: true, opacity: 0.95 });
    this.customBorder = new THREE.LineLoop(bGeo, bMat);
    this.customTwinGroup.add(this.customBorder);

    for (let f = 0; f < clampedFloors; f++) {
      const fGroup = new THREE.Group();
      const slabGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.56, bevelEnabled: false });
      slabGeo.rotateX(-Math.PI / 2);

      const isTop = f === clampedFloors - 1;
      const mat = new THREE.MeshStandardMaterial({
        color: isTop ? 0xd98a3c : f === 0 ? 0x64748b : 0x10b981,
        emissive: isTop ? 0x78350f : 0x064e3b,
        emissiveIntensity: 0.06,
        roughness: 0.36,
        metalness: 0.16,
        transparent: true,
        opacity: 0.84,
      });
      const mesh = new THREE.Mesh(slabGeo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const edges = new THREE.EdgesGeometry(slabGeo, 15);
      const wireMat = new THREE.LineBasicMaterial({
        color: isTop ? 0xf59e0b : 0x34d399,
        transparent: true,
        opacity: 0.55,
      });
      const wire = new THREE.LineSegments(edges, wireMat);
      fGroup.add(mesh, wire);
      this.customTwinGroup.add(fGroup);
      this.customFloors.push({ group: fGroup, mat, wireMat, idx: f });
    }

    this.usingCustomParcel = true;
    this.applyTransitionVisuals();
    this.emitState();
  }

  public clearCustomParcel(): void {
    this.disposeCustomParcelObjects();
    this.usingCustomParcel = false;
    this.applyTransitionVisuals();
    this.emitState();
  }

  private disposeCustomParcelObjects(): void {
    for (const cf of this.customFloors) {
      cf.group.traverse((n) => {
        if (n instanceof THREE.Mesh || n instanceof THREE.LineSegments) {
          n.geometry.dispose();
        }
      });
      cf.mat.dispose();
      cf.wireMat.dispose();
      this.customTwinGroup.remove(cf.group);
    }
    this.customFloors = [];
    if (this.customBorder) {
      this.customBorder.geometry.dispose();
      (this.customBorder.material as THREE.Material).dispose();
      this.customTwinGroup.remove(this.customBorder);
      this.customBorder = null;
    }
  }

  public reset(): void {
    this.clearCustomParcel();
    this.hasManualOverride = false;
    this.storyProgress = 0;
    this.state = { ...DEFAULT_STATE };
    this.applySunPosition(DEFAULT_STATE.sunHour);
    this.parcelEdgeLines.forEach((line, idx) => {
      line.visible = false;
      this.parcelEdgeMats[idx].opacity = 0;
    });
    this.applyTransitionVisuals();
    this.emitState();
  }

  // --- In-Viewport Exhibition Hooks (driven by WorkExhibitionController) ---

  public setScrollStoryProgress(progress: number): void {
    if (this.hasManualOverride) return;
    this.storyProgress = clamp01(progress);
    this.applyTransitionVisuals();
  }

  public setEntranceTransition(t: number): void {
    this.entranceProgress = clamp01(t);
    this.applyTransitionVisuals();
  }

  public setExitToRobotTransition(t: number): void {
    this.exitProgress = clamp01(t);
    this.applyTransitionVisuals();
  }

  public setExitTransition(t: number, nextChapter?: WorkChapterId): void {
    if (!nextChapter || nextChapter === 'robot') {
      this.setExitToRobotTransition(t);
    }
  }

  // --- Bounding-Box Camera Framing ---

  public setViewportAspect(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.containerAspect = Math.max(0.25, width / height);
    this.camera.aspect = this.containerAspect;
    this.camera.updateProjectionMatrix();
  }

  /**
   * Computes camera position & lookAt target so the entire building
   * (including roof pergola, exploded floors, underground layers, and any yaw rotation)
   * fits cleanly inside #work-stage-viewport at any aspect ratio.
   */
  public fitCameraToBounds(
    camera: THREE.PerspectiveCamera,
    aspect: number,
    immediate = false,
    includeMaxEnvelope = false
  ): { position: THREE.Vector3; target: THREE.Vector3 } {
    const storyBonus = this.hasManualOverride ? 0 : this.storyProgress * 0.42;
    const explodeVal = includeMaxEnvelope
      ? 1.0
      : clamp01(this.state.explode + storyBonus);
    const ugVisible = includeMaxEnvelope ? true : this.state.showUnderground;
    const is2D = includeMaxEnvelope ? false : this.state.is2D;

    const minY = ugVisible ? -1.05 - explodeVal * 0.45 : -0.05;
    const maxY = is2D
      ? 0.35
      : 0.08 + 4 * (0.95 + explodeVal * 0.65) + 0.72;

    const totalHeight = Math.max(1.8, maxY - minY);
    const centerY = (minY + maxY) * 0.5;

    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const safeAspect = Math.max(0.35, aspect);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * safeAspect);

    const padding = safeAspect < 0.85 ? 1.24 : 1.18;
    const distV = (totalHeight * 0.5) / Math.tan(vFov / 2);
    const distH = (this.maxHorizontalSpan * 0.5) / Math.tan(hFov / 2);
    const distance = Math.max(distV, distH) * padding + 2.2;

    const baseElev = is2D ? 0.92 : 0.36;
    const elevAngle =
      this.entranceProgress < 0.99
        ? lerp(0.56, baseElev, smoothstep(0.0, 0.85, this.entranceProgress))
        : baseElev;
    const azimuth = 0.72;

    const horizDist = Math.cos(elevAngle) * distance;
    const offset = new THREE.Vector3(
      Math.sin(azimuth) * horizDist,
      Math.sin(elevAngle) * distance,
      Math.cos(azimuth) * horizDist
    );

    const target = new THREE.Vector3(0, centerY, 0);
    const position = target.clone().add(offset);

    if (immediate || !this.hasFittedOnce) {
      this.currentCamPos.copy(position);
      this.currentLookAt.copy(target);
      camera.position.copy(position);
      camera.lookAt(target);
      this.hasFittedOnce = true;
    }

    return { position, target };
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const safeDt = Math.min(dt, 0.05);
    const m = reducedMotion ? 0.0 : 1.0;
    const lerpFactor = 1 - Math.exp(-7.5 * safeDt);

    this.currentExplode += (this.state.explode - this.currentExplode) * lerpFactor;
    const targetScaleY = this.state.is2D ? 0.02 : 1.0;
    this.currentScaleY += (targetScaleY - this.currentScaleY) * lerpFactor;
    const targetYaw =
      this.state.yaw + (this.hasManualOverride ? 0 : this.storyProgress * 0.28);
    this.currentYaw += (targetYaw - this.currentYaw) * lerpFactor;

    const subtleIdleYaw =
      this.entranceProgress >= 0.99 && this.exitProgress <= 0.01
        ? Math.sin(elapsed * 0.2 * m) * 0.12 * m
        : 0;
    this.group.rotation.y = this.currentYaw + subtleIdleYaw;

    // Tactile volumetric unit drawer slide-out on hover
    for (let f = 0; f < this.unitMeshes.length; f++) {
      const targetSlide = !this.usingCustomParcel && !reducedMotion && this.hoveredUnitIdx === f ? 0.32 : 0;
      this.unitSlideOffsets[f] += (targetSlide - this.unitSlideOffsets[f]) * Math.min(1, safeDt * 11);
      this.unitMeshes[f].position.z = 0.38 + this.unitSlideOffsets[f];
    }

    this.applyTransitionVisuals();

    // Smoothly frame camera to current bounds
    const desired = this.fitCameraToBounds(this.camera, this.containerAspect, false);
    const camLerp = 1 - Math.exp(-6.5 * safeDt);
    this.currentCamPos.lerp(desired.position, camLerp);
    this.currentLookAt.lerp(desired.target, camLerp);
    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentLookAt);
  }

  public dispose(): void {
    this.disposed = true;
    this.tracker.disposeAll();
    this.listeners.clear();
  }
}
