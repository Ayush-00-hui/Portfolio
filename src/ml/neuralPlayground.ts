/**
 * Lazy-loaded Educational Interactive ML Lab: 2D Binary Neural Playground.
 * Implements a genuine pure-TypeScript Multi-Layer Perceptron trained in bounded
 * async ticks (keeping main UI responsive, cancellable, and zero fabricated metrics).
 */

type DatasetKind = 'xor' | 'clusters' | 'rings';

interface Point2D {
  x: number; // normalized [-1, 1]
  y: number; // normalized [-1, 1]
  label: 0 | 1;
}

class TinyMLP {
  public readonly layerSizes: number[];
  public weights: number[][][] = []; // [layer][out][in]
  public biases: number[][] = []; // [layer][out]
  private velW: number[][][] = [];
  private velB: number[][] = [];
  public lastActs: number[][] = [];
  public epoch = 0;
  public loss = 0;
  public accuracy = 0;

  constructor(layerSizes: number[]) {
    this.layerSizes = layerSizes;
    this.resetWeights();
  }

  public resetWeights(): void {
    this.weights = [];
    this.biases = [];
    this.velW = [];
    this.velB = [];
    this.epoch = 0;
    this.loss = 0;
    this.accuracy = 0;

    // Seeded-ish deterministic spread combined with mild Xavier init
    for (let l = 1; l < this.layerSizes.length; l++) {
      const inDim = this.layerSizes[l - 1];
      const outDim = this.layerSizes[l];
      const scale = Math.sqrt(3.2 / (inDim + outDim));
      const wMat: number[][] = [];
      const bVec: number[] = [];
      const vwMat: number[][] = [];
      const vbVec: number[] = [];
      for (let j = 0; j < outDim; j++) {
        const row: number[] = [];
        for (let i = 0; i < inDim; i++) {
          row.push((Math.random() * 2 - 1) * scale);
        }
        wMat.push(row);
        bVec.push((Math.random() * 2 - 1) * 0.15);
        vwMat.push(new Array<number>(inDim).fill(0));
        vbVec.push(0);
      }
      this.weights.push(wMat);
      this.biases.push(bVec);
      this.velW.push(vwMat);
      this.velB.push(vbVec);
    }
  }

  public forward(x: number, y: number): number {
    const acts: number[][] = [[x, y]];
    for (let l = 0; l < this.weights.length; l++) {
      const prev = acts[l];
      const wMat = this.weights[l];
      const bVec = this.biases[l];
      const isOutput = l === this.weights.length - 1;
      const out: number[] = new Array(wMat.length);
      for (let j = 0; j < wMat.length; j++) {
        let z = bVec[j];
        const wRow = wMat[j];
        for (let i = 0; i < prev.length; i++) {
          z += wRow[i] * prev[i];
        }
        out[j] = isOutput ? 1 / (1 + Math.exp(-Math.max(-18, Math.min(18, z)))) : Math.tanh(z);
      }
      acts.push(out);
    }
    this.lastActs = acts;
    return acts[acts.length - 1][0];
  }

