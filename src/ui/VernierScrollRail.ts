export interface VernierStation {
  id: string;
  code: string;
  label: string;
}

const VERNIER_STATIONS: readonly VernierStation[] = [
  { id: 'hero', code: '00', label: 'Hero' },
  { id: 'who-i-am', code: '01', label: 'About' },
  { id: 'territory', code: '02', label: 'Runner' },
  { id: 'ulpin', code: '03', label: 'ULPIN' },
  { id: 'robot', code: '04', label: 'Robot' },
  { id: 'after-hours', code: '05', label: 'Lounge' },
  { id: 'experience', code: '06', label: 'Timeline' },
  { id: 'credentials', code: '07', label: 'Vault' },
  { id: 'contact', code: '08', label: 'Contact' },
] as const;

/**
 * Calibrated Midnight Studio Architectural Vernier Scroll Rail.
 * Displays desktop hairline elevation ticks along the right margin and routes
 * direct clicks smoothly to each portfolio station.
 */
export class VernierScrollRail {
  private readonly navEl: HTMLElement;
  private readonly buttons = new Map<string, HTMLButtonElement>();
  private readonly progressFill: HTMLSpanElement;
  private readonly onSelect: (sectionId: string) => void;
  private activeId = 'hero';
  private disposed = false;

  constructor(onSelect: (sectionId: string) => void) {
    this.onSelect = onSelect;
    this.navEl = document.createElement('nav');
    this.navEl.className = 'studio-vernier-rail';
    this.navEl.setAttribute('aria-label', 'Section elevation ruler');

    const track = document.createElement('div');
    track.className = 'vernier-track';
    this.progressFill = document.createElement('span');
    this.progressFill.className = 'vernier-progress';
    track.appendChild(this.progressFill);
    this.navEl.appendChild(track);

    for (const st of VERNIER_STATIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vernier-tick';
      btn.dataset.vernierId = st.id;
      btn.setAttribute('aria-label', `Jump to ${st.label}`);
      btn.innerHTML = `
        <span class="vernier-tag">${st.code} · ${st.label.toUpperCase()}</span>
        <span class="vernier-line" aria-hidden="true"></span>
      `;
      btn.addEventListener('click', () => {
        if (!this.disposed) this.onSelect(st.id);
      });
      this.buttons.set(st.id, btn);
      this.navEl.appendChild(btn);
    }

    document.body.appendChild(this.navEl);
    window.addEventListener('scroll', this.syncScrollProgress, { passive: true });
    this.syncScrollProgress();
    this.setActive('hero');
  }

  public setActive(id: string): void {
    const mapped = id === 'selected-work' ? 'territory' : id;
    if (!this.buttons.has(mapped)) return;
    this.activeId = mapped;
    for (const [key, btn] of this.buttons.entries()) {
      btn.classList.toggle('is-active', key === this.activeId);
    }
  }

  private syncScrollProgress = (): void => {
    if (this.disposed) return;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const pct = Math.max(0, Math.min(1, window.scrollY / maxScroll));
    this.progressFill.style.transform = `scaleY(${pct.toFixed(4)})`;
  };

  public dispose(): void {
    this.disposed = true;
    window.removeEventListener('scroll', this.syncScrollProgress);
    this.navEl.remove();
    this.buttons.clear();
  }
}
