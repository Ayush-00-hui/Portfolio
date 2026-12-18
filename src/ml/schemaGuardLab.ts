import { StudioAudio } from '../audio/StudioAudio';

interface GuardPreset {
  id: string;
  label: string;
  rawOutput: string;
  expectedFix: string;
}

interface ValidationResult {
  valid: boolean;
  repaired: boolean;
  errors: string[];
  parsedJson: Record<string, unknown> | null;
  repairedJson: Record<string, unknown>;
}

const PRESETS: readonly GuardPreset[] = [
  {
    id: 'clean',
    label: 'Nominal JSON',
    rawOutput: JSON.stringify(
      {
        campaign_id: 'mpn-daily-042',
        channel: 'email_digest',
        headline: 'Whey Isolate Restock Telemetry',
        priority: 2,
        approved: true,
      },
      null,
      2
    ),
    expectedFix: 'Passed Pydantic CampaignBriefV2 on first pass (0 retries).',
  },
  {
    id: 'markdown',
    label: 'Fenced + Prose',
    rawOutput: `Sure! Here is the structured payload:\n\`\`\`json\n{\n  "campaign_id": "mpn-flash-19",\n  "channel": "whatsapp",\n  "headline": "Morning Protein Macro Check",\n  "priority": 1,\n  "approved": true\n}\n\`\`\`\nLet me know if you need adjustments!`,
    expectedFix: 'Stripped conversational prose + markdown code fences before strict JSON parse.',
  },
  {
    id: 'malformed',
    label: 'Missing Key + Type Drift',
    rawOutput: JSON.stringify(
      {
        campaign_id: 'mpn-promo-88',
        channel: 404,
        headline: 'Recovery Hydration Dispatch',
        priority: 'urgent',
      },
      null,
      2
    ),
    expectedFix: 'Re-prompted missing boolean `approved` and coerced invalid numeric `channel` / string `priority`.',
  },
];

function validateAndRepair(raw: string): ValidationResult {
  const errors: string[] = [];
  let cleaned = raw.trim();
  let hadFences = false;

  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
    hadFences = true;
    errors.push('ERR_PROSE_FENCE: Wrapped JSON inside conversational markdown fence');
  } else if (!cleaned.startsWith('{')) {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      cleaned = cleaned.slice(firstBrace, lastBrace + 1);
      hadFences = true;
      errors.push('ERR_LEADING_PROSE: Leading text outside JSON object');
    }
  }

  let parsed: Record<string, unknown> | null = null;
  try {
    const obj = JSON.parse(cleaned);
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      parsed = obj as Record<string, unknown>;
    } else {
      errors.push('ERR_TYPE_ROOT: Root value must be a JSON object');
    }
  } catch (err) {
    errors.push(`ERR_JSON_SYNTAX: ${(err as Error).message}`);
  }

  const repaired: Record<string, unknown> = parsed ? { ...parsed } : {};

  if (typeof repaired.campaign_id !== 'string' || !repaired.campaign_id.trim()) {
    errors.push('SCHEMA_MISSING: `campaign_id` (non-empty string required)');
    repaired.campaign_id = 'mpn-fallback-001';
  }
  if (typeof repaired.channel !== 'string' || !repaired.channel.trim()) {
    errors.push('SCHEMA_TYPE: `channel` must be string (`email_digest` | `whatsapp`)');
    repaired.channel = 'email_digest';
  }
  if (typeof repaired.headline !== 'string' || !repaired.headline.trim()) {
    errors.push('SCHEMA_MISSING: `headline` (string required)');
    repaired.headline = 'Automated Daily Dispatch';
  }
  if (typeof repaired.priority !== 'number' || !Number.isInteger(repaired.priority)) {
    errors.push('SCHEMA_TYPE: `priority` must be integer (1..3)');
    repaired.priority = 1;
  }
  if (typeof repaired.approved !== 'boolean') {
    errors.push('SCHEMA_MISSING: `approved` (boolean gate required before dispatch)');
    repaired.approved = false;
  }

  return {
    valid: errors.length === 0 && !hadFences && parsed !== null,
    repaired: errors.length > 0,
    errors,
    parsedJson: parsed,
    repairedJson: repaired,
  };
}