  public trainEpoch(data: readonly Point2D[], lr: number): { loss: number; accuracy: number } {
    if (data.length === 0) return { loss: 0, accuracy: 0 };

    const L = this.weights.length;
    const dW = this.weights.map((m) => m.map((r) => new Array<number>(r.length).fill(0)));
    const dB = this.biases.map((b) => new Array<number>(b.length).fill(0));

    let totalLoss = 0;
    let correct = 0;

    for (const pt of data) {
      const pred = this.forward(pt.x, pt.y);
      const eps = 1e-6;
      const p = Math.min(1 - eps, Math.max(eps, pred));
      totalLoss += -(pt.label * Math.log(p) + (1 - pt.label) * Math.log(1 - p));
      if ((pred >= 0.5 ? 1 : 0) === pt.label) correct++;

      // Output gradient for sigmoid + binary cross-entropy: dL/dz = (pred - y)
      let delta: number[] = [pred - pt.label];

      for (let l = L - 1; l >= 0; l--) {
        const prevAct = this.lastActs[l];
        const nextDelta: number[] = l > 0 ? new Array(prevAct.length).fill(0) : [];

        for (let j = 0; j < delta.length; j++) {
          const dj = delta[j];
          dB[l][j] += dj;
          for (let i = 0; i < prevAct.length; i++) {
            dW[l][j][i] += dj * prevAct[i];
            if (l > 0) {
              nextDelta[i] += dj * this.weights[l][j][i];
            }
          }
        }

        if (l > 0) {
          for (let i = 0; i < nextDelta.length; i++) {
            const a = this.lastActs[l][i];
            nextDelta[i] *= 1 - a * a; // tanh'(z)
          }
          delta = nextDelta;
        }
      }
    }

    const n = data.length;
    const momentum = 0.84;
    for (let l = 0; l < L; l++) {
      for (let j = 0; j < this.weights[l].length; j++) {
        const gB = dB[l][j] / n;
        this.velB[l][j] = momentum * this.velB[l][j] + gB;
        this.biases[l][j] -= lr * this.velB[l][j];
        for (let i = 0; i < this.weights[l][j].length; i++) {
          const gW = dW[l][j][i] / n + 0.0005 * this.weights[l][j][i];
          this.velW[l][j][i] = momentum * this.velW[l][j][i] + gW;
          this.weights[l][j][i] -= lr * this.velW[l][j][i];
        }
      }
    }

    this.epoch++;
    this.loss = totalLoss / n;
    this.accuracy = correct / n;
    return { loss: this.loss, accuracy: this.accuracy };
  }
}

function generateDataset(kind: DatasetKind): Point2D[] {
  const pts: Point2D[] = [];
  const rand = (s: number) => (Math.random() * 2 - 1) * s;

  if (kind === 'xor') {
    for (let i = 0; i < 64; i++) {
      const qx = i % 2 === 0 ? 1 : -1;
      const qy = i % 4 < 2 ? 1 : -1;
      const x = qx * (0.38 + Math.random() * 0.48) + rand(0.06);
      const y = qy * (0.38 + Math.random() * 0.48) + rand(0.06);
      pts.push({ x, y, label: x * y > 0 ? 1 : 0 });
    }
  } else if (kind === 'clusters') {
    for (let i = 0; i < 64; i++) {
      const c = i < 32 ? -1 : 1;
      const x = c * 0.42 + rand(0.32);
      const y = c * 0.36 + rand(0.32);
      pts.push({ x, y, label: c === 1 ? 1 : 0 });
    }
  } else {
    for (let i = 0; i < 64; i++) {
      const inner = i < 32;
      const r = inner ? 0.12 + Math.random() * 0.25 : 0.56 + Math.random() * 0.28;
      const a = Math.random() * Math.PI * 2;
      pts.push({
        x: Math.cos(a) * r,
        y: Math.sin(a) * r,
        label: inner ? 1 : 0,
      });
    }
  }
  return pts;
}

export class NeuralPlaygroundController {
  private readonly root: HTMLElement;
  private datasetKind: DatasetKind = 'xor';
  private hiddenArch: number[] = [6, 4];
  private lr = 0.14;
  private activeLabel: 0 | 1 = 1;
  private points: Point2D[] = [];
  private mlp = new TinyMLP([2, 6, 4, 1]);
  private lossHistory: number[] = [];
  private isTraining = false;
  private rafId = 0;
  private disposed = false;

  private boundaryCanvas!: HTMLCanvasElement;
  private networkSvg!: SVGSVGElement;
  private lossCanvas!: HTMLCanvasElement;
  private metricEl!: HTMLElement;
  private trainBtn!: HTMLButtonElement;

  constructor(root: HTMLElement) {
    this.root = root;
    this.points = generateDataset(this.datasetKind);
    this.mlp.trainEpoch(this.points, 0); // initial evaluation only (loss/acc)
    this.mlp.epoch = 0;
    this.lossHistory = [this.mlp.loss];
    this.renderShell();
    this.redrawAll();
  }

