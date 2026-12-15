import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ResourceTracker } from '../core/ResourceTracker';
import { StudioAudio } from '../../audio/StudioAudio';
import type { GraphicsQuality } from '../core/SharedRenderer';
import type { SectionViewportScene, StageId, ViewportContext } from '../core/types';

const MORSE_DICT: Record<string, string> = {
  '.-': 'A', '-...': 'B', '-.-.': 'C', '-..': 'D', '.': 'E',
  '..-.': 'F', '--.': 'G', '....': 'H', '..': 'I', '.---': 'J',
  '-.-': 'K', '.-..': 'L', '--': 'M', '-.': 'N', '---': 'O',
  '.--.': 'P', '--.-': 'Q', '.-.': 'R', '...': 'S', '-': 'T',
  '..-': 'U', '...-': 'V', '.--': 'W', '-..-': 'X', '-.--': 'Y',
  '--..': 'Z', '-----': '0', '.----': '1', '..---': '2', '...--': '3',
  '....-': '4', '.....': '5', '-....': '6', '--...': '7', '---..': '8',
  '----.': '9',
};

export type TransmissionMode = 'hire' | 'collab' | 'hello';
export type TerminalPhysicalAction = 'mail' | 'copy' | 'vcard' | 'return';

export interface TerminalHoverInfo {
  controlId: string;
  label: string;
  xPct: number;
  yPct: number;
}

const MODE_META: Record<
  TransmissionMode,
  { index: number; tag: string; heading: string; line2: string; angle: number }
> = {
  hire: {
    index: 0,
    tag: '01 / HIRE ME',
    heading: 'AI/ML & SOFTWARE ROLES',
    line2: 'PYTHON · TS · ML SYSTEMS',
    angle: -0.58,
  },
  collab: {
    index: 1,
    tag: '02 / COLLABORATE',
    heading: 'RESEARCH & EXPERIMENTS',
    line2: 'SYSTEMS · 3D · APPLIED ML',
    angle: 0.0,
  },
  hello: {
    index: 2,
    tag: '03 / SAY HELLO',
    heading: 'GENERAL TRANSMISSION',
    line2: 'DELHI, IN · OPEN CHANNEL',
    angle: 0.58,
  },
};

/**
 * Interactive 3D Communication Terminal stage ("THE FINAL TRANSMISSION") for `#contact`.
 * Renders lazily inside `#transmission-viewport` via SharedRenderer.
 */
export class FinalTransmissionScene implements SectionViewportScene {
  public readonly id: StageId = 'contact';
  public readonly scene = new THREE.Scene();
  public readonly camera = new THREE.PerspectiveCamera(34, 1.32, 0.1, 30);
  public readonly clearAlpha = 0;

  private readonly tracker = new ResourceTracker();
  private readonly loader = new GLTFLoader();
  private readonly terminalRoot = new THREE.Group();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2(0, 0);
  private readonly interactiveTargets: { mesh: THREE.Object3D; id: string; label: string }[] = [];
  private readonly tmpWorld = new THREE.Vector3();
  private readonly tmpVec = new THREE.Vector3();

  // Dynamic OLED display canvas
  private readonly screenCanvas: HTMLCanvasElement;
  private readonly screenCtx: CanvasRenderingContext2D | null;
  private readonly screenTex: THREE.CanvasTexture;
  private screenMat!: THREE.MeshBasicMaterial;

  // Named rigged sub-parts loaded from GLB
  private dialObj: THREE.Object3D | null = null;
  private readonly switches: THREE.Object3D[] = [];
  private readonly switchAngles = [0, 0, 0];
  private readonly buttons = new Map<
    TerminalPhysicalAction,
    { obj: THREE.Object3D; baseZ: number; press: number }
  >();
  private flapObj: THREE.Object3D | null = null;
  private sealObj: THREE.Object3D | null = null;
  private ledMat: THREE.MeshStandardMaterial | null = null;
  private dialBaseZ = 0;
  private flapBaseRotX = 0;
  private sealBaseY = 0;

