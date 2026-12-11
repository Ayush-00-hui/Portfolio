import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type SteveState =
  | 'idle'
  | 'lookPointer'
  | 'walk'
  | 'run'
  | 'wave'
  | 'jump'
  | 'sit'
  | 'dance'
  | 'placeBlock'
  | 'breakBlock'
  | 'confused'
  | 'fallRecover'
  | 'pickaxe'
  | 'pointDown';

const SPEECH_LINES = [
  'Oh, hey.',
  'You found me.',
  'Keep scrolling.',
  "I have no idea what I'm doing.",
  "Wait, there's more.",
  'Back to building.',
];

interface BlockItem {
  x: number;
  y: number;
  z: number;
  color: number;
}

/**
 * Interactive Minecraft-inspired Block Builder Hero & World-Loading Intro.
 * Features a 14-state blended animation machine, procedural face, pickaxe,
 * miniature grassy voxel island, and speech bubble reactions.
 */
export class MinecraftSteveHero {
  public readonly group = new THREE.Group();

  private readonly islandMesh: THREE.InstancedMesh;
  private readonly islandBlocks: BlockItem[] = [];
  private readonly steveRoot = new THREE.Group();
  private torsoPivot: THREE.Object3D | null = null;
  private headPivot: THREE.Object3D | null = null;
  private armLPivot: THREE.Object3D | null = null;
  private armRPivot: THREE.Object3D | null = null;
  private legLPivot: THREE.Object3D | null = null;
  private legRPivot: THREE.Object3D | null = null;
  private pickaxeObj: THREE.Object3D | null = null;
  private faceTex: THREE.CanvasTexture | null = null;

  private readonly placedBlock: THREE.Mesh;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();

  private state: SteveState = 'wave';
  private stateTimer = 0;
  private inactivityTimer = 0;
  private clickCount = 0;
  private clickReset = 0;
  private introTime = 0;
  private readonly introDuration = 2.4;
  private introDone = false;

