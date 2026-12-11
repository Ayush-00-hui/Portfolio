import './styles/main.css';
import { EXPERIENCE, LAB_PROJECTS, PROFILE, SKILL_NODES, WORLD_PROJECTS, type ProjectWorldMeta } from './data/nexusData';
import { analyzeSentiment, queryPortfolio, retrieveRecipe } from './ml/semanticEngine';
import { NexusEngine } from './webgl/NexusEngine';
import type { IndraViewMode } from './webgl/scenes/IndraWorld';

function renderStaticSections(): void {
  const labCards = document.getElementById('lab-cards');
  if (labCards) {
    labCards.innerHTML = LAB_PROJECTS.slice(2)
      .map(
        (p) => `
      <article class="mini-card">
        <div>
          <span class="mono-idx">${p.index} // ${p.category}</span>
          <h4>${p.title}</h4>
          <p>${p.summary}</p>
        </div>
        <div class="world-footer">
          <button type="button" class="btn-ghost sm" data-case-study="${p.id}">Case Study</button>
          <a href="${p.repoUrl}" target="_blank" rel="noopener noreferrer" class="ext-link">GitHub ↗</a>
        </div>
      </article>`
      )
      .join('');
  }

  const timeline = document.getElementById('exp-timeline');
  if (timeline) {
    timeline.innerHTML = EXPERIENCE.map(
      (e) => `
      <div class="exp-row">
        <div class="exp-period">${e.period}</div>
        <div>
          <h3 class="exp-role">${e.role}</h3>
          <div class="exp-org">${e.organization} · ${e.location}</div>
          <p class="exp-impact">${e.impact}</p>
          ${e.highlight ? `<span class="exp-badge">${e.highlight}</span>` : ''}
        </div>
      </div>`
    ).join('');
  }

  const edu = document.getElementById('edu-text');
  if (edu) edu.textContent = PROFILE.education;

  const certs = document.getElementById('certs-list');
  if (certs) {
    certs.innerHTML = PROFILE.certifications.map((c) => `<div class="cert-item">◆ ${c}</div>`).join('');
  }
}

function setupSkillsGraph(): void {
  const nodesEl = document.getElementById('skills-nodes');
  const linkedEl = document.getElementById('skills-linked');
  if (!nodesEl || !linkedEl) return;

  const allProjects = [...WORLD_PROJECTS, ...LAB_PROJECTS];

  const renderLinked = (skillId: string) => {
    const skill = SKILL_NODES.find((s) => s.id === skillId) ?? SKILL_NODES[0];
    nodesEl.querySelectorAll('.skill-btn').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-skill-id') === skill.id);
    });
    const matched = allProjects.filter((p) => skill.projects.includes(p.id));
    linkedEl.innerHTML = `
      <span class="tel-k">${skill.domain.toUpperCase()}</span>
      <h3 style="margin:4px 0 12px;font-family:var(--font-display)">${skill.label}</h3>
      ${matched
        .map(
          (p) => `
        <div class="linked-proj-item">
          <strong>${p.title}</strong> <span style="color:var(--ink-muted);font-size:12px;">— ${p.subtitle}</span><br/>
          <a href="${p.repoUrl}" target="_blank" rel="noopener noreferrer" class="ext-link">Repository ↗</a>
        </div>`
        )
        .join('')}
    `;
  };

  nodesEl.innerHTML = SKILL_NODES.map(
    (s, i) => `
    <button type="button" class="skill-btn ${i === 0 ? 'active' : ''}" data-skill-id="${s.id}">
      ${s.label}
    </button>`
  ).join('');

  nodesEl.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('.skill-btn');
    const id = btn?.getAttribute('data-skill-id');
    if (id) renderLinked(id);
  });

  renderLinked(SKILL_NODES[0].id);
}

