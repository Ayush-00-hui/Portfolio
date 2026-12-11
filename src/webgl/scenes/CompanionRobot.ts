import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type RobotExpression =
  | 'neutral'
  | 'happy'
  | 'excited'
  | 'curious'
  | 'angry'
  | 'sad'
  | 'confused'
  | 'surprised'
  | 'sleepy'
  | 'love';

/**
 * Upcoming Robotics Project — Expressive Companion Robot Concept
 * Loads the Blender-modeled rounded ceramic & brushed-metal robot,
 * renders an integrated OLED facial display with 10 expressions,
 * tracks visitor pointer with its eyes, and runs an emotion state machine.
 */
export class CompanionRobot {
  public readonly group = new THREE.Group();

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
  private bubbleTimer = 0;

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  constructor(onBubble?: (msg: string | null) => void) {
    this.onBubble = onBubble;

    // 1. Studio Pedestal
    const pedGeo = new THREE.CylinderGeometry(1.6, 1.75, 0.14, 48);
    const pedMat = new THREE.MeshStandardMaterial({ color: 0x1d1e24, roughness: 0.55, metalness: 0.45 });
    this.disposableGeos.push(pedGeo);
    this.disposableMats.push(pedMat);
    const ped = new THREE.Mesh(pedGeo, pedMat);
    ped.position.y = -0.07;
    this.group.add(ped);

    // 2. Integrated OLED Face Display Texture
    this.oledCanvas = document.createElement('canvas');
    this.oledCanvas.width = 512;
    this.oledCanvas.height = 320;
    this.oledCtx = this.oledCanvas.getContext('2d');
    this.oledTex = new THREE.CanvasTexture(this.oledCanvas);
    this.oledTex.colorSpace = THREE.SRGBColorSpace;

    const screenGeo = new THREE.PlaneGeometry(0.78, 0.48);
    const screenMat = new THREE.MeshBasicMaterial({ map: this.oledTex });
    this.disposableGeos.push(screenGeo);
    this.disposableMats.push(screenMat);
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.set(0, 0.82, 0.51);
    this.robotRoot.add(screenMesh);

    // 3. Load Blender-modeled Companion Robot
    const loader = new GLTFLoader();
    loader.load('./models/companion_robot.glb', (gltf) => {
      // Blender +Y was back, -Y was front; rotate 180 or check orientation -> -Y in Blender maps to -Z in glTF, so rotate Y by PI
      gltf.scene.rotation.y = Math.PI;
      this.robotRoot.add(gltf.scene);
    });

    this.robotRoot.scale.setScalar(1.35);
    this.group.add(this.robotRoot);

    this.drawOLED(0);
  }

  public setPointer(nx: number, ny: number): void {
    this.pointerTarget.set(nx, ny);
    this.inactivityTimer = 0;
    if (this.expression === 'sleepy') {
      this.setExpression('curious');
      this.showBubble("Hey, you're still here!");
    }
  }

  public setExpression(exp: RobotExpression): void {
    this.expression = exp;
    this.inactivityTimer = 0;
  }

  public poke(): RobotExpression {
    this.inactivityTimer = 0;
    this.pokeCount++;
    this.pokeResetTimer = 3.5;
    this.bounceVel = 2.4;

    if (this.pokeCount >= 3) {
      this.expression = 'angry';
      this.showBubble('Okay, okay. Stop poking me.');
    } else if (this.pokeCount === 2) {
      this.expression = 'surprised';
      this.showBubble("I'm still being built.");
    } else {
      this.expression = 'happy';
    }
    return this.expression;
  }

  private showBubble(msg: string): void {
    this.bubbleTimer = 3.2;
    this.onBubble?.(msg);
  }

