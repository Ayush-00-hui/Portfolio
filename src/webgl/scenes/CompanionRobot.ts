import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { StudioAudio } from '../../audio/StudioAudio';
import type { EmotionId } from '../../ui/EmotionKnob';
import { fitCameraToBounds } from '../core/CameraFraming';
import { ResourceTracker } from '../core/ResourceTracker';
import type { RobotExhibitionScene, StageId, ViewportContext } from '../core/types';

export type RobotExpression = EmotionId;

export interface RobotTelemetryInfo {
  yawDeg: number;
  pitchDeg: number;
  imuDeg: number;
  sonarCm: number;
  tracking: boolean;
  sensorFov: boolean;
}

export interface CompanionRobotOptions {
  onBubble?: (msg: string | null) => void;
  onBubblePosition?: (pos: { xPct: number; yPct: number; visible: boolean }) => void;
  onExpressionChange?: (exp: RobotExpression) => void;
  onWarning?: () => void;
  onTelemetry?: (t: RobotTelemetryInfo) => void;
}

interface MaterialBaseline {
  mat: THREE.Material;
  transparent: boolean;
  opacity: number;
  depthWrite: boolean;
}

interface WirePartEntry {
  holder: THREE.Group;
  basePos: THREE.Vector3;
  baseScale: THREE.Vector3;
  offsetDir: THREE.Vector3;
}

interface WireMaterialEntry {
  mat: THREE.LineBasicMaterial;
  baseOpacity: number;
}

interface DatumRingEntry {
  line: THREE.LineLoop;
  baseScale: number;
  baseY: number;
  tiltSign: number;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

/**
 * Upcoming Robotics Project — Expressive Companion Robot Concept
 * Loads the Blender-modeled matte ceramic & brushed-metal robot,
 * renders a high-clarity 768x480 OLED facial display with 10 expressions,
 * tracks visitor pointer, supports deterministic in-viewport entrance morphing,
 * and synchronizes poke/inactivity state changes back to the EmotionKnob UI.
 */
export class CompanionRobot implements RobotExhibitionScene {
  public readonly id: StageId = 'robot';
  public readonly scene = new THREE.Scene();
  public readonly camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
  public readonly clearAlpha = 0;
  public readonly group = new THREE.Group();

  private readonly tracker = new ResourceTracker();
  private lastAspect = 1;
  private isActive = false;

  private readonly robotRoot = new THREE.Group();
  private readonly wireframeGroup = new THREE.Group();
  private readonly fallbackWireGroup = new THREE.Group();
  private readonly glbWireGroup = new THREE.Group();
  private readonly oledCanvas: HTMLCanvasElement;
  private readonly oledCtx: CanvasRenderingContext2D | null;
  private readonly oledTex: THREE.CanvasTexture;

  private pedMesh!: THREE.Mesh;
  private pedMat!: THREE.MeshStandardMaterial;
  private ringMesh!: THREE.Mesh;
  private ringMat!: THREE.MeshBasicMaterial;
  private screenMesh!: THREE.Mesh;
  private screenMat!: THREE.MeshBasicMaterial;
  private gltfScene: THREE.Object3D | null = null;
  private glbLoaded = false;

  private readonly solidMaterials: MaterialBaseline[] = [];
  private readonly wireParts: WirePartEntry[] = [];
  private readonly wireMaterials: WireMaterialEntry[] = [];
  private readonly datumRings: DatumRingEntry[] = [];
  private readonly restingBounds = new THREE.Box3(
    new THREE.Vector3(-1.74, -0.14, -1.74),
    new THREE.Vector3(1.74, 2.75, 1.74)
  );
  private readonly hoverRaycaster = new THREE.Raycaster();
  private readonly hoverNdc = new THREE.Vector2();

  private entranceProgress = 1;
  private wakeNodTimer = 0;

  private expression: RobotExpression = 'neutral';
  private pointerTarget = new THREE.Vector2(0, 0);
  private lastPointerNx = 0;
  private lastPointerNy = 0;
  private eyeOffset = new THREE.Vector2(0, 0);
  private inactivityTimer = 0;
  private pokeCount = 0;
  private pokeResetTimer = 0;
  private blinkTimer = 0;
  private bounceVel = 0;
  private bounceY = 0;

  private onBubble?: (msg: string | null) => void;
  private onBubblePosition?: (pos: { xPct: number; yPct: number; visible: boolean }) => void;
  private onExpressionChange?: (exp: RobotExpression) => void;
  private onWarning?: () => void;
  private onTelemetry?: (t: RobotTelemetryInfo) => void;
  private targetTrackActive = false;
  private sensorSchematicsActive = false;
  private calibrationOrbGroup = new THREE.Group();
  private sensorFovGroup = new THREE.Group();
  private lastTelemetryMs = 0;
  private micLevel = 0;

  public setMicLevel(energy: number): void {
    this.micLevel = Math.max(0, Math.min(1, energy));
  }
  private readonly headAnchorObj = new THREE.Object3D();
  private readonly tmpHeadWorld = new THREE.Vector3();
  private lastAnchorXPct = 50;
  private lastAnchorYPct = 14;
  private bubbleTimer = 0;
  private warningTimer = 0;
  private pokeCooldownTimer = 0;
  private torchChaseEnergy = 0;
  private torchChaseCooldown = 0;
  private hasIdleKnocked = false;
  private knockTimer = 0;
  private diagnosticTimer = 0;
  private lastWallMs = 0;
  private earSpringZ = 0;
  private earVelZ = 0;
  private readonly earStates: { mesh: THREE.Object3D; baseRotZ: number }[] = [];
  private readonly earHitMeshes: THREE.Object3D[] = [];
  private disposed = false;