function setupInteractiveDemos(): void {
  const ragInput = document.getElementById('rag-input') as HTMLInputElement | null;
  const ragOut = document.getElementById('rag-output');
  const runRag = () => {
    if (!ragInput || !ragOut) return;
    const res = retrieveRecipe(ragInput.value);
    ragOut.innerHTML = `
      <strong style="color:var(--blue)">MATCH (${res.similarity}): ${res.title}</strong><br/>
      <span style="color:var(--ink-muted)">${res.summary}</span><br/>
      <span style="color:var(--amber)">Matched tokens: ${res.matchedTokens.join(', ') || 'semantic fallback'}</span>
    `;
  };
  document.getElementById('rag-run-btn')?.addEventListener('click', runRag);
  runRag();

  const sentInput = document.getElementById('sent-input') as HTMLInputElement | null;
  const sentOut = document.getElementById('sent-output');
  const runSent = () => {
    if (!sentInput || !sentOut) return;
    const res = analyzeSentiment(sentInput.value);
    const color = res.label === 'Positive' ? 'var(--green)' : res.label === 'Negative' ? 'var(--red)' : 'var(--amber)';
    sentOut.innerHTML = `
      <strong style="color:${color}">${res.label.toUpperCase()} (${res.confidence}% confidence)</strong><br/>
      <span style="color:var(--ink-muted)">Tokens (${res.tokens.length}): ${res.tokens.slice(0, 8).join(' · ')}</span><br/>
      <span style="color:var(--cyan)">Signals: +[${res.positiveHits.join(', ') || 'none'}] -[${res.negativeHits.join(', ') || 'none'}]</span>
    `;
  };
  document.getElementById('sent-run-btn')?.addEventListener('click', runSent);
  runSent();
}

function setupModalAndAssistant(): void {
  const backdrop = document.getElementById('modal-backdrop');
  const modalTitle = document.getElementById('modal-title');
  const modalBody = document.getElementById('modal-body');
  const allProjects: ProjectWorldMeta[] = [...WORLD_PROJECTS, ...LAB_PROJECTS];

  const openModal = (title: string, html: string) => {
    if (!backdrop || !modalTitle || !modalBody) return;
    modalTitle.textContent = title;
    modalBody.innerHTML = html;
    backdrop.hidden = false;
  };
  const closeModal = () => {
    if (backdrop) backdrop.hidden = true;
  };

  document.getElementById('modal-close-btn')?.addEventListener('click', closeModal);
  backdrop?.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });

  document.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-case-study]');
    const id = btn?.getAttribute('data-case-study');
    if (!id) return;
    const proj = allProjects.find((p) => p.id === id);
    if (!proj) return;

    openModal(
      `${proj.index} // ${proj.title}`,
      `
      <p style="color:var(--blue);font-family:var(--font-mono);font-size:12px;">${proj.subtitle}</p>
      <p>${proj.summary}</p>
      <h4 style="color:var(--ink);margin:14px 0 4px;">Verified Contribution</h4>
      <p>${proj.contribution}</p>
      <h4 style="color:var(--ink);margin:14px 0 4px;">Architecture</h4>
      <p>${proj.architecture}</p>
      ${proj.disclaimer ? `<p style="color:var(--amber);font-size:12px;">Note: ${proj.disclaimer}</p>` : ''}
      <p style="font-family:var(--font-mono);font-size:12px;margin-top:14px;">Stack: ${proj.stack.join(' · ')}</p>
      <a href="${proj.repoUrl}" target="_blank" rel="noopener noreferrer" class="btn-primary sm" style="margin-top:12px;">Open Repository ↗</a>
    `
    );
  });

  const openResume = () => {
    openModal(
      'AYUSH ARYA — VERIFIED RÉSUMÉ',
      `
      <p><strong>${PROFILE.roleLine}</strong><br/>${PROFILE.location} · ${PROFILE.education}</p>
      <h4 style="color:var(--ink);margin:14px 0 6px;">Experience</h4>
      ${EXPERIENCE.map((e) => `<p><strong>${e.role}</strong> — ${e.organization} (${e.period})<br/>${e.impact}</p>`).join('')}
      <h4 style="color:var(--ink);margin:14px 0 6px;">Certifications</h4>
      ${PROFILE.certifications.map((c) => `<p>◆ ${c}</p>`).join('')}
      <div style="display:flex;gap:10px;margin-top:16px;">
        <a href="${PROFILE.github}" target="_blank" rel="noopener noreferrer" class="btn-primary sm">GitHub ↗</a>
        <a href="${PROFILE.linkedin}" target="_blank" rel="noopener noreferrer" class="btn-ghost sm">LinkedIn ↗</a>
      </div>
    `
    );
  };

  document.getElementById('open-resume-btn')?.addEventListener('click', openResume);
  document.getElementById('footer-resume-btn')?.addEventListener('click', openResume);

  // Ask Portfolio Drawer
  const askDrawer = document.getElementById('ask-drawer');
  const askInput = document.getElementById('ask-input') as HTMLInputElement | null;
  const askResults = document.getElementById('ask-results');

  document.getElementById('ask-fab')?.addEventListener('click', () => {
    if (askDrawer) askDrawer.hidden = !askDrawer.hidden;
  });
  document.getElementById('ask-close-btn')?.addEventListener('click', () => {
    if (askDrawer) askDrawer.hidden = true;
  });

  const runSearch = () => {
    if (!askInput || !askResults) return;
    const hits = queryPortfolio(askInput.value, 3);
    if (hits.length === 0) {
      askResults.innerHTML = `<div class="ask-hit">Try querying: <em>robotics, PPO, PostGIS, 300+ requests, OpenCV, Docker</em>.</div>`;
      return;
    }
    askResults.innerHTML = hits
      .map(
        (h) => `
      <div class="ask-hit">
        <strong style="color:var(--blue)">${h.doc.title}</strong><br/>
        <span style="color:var(--ink-muted);font-size:11px;">${h.doc.category} · Matched: ${h.matchedTerms.join(', ')}</span>
        ${h.doc.url ? `<br/><a href="${h.doc.url}" target="_blank" rel="noopener noreferrer" class="ext-link">Open Repo ↗</a>` : ''}
      </div>`
      )
      .join('');
  };
  document.getElementById('ask-send-btn')?.addEventListener('click', runSearch);
  askInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') runSearch();
  });
}

