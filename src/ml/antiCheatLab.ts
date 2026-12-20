import modelData from './anticheatModel.json';
import { buildTreePathSvg, evaluateWithTree0Trace } from './treeInspector';

interface LgbmLeafNode {
  leaf_value: number;
}

interface LgbmSplitNode {
  split_feature: number;
  threshold: number;
  decision_type: string;
  default_left: boolean;
  left_child: LgbmNode;
  right_child: LgbmNode;
}

type LgbmNode = LgbmLeafNode | LgbmSplitNode;

interface PresetRoute {
  id: number;
  kind: string;
  groundTruthSyntheticLabel: string;
  points: number[][];
}

function isSplitNode(node: LgbmNode): node is LgbmSplitNode {
  return 'split_feature' in node;
}

function evalTree(node: LgbmNode, features: number[]): number {
  let cur: LgbmNode = node;
  while (isSplitNode(cur)) {
    const val = features[cur.split_feature] ?? 0;
    const goLeft = Number.isNaN(val) ? cur.default_left : val <= cur.threshold;
    cur = goLeft ? cur.left_child : cur.right_child;
  }
  return cur.leaf_value;
}

function extractKinematicFeatures(points: number[][]): number[] {
  const n = points.length;
  const dists: number[] = [];
  const dts: number[] = [];
  const speeds: number[] = [];
  const headings: number[] = [];

  for (let i = 1; i < n; i++) {
    const dx = points[i][0] - points[i - 1][0];
    const dy = points[i][1] - points[i - 1][1];
    const dt = Math.max(0.2, points[i][2] - points[i - 1][2]);
    const dist = Math.hypot(dx, dy);
    dists.push(dist);
    dts.push(dt);
    speeds.push(dist / dt);
    headings.push(Math.atan2(dy, dx));
  }

  const accels: number[] = [];
  for (let i = 1; i < speeds.length; i++) {
    accels.push(Math.abs(speeds[i] - speeds[i - 1]) / Math.max(0.2, dts[i]));
  }
  if (accels.length === 0) accels.push(0);

  const jerks: number[] = [];
  for (let i = 1; i < accels.length; i++) {
    jerks.push(Math.abs(accels[i] - accels[i - 1]) / Math.max(0.2, dts[i + 1] ?? 1));
  }
  if (jerks.length === 0) jerks.push(0);

  const dhs: number[] = [];
  for (let i = 1; i < headings.length; i++) {
    let diff = Math.abs(headings[i] - headings[i - 1]) % (2 * Math.PI);
    if (diff > Math.PI) diff = 2 * Math.PI - diff;
    dhs.push(diff);
  }
  if (dhs.length === 0) dhs.push(0);

  const sortedAcc = [...accels].sort((a, b) => a - b);
  const p95Idx = Math.min(sortedAcc.length - 1, Math.floor(0.95 * (sortedAcc.length - 1)));
  const totalPath = Math.max(0.001, dists.reduce((s, v) => s + v, 0));
  const netDisp = Math.hypot(points[n - 1][0] - points[0][0], points[n - 1][1] - points[0][1]);
  const curvature = Math.min(12.0, totalPath / Math.max(1.0, netDisp));

  return [
    speeds.reduce((s, v) => s + v, 0) / Math.max(1, speeds.length),
    Math.max(...speeds, 0),
    sortedAcc[p95Idx],
    jerks.reduce((s, v) => s + v, 0) / jerks.length,
    dhs.reduce((s, v) => s + v, 0) / dhs.length,
    curvature,
    dts.reduce((s, v) => s + v, 0) / Math.max(1, dts.length),
    Math.max(...dists, 0),
  ];
}

function runInference(points: number[][]): {
  features: number[];
  prob: number;
  verdict: string;
  ruleFlagged: boolean;
  inferenceMs: number;
} {
  const t0 = performance.now();
  const features = extractKinematicFeatures(points);
  let margin = 0;
  for (const t of modelData.trees as Array<{ structure: LgbmNode }>) {
    margin += evalTree(t.structure, features);
  }
  const prob = 1 / (1 + Math.exp(-margin));
  const ruleFlagged = features[1] > 8.5 || features[7] > 32.0;
  const inferenceMs = Math.max(0.01, Number((performance.now() - t0).toFixed(3)));
  return {
    features,
    prob,
    verdict: prob >= 0.5 ? 'Anomalous Kinematics' : 'Consistent with Foot Movement',
    ruleFlagged,
    inferenceMs,
  };
}

