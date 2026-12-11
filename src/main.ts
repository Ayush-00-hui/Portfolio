import './styles/main.css';
import gsap from 'gsap';
import {
  CASE_STUDIES,
  CERTIFICATIONS,
  DESI_HIPHOP_TRACKS,
  EXPERIENCE,
  IDENTITY,
  TECHNICAL_SKILLS,
} from './data/theOtherSideData';
import { NexusEngine } from './webgl/NexusEngine';
import type { RobotExpression } from './webgl/scenes/CompanionRobot';

function renderStaticContent(): void {
  const whoBody = document.getElementById('who-body');
  const whoMeta = document.getElementById('who-meta');
  if (whoBody) whoBody.textContent = IDENTITY.whoAmI;
  if (whoMeta) whoMeta.textContent = IDENTITY.whoMeta;

  const expList = document.getElementById('exp-list');
  if (expList) {
    expList.innerHTML = EXPERIENCE.map(
      (e) => `
      <div class="exp-row">
        <div class="exp-period">${e.period}</div>
        <div>
          <h3 class="exp-role">${e.role}</h3>
          <div class="exp-org">${e.organization} · ${e.location}</div>
          <p class="exp-sum">${e.summary}</p>
          ${e.highlight ? `<span class="exp-hl">${e.highlight}</span>` : ''}
        </div>
      </div>`
    ).join('');
  }

  const skillsGrid = document.getElementById('skills-grid');
  if (skillsGrid) {
    skillsGrid.innerHTML = TECHNICAL_SKILLS.map(
      (s) => `
      <div class="skill-col">
        <h4>${s.group}</h4>
        <p>${s.items.join(' · ')}</p>
      </div>`
    ).join('');
  }

  const certsStack = document.getElementById('certs-stack');
  if (certsStack) {
    certsStack.innerHTML = CERTIFICATIONS.map((c) => `<div class="cert-row">◆ ${c}</div>`).join('');
  }
}

function setupTerritoryDraw(engine: NexusEngine | null, updateArea: (a: number) => void): void {
  const canvas = document.getElementById('terr-draw-canvas') as HTMLCanvasElement | null;
  const clearBtn = document.getElementById('terr-draw-clear');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const pts: { x: number; y: number }[] = [];

  const redraw = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'rgba(244,241,234,0.08)';
    for (let x = 0; x < canvas.width; x += 38) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke(); }
    for (let y = 0; y < canvas.height; y += 34) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke(); }

    if (pts.length > 0) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      if (pts.length >= 3) {
        ctx.closePath();
        ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
        ctx.fill();
      }
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.stroke();
      for (const p of pts) {
        ctx.fillStyle = '#f4f1ea';
        ctx.beginPath(); ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2); ctx.fill();
      }
    }
  };

  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    pts.push({ x, y });
    redraw();

    if (pts.length >= 3 && engine) {
      const worldCoords: [number, number][] = pts.map((p) => [
        ((p.x / canvas.width) - 0.5) * 7.5,
        ((p.y / canvas.height) - 0.5) * 7.5,
      ]);
      const area = engine.extrudeCustomPolygon(worldCoords);
      updateArea(area);
    }
  });

  clearBtn?.addEventListener('click', () => {
    pts.length = 0;
    redraw();
  });
  redraw();
}

