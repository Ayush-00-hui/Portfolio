import * as THREE from 'three';

/**
 * Tracks disposable Three.js GPU resources (geometries, materials, textures)
 * for deterministic cleanup when a scene or engine disposes.
 */
export class ResourceTracker {
  private readonly geometries = new Set<THREE.BufferGeometry>();
  private readonly materials = new Set<THREE.Material>();
  private readonly textures = new Set<THREE.Texture>();

  public trackGeometry<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.add(geo);
    return geo;
  }

  public trackMaterial<T extends THREE.Material>(mat: T): T {
    this.materials.add(mat);
    return mat;
  }

  public trackTexture<T extends THREE.Texture>(tex: T): T {
    this.textures.add(tex);
    return tex;
  }

  public trackObject(root: THREE.Object3D): void {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) {
        this.geometries.add(mesh.geometry);
      }
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          for (const m of mesh.material) this.trackMaterialWithTextures(m);
        } else {
          this.trackMaterialWithTextures(mesh.material);
        }
      }
    });
  }

  private trackMaterialWithTextures(mat: THREE.Material): void {
    this.materials.add(mat);
    const record = mat as unknown as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      const val = record[key];
      if (val && typeof val === 'object' && (val as THREE.Texture).isTexture) {
        this.textures.add(val as THREE.Texture);
      }
    }
  }

  public disposeAll(): void {
    for (const tex of this.textures) tex.dispose();
    for (const mat of this.materials) mat.dispose();
    for (const geo of this.geometries) geo.dispose();
    this.textures.clear();
    this.materials.clear();
    this.geometries.clear();
  }
}
