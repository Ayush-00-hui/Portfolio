import type * as THREE from 'three';

export type StageId =
  | 'intro'
  | 'hero'
  | 'who-i-am'
  | 'selected-work'
  | 'territory'
  | 'ulpin'
  | 'robot'
  | 'after-hours'
  | 'experience'
  | 'credentials'
  | 'contact';

export type WorkChapterId = 'territory' | 'ulpin' | 'robot';

export type WorkTransitionKind = 'territory-to-ulpin' | 'ulpin-to-robot';

export type WorkInteractionMode = 'story' | 'manual';

export type WorkExhibitionLayoutMode = 'sticky' | 'stacked';

export const WORK_CHAPTER_IDS: readonly WorkChapterId[] = [
  'territory',
  'ulpin',
  'robot',
] as const;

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

export interface WorkStageChapter {
  readonly id: WorkChapterId;
  readonly index: '01' | '02' | '03';
  readonly kicker: string;
  readonly title: string;
  readonly accent: 'emerald' | 'amber' | 'sky';
  readonly panelId: WorkChapterId;
  readonly stepSelector: string;
  readonly mobileViewportId: string;
}

export const WORK_STAGE_CHAPTERS: readonly WorkStageChapter[] = [
  {
    id: 'territory',
    index: '01',
    kicker: '01 · TERRITORY RUNNER',
    title: 'Run. Close the loop. Claim turf.',
    accent: 'emerald',
    panelId: 'territory',
    stepSelector: '[data-chapter-step="territory"]',
    mobileViewportId: 'territory-mobile-viewport',
  },
  {
    id: 'ulpin',
    index: '02',
    kicker: '02 · 3D ULPIN',
    title: 'Volumetric Architectural Land Twin',
    accent: 'amber',
    panelId: 'ulpin',
    stepSelector: '[data-chapter-step="ulpin"]',
    mobileViewportId: 'ulpin-mobile-viewport',
  },
  {
    id: 'robot',
    index: '03',
    kicker: '03 · COMPANION ROBOTICS CONCEPT',
    title: 'Companion Robotics Concept — In Progress',
    accent: 'sky',
    panelId: 'robot',
    stepSelector: '[data-chapter-step="robot"]',
    mobileViewportId: 'robot-mobile-viewport',
  },
] as const;

export interface WorkExhibitionState {
  activeProject: WorkChapterId;
  previousProject: WorkChapterId | null;
  targetProject: WorkChapterId | null;
  /** Progress within the active chapter plateau (0..1). */
  chapterProgress: number;
  /** Transition progress between active/previous and target chapter (0..1), 0 when settled. */
  transitionProgress: number;
  transitionKind: WorkTransitionKind | null;
  interactionMode: WorkInteractionMode;
  scrollDirection: 1 | -1;
  layoutMode: WorkExhibitionLayoutMode;
  viewportBounds: ViewportRect | null;
}

export interface WorkExhibitionRenderTarget {
  /** Primary active chapter (receives pointer events & raycasting). */
  interactiveChapter: WorkChapterId | null;
  /** Ordered list of exhibition scenes currently rendered into #work-stage-viewport on desktop sticky mode. */
  renderChapters: WorkChapterId[];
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
  /** Optional clear alpha (0 = transparent over page background / underlying scene, 1 = opaque). */
  readonly clearAlpha?: number;

  /** Called once when registered with SceneManager. */
  init?(ctx: ViewportContext): void;

  /** Called whenever the section viewport container resizes or DPR changes. */
  resize(width: number, height: number, dpr: number, aspect: number): void;

  /** Called when this section becomes the active section or leaves active state. */
  setActive?(active: boolean): void;

  /**
   * Called on pointer movement inside the viewport container when active.
   * Coordinates are normalized to [-1, 1] relative to the viewport box.
   */
  setPointer?(nx: number, ny: number): void;

  /**
   * Optional override allowing a scene (e.g., CreeperHero intro blast) to temporarily
   * render across the full canvas during its intro sequence.
   */
  isFullscreenActive?(): boolean;

  /**
   * Optional hook for deterministic scroll storytelling inside #selected-work (0..1).
   * Must not override user manual controls when interactionMode is 'manual'.
   */
  setScrollStoryProgress?(progress: number): void;

  /**
   * Optional hook when morphing INTO this chapter inside #work-stage-viewport (0..1).
   */
  setEntranceTransition?(t: number): void;

  /**
   * Optional hook when morphing OUT OF this chapter inside #work-stage-viewport (0..1).
   */
  setExitTransition?(t: number, nextChapter?: WorkChapterId): void;

  /** Called once per animation frame only when the viewport is visible, render-enabled & unpaused. */
  update(elapsed: number, dt: number, reducedMotion: boolean): void;

  /** Dispose all GPU resources (geometries, materials, textures) owned by this scene. */
  dispose(): void;
}

export interface TerritoryExhibitionScene extends SectionViewportScene {
  setScrollStoryProgress(progress: number): void;
  setTransitionToUlpin(t: number): void;
}

export interface UlpinExhibitionScene extends SectionViewportScene {
  setScrollStoryProgress?(progress: number): void;
  setEntranceTransition(t: number): void;
  setExitToRobotTransition(t: number): void;
}

export interface RobotExhibitionScene extends SectionViewportScene {
  setEntranceTransition(t: number): void;
}
