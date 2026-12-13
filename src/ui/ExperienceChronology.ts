import { EXPERIENCE, type ExperienceItem } from '../data/theOtherSideData';
import { StudioAudio } from '../audio/StudioAudio';

type TrackFilter = 'all' | 'production' | 'automation' | 'mlops' | 'datascience';

const TRACK_MATCHERS: Record<TrackFilter, (item: ExperienceItem, idx: number) => boolean> = {
  all: () => true,
  production: (_item, idx) => idx === 0,
  automation: (item) =>
    /automation|agent|llm/i.test(`${item.role} ${item.technologies.join(' ')}`),
  mlops: (item) =>
    /devops|mlops|docker|ci\/cd/i.test(`${item.role} ${item.technologies.join(' ')}`),
  datascience: (item) =>
    /data science|pandas|pytorch|scikit/i.test(`${item.role} ${item.technologies.join(' ')}`),
};

export class ExperienceChronology {
  private readonly sectionEl: HTMLElement;
  private readonly listEl: HTMLElement;
  private readonly spineFill: HTMLElement | null;
  private readonly inspectorCanvas: HTMLCanvasElement | null;
  private readonly inspectorCtx: CanvasRenderingContext2D | null;

  private readonly items: HTMLElement[];
  private readonly scrimNodes: HTMLButtonElement[];
  private readonly trackBtns: HTMLButtonElement[];
  private readonly filterResetBtn: HTMLButtonElement | null;
  private readonly activeTagLabel: HTMLElement | null;

  private selectedIdx = 0;
  private activeTrack: TrackFilter = 'all';
  private activeTechTag: string | null = null;
  private autoPlayTimer: number | null = null;
  private rafId = 0;
  private inViewport = false;
  private reducedMotion = false;
  private disposed = false;
  private observer: IntersectionObserver | null = null;

  constructor(sectionEl: HTMLElement, listEl: HTMLElement) {
    this.sectionEl = sectionEl;
    this.listEl = listEl;
    this.spineFill = document.getElementById('exp-spine-fill');
    this.inspectorCanvas = document.getElementById(
      'exp-inspector-canvas'
    ) as HTMLCanvasElement | null;
    this.inspectorCtx = this.inspectorCanvas?.getContext('2d') ?? null;

    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    this.items = Array.from(listEl.querySelectorAll<HTMLElement>('.timeline-item'));
    this.scrimNodes = Array.from(
      sectionEl.querySelectorAll<HTMLButtonElement>('[data-exp-scrub]')
    );
    this.trackBtns = Array.from(
      sectionEl.querySelectorAll<HTMLButtonElement>('[data-exp-track]')
    );
    this.filterResetBtn = document.getElementById(
      'exp-tech-clear-btn'
    ) as HTMLButtonElement | null;
    this.activeTagLabel = document.getElementById('exp-active-filter-label');

    this.bindEvents();
    this.selectIndex(0, false);
    this.applyFilters();
    this.syncSpineScroll();

    if ('IntersectionObserver' in window) {
      this.observer = new IntersectionObserver(
        (entries) => {
          const vis = entries.some((e) => e.isIntersecting);
          this.inViewport = vis;
          if (vis) {
            this.startLoop();
          } else {
            this.stopLoop();
            if (this.autoPlayTimer !== null) {
              this.setAutoTrace(false);
            }
          }
        },
        { threshold: 0.05 }
      );
      this.observer.observe(this.sectionEl);
    }
  }

