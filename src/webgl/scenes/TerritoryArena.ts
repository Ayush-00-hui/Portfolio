import * as THREE from 'three';

export interface TerritoryTelemetry {
  playerPct: number;
  rivalPct: number;
  loopsClosed: number;
  stateLabel: string;
}

const GRID_SIZE = 10;
const TILE_COUNT = GRID_SIZE * GRID_SIZE;

// 0 = neutral, 1 = player (cyan), 2 = rival (red)
export class TerritoryArena {
  public readonly group = new THREE.Group();

  private readonly tileMesh: THREE.InstancedMesh;
  private readonly owners = new Uint8Array(TILE_COUNT);
  private readonly tileHeights = new Float32Array(TILE_COUNT);
  private readonly tileVelocities = new Float32Array(TILE_COUNT);

  private readonly playerGroup = new THREE.Group();
  private readonly rivalGroup = new THREE.Group();
  private readonly snapRing: THREE.Mesh;

  private readonly playerTrailPositions: Float32Array;
  private readonly playerTrailGeo: THREE.BufferGeometry;
  private readonly rivalTrailPositions: Float32Array;
  private readonly rivalTrailGeo: THREE.BufferGeometry;
  private readonly trailPoints = 36;

  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  private playerAngle = 0;
  private rivalAngle = Math.PI;
  private loopsClosed = 3;
  private snapPulse = 0;
  private stateLabel = 'LOOP CAPTURE ACTIVE';
  private stateTimer = 0;

