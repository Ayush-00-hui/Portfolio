import './styles/main.css';
import { EXPERIENCE, PROFILE, PROJECTS, TERRITORY_DATA, type ProjectItem } from './data/portfolio';
import { NexusEngine } from './webgl/NexusEngine';

function renderStaticContent(): void {
  const heroSummary = document.getElementById('hero-summary');
  if (heroSummary) heroSummary.textContent = PROFILE.summary;

  const tTitle = document.getElementById('territory-title');
  const tSub = document.getElementById('territory-subtitle');
  const tSum = document.getElementById('territory-summary');
  if (tTitle) tTitle.textContent = TERRITORY_DATA.title;
  if (tSub) tSub.textContent = TERRITORY_DATA.subtitle;
  if (tSum) tSum.textContent = TERRITORY_DATA.summary;

  const tMetrics = document.getElementById('territory-metrics');
  if (tMetrics) {
    tMetrics.innerHTML = TERRITORY_DATA.metrics
      .map(
        (m) => `
      <div class="metric-box">
        <strong>${m.value}</strong>
        <span>${m.label}</span>
      </div>`
      )
      .join('');
  }

  const tStack = document.getElementById('territory-stack');
  if (tStack) {
    tStack.innerHTML = TERRITORY_DATA.stack
      .map((s) => `<span class="stack-chip">${s}</span>`)
      .join('');
  }

  const timeline = document.getElementById('experience-timeline');
  if (timeline) {
    timeline.innerHTML = EXPERIENCE.map(
      (exp) => `
      <div class="timeline-row">
        <div class="timeline-period">${exp.period}</div>
        <div>
          <h3 class="timeline-role">${exp.role}</h3>
          <div class="timeline-org">${exp.organization} · ${exp.location}</div>
          <p class="timeline-impact">${exp.impact}</p>
          ${exp.highlight ? `<span class="timeline-badge">${exp.highlight}</span>` : ''}
        </div>
      </div>`
    ).join('');
  }

  const certsBar = document.getElementById('certs-bar');
  if (certsBar) {
    certsBar.innerHTML = PROFILE.certifications
      .map((c) => `<div class="cert-pill">◆ ${c}</div>`)
      .join('');
  }
}

function updateDossier(project: ProjectItem): void {
  const idx = document.getElementById('dossier-index');
  const cat = document.getElementById('dossier-category');
  const yr = document.getElementById('dossier-year');
  const title = document.getElementById('dossier-title');
  const sub = document.getElementById('dossier-subtitle');
  const sum = document.getElementById('dossier-summary');
  const arch = document.getElementById('dossier-architecture');
  const metrics = document.getElementById('dossier-metrics');
  const stack = document.getElementById('dossier-stack');
  const repo = document.getElementById('dossier-repo') as HTMLAnchorElement | null;

  if (idx) idx.textContent = project.index;
  if (cat) cat.textContent = project.category;
  if (yr) yr.textContent = project.year;
  if (title) title.textContent = project.title;
  if (sub) sub.textContent = project.subtitle;
  if (sum) sum.textContent = project.summary;
  if (arch) arch.textContent = project.architecture;
  if (repo) repo.href = project.repoUrl;

  if (metrics) {
    metrics.innerHTML = project.metrics
      .map(
        (m) => `
      <div class="metric-box">
        <strong>${m.value}</strong>
        <span>${m.label}</span>
      </div>`
      )
      .join('');
  }

  if (stack) {
    stack.innerHTML = project.stack
      .map((s) => `<span class="stack-chip">${s}</span>`)
      .join('');
  }
}