  private bindEvents(): void {
    // Card click selection + pointer magnetic torch sheen
    this.items.forEach((item, idx) => {
      const card = item.querySelector<HTMLElement>('.timeline-card');
      card?.addEventListener('click', (e) => {
        const target = e.target as HTMLElement;
        if (target.closest('button, a, summary')) return;
        this.selectIndex(idx, true);
      });
      card?.addEventListener('pointermove', (e: PointerEvent) => {
        if (this.reducedMotion) return;
        const rect = card.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
        const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
        card.style.setProperty('--exp-mx', `${x.toFixed(1)}%`);
        card.style.setProperty('--exp-my', `${y.toFixed(1)}%`);
      });
    });

    // Clickable tech tags inside timeline cards cross-highlight roles & skills grid
    this.listEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-exp-tag]');
      if (!btn) return;
      const tag = btn.getAttribute('data-exp-tag');
      if (!tag) return;
      this.activeTechTag = this.activeTechTag === tag ? null : tag;
      StudioAudio.playToggleClick();
      this.applyFilters();
    });

    // Horizontal scrubber nodes (2025 -> Present)
    this.scrimNodes.forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-exp-scrub'));
        if (!Number.isNaN(idx)) {
          this.selectIndex(idx, true);
          this.items[idx]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });
    });

    // Track filter pills
    this.trackBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const tr = (btn.getAttribute('data-exp-track') || 'all') as TrackFilter;
        this.activeTrack = tr;
        this.activeTechTag = null;
        StudioAudio.playToggleClick();
        this.applyFilters();
      });
    });

    this.filterResetBtn?.addEventListener('click', () => {
      this.activeTrack = 'all';
      this.activeTechTag = null;
      StudioAudio.playToggleClick();
      this.applyFilters();
    });

    // Stepper & Auto-Trace
    document.getElementById('exp-prev-btn')?.addEventListener('click', () => {
      this.selectIndex((this.selectedIdx - 1 + EXPERIENCE.length) % EXPERIENCE.length, true);
    });
    document.getElementById('exp-next-btn')?.addEventListener('click', () => {
      this.selectIndex((this.selectedIdx + 1) % EXPERIENCE.length, true);
    });

    const autoBtn = document.getElementById('exp-autostep-btn');
    autoBtn?.addEventListener('click', () => {
      this.setAutoTrace(this.autoPlayTimer === null);
    });

    // Right inspector quick "Inspect Live Pipeline" trigger
    document.getElementById('exp-insp-xray-btn')?.addEventListener('click', () => {
      const targetToggle = this.items[this.selectedIdx]?.querySelector<HTMLButtonElement>(
        '[data-exp-xray]'
      );
      if (!targetToggle) return;
      if (targetToggle.getAttribute('aria-expanded') !== 'true') {
        targetToggle.click();
      }
      this.items[this.selectedIdx]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });

    window.addEventListener('scroll', this.syncSpineScroll, { passive: true });
  }

  private setAutoTrace(on: boolean): void {
    const autoBtn = document.getElementById('exp-autostep-btn');
    if (!on) {
      if (this.autoPlayTimer !== null) {
        window.clearInterval(this.autoPlayTimer);
        this.autoPlayTimer = null;
      }
      if (autoBtn) {
        autoBtn.classList.remove('is-active');
        autoBtn.setAttribute('aria-pressed', 'false');
        autoBtn.textContent = 'Auto-Trace';
      }
      return;
    }

    if (autoBtn) {
      autoBtn.classList.add('is-active');
      autoBtn.setAttribute('aria-pressed', 'true');
      autoBtn.textContent = 'Tracing...';
    }
    StudioAudio.playToggleClick();
    this.autoPlayTimer = window.setInterval(() => {
      if (this.disposed) return;
      this.selectIndex((this.selectedIdx + 1) % EXPERIENCE.length, false);
    }, 2800);
  }

  private selectIndex(idx: number, playAudio: boolean): void {
    const clamped = Math.max(0, Math.min(EXPERIENCE.length - 1, idx));
    this.selectedIdx = clamped;
    const item = EXPERIENCE[clamped];

    this.items.forEach((el, i) => {
      el.classList.toggle('is-selected', i === clamped);
    });
    this.scrimNodes.forEach((btn) => {
      const bIdx = Number(btn.getAttribute('data-exp-scrub'));
      const active = bIdx === clamped;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    const stepPos = document.getElementById('exp-step-pos');
    if (stepPos) stepPos.textContent = `0${clamped + 1} / 0${EXPERIENCE.length}`;

    // Populate sticky Right Telemetry Inspector
    const kEl = document.getElementById('exp-insp-kicker');
    const orgEl = document.getElementById('exp-insp-org');
    const roleEl = document.getElementById('exp-insp-role');
    const sumEl = document.getElementById('exp-insp-summary');
    const hlEl = document.getElementById('exp-insp-highlight');
    const tagsEl = document.getElementById('exp-insp-tags');

    if (kEl) kEl.textContent = `MILESTONE 0${clamped + 1} // ${item.period.toUpperCase()}`;
    if (orgEl) orgEl.textContent = `${item.organization} · ${item.location}`;
    if (roleEl) roleEl.textContent = item.role;
    if (sumEl) sumEl.textContent = item.summary;
    if (hlEl) {
      hlEl.textContent = item.highlight ? item.highlight : `Stack: ${item.technologies.slice(0, 3).join(' · ')}`;
      hlEl.classList.toggle('is-verified-hl', Boolean(item.highlight));
    }
    if (tagsEl) {
      tagsEl.innerHTML = item.technologies
        .map((t) => {
          const isMatch = this.activeTechTag === t.toLowerCase();
          return `<button type="button" class="tech-tag tech-tag-btn${isMatch ? ' is-tag-active' : ''}" data-insp-tag="${t.toLowerCase()}">${t}</button>`;
        })
        .join('');
      tagsEl.querySelectorAll<HTMLButtonElement>('[data-insp-tag]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const t = btn.getAttribute('data-insp-tag');
          if (!t) return;
          this.activeTechTag = this.activeTechTag === t ? null : t;
          StudioAudio.playToggleClick();
          this.applyFilters();
        });
      });
    }

    if (playAudio) {
      StudioAudio.playDetentClick();
    }
    this.drawBlueprint(performance.now() * 0.001);
  }

  private applyFilters(): void {
    const matcher = TRACK_MATCHERS[this.activeTrack];
    let shown = 0;

    this.trackBtns.forEach((btn) => {
      const tr = btn.getAttribute('data-exp-track');
      const active = tr === this.activeTrack;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    this.items.forEach((el, i) => {
      const exp = EXPERIENCE[i];
      const trackOk = matcher(exp, i);
      const tagOk =
        !this.activeTechTag ||
        exp.technologies.some((t) => t.toLowerCase().includes(this.activeTechTag!)) ||
        exp.summary.toLowerCase().includes(this.activeTechTag!);

      const matched = trackOk && tagOk;
      if (matched) shown++;

      el.classList.toggle('is-filter-match', matched && (this.activeTrack !== 'all' || this.activeTechTag !== null));
      el.classList.toggle('is-filter-dim', !matched);

      el.querySelectorAll<HTMLButtonElement>('[data-exp-tag]').forEach((tagBtn) => {
        const val = tagBtn.getAttribute('data-exp-tag') || '';
        tagBtn.classList.toggle('is-tag-active', Boolean(this.activeTechTag && val === this.activeTechTag));
      });
    });

    // Cross-highlight matching columns inside #skills-grid below!
    document.querySelectorAll<HTMLElement>('#skills-grid .skill-col').forEach((col) => {
      if (!this.activeTechTag) {
        col.classList.remove('is-constellation-match', 'is-constellation-dim');
        return;
      }
      const txt = col.getAttribute('data-skill-text') || '';
      const hit = txt.includes(this.activeTechTag) || (this.activeTechTag === 'llm agents' && txt.includes('llm'));
      col.classList.toggle('is-constellation-match', hit);
      col.classList.toggle('is-constellation-dim', !hit);
    });

    // Ensure currently selected item is visible/matched when filtering if possible
    if (this.activeTrack !== 'all' || this.activeTechTag) {
      const firstMatchIdx = EXPERIENCE.findIndex(
        (exp, i) =>
          matcher(exp, i) &&
          (!this.activeTechTag ||
            exp.technologies.some((t) => t.toLowerCase().includes(this.activeTechTag!)))
      );
      if (firstMatchIdx >= 0 && this.items[this.selectedIdx]?.classList.contains('is-filter-dim')) {
        this.selectIndex(firstMatchIdx, false);
      }
    }

    if (this.activeTagLabel) {
      if (this.activeTechTag) {
        this.activeTagLabel.textContent = `TECH FILTER: ${this.activeTechTag.toUpperCase()} (${shown} ROLE${shown === 1 ? '' : 'S'})`;
      } else if (this.activeTrack !== 'all') {
        this.activeTagLabel.textContent = `TRACK: ${this.activeTrack.toUpperCase()} (${shown} / 0${EXPERIENCE.length})`;
      } else {
        this.activeTagLabel.textContent = `CHRONOLOGY // 0${EXPERIENCE.length} ROLES`;
      }
    }
    if (this.filterResetBtn) {
      this.filterResetBtn.hidden = this.activeTrack === 'all' && this.activeTechTag === null;
    }

    // Refresh inspector active tag state
    document.querySelectorAll<HTMLButtonElement>('#exp-insp-tags [data-insp-tag]').forEach((b) => {
      b.classList.toggle('is-tag-active', b.getAttribute('data-insp-tag') === this.activeTechTag);
    });
  }

  private syncSpineScroll = (): void => {
    if (!this.spineFill || this.disposed) return;
    const rect = this.listEl.getBoundingClientRect();
    const vh = Math.max(1, window.innerHeight);
    const total = Math.max(1, rect.height);
    const passed = vh * 0.52 - rect.top;
    const pct = Math.max(0.08, Math.min(1, passed / total));
    this.spineFill.style.height = `${(pct * 100).toFixed(1)}%`;

    this.items.forEach((el) => {
      const nodeRect = el.getBoundingClientRect();
      el.classList.toggle('is-spine-lit', nodeRect.top <= vh * 0.56);
    });
  };

  private startLoop(): void {
    if (this.rafId || this.reducedMotion || document.body.classList.contains('plain-view')) {
      this.drawBlueprint(0);
      return;
    }
    const step = (now: number) => {
      if (this.disposed || !this.inViewport || document.body.classList.contains('plain-view')) {
        this.rafId = 0;
        return;
      }
      this.drawBlueprint(now * 0.001);
      this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);
  }

  private stopLoop(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  /** Renders crisp animated domain telemetry inside the Sticky Chronology Inspector canvas. */
  private drawBlueprint(t: number): void {
    const ctx = this.inspectorCtx;
    if (!ctx) return;

    const W = 320;
    const H = 136;
    ctx.clearRect(0, 0, W, H);

    ctx.fillStyle = '#090B0E';
    ctx.fillRect(0, 0, W, H);

    // Subtle CAD grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1;
    for (let x = 20; x < W; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 18; y < H; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    const idx = this.selectedIdx;
    if (idx === 0) {
      // Production AI Agent Dispatch Waveform + 300+ req/day telemetry pulse
      ctx.strokeStyle = '#4ADE80';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 14; x <= W - 14; x += 4) {
        const wave =
          Math.sin(x * 0.065 - t * 3.8) * 14 +
          Math.cos(x * 0.14 + t * 2.2) * 7;
        const y = H * 0.56 + wave;
        if (x === 14) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      const px = 14 + ((t * 78) % (W - 28));
      const py = H * 0.56 + Math.sin(px * 0.065 - t * 3.8) * 14 + Math.cos(px * 0.14 + t * 2.2) * 7;
      ctx.fillStyle = '#E8E6E0';
      ctx.beginPath();
      ctx.arc(px, py, 3.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '600 10px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#4ADE80';
      ctx.fillText('LIVE AGENT DISPATCH // 300+ REQ/DAY', 14, 20);
    } else if (idx === 1) {
      // DevOps & MLOps Container Stage Pipeline
      const stages = ['GIT', 'DOCKER', 'BUILD', 'EVAL', 'DEPLOY'];
      stages.forEach((lbl, si) => {
        const bx = 18 + si * 58;
        const by = 46;
        const active = Math.floor(t * 2.1) % stages.length === si;
        ctx.fillStyle = active ? 'rgba(181, 155, 117, 0.24)' : 'rgba(20, 23, 29, 0.9)';
        ctx.strokeStyle = active ? '#C49A62' : '#2C313A';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(bx, by, 48, 38, 4);
        ctx.fill();
        ctx.stroke();
        ctx.font = '700 9.5px "IBM Plex Mono", monospace';
        ctx.fillStyle = active ? '#E8E6E0' : '#858990';
        ctx.textAlign = 'center';
        ctx.fillText(lbl, bx + 24, by + 23);
      });
      ctx.textAlign = 'left';
      ctx.font = '600 10px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#C49A62';
      ctx.fillText('CI/CD // CONTAINERIZED ML LIFECYCLE', 14, 20);
    } else if (idx === 2) {
      // Swaptech AI Workflow DAG Node Routing
      const pts: [number, number][] = [
        [44, 72],
        [124, 46],
        [124, 98],
        [206, 72],
        [278, 72],
      ];
      const edges: [number, number][] = [
        [0, 1],
        [0, 2],
        [1, 3],
        [2, 3],
        [3, 4],
      ];
      ctx.strokeStyle = 'rgba(181, 155, 117, 0.45)';
      ctx.lineWidth = 1.6;
      edges.forEach(([a, b]) => {
        ctx.beginPath();
        ctx.moveTo(pts[a][0], pts[a][1]);
        ctx.lineTo(pts[b][0], pts[b][1]);
        ctx.stroke();
      });
      const pulseT = (t * 0.85) % 1;
      const dotX = 44 + (278 - 44) * pulseT;
      const dotY = 72 + Math.sin(pulseT * Math.PI * 2) * -14;
      ctx.fillStyle = '#4ADE80';
      ctx.beginPath();
      ctx.arc(dotX, dotY, 4, 0, Math.PI * 2);
      ctx.fill();

      pts.forEach(([px, py]) => {
        ctx.fillStyle = '#151820';
        ctx.strokeStyle = '#B59B75';
        ctx.beginPath();
        ctx.arc(px, py, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      ctx.font = '600 10px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#C49A62';
      ctx.fillText('AUTOMATION DAG // AI SYSTEMS', 14, 20);
    } else {
      // Data Science & ML Epoch Convergence Curve
      ctx.strokeStyle = '#B59B75';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let x = 20; x <= W - 20; x += 4) {
        const u = (x - 20) / (W - 40);
        const y = 112 - Math.exp(-u * 3.4) * 66 + Math.sin(u * 14 + t * 2.5) * 2.5;
        if (x === 20) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      const prog = ((t * 0.42) % 1);
      const cx = 20 + prog * (W - 40);
      const cy = 112 - Math.exp(-prog * 3.4) * 66;
      ctx.fillStyle = '#4ADE80';
      ctx.beginPath();
      ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '600 10px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#C49A62';
      ctx.fillText('TRAINING LOSS // PYTORCH + SCIKIT-LEARN', 14, 20);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.stopLoop();
    this.observer?.disconnect();
    window.removeEventListener('scroll', this.syncSpineScroll);
    if (this.autoPlayTimer !== null) {
      window.clearInterval(this.autoPlayTimer);
      this.autoPlayTimer = null;
    }
  }
}
