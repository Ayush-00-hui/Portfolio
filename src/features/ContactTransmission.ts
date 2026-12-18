import { StudioAudio } from '../audio/StudioAudio';
import { IDENTITY } from '../data/theOtherSideData';
import type { NavigationController } from '../core/NavigationController';
import { CatThumbsUpToast } from '../ui/CatThumbsUpToast';
import type {
  NexusEngine,
  TerminalHoverInfo,
  TerminalPhysicalAction,
  TransmissionMode,
} from '../webgl/NexusEngine';

const TRANSMISSION_MODES: Record<
  TransmissionMode,
  { brief: string; ctaLabel: string; subject: string }
> = {
  hire: {
    brief:
      'Focused on AI/ML systems, full-stack TypeScript & Python engineering, automation pipelines, and spatial software.',
    ctaLabel: 'Email About a Role',
    subject: 'Engineering Role Inquiry — Ayush Arya',
  },
  collab: {
    brief:
      'Open to project discussions, applied ML experiments, spatial WebGL prototypes, and engineering research collaborations.',
    ctaLabel: 'Propose Collaboration',
    subject: 'Project / Research Collaboration — Ayush Arya',
  },
  hello: {
    brief:
      'Always happy to talk about creative systems engineering, robotics concepts, or interesting technical ideas.',
    ctaLabel: 'Say Hello',
    subject: 'Hello — Ayush Arya Portfolio',
  },
};

export interface ContactTransmissionController {
  applyMode: (mode: TransmissionMode, fromTerminal?: boolean) => void;
  updateHoverUi: (hover: TerminalHoverInfo | null) => void;
  handlePhysicalAction: (action: TerminalPhysicalAction) => void;
  dispose: () => void;
}