function renderRouteSvg(points: number[][], anomalous: boolean): string {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = Math.max(10, maxX - minX);
  const spanY = Math.max(10, maxY - minY);
  const pad = 16;
  const w = 320;
  const h = 150;
  const coords = points.map((p) => {
    const px = pad + ((p[0] - minX) / spanX) * (w - pad * 2);
    const py = h - pad - ((p[1] - minY) / spanY) * (h - pad * 2);
    return `${px.toFixed(1)},${py.toFixed(1)}`;
  });
  const stroke = anomalous ? '#ef4444' : '#4ade80';
  return `<svg viewBox="0 0 ${w} ${h}" class="ml-route-svg" role="img" aria-label="Synthetic GPS trajectory plot">
    <polyline fill="none" stroke="${stroke}" stroke-width="2.2" points="${coords.join(' ')}" />
  </svg>`;
}

export function buildAntiCheatLabHtml(): string {
  const lgb = modelData.comparisons.lightgbm;
  const rule = modelData.comparisons.ruleBaseline;
  return `
    <div class="ml-lab" id="ml-anticheat-lab">
      <p class="ml-disclaimer">${modelData.disclaimer}</p>
      <div class="btn-row ml-preset-row">
        <button type="button" class="ctrl-btn active" data-ml-preset="normal">Normal Running</button>
        <button type="button" class="ctrl-btn" data-ml-preset="gpsJump">GPS Spoof Jump</button>
        <button type="button" class="ctrl-btn" data-ml-preset="vehicle">Vehicle Movement</button>
      </div>
      <div class="ml-lab-grid">
        <div class="ml-panel">
          <div id="ml-svg-wrap"></div>
          <div id="ml-verdict-box" class="ml-verdict-box"></div>
        </div>
        <div class="ml-panel">
          <h5 class="ml-subhead">Extracted Kinematic Features</h5>
          <div id="ml-features-list" class="ml-features-list"></div>
        </div>
      </div>
      <div class="ml-model-card">
        <h5 class="ml-subhead">Model Card · Held-Out Synthetic Test Split (${modelData.dataset.testRoutes} routes, route-level split)</h5>
        <p class="ml-card-metrics">
          LightGBM (${modelData.trees.length} trees): Precision <strong>${lgb.precision}</strong> · Recall <strong>${lgb.recall}</strong> · F1 <strong>${lgb.f1}</strong> · FPR <strong>${lgb.fpr}</strong>
          <br/>
          Rule Baseline (speed &gt; 8.5 m/s or jump &gt; 32 m): F1 <strong>${rule.f1}</strong> · FPR <strong>${rule.fpr}</strong> (FP=${rule.confusionMatrix.fp})
        </p>
      </div>
      <div class="ml-tree-inspector">
        <h5 class="ml-subhead">Interactive LightGBM Tree #0 Decision Path Explorer</h5>
        <div class="ml-tree-sliders">
          <label>maxSpeedMps <span id="ti-val-1">3.6</span><input type="range" id="ti-slider-1" min="0.5" max="45" step="0.5" value="3.6"></label>
          <label>meanHeadingChangeRad <span id="ti-val-4">1.4</span><input type="range" id="ti-slider-4" min="0.05" max="3.1" step="0.05" value="1.4"></label>
          <label>curvatureRatio <span id="ti-val-5">2.1</span><input type="range" id="ti-slider-5" min="1.0" max="6.0" step="0.05" value="2.1"></label>
          <label>maxStepJumpM <span id="ti-val-7">8.0</span><input type="range" id="ti-slider-7" min="1" max="120" step="1" value="8"></label>
        </div>
        <div id="ti-tree-verdict" class="ml-tree-verdict"></div>
        <div id="ti-tree-svg-wrap"></div>
      </div>
    </div>
  `;
}

