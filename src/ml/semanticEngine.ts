import { EXPERIENCE, LAB_PROJECTS, PROFILE, SKILL_NODES, WORLD_PROJECTS } from '../data/nexusData';

interface SearchDoc {
  id: string;
  title: string;
  category: string;
  text: string;
  url?: string;
}

const ALL_DOCS: SearchDoc[] = [
  ...[...WORLD_PROJECTS, ...LAB_PROJECTS].map((p) => ({
    id: p.id,
    title: p.title,
    category: p.category,
    text: `${p.title} ${p.subtitle} ${p.category} ${p.summary} ${p.contribution} ${p.stack.join(' ')} ${p.domains.join(' ')}`,
    url: p.repoUrl,
  })),
  ...EXPERIENCE.map((e, idx) => ({
    id: `exp-${idx}`,
    title: `${e.role} · ${e.organization}`,
    category: `Experience (${e.period})`,
    text: `${e.role} ${e.organization} ${e.location} ${e.impact} ${e.highlight ?? ''}`,
  })),
  {
    id: 'certs-edu',
    title: 'Education & Certifications',
    category: 'Credentials',
    text: `${PROFILE.education} ${PROFILE.certifications.join(' ')} ${SKILL_NODES.map((s) => s.label).join(' ')}`,
  },
];

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'is', 'are', 'was', 'were', 'in', 'on', 'at', 'to', 'for',
  'of', 'with', 'about', 'what', 'how', 'does', 'do', 'has', 'have', 'ayush', 'arya', 'his', 'your',
]);

function tokenize(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9+.#\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));
}

/**
 * Lightweight client-side TF-IDF semantic retrieval grounded exclusively in
 * verified portfolio documents. Never invents claims.
 */
export function queryPortfolio(query: string, topK = 3): { doc: SearchDoc; score: number; matchedTerms: string[] }[] {
  const qTokens = tokenize(query);
  if (qTokens.length === 0) return [];

  const docTokensList = ALL_DOCS.map((d) => tokenize(d.text));
  const df = new Map<string, number>();

  for (const tokens of docTokensList) {
    const unique = new Set(tokens);
    for (const t of unique) {
      df.set(t, (df.get(t) ?? 0) + 1);
    }
  }

  const N = ALL_DOCS.length;
  const results = ALL_DOCS.map((doc, idx) => {
    const tokens = docTokensList[idx];
    const tf = new Map<string, number>();
    for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);

    let score = 0;
    const matchedTerms: string[] = [];

    for (const qt of qTokens) {
      // Exact or prefix match for natural concepts (e.g. "robot" -> "robotics")
      for (const [dt, count] of tf.entries()) {
        if (dt === qt || dt.startsWith(qt) || qt.startsWith(dt)) {
          const idf = Math.log((N + 1) / ((df.get(dt) ?? 0) + 1)) + 1;
          score += (1 + Math.log(count)) * idf * (dt === qt ? 1.2 : 0.75);
          if (!matchedTerms.includes(dt)) matchedTerms.push(dt);
        }
      }
    }

    return { doc, score, matchedTerms: matchedTerms.slice(0, 4) };
  });

  return results
    .filter((r) => r.score > 0.25)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

// Lightweight Sentiment Classifier (log-odds lexicon + negation handling)
const POS_WORDS = new Set([
  'great', 'awesome', 'amazing', 'love', 'fast', 'clean', 'reliable', 'smooth',
  'impressive', 'excellent', 'solid', 'smart', 'helpful', 'ship', 'working', 'good',
]);
const NEG_WORDS = new Set([
  'bad', 'slow', 'broken', 'lag', 'crash', 'bug', 'terrible', 'awful',
  'hate', 'fail', 'poor', 'confusing', 'delay', 'outage', 'crisis', 'worst',
]);

