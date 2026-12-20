import { StudioAudio } from '../audio/StudioAudio';

export type ArchSystemId = 'territory' | 'ulpin' | 'agent';

interface ArchNodeSpec {
  id: string;
  label: string;
  role: string;
  baseLatencyMs: number;
  faultAction: string;
  mitigation: string;
}

interface ArchSystemSpec {
  id: ArchSystemId;
  title: string;
  summary: string;
  nodes: readonly ArchNodeSpec[];
}

const ARCH_SYSTEMS: Record<ArchSystemId, ArchSystemSpec> = {
  territory: {
    id: 'territory',
    title: 'Territory Runner · Realtime Spatial Arbitration',
    summary: 'Click any service node below to inject chaos fault & inspect circuit-breaker failover.',
    nodes: [
      {
        id: 'flutter',
        label: 'Flutter GPS Stream',
        role: '1Hz Kinematic Client',
        baseLatencyMs: 12,
        faultAction: 'Offline Buffer Queue',
        mitigation: 'Local SQLite batch upload + exponential backoff reconnect.',
      },
      {
        id: 'go',
        label: 'Go WebSocket API',
        role: 'Loop Closure Gateway',
        baseLatencyMs: 18,
        faultAction: 'Circuit Breaker Open',
        mitigation: 'Shed non-critical leaderboard broadcasts, keep claim POST alive.',
      },
      {
        id: 'clipper',
        label: 'Clipper2 + Anti-Cheat',
        role: 'Topology & LightGBM',
        baseLatencyMs: 9,
        faultAction: 'Rule Gate Fallback',
        mitigation: 'Deterministic 11.4 m/s kinematic cap enforces claim safety.',
      },
      {
        id: 'postgis',
        label: 'PostgreSQL + PostGIS',
        role: 'ST_Union / Advisory Locks',
        baseLatencyMs: 26,
        faultAction: 'DB Lock Contention',
        mitigation: 'Deadlock retry queue (max 3 × 80ms jittered backoff) holds turf integrity.',
      },
    ],
  },
  ulpin: {
    id: 'ulpin',
    title: '3D ULPIN · Volumetric Cadastral Pipeline',
    summary: 'Click any node to simulate upstream latency or schema fault recovery.',
    nodes: [
      {
        id: 'react',
        label: 'React + Three.js',
        role: 'Volumetric Client',
        baseLatencyMs: 8,
        faultAction: 'GLB Fallback Mesh',
        mitigation: 'Extrudes lightweight vector slab bounds if hi-res GLB stalls.',
      },
      {
        id: 'fastapi',
        label: 'FastAPI Extruder',
        role: 'Floor Envelope Service',
        baseLatencyMs: 24,
        faultAction: 'Async Worker Spill',
        mitigation: 'Returns cached strata manifold within 120ms SLA.',
      },
      {
        id: 'gemini',
        label: 'Gemini Vision AI',
        role: 'Floorplate Inference',
        baseLatencyMs: 310,
        faultAction: '502 Model Timeout',
        mitigation: 'Falls back to deterministic OSM footprint extrusion without UI block.',
      },
      {
        id: 'postgis-u',
        label: 'PostGIS 3D Datum',
        role: 'EPSG:4326 + Z Validation',
        baseLatencyMs: 19,
        faultAction: 'Replica Read Route',
        mitigation: 'Routes read-only parcel inspections to standby read replica.',
      },
    ],
  },
  agent: {
    id: 'agent',
    title: 'Max Power Production Agent · 300+ Req/Day',
    summary: 'Production marketing/content dispatch topology with schema guard & retry.',
    nodes: [
      {
        id: 'cron',
        label: 'Event Scheduler',
        role: 'Daily Dispatch Trigger',
        baseLatencyMs: 6,
        faultAction: 'Missed Tick Catchup',
        mitigation: 'Idempotency key prevents duplicate campaign sends.',
      },
      {
        id: 'llm',
        label: 'LLM Prompt Router',
        role: 'Structured Draft Gen',
        baseLatencyMs: 420,
        faultAction: 'Rate Limit 429',
        mitigation: 'Token bucket throttle + secondary prompt template fallback.',
      },
      {
        id: 'guard',
        label: 'Schema Guard (Pydantic)',
        role: 'Strict JSON Repair',
        baseLatencyMs: 4,
        faultAction: 'Fence/Key Drift',
        mitigation: 'Strips markdown & triggers targeted 1-shot schema repair retry.',
      },
      {
        id: 'dispatch',
        label: 'FastAPI Dispatch',
        role: 'Channel Delivery',
        baseLatencyMs: 22,
        faultAction: 'Dead-Letter Hold',
        mitigation: 'Zero dropped payloads; alerts operator log for audit.',
      },
    ],
  },
};

