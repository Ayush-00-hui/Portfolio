import {
  WORK_CHAPTER_IDS,
  type SectionViewportScene,
  type StageId,
  type ViewportContext,
  type WorkChapterId,
  type WorkExhibitionLayoutMode,
  type WorkExhibitionRenderTarget,
} from './types';

const WORK_CHAPTER_SET = new Set<StageId>(WORK_CHAPTER_IDS);

export function isWorkChapterId(id: StageId): id is WorkChapterId {
  return WORK_CHAPTER_SET.has(id);
}

/**
 * Manages registered section-owned 3D scenes, active stage transitions,
 * exhibition chapter activity/render list, pointer forwarding, and cleanup.
 */
export class SceneManager {
  private readonly scenes = new Map<StageId, SectionViewportScene>();
  private readonly activeStates = new Map<StageId, boolean>();
  private activeStage: StageId = 'hero';
  private exhibitionLayoutMode: WorkExhibitionLayoutMode = 'sticky';
  private exhibitionTarget: WorkExhibitionRenderTarget = {
    interactiveChapter: 'territory',
    renderChapters: ['territory'],
  };
  private ctx: ViewportContext | null = null;

  public setContext(ctx: ViewportContext): void {
    this.ctx = ctx;
    for (const scene of this.scenes.values()) {
      scene.init?.(ctx);
    }
  }

  public register(scene: SectionViewportScene): void {
    this.scenes.set(scene.id, scene);
    if (this.ctx) {
      scene.init?.(this.ctx);
    }
    this.syncSceneActiveStates();
  }

  public get(id: StageId): SectionViewportScene | undefined {
    return this.scenes.get(id);
  }

  public getAll(): SectionViewportScene[] {
    return Array.from(this.scenes.values());
  }

  public setActiveStage(stage: StageId): void {
    if (this.activeStage === stage) return;
    this.activeStage = stage;
    if (isWorkChapterId(stage)) {
      this.exhibitionTarget = {
        interactiveChapter: stage,
        renderChapters:
          this.exhibitionTarget.renderChapters.length > 0
            ? this.exhibitionTarget.renderChapters
            : [stage],
      };
    }
    this.syncSceneActiveStates();
  }

  public getActiveStage(): StageId {
    return this.activeStage;
  }

  public setExhibitionLayoutMode(mode: WorkExhibitionLayoutMode): void {
    if (this.exhibitionLayoutMode === mode) return;
    this.exhibitionLayoutMode = mode;
    this.syncSceneActiveStates();
  }

  public getExhibitionLayoutMode(): WorkExhibitionLayoutMode {
    return this.exhibitionLayoutMode;
  }

  public setExhibitionRenderTarget(target: WorkExhibitionRenderTarget): void {
    const uniqueRender = Array.from(new Set(target.renderChapters));
    this.exhibitionTarget = {
      interactiveChapter: target.interactiveChapter,
      renderChapters: uniqueRender.length > 0 ? uniqueRender : ['territory'],
    };
    this.syncSceneActiveStates();
  }

  public getExhibitionInteractiveChapter(): WorkChapterId | null {
    return this.exhibitionTarget.interactiveChapter;
  }

  public getExhibitionRenderChapters(): readonly WorkChapterId[] {
    return this.exhibitionTarget.renderChapters;
  }

  private computeShouldBeActive(id: StageId): boolean {
    if (id === 'intro') {
      return this.scenes.get('intro')?.isFullscreenActive?.() ?? false;
    }
    if (id === 'sandbox') {
      return this.activeStage === 'sandbox';
    }
    if (id === 'hero') {
      return this.activeStage === 'hero';
    }
    if (isWorkChapterId(id)) {
      const inExhibition =
        this.activeStage === 'selected-work' || isWorkChapterId(this.activeStage);
      return inExhibition && this.exhibitionTarget.interactiveChapter === id;
    }
    return this.activeStage === id;
  }

  public syncSceneActiveStates(): void {
    for (const [id, scene] of this.scenes.entries()) {
      const next = this.computeShouldBeActive(id);
      const prev = this.activeStates.get(id);
      if (prev !== next) {
        this.activeStates.set(id, next);
        if (!next) {
          scene.setPointer?.(0, 0);
        }
        scene.setActive?.(next);
      }
    }
  }

  public isSceneInteractive(id: StageId): boolean {
    return this.computeShouldBeActive(id);
  }

  public disposeAll(): void {
    for (const scene of this.scenes.values()) {
      scene.dispose();
    }
    this.scenes.clear();
    this.activeStates.clear();
  }
}
