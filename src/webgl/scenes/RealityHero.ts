import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const LIQUID_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uMorph;
  varying vec3 vNormal;
  varying vec3 vViewPos;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }

  void main() {
    float n = noise(position * 2.4 + vec3(uTime * 0.7, -uTime * 0.5, uTime * 0.4));
    float disp = (n - 0.5) * 0.36 * (1.0 - uMorph * 0.85);
    vec3 pos = position + normal * disp;
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    vViewPos = -mv.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mv;
  }
`;

const LIQUID_FRAG = /* glsl */ `
  uniform float uSweepX;
  uniform float uOpacity;
  varying vec3 vNormal;
  varying vec3 vViewPos;

  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(vViewPos);
    float ndotv = max(dot(n, v), 0.0);
    float fresnel = pow(1.0 - ndotv, 2.2);

    vec3 key = normalize(vec3(uSweepX, 0.7, 0.8));
    vec3 h = normalize(key + v);
    float spec = pow(max(dot(n, h), 0.0), 42.0);

    vec3 chrome = mix(vec3(0.18, 0.21, 0.27), vec3(0.92, 0.94, 0.98), fresnel);
    chrome += vec3(1.0, 0.86, 0.65) * spec * 1.15;
    gl_FragColor = vec4(chrome, uOpacity);
  }
`;

/**
 * Reality Reconstruction Hero:
 * 0.0-0.4s: Narrow light sweep over liquid-chrome surface
 * 0.4-1.2s: Fluid GLSL displacement morph
 * 1.2-2.0s: Blender-modeled polished chrome AA monogram materializes
 * 2.0-2.8s: Settles into interactive pointer-inertia equilibrium
 */
export class RealityHero {
  public readonly group = new THREE.Group();

  private readonly liquidMat: THREE.ShaderMaterial;
  private readonly liquidMesh: THREE.Mesh;
  private readonly monogramGroup = new THREE.Group();
  private readonly keyLight: THREE.DirectionalLight;

  private readonly pointerTarget = new THREE.Vector2(0, 0);
  private readonly pointerCurrent = new THREE.Vector2(0, 0);

  private introTime = 0;
  private readonly introDuration = 2.6;
  private introDone = false;

  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  constructor(isMobile: boolean, reducedMotion: boolean) {
    if (reducedMotion) {
      this.introTime = this.introDuration;
      this.introDone = true;
    }

    // 1. Liquid-Chrome Shader Sculpture
    const liqGeo = new THREE.IcosahedronGeometry(0.92, isMobile ? 16 : 28);
    this.liquidMat = new THREE.ShaderMaterial({
      vertexShader: LIQUID_VERT,
      fragmentShader: LIQUID_FRAG,
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uSweepX: { value: -1.5 },
        uOpacity: { value: 1.0 },
      },
    });
    this.disposableGeos.push(liqGeo);
    this.disposableMats.push(this.liquidMat);
    this.liquidMesh = new THREE.Mesh(liqGeo, this.liquidMat);
    this.group.add(this.liquidMesh);

    // 2. Load Blender-sculpted Liquid-Chrome AA Monogram
    this.monogramGroup.scale.setScalar(reducedMotion ? 1.15 : 0.01);
    this.group.add(this.monogramGroup);

    const loader = new GLTFLoader();
    loader.load('./models/hero_monogram.glb', (gltf) => {
      gltf.scene.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = child as THREE.Mesh;
          m.castShadow = true;
          m.receiveShadow = true;
        }
      });
      this.monogramGroup.add(gltf.scene);
    });

    // 3. Dedicated Hero Key Light
    this.keyLight = new THREE.DirectionalLight(0xfff1dc, 2.8);
    this.keyLight.position.set(3, 5, 5);
    this.group.add(this.keyLight);
  }

  public skipIntro(): void {
    this.introTime = this.introDuration;
    this.introDone = true;
  }

  public isIntroComplete(): boolean {
    return this.introDone;
  }

  public setPointer(x: number, y: number): void {
    this.pointerTarget.set(x, y);
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const m = reducedMotion ? 0.15 : 1.0;

    if (!this.introDone) {
      this.introTime = Math.min(this.introDuration, this.introTime + dt);
      if (this.introTime >= this.introDuration) this.introDone = true;
    }

    const t = this.introTime;
    const sweepProgress = Math.min(1, t / 0.8);
    this.liquidMat.uniforms.uTime.value = elapsed * m;
    this.liquidMat.uniforms.uSweepX.value = THREE.MathUtils.lerp(-1.8, 1.4, sweepProgress);

    // 0.4-1.2s morph -> 1.2-2.0s AA monogram emergence
    const morph = Math.max(0, Math.min(1, (t - 0.4) / 0.9));
    this.liquidMat.uniforms.uMorph.value = morph;

    const monoT = Math.max(0, Math.min(1, (t - 1.05) / 0.95));
    const easeMono = 1 - Math.pow(1 - monoT, 3);

    this.liquidMat.uniforms.uOpacity.value = Math.max(0.0, 1.0 - monoT * 0.92);
    this.liquidMesh.visible = monoT < 0.98;

    const targetScale = 1.15;
    this.monogramGroup.scale.setScalar(Math.max(0.01, easeMono * targetScale));

    // Subtle pointer inertia & breathing (no mindless spinning)
    const lerp = 1 - Math.exp(-5.5 * dt);
    this.pointerCurrent.lerp(this.pointerTarget, lerp);

    const idleTilt = Math.sin(elapsed * 0.55 * m) * 0.08;
    this.group.rotation.y += (this.pointerCurrent.x * 0.34 + idleTilt - this.group.rotation.y) * lerp;
    this.group.rotation.x += (-this.pointerCurrent.y * 0.22 - this.group.rotation.x) * lerp;
  }

  public dispose(): void {
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
  }
}
