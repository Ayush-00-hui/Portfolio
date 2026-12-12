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
  envScene.background = new THREE.Color(0x0d0f13);

  const panels: { pos: [number, number, number]; size: [number, number]; color: number; mult: number }[] = [
    { pos: [0, 9.5, 4], size: [18, 10], color: 0xf6eee2, mult: 3.1 },   // Overhead warm-ivory studio softbox
    { pos: [9, 4.5, 6], size: [12, 10], color: 0xffe4be, mult: 2.3 },   // Warm bronze key strip
    { pos: [-9, 3.5, 4], size: [12, 10], color: 0xd0e2f8, mult: 1.8 },  // Neutral cool architectural fill
    { pos: [0, 2.5, -10], size: [18, 6], color: 0xe6e4de, mult: 2.0 },  // Crisp edge rim strip
    { pos: [0, -8, 0], size: [20, 20], color: 0x221d18, mult: 0.9 },    // Warm walnut ground bounce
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