export function buildArchitectureSimHtml(): string {
  return `
    <div class="arch-sim" data-arch-sim>
      <div class="btn-row" role="tablist" aria-label="Architecture system topologies">
        <button type="button" class="pill-btn is-active" data-arch-sys="territory">Territory Runner</button>
        <button type="button" class="pill-btn" data-arch-sys="ulpin">3D ULPIN</button>
        <button type="button" class="pill-btn" data-arch-sys="agent">LLM Agent (300+ req/d)</button>
      </div>
      <p class="arch-sim-sub" id="arch-sim-sub"></p>
      <div class="arch-sim-pipeline" id="arch-sim-pipeline"></div>
      <div class="arch-sim-telemetry">
        <div class="arch-tel-card"><span>E2E LATENCY</span><strong id="arch-tel-latency">-- ms</strong></div>
        <div class="arch-tel-card"><span>PIPELINE STATE</span><strong id="arch-tel-status">NOMINAL</strong></div>
        <div class="arch-tel-card"><span>ACTIVE CHAOS NODE</span><strong id="arch-tel-fault">NONE</strong></div>
      </div>
      <div class="arch-sim-log" id="arch-sim-log">Click any node in the graph above to test Chaos Fault Isolation.</div>
    </div>
  `;
}

export function mountArchitectureSimulator(root: HTMLElement): () => void {
  let activeSys: ArchSystemId = 'territory';
  let faultNodeId: string | null = null;
  let packetStep = 0;

  const subEl = root.querySelector<HTMLElement>('#arch-sim-sub');
  const pipeEl = root.querySelector<HTMLElement>('#arch-sim-pipeline');
  const latEl = root.querySelector<HTMLElement>('#arch-tel-latency');
  const statusEl = root.querySelector<HTMLElement>('#arch-tel-status');
  const faultEl = root.querySelector<HTMLElement>('#arch-tel-fault');
  const logEl = root.querySelector<HTMLElement>('#arch-sim-log');
  const tabBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-arch-sys]'));

  const render = () => {
    const sys = ARCH_SYSTEMS[activeSys];
    if (subEl) subEl.textContent = `${sys.title} — ${sys.summary}`;

    let totalMs = 0;
    const faultNode = sys.nodes.find((n) => n.id === faultNodeId) || null;
    for (const n of sys.nodes) {
      totalMs += n.id === faultNodeId ? n.baseLatencyMs + 140 : n.baseLatencyMs;
    }

    if (pipeEl) {
      pipeEl.innerHTML = sys.nodes
        .map((n, idx) => {
          const isFault = n.id === faultNodeId;
          const isPulse = packetStep === idx;
          return `
            <button type="button" class="arch-node-btn${isFault ? ' is-fault' : ''}${isPulse ? ' is-pulse' : ''}" data-arch-node="${n.id}">
              <span class="arch-node-role">${n.role}</span>
              <strong>${n.label}</strong>
              <span class="arch-node-ms">${isFault ? `${n.faultAction} (+140ms)` : `${n.baseLatencyMs}ms OK`}</span>
            </button>
            ${idx < sys.nodes.length - 1 ? '<span class="arch-arrow" aria-hidden="true">→</span>' : ''}
          `;
        })
        .join('');

      pipeEl.querySelectorAll<HTMLButtonElement>('[data-arch-node]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-arch-node');
          faultNodeId = faultNodeId === id ? null : id;
          StudioAudio.playToggleClick();
          render();
        });
      });
    }

    if (latEl) latEl.textContent = `${totalMs} ms`;
    if (statusEl) {
      statusEl.textContent = faultNode ? 'DEGRADED // MITIGATED' : 'NOMINAL (100% SLA)';
      statusEl.style.color = faultNode ? '#fbbf24' : '#4ade80';
    }
    if (faultEl) faultEl.textContent = faultNode ? faultNode.label : 'NONE';
    if (logEl) {
      logEl.textContent = faultNode
        ? `⚡ CHAOS [${faultNode.faultAction}]: ${faultNode.mitigation}`
        : 'All 4 services healthy. Zero dropped packets across active pipeline.';
    }
  };

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-arch-sys') as ArchSystemId | null;
      if (!id || !ARCH_SYSTEMS[id]) return;
      activeSys = id;
      faultNodeId = null;
      tabBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      StudioAudio.playDetentClick();
      render();
    });
  });

  const timer = window.setInterval(() => {
    packetStep = (packetStep + 1) % 4;
    if (pipeEl) {
      const nodes = pipeEl.querySelectorAll<HTMLElement>('.arch-node-btn');
      nodes.forEach((n, idx) => n.classList.toggle('is-pulse', idx === packetStep));
    }
  }, 520);

  render();
  return () => window.clearInterval(timer);
}