  private pointerTarget = new THREE.Vector2(0, 0);
  private pointerSmooth = new THREE.Vector2(0, 0);
  private onBubble?: (msg: string | null) => void;
  private bubbleTimer = 0;

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  constructor(reducedMotion: boolean, onBubble?: (msg: string | null) => void) {
    this.onBubble = onBubble;
    if (reducedMotion) {
      this.introTime = this.introDuration;
      this.introDone = true;
      this.state = 'idle';
    }

    // 1. Miniature Grassy Voxel Landscape (InstancedMesh)
    const bGeo = new THREE.BoxGeometry(0.46, 0.46, 0.46);
    const bMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });
    this.disposableGeos.push(bGeo);
    this.disposableMats.push(bMat);

    for (let x = -3; x <= 3; x++) {
      for (let z = -3; z <= 3; z++) {
        this.islandBlocks.push({ x, y: -1, z, color: 0x57534e });
        this.islandBlocks.push({ x, y: 0, z, color: x === 2 && z === 2 ? 0x38bdf8 : 0x3f8f3d });
      }
    }
    // Small Voxel Tree at (-2, 1, -2)
    this.islandBlocks.push({ x: -2, y: 1, z: -2, color: 0x6d4c41 });
    this.islandBlocks.push({ x: -2, y: 2, z: -2, color: 0x6d4c41 });
    for (let lx = -3; lx <= -1; lx++) {
      for (let lz = -3; lz <= -1; lz++) {
        this.islandBlocks.push({ x: lx, y: 3, z: lz, color: 0x227a34 });
      }
    }

    this.islandMesh = new THREE.InstancedMesh(bGeo, bMat, this.islandBlocks.length);
    this.islandMesh.position.y = -1.2;
    this.group.add(this.islandMesh);

    // Extra Placed Block prop
    const propGeo = new THREE.BoxGeometry(0.42, 0.42, 0.42);
    const propMat = new THREE.MeshStandardMaterial({ color: 0xd98a3c, roughness: 0.7 });
    this.disposableGeos.push(propGeo);
    this.disposableMats.push(propMat);
    this.placedBlock = new THREE.Mesh(propGeo, propMat);
    this.placedBlock.position.set(0.85, -0.75, 0.65);
    this.placedBlock.visible = false;
    this.group.add(this.placedBlock);

    // 2. Load Blender-modeled Block Character
    this.steveRoot.position.set(0, -0.95, 0.25);
    this.steveRoot.scale.setScalar(1.05);
    this.group.add(this.steveRoot);

    const loader = new GLTFLoader();
    loader.load('./models/steve_builder.glb', (gltf) => {
      gltf.scene.traverse((obj) => {
        if (obj.name === 'TorsoPivot') this.torsoPivot = obj;
        if (obj.name === 'HeadPivot') {
          this.headPivot = obj;
          this.attachFacePlane(obj);
        }
        if (obj.name === 'ArmLPivot') this.armLPivot = obj;
        if (obj.name === 'ArmRPivot') this.armRPivot = obj;
        if (obj.name === 'LegLPivot') this.legLPivot = obj;
        if (obj.name === 'LegRPivot') this.legRPivot = obj;
        if (obj.name === 'Pickaxe') {
          this.pickaxeObj = obj;
          this.pickaxeObj.visible = false;
        }
      });
      this.steveRoot.add(gltf.scene);
    this.steveRoot.add(gltf.scene);
    });
  }

  private attachFacePlane(headPivot: THREE.Object3D): void {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 64, 64);
      // Eyes (white sclera + deep blue-brown pupils)
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(10, 26, 14, 10);
      ctx.fillRect(40, 26, 14, 10);
      ctx.fillStyle = '#2b3a67';
      ctx.fillRect(16, 26, 8, 10);
      ctx.fillRect(40, 26, 8, 10);
      // Nose & friendly smile
      ctx.fillStyle = '#9c6b4e';
      ctx.fillRect(28, 36, 8, 6);
      ctx.fillStyle = '#5c3422';
      ctx.fillRect(22, 46, 20, 5);
    }
    this.faceTex = new THREE.CanvasTexture(c);
    this.faceTex.magFilter = THREE.NearestFilter;
    this.faceTex.colorSpace = THREE.SRGBColorSpace;

    const geo = new THREE.PlaneGeometry(0.46, 0.46);
    const mat = new THREE.MeshBasicMaterial({ map: this.faceTex, transparent: true });
    this.disposableGeos.push(geo);
    this.disposableMats.push(mat);

    // Blender -Y is front (+Z after export? Let's place at +0.252 on Z in local HeadPivot space)
    const face = new THREE.Mesh(geo, mat);
    face.position.set(0, 0.24, 0.248);
    headPivot.add(face);
  }

  public skipIntro(): void {
    this.introTime = this.introDuration;
    this.introDone = true;
    this.setState('idle');
  }

  public isIntroComplete(): boolean {
    return this.introDone;
  }

  public setPointer(nx: number, ny: number): void {
    this.pointerTarget.set(nx, ny);
    this.inactivityTimer = 0;
    if (this.state === 'sit') {
      this.setState('lookPointer');
    }
  }

  public onScrollStart(): void {
    if (this.introDone && this.state !== 'pointDown') {
      this.setState('pointDown');
      this.say('Keep scrolling.');
    }
  }

  public poke(): SteveState {
    this.inactivityTimer = 0;
    this.clickCount++;
    this.clickReset = 4.0;

    if (this.clickCount >= 4) {
      this.setState('confused');
      this.say('Okay, back to building.');
      this.clickCount = 0;
    } else if (this.clickCount === 3) {
      this.setState('fallRecover');
      this.say("I have no idea what I'm doing.");
    } else if (this.clickCount === 2) {
      this.setState('dance');
      this.say("Wait, there's more.");
    } else {
      this.setState('jump');
      this.say('Oh, hey.');
    }
    return this.state;
  }

  public setState(next: SteveState): void {
    this.state = next;
    this.stateTimer = 0;
    if (this.pickaxeObj) {
      this.pickaxeObj.visible = next === 'pickaxe' || next === 'breakBlock';
    }
    this.placedBlock.visible = next === 'placeBlock';
  }

  private say(msg: string): void {
    this.bubbleTimer = 2.8;
    this.onBubble?.(msg);
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const m = reducedMotion ? 0.2 : 1.0;

    if (!this.introDone) {
      this.introTime = Math.min(this.introDuration, this.introTime + dt);
      if (this.introTime >= this.introDuration) {
        this.introDone = true;
        this.setState('wave');
        this.say('You found me.');
      }
    }

    // Shot 01-02: Rapid Block World Assembly
    const worldP = Math.min(1, this.introTime / 1.3);
    for (let i = 0; i < this.islandBlocks.length; i++) {
      const b = this.islandBlocks[i];
      const delay = (i % 14) * 0.03;
      const t = Math.max(0, Math.min(1, (worldP - delay) / 0.6));
      const ease = 1 - Math.pow(1 - t, 3);
      this.dummy.position.set(b.x * 0.47, b.y * 0.47 + (1 - ease) * 3.5, b.z * 0.47);
      this.dummy.scale.setScalar(Math.max(0.01, ease));
      this.dummy.updateMatrix();
      this.islandMesh.setMatrixAt(i, this.dummy.matrix);
      this.color.setHex(b.color);
      this.islandMesh.setColorAt(i, this.color);
    }
    this.islandMesh.instanceMatrix.needsUpdate = true;
    if (this.islandMesh.instanceColor) this.islandMesh.instanceColor.needsUpdate = true;

    // Timers
    this.stateTimer += dt;
    this.inactivityTimer += dt;
    if (this.clickReset > 0) {
      this.clickReset = Math.max(0, this.clickReset - dt);
      if (this.clickReset === 0) this.clickCount = 0;
    }
    if (this.bubbleTimer > 0) {
      this.bubbleTimer = Math.max(0, this.bubbleTimer - dt);
      if (this.bubbleTimer === 0) this.onBubble?.(null);
    }

    // Controlled random idle variety
    if (this.introDone && this.stateTimer > 4.2) {
      if (this.inactivityTimer > 9) {
        this.setState('sit');
      } else {
        const pool: SteveState[] = ['idle', 'lookPointer', 'walk', 'pickaxe', 'placeBlock', 'wave', 'confused'];
        const pick = pool[Math.floor((elapsed * 7) % pool.length)];
        this.setState(pick);
        if (Math.random() < 0.25) {
          this.say(SPEECH_LINES[Math.floor(Math.random() * SPEECH_LINES.length)]);
        }
      }
    }

    // Smooth pointer tracking
    const lerp = 1 - Math.exp(-7 * dt);
    this.pointerSmooth.lerp(this.pointerTarget, lerp);

    // Character Drop-In during Shot 02
    const dropT = Math.max(0, Math.min(1, (this.introTime - 0.8) / 0.7));
    const dropY = (1 - Math.pow(dropT, 2)) * 4.5;

    // Joint Animation State Machine
    let hipY = -0.95 + dropY;
    let torsoRotX = 0;
    let headRotY = this.pointerSmooth.x * 0.45;
    let headRotX = -this.pointerSmooth.y * 0.25;
    let armLRotX = 0;
    let armRRotX = 0;
    let armRRotZ = 0;
    let legLRotX = 0;
    let legRRotX = 0;
    let rootX = 0;

    const s = this.state;
    const t = elapsed * m;

    if (s === 'wave') {
      armRRotX = -2.4 + Math.sin(t * 9) * 0.35;
      armRRotZ = 0.25;
    } else if (s === 'jump') {
      hipY += Math.abs(Math.sin(t * 7)) * 0.55;
      armLRotX = -1.6;
      armRRotX = -1.6;
    } else if (s === 'walk' || s === 'run') {
      const freq = s === 'run' ? 11 : 6;
      const amp = s === 'run' ? 0.85 : 0.45;
      legLRotX = Math.sin(t * freq) * amp;
      legRRotX = -Math.sin(t * freq) * amp;
      armLRotX = -Math.sin(t * freq) * amp * 0.8;
      armRRotX = Math.sin(t * freq) * amp * 0.8;
      rootX = Math.sin(t * 1.4) * 0.45;
    } else if (s === 'sit') {
      hipY -= 0.35;
      legLRotX = -1.35;
      legRRotX = -1.35;
      armLRotX = -0.3;
      armRRotX = -0.3;
    } else if (s === 'dance') {
      hipY += Math.abs(Math.sin(t * 8)) * 0.22;
      armLRotX = Math.sin(t * 8) * 1.1;
      armRRotX = -Math.sin(t * 8) * 1.1;
      torsoRotX = Math.sin(t * 4) * 0.15;
    } else if (s === 'pickaxe' || s === 'breakBlock') {
      armRRotX = -1.1 + Math.sin(t * 8) * 0.85;
      torsoRotX = 0.18;
    } else if (s === 'placeBlock') {
      armRRotX = -0.95;
      torsoRotX = 0.12;
    } else if (s === 'confused') {
      headRotY = Math.sin(t * 5) * 0.55;
      armLRotX = -0.6;
    } else if (s === 'fallRecover') {
      torsoRotX = Math.sin(Math.min(Math.PI, this.stateTimer * 2.5)) * 0.9;
    } else if (s === 'pointDown') {
      armRRotX = -0.65;
      headRotX = 0.35;
    }

    this.steveRoot.position.set(rootX, hipY, 0.25);
    if (this.torsoPivot) this.torsoPivot.rotation.x += (torsoRotX - this.torsoPivot.rotation.x) * lerp;
    if (this.headPivot) {
      this.headPivot.rotation.y += (headRotY - this.headPivot.rotation.y) * lerp;
      this.headPivot.rotation.x += (headRotX - this.headPivot.rotation.x) * lerp;
    }
    if (this.armLPivot) this.armLPivot.rotation.x += (armLRotX - this.armLPivot.rotation.x) * lerp;
    if (this.armRPivot) {
      this.armRPivot.rotation.x += (armRRotX - this.armRPivot.rotation.x) * lerp;
      this.armRPivot.rotation.z += (armRRotZ - this.armRPivot.rotation.z) * lerp;
    }
    if (this.legLPivot) this.legLPivot.rotation.x += (legLRotX - this.legLPivot.rotation.x) * lerp;
    if (this.legRPivot) this.legRPivot.rotation.x += (legRRotX - this.legRPivot.rotation.x) * lerp;
  }

  public dispose(): void {
    this.faceTex?.dispose();
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
  }
}
