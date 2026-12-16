/**
 * TerritorySimulation.ts
 *
 * Pure, deterministic state machine & metric spatial engine for the Territory Runner demo.
 *
 * Coordinate System:
 * - Local tangent-plane metric projection centered on the neighborhood park origin (0, 0).
 * - Explicit scale: `METERS_PER_WORLD_UNIT = 35.0` (1 Three.js world unit = 35 meters).
 * - A 12 × 12 world-unit park represents a 420 m × 420 m urban neighborhood block.
 * - Snap-to-Close beacon radius: `SNAP_TO_CLOSE_METERS = 30.0` (0.857 world units), matching
 *   the Territory Runner mobile app specification.
 */

export type TerritoryPhase =
  | 'READY'
  | 'RUNNING'
  | 'APPROACHING_START'
  | 'LOOP_CLOSED'
  | 'CAPTURED'
  | 'CELEBRATING'
  | 'COMPLETE';

export type TerritoryPhoneScreen = 'home' | 'live' | 'map' | 'tools';

export interface TerritorySimulationState {
  phase: TerritoryPhase;
  stageLabel: string;
  progress: number;
  distanceMeters: number;
  areaSqM: number;
  elapsedRunSeconds: number;
  paceMinPerKm: number;
  distanceToStartMeters: number;
  snapToCloseActive: boolean;
  capturedPolygon: [number, number][] | null;
  routeTrail: [number, number][];
  runnerWorldPos: [number, number];
  runnerHeadingRad: number;
  runnerSpeedWorld: number;
  turnRateRadPerSec: number;
  recommendedPhoneScreen: TerritoryPhoneScreen;
  errorMessage: string | null;
  manualPlayActive: boolean;
  rivalOverlapActive?: boolean;
}

export interface PolygonValidationResult {
  valid: boolean;
  areaSqM: number;
  reason?: string;
}

export interface TerritoryStorySnapshot {
  storyProgress: number;
  loopProgress: number;
  runnerWorldPos: [number, number];
  runnerHeadingRad: number;
  runnerSpeedWorld: number;
  turnRateRadPerSec: number;
  routeTrail: [number, number][];
  previewPolygon: [number, number][] | null;
  polygonExtrude: number;
  snapToCloseActive: boolean;
  recommendedPhoneScreen: TerritoryPhoneScreen;
}

export const METERS_PER_WORLD_UNIT = 35.0;
export const SNAP_TO_CLOSE_METERS = 30.0;
export const MIN_CAPTURE_AREA_SQM = 150.0;
export const MIN_LOOP_DISTANCE_METERS = 60.0;

/**
 * Default organic closed-loop park jogging route in world coordinates (meters = coord * 35).
 * Designed to follow the curved park path without self-intersection or overlapping rival turf.
 */
export const DEFAULT_PARK_LOOP_WAYPOINTS: readonly [number, number][] = [
  [0.35, 0.25],
  [1.55, 0.05],
  [2.75, 0.35],
  [3.35, 1.35],
  [3.15, 2.45],
  [2.05, 3.25],
  [0.85, 3.05],
  [0.15, 2.15],
  [0.05, 1.05],
];

export const RIVAL_TERRITORY_COORDS: readonly [number, number][] = [
  [-3.8, -3.4],
  [-1.4, -3.6],
  [-1.1, -1.4],
  [-3.5, -1.1],
];

