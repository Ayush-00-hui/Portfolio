import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { SectionViewportScene, StageId, ViewportContext } from '../core/types';

export interface UlpinState {
  explode: number;
  selectedFloor: number | null;
  is2D: boolean;
  showUnderground: boolean;
  yaw: number;
}

export type UlpinStateListener = (state: Readonly<UlpinState>) => void;

const DEFAULT_STATE: UlpinState = {
  explode: 0.2,
  selectedFloor: null,
  is2D: false,
  showUnderground: true,
  yaw: 0.45,
};

/**
 * 3D ULPIN Architectural Digital Twin
 * Loads the Blender-modeled multi-storey building (matte concrete slabs,
 * structural columns, mullions, clear architectural glass, balconies, rooftop pergola)
 * + 2D cadastral parcel boundary, restrained volumetric units, subsurface conduits,
 * unified state emitter, per-scene lighting, and bounding-box camera framing.
 */
export class UlpinArchitecturalModel implements SectionViewportScene {
  public readonly id: StageId = 'ulpin';
  public readonly group = new THREE.Group();
  public readonly scene = new THREE.Scene();
  public readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  public readonly clearColor = 0x161922;
  public readonly clearAlpha = 0;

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

  private state: UlpinState = { ...DEFAULT_STATE };
  private readonly listeners = new Set<UlpinStateListener>();

  private currentExplode = DEFAULT_STATE.explode;
  private currentCamPos = new THREE.Vector3(6.5, 4.8, 7.5);
  private currentLookAt = new THREE.Vector3(0, 1.8, 0);
  private hasFittedOnce = false;
  private containerAspect = 16 / 10;

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  constructor() {
    this.setupLighting();
    this.buildParcelAndGround();
    this.buildPropertyUnits();
    this.buildUndergroundConduits();
    this.loadBuildingModel();

    this.buildingRoot.add(this.roofGroup);
    this.group.add(this.parcelGroup, this.buildingRoot, this.undergroundGroup);
    this.scene.add(this.group);

    this.fitCameraToBounds(this.camera, this.containerAspect, true);
  }

  public init(ctx: ViewportContext): void {
    this.scene.environment = ctx.envTexture;
    this.scene.environmentIntensity = 0.45;
  }

  public resize(width: number, height: number, _dpr: number, aspect: number): void {
    if (width <= 0 || height <= 0) return;
    this.containerAspect = aspect;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.fitCameraToBounds(this.camera, aspect, true);
  }

  public setActive(_active: boolean): void {
    // Active state tracked by SceneManager; framing remains responsive
  }

  public setPointer(_nx: number, _ny: number): void {
    // Reserved for optional subtle inspection tilt
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x334155, 0.72);
    const key = new THREE.DirectionalLight(0xfffbf2, 1.18);
    key.position.set(6.5, 9.5, 6.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 30;
    key.shadow.camera.left = -5.5;
    key.shadow.camera.right = 5.5;
    key.shadow.camera.top = 7.8;
    key.shadow.camera.bottom = -4.5;
    key.shadow.bias = -0.0005;
    key.shadow.radius = 3;

    const fill = new THREE.DirectionalLight(0xdbeafe, 0.42);
    fill.position.set(-6.5, 4.5, 5.0);

    const rim = new THREE.DirectionalLight(0xf1f5f9, 0.30);
    rim.position.set(0, 5.0, -7.0);

    this.scene.add(hemi, key, fill, rim);
  }