  constructor() {
    // 1. Dark Slate Base Plinth
    const baseGeo = new THREE.BoxGeometry(8.6, 0.24, 8.6);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x0c0e14,
      roughness: 0.7,
      metalness: 0.35,
    });
    this.disposableGeos.push(baseGeo);
    this.disposableMats.push(baseMat);
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = -0.18;
    this.group.add(base);

    // 2. 10x10 Instanced 3D Territory Turf Tiles (1 draw call)
    const tileGeo = new THREE.BoxGeometry(0.72, 0.22, 0.72);
    const tileMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.32,
      metalness: 0.55,
    });
    this.disposableGeos.push(tileGeo);
    this.disposableMats.push(tileMat);

    this.tileMesh = new THREE.InstancedMesh(tileGeo, tileMat, TILE_COUNT);
    this.seedInitialTurf();
    this.group.add(this.tileMesh);

    // 3. Player Runner Beacon (Cyan) + Snap-to-Close Ring
    const runnerGeo = new THREE.ConeGeometry(0.22, 0.52, 6);
    const playerMat = new THREE.MeshStandardMaterial({
      color: 0x38d9c0,
      emissive: 0x38d9c0,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    const rivalMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    this.disposableGeos.push(runnerGeo);
    this.disposableMats.push(playerMat, rivalMat);

    const pCone = new THREE.Mesh(runnerGeo, playerMat);
    pCone.position.y = 0.48;
    pCone.rotation.x = Math.PI;
    this.playerGroup.add(pCone);

    const ringGeo = new THREE.RingGeometry(0.32, 0.42, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38d9c0,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    this.disposableGeos.push(ringGeo);
    this.disposableMats.push(ringMat);
    this.snapRing = new THREE.Mesh(ringGeo, ringMat);
    this.snapRing.position.y = 0.24;
    this.playerGroup.add(this.snapRing);
    this.group.add(this.playerGroup);

    // Rival Runner Beacon (Red)
    const rCone = new THREE.Mesh(runnerGeo, rivalMat);
    rCone.position.y = 0.48;
    rCone.rotation.x = Math.PI;
    this.rivalGroup.add(rCone);
    this.group.add(this.rivalGroup);

    // 4. Kinetic GPS Trail Ribbons
    this.playerTrailPositions = new Float32Array(this.trailPoints * 3);
    this.playerTrailGeo = new THREE.BufferGeometry();
    this.playerTrailGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.playerTrailPositions, 3)
    );
    const pTrailMat = new THREE.LineBasicMaterial({
      color: 0x38d9c0,
      transparent: true,
      opacity: 0.8,
    });

    this.rivalTrailPositions = new Float32Array(this.trailPoints * 3);
    this.rivalTrailGeo = new THREE.BufferGeometry();
    this.rivalTrailGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.rivalTrailPositions, 3)
    );
    const rTrailMat = new THREE.LineBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.72,
    });

    this.disposableGeos.push(this.playerTrailGeo, this.rivalTrailGeo);
    this.disposableMats.push(pTrailMat, rTrailMat);

    this.group.add(new THREE.Line(this.playerTrailGeo, pTrailMat));
    this.group.add(new THREE.Line(this.rivalTrailGeo, rTrailMat));

    this.resetTrailBuffers();
  }

  private seedInitialTurf(): void {
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const idx = r * GRID_SIZE + c;
        if (r < 4 && c < 5) {
          this.owners[idx] = 1;
        } else if (r > 5 && c > 4) {
          this.owners[idx] = 2;
        } else {
          this.owners[idx] = 0;
        }
        this.tileHeights[idx] = this.owners[idx] === 0 ? 1.0 : 1.45;
      }
    }
  }

  private resetTrailBuffers(): void {
    for (let i = 0; i < this.trailPoints; i++) {
      this.playerTrailPositions[i * 3] = -1.6;
      this.playerTrailPositions[i * 3 + 1] = 0.28;
      this.playerTrailPositions[i * 3 + 2] = -1.6;
      this.rivalTrailPositions[i * 3] = 1.6;
      this.rivalTrailPositions[i * 3 + 1] = 0.28;
      this.rivalTrailPositions[i * 3 + 2] = 1.6;
    }
  }

  public triggerSnapCapture(): void {
    this.snapPulse = 1.0;
    this.loopsClosed++;
    this.stateLabel = 'SNAP-TO-CLOSE! LOOP CAPTURED';
    this.stateTimer = 2.6;

    const px = this.playerGroup.position.x;
    const pz = this.playerGroup.position.z;
    this.claimRadius(px, pz, 2.25, 1);
  }

  public triggerRivalRaid(): void {
    this.stateLabel = 'BORDER BREACH: RIVAL STEAL';
    this.stateTimer = 2.6;
    const rx = this.rivalGroup.position.x;
    const rz = this.rivalGroup.position.z;
    this.claimRadius(rx, rz, 2.05, 2);
  }

  public resetArena(): void {
    this.loopsClosed = 1;
    this.stateLabel = 'SEASON RESET · GRID CLEARED';
    this.stateTimer = 2.0;
    for (let i = 0; i < TILE_COUNT; i++) {
      this.owners[i] = 0;
      this.tileVelocities[i] = 5.5 + (i % 10) * 0.4;
    }
  }

  private claimRadius(cx: number, cz: number, radius: number, owner: 1 | 2): void {
    const r2 = radius * radius;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const tx = (c - 4.5) * 0.8;
        const tz = (r - 4.5) * 0.8;
        const d2 = (tx - cx) * (tx - cx) + (tz - cz) * (tz - cz);
        if (d2 <= r2) {
          const idx = r * GRID_SIZE + c;
          if (this.owners[idx] !== owner) {
            this.owners[idx] = owner;
            this.tileVelocities[idx] = 9.0;
          }
        }
      }
    }
  }

  public getTelemetry(): TerritoryTelemetry {
    let pCount = 0;
    let rCount = 0;
    for (let i = 0; i < TILE_COUNT; i++) {
      if (this.owners[i] === 1) pCount++;
      else if (this.owners[i] === 2) rCount++;
    }
    return {
      playerPct: pCount,
      rivalPct: rCount,
      loopsClosed: this.loopsClosed,
      stateLabel: this.stateLabel,
    };
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const m = reducedMotion ? 0.2 : 1.0;

    if (this.stateTimer > 0) {
      this.stateTimer = Math.max(0, this.stateTimer - dt);
      if (this.stateTimer === 0) {
        this.stateLabel = 'LOOP CAPTURE ACTIVE';
      }
    }

    this.snapPulse = Math.max(0, this.snapPulse - dt * 1.4);

    // Lissajous-like closed-loop runner trajectories
    this.playerAngle += dt * 1.15 * m;
    this.rivalAngle += dt * 0.95 * m;

    const px = Math.sin(this.playerAngle) * 2.75;
    const pz = Math.sin(this.playerAngle * 2.0) * 2.45;
    this.playerGroup.position.set(px, 0.16, pz);

    const rx = Math.cos(this.rivalAngle * 1.2) * 2.6;
    const rz = Math.sin(this.rivalAngle * 0.8) * 2.6;
    this.rivalGroup.position.set(rx, 0.16, rz);

    // Snap-to-Close pulse ring animation
    const ringScale = 1 + this.snapPulse * 2.8 + Math.sin(elapsed * 4.5 * m) * 0.12;
    this.snapRing.scale.setScalar(ringScale);
    (this.snapRing.material as THREE.MeshBasicMaterial).opacity = 0.45 + this.snapPulse * 0.55;

    // Claim cells directly under each runner
    const pCol = Math.max(0, Math.min(9, Math.round(px / 0.8 + 4.5)));
    const pRow = Math.max(0, Math.min(9, Math.round(pz / 0.8 + 4.5)));
    const pIdx = pRow * GRID_SIZE + pCol;
    if (this.owners[pIdx] !== 1) {
      this.owners[pIdx] = 1;
      this.tileVelocities[pIdx] = 8.5;
    }

    const rCol = Math.max(0, Math.min(9, Math.round(rx / 0.8 + 4.5)));
    const rRow = Math.max(0, Math.min(9, Math.round(rz / 0.8 + 4.5)));
    const rIdx = rRow * GRID_SIZE + rCol;
    if (this.owners[rIdx] !== 2) {
      this.owners[rIdx] = 2;
      this.tileVelocities[rIdx] = 8.5;
    }

    // Shift trail buffers in-place (zero allocations)
    for (let i = this.trailPoints - 1; i > 0; i--) {
      this.playerTrailPositions[i * 3] = this.playerTrailPositions[(i - 1) * 3];
      this.playerTrailPositions[i * 3 + 1] = 0.28;
      this.playerTrailPositions[i * 3 + 2] = this.playerTrailPositions[(i - 1) * 3 + 2];

      this.rivalTrailPositions[i * 3] = this.rivalTrailPositions[(i - 1) * 3];
      this.rivalTrailPositions[i * 3 + 1] = 0.28;
      this.rivalTrailPositions[i * 3 + 2] = this.rivalTrailPositions[(i - 1) * 3 + 2];
    }
    this.playerTrailPositions[0] = px;
    this.playerTrailPositions[1] = 0.28;
    this.playerTrailPositions[2] = pz;
    this.rivalTrailPositions[0] = rx;
    this.rivalTrailPositions[1] = 0.28;
    this.rivalTrailPositions[2] = rz;

    (this.playerTrailGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.rivalTrailGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

    // Spring-damper physics on all 100 turf tiles
    const stiffness = 65;
    const damping = 9.5;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const idx = r * GRID_SIZE + c;
        const owner = this.owners[idx];
        const targetH = owner === 0 ? 0.75 : owner === 1 ? 1.55 : 1.35;

        const force = (targetH - this.tileHeights[idx]) * stiffness;
        this.tileVelocities[idx] += (force - this.tileVelocities[idx] * damping) * dt;
        this.tileHeights[idx] = Math.max(0.4, this.tileHeights[idx] + this.tileVelocities[idx] * dt);

        const h = this.tileHeights[idx];
        this.dummy.position.set((c - 4.5) * 0.8, h * 0.11, (r - 4.5) * 0.8);
        this.dummy.scale.set(1, h, 1);
        this.dummy.updateMatrix();
        this.tileMesh.setMatrixAt(idx, this.dummy.matrix);

        if (owner === 1) {
          this.color.setHex(0x38d9c0);
        } else if (owner === 2) {
          this.color.setHex(0xef4444);
        } else {
          this.color.setHex(0x1f2430);
        }
        this.tileMesh.setColorAt(idx, this.color);
      }
    }

    this.tileMesh.instanceMatrix.needsUpdate = true;
    if (this.tileMesh.instanceColor) this.tileMesh.instanceColor.needsUpdate = true;
  }

  public dispose(): void {
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
  }
}