  constructor(onBubbleOrOptions?: ((msg: string | null) => void) | CompanionRobotOptions) {
    if (typeof onBubbleOrOptions === 'function') {
      this.onBubble = onBubbleOrOptions;
    } else if (onBubbleOrOptions) {
      this.onBubble = onBubbleOrOptions.onBubble;
      this.onBubblePosition = onBubbleOrOptions.onBubblePosition;
      this.onExpressionChange = onBubbleOrOptions.onExpressionChange;
      this.onWarning = onBubbleOrOptions.onWarning;
      this.onTelemetry = onBubbleOrOptions.onTelemetry;
    }

    this.setupLighting();
    this.setupPedestal();
    this.setupTelemetryRigs();
    this.scene.add(this.group);

    // High-clarity OLED Face Display Texture (768x480)
    this.oledCanvas = document.createElement('canvas');
    this.oledCanvas.width = 768;
    this.oledCanvas.height = 480;
    this.oledCtx = this.oledCanvas.getContext('2d');
    this.oledTex = this.tracker.trackTexture(new THREE.CanvasTexture(this.oledCanvas));
    this.oledTex.colorSpace = THREE.SRGBColorSpace;
    this.oledTex.anisotropy = 4;

    const screenGeo = this.tracker.trackGeometry(new THREE.PlaneGeometry(0.76, 0.46));
    this.screenMat = this.tracker.trackMaterial(new THREE.MeshBasicMaterial({ map: this.oledTex }));
    this.screenMesh = new THREE.Mesh(screenGeo, this.screenMat);
    this.screenMesh.position.set(0, 0.82, 0.508);
    this.robotRoot.add(this.screenMesh);

    this.setupWireframeConstructionRig();

    // Load Blender-modeled Companion Robot & refine matte ceramic PBR
    const loader = new GLTFLoader();
    loader.load('./models/companion_robot.glb', (gltf) => {
      if (this.disposed) return;
      // glTF exports Blender (-Y front, +Z up) cleanly to Three.js (+Z front, +Y up)
      gltf.scene.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        if (child.name.startsWith('Internal_')) {
          child.visible = false;
          return;
        }

        child.castShadow = true;
        child.receiveShadow = true;
        if (child.name.toLowerCase().includes('ear')) {
          this.earHitMeshes.push(child);
          this.earStates.push({ mesh: child, baseRotZ: child.rotation.z });
        }
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const mat of mats) {
          if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
          if (mat.name.includes('Ceramic')) {
            mat.color.setHex(0xebe8e1);
            mat.roughness = 0.44;
            mat.metalness = 0.04;
            mat.envMapIntensity = 0.55;
          } else if (mat.name.includes('BrushedBase')) {
            mat.color.setHex(0x23262f);
            mat.roughness = 0.34;
            mat.metalness = 0.82;
            mat.envMapIntensity = 0.85;
          } else if (mat.name.includes('AmberTrim')) {
            mat.roughness = 0.28;
            mat.metalness = 0.75;
            mat.envMapIntensity = 0.9;
          } else if (mat.name.includes('OLEDVisor')) {
            mat.color.setHex(0x050609);
            mat.roughness = 0.08;
            mat.metalness = 0.1;
          }
          mat.needsUpdate = true;
          this.solidMaterials.push({
            mat,
            transparent: mat.transparent,
            opacity: mat.opacity,
            depthWrite: mat.depthWrite,
          });
        }
      });
      this.tracker.trackObject(gltf.scene);
      this.gltfScene = gltf.scene;
      this.robotRoot.add(gltf.scene);

