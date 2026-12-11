import type { SectionViewportScene, StageId, ViewportContext } from './types';

/**
 * Manages registered section-owned 3D scenes, active stage transitions,
 * pointer forwarding, and lifecycle cleanup.
 */
export class SceneManager {
  private readonly scenes = new Map<StageId, SectionViewportScene>();
  private activeStage: StageId = 'hero';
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
    scene.setActive?.(scene.id === this.activeStage);
  }

  public get(id: StageId): SectionViewportScene | undefined {
    return this.scenes.get(id);
  }

  public getAll(): SectionViewportScene[] {
    return Array.from(this.scenes.values());
  }

  public setActiveStage(stage: StageId): void {
    if (this.activeStage === stage) return;
    const prev = this.scenes.get(this.activeStage);
    prev?.setPointer?.(0, 0);
    prev?.setActive?.(false);
    this.activeStage = stage;
    const next = this.scenes.get(stage);
    next?.setActive?.(true);
  }

  public getActiveStage(): StageId {
    return this.activeStage;
  }

  public disposeAll(): void {
    for (const scene of this.scenes.values()) {
      scene.dispose();
    }
    this.scenes.clear();
  }
}
