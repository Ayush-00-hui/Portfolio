import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { StudioAudio } from '../../audio/StudioAudio';
import { CREDENTIALS, type Credential } from '../../data/credentials';
import { ResourceTracker } from '../core/ResourceTracker';
import type { GraphicsQuality } from '../core/SharedRenderer';
import type {
  SectionViewportScene,
  StageId,
  ViewportContext,
} from '../core/types';

export type VaultShaderMode = 'pbr' | 'wireframe' | 'ao';

export interface VaultHoverInfo {
  credId: string;
  title: string;
  shortLabel: string;
  xPct: number;
  yPct: number;
}

interface ExhibitSpec {
  readonly credId: string;
  readonly glbUrl: string;
  readonly pos: [number, number, number];
  readonly rotY: number;
  readonly scale: number;
  readonly plinthHeight: number;
  readonly plinthRadius: number;
  readonly baseOrbitDist: number;
  readonly baseOrbitPitch: number;
  readonly baseOrbitYaw: number;
  readonly targetYOffset: number;
  readonly featured?: boolean;
}

interface ExhibitRuntime {
  spec: ExhibitSpec;
  credential: Credential;
  group: THREE.Group;
  modelRoot: THREE.Group;
  crownMesh: THREE.Mesh;
  pedestalMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  haloRingMat: THREE.MeshBasicMaterial;
  drawerGroup: THREE.Group;
  drawerGlowMat: THREE.MeshBasicMaterial;
  hitMesh: THREE.Mesh;
  // Mechanical sub-parts animated smoothly on hover/focus
  gears: THREE.Object3D[];
  cogRing: THREE.Object3D | null;
  cipherWheel: THREE.Object3D | null;
  dataLayers: { obj: THREE.Object3D; baseY: number; idx: number }[];
  anchorLocal: THREE.Vector3;
  measuredHeight: number;
  measuredExtentXZ: number;
  drawerProgress: number;
  hoverAmount: number;
  focusAmount: number;
  loaded: boolean;
}

const EXHIBIT_SPECS: readonly ExhibitSpec[] = [
  {
    credId: 'cert-pixel-forge-2026',
    glbUrl: './models/achievements/ach_pixel_forge.glb',
    pos: [-0.22, 0.0, 0.96],
    rotY: 0.06,
    scale: 1.18,
    plinthHeight: 0.64,
    plinthRadius: 0.88,
    baseOrbitDist: 4.15,
    baseOrbitPitch: 0.24,
    baseOrbitYaw: 0.10,
    targetYOffset: 1.02,
    featured: true,
  },
  {
    credId: 'cert-sih-internal-2025',
    glbUrl: './models/achievements/ach_sih_medallion.glb',
    pos: [-1.96, 0.0, 0.28],
    rotY: 0.28,
    scale: 1.05,
    plinthHeight: 0.56,
    plinthRadius: 0.72,
    baseOrbitDist: 3.35,
    baseOrbitPitch: 0.24,
    baseOrbitYaw: 0.20,
    targetYOffset: 0.72,
  },
  {
    credId: 'cert-oci-ai-2025',
    glbUrl: './models/achievements/ach_oracle_plaque.glb',
    pos: [1.54, 0.0, 0.30],
    rotY: -0.24,
    scale: 1.05,
    plinthHeight: 0.56,
    plinthRadius: 0.72,
    baseOrbitDist: 3.45,
    baseOrbitPitch: 0.24,
    baseOrbitYaw: -0.14,
    targetYOffset: 0.76,
  },
  {
    credId: 'cert-certed-ml-devops-2026',
    glbUrl: './models/achievements/ach_ml_workstation.glb',
    pos: [-3.30, 0.0, -0.78],
    rotY: 0.40,
    scale: 1.02,
    plinthHeight: 0.72,
    plinthRadius: 0.76,
    baseOrbitDist: 3.15,
    baseOrbitPitch: 0.30,
    baseOrbitYaw: 0.14,
    targetYOffset: 0.56,
  },
  {
    credId: 'cert-google-genai-security-2026',
    glbUrl: './models/achievements/ach_genai_security.glb',
    pos: [2.72, 0.0, -0.58],
    rotY: -0.34,
    scale: 1.04,
    plinthHeight: 0.68,
    plinthRadius: 0.70,
    baseOrbitDist: 3.45,
    baseOrbitPitch: 0.24,
    baseOrbitYaw: -0.14,
    targetYOffset: 0.78,
  },
  {
    credId: 'cert-google-genai-data-2026',
    glbUrl: './models/achievements/ach_genai_data.glb',
    pos: [3.78, 0.0, -1.28],
    rotY: -0.44,
    scale: 1.0,
    plinthHeight: 0.80,
    plinthRadius: 0.72,
    baseOrbitDist: 3.45,
    baseOrbitPitch: 0.26,
    baseOrbitYaw: -0.04,
    targetYOffset: 0.76,
  },
] as const;