  private torchSpot!: THREE.SpotLight;
  private torchTargetObj = new THREE.Object3D();
  private keyLight!: THREE.DirectionalLight;
  private torchFloorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.42);
  private torchWorldTarget = new THREE.Vector3(0, 0.48, 0.25);

  private aspect = 1.32;
  private envIntensity = 1.02;
  private mode: TransmissionMode = 'hire';
  private pointerInside = false;
  private hoveredId: string | null = null;
  private entrancePlayed = false;
  private entranceProgress = 1;
  private capsuleTimer = 0;
  private statusFlashText: string | null = null;
  private statusFlashTimer = 0;
  private farewellStandby = false;
  private morseBuffer = '';
  private morseDecoded = '';
  private morseCommitTimer = 0;
  private morseResetTimer = 0;
  private morsePulse = 0;
  private morseDemoQueue: string[] = [];
  private morseDemoStepTimer = 0;
  private farewellPulse = 0;
  private liveDraftName = '';
  private liveDraftSubject = '';
  private loaded = false;
  private modelRequested = false;
  private disposed = false;

  private onModeChange?: (mode: TransmissionMode) => void;
  private onPhysicalAction?: (action: TerminalPhysicalAction) => void;
  private onHoverChange?: (hover: TerminalHoverInfo | null) => void;

  constructor(options?: {
    onModeChange?: (mode: TransmissionMode) => void;
    onPhysicalAction?: (action: TerminalPhysicalAction) => void;
    onHoverChange?: (hover: TerminalHoverInfo | null) => void;
  }) {
    this.onModeChange = options?.onModeChange;
    this.onPhysicalAction = options?.onPhysicalAction;
    this.onHoverChange = options?.onHoverChange;

    this.scene.add(this.terminalRoot);

    this.screenCanvas = document.createElement('canvas');
    this.screenCanvas.width = 1024;
    this.screenCanvas.height = 448;
    this.screenCtx = this.screenCanvas.getContext('2d');
    this.screenTex = this.tracker.trackTexture(new THREE.CanvasTexture(this.screenCanvas));
    this.screenTex.flipY = false;
    this.screenTex.colorSpace = THREE.SRGBColorSpace;
    this.screenTex.anisotropy = 8;
    this.screenMat = this.tracker.trackMaterial(
      new THREE.MeshBasicMaterial({ map: this.screenTex })
    );

    this.setupLighting();
    this.redrawScreen(0);
    this.updateCameraForAspect();
  }

  public init(ctx: ViewportContext): void {
    this.scene.environment = ctx.envTexture;
    if (!this.modelRequested) {
      this.modelRequested = true;
      this.loadModel();
    }
  }

  public setActive(active: boolean): void {
    if (active && !this.modelRequested) {
      this.modelRequested = true;
      this.loadModel();
    }
    if (active && !this.entrancePlayed) {
      this.triggerEntrance();
    }
    if (!active) {
      this.pointerInside = false;
      if (this.hoveredId) {
        this.hoveredId = null;
        this.onHoverChange?.(null);
      }
    }
  }

  public applyQuality(tier: Exclude<GraphicsQuality, 'auto'>): void {
    this.envIntensity = tier === 'low' ? 0.78 : tier === 'medium' ? 0.94 : 1.06;
    this.keyLight.castShadow = tier !== 'low';
    this.terminalRoot.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        obj.material.envMapIntensity = this.envIntensity;
      }
    });
  }

  public resize(_w: number, _h: number, _dpr: number, aspect: number): void {
    this.aspect = Math.max(0.65, aspect || 1.32);
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
    this.updateCameraForAspect();
  }

  private updateCameraForAspect(): void {
    const narrow = this.aspect < 1.25 ? 1.25 / Math.max(0.75, this.aspect) : 1.0;
    this.camera.position.set(1.06 * narrow, 1.84 * narrow, 3.42 * narrow);
    this.camera.lookAt(0.02, 0.56, 0.04);
  }

  public setPointer(nx: number, ny: number): void {
    this.pointerNdc.set(nx, ny);
    this.pointerInside = Math.abs(nx) <= 1.05 && Math.abs(ny) <= 1.05;
  }

  public triggerEntrance(): void {
    if (this.entrancePlayed) return;
    this.entrancePlayed = true;
    this.entranceProgress = 0;
  }

  public setMode(mode: TransmissionMode): void {
    if (this.mode === mode && !this.farewellStandby) return;
    this.mode = mode;
    this.farewellStandby = false;
    this.statusFlashText = null;
    this.statusFlashTimer = 0;
    this.redrawScreen(0);
  }

  public triggerCopyConfirm(): void {
    this.farewellStandby = false;
    this.pressButton('copy');
    this.capsuleTimer = 0.85;
    this.statusFlashText = 'ACK // READY · COPIED EMAIL';
    this.statusFlashTimer = 2.0;
    this.redrawScreen(0);
  }

  public triggerDraftSequence(): void {
    this.farewellStandby = false;
    this.pressButton('mail');
    this.capsuleTimer = 1.25;
    this.statusFlashText = 'ACK // TRANSMIT OPENED';
    this.statusFlashTimer = 2.4;
    this.redrawScreen(0);
  }

  public triggerVCardConfirm(): void {
    this.farewellStandby = false;
    this.pressButton('vcard');
    this.capsuleTimer = 0.72;
    this.statusFlashText = 'ACK // EXPORTED Ayush_Arya.vcf';
    this.statusFlashTimer = 2.1;
    this.redrawScreen(0);
  }

  public setDraftEcho(name: string, subject: string): void {
    const cleanName = name.trim().slice(0, 22).toUpperCase();
    const cleanSub = subject.trim().slice(0, 34).toUpperCase();
    if (cleanName === this.liveDraftName && cleanSub === this.liveDraftSubject) return;
    this.liveDraftName = cleanName;
    this.liveDraftSubject = cleanSub;
    this.farewellStandby = false;
    this.redrawScreen(0);
  }

  public pulseDraftMorse(text: string): void {
    const clean = text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
    if (!clean) {
      this.transmitMorse('demo');
      return;
    }
    const queue: string[] = [];
    for (const ch of clean) {
      const entry = Object.entries(MORSE_DICT).find(([, letter]) => letter === ch);
      if (entry) {
        for (const sym of entry[0]) queue.push(sym);
        queue.push(' ');
      }
    }
    if (queue.length > 0) {
      this.morseBuffer = '';
      this.morseDecoded = '';
      this.morseDemoQueue = queue;
      this.morseDemoStepTimer = 0.02;
    }
  }

  public setFarewellStandby(enabled: boolean): void {
    if (this.farewellStandby === enabled) return;
    this.farewellStandby = enabled;
    if (enabled) {
      this.farewellPulse = 1.0;
    }
    this.redrawScreen(0);
  }

  public transmitMorse(symbol: '.' | '-' | 'demo'): void {
    if (symbol === 'demo') {
      this.morseBuffer = '';
      this.morseDecoded = '';
      this.morseDemoQueue = ['.', '.', '.', '.', ' ', '.', '.'];
      this.morseDemoStepTimer = 0.02;
      return;
    }
    this.farewellStandby = false;
    this.morsePulse = symbol === '-' ? 1.0 : 0.65;
    this.morseBuffer = (this.morseBuffer + symbol).slice(0, 6);
    this.morseCommitTimer = 0.78;
    this.morseResetTimer = 7.5;
    StudioAudio.playMorseTone(symbol === '-');
    this.redrawScreen(0);
  }

  private pressButton(action: TerminalPhysicalAction): void {
    const entry = this.buttons.get(action);
    if (entry) entry.press = 1.0;
  }

  public checkHover(nx: number, ny: number): TerminalHoverInfo | null {
    this.pointerNdc.set(nx, ny);
    this.pointerInside = Math.abs(nx) <= 1 && Math.abs(ny) <= 1;
    if (!this.pointerInside || !this.loaded) {
      if (this.hoveredId !== null) {
        this.hoveredId = null;
        this.onHoverChange?.(null);
      }
      return null;
    }

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const meshes = this.interactiveTargets.map((t) => t.mesh);
    const hits = this.raycaster.intersectObjects(meshes, true);
    if (hits.length > 0) {
      const hitObj = hits[0].object;
      const target = this.findInteractiveParent(hitObj);
      if (target) {
        this.hoveredId = target.id;
        target.mesh.getWorldPosition(this.tmpWorld);
        this.tmpWorld.y += 0.16;
        this.tmpWorld.project(this.camera);
        const info: TerminalHoverInfo = {
          controlId: target.id,
          label: target.label,
          xPct: Math.max(12, Math.min(88, (this.tmpWorld.x * 0.5 + 0.5) * 100)),
          yPct: Math.max(14, Math.min(84, (-this.tmpWorld.y * 0.5 + 0.5) * 100)),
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
    if (!this.loaded) return null;
    this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const meshes = this.interactiveTargets.map((t) => t.mesh);
    const hits = this.raycaster.intersectObjects(meshes, true);
    if (hits.length === 0) return null;

    const target = this.findInteractiveParent(hits[0].object);
    if (!target) return null;

    if (target.id === 'switch-hire') {
      this.setMode('hire');
      this.onModeChange?.('hire');
    } else if (target.id === 'switch-collab') {
      this.setMode('collab');
      this.onModeChange?.('collab');
    } else if (target.id === 'switch-hello') {
      this.setMode('hello');
      this.onModeChange?.('hello');
    } else if (target.id === 'rotary-dial') {
      const order: TransmissionMode[] = ['hire', 'collab', 'hello'];
      const next = order[(order.indexOf(this.mode) + 1) % order.length];
      this.setMode(next);
      this.onModeChange?.(next);
    } else if (target.id === 'btn-mail' || target.id === 'capsule') {
      this.triggerDraftSequence();
      this.onPhysicalAction?.('mail');
    } else if (target.id === 'btn-copy') {
      this.onPhysicalAction?.('copy');
    } else if (target.id === 'btn-vcard') {
      this.onPhysicalAction?.('vcard');
    } else if (target.id === 'btn-return') {
      this.pressButton('return');
      this.onPhysicalAction?.('return');
    }
    return target.id;
  }

  private findInteractiveParent(obj: THREE.Object3D): { mesh: THREE.Object3D; id: string; label: string } | null {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      const found = this.interactiveTargets.find((t) => t.mesh === cur);
      if (found) return found;
      cur = cur.parent;
    }
    return null;
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xb6c4d8, 0x15171e, 0.96);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xfff0da, 2.2);
    this.keyLight.position.set(3.8, 5.8, 4.6);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 0.8;
    this.keyLight.shadow.camera.far = 16;
    this.keyLight.shadow.camera.left = -3.2;
    this.keyLight.shadow.camera.right = 3.2;
    this.keyLight.shadow.camera.top = 3.2;
    this.keyLight.shadow.camera.bottom = -3.2;
    this.keyLight.shadow.bias = -0.0006;
    this.keyLight.shadow.normalBias = 0.024;
    this.scene.add(this.keyLight);

    const rim = new THREE.DirectionalLight(0x96b4dc, 1.15);
    rim.position.set(-4.2, 3.6, -3.8);
    this.scene.add(rim);

    this.torchSpot = new THREE.SpotLight(0xd9aa6e, 2.8, 9.5, Math.PI * 0.22, 0.72, 1.3);
    this.torchSpot.position.set(0.5, 3.2, 2.8);
    this.torchSpot.target = this.torchTargetObj;
    this.scene.add(this.torchSpot);
    this.scene.add(this.torchTargetObj);
  }

  private loadModel(): void {
    this.loader.load(
      './models/transmission_terminal.glb',
      (gltf) => {
        if (this.disposed) {
          this.disposeObject(gltf.scene);
          return;
        }
        const model = gltf.scene;
        this.tracker.trackObject(model);

        const switchIndices: THREE.Object3D[] = [];
        model.traverse((obj) => {
          const name = obj.name || '';
          if (obj instanceof THREE.Mesh) {
            const isPlinth = name.startsWith('Term_Plinth');
            obj.castShadow = !isPlinth;
            obj.receiveShadow = isPlinth;

            if (name === 'Term_ScreenPlate') {
              obj.material = this.screenMat;
            } else {
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const m of mats) {
                if (m instanceof THREE.MeshStandardMaterial) {
                  m.envMapIntensity = this.envIntensity;
                  const isDeck = m.name.includes('DeckFace');
                  if (m.map) {
                    m.map.anisotropy = 8;
                    m.map.minFilter = THREE.LinearMipmapLinearFilter;
                    m.map.magFilter = THREE.LinearFilter;
                    m.map.needsUpdate = true;
                  }
                  if (!isDeck && m.normalMap) {
                    m.normalMap = null;
                    m.normalScale.set(0, 0);
                  }
                  if (name === 'Term_StatusLED' || m.name.includes('StatusLED')) {
                    this.ledMat = m;
                  }
                  m.needsUpdate = true;
                }
              }
            }
          }

          if (name === 'Term_RotaryDial') {
            this.dialObj = obj;
            this.dialBaseZ = obj.rotation.z;
            this.interactiveTargets.push({ mesh: obj, id: 'rotary-dial', label: 'Rotary Dial — Cycle Mode' });
          } else if (name === 'Term_Switch_0') {
            switchIndices[0] = obj;
            this.interactiveTargets.push({ mesh: obj, id: 'switch-hire', label: '01 · Hire Me' });
          } else if (name === 'Term_Switch_1') {
            switchIndices[1] = obj;
            this.interactiveTargets.push({ mesh: obj, id: 'switch-collab', label: '02 · Collaborate' });
          } else if (name === 'Term_Switch_2') {
            switchIndices[2] = obj;
            this.interactiveTargets.push({ mesh: obj, id: 'switch-hello', label: '03 · Say Hello' });
          } else if (name === 'Term_Btn_Mail') {
            this.buttons.set('mail', { obj, baseZ: obj.position.z, press: 0 });
            this.interactiveTargets.push({ mesh: obj, id: 'btn-mail', label: 'Open Email Draft' });
          } else if (name === 'Term_Btn_Copy') {
            this.buttons.set('copy', { obj, baseZ: obj.position.z, press: 0 });
            this.interactiveTargets.push({ mesh: obj, id: 'btn-copy', label: 'Copy Email Address' });
          } else if (name === 'Term_Btn_VCard') {
            this.buttons.set('vcard', { obj, baseZ: obj.position.z, press: 0 });
            this.interactiveTargets.push({ mesh: obj, id: 'btn-vcard', label: 'Save vCard (.vcf)' });
          } else if (name === 'Term_Btn_Return') {
            this.buttons.set('return', { obj, baseZ: obj.position.z, press: 0 });
            this.interactiveTargets.push({ mesh: obj, id: 'btn-return', label: 'Return to Studio ↑' });
          } else if (name === 'Term_EnvelopeFlap') {
            this.flapObj = obj;
            this.flapBaseRotX = obj.rotation.x;
          } else if (name === 'Term_EnvelopeSeal') {
            this.sealObj = obj;
            this.sealBaseY = obj.position.y;
          } else if (name === 'Term_CapsuleCradle') {
            this.interactiveTargets.push({ mesh: obj, id: 'capsule', label: 'Message Capsule — Open Draft' });
          }
        });

        for (let i = 0; i < 3; i++) {
          if (switchIndices[i]) this.switches[i] = switchIndices[i];
        }

        // Seat cleanly on local Y=0 centered slightly right-balanced
        const box = new THREE.Box3().setFromObject(model);
        if (isFinite(box.min.y)) {
          model.position.y -= box.min.y;
        }
        this.terminalRoot.add(model);
        this.loaded = true;
      },
      undefined,
      () => {
        if (!this.disposed) this.loaded = false;
      }
    );
  }

  private redrawScreen(pulse: number): void {
    const ctx = this.screenCtx;
    if (!ctx) return;

    const w = this.screenCanvas.width;
    const h = this.screenCanvas.height;

    ctx.fillStyle = '#070a09';
    ctx.fillRect(0, 0, w, h);

    // Restrained recessed frame & subtle gridlines at 1024x448 crispness
    ctx.strokeStyle = 'rgba(181, 155, 117, 0.36)';
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, w - 40, h - 40);

    // Header telemetry bar
    ctx.fillStyle = 'rgba(74, 222, 128, 0.9)';
    ctx.beginPath();
    ctx.arc(62, 68, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '600 32px monospace';
    ctx.fillStyle = '#c49a62';
    ctx.fillText(
      this.farewellStandby ? 'STANDBY // END OF EXHIBITION' : 'FINAL TRANSMISSION // READY',
      94,
      78
    );

    ctx.strokeStyle = 'rgba(232, 230, 224, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(48, 114);
    ctx.lineTo(w - 48, 114);
    ctx.stroke();

    if (this.statusFlashText) {
      ctx.font = '700 42px monospace';
      ctx.fillStyle = '#4ade80';
      ctx.fillText(`> ${this.statusFlashText}`, 52, 236);
      ctx.font = '500 28px monospace';
      ctx.fillStyle = '#a4a6aa';
      ctx.fillText('LOCAL ACTION VERIFIED · ZERO EXTERNAL STORAGE', 52, 324);
    } else if (this.morseBuffer || this.morseDecoded) {
      ctx.font = '600 28px monospace';
      ctx.fillStyle = '#4ade80';
      ctx.fillText('> CW MORSE DECODER // LIVE', 52, 176);

      ctx.font = '700 54px monospace';
      ctx.fillStyle = '#edeae2';
      ctx.fillText(`${this.morseDecoded || '_'}${this.morseBuffer ? '' : '_'}`, 52, 258);

      ctx.font = '600 32px monospace';
      ctx.fillStyle = '#c49a62';
      const prettySig = this.morseBuffer.replace(/\./g, '· ').replace(/-/g, '— ');
      ctx.fillText(`KEY: ${prettySig || 'PAUSE'}`, 52, 330);

      ctx.font = '500 22px monospace';
      ctx.fillStyle = '#858990';
      ctx.fillText('PRESS . / - OR HOLD MORSE KEY', 52, 386);
    } else if (this.liveDraftName || this.liveDraftSubject) {
      ctx.font = '600 28px monospace';
      ctx.fillStyle = '#4ade80';
      ctx.fillText(`> BUFFERING // ${this.liveDraftName || 'COMPOSER'}`, 52, 186);

      ctx.font = '700 42px monospace';
      ctx.fillStyle = '#edeae2';
      ctx.fillText(this.liveDraftSubject || 'SIGNAL READY', 52, 266);

      ctx.font = '500 26px monospace';
      ctx.fillStyle = '#c49a62';
      ctx.fillText('ANTENNA CARRIER LOCKED · READY FOR TRANSMIT', 52, 344);
    } else if (this.farewellStandby) {
      ctx.font = '700 52px monospace';
      ctx.fillStyle = '#edeae2';
      ctx.fillText('THANKS FOR EXPLORING.', 52, 238);
      ctx.font = '500 28px monospace';
      ctx.fillStyle = `rgba(196, 154, 98, ${(0.78 + pulse * 0.2).toFixed(2)})`;
      ctx.fillText('SELECT ANY MODE ABOVE TO TRANSMIT', 52, 332);
    } else {
      const m = MODE_META[this.mode];
      ctx.font = '600 30px monospace';
      ctx.fillStyle = '#86efac';
      ctx.fillText(`> MODE ${m.tag}`, 52, 186);

      ctx.font = '700 48px monospace';
      ctx.fillStyle = '#edeae2';
      ctx.fillText(m.heading, 52, 266);

      ctx.font = '500 28px monospace';
      ctx.fillStyle = '#c49a62';
      ctx.fillText(m.line2, 52, 344);
    }

    this.screenTex.needsUpdate = true;
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const damp = reducedMotion ? 1.0 : 1 - Math.exp(-8.5 * dt);

    // Entrance settle (only plays once cleanly)
    if (this.entranceProgress < 1) {
      this.entranceProgress = reducedMotion
        ? 1
        : Math.min(1, this.entranceProgress + dt * 1.35);
      const ease = 1 - Math.pow(1 - this.entranceProgress, 3);
      this.terminalRoot.position.y = (1 - ease) * -0.18;
      this.terminalRoot.rotation.x = (1 - ease) * 0.08;
    } else {
      this.terminalRoot.position.y = 0;
      this.terminalRoot.rotation.x = 0;
    }

    // Restrained pointer parallax
    if (this.pointerInside && !reducedMotion) {
      const goalYaw = this.pointerNdc.x * 0.075 - 0.14;
      this.terminalRoot.rotation.y += (goalYaw - this.terminalRoot.rotation.y) * damp * 0.7;
    } else {
      this.terminalRoot.rotation.y += (-0.14 - this.terminalRoot.rotation.y) * damp * 0.5;
    }

    // Rotary dial + active switch animations
    const activeMeta = MODE_META[this.mode];
    if (this.dialObj) {
      const targetAngle = this.dialBaseZ + activeMeta.angle;
      this.dialObj.rotation.z += (targetAngle - this.dialObj.rotation.z) * damp;
    }
    for (let i = 0; i < 3; i++) {
      const sw = this.switches[i];
      if (!sw) continue;
      const target = i === activeMeta.index ? 0.42 : -0.22;
      this.switchAngles[i] += (target - this.switchAngles[i]) * damp;
      sw.rotation.x = this.switchAngles[i];
    }

    // Physical push-button depression perpendicular into deck normal (-Z in deck space)
    for (const btn of this.buttons.values()) {
      if (btn.press > 0.001) {
        btn.press = reducedMotion ? 0 : Math.max(0, btn.press - dt * 4.5);
        const depth = Math.sin(btn.press * Math.PI) * 0.022;
        btn.obj.position.z = btn.baseZ - depth;
      } else {
        btn.obj.position.z = btn.baseZ;
      }
    }

    // Mechanical envelope capsule snap sequence on Open Email Draft + CW Morse tap pulse
    if (this.morsePulse > 0) {
      this.morsePulse = reducedMotion ? 0 : Math.max(0, this.morsePulse - dt * 5.0);
    }
    if (this.morseDemoQueue.length > 0) {
      this.morseDemoStepTimer -= dt;
      if (this.morseDemoStepTimer <= 0) {
        const next = this.morseDemoQueue.shift();
        if (next === '.' || next === '-') {
          this.transmitMorse(next);
          this.morseDemoStepTimer = next === '-' ? 0.28 : 0.16;
        } else {
          if (this.morseBuffer) {
            const ch = MORSE_DICT[this.morseBuffer] ?? '?';
            this.morseDecoded = (this.morseDecoded + ch).slice(-12);
            this.morseBuffer = '';
            this.redrawScreen(0);
          }
          this.morseDemoStepTimer = 0.28;
        }
      }
    }
    if (this.morseCommitTimer > 0) {
      this.morseCommitTimer -= dt;
      if (this.morseCommitTimer <= 0 && this.morseBuffer) {
        const ch = MORSE_DICT[this.morseBuffer] ?? '?';
        this.morseDecoded = (this.morseDecoded + ch).slice(-12);
        this.morseBuffer = '';
        this.redrawScreen(0);
      }
    }
    if (this.morseResetTimer > 0) {
      this.morseResetTimer -= dt;
      if (this.morseResetTimer <= 0) {
        this.morseBuffer = '';
        this.morseDecoded = '';
        this.morseResetTimer = 0;
        this.redrawScreen(0);
      }
    }

    if (this.capsuleTimer > 0) {
      this.capsuleTimer = reducedMotion ? 0 : Math.max(0, this.capsuleTimer - dt);
      const norm = 1 - this.capsuleTimer / 1.25;
      const snap = norm < 0.35 ? norm / 0.35 : Math.max(0, 1 - (norm - 0.35) / 0.65);
      if (this.flapObj) {
        this.flapObj.rotation.x = this.flapBaseRotX - snap * 0.62;
      }
      if (this.sealObj) {
        this.sealObj.position.y = this.sealBaseY + (1 - snap) * 0.016;
      }
    } else if (this.flapObj) {
      const targetFlap = this.flapBaseRotX - this.morsePulse * 0.28;
      this.flapObj.rotation.x += (targetFlap - this.flapObj.rotation.x) * damp;
      if (this.sealObj) {
        const targetSeal = this.sealBaseY - this.morsePulse * 0.012;
        this.sealObj.position.y += (targetSeal - this.sealObj.position.y) * damp;
      }
    }

    // Timed OLED confirmation flash revert
    if (this.statusFlashTimer > 0) {
      this.statusFlashTimer -= dt;
      if (this.statusFlashTimer <= 0) {
        this.statusFlashText = null;
        this.statusFlashTimer = 0;
        this.redrawScreen(0);
      }
    }

    // Farewell pulse (single gentle cycle once on entering standby)
    if (this.farewellStandby && this.farewellPulse > 0) {
      this.farewellPulse = Math.max(0, this.farewellPulse - dt * 0.85);
      if (this.ledMat) {
        this.ledMat.emissiveIntensity = 1.1 + Math.sin(this.farewellPulse * Math.PI) * 1.4;
      }
      if (!reducedMotion) {
        this.redrawScreen(Math.sin(this.farewellPulse * Math.PI));
      }
    } else if (this.ledMat) {
      const calm = (this.farewellStandby ? 0.85 : 1.35 + (this.hoveredId ? 0.35 : 0)) + this.morsePulse * 2.1;
      this.ledMat.emissiveIntensity += (calm - this.ledMat.emissiveIntensity) * damp;
    }

    // Torch-cursor warm localized spotlight over console controls
    if (this.pointerInside && !reducedMotion) {
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      if (this.raycaster.ray.intersectPlane(this.torchFloorPlane, this.tmpVec)) {
        this.tmpVec.x = Math.max(-1.6, Math.min(1.6, this.tmpVec.x));
        this.tmpVec.z = Math.max(-1.1, Math.min(1.1, this.tmpVec.z));
        this.torchWorldTarget.lerp(this.tmpVec, damp * 1.3);
      }
      const targetIntensity = this.hoveredId ? 3.5 : 2.5;
      this.torchSpot.intensity += (targetIntensity - this.torchSpot.intensity) * damp;
    } else {
      const idleIntensity = this.farewellStandby ? 1.4 : 1.9;
      this.torchWorldTarget.lerp(this.tmpVec.set(0.05, 0.45, 0.25), damp * 0.6);
      this.torchSpot.intensity += (idleIntensity - this.torchSpot.intensity) * damp;
    }

    this.torchTargetObj.position.copy(this.torchWorldTarget);
    this.torchSpot.position.set(
      this.torchWorldTarget.x * 0.45 + 0.35,
      2.9,
      this.torchWorldTarget.z + 2.35
    );
    void elapsed;
  }

  private disposeObject(obj: THREE.Object3D): void {
    obj.traverse((n) => {
      if (n instanceof THREE.Mesh) {
        n.geometry?.dispose();
        const mats = Array.isArray(n.material) ? n.material : [n.material];
        for (const m of mats) m?.dispose();
      }
    });
  }

  public dispose(): void {
    this.disposed = true;
    this.tracker.disposeAll();
    this.interactiveTargets.length = 0;
    this.buttons.clear();
    this.switches.length = 0;
  }
}