  private renderShell(): void {
    this.root.replaceChildren();
    const wrap = document.createElement('div');
    wrap.className = 'npg-lab';
    wrap.innerHTML = `
      <div class="npg-controls">
        <label class="npg-field">
          <span>Dataset</span>
          <select id="npg-dataset">
            <option value="xor" selected>XOR Quadrants</option>
            <option value="clusters">Two Clusters</option>
            <option value="rings">Concentric Rings</option>
          </select>
        </label>
        <label class="npg-field">
          <span>Hidden Layers</span>
          <select id="npg-arch">
            <option value="4">[4] Single Hidden</option>
            <option value="6,4" selected>[6, 4] Deep 2D</option>
            <option value="8,6">[8, 6] Wide Deep</option>
          </select>
        </label>
        <label class="npg-field">
          <span>Learning Rate</span>
          <select id="npg-lr">
            <option value="0.04">0.04 (Calm)</option>
            <option value="0.14" selected>0.14 (Balanced)</option>
            <option value="0.28">0.28 (Aggressive)</option>
          </select>
        </label>
        <div class="npg-actions">
          <button type="button" class="btn-solid sm" id="npg-train-btn">Start Training</button>
          <button type="button" class="btn-outline sm" id="npg-step-btn">+10 Epochs</button>
          <button type="button" class="btn-outline sm" id="npg-reset-btn">Reset</button>
        </div>
      </div>

      <div class="npg-grid">
        <div class="npg-pane">
          <div class="npg-pane-head">
            <span>DECISION BOUNDARY (CLICK TO ADD POINT)</span>
            <button type="button" class="pill-btn" id="npg-point-class">Adding: Class B (Green)</button>
          </div>
          <canvas id="npg-boundary-canvas" width="280" height="280" aria-label="2D Neural classification decision boundary"></canvas>
        </div>

        <div class="npg-pane">
          <div class="npg-pane-head">
            <span>LIVE WEIGHT GRAPH &amp; BCE LOSS</span>
            <span class="npg-metric" id="npg-metrics">Epoch 0 · Loss — · Acc —</span>
          </div>
          <svg id="npg-network-svg" viewBox="0 0 320 170" aria-label="Neural network weighted topology"></svg>
          <canvas id="npg-loss-canvas" width="320" height="92" aria-label="Training loss curve"></canvas>
        </div>
      </div>

      <p class="npg-note">
        Real browser-computed MLP backprop using <code>tanh</code> hidden activations and sigmoid binary cross-entropy.
        Synthetic educational demo — zero pre-baked boundary images.
      </p>
    `;
    this.root.appendChild(wrap);

    this.boundaryCanvas = wrap.querySelector('#npg-boundary-canvas') as HTMLCanvasElement;
    this.networkSvg = wrap.querySelector('#npg-network-svg') as unknown as SVGSVGElement;
    this.lossCanvas = wrap.querySelector('#npg-loss-canvas') as HTMLCanvasElement;
    this.metricEl = wrap.querySelector('#npg-metrics') as HTMLElement;
    this.trainBtn = wrap.querySelector('#npg-train-btn') as HTMLButtonElement;

    const dsEl = wrap.querySelector('#npg-dataset') as HTMLSelectElement;
    const archEl = wrap.querySelector('#npg-arch') as HTMLSelectElement;
    const lrEl = wrap.querySelector('#npg-lr') as HTMLSelectElement;
    const clsBtn = wrap.querySelector('#npg-point-class') as HTMLButtonElement;

    dsEl.addEventListener('change', () => {
      this.datasetKind = dsEl.value as DatasetKind;
      this.resetModel(true);
    });
    archEl.addEventListener('change', () => {
      this.hiddenArch = archEl.value.split(',').map((n) => Number(n));
      this.resetModel(false);
    });
    lrEl.addEventListener('change', () => {
      this.lr = Number(lrEl.value);
    });

    clsBtn.addEventListener('click', () => {
      this.activeLabel = this.activeLabel === 1 ? 0 : 1;
      clsBtn.textContent = this.activeLabel === 1 ? 'Adding: Class B (Green)' : 'Adding: Class A (Bronze)';
    });

    this.trainBtn.addEventListener('click', () => {
      this.setTraining(!this.isTraining);
    });

    wrap.querySelector('#npg-step-btn')?.addEventListener('click', () => {
      this.setTraining(false);
      for (let i = 0; i < 10; i++) {
        const res = this.mlp.trainEpoch(this.points, this.lr);
        this.lossHistory.push(res.loss);
      }
      this.redrawAll();
    });

    wrap.querySelector('#npg-reset-btn')?.addEventListener('click', () => {
      this.resetModel(true);
    });

    this.boundaryCanvas.addEventListener('click', (e) => {
      const r = this.boundaryCanvas.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      const ny = -(((e.clientY - r.top) / r.height) * 2 - 1);
      this.points.push({ x: nx, y: ny, label: this.activeLabel });
      this.redrawAll();
    });
  }