/** Wires The Final Transmission contact station: clipboard + Cat Toast, modes, composer, Morse, vCard & hover HUD. */
export function setupContactTransmission(opts: {
  getEngine: () => NexusEngine | null;
  getNav: () => NavigationController | null;
  reducedMotion: boolean;
}): ContactTransmissionController {
  const { getEngine, getNav, reducedMotion } = opts;
  const catThumbsToast = new CatThumbsUpToast();
  const copyBtn = document.getElementById('copy-email-btn');
  const copyLabel = copyBtn?.querySelector<HTMLElement>('.copy-label');
  const copySrStatus = document.getElementById('copy-sr-status');
  let copyResetTimer: number | null = null;

  copyBtn?.addEventListener('click', async () => {
    const engine = getEngine();
    if (copyResetTimer !== null) {
      window.clearTimeout(copyResetTimer);
      copyResetTimer = null;
    }
    try {
      await navigator.clipboard.writeText(IDENTITY.email);
      copyBtn.dataset.copied = 'true';
      copyBtn.classList.add('is-copied');
      if (copyLabel) copyLabel.textContent = 'Copied';
      else copyBtn.textContent = 'Copied ✓';
      if (copySrStatus) copySrStatus.textContent = `Copied ${IDENTITY.email} to clipboard.`;
      engine?.triggerTransmissionCopy();
      engine?.triggerDeskCelebration();
      catThumbsToast.trigger();
      StudioAudio.playConfirm();
      copyResetTimer = window.setTimeout(() => {
        copyBtn.dataset.copied = 'false';
        copyBtn.classList.remove('is-copied');
        if (copyLabel) copyLabel.textContent = 'Copy Email';
        else copyBtn.textContent = 'Copy Email';
        if (copySrStatus) copySrStatus.textContent = '';
        copyResetTimer = null;
      }, 2200);
    } catch {
      copyBtn.dataset.copied = 'false';
      copyBtn.classList.remove('is-copied');
      if (copyLabel) copyLabel.textContent = 'Copy unavailable — select email';
      else copyBtn.textContent = 'Copy unavailable — select email';
      if (copySrStatus) {
        copySrStatus.textContent = `Clipboard unavailable. Email address is ${IDENTITY.email}.`;
      }
      copyResetTimer = window.setTimeout(() => {
        if (copyLabel) copyLabel.textContent = 'Copy Email';
        else copyBtn.textContent = 'Copy Email';
        if (copySrStatus) copySrStatus.textContent = '';
        copyResetTimer = null;
      }, 3000);
    }
  });

  let activeTransmissionMode: TransmissionMode = 'hire';
  let subjectEditedManually = false;

  const transModeBriefEl = document.getElementById('transmission-mode-brief');
  const transMailCtaEl = document.getElementById('transmission-mail-cta') as HTMLAnchorElement | null;
  const transCtaLabelEl = document.getElementById('transmission-cta-label');
  const transHoverPill = document.getElementById('transmission-hover-pill');
  const transHoverLabel = document.getElementById('transmission-hover-label');
  const draftPurposeSel = document.getElementById('draft-purpose') as HTMLSelectElement | null;
  const draftNameInput = document.getElementById('draft-name') as HTMLInputElement | null;
  const draftSubjectInput = document.getElementById('draft-subject') as HTMLInputElement | null;
  const draftMessageInput = document.getElementById('draft-message') as HTMLTextAreaElement | null;
  const composerBox = document.getElementById('transmission-composer');
  const toggleComposerBtn = document.getElementById('toggle-composer-btn');
  const composerStatus = document.getElementById('composer-status');

  const updateHoverUi = (hover: TerminalHoverInfo | null) => {
    if (!transHoverPill) return;
    if (!hover) {
      transHoverPill.hidden = true;
      return;
    }
    transHoverPill.style.setProperty('--vx', `${hover.xPct.toFixed(1)}%`);
    transHoverPill.style.setProperty('--vy', `${hover.yPct.toFixed(1)}%`);
    if (transHoverLabel) transHoverLabel.textContent = hover.label;
    transHoverPill.hidden = false;
  };

  const applyMode = (mode: TransmissionMode, fromTerminal = false) => {
    activeTransmissionMode = mode;
    const cfg = TRANSMISSION_MODES[mode];
    document.querySelectorAll<HTMLButtonElement>('[data-trans-mode]').forEach((tab) => {
      const selected = tab.getAttribute('data-trans-mode') === mode;
      tab.classList.toggle('is-active', selected);
      tab.setAttribute('aria-selected', selected ? 'true' : 'false');
    });
    if (transModeBriefEl) transModeBriefEl.textContent = cfg.brief;
    if (transCtaLabelEl) transCtaLabelEl.textContent = cfg.ctaLabel;
    if (transMailCtaEl) {
      transMailCtaEl.href = `mailto:${IDENTITY.email}?subject=${encodeURIComponent(cfg.subject)}`;
    }
    if (draftPurposeSel) draftPurposeSel.value = mode;
    if (draftSubjectInput && !subjectEditedManually) {
      draftSubjectInput.value = cfg.subject;
    }
    if (!fromTerminal) {
      getEngine()?.setTransmissionMode(mode);
    }
  };

  document.querySelectorAll<HTMLButtonElement>('[data-trans-mode]').forEach((tab) => {
    tab.addEventListener('click', () => {
      const mode = tab.getAttribute('data-trans-mode') as TransmissionMode | null;
      if (!mode || !TRANSMISSION_MODES[mode]) return;
      applyMode(mode, false);
      StudioAudio.playSwitchThrow();
    });
  });

  draftPurposeSel?.addEventListener('change', () => {
    const val = draftPurposeSel.value as TransmissionMode;
    if (TRANSMISSION_MODES[val]) {
      applyMode(val, false);
      StudioAudio.playSwitchThrow();
    }
  });

  draftSubjectInput?.addEventListener('input', () => {
    subjectEditedManually = true;
    getEngine()?.setTransmissionDraftEcho(draftNameInput?.value || '', draftSubjectInput.value);
  });

  draftNameInput?.addEventListener('input', () => {
    getEngine()?.setTransmissionDraftEcho(draftNameInput.value, draftSubjectInput?.value || '');
  });

  transMailCtaEl?.addEventListener('click', () => {
    const engine = getEngine();
    engine?.triggerTransmissionDraft();
    engine?.pulseTransmissionMorse(activeTransmissionMode);
    StudioAudio.playTerminalChime();
  });

  toggleComposerBtn?.addEventListener('click', () => {
    if (!composerBox) return;
    const nextHidden = !composerBox.hidden;
    composerBox.hidden = nextHidden;
    toggleComposerBtn.setAttribute('aria-expanded', nextHidden ? 'false' : 'true');
    if (!nextHidden) {
      draftMessageInput?.focus({ preventScroll: true });
    }
    StudioAudio.playToggleClick();
  });

  const draftForm = document.getElementById('transmission-draft-form') as HTMLFormElement | null;
  draftForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const subject =
      draftSubjectInput?.value.trim() || TRANSMISSION_MODES[activeTransmissionMode].subject;
    const rawMsg = draftMessageInput?.value.trim() || '';
    const sender = draftNameInput?.value.trim() || '';
    const bodyText = sender && rawMsg ? `${rawMsg}\n\n— ${sender}` : rawMsg || (sender ? `From: ${sender}` : '');
    const params = new URLSearchParams();
    params.set('subject', subject);
    if (bodyText) params.set('body', bodyText);
    const mailtoUrl = `mailto:${IDENTITY.email}?${params.toString().replace(/\+/g, '%20')}`;

    const engine = getEngine();
    engine?.triggerTransmissionDraft();
    engine?.pulseTransmissionMorse(sender || subject);
    StudioAudio.playTerminalChime();
    window.location.href = mailtoUrl;

    if (composerStatus) {
      composerStatus.textContent =
        'Email draft opened via your mail application. Use Copy Message or Copy Email if no client opens.';
      composerStatus.hidden = false;
    }
  });

  document.getElementById('composer-copy-msg')?.addEventListener('click', async () => {
    const subject =
      draftSubjectInput?.value.trim() || TRANSMISSION_MODES[activeTransmissionMode].subject;
    const body = draftMessageInput?.value.trim() || '';
    const text = body ? `Subject: ${subject}\n\n${body}` : `Subject: ${subject}`;
    try {
      await navigator.clipboard.writeText(text);
      if (composerStatus) {
        composerStatus.textContent = 'Draft message copied to clipboard.';
        composerStatus.hidden = false;
      }
      StudioAudio.playConfirm();
    } catch {
      if (composerStatus) {
        composerStatus.textContent = `Copy unavailable — please select text manually or email ${IDENTITY.email}.`;
        composerStatus.hidden = false;
      }
    }
  });

  document.getElementById('composer-copy-email')?.addEventListener('click', () => {
    copyBtn?.click();
  });

  const downloadPublicVCard = () => {
    const vcardLines = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      'N:Arya;Ayush;;;',
      'FN:Ayush Arya',
      'TITLE:AI/ML Engineering & Software Development',
      `EMAIL;TYPE=INTERNET:${IDENTITY.email}`,
      'URL:https://www.ayusharya.online',
      `NOTE:Portfolio: https://www.ayusharya.online | GitHub: ${IDENTITY.github}`,
      'END:VCARD',
    ].join('\r\n');
    const blob = new Blob([vcardLines], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Ayush_Arya.vcf';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    const engine = getEngine();
    engine?.triggerTransmissionVCard();
    engine?.triggerDeskCelebration();
    StudioAudio.playConfirm();
  };

  document.getElementById('save-vcard-btn')?.addEventListener('click', downloadPublicVCard);

  const returnToStudio = () => {
    getNav()?.scrollToSection('hero', 'smooth');
    StudioAudio.playToggleClick();
  };
  document.getElementById('return-to-studio-btn')?.addEventListener('click', returnToStudio);
  document.getElementById('colophon-return-btn')?.addEventListener('click', returnToStudio);

  const morseTapBtn = document.getElementById('morse-tap-btn');
  let morseDownAt = 0;
  let morseHandledPointer = false;
  morseTapBtn?.addEventListener('pointerdown', () => {
    morseDownAt = performance.now();
  });
  morseTapBtn?.addEventListener('pointerup', () => {
    if (!morseDownAt) return;
    const heldMs = performance.now() - morseDownAt;
    morseDownAt = 0;
    morseHandledPointer = true;
    getEngine()?.transmitMorseSymbol(heldMs >= 175 ? '-' : '.');
  });
  morseTapBtn?.addEventListener('click', () => {
    if (morseHandledPointer) {
      morseHandledPointer = false;
      return;
    }
    getEngine()?.transmitMorseSymbol('demo');
  });

  const handlePhysicalAction = (action: TerminalPhysicalAction) => {
    if (action === 'mail') {
      StudioAudio.playTerminalChime();
      transMailCtaEl?.click();
    } else if (action === 'copy') {
      copyBtn?.click();
    } else if (action === 'vcard') {
      downloadPublicVCard();
    } else if (action === 'return') {
      returnToStudio();
    }
  };

  const syncTransmissionStandby = () => {
    const engine = getEngine();
    if (!engine) return;
    const vh = window.innerHeight || 900;
    const docH = document.documentElement.scrollHeight;
    const atBottom = window.scrollY + vh >= docH - 64;
    engine.setTransmissionStandby(atBottom);
  };
  window.addEventListener('scroll', syncTransmissionStandby, { passive: true });

  const contactLinksEl = document.querySelector<HTMLElement>('#contact .contact-links');
  if (contactLinksEl && !reducedMotion) {
    contactLinksEl.addEventListener(
      'pointermove',
      (e: PointerEvent) => {
        if (e.pointerType === 'touch') return;
        const card = (e.target as HTMLElement | null)?.closest<HTMLElement>('.contact-card');
        if (!card) return;
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${(e.clientX - rect.left).toFixed(1)}px`);
        card.style.setProperty('--my', `${(e.clientY - rect.top).toFixed(1)}px`);
      },
      { passive: true }
    );
  }

  return {
    applyMode,
    updateHoverUi,
    handlePhysicalAction,
    dispose: () => {
      window.removeEventListener('scroll', syncTransmissionStandby);
      if (copyResetTimer !== null) window.clearTimeout(copyResetTimer);
      catThumbsToast.dispose();
    },
  };
}
