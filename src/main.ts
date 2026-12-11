import './styles/main.css';
import {
  AFTER_HOURS_COLLECTION,
  CASE_STUDIES,
  CERTIFICATIONS,
  EXPERIENCE,
  IDENTITY,
  ROBOTICS_WORKSHOP,
  TECHNICAL_SKILLS,
} from './data/theOtherSideData';
import { AfterHoursAudio } from './audio/AfterHoursAudio';
import { NexusEngine } from './webgl/NexusEngine';

function renderVerifiedContent(): void {
  const bio = document.getElementById('about-bio');
  if (bio) bio.textContent = IDENTITY.aboutBio;

  const devlog = document.getElementById('workshop-devlog');
  if (devlog) {
    devlog.innerHTML = ROBOTICS_WORKSHOP.devLog
      .map((d) => `<div><strong>${d.date}:</strong> ${d.note}</div>`)
      .join('');
  }

  const musicList = document.getElementById('music-list');
  if (musicList) {
    musicList.innerHTML = AFTER_HOURS_COLLECTION.map(
      (m) => `
      <div class="music-row">
        <div>
          <strong>${m.artist}</strong>
          <span>${m.vibe} — ${m.note}</span>
        </div>
        <a href="${m.spotifyUrl}" target="_blank" rel="noopener noreferrer" class="text-link">Spotify ↗</a>
      </div>`
    ).join('');
  }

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

function setupDrawCanvas(): void {
  const canvas = document.getElementById('terr-draw-canvas') as HTMLCanvasElement | null;
  const clearBtn = document.getElementById('terr-draw-clear');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const pts: { x: number; y: number }[] = [];

  const redraw = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Subtle city grid
    ctx.strokeStyle = 'rgba(243,239,230,0.08)';
    for (let x = 0; x < canvas.width; x += 34) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 34) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
    }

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
        ctx.fillStyle = '#f3efe6';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    pts.push({ x, y });
    redraw();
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
    if (window.location.hash.startsWith('#case-study=')) {
      history.replaceState(null, '', '#territory');
    }
  };

  document.getElementById('modal-close-btn')?.addEventListener('click', closeModal);
  backdrop?.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  const openCaseStudy = (id: 'territory-runner' | '3d-ulpin') => {
    const s = CASE_STUDIES[id];
    history.replaceState(null, '', `#case-study=${id}`);
    openModal(
      `${s.index} // ${s.title}`,
      `
      <p style="color:var(--ink);font-size:15.5px;"><strong>${s.oneLiner}</strong></p>
      <div class="study-shots">
        ${s.screenshots
          .map(
            (sc) => `
          <figure>
            <img src="${sc.src}" alt="${sc.caption}" loading="lazy" />
            <figcaption>${sc.caption}</figcaption>
          </figure>`
          )
          .join('')}
      </div>
      <h4 style="color:var(--amber);margin:14px 0 4px;">Problem &amp; Objective</h4>
      <p>${s.problem}</p>
      <h4 style="color:var(--amber);margin:14px 0 4px;">User Workflow</h4>
      <p>${s.workflow}</p>
      <h4 style="color:var(--amber);margin:14px 0 4px;">Architecture</h4>
      <ul>${s.architecture.map((a) => `<li>${a}</li>`).join('')}</ul>
      <h4 style="color:var(--amber);margin:14px 0 4px;">Technical Challenges</h4>
      <p>${s.challenges}</p>
      <h4 style="color:var(--amber);margin:14px 0 4px;">Verified Contribution</h4>
      <p>${s.contribution}</p>
      <p style="font-family:var(--font-mono);font-size:12px;">Technologies: ${s.technologies.join(' · ')}</p>
      <a href="${s.repoUrl}" target="_blank" rel="noopener noreferrer" class="btn-solid sm" style="margin-top:10px;">Open Repository ↗</a>
    `
    );
  };

  document.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-open-study]');
    const id = btn?.getAttribute('data-open-study') as 'territory-runner' | '3d-ulpin' | null;
    if (id && CASE_STUDIES[id]) openCaseStudy(id);
  });

  if (window.location.hash === '#case-study=territory-runner') openCaseStudy('territory-runner');
  if (window.location.hash === '#case-study=3d-ulpin') openCaseStudy('3d-ulpin');

  const openResume = () => {
    openModal(
      'AYUSH ARYA — VERIFIED RÉSUMÉ',
      `
      <p><strong>${IDENTITY.heroSubheading}</strong><br/>Delhi, India · B.Tech CSE (AI &amp; ML), PIET (Expected 2028)</p>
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
  document.getElementById('footer-resume-btn')?.addEventListener('click', openResume);
}

function init(): void {
  renderVerifiedContent();
  setupDrawCanvas();
  setupModals();

  const audio = new AfterHoursAudio();
  const canvas = document.getElementById('nexus-canvas') as HTMLCanvasElement | null;
  const skipBtn = document.getElementById('skip-intro-btn');

  let engine: NexusEngine | null = null;
  if (canvas) {
    try {
      engine = new NexusEngine(canvas, audio, (introDone) => {
        if (introDone && skipBtn) skipBtn.classList.add('hidden');
      });
    } catch {
      document.body.classList.add('plain-view');
      skipBtn?.classList.add('hidden');
    }
  }

  // Exact DOM section anchor sync
  const anchorIds = ['arrival', 'who-i-am', 'territory', 'ulpin', 'workshop', 'after-hours', 'experience'];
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

  // Recruiter / Plain View toggle
  const plainBtn = document.getElementById('plain-view-btn');
  plainBtn?.addEventListener('click', () => {
    const isPlain = document.body.classList.toggle('plain-view');
    plainBtn.setAttribute('aria-pressed', String(isPlain));
  });

  // Territory Runner controls
  document.getElementById('terr-capture-btn')?.addEventListener('click', () => {
    engine?.triggerTerritoryCapture();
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
  document.getElementById('terr-reset-btn')?.addEventListener('click', () => engine?.resetTerritory());

  // 3D ULPIN controls
  const explodeInput = document.getElementById('ulpin-explode') as HTMLInputElement | null;
  explodeInput?.addEventListener('input', () => {
    engine?.setUlpinExplode(parseFloat(explodeInput.value));
  });
  document.querySelectorAll<HTMLElement>('[data-ulpin-floor]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.getAttribute('data-ulpin-floor');
      engine?.selectUlpinFloor(val === 'all' ? null : Number(val));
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
    (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(showUg));
  });
  document.getElementById('ulpin-rot-btn')?.addEventListener('click', () => engine?.rotateUlpin(Math.PI / 4));
  document.getElementById('ulpin-reset-btn')?.addEventListener('click', () => {
    engine?.resetUlpin();
    if (explodeInput) explodeInput.value = '0.25';
  });

  // Robotics Workshop
  let wsExploded = false;
  document.getElementById('workshop-explode-btn')?.addEventListener('click', (e) => {
    wsExploded = !wsExploded;
    engine?.setWorkshopExploded(wsExploded);
    const btn = e.currentTarget as HTMLElement;
    btn.classList.toggle('active', wsExploded);
    btn.setAttribute('aria-pressed', String(wsExploded));
  });

  // AFTER HOURS Web Audio
  const playBtn = document.getElementById('audio-play-btn');
  const muteBtn = document.getElementById('audio-mute-btn');
  const volInput = document.getElementById('audio-vol') as HTMLInputElement | null;

  playBtn?.addEventListener('click', () => {
    if (audio.isPlaying()) {
      audio.stop();
      playBtn.textContent = 'Play Audio';
    } else {
      audio.start();
      playBtn.textContent = 'Stop Audio';
    }
  });
  muteBtn?.addEventListener('click', () => {
    const muted = audio.toggleMute();
    muteBtn.textContent = muted ? 'Unmute' : 'Mute';
    muteBtn.classList.toggle('active', muted);
  });
  volInput?.addEventListener('input', () => audio.setVolume(parseFloat(volInput.value)));

  // WORLD 01 — The Sandbox Easter Egg
  const sandboxHud = document.getElementById('sandbox-hud');
  const openSandbox = () => {
    engine?.setSandboxActive(true);
    document.body.classList.add('sandbox-mode');
    if (sandboxHud) sandboxHud.hidden = false;
  };
  const closeSandbox = () => {
    engine?.setSandboxActive(false);
    document.body.classList.remove('sandbox-mode');
    if (sandboxHud) sandboxHud.hidden = true;
  };
  document.getElementById('open-sandbox-btn')?.addEventListener('click', openSandbox);
  document.getElementById('footer-sandbox-btn')?.addEventListener('click', openSandbox);
  document.getElementById('exit-sandbox-btn')?.addEventListener('click', closeSandbox);
  document.getElementById('sb-add-btn')?.addEventListener('click', () => engine?.sandboxAddBlock());
  document.getElementById('sb-rem-btn')?.addEventListener('click', () => engine?.sandboxRemoveBlock());
  document.getElementById('sb-light-btn')?.addEventListener('click', () => engine?.sandboxToggleLighting());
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
  drawer?.querySelectorAll('a').forEach((a) => {
    a.addEventListener('click', () => {
      drawer.hidden = true;
      menuBtn?.setAttribute('aria-expanded', 'false');
    });
  });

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

  // Reveal & Nav highlight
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

  window.addEventListener('beforeunload', () => {
    audio.dispose();
    engine?.dispose();
  });
}

init();
