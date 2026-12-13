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

const ROLE_FLOWS: readonly { label: string; steps: readonly string[] }[] = [
  {
    label: 'PRODUCTION ARCHITECTURE // WORKFLOW',
    steps: ['Event Trigger', 'Prompt Logic', 'FastAPI Service', 'Daily Monitoring'],
  },
  {
    label: 'TRAINING PIPELINE // MLOPS',
    steps: ['CI/CD Hooks', 'Docker Image', 'Model Lifecycle', 'Cloud Deploy'],
  },
  {
    label: 'ENGINEERING WORKFLOW // AI',
    steps: ['Workflow Input', 'Automation Core', 'AI Routing', 'System Output'],
  },
  {
    label: 'APPLIED ML // 45-DAY TRAINING',
    steps: ['Data Analysis', 'Feature Prep', 'Model Training', 'Validation'],
  },
];

export class ExperienceChronology {
  private readonly sectionEl: HTMLElement;
  private readonly listEl: HTMLElement;
  private readonly spineFill: HTMLElement | null;

  private readonly items: HTMLElement[];
  private readonly scrimNodes: HTMLButtonElement[];
  private readonly trackBtns: HTMLButtonElement[];
  private readonly filterResetBtn: HTMLButtonElement | null;
  private readonly activeTagLabel: HTMLElement | null;

  private selectedIdx = 0;
  private activeTrack: TrackFilter = 'all';
  private activeTechTag: string | null = null;
  private autoPlayTimer: number | null = null;
  private reducedMotion = false;
  private disposed = false;
  private observer: IntersectionObserver | null = null;

  constructor(sectionEl: HTMLElement, listEl: HTMLElement) {
    this.sectionEl = sectionEl;
    this.listEl = listEl;
    this.spineFill = document.getElementById('exp-spine-fill');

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
          if (!vis && this.autoPlayTimer !== null) {
            this.setAutoTrace(false);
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
    const flowEl = document.getElementById('exp-insp-flow');
    const sumEl = document.getElementById('exp-insp-summary');
    const hlEl = document.getElementById('exp-insp-highlight');
    const tagsEl = document.getElementById('exp-insp-tags');

    if (kEl) kEl.textContent = `MILESTONE 0${clamped + 1} // ${item.period.toUpperCase()}`;
    if (orgEl) orgEl.textContent = `${item.organization} · ${item.location}`;
    if (roleEl) roleEl.textContent = item.role;
    if (flowEl) {
      const flow = ROLE_FLOWS[clamped] ?? ROLE_FLOWS[0];
      flowEl.innerHTML = `
        <div class="exp-insp-flow-kicker">${flow.label}</div>
        <div class="exp-insp-flow-steps">
          ${flow.steps
            .map(
              (s, si) =>
                `<span class="exp-flow-step"><span class="exp-flow-idx">0${si + 1}</span><span>${s}</span></span>`
            )
            .join('<span class="exp-flow-arrow" aria-hidden="true">→</span>')}
        </div>`;
    }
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

  public dispose(): void {
    this.disposed = true;
    this.observer?.disconnect();
    window.removeEventListener('scroll', this.syncSpineScroll);
    if (this.autoPlayTimer !== null) {
      window.clearInterval(this.autoPlayTimer);
      this.autoPlayTimer = null;
    }
  }
}