export function analyzeSentiment(text: string): {
  label: 'Positive' | 'Neutral' | 'Negative';
  confidence: number;
  tokens: string[];
  positiveHits: string[];
  negativeHits: string[];
} {
  const rawTokens = text
    .toLowerCase()
    .replace(/[^a-z0-9'\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let score = 0;
  const positiveHits: string[] = [];
  const negativeHits: string[] = [];

  for (let i = 0; i < rawTokens.length; i++) {
    const tok = rawTokens[i];
    const prev = i > 0 ? rawTokens[i - 1] : '';
    const negated = prev === 'not' || prev === "don't" || prev === 'never' || prev === 'no';

    if (POS_WORDS.has(tok)) {
      if (negated) {
        score -= 1.1;
        negativeHits.push(`not ${tok}`);
      } else {
        score += 1.2;
        positiveHits.push(tok);
      }
    } else if (NEG_WORDS.has(tok)) {
      if (negated) {
        score += 0.8;
        positiveHits.push(`not ${tok}`);
      } else {
        score -= 1.25;
        negativeHits.push(tok);
      }
    }
  }

  const probPos = 1 / (1 + Math.exp(-score));
  if (score > 0.35) {
    return {
      label: 'Positive',
      confidence: Math.round(Math.min(0.97, 0.55 + probPos * 0.42) * 100),
      tokens: rawTokens,
      positiveHits,
      negativeHits,
    };
  }
  if (score < -0.35) {
    return {
      label: 'Negative',
      confidence: Math.round(Math.min(0.97, 0.55 + (1 - probPos) * 0.42) * 100),
      tokens: rawTokens,
      positiveHits,
      negativeHits,
    };
  }
  return {
    label: 'Neutral',
    confidence: 68,
    tokens: rawTokens,
    positiveHits,
    negativeHits,
  };
}

// Local verified recipe corpus for RAG-Sous-Chef demo
const RECIPE_CORPUS = [
  {
    id: 'r1',
    title: 'Smoked Paneer & Charred Pepper Bowl',
    tags: ['high-protein', 'vegetarian', 'quick', 'indian', 'paneer', 'spicy'],
    summary: 'Seared paneer cubes tossed in roasted bell-pepper emulsion with cumin, garlic, and steamed basmati.',
  },
  {
    id: 'r2',
    title: 'Miso Ginger Ramen with Crispy Tofu',
    tags: ['umami', 'soup', 'asian', 'tofu', 'warm', 'comfort'],
    summary: 'White miso dashi simmered with charred ginger, scallions, soft noodles, and sesame-crusted tofu.',
  },
  {
    id: 'r3',
    title: 'Lemon Herb Quinoa & Chickpea Skillet',
    tags: ['healthy', 'vegan', 'light', 'salad', 'protein', 'mediterranean'],
    summary: 'Toasted quinoa folded with roasted chickpeas, lemon zest, parsley, and cold-pressed olive oil.',
  },
  {
    id: 'r4',
    title: 'Garlic Butter Herb Chicken & Sweet Potato',
    tags: ['high-protein', 'dinner', 'chicken', 'roast', 'gym', 'meal-prep'],
    summary: 'Pan-seared chicken breast basted in thyme-garlic butter alongside caramelized sweet potato cubes.',
  },
];

export function retrieveRecipe(query: string): {
  title: string;
  similarity: number;
  summary: string;
  matchedTokens: string[];
} {
  const qTokens = tokenize(query);
  let best = RECIPE_CORPUS[0];
  let bestScore = -1;
  let bestMatches: string[] = [];

  for (const rec of RECIPE_CORPUS) {
    const docText = `${rec.title} ${rec.tags.join(' ')} ${rec.summary}`.toLowerCase();
    let hits = 0;
    const matched: string[] = [];
    for (const qt of qTokens) {
      if (docText.includes(qt)) {
        hits++;
        matched.push(qt);
      }
    }
    const sim = qTokens.length > 0 ? Math.min(0.96, 0.42 + (hits / qTokens.length) * 0.52) : 0.45;
    if (sim > bestScore) {
      bestScore = sim;
      best = rec;
      bestMatches = matched;
    }
  }

  return {
    title: best.title,
    similarity: Number(bestScore.toFixed(2)),
    summary: best.summary,
    matchedTokens: bestMatches,
  };
}