const OVERVIEW_BASE_DIST = 9.05;
const OVERVIEW_BASE_PITCH = 0.26;
const OVERVIEW_BASE_YAW = 0.015;
const OVERVIEW_TARGET = new THREE.Vector3(0.12, 0.94, -0.18);

/**
 * Interactive 3D Exhibition Stage for Credentials & Achievements ("THE ACHIEVEMENT VAULT").
 * Curved architectural museum dais, circular obsidian/bronze plinth columns, silky
 * Steadicam focus transitions, full drag-to-orbit inspection, and mechanical animations.
 */
export class AchievementVaultScene implements SectionViewportScene {
  public readonly id: StageId = 'credentials';
  public readonly scene = new THREE.Scene();
  public readonly camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 45);
  public readonly clearAlpha = 0;

  private readonly tracker = new ResourceTracker();
  private readonly loader = new GLTFLoader();
  private readonly rootGroup = new THREE.Group();
  private readonly exhibits: ExhibitRuntime[] = [];
  private readonly hitMeshes: THREE.Mesh[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2(0, 0);

  private readonly camPos = new THREE.Vector3(0.08, 2.95, 8.2);
  private readonly camTarget = OVERVIEW_TARGET.clone();
  private readonly goalCamTarget = OVERVIEW_TARGET.clone();
  private orbitYaw = OVERVIEW_BASE_YAW;
  private orbitPitch = OVERVIEW_BASE_PITCH;
  private goalOrbitYaw = OVERVIEW_BASE_YAW;
  private goalOrbitPitch = OVERVIEW_BASE_PITCH;
  private orbitDist = OVERVIEW_BASE_DIST;
  private shaderMode: VaultShaderMode = 'pbr';
  private readonly matBaselines = new Map<
    THREE.MeshStandardMaterial,
    {
      colorHex: number;
      metalness: number;
      roughness: number;
      wireframe: boolean;
      map: THREE.Texture | null;
      emissiveHex: number;
      emissiveIntensity: number;
    }
  >();
  private goalOrbitDist = OVERVIEW_BASE_DIST;
  private transitionArc = 0;

  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpWorld = new THREE.Vector3();

  private torchSpot!: THREE.SpotLight;
  private torchTargetObj = new THREE.Object3D();
  private loupeSpot!: THREE.SpotLight;
  private loupeTargetObj = new THREE.Object3D();
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;

  private aspect = 1.75;
  private envIntensity = 1.08;
  private pointerInside = false;
  private isDragging = false;
  private hoveredId: string | null = null;
  private selectedId: string | null = null;
  private torchWorldTarget = new THREE.Vector3(0, 0.85, 0.35);
  private torchFloorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.95);
  private autoSpin = false;
  private modelsRequested = false;
  private disposed = false;

  private onSelectionChange?: (credId: string | null) => void;
  private onHoverChange?: (hover: VaultHoverInfo | null) => void;

  constructor(options?: {
    onSelectionChange?: (credId: string | null) => void;
    onHoverChange?: (hover: VaultHoverInfo | null) => void;
  }) {
    this.onSelectionChange = options?.onSelectionChange;
    this.onHoverChange = options?.onHoverChange;

    this.scene.add(this.rootGroup);
    this.setupLighting();
    this.buildGalleryArchitecture();
    this.buildExhibitPedestals();
    this.updateCameraGoalFromState(false);

    // Initialize crisp initial camera pose
    const cosP = Math.cos(this.goalOrbitPitch);
    this.camPos.set(
      this.goalCamTarget.x + Math.sin(this.goalOrbitYaw) * cosP * this.goalOrbitDist,
      this.goalCamTarget.y + Math.sin(this.goalOrbitPitch) * this.goalOrbitDist,
      this.goalCamTarget.z + Math.cos(this.goalOrbitYaw) * cosP * this.goalOrbitDist
    );
    this.orbitYaw = this.goalOrbitYaw;
    this.orbitPitch = this.goalOrbitPitch;
    this.orbitDist = this.goalOrbitDist;
    this.camTarget.copy(this.goalCamTarget);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
  }

  public init(ctx: ViewportContext): void {
    this.scene.environment = ctx.envTexture;
    if (!this.modelsRequested) {
      this.modelsRequested = true;
      this.loadAllSculptures();
    }
  }

  public setActive(active: boolean): void {
    if (active && !this.modelsRequested) {
      this.modelsRequested = true;
      this.loadAllSculptures();
    }
    if (!active) {
      this.pointerInside = false;
      this.isDragging = false;
      if (this.hoveredId !== null) {
        this.hoveredId = null;
        this.onHoverChange?.(null);
      }
    }
  }

  public applyQuality(tier: Exclude<GraphicsQuality, 'auto'>): void {
    this.envIntensity = tier === 'ultra' ? 1.24 : tier === 'high' ? 1.12 : tier === 'medium' ? 0.98 : 0.85;
    this.keyLight.castShadow = tier !== 'low';
    const aniso = tier === 'ultra' ? 8 : tier === 'high' ? 4 : 1;
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        obj.material.envMapIntensity = this.envIntensity;
        if (obj.material.map) {
          obj.material.map.anisotropy = aniso;
        }
      }
    });
  }

  public resize(_w: number, _h: number, _dpr: number, aspect: number): void {
    this.aspect = Math.max(0.5, aspect || 1);
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
    this.updateCameraGoalFromState(false);
  }

  public setPointer(nx: number, ny: number): void {
    this.pointerNdc.set(nx, ny);
    this.pointerInside = Math.abs(nx) <= 1.05 && Math.abs(ny) <= 1.05;
  }

  public setDragging(dragging: boolean): void {
    this.isDragging = dragging;
  }

  /** Smooth interactive spherical drag-orbit in both gallery overview and single-exhibit focus. */
  public orbit(dx: number, dy: number): void {
    const yawLimit = this.selectedId ? Math.PI * 0.92 : 0.65;
    const minPitch = this.selectedId ? 0.08 : 0.14;
    const maxPitch = this.selectedId ? 0.72 : 0.48;
    const sensX = this.selectedId ? 0.0072 : 0.0042;
    const sensY = this.selectedId ? 0.0052 : 0.0032;

    this.goalOrbitYaw = THREE.MathUtils.clamp(this.goalOrbitYaw - dx * sensX, -yawLimit, yawLimit);
    this.goalOrbitPitch = THREE.MathUtils.clamp(this.goalOrbitPitch + dy * sensY, minPitch, maxPitch);
  }

  public setAutoSpin(enabled: boolean): void {
    this.autoSpin = enabled;
  }

  public setShaderMode(mode: VaultShaderMode): void {
    if (this.shaderMode === mode) return;
    this.shaderMode = mode;
    for (const [mat, base] of this.matBaselines.entries()) {
      if (mode === 'pbr') {
        mat.color.setHex(base.colorHex);
        mat.metalness = base.metalness;
        mat.roughness = base.roughness;
        mat.wireframe = base.wireframe;
        mat.map = base.map;
        mat.emissive.setHex(base.emissiveHex);
        mat.emissiveIntensity = base.emissiveIntensity;
      } else if (mode === 'wireframe') {
        mat.color.setHex(0xB49A76);
        mat.metalness = 0.15;
        mat.roughness = 0.45;
        mat.wireframe = true;
        mat.map = null;
        mat.emissive.setHex(0x2a2114);
        mat.emissiveIntensity = 0.45;
      } else {
        mat.color.setHex(0xdad6cd);
        mat.metalness = 0.0;
        mat.roughness = 0.92;
        mat.wireframe = false;
        mat.map = null;
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
      mat.needsUpdate = true;
    }
  }

  public getSelectedAchievementId(): string | null {
    return this.selectedId;
  }

  public selectAchievement(credId: string | null): void {
    const valid = credId && this.exhibits.some((e) => e.spec.credId === credId) ? credId : null;
    if (this.selectedId === valid) return;
    this.selectedId = valid;
    if (this.hoveredId !== null) {
      this.hoveredId = null;
      this.onHoverChange?.(null);
    }
    this.transitionArc = 1.0;
    this.updateCameraGoalFromState(true);
    StudioAudio.playToggleClick();
    this.onSelectionChange?.(this.selectedId);
  }

  public checkHover(nx: number, ny: number): VaultHoverInfo | null {
    this.pointerNdc.set(nx, ny);
    this.pointerInside = Math.abs(nx) <= 1 && Math.abs(ny) <= 1;
    if (!this.pointerInside) {
      if (this.hoveredId !== null) {
        this.hoveredId = null;
        this.onHoverChange?.(null);
      }
      return null;
    }

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
    if (hits.length > 0) {
      const hitCredId = (hits[0].object.userData.credId as string | undefined) ?? null;
      const runtime = this.exhibits.find((e) => e.spec.credId === hitCredId);
      if (runtime && this.selectedId !== runtime.spec.credId) {
        this.hoveredId = runtime.spec.credId;
        this.tmpWorld.copy(runtime.anchorLocal).applyMatrix4(runtime.group.matrixWorld);
        this.tmpWorld.project(this.camera);
        const info: VaultHoverInfo = {
          credId: runtime.spec.credId,
          title: runtime.credential.title,
          shortLabel:
            runtime.credential.achievement ?? runtime.credential.categoryLabel,
          xPct: Math.max(10, Math.min(90, (this.tmpWorld.x * 0.5 + 0.5) * 100)),
          yPct: Math.max(10, Math.min(80, (-this.tmpWorld.y * 0.5 + 0.5) * 100)),
        };
        this.onHoverChange?.(info);
        return info;
      }
    }

    if (this.hoveredId !== null) {
      this.hoveredId = null;
      this.onHoverChange?.(null);
    }
    return null;
  }

  public handleClick(nx: number, ny: number): string | null {
    this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
    if (hits.length === 0) {
      if (this.selectedId) {
        this.selectAchievement(null);
      }
      return null;
    }
    const credId = (hits[0].object.userData.credId as string | undefined) ?? null;
    if (!credId) return null;
    this.selectAchievement(credId);
    return credId;
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xc2cedf, 0x15171e, 1.05);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xfff2e0, 2.35);
    this.keyLight.position.set(4.6, 7.2, 5.4);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 22;
    this.keyLight.shadow.camera.left = -6;
    this.keyLight.shadow.camera.right = 6;
    this.keyLight.shadow.camera.top = 5;
    this.keyLight.shadow.camera.bottom = -5;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x9bb8e6, 1.35);
    this.rimLight.position.set(-5.4, 4.4, -4.8);
    this.scene.add(this.rimLight);

    // Warm museum spotlight smoothly tracking hovered pointer or inspected exhibit
    this.torchSpot = new THREE.SpotLight(0xdcb076, 3.6, 13.5, Math.PI * 0.19, 0.78, 1.25);
    this.torchSpot.position.set(0.2, 4.2, 4.0);
    this.torchSpot.target = this.torchTargetObj;
    this.scene.add(this.torchSpot);
    this.scene.add(this.torchTargetObj);

    // Narrow gallery loupe rim-beam gliding across metallic engravings when hovering/inspecting
    this.loupeSpot = new THREE.SpotLight(0xfff5e4, 0, 12.0, Math.PI * 0.085, 0.42, 1.15);
    this.loupeSpot.position.set(1.2, 3.8, 3.4);
    this.loupeSpot.target = this.loupeTargetObj;
    this.scene.add(this.loupeSpot);
    this.scene.add(this.loupeTargetObj);
  }

  private buildGalleryArchitecture(): void {
    // Organic elliptical smoked-basalt museum dais + subtle bronze orbital rings (ZERO hard rectangular box cutoff!)
    const daisMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x0b0d11,
        roughness: 0.78,
        metalness: 0.14,
        envMapIntensity: 0.48,
      })
    );
    const tierMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0x12151c,
        roughness: 0.68,
        metalness: 0.22,
        envMapIntensity: 0.62,
      })
    );
    const bronzeTrimMat = this.tracker.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xb59b75,
        roughness: 0.30,
        metalness: 0.88,
        envMapIntensity: 0.95,
      })
    );

    const daisGeo = this.tracker.trackGeometry(new THREE.CylinderGeometry(5.05, 5.25, 0.16, 72));
    daisGeo.scale(1.06, 1.0, 0.56);
    const dais = new THREE.Mesh(daisGeo, daisMat);
    dais.position.set(0.14, -0.08, -0.18);
    dais.receiveShadow = true;
    this.rootGroup.add(dais);

    // Elevated crescent stage beneath rear exhibits (seamless ellipse edge!)
    const rearTierGeo = this.tracker.trackGeometry(new THREE.CylinderGeometry(4.25, 4.45, 0.12, 64));
    rearTierGeo.scale(1.06, 1.0, 0.44);
    const rearTier = new THREE.Mesh(rearTierGeo, tierMat);
    rearTier.position.set(0.15, 0.06, -0.82);
    rearTier.receiveShadow = true;
    this.rootGroup.add(rearTier);

    // Delicate orbital brass datum trace framing front perimeter cleanly without clipping viewport edges
    const outerArcGeo = this.tracker.trackGeometry(new THREE.TorusGeometry(4.92, 0.012, 10, 96));
    outerArcGeo.rotateX(Math.PI / 2);
    outerArcGeo.scale(1.06, 1.0, 0.56);
    const outerArc = new THREE.Mesh(outerArcGeo, bronzeTrimMat);
    outerArc.position.set(0.14, 0.006, -0.18);
    this.rootGroup.add(outerArc);
  }

  private buildExhibitPedestals(): void {
    for (const spec of EXHIBIT_SPECS) {
      const cred = CREDENTIALS.find((c) => c.id === spec.credId);
      if (!cred) continue;

      const group = new THREE.Group();
      group.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      group.rotation.y = spec.rotY;
      this.rootGroup.add(group);

      const pedestalMat = this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: spec.featured ? 0x151820 : 0x11141a,
          roughness: 0.62,
          metalness: 0.24,
          envMapIntensity: 0.72,
        })
      );
      const trimMat = this.tracker.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: spec.featured ? 0xc8ced8 : 0xb59b75,
          roughness: 0.26,
          metalness: 0.90,
          envMapIntensity: 1.05,
        })
      );

      // Tapered architectural cylindrical museum column (replacing boxy cube pedestals!)
      const plinthGeo = this.tracker.trackGeometry(
        new THREE.CylinderGeometry(spec.plinthRadius * 0.76, spec.plinthRadius * 0.84, spec.plinthHeight, 40)
      );
      const plinthMesh = new THREE.Mesh(plinthGeo, pedestalMat);
      plinthMesh.position.y = spec.plinthHeight * 0.5;
      plinthMesh.castShadow = true;
      plinthMesh.receiveShadow = true;
      group.add(plinthMesh);

      // Machined base foot collar
      const footCollar = new THREE.Mesh(
        this.tracker.trackGeometry(
          new THREE.CylinderGeometry(spec.plinthRadius * 0.87, spec.plinthRadius * 0.90, 0.045, 40)
        ),
        trimMat
      );
      footCollar.position.y = 0.0225;
      group.add(footCollar);

      // Subtle hover/focus bronze halo ring cleanly hugging the pedestal base on the floor
      const haloRingMat = this.tracker.trackMaterial(
        new THREE.MeshBasicMaterial({
          color: spec.featured ? 0xd2d8e4 : 0xc49a62,
          transparent: true,
          opacity: spec.featured ? 0.34 : 0.14,
          side: THREE.DoubleSide,
        })
      );
      const haloGeo = this.tracker.trackGeometry(
        new THREE.RingGeometry(spec.plinthRadius * 0.94, spec.plinthRadius * 1.02, 48)
      );
      haloGeo.rotateX(-Math.PI / 2);
      const haloMesh = new THREE.Mesh(haloGeo, haloRingMat);
      haloMesh.position.y = 0.012;
      group.add(haloMesh);

      // Top chamfered crown platform supporting the sculpture
      const crownGeo = this.tracker.trackGeometry(
        new THREE.CylinderGeometry(spec.plinthRadius * 0.80, spec.plinthRadius * 0.78, 0.042, 40)
      );
      const crownMesh = new THREE.Mesh(crownGeo, trimMat);
      crownMesh.position.y = spec.plinthHeight - 0.014;
      crownMesh.castShadow = true;
      crownMesh.receiveShadow = true;
      group.add(crownMesh);

      // Sleek curved recessed archival tray pull integrated cleanly into front column face
      const drawerGroup = new THREE.Group();
      drawerGroup.position.set(0, spec.plinthHeight * 0.56, spec.plinthRadius * 0.72);
      group.add(drawerGroup);

      const drawerBody = new THREE.Mesh(
        this.tracker.trackGeometry(new THREE.CylinderGeometry(spec.plinthRadius * 0.42, spec.plinthRadius * 0.42, 0.085, 24)),
        pedestalMat
      );
      drawerGroup.add(drawerBody);

      const drawerHandle = new THREE.Mesh(
        this.tracker.trackGeometry(new THREE.CylinderGeometry(0.014, 0.014, spec.plinthRadius * 0.44, 14)),
        trimMat
      );
      drawerHandle.rotation.z = Math.PI / 2;
      drawerHandle.position.set(0, 0, spec.plinthRadius * 0.44);
      drawerGroup.add(drawerHandle);

      const drawerGlowMat = this.tracker.trackMaterial(
        new THREE.MeshBasicMaterial({
          color: spec.featured ? 0xd8e0ec : 0xc49a62,
          transparent: true,
          opacity: 0.08,
        })
      );
      const drawerInlay = new THREE.Mesh(
        this.tracker.trackGeometry(new THREE.RingGeometry(spec.plinthRadius * 0.30, spec.plinthRadius * 0.38, 24)),
        drawerGlowMat
      );
      drawerInlay.rotation.x = -Math.PI / 2;
      drawerInlay.position.set(0, 0.046, 0);
      drawerGroup.add(drawerInlay);

      // Sculpture container seated cleanly on crown platform
      const modelRoot = new THREE.Group();
      modelRoot.position.y = spec.plinthHeight + 0.008;
      modelRoot.scale.setScalar(spec.scale);
      group.add(modelRoot);

      // Generous invisible raycast cylinder enveloping pedestal & sculpture for effortless picking
      const hitH = spec.plinthHeight + 2.0 * spec.scale;
      const hitMesh = new THREE.Mesh(
        this.tracker.trackGeometry(
          new THREE.CylinderGeometry(spec.plinthRadius * 1.12, spec.plinthRadius * 1.12, hitH, 16)
        ),
        this.tracker.trackMaterial(new THREE.MeshBasicMaterial({ visible: false }))
      );
      hitMesh.position.y = hitH * 0.5;
      hitMesh.userData.credId = spec.credId;
      group.add(hitMesh);
      this.hitMeshes.push(hitMesh);

      this.exhibits.push({
        spec,
        credential: cred,
        group,
        modelRoot,
        crownMesh,
        pedestalMat,
        trimMat,
        haloRingMat,
        drawerGroup,
        drawerGlowMat,
        hitMesh,
        gears: [],
        cogRing: null,
        cipherWheel: null,
        dataLayers: [],
        anchorLocal: new THREE.Vector3(
          0,
          spec.plinthHeight + (spec.featured ? 2.40 : spec.targetYOffset + 1.05),
          0
        ),
        measuredHeight: spec.featured ? 1.95 : 1.55,
        measuredExtentXZ: spec.plinthRadius * 2.0,
        drawerProgress: 0,
        hoverAmount: 0,
        focusAmount: 0,
        loaded: false,
      });
    }
  }

  private loadAllSculptures(): void {
    for (const ex of this.exhibits) {
      this.loader.load(
        ex.spec.glbUrl,
        (gltf) => {
          if (this.disposed) {
            this.disposeHierarchy(gltf.scene);
            return;
          }
          const root = gltf.scene;
          const layers: { obj: THREE.Object3D; baseY: number; idx: number }[] = [];

          this.tracker.trackObject(root);
          root.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.castShadow = true;
              obj.receiveShadow = false;
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const m of mats) {
                if (m instanceof THREE.MeshStandardMaterial) {
                  m.envMapIntensity = this.envIntensity;
                  if (m.map) {
                    m.map.anisotropy = 8;
                    m.map.needsUpdate = true;
                  }
                  const isPlateOrFace =
                    m.name.includes('Mat_') ||
                    m.name.includes('Face') ||
                    m.name.includes('Inlay');
                  if (!isPlateOrFace) {
                    if (m.normalMap) {
                      m.normalMap = null;
                      m.normalScale.set(0, 0);
                    }
                    if (
                      m.roughnessMap &&
                      (m.name.includes('Silver') ||
                        m.name.includes('Titanium') ||
                        m.name.includes('Bronze') ||
                        m.name.includes('Gunmetal'))
                    ) {
                      m.roughnessMap = null;
                      m.roughness = m.name.includes('Bronze')
                        ? 0.28
                        : m.name.includes('Silver')
                          ? 0.22
                          : 0.32;
                    }
                  } else {
                    m.normalMap = null;
                    m.normalScale.set(0, 0);
                  }
                  m.needsUpdate = true;
                  if (!this.matBaselines.has(m)) {
                    this.matBaselines.set(m, {
                      colorHex: m.color.getHex(),
                      metalness: m.metalness,
                      roughness: m.roughness,
                      wireframe: m.wireframe,
                      map: m.map,
                      emissiveHex: m.emissive.getHex(),
                      emissiveIntensity: m.emissiveIntensity,
                    });
                    if (this.shaderMode !== 'pbr') {
                      const saved = this.shaderMode;
                      this.shaderMode = 'pbr';
                      this.setShaderMode(saved);
                    }
                  }
                }
              }
            }
            const name = obj.name || '';
            if (name.startsWith('ML_Gear_')) {
              ex.gears.push(obj);
            } else if (name === 'SIH_OuterGear') {
              ex.cogRing = obj;
            } else if (name === 'SEC_CipherWheel') {
              ex.cipherWheel = obj;
            } else if (/^DATA_Layer_\d+$/.test(name)) {
              const idx = Number(name.split('_').pop() || '0');
              layers.push({ obj, baseY: obj.position.y, idx });
            }
          });

          layers.sort((a, b) => a.idx - b.idx);
          ex.dataLayers = layers;

          const box = new THREE.Box3().setFromObject(root);
          if (isFinite(box.min.y)) {
            root.position.y -= box.min.y;
            ex.measuredHeight = Math.max(0.6, (box.max.y - box.min.y) * ex.spec.scale);
            const sx = (box.max.x - box.min.x) * ex.spec.scale;
            const sz = (box.max.z - box.min.z) * ex.spec.scale;
            ex.measuredExtentXZ = Math.max(ex.spec.plinthRadius * 1.9, sx, sz);
          }
          ex.modelRoot.add(root);
          ex.loaded = true;
          if (this.selectedId === ex.spec.credId) {
            this.updateCameraGoalFromState(false);
          }
        },
        undefined,
        () => {
          if (this.disposed) return;
          const fallbackGeo = this.tracker.trackGeometry(new THREE.OctahedronGeometry(0.36, 0));
          const fallbackMat = this.tracker.trackMaterial(
            new THREE.MeshStandardMaterial({
              color: 0xaab2be,
              metalness: 0.85,
              roughness: 0.3,
            })
          );
          const mesh = new THREE.Mesh(fallbackGeo, fallbackMat);
          mesh.position.y = 0.56;
          ex.modelRoot.add(mesh);
          ex.loaded = true;
        }
      );
    }
  }

  private updateCameraGoalFromState(resetOrbit: boolean): void {
    if (!this.selectedId) {
      const aspectPad = this.aspect < 1.55 ? 1.55 / Math.max(0.85, this.aspect) : 1.0;
      this.goalCamTarget.copy(OVERVIEW_TARGET);
      this.goalOrbitDist = OVERVIEW_BASE_DIST * aspectPad;
      if (resetOrbit) {
        this.goalOrbitYaw = OVERVIEW_BASE_YAW;
        this.goalOrbitPitch = OVERVIEW_BASE_PITCH;
      }
      return;
    }

    const ex = this.exhibits.find((e) => e.spec.credId === this.selectedId);
    if (!ex) {
      this.selectedId = null;
      this.updateCameraGoalFromState(resetOrbit);
      return;
    }

    const bottomY = Math.max(0.08, ex.spec.plinthHeight - 0.34);
    const topY = ex.spec.plinthHeight + 0.06 + ex.measuredHeight;
    const midY = (bottomY + topY) * 0.5;
    const spanY = (topY - bottomY) * 1.38;

    const vTan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const hTan = vTan * Math.max(0.65, this.aspect);
    const distForHeight = (spanY * 0.5) / vTan;
    const distForWidth = (ex.measuredExtentXZ * 1.48 * 0.5) / hTan;

    this.goalCamTarget.set(ex.spec.pos[0], midY, ex.spec.pos[2]);
    this.goalOrbitDist = Math.max(distForHeight, distForWidth, ex.spec.baseOrbitDist);
    if (resetOrbit) {
      this.goalOrbitYaw = ex.spec.baseOrbitYaw;
      this.goalOrbitPitch = ex.spec.baseOrbitPitch;
    }
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const camDamp = reducedMotion ? 1.0 : 1 - Math.exp(-6.8 * dt);
    const mechDamp = reducedMotion ? 1.0 : 1 - Math.exp(-7.8 * dt);

    // Subtle Steadicam arc boost during exhibit-to-exhibit camera glides
    this.transitionArc = Math.max(0, this.transitionArc - dt * 2.2);

    let effectiveYaw = this.goalOrbitYaw;
    let effectivePitch = this.goalOrbitPitch;
    if (!reducedMotion && this.pointerInside && !this.isDragging) {
      if (!this.selectedId) {
        effectiveYaw += (this.pointerInside && !this.isDragging ? this.pointerNdc.x * 0.06 : 0) + (this.autoSpin ? Math.sin(elapsed * 0.42) * 0.14 : 0);
        effectivePitch += this.pointerInside && !this.isDragging ? this.pointerNdc.y * 0.025 : 0;
      } else {
        effectiveYaw += (this.pointerInside && !this.isDragging ? this.pointerNdc.x * 0.08 : 0) + Math.sin(elapsed * 0.45) * 0.04;
      }
    } else if (!reducedMotion && this.selectedId && !this.isDragging) {
      effectiveYaw += Math.sin(elapsed * 0.45) * 0.05;
    }

    this.orbitYaw += (effectiveYaw - this.orbitYaw) * camDamp;
    this.orbitPitch += (effectivePitch - this.orbitPitch) * camDamp;
    this.orbitDist += (this.goalOrbitDist - this.orbitDist) * camDamp;
    this.camTarget.lerp(this.goalCamTarget, camDamp);

    const cosP = Math.cos(this.orbitPitch);
    const arcLift = Math.sin(this.transitionArc * Math.PI) * 0.24;
    const desiredX = this.camTarget.x + Math.sin(this.orbitYaw) * cosP * this.orbitDist;
    const desiredY = this.camTarget.y + Math.sin(this.orbitPitch) * this.orbitDist + arcLift;
    const desiredZ = this.camTarget.z + Math.cos(this.orbitYaw) * cosP * this.orbitDist;

    this.camPos.x += (desiredX - this.camPos.x) * (camDamp * 1.15);
    this.camPos.y += (desiredY - this.camPos.y) * (camDamp * 1.15);
    this.camPos.z += (desiredZ - this.camPos.z) * (camDamp * 1.15);

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);

    // Torch-responsive spotlight tracking pointer or focused pedestal smoothly
    if (this.selectedId) {
      const sel = this.exhibits.find((e) => e.spec.credId === this.selectedId);
      if (sel) {
        this.torchWorldTarget.set(
          sel.spec.pos[0],
          sel.spec.plinthHeight + sel.spec.targetYOffset * 0.85,
          sel.spec.pos[2]
        );
        this.torchSpot.intensity += (4.5 - this.torchSpot.intensity) * camDamp;
      }
    } else if (this.pointerInside && !reducedMotion) {
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      if (this.raycaster.ray.intersectPlane(this.torchFloorPlane, this.tmpVec)) {
        this.tmpVec.x = Math.max(-5.0, Math.min(5.0, this.tmpVec.x));
        this.tmpVec.z = Math.max(-2.6, Math.min(2.4, this.tmpVec.z));
        this.torchWorldTarget.lerp(this.tmpVec, camDamp * 1.4);
      }
      const targetIntensity = this.hoveredId ? 4.2 : 2.8;
      this.torchSpot.intensity += (targetIntensity - this.torchSpot.intensity) * camDamp;
    } else {
      this.tmpVec.set(-0.2, 1.05, 0.5);
      this.torchWorldTarget.lerp(this.tmpVec, camDamp * 0.8);
      this.torchSpot.intensity += (2.2 - this.torchSpot.intensity) * camDamp;
    }

    this.torchTargetObj.position.copy(this.torchWorldTarget);
    this.torchSpot.position.set(
      this.torchWorldTarget.x * 0.55 + 0.35,
      4.25,
      this.torchWorldTarget.z + 3.1
    );

    // Gallery loupe spotlight glides across sculpture micro-details on hover or focused inspection
    const activeEx =
      (this.selectedId && this.exhibits.find((e) => e.spec.credId === this.selectedId)) ||
      (this.hoveredId && this.exhibits.find((e) => e.spec.credId === this.hoveredId)) ||
      null;
    if (activeEx && !reducedMotion) {
      const lx = activeEx.spec.pos[0] + this.pointerNdc.x * 0.42;
      const ly = activeEx.spec.plinthHeight + activeEx.spec.targetYOffset * 0.92 + this.pointerNdc.y * 0.34;
      const lz = activeEx.spec.pos[2] + 0.12;
      this.loupeTargetObj.position.lerp(this.tmpVec.set(lx, ly, lz), camDamp * 1.6);
      this.loupeSpot.position.set(
        activeEx.spec.pos[0] + this.pointerNdc.x * 1.4 + 0.55,
        activeEx.spec.plinthHeight + 2.65,
        activeEx.spec.pos[2] + 2.35
      );
      this.loupeSpot.intensity += (5.2 - this.loupeSpot.intensity) * camDamp;
    } else {
      this.loupeSpot.intensity += (0 - this.loupeSpot.intensity) * camDamp;
    }

    // Tactile per-exhibit hover lift, plinth halo glow, drawer reveal & continuous mechanical craft motion
    for (const ex of this.exhibits) {
      const isFocused = this.selectedId === ex.spec.credId;
      const isHovered = this.hoveredId === ex.spec.credId;

      ex.focusAmount += ((isFocused ? 1 : 0) - ex.focusAmount) * mechDamp;
      ex.hoverAmount += ((isHovered ? 1 : 0) - ex.hoverAmount) * mechDamp;

      // Curated archive drawer & crown rise on focus / hover
      ex.drawerProgress += ((isFocused ? 1 : 0) - ex.drawerProgress) * mechDamp;
      ex.drawerGroup.position.z = ex.spec.plinthRadius * 0.72 + ex.drawerProgress * 0.22;
      ex.drawerGlowMat.opacity = 0.08 + ex.drawerProgress * 0.58 + ex.hoverAmount * 0.22;
      ex.haloRingMat.opacity =
        (ex.spec.featured ? 0.28 : 0.12) + ex.hoverAmount * 0.42 + ex.focusAmount * 0.48;

      const lift =
        ex.hoverAmount * 0.022 +
        ex.focusAmount * 0.044 +
        (!reducedMotion ? Math.sin(elapsed * 1.85 + ex.spec.pos[0]) * 0.012 * Math.max(ex.focusAmount, ex.hoverAmount * 0.6) : 0);

      ex.crownMesh.position.y = ex.spec.plinthHeight - 0.014 + lift * 0.65;
      ex.modelRoot.position.y = ex.spec.plinthHeight + 0.008 + lift;
      if (this.autoSpin && !reducedMotion && (isFocused || !this.selectedId)) {
        ex.modelRoot.rotation.y += dt * (isFocused ? 0.65 : 0.35);
      } else {
        ex.modelRoot.rotation.y *= Math.exp(-6 * dt);
      }

      const distToTorch = Math.hypot(
        this.torchWorldTarget.x - ex.spec.pos[0],
        this.torchWorldTarget.z - ex.spec.pos[2]
      );
      const torchSweep = Math.max(0, 1 - distToTorch / 2.25);

      ex.trimMat.emissive.setHex(ex.spec.featured ? 0x768090 : 0x7a5c36);
      ex.trimMat.emissiveIntensity =
        ex.hoverAmount * 0.28 + ex.focusAmount * 0.36 + torchSweep * 0.24;

      // Gentle ambient idle + accelerated tactile motion when hovered/focused
      const rate = reducedMotion ? 0 : 0.16 + ex.hoverAmount * 0.52 + ex.focusAmount * 0.75;
      if (rate > 0.001) {
        for (let gi = 0; gi < ex.gears.length; gi++) {
          const dir = gi % 2 === 0 ? 1 : -1.33;
          ex.gears[gi].rotation.z += dt * rate * dir;
        }
        if (ex.cogRing) {
          ex.cogRing.rotation.y += dt * rate * 0.42;
        }
        if (ex.cipherWheel) {
          ex.cipherWheel.rotation.y += dt * rate * 0.55;
        }
      }

      if (ex.dataLayers.length > 0) {
        const expand = Math.max(ex.focusAmount, ex.hoverAmount * 0.55) + (!reducedMotion ? (Math.sin(elapsed * 1.2) * 0.15 + 0.15) : 0);
        for (const layer of ex.dataLayers) {
          const targetY = layer.baseY + layer.idx * 0.026 * expand;
          layer.obj.position.y += (targetY - layer.obj.position.y) * mechDamp;
        }
      }
    }
  }

  private disposeHierarchy(obj: THREE.Object3D): void {
    obj.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.geometry?.dispose();
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        for (const m of mats) m?.dispose();
      }
    });
  }

  public dispose(): void {
    this.disposed = true;
    this.tracker.disposeAll();
    this.hitMeshes.length = 0;
    this.exhibits.length = 0;
  }
}