function isPointInsidePolygon(
  pt: readonly [number, number],
  poly: readonly [number, number][]
): boolean {
  let inside = false;
  const [px, pz] = pt;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    const intersect = zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

const PHASE_LABELS: Record<TerritoryPhase, string> = {
  READY: 'READY TO RUN',
  RUNNING: 'GPS TRACKING ACTIVE',
  APPROACHING_START: 'SNAP-TO-CLOSE (<30m)',
  LOOP_CLOSED: 'LOOP CLOSED',
  CAPTURED: 'TERRITORY CAPTURED',
  CELEBRATING: 'TURF CLAIMED',
  COMPLETE: 'RUN COMPLETE',
};

const PHASE_PHONE_SCREEN: Record<TerritoryPhase, TerritoryPhoneScreen> = {
  READY: 'home',
  RUNNING: 'live',
  APPROACHING_START: 'live',
  LOOP_CLOSED: 'map',
  CAPTURED: 'map',
  CELEBRATING: 'tools',
  COMPLETE: 'map',
};

/**
 * Computes signed area in world² via the Shoelace formula, then converts to metric m²
 * using `METERS_PER_WORLD_UNIT²`.
 */
export function computeMetricPolygonArea(coords: readonly [number, number][]): number {
  if (coords.length < 3) return 0;
  let shoelace = 0;
  for (let i = 0; i < coords.length; i++) {
    const [x1, z1] = coords[i];
    const [x2, z2] = coords[(i + 1) % coords.length];
    shoelace += x1 * z2 - x2 * z1;
  }
  const worldArea = Math.abs(shoelace) * 0.5;
  return Math.round(worldArea * METERS_PER_WORLD_UNIT * METERS_PER_WORLD_UNIT);
}

function ccw(ax: number, az: number, bx: number, bz: number, cx: number, cz: number): number {
  return (cx - ax) * (bz - az) - (cz - az) * (bx - ax);
}

function segmentsIntersect(
  a1: [number, number],
  a2: [number, number],
  b1: [number, number],
  b2: [number, number]
): boolean {
  const d1 = ccw(b1[0], b1[1], b2[0], b2[1], a1[0], a1[1]);
  const d2 = ccw(b1[0], b1[1], b2[0], b2[1], a2[0], a2[1]);
  const d3 = ccw(a1[0], a1[1], a2[0], a2[1], b1[0], b1[1]);
  const d4 = ccw(a1[0], a1[1], a2[0], a2[1], b2[0], b2[1]);

  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return true;
  }
  return false;
}

/**
 * Checks whether a closed polygon has any non-adjacent self-intersecting edges.
 */
export function hasPolygonSelfIntersection(coords: readonly [number, number][]): boolean {
  const n = coords.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const a1: [number, number] = [coords[i][0], coords[i][1]];
    const a2: [number, number] = [coords[(i + 1) % n][0], coords[(i + 1) % n][1]];
    for (let j = i + 2; j < n; j++) {
      // Skip adjacent closing edge
      if (i === 0 && j === n - 1) continue;
      const b1: [number, number] = [coords[j][0], coords[j][1]];
      const b2: [number, number] = [coords[(j + 1) % n][0], coords[(j + 1) % n][1]];
      if (segmentsIntersect(a1, a2, b1, b2)) return true;
    }
  }
  return false;
}