function setupModals(): void {
  const backdrop = document.getElementById('modal-backdrop');
  const titleEl = document.getElementById('modal-title');
  const bodyEl = document.getElementById('modal-body');

  const openModal = (title: string, html: string) => {
    if (!backdrop || !titleEl || !bodyEl) return;
    titleEl.textContent = title;
    bodyEl.innerHTML = html;
    backdrop.hidden = false;
  };
  const closeModal = () => {
    if (backdrop) backdrop.hidden = true;
    if (window.location.hash.startsWith('#case-study=')) history.replaceState(null, '', '#territory');
  };

  document.getElementById('modal-close-btn')?.addEventListener('click', closeModal);
  backdrop?.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  const openStudy = (id: 'territory-runner' | '3d-ulpin') => {
    const s = CASE_STUDIES[id];
    history.replaceState(null, '', `#case-study=${id}`);
    openModal(
      `${s.index} // ${s.title}`,
      `
      <p style="color:var(--ink);font-size:15.5px;"><strong>${s.oneLiner}</strong></p>
      <div class="study-shots">
        ${s.screenshots.map((sc) => `<figure><img src="${sc.src}" alt="${sc.caption}" loading="lazy" /><figcaption>${sc.caption}</figcaption></figure>`).join('')}
      </div>
      <h4 style="color:var(--amber);margin:14px 0 4px;">Problem &amp; Objective</h4><p>${s.problem}</p>
      <h4 style="color:var(--amber);margin:14px 0 4px;">User Workflow</h4><p>${s.workflow}</p>
      <h4 style="color:var(--amber);margin:14px 0 4px;">Architecture</h4><ul>${s.architecture.map((a) => `<li>${a}</li>`).join('')}</ul>
      <h4 style="color:var(--amber);margin:14px 0 4px;">Technical Challenges</h4><p>${s.challenges}</p>
      <h4 style="color:var(--amber);margin:14px 0 4px;">Verified Contribution</h4><p>${s.contribution}</p>
      <p style="font-family:var(--font-mono);font-size:12px;">Technologies: ${s.technologies.join(' · ')}</p>
      <a href="${s.repoUrl}" target="_blank" rel="noopener noreferrer" class="btn-solid sm" style="margin-top:10px;">Open Repository ↗</a>
    `
    );
  };

  document.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-open-study]');
    const id = btn?.getAttribute('data-open-study') as 'territory-runner' | '3d-ulpin' | null;
    if (id && CASE_STUDIES[id]) openStudy(id);
  });

  if (window.location.hash === '#case-study=territory-runner') openStudy('territory-runner');
  if (window.location.hash === '#case-study=3d-ulpin') openStudy('3d-ulpin');

  const openResume = () => {
    openModal(
      'AYUSH ARYA — VERIFIED RÉSUMÉ',
      `
      <p><strong>${IDENTITY.heroRole}</strong><br/>Delhi, India · B.Tech CSE (AI &amp; ML), PIET (Expected 2028)</p>
      <h4 style="color:var(--amber);margin:14px 0 6px;">Experience</h4>
      ${EXPERIENCE.map((e) => `<p><strong>${e.role}</strong> — ${e.organization} (${e.period})<br/>${e.summary}</p>`).join('')}
      <h4 style="color:var(--amber);margin:14px 0 6px;">Certifications</h4>
      ${CERTIFICATIONS.map((c) => `<p>◆ ${c}</p>`).join('')}
      <div style="display:flex;gap:10px;margin-top:14px;">
        <a href="${IDENTITY.github}" target="_blank" rel="noopener noreferrer" class="btn-solid sm">GitHub ↗</a>
        <a href="${IDENTITY.linkedin}" target="_blank" rel="noopener noreferrer" class="btn-outline">LinkedIn ↗</a>
      </div>
    `
    );
  };

  document.getElementById('open-resume-btn')?.addEventListener('click', openResume);
  document.getElementById('who-resume-btn')?.addEventListener('click', openResume);
  document.getElementById('footer-resume-btn')?.addEventListener('click', openResume);
}