  private drawOLED(elapsed: number): void {
    const ctx = this.oledCtx;
    if (!ctx) return;

    ctx.fillStyle = '#06070a';
    ctx.fillRect(0, 0, 512, 320);

    const blinking = this.blinkTimer > 0 && this.blinkTimer < 0.14;
    const ex = this.eyeOffset.x * 26;
    const ey = -this.eyeOffset.y * 18;
    const lx = 175 + ex;
    const rx = 337 + ex;
    const cy = 152 + ey;

    const accent =
      this.expression === 'angry'
        ? '#ef4444'
        : this.expression === 'love'
          ? '#fb7185'
          : this.expression === 'happy' || this.expression === 'excited'
            ? '#34d399'
            : '#f6c37a';

    ctx.strokeStyle = accent;
    ctx.fillStyle = accent;
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';

    if (blinking || this.expression === 'sleepy') {
      // Closed / sleepy arcs
      for (const x of [lx, rx]) {
        ctx.beginPath();
        ctx.arc(x, cy + 8, 34, Math.PI * 0.1, Math.PI * 0.9);
        ctx.stroke();
      }
      if (this.expression === 'sleepy') {
        ctx.font = 'bold 28px monospace';
        ctx.fillText('z z', 405, 85 + Math.sin(elapsed * 2) * 6);
      }
    } else if (this.expression === 'happy') {
      for (const x of [lx, rx]) {
        ctx.beginPath();
        ctx.arc(x, cy + 12, 36, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
    } else if (this.expression === 'love') {
      for (const x of [lx, rx]) {
        const s = 1 + Math.sin(elapsed * 6) * 0.08;
        ctx.save();
        ctx.translate(x, cy);
        ctx.scale(s, s);
        ctx.beginPath();
        ctx.moveTo(0, 22);
        ctx.bezierCurveTo(-36, -6, -24, -36, 0, -14);
        ctx.bezierCurveTo(24, -36, 36, -6, 0, 22);
        ctx.fill();
        ctx.restore();
      }
    } else if (this.expression === 'angry') {
      for (const [idx, x] of [lx, rx].entries()) {
        ctx.beginPath();
        ctx.ellipse(x, cy + 8, 28, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x - 36, cy - (idx === 0 ? 32 : 16));
        ctx.lineTo(x + 36, cy - (idx === 0 ? 16 : 32));
        ctx.stroke();
      }
    } else if (this.expression === 'sad') {
      for (const [idx, x] of [lx, rx].entries()) {
        ctx.beginPath();
        ctx.ellipse(x, cy + 12, 26, 20, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x - 32, cy - (idx === 0 ? 14 : 28));
        ctx.lineTo(x + 32, cy - (idx === 0 ? 28 : 14));
        ctx.stroke();
      }
    } else if (this.expression === 'surprised' || this.expression === 'excited') {
      const r = this.expression === 'excited' ? 40 : 36;
      for (const x of [lx, rx]) {
        ctx.beginPath();
        ctx.arc(x, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, cy, 12, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (this.expression === 'curious' || this.expression === 'confused') {
      ctx.beginPath();
      ctx.arc(lx, cy, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(rx, cy - 6, 22, 0, Math.PI * 2);
      ctx.fill();
      if (this.expression === 'confused') {
        ctx.font = 'bold 34px monospace';
        ctx.fillText('?', 415, 88);
      }
    } else {
      // Neutral expressive rounded eyes
      for (const x of [lx, rx]) {
        ctx.beginPath();
        ctx.roundRect(x - 24, cy - 32, 48, 64, 22);
        ctx.fill();
      }
    }

    this.oledTex.needsUpdate = true;
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const m = reducedMotion ? 0.2 : 1.0;

    this.inactivityTimer += dt;
    if (this.inactivityTimer > 11 && this.expression !== 'sleepy') {
      this.expression = 'sleepy';
    }

    if (this.pokeResetTimer > 0) {
      this.pokeResetTimer = Math.max(0, this.pokeResetTimer - dt);
      if (this.pokeResetTimer === 0) this.pokeCount = 0;
    }

    if (this.bubbleTimer > 0) {
      this.bubbleTimer = Math.max(0, this.bubbleTimer - dt);
      if (this.bubbleTimer === 0) this.onBubble?.(null);
    }

    this.blinkTimer = (elapsed % 4.2);

    // Smooth eye tracking + head follow
    const lerp = 1 - Math.exp(-7 * dt);
    this.eyeOffset.lerp(this.pointerTarget, lerp);

    // Spring bounce on click
    this.bounceVel += -28 * this.bounceY * dt;
    this.bounceVel *= Math.exp(-6 * dt);
    this.bounceY += this.bounceVel * dt;

    this.robotRoot.position.y = Math.max(0, this.bounceY);
    this.robotRoot.rotation.y += (this.eyeOffset.x * 0.35 - this.robotRoot.rotation.y) * lerp;
    this.robotRoot.rotation.z =
      this.expression === 'curious' || this.expression === 'confused' ? 0.12 : Math.sin(elapsed * 0.8 * m) * 0.03;

    this.drawOLED(elapsed);
  }

  public dispose(): void {
    this.oledTex.dispose();
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
  }
}