export function validateClosedRoute(coords: readonly [number, number][]): PolygonValidationResult {
  if (coords.length < 3) {
    return { valid: false, areaSqM: 0, reason: 'Route requires at least 3 GPS points.' };
  }
  if (hasPolygonSelfIntersection(coords)) {
    return { valid: false, areaSqM: 0, reason: 'Self-intersecting route rejected.' };
  }
  const areaSqM = computeMetricPolygonArea(coords);
  if (areaSqM < MIN_CAPTURE_AREA_SQM) {
    return { valid: false, areaSqM: 0, reason: `Enclosed area too small (< ${MIN_CAPTURE_AREA_SQM} m²).` };
  }
  return { valid: true, areaSqM };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function wrapAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class TerritorySimulation {
  private state: TerritorySimulationState;
  private readonly listeners = new Set<(state: TerritorySimulationState) => void>();

  // Pre-sampled closed polyline for smooth deterministic traversal
  private readonly sampledLoop: [number, number][] = [];
  private readonly cumulativeDistWorld: number[] = [];
  private totalLoopWorldLength = 0;

  private phaseTimer = 0;
  private readonly runDurationSeconds = 7.2; // Crisp ~7.2s run + ~2.1s capture/celebrate = ~9.3s total
  private lastSampledProgress = -1;
  private manualTrailDist = 0;
  private manualEmitTimer = 0;

  constructor() {
    this.buildSampledLoop(DEFAULT_PARK_LOOP_WAYPOINTS);
    this.state = this.createInitialState();
  }

  private buildSampledLoop(waypoints: readonly [number, number][]): void {
    this.sampledLoop.length = 0;
    this.cumulativeDistWorld.length = 0;
    const subdivisions = 16;
    const n = waypoints.length;

    // Catmull-Rom closed loop sampling
    for (let i = 0; i < n; i++) {
      const p0 = waypoints[(i - 1 + n) % n];
      const p1 = waypoints[i];
      const p2 = waypoints[(i + 1) % n];
      const p3 = waypoints[(i + 2) % n];

      for (let s = 0; s < subdivisions; s++) {
        const t = s / subdivisions;
        const t2 = t * t;
        const t3 = t2 * t;
        const x =
          0.5 *
          (2 * p1[0] +
            (-p0[0] + p2[0]) * t +
            (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
            (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
        const z =
          0.5 *
          (2 * p1[1] +
            (-p0[1] + p2[1]) * t +
            (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
            (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
        this.sampledLoop.push([x, z]);
      }
    }

    // Close explicitly back to start
    this.sampledLoop.push([this.sampledLoop[0][0], this.sampledLoop[0][1]]);

    let acc = 0;
    this.cumulativeDistWorld.push(0);
    for (let i = 1; i < this.sampledLoop.length; i++) {
      const dx = this.sampledLoop[i][0] - this.sampledLoop[i - 1][0];
      const dz = this.sampledLoop[i][1] - this.sampledLoop[i - 1][1];
      acc += Math.hypot(dx, dz);
      this.cumulativeDistWorld.push(acc);
    }
    this.totalLoopWorldLength = acc;
  }

  private sampleAtProgress(t: number): { pos: [number, number]; heading: number } {
    const clamped = Math.max(0, Math.min(1, t));
    const targetDist = clamped * this.totalLoopWorldLength;

    let idx = 0;
    while (idx < this.cumulativeDistWorld.length - 2 && this.cumulativeDistWorld[idx + 1] < targetDist) {
      idx++;
    }
    const d0 = this.cumulativeDistWorld[idx];
    const d1 = this.cumulativeDistWorld[idx + 1];
    const segLen = Math.max(1e-6, d1 - d0);
    const localT = (targetDist - d0) / segLen;

    const pA = this.sampledLoop[idx];
    const pB = this.sampledLoop[idx + 1];
    const x = lerp(pA[0], pB[0], localT);
    const z = lerp(pA[1], pB[1], localT);
    const heading = Math.atan2(pB[0] - pA[0], pB[1] - pA[1]);
    return { pos: [x, z], heading };
  }

  private createInitialState(): TerritorySimulationState {
    const start = this.sampleAtProgress(0);
    return {
      phase: 'READY',
      stageLabel: PHASE_LABELS.READY,
      progress: 0,
      distanceMeters: 0,
      areaSqM: 0,
      elapsedRunSeconds: 0,
      paceMinPerKm: 0,
      distanceToStartMeters: 0,
      snapToCloseActive: false,
      capturedPolygon: null,
      routeTrail: [],
      runnerWorldPos: start.pos,
      runnerHeadingRad: start.heading,
      runnerSpeedWorld: 0,
      turnRateRadPerSec: 0,
      recommendedPhoneScreen: PHASE_PHONE_SCREEN.READY,
      errorMessage: null,
      manualPlayActive: false,
      rivalOverlapActive: false,
    };
  }

  public getState(): TerritorySimulationState {
    return {
      ...this.state,
      capturedPolygon: this.state.capturedPolygon ? this.state.capturedPolygon.map((p) => [p[0], p[1]]) : null,
      routeTrail: this.state.routeTrail.map((p) => [p[0], p[1]]),
      runnerWorldPos: [this.state.runnerWorldPos[0], this.state.runnerWorldPos[1]],
    };
  }

  public subscribe(listener: (state: TerritorySimulationState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snapshot = this.getState();
    this.listeners.forEach((fn) => fn(snapshot));
  }

  public startRun(): void {
    // Allow starting from READY or restarting from COMPLETE
    const start = this.sampleAtProgress(0);
    this.phaseTimer = 0;
    this.lastSampledProgress = 0;
    this.state = {
      phase: 'RUNNING',
      stageLabel: PHASE_LABELS.RUNNING,
      progress: 0,
      distanceMeters: 0,
      areaSqM: 0,
      elapsedRunSeconds: 0,
      paceMinPerKm: 4.35,
      distanceToStartMeters: 0,
      snapToCloseActive: false,
      capturedPolygon: null,
      routeTrail: [[start.pos[0], start.pos[1]]],
      runnerWorldPos: start.pos,
      runnerHeadingRad: start.heading,
      runnerSpeedWorld: this.totalLoopWorldLength / this.runDurationSeconds,
      turnRateRadPerSec: 0,
      recommendedPhoneScreen: PHASE_PHONE_SCREEN.RUNNING,
      errorMessage: null,
      manualPlayActive: false,
    };
    this.emit();
  }

  public reset(): void {
    this.phaseTimer = 0;
    this.lastSampledProgress = -1;
    this.state = this.createInitialState();
    this.emit();
  }

  public getDefaultLoopPolygon(): [number, number][] {
    return this.sampledLoop.slice(0, -1).map(([x, z]): [number, number] => [x, z]);
  }

  /**
   * Computes a non-destructive deterministic preview snapshot for scroll-driven
   * storytelling (0..1) without mutating READY phase or manual simulation state.
   */
  public getStorySnapshot(progress: number): TerritoryStorySnapshot {
    const p = Math.max(0, Math.min(1, progress));
    const loopEnd = 0.84;
    const loopProgress = Math.max(0, Math.min(1, p / loopEnd));
    const { pos, heading } = this.sampleAtProgress(loopProgress);

    if (p <= 0.01) {
      return {
        storyProgress: p,
        loopProgress: 0,
        runnerWorldPos: pos,
        runnerHeadingRad: heading,
        runnerSpeedWorld: 0,
        turnRateRadPerSec: 0,
        routeTrail: [],
        previewPolygon: null,
        polygonExtrude: 0,
        snapToCloseActive: false,
        recommendedPhoneScreen: 'home',
      };
    }

    const targetDist = loopProgress * this.totalLoopWorldLength;
    const routeTrail: [number, number][] = [];
    for (let i = 0; i < this.sampledLoop.length; i++) {
      if (this.cumulativeDistWorld[i] <= targetDist) {
        routeTrail.push([this.sampledLoop[i][0], this.sampledLoop[i][1]]);
      } else {
        break;
      }
    }
    if (loopProgress >= 1) {
      const first = this.sampledLoop[0];
      routeTrail.push([first[0], first[1]]);
    } else {
      routeTrail.push([pos[0], pos[1]]);
    }

    const hPrev = this.sampleAtProgress(Math.max(0, loopProgress - 0.015)).heading;
    const hNext = this.sampleAtProgress(Math.min(1, loopProgress + 0.015)).heading;
    const dHeading = wrapAngle(hNext - hPrev);
    const dtSpan = 0.03 * this.runDurationSeconds;
    const turnRate = loopProgress < 1 ? dHeading / Math.max(1e-4, dtSpan) : 0;

    const baseSpeed = this.totalLoopWorldLength / this.runDurationSeconds;
    const accelFactor = Math.min(1, loopProgress / 0.06);
    const runnerSpeedWorld = loopProgress < 1 ? baseSpeed * (0.45 + 0.55 * accelFactor) : 0;

    const startPos = this.sampledLoop[0];
    const distToStartMeters =
      Math.hypot(pos[0] - startPos[0], pos[1] - startPos[1]) * METERS_PER_WORLD_UNIT;
    const snapToCloseActive =
      loopProgress >= 0.6 && loopProgress < 1 && distToStartMeters <= SNAP_TO_CLOSE_METERS;

    const previewPolygon = p >= loopEnd ? this.getDefaultLoopPolygon() : null;
    const extrudeRaw = Math.max(0, Math.min(1, (p - loopEnd) / (0.98 - loopEnd)));
    const polygonExtrude = extrudeRaw * extrudeRaw * (3 - 2 * extrudeRaw);

    const recommendedPhoneScreen: TerritoryPhoneScreen =
      p >= 0.94 ? 'tools' : p >= loopEnd ? 'map' : 'live';

    return {
      storyProgress: p,
      loopProgress,
      runnerWorldPos: pos,
      runnerHeadingRad: heading,
      runnerSpeedWorld,
      turnRateRadPerSec: turnRate,
      routeTrail,
      previewPolygon,
      polygonExtrude,
      snapToCloseActive,
      recommendedPhoneScreen,
    };
  }

  /**
   * Validates and captures a user-drawn custom polygon in world coordinates.
   */
  public captureCustomPolygon(coords: readonly [number, number][]): PolygonValidationResult {
    const res = validateClosedRoute(coords);
    if (!res.valid) {
      this.state.errorMessage = res.reason ?? 'Invalid route';
      this.emit();
      return res;
    }

    const poly = coords.map(([x, z]): [number, number] => [x, z]);
    this.state = {
      ...this.state,
      phase: 'COMPLETE',
      stageLabel: PHASE_LABELS.CAPTURED,
      areaSqM: res.areaSqM,
      capturedPolygon: poly,
      routeTrail: [...poly, [poly[0][0], poly[0][1]]],
      runnerSpeedWorld: 0,
      turnRateRadPerSec: 0,
      snapToCloseActive: false,
      recommendedPhoneScreen: 'map',
      errorMessage: null,
    };
    this.emit();
    return res;
  }

  public startManualPlay(): void {
    const startPt = this.sampledLoop[0] ?? [0.35, 0.25];
    const startH = Math.atan2(1, 0);
    this.phaseTimer = 0;
    this.manualTrailDist = 0;
    this.manualEmitTimer = 0;
    this.state = {
      phase: 'RUNNING',
      stageLabel: 'PLAY DEMO · WASD / ARROWS',
      progress: 0,
      distanceMeters: 0,
      areaSqM: 0,
      elapsedRunSeconds: 0,
      paceMinPerKm: 0,
      distanceToStartMeters: 0,
      snapToCloseActive: false,
      capturedPolygon: null,
      routeTrail: [[startPt[0], startPt[1]]],
      runnerWorldPos: [startPt[0], startPt[1]],
      runnerHeadingRad: startH,
      runnerSpeedWorld: 0,
      turnRateRadPerSec: 0,
      recommendedPhoneScreen: 'live',
      errorMessage: null,
      manualPlayActive: true,
    };
    this.emit();
  }

  public stopManualPlay(): void {
    if (this.state.manualPlayActive) {
      this.reset();
    }
  }

  public isManualPlayActive(): boolean {
    return this.state.manualPlayActive;
  }

  public stepManualMove(ix: number, iz: number, dt: number): void {
    if (
      !this.state.manualPlayActive ||
      (this.state.phase !== 'RUNNING' && this.state.phase !== 'APPROACHING_START')
    ) {
      return;
    }
    const mag = Math.hypot(ix, iz);
    if (mag < 0.05) {
      if (this.state.runnerSpeedWorld !== 0 || this.state.turnRateRadPerSec !== 0) {
        this.state.runnerSpeedWorld = 0;
        this.state.turnRateRadPerSec = 0;
      }
      return;
    }
    const nx = ix / mag;
    const nz = iz / mag;
    const speedWorld = 1.95;
    const [curX, curZ] = this.state.runnerWorldPos;
    const nextX = Math.max(-4.1, Math.min(4.1, curX + nx * speedWorld * dt));
    const nextZ = Math.max(-4.1, Math.min(4.1, curZ + nz * speedWorld * dt));
    const moved = Math.hypot(nextX - curX, nextZ - curZ);

    const prevH = this.state.runnerHeadingRad;
    const targetH = Math.atan2(nx, nz);
    const dH = wrapAngle(targetH - prevH);
    const nextH = prevH + dH * Math.min(1, dt * 10);

    this.state.runnerWorldPos = [nextX, nextZ];
    this.state.runnerHeadingRad = nextH;
    this.state.runnerSpeedWorld = speedWorld;
    this.state.turnRateRadPerSec = dH / Math.max(1e-3, dt);
    this.state.elapsedRunSeconds += dt;
    this.manualTrailDist += moved;
    this.state.distanceMeters = Math.round(this.manualTrailDist * METERS_PER_WORLD_UNIT);

    const lastPt = this.state.routeTrail[this.state.routeTrail.length - 1];
    if (!lastPt || Math.hypot(nextX - lastPt[0], nextZ - lastPt[1]) >= 0.24) {
      this.state.routeTrail.push([nextX, nextZ]);
    }

    const startPt = this.state.routeTrail[0] ?? [0.35, 0.25];
    const distToStartMeters = Math.hypot(nextX - startPt[0], nextZ - startPt[1]) * METERS_PER_WORLD_UNIT;
    this.state.distanceToStartMeters = Math.round(distToStartMeters);
    this.state.rivalOverlapActive = isPointInsidePolygon([nextX, nextZ], RIVAL_TERRITORY_COORDS);
    if (this.state.rivalOverlapActive) {
      this.state.stageLabel = 'CONTESTED OVERLAP // ST_Intersection';
    } else if (!this.state.snapToCloseActive) {
      this.state.stageLabel = 'PLAY DEMO · WASD / ARROWS';
    }

    if (this.state.distanceMeters >= MIN_LOOP_DISTANCE_METERS && this.state.routeTrail.length >= 6) {
      this.state.snapToCloseActive = distToStartMeters <= SNAP_TO_CLOSE_METERS * 1.15;
      if (this.state.snapToCloseActive) {
        this.state.stageLabel = 'RETURN TO RING TO CLAIM!';
      }
      if (distToStartMeters <= SNAP_TO_CLOSE_METERS * 0.65) {
        const closedCoords = [...this.state.routeTrail];
        const validation = validateClosedRoute(closedCoords);
        this.state.manualPlayActive = false;
        this.state.runnerSpeedWorld = 0;
        this.state.turnRateRadPerSec = 0;
        this.state.snapToCloseActive = false;
        if (validation.valid) {
          this.phaseTimer = 0;
          this.state.phase = 'LOOP_CLOSED';
          this.state.stageLabel = PHASE_LABELS.LOOP_CLOSED;
          this.state.areaSqM = validation.areaSqM;
          this.state.capturedPolygon = closedCoords;
          this.state.routeTrail.push([startPt[0], startPt[1]]);
          this.state.recommendedPhoneScreen = PHASE_PHONE_SCREEN.LOOP_CLOSED;
          this.state.errorMessage = null;
        } else {
          this.state.phase = 'COMPLETE';
          this.state.stageLabel = 'ROUTE TOO NARROW';
          this.state.errorMessage = validation.reason ?? 'Loop area too small to capture.';
        }
        this.emit();
        return;
      }
    }

    this.manualEmitTimer += dt;
    if (this.manualEmitTimer >= 0.14) {
      this.manualEmitTimer = 0;
      this.emit();
    }
  }

  public step(dt: number): void {
    if (dt <= 0) return;
    if (this.state.manualPlayActive) return;

    const phase = this.state.phase;
    if (phase === 'READY' || phase === 'COMPLETE') {
      return;
    }

    if (phase === 'RUNNING' || phase === 'APPROACHING_START') {
      const prevHeading = this.state.runnerHeadingRad;
      const nextProgress = Math.min(1.0, this.state.progress + dt / this.runDurationSeconds);
      const { pos, heading } = this.sampleAtProgress(nextProgress);

      const startPos = this.sampledLoop[0];
      const distToStartMeters = Math.hypot(pos[0] - startPos[0], pos[1] - startPos[1]) * METERS_PER_WORLD_UNIT;
      const distanceMeters = nextProgress * this.totalLoopWorldLength * METERS_PER_WORLD_UNIT;

      if (nextProgress - this.lastSampledProgress >= 0.015 || nextProgress >= 1.0) {
        this.state.routeTrail.push([pos[0], pos[1]]);
        this.lastSampledProgress = nextProgress;
      }

      const dHeading = wrapAngle(heading - prevHeading);
      const turnRate = dHeading / Math.max(1e-4, dt);

      // Smoothly ramp speed in first 0.5s and decelerate slightly at the end
      const baseSpeed = this.totalLoopWorldLength / this.runDurationSeconds;
      const accelFactor = Math.min(1, nextProgress / 0.06);
      const speedWorld = baseSpeed * (0.4 + 0.6 * accelFactor);

      this.state.progress = nextProgress;
      this.state.distanceMeters = Math.round(distanceMeters);
      this.state.elapsedRunSeconds += dt;
      this.state.distanceToStartMeters = Math.round(distToStartMeters);
      this.state.runnerWorldPos = pos;
      this.state.runnerHeadingRad = heading;
      this.state.runnerSpeedWorld = speedWorld;
      this.state.turnRateRadPerSec = turnRate;

      // Transition RUNNING -> APPROACHING_START when past 60% and inside 30m Snap-to-Close radius
      if (nextProgress >= 0.6 && distToStartMeters <= SNAP_TO_CLOSE_METERS && phase === 'RUNNING') {
        this.state.phase = 'APPROACHING_START';
        this.state.stageLabel = PHASE_LABELS.APPROACHING_START;
        this.state.snapToCloseActive = true;
        this.state.recommendedPhoneScreen = PHASE_PHONE_SCREEN.APPROACHING_START;
      }

      // Transition APPROACHING_START -> LOOP_CLOSED at completion of loop
      if (nextProgress >= 1.0) {
        this.closeLoop();
      } else {
        this.emit();
      }
      return;
    }

    if (phase === 'LOOP_CLOSED') {
      this.phaseTimer += dt;
      if (this.phaseTimer >= 0.28) {
        this.phaseTimer = 0;
        this.state.phase = 'CAPTURED';
        this.state.stageLabel = PHASE_LABELS.CAPTURED;
        this.state.recommendedPhoneScreen = PHASE_PHONE_SCREEN.CAPTURED;
        this.emit();
      }
      return;
    }

    if (phase === 'CAPTURED') {
      this.phaseTimer += dt;
      if (this.phaseTimer >= 0.5) {
        this.phaseTimer = 0;
        this.state.phase = 'CELEBRATING';
        this.state.stageLabel = PHASE_LABELS.CELEBRATING;
        this.state.recommendedPhoneScreen = PHASE_PHONE_SCREEN.CELEBRATING;
        this.emit();
      }
      return;
    }

    if (phase === 'CELEBRATING') {
      this.phaseTimer += dt;
      if (this.phaseTimer >= 1.3) {
        this.phaseTimer = 0;
        this.state.phase = 'COMPLETE';
        this.state.stageLabel = PHASE_LABELS.COMPLETE;
        this.state.recommendedPhoneScreen = PHASE_PHONE_SCREEN.COMPLETE;
        this.emit();
      }
    }
  }

  private closeLoop(): void {
    // Validate the polygon ONLY when the loop closes
    const polygonCoords = this.sampledLoop.slice(0, -1);
    const validation = validateClosedRoute(polygonCoords);

    if (!validation.valid || this.state.distanceMeters < MIN_LOOP_DISTANCE_METERS) {
      this.state.phase = 'COMPLETE';
      this.state.stageLabel = 'ROUTE INVALID';
      this.state.areaSqM = 0;
      this.state.capturedPolygon = null;
      this.state.runnerSpeedWorld = 0;
      this.state.turnRateRadPerSec = 0;
      this.state.snapToCloseActive = false;
      this.state.errorMessage = validation.reason ?? 'Route too short to capture territory.';
      this.emit();
      return;
    }

    this.phaseTimer = 0;
    this.state.phase = 'LOOP_CLOSED';
    this.state.stageLabel = PHASE_LABELS.LOOP_CLOSED;
    this.state.areaSqM = validation.areaSqM;
    this.state.capturedPolygon = polygonCoords;
    this.state.runnerSpeedWorld = 0;
    this.state.turnRateRadPerSec = 0;
    this.state.snapToCloseActive = false;
    this.state.recommendedPhoneScreen = PHASE_PHONE_SCREEN.LOOP_CLOSED;
    this.state.errorMessage = null;
    this.emit();
  }
}