  private resetModel(regenData: boolean): void {
    this.setTraining(false);
    if (regenData) this.points = generateDataset(this.datasetKind);
    this.mlp = new TinyMLP([2, ...this.hiddenArch, 1]);
    this.mlp.trainEpoch(this.points, 0);
    this.mlp.epoch = 0;
    this.lossHistory = [this.mlp.loss];
    this.redrawAll();
  }

  private setTraining(running: boolean): void {
    this.isTraining = running;
    if (this.trainBtn) {
      this.trainBtn.textContent = running ? 'Pause Training' : 'Start Training';
    }
    if (running && !this.rafId) {
      const step = () => {
        if (this.disposed || !this.isTraining) {
          this.rafId = 0;
          return;
        }
        // Bounded 3 epochs/frame keeps UI crisp and stops automatically at 600 epochs
        for (let i = 0; i < 3; i++) {
          const res = this.mlp.trainEpoch(this.points, this.lr);
          this.lossHistory.push(res.loss);
          if (this.lossHistory.length > 240) this.lossHistory.shift();
        }
        this.redrawAll();
        if (this.mlp.epoch >= 600) {
          this.setTraining(false);
          return;
        }
        this.rafId = requestAnimationFrame(step);
      };
      this.rafId = requestAnimationFrame(step);
    } else if (!running && this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private redrawAll(): void {
    this.drawBoundary();
    this.drawNetworkSvg();
    this.drawLossCurve();
    if (this.metricEl) {
      this.metricEl.textContent = `Epoch ${this.mlp.epoch} · Loss ${this.mlp.loss.toFixed(3)} · Acc ${(
        this.mlp.accuracy * 100
      ).toFixed(1)}%`;
    }
  }

  private drawBoundary(): void {
    const ctx = this.boundaryCanvas?.getContext('2d');
    if (!ctx) return;
    const W = this.boundaryCanvas.width;
    const H = this.boundaryCanvas.height;
    const grid = 40;
    const cellW = W / grid;
    const cellH = H / grid;

    for (let gy = 0; gy < grid; gy++) {
      const ny = 1 - ((gy + 0.5) / grid) * 2;
      for (let gx = 0; gx < grid; gx++) {
        const nx = ((gx + 0.5) / grid) * 2 - 1;
        const p = this.mlp.forward(nx, ny);
        // Bronze (0) <-> Obsidian mid (0.5) <-> Mineral Green (1)
        const r = Math.round(p < 0.5 ? 180 * (1 - p * 2) * 0.38 + 14 : 14 + 48 * ((p - 0.5) * 2));
        const g = Math.round(p < 0.5 ? 154 * (1 - p * 2) * 0.34 + 16 : 16 + 150 * ((p - 0.5) * 2));
        const b = Math.round(p < 0.5 ? 118 * (1 - p * 2) * 0.30 + 20 : 20 + 82 * ((p - 0.5) * 2));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(Math.floor(gx * cellW), Math.floor(gy * cellH), Math.ceil(cellW), Math.ceil(cellH));
      }
    }

    // Coordinate crosshairs
    ctx.strokeStyle = 'rgba(233, 230, 223, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(W * 0.5, 0);
    ctx.lineTo(W * 0.5, H);
    ctx.moveTo(0, H * 0.5);
    ctx.lineTo(W, H * 0.5);
    ctx.stroke();

    for (const pt of this.points) {
      const sx = ((pt.x + 1) * 0.5) * W;
      const sy = ((1 - pt.y) * 0.5) * H;
      ctx.fillStyle = pt.label === 1 ? '#4ADE80' : '#B49A76';
      ctx.strokeStyle = '#08090B';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sx, sy, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  private drawNetworkSvg(): void {
    const svg = this.networkSvg;
    if (!svg) return;
    const ns = 'http://www.w3.org/2000/svg';
    svg.replaceChildren();

    const layers = this.mlp.layerSizes;
    const W = 320;
    const H = 170;
    const xPad = 36;
    const layerCoords: Array<Array<{ x: number; y: number }>> = [];

    for (let l = 0; l < layers.length; l++) {
      const x = xPad + (l / Math.max(1, layers.length - 1)) * (W - xPad * 2);
      const count = layers[l];
      const col: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < count; i++) {
        const y = ((i + 1) / (count + 1)) * H;
        col.push({ x, y });
      }
      layerCoords.push(col);
    }

    // Edges scaled & colored by live weight magnitudes
    for (let l = 0; l < this.mlp.weights.length; l++) {
      const wMat = this.mlp.weights[l];
      for (let j = 0; j < wMat.length; j++) {
        for (let i = 0; i < wMat[j].length; i++) {
          const w = wMat[j][i];
          const p0 = layerCoords[l][i];
          const p1 = layerCoords[l + 1][j];
          const line = document.createElementNS(ns, 'line');
          line.setAttribute('x1', String(p0.x));
          line.setAttribute('y1', String(p0.y));
          line.setAttribute('x2', String(p1.x));
          line.setAttribute('y2', String(p1.y));
          line.setAttribute('stroke', w >= 0 ? '#4ADE80' : '#B49A76');
          line.setAttribute('stroke-opacity', String(Math.min(0.88, Math.max(0.12, Math.abs(w) * 0.45))));
          line.setAttribute('stroke-width', String(Math.min(3.2, 0.7 + Math.abs(w) * 1.1)));
          svg.appendChild(line);
        }
      }
    }

    // Neurons
    for (let l = 0; l < layerCoords.length; l++) {
      for (const pt of layerCoords[l]) {
        const c = document.createElementNS(ns, 'circle');
        c.setAttribute('cx', String(pt.x));
        c.setAttribute('cy', String(pt.y));
        c.setAttribute('r', '6.5');
        c.setAttribute('fill', '#17191C');
        c.setAttribute('stroke', l === layerCoords.length - 1 ? '#4ADE80' : '#E9E6DF');
        c.setAttribute('stroke-width', '1.6');
        svg.appendChild(c);
      }
    }
  }

  private drawLossCurve(): void {
    const ctx = this.lossCanvas?.getContext('2d');
    if (!ctx) return;
    const W = this.lossCanvas.width;
    const H = this.lossCanvas.height;
    ctx.fillStyle = '#0D0F12';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = '#292B30';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, W - 1, H - 1);

    if (this.lossHistory.length < 2) return;
    const maxL = Math.max(0.8, ...this.lossHistory);

    ctx.strokeStyle = '#B49A76';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < this.lossHistory.length; i++) {
      const px = 8 + (i / Math.max(1, this.lossHistory.length - 1)) * (W - 16);
      const py = H - 10 - (this.lossHistory[i] / maxL) * (H - 22);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  public dispose(): void {
    this.disposed = true;
    this.setTraining(false);
  }
}

export function mountNeuralPlayground(root: HTMLElement): () => void {
  const ctrl = new NeuralPlaygroundController(root);
  return () => ctrl.dispose();
}
