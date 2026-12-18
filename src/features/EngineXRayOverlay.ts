import type { NexusEngine } from '../webgl/NexusEngine';

/**
 * Engine X-Ray Overlay (Shift+X or Perf HUD button):
 * Visualizes SharedRenderer's live DOM-measured WebGL2 scissor clipping viewports
 * and frame draw-call / triangle budgets in real time with pointer-events: none.
 */
export class EngineXRayOverlay {
  private readonly layer: HTMLDivElement;
  private rafTimer: number | null = null;
  private active = false;
  private readonly getEngine: () => NexusEngine | null;
  private readonly onToggleChange?: (active: boolean) => void;

  constructor(getEngine: () => NexusEngine | null, onToggleChange?: (active: boolean) => void) {
    this.getEngine = getEngine;
    this.onToggleChange = onToggleChange;
    this.layer = document.createElement('div');
    this.layer.id = 'studio-engine-xray';
    this.layer.className = 'studio-engine-xray';
    this.layer.hidden = true;
    this.layer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(this.layer);
  }

  public isActive(): boolean {
    return this.active;
  }

  public toggle(force?: boolean): boolean {
    const next = force !== undefined ? force : !this.active;
    if (next === this.active) return this.active;
    this.active = next;
    this.layer.hidden = !this.active;
    document.body.classList.toggle('engine-xray-active', this.active);

    if (this.rafTimer !== null) {
      window.clearInterval(this.rafTimer);
      this.rafTimer = null;
    }
    if (this.active) {
      this.render();
      this.rafTimer = window.setInterval(() => this.render(), 180);
    } else {
      this.layer.replaceChildren();
    }
    this.onToggleChange?.(this.active);
    return this.active;
  }

  public render(): void {
    if (!this.active) return;
    const engine = this.getEngine();
    if (!engine) return;
    const d = engine.getDiagnostics();
    const allFrames = engine.getViewportScissorFrames().filter((f) => f.visible);
    // Deduplicate shared container viewports (e.g. unified Selected Work stage registered across multiple chapters)
    const dedup = new Map<string, typeof allFrames[number]>();
    const activeChap =
      document.getElementById('selected-work')?.getAttribute('data-active-project') || 'territory';
    for (const f of allFrames) {
      const key = `${f.left}:${f.top}:${f.width}:${f.height}`;
      const existing = dedup.get(key);
      if (!existing || f.id === activeChap) {
        dedup.set(key, f);
      }
    }
    const frames = Array.from(dedup.values());

    const frag = document.createDocumentFragment();
    const badge = document.createElement('div');
    badge.className = 'xray-global-badge';
    badge.textContent = `ENGINE X-RAY // 1 SHARED WEBGL2 CONTEXT · DPR ${d.dpr.toFixed(2)} · ${d.fps} FPS · ${d.drawCalls} DRAWS · ${(d.triangles / 1000).toFixed(1)}K TRIS`;
    frag.appendChild(badge);

    for (const f of frames) {
      const box = document.createElement('div');
      box.className = 'xray-scissor-box';
      box.style.left = `${f.left}px`;
      box.style.top = `${f.top}px`;
      box.style.width = `${f.width}px`;
      box.style.height = `${f.height}px`;

      const tag = document.createElement('span');
      tag.className = 'xray-scissor-tag';
      tag.textContent = `SCISSOR:${f.id.toUpperCase()} [${f.width}×${f.height}@${f.left},${f.top}]`;
      box.appendChild(tag);
      frag.appendChild(box);
    }

    this.layer.replaceChildren(frag);
  }

  public dispose(): void {
    if (this.rafTimer !== null) {
      window.clearInterval(this.rafTimer);
      this.rafTimer = null;
    }
    this.layer.remove();
  }
}
