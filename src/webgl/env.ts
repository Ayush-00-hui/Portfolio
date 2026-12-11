import * as THREE from 'three';

/**
 * Studio-grade procedural PMREM environment with softboxes and rim strips
 * so liquid chrome, brushed titanium, ceramic, and architectural glass
 * show crisp, bright, physically coherent reflections.
 */
export function createProceduralEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x161820);

  const panels: { pos: [number, number, number]; size: [number, number]; color: number; mult: number }[] = [
    { pos: [0, 9, 4], size: [18, 10], color: 0xfff6e8, mult: 3.6 },   // Overhead warm softbox
    { pos: [9, 4, 6], size: [12, 10], color: 0xffd79e, mult: 2.8 },   // Key right
    { pos: [-9, 3, 4], size: [12, 10], color: 0xc7e0ff, mult: 2.2 },  // Cool fill left
    { pos: [0, 2, -10], size: [18, 6], color: 0xe2e8f0, mult: 2.4 },  // Back rim
    { pos: [0, -8, 0], size: [20, 20], color: 0x2a2622, mult: 1.0 },  // Warm ground bounce
  ];

  const disposables: { g: THREE.BufferGeometry; m: THREE.Material }[] = [];
  for (const p of panels) {
    const g = new THREE.PlaneGeometry(p.size[0], p.size[1]);
    const m = new THREE.MeshBasicMaterial({
      color: new THREE.Color(p.color).multiplyScalar(p.mult),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(...p.pos);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
    disposables.push({ g, m });
  }

  const rt = pmrem.fromScene(envScene, 0.025);
  pmrem.dispose();
  for (const d of disposables) {
    d.g.dispose();
    d.m.dispose();
  }
  return rt.texture;
}