function init(): void {
  renderStaticContent();

  const canvas = document.getElementById('nexus-canvas') as HTMLCanvasElement | null;
  if (!canvas) return;

  const perfReadout = document.getElementById('perf-readout');
  const stateLabel = document.getElementById('territory-state-label');
  const playerPctEl = document.getElementById('territory-player-pct');
  const rivalPctEl = document.getElementById('territory-rival-pct');
  const loopsEl = document.getElementById('territory-loops');

  const engine = new NexusEngine(canvas, (territory, perf) => {
    if (perfReadout) {
      perfReadout.textContent = `${perf.fps} FPS · ${perf.frameTimeMs} ms · ${perf.drawCalls} DC`;
    }
    if (stateLabel) {
      stateLabel.textContent = territory.stateLabel;
      const isRival = territory.stateLabel.includes('BREACH');
      stateLabel.className = `tel-val ${isRival ? 'warn' : 'cyan'}`;
    }
    if (playerPctEl) playerPctEl.textContent = `${territory.playerPct}%`;
    if (rivalPctEl) rivalPctEl.textContent = `${territory.rivalPct}%`;
    if (loopsEl) loopsEl.textContent = String(territory.loopsClosed);
  });

  const syncScroll = () => {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    engine.setScrollProgress(window.scrollY / maxScroll);
  };
  window.addEventListener('scroll', syncScroll, { passive: true });
  syncScroll();

  document.getElementById('pulse-core-btn')?.addEventListener('click', () => {
    engine.boostHero();
  });

  document.getElementById('btn-snap-capture')?.addEventListener('click', () => {
    engine.triggerSnapCapture();
  });

  document.getElementById('btn-rival-raid')?.addEventListener('click', () => {
    engine.triggerRivalRaid();
  });

  document.getElementById('btn-reset-arena')?.addEventListener('click', () => {
    engine.resetTerritoryArena();
  });

  const archiveList = document.getElementById('archive-list');
  if (archiveList) {
    archiveList.innerHTML = PROJECTS.map(
      (p, i) => `
      <button
        type="button"
        class="archive-item ${i === 0 ? 'active' : ''}"
        role="option"
        aria-selected="${i === 0}"
        data-project-id="${p.id}"
      >
        <span class="archive-item-left">
          <span class="archive-item-idx">${p.index}</span>
          <span class="archive-item-title">${p.title}</span>
        </span>
        <span class="archive-item-cat">${p.category}</span>
      </button>`
    ).join('');

    updateDossier(PROJECTS[0]);
    engine.setArchiveMode(PROJECTS[0].morphMode);

    const selectProject = (id: string) => {
      const found = PROJECTS.find((p) => p.id === id);
      if (!found) return;
      updateDossier(found);
      engine.setArchiveMode(found.morphMode);
      archiveList.querySelectorAll('.archive-item').forEach((el) => {
        const isMatch = el.getAttribute('data-project-id') === id;
        el.classList.toggle('active', isMatch);
        el.setAttribute('aria-selected', String(isMatch));
      });
    };

    archiveList.addEventListener('click', (e) => {
      const target = (e.target as HTMLElement).closest<HTMLElement>('.archive-item');
      const id = target?.getAttribute('data-project-id');
      if (id) selectProject(id);
    });

    archiveList.addEventListener('mouseover', (e) => {
      const target = (e.target as HTMLElement).closest<HTMLElement>('.archive-item');
      const id = target?.getAttribute('data-project-id');
      if (id) selectProject(id);
    });
  }

  const copyBtn = document.getElementById('copy-email-btn');
  copyBtn?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(PROFILE.email);
      copyBtn.textContent = 'Copied to Clipboard ✓';
      setTimeout(() => {
        copyBtn.textContent = 'Copy Email';
      }, 2200);
    } catch {
      copyBtn.textContent = PROFILE.email;
    }
  });

  const sections = document.querySelectorAll<HTMLElement>('section, footer');
  const navLinks = document.querySelectorAll<HTMLAnchorElement>('.nav-link');

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          const rev = entry.target.querySelector('.reveal');
          rev?.classList.add('visible');

          const id = entry.target.id;
          navLinks.forEach((link) => {
            link.classList.toggle('active', link.getAttribute('data-section') === id);
          });
        }
      }
    },
    { threshold: 0.22 }
  );

  sections.forEach((sec) => observer.observe(sec));

  window.addEventListener('beforeunload', () => engine.dispose());
}

init();
