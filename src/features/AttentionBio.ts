interface AttentionTokenSpec {
  phrase: string;
  weight: string;
  evidence: string;
}

const ATTENTION_TOKENS: readonly AttentionTokenSpec[] = [
  {
    phrase: 'AI/ML',
    weight: 'α=0.94',
    evidence: 'LightGBM GPS anti-cheat (100% synthetic F1) + PyTorch / OCI AI Foundations.',
  },
  {
    phrase: 'intelligent systems',
    weight: 'α=0.89',
    evidence: 'Production LLM automation agent serving 300+ daily requests at Max Power Nutrition.',
  },
  {
    phrase: 'working software',
    weight: 'α=0.92',
    evidence: 'Full-stack Flutter + Go + PostGIS apps & browser WebGL2 spatial digital twins.',
  },
  {
    phrase: 'PIET',
    weight: 'α=0.81',
    evidence: 'Pixel Forge Ignite AI 2K26 (2nd Position) & Internal SIH 2025 Finalist.',
  },
];

/**
 * Enhances #who-i-am compact bio with interactive Transformer attention-weight spans
 * that reveal concrete shipped engineering evidence on hover or focus.
 */
export function initAttentionBio(): () => void {
  const bio = document.querySelector<HTMLElement>('#who-i-am .compact-body');
  if (!bio) return () => {};

  const statusPill = document.getElementById('who-attention-pill');
  let html = bio.textContent || '';
  for (const tok of ATTENTION_TOKENS) {
    const escaped = tok.phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(`(${escaped})`, 'i');
    html = html.replace(
      rx,
      `<button type="button" class="attn-token" data-attn-weight="${tok.weight}" data-attn-evidence="${tok.evidence}">$1<span class="attn-tag">${tok.weight}</span></button>`
    );
  }
  bio.innerHTML = html;

  const setEvidence = (el: HTMLElement | null) => {
    if (!statusPill) return;
    if (!el) {
      statusPill.hidden = true;
      return;
    }
    const w = el.getAttribute('data-attn-weight') || 'α';
    const ev = el.getAttribute('data-attn-evidence') || '';
    statusPill.textContent = `ATTENTION HEAD [${w}] → ${ev}`;
    statusPill.hidden = false;
  };

  const onEnter = (e: Event) => {
    const tok = (e.target as HTMLElement | null)?.closest<HTMLElement>('.attn-token');
    if (tok) setEvidence(tok);
  };
  const onLeave = (e: Event) => {
    const tok = (e.target as HTMLElement | null)?.closest<HTMLElement>('.attn-token');
    if (tok) setEvidence(null);
  };

  bio.addEventListener('pointerover', onEnter);
  bio.addEventListener('focusin', onEnter);
  bio.addEventListener('pointerout', onLeave);
  bio.addEventListener('focusout', onLeave);

  return () => {
    bio.removeEventListener('pointerover', onEnter);
    bio.removeEventListener('focusin', onEnter);
    bio.removeEventListener('pointerout', onLeave);
    bio.removeEventListener('focusout', onLeave);
  };
}
