import type * as THREE from 'three';

export type StageId =
  | 'hero'
  | 'who-i-am'
  | 'territory'
  | 'ulpin'
  | 'robot'
  | 'after-hours'
  | 'experience'
  | 'contact'
  | 'sandbox';

export interface ViewportRect {
  left: number;
  top: number;
  width: number;
  height: number;
  bottom: number;
  right: number;
  dpr: number;
  aspect: number;
  visible: boolean;
}

export interface ViewportContext {
  renderer: THREE.WebGLRenderer;
  envTexture: THREE.Texture | null;
  reducedMotion: boolean;
  isMobile: boolean;
}

/**
 * Contract for every 3D section scene rendered inside a section-owned
 * DOM viewport container by SharedRenderer + SceneManager.
 */
export interface SectionViewportScene {
  readonly id: StageId;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  /** Optional clear color for this viewport's scissor region. */
  readonly clearColor?: THREE.ColorRepresentation;
  /** Optional clear alpha (0 = transparent over page background, 1 = opaque). */
  readonly clearAlpha?: number;

  /** Called once when registered with SceneManager. */
  init?(ctx: ViewportContext): void;

  /** Called whenever the section viewport container resizes or DPR changes. */
  resize(width: number, height: number, dpr: number, aspect: number): void;

  /** Called when this section becomes the active section or leaves active state. */
  setActive?(active: boolean): void;

  /**
   * Called on pointer movement inside the viewport container.
   * Coordinates are normalized to [-1, 1] relative to the viewport box.
   */
  setPointer?(nx: number, ny: number): void;

  /**
   * Optional override allowing a scene (e.g., Hero Intro blast) to temporarily
   * render across the full canvas during its intro sequence.
   */
  isFullscreenActive?(): boolean;

  /** Called once per animation frame only when the viewport is visible & unpaused. */
  update(elapsed: number, dt: number, reducedMotion: boolean): void;

  /** Dispose all GPU resources (geometries, materials, textures) owned by this scene. */
  dispose(): void;
}
