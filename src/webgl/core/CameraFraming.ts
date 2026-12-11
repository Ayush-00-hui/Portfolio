import * as THREE from 'three';

export interface FitBoundsOptions {
  /** Multiplier > 1 adds breathing room around the object (default 1.2). */
  padding?: number;
  /** Direction vector from target center toward camera (will be normalized). */
  viewDirection?: THREE.Vector3;
  /** Optional vertical offset ratio relative to bounding box height. */
  targetYOffsetRatio?: number;
}

export interface FitCameraResult {
  position: THREE.Vector3;
  target: THREE.Vector3;
  distance: number;
  boundsSize: THREE.Vector3;
}

/**
 * Computes a deterministic camera position & lookAt target so an Object3D's
 * full bounding box fits cleanly inside a PerspectiveCamera with any aspect ratio.
 */
export function fitCameraToBounds(
  camera: THREE.PerspectiveCamera,
  targetObject: THREE.Object3D | THREE.Box3,
  aspect: number,
  options: FitBoundsOptions = {}
): FitCameraResult {
  const padding = options.padding ?? 1.22;
  const viewDir = (options.viewDirection ?? new THREE.Vector3(0.45, 0.35, 1)).clone().normalize();

  const box =
    targetObject instanceof THREE.Box3
      ? targetObject.clone()
      : new THREE.Box3().setFromObject(targetObject);

  if (box.isEmpty()) {
    const fallbackTarget = new THREE.Vector3(0, 0, 0);
    const fallbackPos = viewDir.multiplyScalar(6);
    camera.aspect = Math.max(0.1, aspect);
    camera.position.copy(fallbackPos);
    camera.lookAt(fallbackTarget);
    camera.updateProjectionMatrix();
    return {
      position: fallbackPos,
      target: fallbackTarget,
      distance: 6,
      boundsSize: new THREE.Vector3(1, 1, 1),
    };
  }

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  if (options.targetYOffsetRatio) {
    center.y += size.y * options.targetYOffsetRatio;
  }

  const safeAspect = Math.max(0.1, aspect);
  camera.aspect = safeAspect;
  camera.updateProjectionMatrix();

  const vFov = THREE.MathUtils.degToRad(camera.fov);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * safeAspect);

  // Project bounding box extents onto camera plane conservatively using bounding sphere / max extents
  const maxDimY = size.y;
  const maxDimXZ = Math.hypot(size.x, size.z);
  const distV = (maxDimY * 0.5 * padding) / Math.tan(vFov / 2);
  const distH = (maxDimXZ * 0.5 * padding) / Math.tan(hFov / 2);
  const distance = Math.max(distV, distH, 1.5) + maxDimXZ * 0.25;

  const position = center.clone().addScaledVector(viewDir, distance);
  camera.position.copy(position);
  camera.lookAt(center);
  camera.updateMatrixWorld();

  return {
    position,
    target: center,
    distance,
    boundsSize: size,
  };
}