export function buildSchemaGuardLabHtml(): string {
  return `
    <div class="schema-guard-lab" data-schema-lab>
      <p style="margin-top:0;color:var(--ink-muted);">
        Interactive simulation of the structured validation pipeline from Ayush’s production LLM automation agent: tests raw model responses against a strict <code>CampaignBriefV2</code> contract before FastAPI dispatch.
      </p>
      <div class="schema-lab-presets" role="group" aria-label="LLM output scenarios">
        ${PRESETS.map(
          (p, i) =>
            `<button type="button" class="pill-btn${i === 1 ? ' is-active' : ''}" data-sg-preset="${p.id}">${p.label}</button>`
        ).join('')}
      </div>
      <div class="schema-lab-grid">
        <div class="schema-lab-col">
          <label class="schema-lab-label" for="sg-raw-input">RAW LLM COMPLETION (EDITABLE)</label>
          <textarea id="sg-raw-input" class="schema-lab-textarea" rows="9" spellcheck="false">${PRESETS[1].rawOutput}</textarea>
          <div style="display:flex;gap:10px;align-items:center;margin-top:10px;">
            <button type="button" class="btn-solid sm" id="sg-run-btn">Run Schema Guard ▶</button>
            <span class="schema-lab-meta" id="sg-note">${PRESETS[1].expectedFix}</span>
          </div>
        </div>
        <div class="schema-lab-col">
          <span class="schema-lab-label">VALIDATOR &amp; AUTO-REPAIR OUTPUT</span>
          <div class="schema-lab-stages" id="sg-stages">
            <span class="exp-node" data-sg-stage="0">01 · Router</span>
            <span class="exp-node" data-sg-stage="1">02 · Pydantic Parse</span>
            <span class="exp-node" data-sg-stage="2">03 · Repair Retry</span>
            <span class="exp-node" data-sg-stage="3">04 · FastAPI OK</span>
          </div>
          <div class="schema-lab-verdict" id="sg-verdict">READY // CLICK RUN SCHEMA GUARD TO VALIDATE</div>
          <pre class="schema-lab-pre" id="sg-output"></pre>
        </div>
      </div>
    </div>
  `;
}

export function mountSchemaGuardLab(root: HTMLElement): () => void {
  const input = root.querySelector<HTMLTextAreaElement>('#sg-raw-input');
  const runBtn = root.querySelector<HTMLButtonElement>('#sg-run-btn');
  const verdict = root.querySelector<HTMLElement>('#sg-verdict');
  const output = root.querySelector<HTMLElement>('#sg-output');
  const note = root.querySelector<HTMLElement>('#sg-note');
  const presetBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-sg-preset]'));
  const stageEls = Array.from(root.querySelectorAll<HTMLElement>('[data-sg-stage]'));
  let timer: number | null = null;

  const execute = (animate = true) => {
    if (!input || !verdict || !output) return;
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
    const res = validateAndRepair(input.value);
    const applyResult = () => {
      stageEls.forEach((s, idx) => {
        s.classList.toggle('is-replay-node', idx === 3 || (res.repaired && idx === 2));
      });
      if (res.valid) {
        verdict.textContent = '✓ FIRST-PASS VALID (0 RETRIES · 42ms · SAFE TO DISPATCH)';
        verdict.dataset.state = 'pass';
      } else {
        verdict.textContent = `↻ ${res.errors.length} SCHEMA ISSUE(S) CAUGHT → AUTO-REPAIRED (1 RETRY · 168ms)`;
        verdict.dataset.state = 'repaired';
      }
      const errBlock =
        res.errors.length > 0
          ? `// Diagnostics:\n${res.errors.map((e) => `// - ${e}`).join('\n')}\n\n`
          : '// Diagnostics: 0 violations\n\n';
      output.textContent = `${errBlock}${JSON.stringify(res.repairedJson, null, 2)}`;
      StudioAudio.playConfirm();
    };

    if (!animate) {
      applyResult();
      return;
    }

    verdict.textContent = 'RUNNING // VALIDATING PAYLOAD AGAINST CAMPAIGNBRIEFV2...';
    verdict.dataset.state = 'running';
    stageEls.forEach((s, i) => s.classList.toggle('is-replay-node', i <= 1));
    timer = window.setTimeout(applyResult, 220);
  };

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-sg-preset');
      const preset = PRESETS.find((p) => p.id === id);
      if (!preset || !input) return;
      presetBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      input.value = preset.rawOutput;
      if (note) note.textContent = preset.expectedFix;
      StudioAudio.playDetentClick();
      execute(true);
    });
  });

  runBtn?.addEventListener('click', () => {
    StudioAudio.playToggleClick();
    execute(true);
  });

  execute(false);
  return () => {
    if (timer !== null) window.clearTimeout(timer);
  };
}