      this.buildGlbWireframe(gltf.scene);
      this.glbLoaded = true;
      this.fallbackWireGroup.visible = false;
      this.computeRestingBounds();
      this.applyEntranceVisuals();
      this.frameCamera(this.lastAspect);
    });

    this.robotRoot.scale.setScalar(2.05);
    this.headAnchorObj.position.set(0, 1.38, 0.14);
    this.robotRoot.add(this.headAnchorObj);
    this.group.add(this.robotRoot);

    this.computeRestingBounds();
    this.applyEntranceVisuals();
    this.frameCamera(1);
    this.drawOLED(0);
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x1c202b, 0.72);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff5e8, 1.42);
    key.position.set(3.4, 5.2, 4.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 18;
    key.shadow.camera.left = -3.5;
    key.shadow.camera.right = 3.5;
    key.shadow.camera.top = 3.5;
    key.shadow.camera.bottom = -2.5;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0xc7e0ff, 0.65);
    fill.position.set(-4.0, 2.8, 3.0);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xf6c37a, 0.72);
    rim.position.set(0.4, 3.2, -4.5);
    this.scene.add(rim);
  }

  private setupPedestal(): void {
    const pedGeo = this.tracker.trackGeometry(new THREE.CylinderGeometry(1.58, 1.74, 0.14, 56));
    this.pedMat = this.tracker.trackMaterial(new THREE.MeshStandardMaterial({
      color: 0x1a1c24,
      roughness: 0.52,
      metalness: 0.48,
    }));
    this.pedMesh = new THREE.Mesh(pedGeo, this.pedMat);
    this.pedMesh.position.y = -0.07;
    this.pedMesh.receiveShadow = true;
    this.group.add(this.pedMesh);

    const ringGeo = this.tracker.trackGeometry(new THREE.RingGeometry(1.53, 1.57, 64));
    this.ringMat = this.tracker.trackMaterial(new THREE.MeshBasicMaterial({
      color: 0xe29b4d,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    }));
    this.ringMesh = new THREE.Mesh(ringGeo, this.ringMat);
    this.ringMesh.rotation.x = -Math.PI / 2;
    this.ringMesh.position.y = 0.003;
    this.group.add(this.ringMesh);
  }

  private setupTelemetryRigs(): void {
    // 1. Optical 2-DOF Calibration Target Orb
    this.calibrationOrbGroup.visible = false;
    this.calibrationOrbGroup.position.set(0, 0.92, 1.55);
    const orbCore = new THREE.Mesh(
      this.tracker.trackGeometry(new THREE.OctahedronGeometry(0.11, 0)),
      this.tracker.trackMaterial(
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.88 })
      )
    );
    const orbRing = new THREE.Mesh(
      this.tracker.trackGeometry(new THREE.TorusGeometry(0.17, 0.01, 8, 32)),
      this.tracker.trackMaterial(
        new THREE.MeshBasicMaterial({ color: 0xe29b4d, transparent: true, opacity: 0.72 })
      )
    );
    this.calibrationOrbGroup.add(orbCore, orbRing);
    this.group.add(this.calibrationOrbGroup);

    // 2. Ultrasonic + Optical FOV Frustum Schematic projected from visor (+Z)
    this.sensorFovGroup.visible = false;
    this.sensorFovGroup.position.set(0, 0.82, 0.52);
    const coneGeo = this.tracker.trackGeometry(new THREE.ConeGeometry(0.68, 1.55, 16, 1, true));
    coneGeo.translate(0, -0.775, 0);
    coneGeo.rotateX(-Math.PI / 2);
    const coneWire = new THREE.Mesh(
      coneGeo,
      this.tracker.trackMaterial(
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          wireframe: true,
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
        })
      )
    );
    const waveRingGeo = this.tracker.trackGeometry(new THREE.RingGeometry(0.26, 0.28, 32));
    const waveRing = new THREE.Mesh(
      waveRingGeo,
      this.tracker.trackMaterial(
        new THREE.MeshBasicMaterial({
          color: 0x34d399,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      )
    );
    waveRing.position.z = 0.75;
    this.sensorFovGroup.add(coneWire, waveRing);
    this.robotRoot.add(this.sensorFovGroup);
  }

  public setTargetTracking(enabled: boolean): void {
    this.targetTrackActive = enabled;
    this.calibrationOrbGroup.visible = enabled;
    if (enabled && this.expression === 'sleepy') {
      this.applyExpression('curious', true);
    }
    this.showBubble(enabled ? '2-DOF optical target locked!' : 'Target tracking released.');
  }

  public setSensorSchematics(enabled: boolean): void {
    this.sensorSchematicsActive = enabled;
    this.sensorFovGroup.visible = enabled;
    this.showBubble(enabled ? 'FOV & ultrasonic array active.' : 'Sensor schematic hidden.');
  }

  private setupWireframeConstructionRig(): void {
    this.wireframeGroup.visible = false;
    this.robotRoot.add(this.wireframeGroup);

    // Concentric CAD datum rings that coalesce around head & wheelbase
    const createDatumRing = (radius: number, y: number, color: number, opacity: number, tiltSign: number) => {
      const pts: THREE.Vector3[] = [];
      const segments = 56;
      for (let i = 0; i < segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
      }
      const geo = this.tracker.trackGeometry(new THREE.BufferGeometry().setFromPoints(pts));
      const mat = this.tracker.trackMaterial(
        new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false })
      );
      const line = new THREE.LineLoop(geo, mat);
      line.position.y = y;
      this.wireframeGroup.add(line);
      this.wireMaterials.push({ mat, baseOpacity: opacity });
      this.datumRings.push({ line, baseScale: 1, baseY: y, tiltSign });
    };

    createDatumRing(0.84, 0.78, 0x38bdf8, 0.46, 1);
    createDatumRing(0.70, 0.22, 0xe29b4d, 0.42, -1);

    // Fallback proxy wireframe until companion_robot.glb finishes loading
    const addProxyBox = (w: number, h: number, d: number, pos: [number, number, number], color: number, offset: THREE.Vector3) => {
      const boxGeo = new THREE.BoxGeometry(w, h, d);
      const edgesGeo = this.tracker.trackGeometry(new THREE.EdgesGeometry(boxGeo));
      boxGeo.dispose();
      const mat = this.tracker.trackMaterial(
        new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.75, depthWrite: false })
      );
      const segs = new THREE.LineSegments(edgesGeo, mat);
      const holder = new THREE.Group();
      holder.position.set(pos[0], pos[1], pos[2]);
      holder.add(segs);
      this.fallbackWireGroup.add(holder);
      this.wireMaterials.push({ mat, baseOpacity: 0.75 });
      this.wireParts.push({
        holder,
        basePos: new THREE.Vector3(pos[0], pos[1], pos[2]),
        baseScale: new THREE.Vector3(1, 1, 1),
        offsetDir: offset,
      });
    };

    addProxyBox(1.12, 1.0, 0.88, [0, 0.78, 0], 0xf4f1ea, new THREE.Vector3(0, 0.24, 0));
    addProxyBox(0.82, 0.52, 0.14, [0, 0.82, 0.44], 0x38bdf8, new THREE.Vector3(0, 0.08, 0.42));
    addProxyBox(0.95, 0.24, 0.95, [0, 0.22, 0], 0xe29b4d, new THREE.Vector3(0, -0.24, 0));

    this.wireframeGroup.add(this.fallbackWireGroup);
    this.glbWireGroup.rotation.y = Math.PI;
    this.glbWireGroup.visible = false;
    this.wireframeGroup.add(this.glbWireGroup);
  }

  private buildGlbWireframe(gltfScene: THREE.Object3D): void {
    gltfScene.updateMatrixWorld(true);
    const invRoot = new THREE.Matrix4().copy(gltfScene.matrixWorld).invert();
    const relMatrix = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const bodyCenter = new THREE.Vector3(0, 0.72, 0);

    gltfScene.traverse((child) => {
      if (!(child instanceof THREE.Mesh) || !child.geometry) return;

      relMatrix.multiplyMatrices(invRoot, child.matrixWorld);
      relMatrix.decompose(pos, quat, scale);

      const holder = new THREE.Group();
      holder.position.copy(pos);
      holder.quaternion.copy(quat);
      holder.scale.copy(scale);

      const isBody = child.name.includes('Ceramic');
      const isEar = child.name.includes('Ear');
      const isVisor = child.name.includes('Face');

      if (isBody) {
        const wireGeo = this.tracker.trackGeometry(new THREE.WireframeGeometry(child.geometry));
        const wireMat = this.tracker.trackMaterial(
          new THREE.LineBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.28,
            depthWrite: false,
          })
        );
        holder.add(new THREE.LineSegments(wireGeo, wireMat));
        this.wireMaterials.push({ mat: wireMat, baseOpacity: 0.28 });
      }

      const edgeColor = isEar ? 0xe29b4d : isVisor ? 0x38bdf8 : 0xf4f1ea;
      const edgeOpacity = isBody ? 0.68 : 0.84;
      const edgesGeo = this.tracker.trackGeometry(new THREE.EdgesGeometry(child.geometry, 10));
      const edgeMat = this.tracker.trackMaterial(
        new THREE.LineBasicMaterial({
          color: edgeColor,
          transparent: true,
          opacity: edgeOpacity,
          depthWrite: false,
        })
      );
      holder.add(new THREE.LineSegments(edgesGeo, edgeMat));
      this.wireMaterials.push({ mat: edgeMat, baseOpacity: edgeOpacity });

      // Compute radial construction vector away from robot centroid in GLB local space
      child.geometry.computeBoundingBox();
      const meshCenter = new THREE.Vector3();
      child.geometry.boundingBox?.getCenter(meshCenter);
      meshCenter.applyMatrix4(relMatrix);

      const offsetDir = meshCenter.sub(bodyCenter);
      if (offsetDir.lengthSq() < 0.04) {
        offsetDir.set(0, 0.35, 0);
      } else {
        offsetDir.normalize().multiplyScalar(0.55);
      }

      this.glbWireGroup.add(holder);
      this.wireParts.push({
        holder,
        basePos: pos.clone(),
        baseScale: scale.clone(),
        offsetDir,
      });
    });
  }

  private computeRestingBounds(): void {
    const savedPos = this.robotRoot.position.clone();
    const savedRot = this.robotRoot.rotation.clone();
    this.robotRoot.position.set(0, 0, 0);
    this.robotRoot.rotation.set(0, 0, 0);
    this.group.updateMatrixWorld(true);

    const box = new THREE.Box3();
    box.expandByObject(this.pedMesh);
    box.expandByObject(this.ringMesh);
    box.expandByObject(this.screenMesh);
    if (this.gltfScene) {
      const prevVis = this.gltfScene.visible;
      this.gltfScene.visible = true;
      box.expandByObject(this.gltfScene);
      this.gltfScene.visible = prevVis;
    } else {
      box.expandByPoint(new THREE.Vector3(-1.35, 0, -1.2));
      box.expandByPoint(new THREE.Vector3(1.35, 2.75, 1.2));
    }
    if (!box.isEmpty()) {
      this.restingBounds.copy(box);
    }

    this.robotRoot.position.copy(savedPos);
    this.robotRoot.rotation.copy(savedRot);
    this.group.updateMatrixWorld(true);
  }

  /**
   * Drives the in-viewport 3D ULPIN -> Robot entrance transition (`0..1`):
   * - `0..0.36`: yields cleanly while ULPIN solids dissolve
   * - `0.36..0.72`: wireframe construction lines coalesce into the robot silhouette
   * - `0.68..0.90`: solid white ceramic shell resolves cleanly
   * - `>= 0.88`: OLED eyes wake up & nod gently
   */
  public setEntranceTransition(t: number): void {
    const clamped = clamp01(t);
    const prev = this.entranceProgress;
    this.entranceProgress = clamped;

    if (prev < 0.88 && clamped >= 0.88) {
      this.wakeNodTimer = 0.65;
    } else if (clamped < 0.88) {
      this.wakeNodTimer = 0;
    }

    this.applyEntranceVisuals();
  }

  public getEntranceTransition(): number {
    return this.entranceProgress;
  }

  private applyEntranceVisuals(): void {
    const t = this.entranceProgress;
    const isSettled = t >= 0.999;

    const coalesce = smoothstep(0.36, 0.72, t);
    const wireIn = smoothstep(0.36, 0.50, t);
    const wireOut = 1 - smoothstep(0.68, 0.88, t);
    const wireAlpha = isSettled ? 0 : wireIn * wireOut;
    const shellAlpha = isSettled ? 1 : smoothstep(0.68, 0.90, t);
    const pedestalAlpha = isSettled ? 1 : smoothstep(0.62, 0.86, t);

    this.wireframeGroup.visible = wireAlpha > 0.005;
    this.fallbackWireGroup.visible = !this.glbLoaded && this.wireframeGroup.visible;
    this.glbWireGroup.visible = this.glbLoaded && this.wireframeGroup.visible;

    if (this.wireframeGroup.visible) {
      const spread = 1 - coalesce;
      for (const part of this.wireParts) {
        part.holder.position.copy(part.basePos).addScaledVector(part.offsetDir, spread);
        part.holder.scale.copy(part.baseScale).multiplyScalar(0.86 + 0.14 * coalesce);
      }
      for (const ring of this.datumRings) {
        ring.line.scale.setScalar(ring.baseScale * (1 + spread * 0.42));
        ring.line.position.y = ring.baseY + spread * 0.22 * ring.tiltSign;
        ring.line.rotation.x = spread * 0.42 * ring.tiltSign;
        ring.line.rotation.z = spread * 0.18 * -ring.tiltSign;
      }
      for (const wm of this.wireMaterials) {
        wm.mat.opacity = wm.baseOpacity * wireAlpha;
      }
    }

    const showSolid = shellAlpha > 0.005;
    if (this.gltfScene) {
      this.gltfScene.visible = showSolid;
    }
    for (const entry of this.solidMaterials) {
      if (isSettled) {
        entry.mat.transparent = entry.transparent;
        entry.mat.opacity = entry.opacity;
        entry.mat.depthWrite = entry.depthWrite;
      } else {
        entry.mat.transparent = shellAlpha < 0.995 ? true : entry.transparent;
        entry.mat.opacity = entry.opacity * shellAlpha;
        entry.mat.depthWrite = shellAlpha >= 0.45 ? entry.depthWrite : false;
      }
    }

    const screenAlpha = isSettled ? 1 : smoothstep(0.84, 0.90, t);
    this.screenMesh.visible = screenAlpha > 0.02;
    this.screenMat.transparent = !isSettled && screenAlpha < 0.995;
    this.screenMat.opacity = screenAlpha;

    this.pedMesh.visible = pedestalAlpha > 0.005;
    this.pedMat.transparent = !isSettled && pedestalAlpha < 0.995;
    this.pedMat.opacity = pedestalAlpha;
    this.pedMat.depthWrite = pedestalAlpha >= 0.45;

    this.ringMesh.visible = pedestalAlpha > 0.005;
    this.ringMat.opacity = 0.42 * pedestalAlpha;
  }

  public init(ctx: ViewportContext): void {
    if (ctx.envTexture) {
      this.scene.environment = ctx.envTexture;
    }
  }

  public resize(_width: number, _height: number, _dpr: number, aspect: number): void {
    this.lastAspect = aspect;
    this.frameCamera(aspect);
  }

  public setActive(active: boolean): void {
    this.isActive = active;
    if (active) {
      this.inactivityTimer = 0;
      this.lastWallMs = performance.now();
    } else {
      this.inactivityTimer = 0;
      this.lastWallMs = 0;
      this.pokeCount = 0;
      this.pokeResetTimer = 0;
      this.pokeCooldownTimer = 0;
      if (this.warningTimer > 0 || this.expression === 'sleepy') {
        this.warningTimer = 0;
        this.applyExpression('neutral', true);
      }
      if (this.bubbleTimer > 0) {
        this.bubbleTimer = 0;
        this.onBubble?.(null);
      }
    }
  }

  public frameCamera(aspect: number): void {
    const safeAspect = Math.max(0.45, aspect);
    fitCameraToBounds(this.camera, this.restingBounds, safeAspect, {
      padding: safeAspect < 0.85 ? 1.28 : 1.18,
      viewDirection: new THREE.Vector3(0.06, 0.22, 1.0),
      targetYOffsetRatio: 0.04,
    });
  }

  public setCallbacks(callbacks: CompanionRobotOptions): void {
    if (callbacks.onBubble !== undefined) this.onBubble = callbacks.onBubble;
    if (callbacks.onExpressionChange !== undefined) {
      this.onExpressionChange = callbacks.onExpressionChange;
    }
    if (callbacks.onWarning !== undefined) {
      this.onWarning = callbacks.onWarning;
    }
  }

  public getExpression(): RobotExpression {
    return this.expression;
  }

  /** Returns true when cursor hovers the 3D companion robot mesh. */
  public checkHover(nx: number, ny: number): boolean {
    if (!this.isActive || this.entranceProgress < 0.45 || !this.robotRoot.visible) {
      return false;
    }
    this.hoverNdc.set(nx, ny);
    this.hoverRaycaster.setFromCamera(this.hoverNdc, this.camera);
    return this.hoverRaycaster.intersectObject(this.robotRoot, true).length > 0;
  }

  /** Tapping the ceramic ear/antenna triggers a brief OLED hardware self-check. */
  public handleClick(nx: number, ny: number): boolean {
    if (!this.isActive || this.entranceProgress < 0.45 || !this.robotRoot.visible) {
      return false;
    }
    this.hoverNdc.set(nx, ny);
    this.hoverRaycaster.setFromCamera(this.hoverNdc, this.camera);
    const earHit =
      this.earHitMeshes.length > 0 &&
      this.hoverRaycaster.intersectObjects(this.earHitMeshes, false).length > 0;
    const bodyHit = earHit || this.hoverRaycaster.intersectObject(this.robotRoot, true).length > 0;
    if (!bodyHit) return false;

    this.inactivityTimer = 0;
    this.hasIdleKnocked = false;
    if (this.warningTimer === 0 && this.expression !== 'angry') {
      this.diagnosticTimer = 2.1;
      this.bounceVel = Math.max(this.bounceVel, 1.45);
      this.showBubble(earHit ? 'Antenna check: All systems nominal!' : 'Systems nominal · OLED 60Hz!');
      StudioAudio.playConfirm(Math.max(-0.8, Math.min(0.8, nx * 0.65)));
    }
    return true;
  }

  public setPointer(nx: number, ny: number): void {
    const cx = Math.max(-1, Math.min(1, nx));
    const cy = Math.max(-1, Math.min(1, ny));
    const sweepDist = Math.hypot(cx - this.lastPointerNx, cy - this.lastPointerNy);
    const movedSignificantly =
      Math.abs(cx - this.lastPointerNx) > 0.01 || Math.abs(cy - this.lastPointerNy) > 0.01;
    const nonCenterReset = Math.abs(cx) > 0.005 || Math.abs(cy) > 0.005;

    this.lastPointerNx = cx;
    this.lastPointerNy = cy;
    this.pointerTarget.set(cx, cy);

    if (!this.isActive) return;

    this.inactivityTimer = 0;
    if (movedSignificantly && nonCenterReset) {
      this.hasIdleKnocked = false;
    }
    if (this.expression === 'sleepy' && movedSignificantly && nonCenterReset) {
      this.applyExpression('curious', true);
      this.showBubble("Hey, you're still here!");
      return;
    }

    if (
      sweepDist > 0.14 &&
      nonCenterReset &&
      this.expression !== 'angry' &&
      this.warningTimer === 0 &&
      this.pokeCount < 3
    ) {
      this.torchChaseEnergy = Math.min(1, this.torchChaseEnergy + 0.48);
      if (
        this.torchChaseEnergy >= 0.72 &&
        this.torchChaseCooldown <= 0 &&
        (this.expression === 'neutral' || this.expression === 'curious')
      ) {
        this.applyExpression('excited', true);
        this.showBubble('Ooh, shiny flame!');
        this.torchChaseCooldown = 6.5;
      }
    }
  }

  public setExpression(exp: RobotExpression): void {
    this.inactivityTimer = 0;
    this.applyExpression(exp, false);
  }

  private applyExpression(exp: RobotExpression, notify: boolean): void {
    const changed = this.expression !== exp;
    this.expression = exp;
    if (changed && notify) {
      this.onExpressionChange?.(exp);
    }
  }

  public poke(): RobotExpression {
    if (this.pokeCooldownTimer > 0) {
      return this.expression;
    }
    this.inactivityTimer = 0;
    this.hasIdleKnocked = false;
    this.knockTimer = 0;
    this.pokeCount++;
    this.pokeResetTimer = 6.5;
    this.bounceVel = 2.6;

    if (this.pokeCount === 1) {
      this.applyExpression('happy', true);
      this.showBubble('Heyyy!');
    } else if (this.pokeCount === 2) {
      this.applyExpression('excited', true);
      this.showBubble('You again?');
    } else if (this.pokeCount === 3) {
      this.applyExpression('confused', true);
      this.showBubble('Bro, seriously?');
    } else if (this.pokeCount === 4) {
      this.applyExpression('angry', true);
      this.showBubble("I'm warning you...");
    } else {
      // 5th poke: Fullscreen warning + exaggerated angry state + cooldown & reset
      this.pokeCount = 0;
      this.pokeResetTimer = 0;
      this.warningTimer = 3.2;
      this.pokeCooldownTimer = 3.2;
      this.bounceVel = 3.2;
      this.applyExpression('angry', true);
      this.showBubble('STOP IT BROOO!');
      this.onWarning?.();
    }
    return this.expression;
  }

  private showBubble(msg: string): void {
    this.bubbleTimer = 3.4;
    this.onBubble?.(msg);
  }

  private getAccentColor(): string {
    switch (this.expression) {
      case 'angry':
        return '#ef4444';
      case 'love':
        return '#fb7185';
      case 'happy':
        return '#34d399';
      case 'excited':
        return '#fbbf24';
      case 'curious':
        return '#60a5fa';
      case 'surprised':
        return '#a78bfa';
      case 'confused':
        return '#f59e0b';
      case 'sad':
        return '#38bdf8';
      case 'sleepy':
        return '#94a3b8';
      default:
        return '#f6c37a';
    }
  }

  private drawOLED(elapsed: number): void {
    const ctx = this.oledCtx;
    if (!ctx) return;

    const W = 768;
    const H = 480;

    // Deep OLED black with subtle radial vignette
    ctx.fillStyle = '#050609';
    ctx.fillRect(0, 0, W, H);

    const wakeProgress =
      this.entranceProgress >= 0.999
        ? 1
        : this.entranceProgress < 0.88
          ? 0
          : smoothstep(0.88, 0.99, this.entranceProgress);

    if (wakeProgress <= 0.01) {
      this.oledTex.needsUpdate = true;
      return;
    }

    if (this.diagnosticTimer > 0 && this.warningTimer === 0) {
      ctx.fillStyle = '#4ADE80';
      ctx.font = 'bold 28px "IBM Plex Mono", monospace';
      ctx.fillText('SYS DIAGNOSTIC // OK', 74, 118);
      ctx.fillStyle = '#E8E6E0';
      ctx.font = 'bold 24px "IBM Plex Mono", monospace';
      ctx.fillText('OLED BUS .... 60.0 HZ', 74, 194);
      ctx.fillText('IMU LOCK .... ARMED', 74, 248);
      ctx.fillText('SERVOS ...... NOMINAL', 74, 302);
      ctx.fillStyle = '#C49A62';
      ctx.fillText('STATUS: READY', 74, 374);
      this.oledTex.needsUpdate = true;
      return;
    }

    // Live Acoustic Equalizer along bottom OLED bezel when Mic React is enabled
    if (this.micLevel > 0.02) {
      const bars = 18;
      const barW = 18;
      const gap = 10;
      const startX = (W - (bars * barW + (bars - 1) * gap)) * 0.5;
      ctx.fillStyle = '#38bdf8';
      for (let i = 0; i < bars; i++) {
        const wave = 0.45 + 0.55 * Math.sin(elapsed * 14 + i * 0.65);
        const h = Math.max(4, Math.round(this.micLevel * wave * 54));
        ctx.fillRect(startX + i * (barW + gap), H - 24 - h, barW, h);
      }
    }

    const blinking = this.blinkTimer > 0 && this.blinkTimer < 0.14;
    const ex = this.eyeOffset.x * 38;
    const ey = -this.eyeOffset.y * 26;
    const lx = 262 + ex;
    const rx = 506 + ex;
    const cy = 220 + ey;

    const accent = this.getAccentColor();
    ctx.save();
    if (wakeProgress < 0.995) {
      ctx.globalAlpha = wakeProgress;
      ctx.translate(0, cy);
      ctx.scale(1, Math.max(0.08, wakeProgress));
      ctx.translate(0, -cy);
    }
    ctx.strokeStyle = accent;
    ctx.fillStyle = accent;
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = accent;
    ctx.shadowBlur = 16;

    if (blinking || this.expression === 'sleepy') {
      for (const x of [lx, rx]) {
        ctx.beginPath();
        ctx.arc(x, cy + 12, 48, Math.PI * 0.12, Math.PI * 0.88);
        ctx.stroke();
      }
      if (this.expression === 'sleepy') {
        ctx.font = 'bold 42px monospace';
        const drift = Math.sin(elapsed * 2.1) * 10;
        ctx.fillText('z', 595, 145 + drift);
        ctx.font = 'bold 32px monospace';
        ctx.fillText('z', 636, 108 - drift * 0.6);
      }
    } else if (this.expression === 'happy') {
      for (const x of [lx, rx]) {
        ctx.beginPath();
        ctx.arc(x, cy + 18, 50, Math.PI * 1.14, Math.PI * 1.86);
        ctx.stroke();
      }
      // Gentle happy smile
      ctx.beginPath();
      ctx.arc(W / 2 + ex * 0.6, cy + 72, 42, Math.PI * 0.18, Math.PI * 0.82);
      ctx.stroke();
    } else if (this.expression === 'love') {
      for (const x of [lx, rx]) {
        const s = 1 + Math.sin(elapsed * 6) * 0.08;
        ctx.save();
        ctx.translate(x, cy + 4);
        ctx.scale(s * 1.42, s * 1.42);
        ctx.beginPath();
        ctx.moveTo(0, 22);
        ctx.bezierCurveTo(-36, -6, -24, -36, 0, -14);
        ctx.bezierCurveTo(24, -36, 36, -6, 0, 22);
        ctx.fill();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(W / 2 + ex * 0.6, cy + 78, 36, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();
    } else if (this.expression === 'angry') {
      const intense = this.warningTimer > 0;
      const eyeW = intense ? 44 : 38;
      const eyeH = intense ? 34 : 30;
      for (const [idx, x] of [lx, rx].entries()) {
        ctx.beginPath();
        ctx.ellipse(x, cy + 10, eyeW, eyeH, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = intense ? 22 : 16;
        ctx.beginPath();
        ctx.moveTo(x - 56, cy - (idx === 0 ? (intense ? 58 : 48) : (intense ? 18 : 22)));
        ctx.lineTo(x + 56, cy - (idx === 0 ? (intense ? 18 : 22) : (intense ? 58 : 48)));
        ctx.stroke();
      }
      ctx.lineWidth = intense ? 18 : 16;
      if (intense) {
        // Exaggerated shouted mouth
        ctx.beginPath();
        ctx.roundRect(W / 2 - 52 + ex * 0.4, cy + 86, 104, 46, 18);
        ctx.stroke();
      } else {
        // Annoyed frown
        ctx.beginPath();
        ctx.arc(W / 2 + ex * 0.6, cy + 120, 38, Math.PI * 1.2, Math.PI * 1.8);
        ctx.stroke();
      }
    } else if (this.expression === 'sad') {
      for (const [idx, x] of [lx, rx].entries()) {
        ctx.beginPath();
        ctx.ellipse(x, cy + 16, 36, 28, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x - 46, cy - (idx === 0 ? 20 : 42));
        ctx.lineTo(x + 46, cy - (idx === 0 ? 42 : 20));
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(W / 2 + ex * 0.6, cy + 124, 34, Math.PI * 1.22, Math.PI * 1.78);
      ctx.stroke();
    } else if (this.expression === 'surprised' || this.expression === 'excited') {
      const r = this.expression === 'excited' ? 56 : 50;
      for (const x of [lx, rx]) {
        ctx.beginPath();
        ctx.arc(x, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, cy, this.expression === 'excited' ? 20 : 16, 0, Math.PI * 2);
        ctx.fill();
      }
      if (this.expression === 'surprised') {
        ctx.beginPath();
        ctx.ellipse(W / 2 + ex * 0.6, cy + 96, 18, 24, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(W / 2 + ex * 0.6, cy + 78, 44, Math.PI * 0.12, Math.PI * 0.88);
        ctx.stroke();
      }
    } else if (this.expression === 'curious' || this.expression === 'confused') {
      ctx.beginPath();
      ctx.arc(lx, cy, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(rx, cy - 10, 32, 0, Math.PI * 2);
      ctx.fill();
      if (this.expression === 'confused') {
        ctx.font = 'bold 52px monospace';
        ctx.fillText('?', 618, 132 + Math.sin(elapsed * 3) * 6);
        ctx.beginPath();
        ctx.moveTo(W / 2 - 34 + ex * 0.5, cy + 96);
        ctx.quadraticCurveTo(W / 2 + ex * 0.5, cy + 82, W / 2 + 34 + ex * 0.5, cy + 98);
        ctx.stroke();
      }
    } else {
      // Neutral expressive rounded eyes + calm micro-smile
      for (const x of [lx, rx]) {
        ctx.beginPath();
        ctx.roundRect(x - 34, cy - 46, 68, 92, 32);
        ctx.fill();
      }
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(W / 2 + ex * 0.6, cy + 76, 28, Math.PI * 0.22, Math.PI * 0.78);
      ctx.stroke();
    }

    ctx.restore();
    this.oledTex.needsUpdate = true;
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const m = reducedMotion ? 0.2 : 1.0;
    const nowMs = performance.now();
    const wallDt =
      this.lastWallMs > 0
        ? Math.min(0.5, Math.max(dt, (nowMs - this.lastWallMs) * 0.001))
        : dt;
    this.lastWallMs = nowMs;

    if (this.isActive && this.entranceProgress >= 0.88) {
      this.inactivityTimer += wallDt;
      if (this.inactivityTimer > 11 && !this.hasIdleKnocked && this.expression !== 'sleepy') {
        this.applyExpression('sleepy', true);
      } else if (
        this.inactivityTimer > 19.5 &&
        !this.hasIdleKnocked &&
        this.warningTimer === 0 &&
        this.pokeCount < 3
      ) {
        this.hasIdleKnocked = true;
        this.knockTimer = 0.72;
        this.bounceVel = 1.65;
        this.applyExpression('curious', true);
        this.showBubble('Still exploring? Drag the dial!');
        StudioAudio.playGlassTap();
      }
    }

    if (this.knockTimer > 0) {
      this.knockTimer = Math.max(0, this.knockTimer - wallDt);
    }
    if (this.diagnosticTimer > 0) {
      this.diagnosticTimer = Math.max(0, this.diagnosticTimer - wallDt);
    }

    if (this.pokeCooldownTimer > 0) {
      this.pokeCooldownTimer = Math.max(0, this.pokeCooldownTimer - wallDt);
    }

    if (this.warningTimer > 0) {
      this.warningTimer = Math.max(0, this.warningTimer - wallDt);
      if (this.warningTimer === 0) {
        this.pokeCooldownTimer = 0;
        this.applyExpression('neutral', true);
      }
    }

    if (this.wakeNodTimer > 0) {
      this.wakeNodTimer = Math.max(0, this.wakeNodTimer - wallDt);
    }

    if (this.pokeResetTimer > 0) {
      this.pokeResetTimer = Math.max(0, this.pokeResetTimer - wallDt);
      if (this.pokeResetTimer === 0) this.pokeCount = 0;
    }

    if (this.bubbleTimer > 0) {
      this.bubbleTimer = Math.max(0, this.bubbleTimer - wallDt);
      if (this.bubbleTimer === 0) this.onBubble?.(null);
    }

    if (this.torchChaseEnergy > 0) {
      this.torchChaseEnergy = Math.max(0, this.torchChaseEnergy - dt * 0.85);
    }
    if (this.torchChaseCooldown > 0) {
      this.torchChaseCooldown = Math.max(0, this.torchChaseCooldown - wallDt);
    }

    this.blinkTimer = elapsed % 4.2;

    // Smooth eye tracking + head follow (amplified playfully when chasing fast torch sweeps)
    const lerp = 1 - Math.exp(-7 * dt);
    const chaseLerp = Math.min(1, lerp * (1 + this.torchChaseEnergy * 0.55));
    this.eyeOffset.lerp(this.pointerTarget, chaseLerp);

    // Spring bounce on poke
    this.bounceVel += -28 * this.bounceY * dt;
    this.bounceVel *= Math.exp(-6 * dt);
    this.bounceY += this.bounceVel * dt;

    const idleBob = Math.sin(elapsed * 1.4 * m) * 0.025 * smoothstep(0.68, 1.0, this.entranceProgress);
    const micBob = this.micLevel > 0.05 && !reducedMotion ? this.micLevel * Math.abs(Math.sin(elapsed * 16)) * 0.045 : 0;
    this.robotRoot.position.y = Math.max(0, this.bounceY) + idleBob + micBob;
    if (this.knockTimer > 0 && !reducedMotion) {
      this.robotRoot.position.z = Math.sin((this.knockTimer / 0.72) * Math.PI) * 0.24;
    } else {
      this.robotRoot.position.z *= Math.exp(-8 * dt);
    }

    // Gentle wake-up nod when entrance crosses >= 0.88
    const scrubNod =
      this.entranceProgress >= 0.88
        ? Math.sin(((this.entranceProgress - 0.88) / 0.12) * Math.PI) * 0.12
        : 0;
    const impulseNod =
      this.wakeNodTimer > 0 && !reducedMotion
        ? Math.sin((this.wakeNodTimer / 0.65) * Math.PI) * 0.14
        : 0;
    const wakeNodPitch = Math.max(scrubNod, impulseNod);

    if (this.warningTimer > 0) {
      // Turn head squarely toward viewer during 5th-poke warning
      this.robotRoot.rotation.y += (0 - this.robotRoot.rotation.y) * Math.min(1, lerp * 1.8);
      this.robotRoot.rotation.x += (-0.06 - this.robotRoot.rotation.x) * Math.min(1, lerp * 1.8);
      this.robotRoot.rotation.z = Math.sin(elapsed * 22 * m) * 0.04;
    } else if (this.targetTrackActive) {
      const tx = Math.abs(this.pointerTarget.x) > 0.02 ? this.pointerTarget.x * 0.85 : Math.sin(elapsed * 1.1 * m) * 0.72;
      const ty = Math.abs(this.pointerTarget.y) > 0.02 ? this.pointerTarget.y * 0.45 + 0.92 : 0.95 + Math.cos(elapsed * 1.5 * m) * 0.24;
      this.calibrationOrbGroup.position.lerp(new THREE.Vector3(tx, ty, 1.52), Math.min(1, lerp * 1.4));
      this.calibrationOrbGroup.rotation.y = elapsed * 1.8 * m;
      this.calibrationOrbGroup.rotation.x = elapsed * 1.1 * m;
      const aimYaw = THREE.MathUtils.clamp(Math.atan2(this.calibrationOrbGroup.position.x, 1.52), -0.44, 0.44);
      const aimPitch = THREE.MathUtils.clamp((0.86 - this.calibrationOrbGroup.position.y) * 0.34, -0.24, 0.24);
      this.eyeOffset.lerp(new THREE.Vector2(aimYaw * 1.9, (0.92 - this.calibrationOrbGroup.position.y) * -2.2), Math.min(1, lerp * 1.5));
      this.robotRoot.rotation.y += (aimYaw - this.robotRoot.rotation.y) * Math.min(1, lerp * 1.45);
      this.robotRoot.rotation.x += (aimPitch - this.robotRoot.rotation.x) * Math.min(1, lerp * 1.45);
      this.robotRoot.rotation.z = Math.sin(elapsed * 1.2 * m) * 0.02;
    } else {
      this.robotRoot.rotation.y += (this.eyeOffset.x * 0.35 - this.robotRoot.rotation.y) * chaseLerp;
      this.robotRoot.rotation.x +=
        (-this.eyeOffset.y * 0.12 + wakeNodPitch - this.robotRoot.rotation.x) * chaseLerp;
      if (this.expression === 'angry' && this.pokeCount >= 4) {
        this.robotRoot.rotation.z = Math.sin(elapsed * 9 * m) * 0.06;
      } else if (this.expression === 'curious' || this.expression === 'confused') {
        this.robotRoot.rotation.z = -0.13;
      } else if (this.expression === 'excited' && this.pokeCount === 2) {
        this.robotRoot.rotation.z = 0.14;
      } else {
        this.robotRoot.rotation.z = Math.sin(elapsed * 0.8 * m) * 0.03;
      }
    }

    if (this.sensorSchematicsActive && !reducedMotion) {
      const ring = this.sensorFovGroup.children[1];
      if (ring) {
        const pulse = ((elapsed * 0.85) % 1);
        ring.position.z = 0.35 + pulse * 1.1;
        ring.scale.setScalar(0.55 + pulse * 1.35);
      }
    }

    if (this.onTelemetry) {
      const now = performance.now();
      if (now - this.lastTelemetryMs >= 110) {
        this.lastTelemetryMs = now;
        const sonarDist = this.targetTrackActive
          ? Math.round(
              Math.hypot(
                this.calibrationOrbGroup.position.x,
                this.calibrationOrbGroup.position.y - 0.82,
                this.calibrationOrbGroup.position.z - 0.5
              ) * 100
            )
          : Math.round(145 + Math.sin(elapsed * 1.4) * 6);
        this.onTelemetry({
          yawDeg: Math.round(THREE.MathUtils.radToDeg(this.robotRoot.rotation.y)),
          pitchDeg: Math.round(THREE.MathUtils.radToDeg(-this.robotRoot.rotation.x)),
          imuDeg: Number(THREE.MathUtils.radToDeg(this.robotRoot.rotation.z).toFixed(1)),
          sonarCm: sonarDist,
          tracking: this.targetTrackActive,
          sensorFov: this.sensorSchematicsActive,
        });
      }
    }

    this.drawOLED(elapsed);

    // Secondary damped ear spring follow-through on head tilt/bounce
    if (this.earStates.length > 0 && !reducedMotion) {
      const targetEarZ = -this.robotRoot.rotation.z * 0.55 - this.bounceVel * 0.032;
      const springAcc = (targetEarZ - this.earSpringZ) * 85 - this.earVelZ * 10;
      this.earVelZ += springAcc * dt;
      this.earSpringZ += this.earVelZ * dt;
      for (let i = 0; i < this.earStates.length; i++) {
        const es = this.earStates[i];
        es.mesh.rotation.z = es.baseRotZ + this.earSpringZ * (i % 2 === 0 ? 1 : -1);
      }
    }

    if (this.onBubblePosition) {
      this.robotRoot.updateWorldMatrix(true, false);
      this.camera.updateMatrixWorld();
      this.headAnchorObj.getWorldPosition(this.tmpHeadWorld);
      this.tmpHeadWorld.project(this.camera);
      const xPct = THREE.MathUtils.clamp((this.tmpHeadWorld.x * 0.5 + 0.5) * 100, 18, 82);
      const yPct = THREE.MathUtils.clamp((1 - (this.tmpHeadWorld.y * 0.5 + 0.5)) * 100 - 3.5, 5, 34);
      if (
        Math.abs(xPct - this.lastAnchorXPct) > 0.15 ||
        Math.abs(yPct - this.lastAnchorYPct) > 0.15
      ) {
        this.lastAnchorXPct = xPct;
        this.lastAnchorYPct = yPct;
        this.onBubblePosition({
          xPct,
          yPct,
          visible: this.entranceProgress >= 0.72,
        });
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.tracker.disposeAll();
  }
}
