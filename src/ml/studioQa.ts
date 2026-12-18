import { CASE_STUDIES, EXPERIENCE, IDENTITY, TECHNICAL_SKILLS } from '../data/theOtherSideData';
import { CREDENTIALS } from '../data/credentials';

export interface StudioQaReply {
  answer: string;
  targetSection: string;
  ctaLabel: string;
}

/**
 * Deterministic client-side Q&A matcher strictly grounded in verified
 * portfolio metadata (zero external API calls, zero hallucinated metrics).
 */
export function answerStudioQuestion(rawQuery: string): StudioQaReply {
  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    return {
      answer: `${IDENTITY.name} is a B.Tech CSE (AI & ML) student at PIET (Class of 2028) building AI/ML agents, spatial Three.js systems, and Go/FastAPI services.`,
      targetSection: 'who-i-am',
      ctaLabel: 'View Bio',
    };
  }

  if (/(territory|gps|flutter|go\b|loop|cheat|lightgbm|turf)/.test(q)) {
    const cs = CASE_STUDIES['territory-runner'];
    return {
      answer: `Territory Runner: ${cs.oneLiner} Built with Flutter, Go, PostgreSQL/PostGIS, Clipper2, and LightGBM + kinematic GPS anti-cheat checks (343 commits).`,
      targetSection: 'territory',
      ctaLabel: 'Open Territory Runner →',
    };
  }

  if (/(ulpin|cadastral|building|floor|architect|gemini|underground|parcel)/.test(q)) {
    const cs = CASE_STUDIES['3d-ulpin'];
    return {
      answer: `3D ULPIN: ${cs.oneLiner} Uses React 18, TypeScript, Three.js, deck.gl, FastAPI, PostGIS, and Gemini Vision AI.`,
      targetSection: 'ulpin',
      ctaLabel: 'Open 3D ULPIN →',
    };
  }

  if (/(robot|companion|oled|emotion|knob|dial)/.test(q)) {
    return {
      answer: 'Companion Robotics Concept (In Progress): Interactive 3D OLED desk companion concept featuring 10 responsive states, rotary ExpressionKnob, torch tracking, and ceramic/servo hardware study.',
      targetSection: 'robot',
      ctaLabel: 'Open Companion Robot →',
    };
  }

  if (/(webgl2?|scissor|sharedrenderer|engine|shader)/.test(q)) {
    return {
      answer: 'This portfolio uses a single shared WebGL2 context (SharedRenderer + ViewportRegistry) rendering Hero Desk, Territory Runner, 3D ULPIN, Companion Robot, Achievement Vault, and MK-IV Terminal through live DOM scissor clipping rects.',
      targetSection: 'hero',
      ctaLabel: 'Top of Studio ↑',
    };
  }

  if (/(experience|intern|work|max power|swaptech|brain hub|production|devops|mlops|agent)/.test(q)) {
    const latest = EXPERIENCE[0];
    return {
      answer: `${latest.role} @ ${latest.organization} (${latest.period}) — ${latest.highlight}. Also completed internships in DevOps/MLOps (PIET), AI & Automation (Swaptech Pune), and Data Science/ML (The Brain Hub).`,
      targetSection: 'experience',
      ctaLabel: 'Inspect Timeline ↓',
    };
  }

  if (/(cert|award|achievement|hackathon|sih|pixel forge|oracle|google|credential|vault)/.test(q)) {
    return {
      answer: `Verified credentials: 2nd Position at Pixel Forge Ignite AI 2K26 (PIET), Oracle OCI 2025 Certified AI Foundations Associate, PIET Internal SIH 2025 Finalist, Google Cloud Gen AI Academy (Security & Data), and CertEd ML & DevOps.`,
      targetSection: 'credentials',
      ctaLabel: 'View Achievement Vault ↓',
    };
  }

  if (/(contact|hire|email|resume|cv|github|linkedin|reach|collab)/.test(q)) {
    return {
      answer: `Direct email: ${IDENTITY.email}. You can also copy the 15-Second Hiring Brief or inspect verified GitHub/LinkedIn links in Final Transmission.`,
      targetSection: 'contact',
      ctaLabel: 'Go to Contact ↓',
    };
  }

  // Match against any verified technical skill across TECHNICAL_SKILLS
  for (const cat of TECHNICAL_SKILLS) {
    const hit = cat.items.find((item) => q.includes(item.toLowerCase().split(' ')[0]));
    if (hit) {
      const target = cat.projectLink?.href.replace('#', '') || 'experience';
      return {
        answer: `${hit} sits under ${cat.group} (${cat.items.join(', ')})${cat.projectLink ? ` — applied in ${cat.projectLink.label}` : ''}.`,
        targetSection: target === 'selected-work' ? 'territory' : target,
        ctaLabel: 'See Applied System →',
      };
    }
  }

  // Check credentials text fallback
  const credHit = CREDENTIALS.find((c) => `${c.title} ${c.organization}`.toLowerCase().includes(q));
  if (credHit) {
    return {
      answer: `${credHit.title} issued by ${credHit.organization} (${credHit.issuedAt}).`,
      targetSection: 'credentials',
      ctaLabel: 'Open Vault ↓',
    };
  }

  return {
    answer: `Ask about Territory Runner, 3D ULPIN, Companion Robot, internships (Max Power, PIET, Swaptech, Brain Hub), certifications, or stack tools (Python, Go, PostGIS, Three.js, FastAPI, Docker).`,
    targetSection: 'experience',
    ctaLabel: 'Explore Stack ↓',
  };
}