  private buildParcelAndGround(): void {
    const parcelPts = [
      new THREE.Vector3(-2.7, 0.02, -2.1),
      new THREE.Vector3(2.7, 0.02, -2.1),
      new THREE.Vector3(2.7, 0.02, 2.1),
      new THREE.Vector3(-2.7, 0.02, 2.1),
    ];
    const pGeo = new THREE.BufferGeometry().setFromPoints(parcelPts);
    const pMat = new THREE.LineBasicMaterial({ color: 0xd98a3c });

    const groundGeo = new THREE.PlaneGeometry(5.8, 4.6);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x1b1e25,
      roughness: 0.92,
      metalness: 0.0,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });

    const markerGeo = new THREE.BoxGeometry(0.12, 0.05, 0.12);
    const markerMat = new THREE.MeshStandardMaterial({
      color: 0xd98a3c,
      roughness: 0.6,
      metalness: 0.2,
    });

    this.disposableGeos.push(pGeo, groundGeo, markerGeo);
    this.disposableMats.push(pMat, groundMat, markerMat);

    this.parcelGroup.add(new THREE.LineLoop(pGeo, pMat));
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.parcelGroup.add(ground);

    for (const pt of parcelPts) {
      const marker = new THREE.Mesh(markerGeo, markerMat);
      marker.position.set(pt.x, 0.025, pt.z);
      this.parcelGroup.add(marker);
    }
  }

  private buildPropertyUnits(): void {
    const unitGeo = new THREE.BoxGeometry(1.24, 0.54, 1.10);
    this.disposableGeos.push(unitGeo);

    for (let f = 0; f < 4; f++) {
      const isPenthouse = f === 3;
      const uMat = new THREE.MeshStandardMaterial({
        color: isPenthouse ? 0xd98a3c : 0x10b981,
        emissive: isPenthouse ? 0x78350f : 0x064e3b,
        emissiveIntensity: 0.04,
        roughness: 0.48,
        metalness: 0.05,
        transparent: true,
        opacity: 0.58,
      });
      this.disposableMats.push(uMat);

      const unit = new THREE.Mesh(unitGeo, uMat);
      unit.position.set(f % 2 === 0 ? -0.92 : 0.92, 0.44, 0.38);
      this.unitMeshes.push(unit);
      this.floorGroups[f].add(unit);
      this.buildingRoot.add(this.floorGroups[f]);
    }
  }

  private buildUndergroundConduits(): void {
    const pipeGeo = new THREE.CylinderGeometry(0.065, 0.065, 5.1, 14);
    pipeGeo.rotateZ(Math.PI / 2);

    const riserGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.45, 10);

    const wMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.08,
      roughness: 0.45,
      metalness: 0.2,
    });
    const eMat = new THREE.MeshStandardMaterial({
      color: 0xd98a3c,
      emissive: 0x92400e,
      emissiveIntensity: 0.08,
      roughness: 0.45,
      metalness: 0.2,
    });
    const fMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x047857,
      emissiveIntensity: 0.08,
      roughness: 0.45,
      metalness: 0.2,
    });

    this.disposableGeos.push(pipeGeo, riserGeo);
    this.disposableMats.push(wMat, eMat, fMat);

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

  private loadBuildingModel(): void {
    const loader = new GLTFLoader();
    loader.load('./models/ulpin_building.glb', (gltf) => {
      const children = [...gltf.scene.children];

      for (const obj of children) {
        const name = obj.name;
        this.refineArchitecturalMaterials(obj);

        if (name === 'RoofGroup' || name.startsWith('Roof') || name.startsWith('Pergola')) {
          obj.position.y -= 3.8;
          this.roofGroup.add(obj);
        } else {
          const floorMatch = name.match(/Floor_(\d+)|_(\d+)/);
          if (floorMatch) {
            const idx = Math.min(3, Math.max(0, parseInt(floorMatch[1] ?? floorMatch[2], 10)));
            obj.position.y -= idx * 0.95;
            this.floorGroups[idx].add(obj);
          } else {
            this.floorGroups[0].add(obj);
          }
        }
      }
    });
  }

  private refineArchitecturalMaterials(root: THREE.Object3D): void {
    root.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];

      for (const mat of mats) {
        if (!(mat instanceof THREE.MeshStandardMaterial)) continue;

        const matName = mat.name.toLowerCase();
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;

        if (matName.includes('glass')) {
          mat.transparent = true;
          mat.opacity = 0.22;
          mat.roughness = 0.06;
          mat.metalness = 0.05;
          mat.depthWrite = false;
          mat.side = THREE.DoubleSide;
          mat.envMapIntensity = 0.45;
          child.castShadow = false;
          child.receiveShadow = false;
        } else if (matName.includes('concrete')) {
          mat.roughness = 0.90;
          mat.metalness = 0.02;
          mat.envMapIntensity = 0.35;
          child.castShadow = true;
          child.receiveShadow = true;
        } else {
          mat.envMapIntensity = 0.50;
          child.castShadow = true;
          child.receiveShadow = true;
        }
      }
    });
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
    const clamped = Math.max(0, Math.min(1, v));
    if (this.state.explode === clamped) return;
    this.state.explode = clamped;
    this.emitState();
  }

  public set2DMode(enabled: boolean): void {
    if (this.state.is2D === enabled) return;
    this.state.is2D = enabled;
    this.emitState();
  }

  public setSelectedFloor(idx: number | null): void {
    const normalized = idx === null ? null : Math.max(0, Math.min(3, idx));
    if (this.state.selectedFloor === normalized) return;
    this.state.selectedFloor = normalized;
    this.emitState();
  }

  public setShowUnderground(show: boolean): void {
    if (this.state.showUnderground === show) return;
    this.state.showUnderground = show;
    this.undergroundGroup.visible = show;
    this.emitState();
  }

  public rotateBy(delta: number): void {
    this.state.yaw += delta;
    this.emitState();
  }

  public reset(): void {
    this.state = { ...DEFAULT_STATE };
    this.undergroundGroup.visible = this.state.showUnderground;
    this.emitState();
  }

  // --- Bounding-Box Camera Framing ---

  public setViewportAspect(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.containerAspect = width / height;
    this.camera.aspect = this.containerAspect;
    this.camera.updateProjectionMatrix();
  }

  /**
   * Computes camera position & lookAt target so the entire building
   * (including roof pergola, exploded floors, underground layers, and any yaw rotation)
   * fits cleanly inside the dedicated viewport at any aspect ratio.
   */
  public fitCameraToBounds(
    camera: THREE.PerspectiveCamera,
    aspect: number,
    immediate = false,
    includeMaxEnvelope = false
  ): { position: THREE.Vector3; target: THREE.Vector3 } {
    const explodeVal = includeMaxEnvelope ? 1.0 : this.state.explode;
    const ugVisible = includeMaxEnvelope ? true : this.state.showUnderground;
    const is2D = includeMaxEnvelope ? false : this.state.is2D;

    const minY = ugVisible ? -1.05 - explodeVal * 0.45 : -0.05;
    const maxY = is2D
      ? 0.35
      : 0.08 + 4 * (0.95 + explodeVal * 0.65) + 0.72;

    const totalHeight = Math.max(1.8, maxY - minY);
    const centerY = (minY + maxY) * 0.5;

    // Worst-case horizontal span across 360-degree rotation (parcel 5.8x4.6 + balconies)
    const maxHorizontalSpan = 6.9;

    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const safeAspect = Math.max(0.35, aspect);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * safeAspect);

    const padding = safeAspect < 0.85 ? 1.24 : 1.18;
    const distV = (totalHeight * 0.5) / Math.tan(vFov / 2);
    const distH = (maxHorizontalSpan * 0.5) / Math.tan(hFov / 2);
    const distance = Math.max(distV, distH) * padding + 2.2;

    const elevAngle = is2D ? 0.92 : 0.36;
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
    const m = reducedMotion ? 0.0 : 1.0;
    const lerpFactor = Math.min(1, dt * 6);

    this.currentExplode += (this.state.explode - this.currentExplode) * lerpFactor;

    const targetScaleY = this.state.is2D ? 0.02 : 1.0;
    this.buildingRoot.scale.y += (targetScaleY - this.buildingRoot.scale.y) * lerpFactor;

    this.group.rotation.y = this.state.yaw + Math.sin(elapsed * 0.2 * m) * 0.14 * m;
    this.undergroundGroup.visible = this.state.showUnderground;

    for (let i = 0; i < 4; i++) {
      this.floorGroups[i].position.y = 0.08 + i * (0.95 + this.currentExplode * 0.65);
      const uMat = this.unitMeshes[i].material as THREE.MeshStandardMaterial;
      const isSel = this.state.selectedFloor === i;
      uMat.emissiveIntensity = isSel ? 0.18 : 0.04;
      uMat.opacity = this.state.selectedFloor === null ? 0.58 : isSel ? 0.80 : 0.16;
    }

    this.roofGroup.position.y = 0.08 + 4 * (0.95 + this.currentExplode * 0.65) - 0.1;
    this.undergroundGroup.position.y = -this.currentExplode * 0.45;

    // Smoothly frame camera to current bounds
    const desired = this.fitCameraToBounds(this.camera, this.containerAspect, false);
    const camLerp = Math.min(1, dt * 5);
    this.currentCamPos.lerp(desired.position, camLerp);
    this.currentLookAt.lerp(desired.target, camLerp);
    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentLookAt);
  }

  public dispose(): void {
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
    this.listeners.clear();
  }
}