function init(): void {
  renderStaticSections();
  setupSkillsGraph();
  setupInteractiveDemos();
  setupModalAndAssistant();

  const canvas = document.getElementById('nexus-canvas') as HTMLCanvasElement | null;
  const perfReadout = document.getElementById('perf-readout');
  const skipBtn = document.getElementById('skip-intro-btn');

  let engine: NexusEngine | null = null;
  if (canvas) {
    try {
      engine = new NexusEngine(canvas, (t) => {
        if (perfReadout) {
          perfReadout.textContent = `${t.perf.fps} FPS · ${t.perf.frameTimeMs} ms · ${t.perf.drawCalls} DC`;
        }
        if (t.introDone && skipBtn) skipBtn.classList.add('hidden');

        const indraState = document.getElementById('indra-state');
        const indraLat = document.getElementById('indra-lat');
        const indraClr = document.getElementById('indra-clr');
        const indraMu = document.getElementById('indra-mu');
        if (indraState) indraState.textContent = t.indra.modeLabel;
        if (indraLat) indraLat.textContent = `${t.indra.planningMs.toFixed(1)} ms`;
        if (indraClr) indraClr.textContent = `${t.indra.clearanceMin.toFixed(2)} m`;
        if (indraMu) indraMu.textContent = t.indra.frictionMu.toFixed(2);

        const terrState = document.getElementById('terr-state');
        const terrP = document.getElementById('terr-player');
        const terrR = document.getElementById('terr-rival');
        const terrL = document.getElementById('terr-loops');
        if (terrState) terrState.textContent = t.territory.stateLabel;
        if (terrP) terrP.textContent = `${t.territory.playerPct}%`;
        if (terrR) terrR.textContent = `${t.territory.rivalPct}%`;
        if (terrL) terrL.textContent = String(t.territory.loopsClosed);

        const trMode = document.getElementById('traffic-mode-label');
        const trWait = document.getElementById('traffic-wait');
        const trTput = document.getElementById('traffic-tput');
        const trDens = document.getElementById('traffic-density');
        if (trMode) trMode.textContent = t.traffic.mode;
        if (trWait) trWait.textContent = `${t.traffic.avgWaitSec} s`;
        if (trTput) trTput.textContent = `${t.traffic.throughputIdx.toFixed(2)}×`;
        if (trDens) trDens.textContent = t.traffic.densityLabel;
      });
    } catch {
      if (perfReadout) perfReadout.textContent = '2D FALLBACK MODE';
      skipBtn?.classList.add('hidden');
    }
  }

  const anchorIds = ['hero', 'indra', 'territory', 'traffic', 'ulpin', 'crudeflow', 'ai-lab', 'contact'];
  const anchorEls = anchorIds.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => el !== null);

  const syncScroll = () => {
    const y = window.scrollY;
    let stage = 0;
    for (let i = 0; i < anchorEls.length - 1; i++) {
      const topA = anchorEls[i].offsetTop;
      const topB = anchorEls[i + 1].offsetTop;
      if (y >= topA && y <= topB) {
        stage = i + (y - topA) / Math.max(1, topB - topA);
        break;
      }
      if (y > topB) stage = i + 1;
    }
    engine?.setWorldStage(stage);
  };
  window.addEventListener('scroll', syncScroll, { passive: true });
  syncScroll();

  skipBtn?.addEventListener('click', () => {
    engine?.skipIntro();
    skipBtn.classList.add('hidden');
  });
  document.getElementById('pulse-artifact-btn')?.addEventListener('click', () => engine?.pulseArtifact());

  // INDRA Controls
  document.querySelectorAll<HTMLElement>('[data-indra-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-indra-view') as IndraViewMode;
      engine?.setIndraView(mode);
      document.querySelectorAll('[data-indra-view]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });
  let monsoon = false;
  document.getElementById('indra-monsoon-btn')?.addEventListener('click', (e) => {
    monsoon = !monsoon;
    engine?.setIndraMonsoon(monsoon);
    (e.currentTarget as HTMLElement).classList.toggle('active', monsoon);
  });
  document.getElementById('indra-watchdog-btn')?.addEventListener('click', () => engine?.triggerIndraWatchdog());

  // Territory Controls
  document.getElementById('terr-snap-btn')?.addEventListener('click', () => engine?.triggerTerritorySnap());
  document.getElementById('terr-raid-btn')?.addEventListener('click', () => engine?.triggerTerritoryRaid());
  document.getElementById('terr-reset-btn')?.addEventListener('click', () => engine?.resetTerritory());

  // Traffic RL Controls
  const ppoBtn = document.getElementById('traffic-ppo-btn');
  const fixBtn = document.getElementById('traffic-fixed-btn');
  ppoBtn?.addEventListener('click', () => {
    engine?.setTrafficPpo(true);
    ppoBtn.classList.add('active');
    fixBtn?.classList.remove('active');
  });
  fixBtn?.addEventListener('click', () => {
    engine?.setTrafficPpo(false);
    fixBtn.classList.add('active');
    ppoBtn?.classList.remove('active');
  });
  let rushHour = false;
  document.getElementById('traffic-dense-btn')?.addEventListener('click', (e) => {
    rushHour = !rushHour;
    engine?.setTrafficDensity(rushHour ? 1.45 : 1.0);
    (e.currentTarget as HTMLElement).classList.toggle('active', rushHour);
  });

  // 3D-ULPIN Explode Slider
  document.getElementById('ulpin-explode-range')?.addEventListener('input', (e) => {
    const val = parseFloat((e.target as HTMLInputElement).value);
    engine?.setUlpinExplode(val);
  });

  // CrudeFlow Globe
  document.querySelectorAll<HTMLElement>('[data-chokepoint]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-chokepoint'));
      engine?.focusGlobeChokepoint(idx);
      document.querySelectorAll('[data-chokepoint]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });
  let crisis = false;
  document.getElementById('crudeflow-crisis-btn')?.addEventListener('click', (e) => {
    crisis = !crisis;
    engine?.setGlobeCrisis(crisis);
    (e.currentTarget as HTMLElement).classList.toggle('active', crisis);
  });

  // Mobile Menu
  const menuBtn = document.getElementById('mobile-menu-btn');
  const drawer = document.getElementById('mobile-drawer');
  menuBtn?.addEventListener('click', () => {
    if (!drawer) return;
    const isHidden = drawer.hidden;
    drawer.hidden = !isHidden;
    menuBtn.setAttribute('aria-expanded', String(isHidden));
  });
  drawer?.querySelectorAll('a').forEach((a) => {
    a.addEventListener('click', () => {
      drawer.hidden = true;
      menuBtn?.setAttribute('aria-expanded', 'false');
    });
  });

  // Copy Email
  const copyBtn = document.getElementById('copy-email-btn');
  copyBtn?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(PROFILE.email);
      copyBtn.textContent = 'Copied ✓';
      setTimeout(() => { copyBtn.textContent = 'Copy Email'; }, 2200);
    } catch {
      copyBtn.textContent = PROFILE.email;
    }
  });

  // Reveal & Nav Highlight
  const sections = document.querySelectorAll<HTMLElement>('section, footer');
  const navLinks = document.querySelectorAll<HTMLAnchorElement>('.nav-link');
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.querySelector('.reveal')?.classList.add('visible');
          const id = entry.target.id;
          navLinks.forEach((l) => l.classList.toggle('active', l.getAttribute('data-sec') === id));
        }
      }
    },
    { threshold: 0.2 }
  );
  sections.forEach((s) => observer.observe(s));

  window.addEventListener('beforeunload', () => engine?.dispose());
}

init();