export function mountAntiCheatLab(root: HTMLElement): void {
  const presets = modelData.presets as Record<string, PresetRoute>;
  const svgWrap = root.querySelector('#ml-svg-wrap');
  const verdictBox = root.querySelector('#ml-verdict-box');
  const featList = root.querySelector('#ml-features-list');
  const btns = root.querySelectorAll<HTMLButtonElement>('[data-ml-preset]');

  const selectPreset = (key: string) => {
    const route = presets[key] ?? presets.normal;
    const res = runInference(route.points);
    btns.forEach((b) => b.classList.toggle('active', b.getAttribute('data-ml-preset') === key));

    if (svgWrap) {
      svgWrap.innerHTML = renderRouteSvg(route.points, res.prob >= 0.5);
    }
    if (verdictBox) {
      const pct = (res.prob * 100).toFixed(1);
      verdictBox.innerHTML = `
        <div class="ml-verdict-title" style="color:${res.prob >= 0.5 ? '#f87171' : '#4ade80'}">${res.verdict} (${pct}%)</div>
        <div class="ml-verdict-meta">
          Rule baseline: ${res.ruleFlagged ? 'Flagged' : 'Passed'} · Browser inference: ${res.inferenceMs} ms<br/>
          Synthetic label: ${route.groundTruthSyntheticLabel}
        </div>
      `;
    }
    if (featList) {
      featList.innerHTML = (modelData.featureNames as string[])
        .map(
          (name, idx) =>
            `<div class="ml-feat-row"><span>${name}</span><strong>${res.features[idx].toFixed(2)}</strong></div>`
        )
        .join('');
    }
    syncSlidersFromFeatures(res.features);
  };

  const s1 = root.querySelector<HTMLInputElement>('#ti-slider-1');
  const s4 = root.querySelector<HTMLInputElement>('#ti-slider-4');
  const s5 = root.querySelector<HTMLInputElement>('#ti-slider-5');
  const s7 = root.querySelector<HTMLInputElement>('#ti-slider-7');
  const treeSvgWrap = root.querySelector('#ti-tree-svg-wrap');
  const treeVerdictEl = root.querySelector('#ti-tree-verdict');
  let activeFeatures = [3.1, 3.6, 0.5, 0.2, 1.4, 2.1, 1.0, 8.0];

  const renderTreeInspector = () => {
    if (s1) activeFeatures[1] = Number(s1.value);
    if (s4) activeFeatures[4] = Number(s4.value);
    if (s5) activeFeatures[5] = Number(s5.value);
    if (s7) activeFeatures[7] = Number(s7.value);

    const v1 = root.querySelector('#ti-val-1');
    const v4 = root.querySelector('#ti-val-4');
    const v5 = root.querySelector('#ti-val-5');
    const v7 = root.querySelector('#ti-val-7');
    if (v1 && s1) v1.textContent = s1.value;
    if (v4 && s4) v4.textContent = s4.value;
    if (v5 && s5) v5.textContent = s5.value;
    if (v7 && s7) v7.textContent = s7.value;

    const insp = evaluateWithTree0Trace(activeFeatures);
    if (treeSvgWrap) treeSvgWrap.innerHTML = buildTreePathSvg(insp);
    if (treeVerdictEl) {
      const pct = (insp.prob * 100).toFixed(1);
      treeVerdictEl.innerHTML = `${insp.treeCount}-Tree Ensemble Score: <strong style="color:${insp.prob >= 0.5 ? '#f87171' : '#4ade80'}">${pct}% Anomaly</strong> (margin ${insp.totalMargin.toFixed(2)})`;
    }
  };

  function syncSlidersFromFeatures(f: number[]) {
    activeFeatures = [...f];
    if (s1) s1.value = String(Math.min(45, Math.max(0.5, Number(f[1].toFixed(1)))));
    if (s4) s4.value = String(Math.min(3.1, Math.max(0.05, Number(f[4].toFixed(2)))));
    if (s5) s5.value = String(Math.min(6.0, Math.max(1.0, Number(f[5].toFixed(2)))));
    if (s7) s7.value = String(Math.min(120, Math.max(1, Number(f[7].toFixed(0)))));
    renderTreeInspector();
  }

  [s1, s4, s5, s7].forEach((sl) => sl?.addEventListener('input', renderTreeInspector));

  btns.forEach((b) => {
    b.addEventListener('click', () => {
      const k = b.getAttribute('data-ml-preset') || 'normal';
      selectPreset(k);
    });
  });

  selectPreset('normal');
}