function init(): void {
  renderStaticContent();
  setupModals();

  // Synchronized Hero GSAP Entry Reveal
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reducedMotion) {
    gsap.from(['#hero-role', '#hero-name', '#hero-lead', '.hero-cta', '.scroll-invite'], {
      y: 24,
      opacity: 0,
      duration: 0.9,
      stagger: 0.14,
      delay: 1.0,
      ease: 'power3.out',
    });
  }

  const canvas = document.getElementById('nexus-canvas') as HTMLCanvasElement | null;
  const skipBtn = document.getElementById('skip-intro-btn');
  const bubbleEl = document.getElementById('robot-bubble');

  let engine: NexusEngine | null = null;
  if (canvas) {
    try {
      engine = new NexusEngine(
        canvas,
        () => skipBtn?.classList.add('hidden'),
        (msg) => {
          if (!bubbleEl) return;
          if (msg) {
            bubbleEl.textContent = msg;
            bubbleEl.hidden = false;
          } else {
            bubbleEl.hidden = true;
          }
        }
      );
    } catch {
      document.body.classList.add('plain-view');
      skipBtn?.classList.add('hidden');
    }
  }

  // Exact DOM Section Anchor Sync
  const anchorIds = ['arrival', 'who-i-am', 'territory', 'ulpin', 'robot', 'after-hours', 'experience'];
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

  const plainBtn = document.getElementById('plain-view-btn');
  plainBtn?.addEventListener('click', () => {
    const on = document.body.classList.toggle('plain-view');
    plainBtn.setAttribute('aria-pressed', String(on));
  });

  // Territory Runner Controls
  const areaEl = document.getElementById('terr-area');
  const updateArea = (a: number) => {
    if (areaEl) areaEl.textContent = `${a.toLocaleString()} m² demo polygon`;
  };
  setupTerritoryDraw(engine, updateArea);

  document.getElementById('terr-run-btn')?.addEventListener('click', () => {
    engine?.startTerritoryRun();
    if (engine) updateArea(engine.getTerritoryState().areaSqM);
  });
  document.getElementById('terr-topdown-btn')?.addEventListener('click', (e) => {
    const on = engine?.toggleTerritoryTopDown() ?? false;
    (e.currentTarget as HTMLElement).classList.toggle('active', on);
  });
  document.getElementById('terr-draw-btn')?.addEventListener('click', (e) => {
    const box = document.getElementById('terr-draw-box');
    if (box) {
      box.hidden = !box.hidden;
      (e.currentTarget as HTMLElement).classList.toggle('active', !box.hidden);
    }
  });
  document.querySelectorAll<HTMLElement>('[data-phone-scr]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.getAttribute('data-phone-scr') as 'map' | 'live' | 'home';
      engine?.setPhoneScreen(m);
    });
  });
  document.getElementById('terr-reset-btn')?.addEventListener('click', () => {
    engine?.resetTerritory();
    if (engine) updateArea(engine.getTerritoryState().areaSqM);
  });

  // 3D ULPIN Controls
  const explodeInput = document.getElementById('ulpin-explode') as HTMLInputElement | null;
  explodeInput?.addEventListener('input', () => engine?.setUlpinExplode(parseFloat(explodeInput.value)));
  document.querySelectorAll<HTMLElement>('[data-ulpin-floor]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const v = btn.getAttribute('data-ulpin-floor');
      engine?.selectUlpinFloor(v === 'all' ? null : Number(v));
      document.querySelectorAll('[data-ulpin-floor]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });
  let is2D = false;
  document.getElementById('ulpin-2d-btn')?.addEventListener('click', (e) => {
    is2D = !is2D;
    engine?.setUlpin2D(is2D);
    (e.currentTarget as HTMLElement).classList.toggle('active', is2D);
  });
  let showUg = true;
  document.getElementById('ulpin-ug-btn')?.addEventListener('click', (e) => {
    showUg = !showUg;
    engine?.setUlpinUnderground(showUg);
    (e.currentTarget as HTMLElement).classList.toggle('active', showUg);
  });
  document.getElementById('ulpin-rot-btn')?.addEventListener('click', () => engine?.rotateUlpin(Math.PI / 4));
  document.getElementById('ulpin-reset-btn')?.addEventListener('click', () => {
    engine?.resetUlpin();
    if (explodeInput) explodeInput.value = '0.2';
  });

  // Companion Robot Expressions
  document.getElementById('robot-poke-btn')?.addEventListener('click', () => engine?.pokeRobot());
  document.querySelectorAll<HTMLElement>('[data-exp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const exp = btn.getAttribute('data-exp') as RobotExpression;
      engine?.setRobotExpression(exp);
      document.querySelectorAll('[data-exp]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  // AFTER HOURS — Desi Hip-Hop Crate
  const crate = document.getElementById('track-crate');
  if (crate) {
    crate.innerHTML = DESI_HIPHOP_TRACKS.map(
      (t, i) => `
      <div class="track-row ${i === 0 ? 'active' : ''}" data-track-id="${t.id}">
        <div>
          <strong>${t.title}</strong>
          <span>${t.artists}</span>
        </div>
        <div class="track-links">
          <a href="${t.spotifySearchUrl}" target="_blank" rel="noopener noreferrer">Spotify ↗</a>
          <a href="${t.youtubeSearchUrl}" target="_blank" rel="noopener noreferrer">YouTube ↗</a>
        </div>
      </div>`
    ).join('');

    crate.addEventListener('click', (e) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>('.track-row');
      const id = row?.getAttribute('data-track-id');
      if (!id) return;
      const track = DESI_HIPHOP_TRACKS.find((t) => t.id === id);
      if (track) {
        engine?.setStudioAccent(track.accentHex);
        engine?.setDecorativeSpin(true);
        crate.querySelectorAll('.track-row').forEach((r) => r.classList.toggle('active', r.getAttribute('data-track-id') === id));
      }
    });
  }

  let decSpin = false;
  document.getElementById('vinyl-spin-btn')?.addEventListener('click', (e) => {
    decSpin = !decSpin;
    engine?.setDecorativeSpin(decSpin);
    (e.currentTarget as HTMLElement).classList.toggle('active', decSpin);
  });

  const audioInput = document.getElementById('local-audio-input') as HTMLInputElement | null;
  const stopAudioBtn = document.getElementById('stop-audio-btn');
  audioInput?.addEventListener('change', () => {
    const file = audioInput.files?.[0];
    if (file && engine) {
      engine.loadLocalAudio(file);
      if (stopAudioBtn) stopAudioBtn.hidden = false;
    }
  });
  stopAudioBtn?.addEventListener('click', () => {
    engine?.stopLocalAudio();
    stopAudioBtn.hidden = true;
  });

  // Glass Display Case (Voxel Easter Egg)
  const sbHud = document.getElementById('sandbox-hud');
  document.getElementById('open-sandbox-btn')?.addEventListener('click', () => {
    engine?.setSandboxActive(true);
    document.body.classList.add('sandbox-mode');
    if (sbHud) sbHud.hidden = false;
  });
  document.getElementById('exit-sandbox-btn')?.addEventListener('click', () => {
    engine?.setSandboxActive(false);
    document.body.classList.remove('sandbox-mode');
    if (sbHud) sbHud.hidden = true;
  });
  document.getElementById('sb-add-btn')?.addEventListener('click', () => engine?.sandboxAdd());
  document.getElementById('sb-rem-btn')?.addEventListener('click', () => engine?.sandboxRemove());
  document.getElementById('sb-light-btn')?.addEventListener('click', () => engine?.sandboxDayNight());
  document.getElementById('sb-rot-btn')?.addEventListener('click', () => engine?.sandboxRotate());
  document.getElementById('sb-reset-btn')?.addEventListener('click', () => engine?.sandboxReset());

  // Mobile Menu & Copy Email
  const menuBtn = document.getElementById('mobile-menu-btn');
  const drawer = document.getElementById('mobile-drawer');
  menuBtn?.addEventListener('click', () => {
    if (!drawer) return;
    const h = drawer.hidden;
    drawer.hidden = !h;
    menuBtn.setAttribute('aria-expanded', String(h));
  });
  drawer?.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => { drawer.hidden = true; }));

  const copyBtn = document.getElementById('copy-email-btn');
  copyBtn?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(IDENTITY.email);
      copyBtn.textContent = 'Copied ✓';
      setTimeout(() => { copyBtn.textContent = 'Copy Email'; }, 2000);
    } catch {
      copyBtn.textContent = IDENTITY.email;
    }
  });

  window.addEventListener('beforeunload', () => engine?.dispose());
}

init();
