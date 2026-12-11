import * as THREE from 'three';

/**
 * Builds a procedural studio-grade PMREM environment texture so PBR metals
 * and wet asphalt reflect warm key light and cool rim accents with zero
 * external HDRI network requests.
 */
export function createProceduralEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x06070a);

  const keyLightGeo = new THREE.PlaneGeometry(14, 8);
  const keyLightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffcf87).multiplyScalar(2.8) });
  const keyPanel = new THREE.Mesh(keyLightGeo, keyLightMat);
  keyPanel.position.set(7, 6, 6);
  keyPanel.lookAt(0, 0, 0);
  envScene.add(keyPanel);

  const fillLightGeo = new THREE.PlaneGeometry(12, 10);
  const fillLightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x38d9c0).multiplyScalar(1.6) });
  const fillPanel = new THREE.Mesh(fillLightGeo, fillLightMat);
  fillPanel.position.set(-8, 3, -5);
  fillPanel.lookAt(0, 0, 0);
  envScene.add(fillPanel);

  const rimLightGeo = new THREE.PlaneGeometry(16, 4);
  const rimLightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xdbe8ff).multiplyScalar(1.3) });
  const rimPanel = new THREE.Mesh(rimLightGeo, rimLightMat);
  rimPanel.position.set(0, -7, -6);
  rimPanel.lookAt(0, 0, 0);
  envScene.add(rimPanel);

  const renderTarget = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();

  keyLightGeo.dispose();
  keyLightMat.dispose();
  fillLightGeo.dispose();
  fillLightMat.dispose();
  rimLightGeo.dispose();
  rimLightMat.dispose();

  return renderTarget.texture;
}
