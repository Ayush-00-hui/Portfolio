import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { EmotionId } from '../../ui/EmotionKnob';
import { fitCameraToBounds } from '../core/CameraFraming';
import { ResourceTracker } from '../core/ResourceTracker';
import type { SectionViewportScene, StageId, ViewportContext } from '../core/types';

export type RobotExpression = EmotionId;

export interface CompanionRobotOptions {
  onBubble?: (msg: string | null) => void;
  onExpressionChange?: (exp: RobotExpression) => void;
  onWarning?: () => void;
}

/**
 * Upcoming Robotics Project — Expressive Companion Robot Concept
 * Loads the Blender-modeled matte ceramic & brushed-metal robot,
 * renders a high-clarity 768x480 OLED facial display with 10 expressions,
 * tracks visitor pointer, and synchronizes poke/inactivity state changes
 * back to the EmotionKnob UI.
 */
export class CompanionRobot implements SectionViewportScene {
  public readonly id: StageId = 'robot';
  public readonly scene = new THREE.Scene();
  public readonly camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
  public readonly clearAlpha = 0;
  public readonly group = new THREE.Group();

  private readonly tracker = new ResourceTracker();
  private lastAspect = 1;
  private isActive = false;

  private readonly robotRoot = new THREE.Group();
  private readonly oledCanvas: HTMLCanvasElement;
  private readonly oledCtx: CanvasRenderingContext2D | null;
  private readonly oledTex: THREE.CanvasTexture;

  private expression: RobotExpression = 'neutral';
  private pointerTarget = new THREE.Vector2(0, 0);
  private eyeOffset = new THREE.Vector2(0, 0);
  private inactivityTimer = 0;
  private pokeCount = 0;
  private pokeResetTimer = 0;
  private blinkTimer = 0;
  private bounceVel = 0;
  private bounceY = 0;

  private onBubble?: (msg: string | null) => void;
  private onExpressionChange?: (exp: RobotExpression) => void;
  private onWarning?: () => void;
  private bubbleTimer = 0;
  private warningTimer = 0;
  private pokeCooldownTimer = 0;
  private disposed = false;

  constructor(onBubbleOrOptions?: ((msg: string | null) => void) | CompanionRobotOptions) {
    if (typeof onBubbleOrOptions === 'function') {
      this.onBubble = onBubbleOrOptions;
    } else if (onBubbleOrOptions) {
      this.onBubble = onBubbleOrOptions.onBubble;
      this.onExpressionChange = onBubbleOrOptions.onExpressionChange;
      this.onWarning = onBubbleOrOptions.onWarning;
    }

    this.setupLighting();
    this.setupPedestal();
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
    const screenMat = this.tracker.trackMaterial(new THREE.MeshBasicMaterial({ map: this.oledTex }));
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.set(0, 0.82, 0.508);
    this.robotRoot.add(screenMesh);

    // Load Blender-modeled Companion Robot & refine matte ceramic PBR
    const loader = new GLTFLoader();
    loader.load('./models/companion_robot.glb', (gltf) => {
      if (this.disposed) return;
      gltf.scene.rotation.y = Math.PI;
      gltf.scene.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        child.castShadow = true;
        child.receiveShadow = true;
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
        }
      });
      this.tracker.trackObject(gltf.scene);
      this.robotRoot.add(gltf.scene);
      this.frameCamera(this.lastAspect);
    });

    this.robotRoot.scale.setScalar(2.05);
    this.group.add(this.robotRoot);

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
    const pedMat = this.tracker.trackMaterial(new THREE.MeshStandardMaterial({
      color: 0x1a1c24,
      roughness: 0.52,
      metalness: 0.48,
    }));
    const ped = new THREE.Mesh(pedGeo, pedMat);
    ped.position.y = -0.07;
    ped.receiveShadow = true;
    this.group.add(ped);

    const ringGeo = this.tracker.trackGeometry(new THREE.RingGeometry(1.53, 1.57, 64));
    const ringMat = this.tracker.trackMaterial(new THREE.MeshBasicMaterial({
      color: 0xe29b4d,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    }));
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.003;
    this.group.add(ring);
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
    }
  }

  public frameCamera(aspect: number): void {
    const safeAspect = Math.max(0.45, aspect);
    fitCameraToBounds(this.camera, this.group, safeAspect, {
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

  public setPointer(nx: number, ny: number): void {
    this.pointerTarget.set(
      Math.max(-1, Math.min(1, nx)),
      Math.max(-1, Math.min(1, ny))
    );
    this.inactivityTimer = 0;
    if (this.expression === 'sleepy') {
      this.applyExpression('curious', true);
      this.showBubble("Hey, you're still here!");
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
      this.warningTimer = 2.05;
      this.pokeCooldownTimer = 2.15;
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

    const blinking = this.blinkTimer > 0 && this.blinkTimer < 0.14;
    const ex = this.eyeOffset.x * 38;
    const ey = -this.eyeOffset.y * 26;
    const lx = 262 + ex;
    const rx = 506 + ex;
    const cy = 220 + ey;

    const accent = this.getAccentColor();
    ctx.save();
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

    if (this.isActive) {
      this.inactivityTimer += dt;
      if (this.inactivityTimer > 11 && this.expression !== 'sleepy') {
        this.applyExpression('sleepy', true);
      }
    }

    if (this.pokeCooldownTimer > 0) {
      this.pokeCooldownTimer = Math.max(0, this.pokeCooldownTimer - dt);
    }

    if (this.warningTimer > 0) {
      this.warningTimer = Math.max(0, this.warningTimer - dt);
      if (this.warningTimer === 0) {
        this.applyExpression('neutral', true);
      }
    }

    if (this.pokeResetTimer > 0) {
      this.pokeResetTimer = Math.max(0, this.pokeResetTimer - dt);
      if (this.pokeResetTimer === 0) this.pokeCount = 0;
    }

    if (this.bubbleTimer > 0) {
      this.bubbleTimer = Math.max(0, this.bubbleTimer - dt);
      if (this.bubbleTimer === 0) this.onBubble?.(null);
    }

    this.blinkTimer = elapsed % 4.2;

    // Smooth eye tracking + head follow
    const lerp = 1 - Math.exp(-7 * dt);
    this.eyeOffset.lerp(this.pointerTarget, lerp);

    // Spring bounce on poke
    this.bounceVel += -28 * this.bounceY * dt;
    this.bounceVel *= Math.exp(-6 * dt);
    this.bounceY += this.bounceVel * dt;

    const idleBob = Math.sin(elapsed * 1.4 * m) * 0.025;
    this.robotRoot.position.y = Math.max(0, this.bounceY) + idleBob;

    if (this.warningTimer > 0) {
      // Turn head squarely toward viewer during 5th-poke warning
      this.robotRoot.rotation.y += (0 - this.robotRoot.rotation.y) * Math.min(1, lerp * 1.8);
      this.robotRoot.rotation.x += (-0.06 - this.robotRoot.rotation.x) * Math.min(1, lerp * 1.8);
      this.robotRoot.rotation.z = Math.sin(elapsed * 22 * m) * 0.04;
    } else {
      this.robotRoot.rotation.y += (this.eyeOffset.x * 0.35 - this.robotRoot.rotation.y) * lerp;
      this.robotRoot.rotation.x += (-this.eyeOffset.y * 0.12 - this.robotRoot.rotation.x) * lerp;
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

    this.drawOLED(elapsed);
  }

  public dispose(): void {
    this.disposed = true;
    this.tracker.disposeAll();
  }
}
