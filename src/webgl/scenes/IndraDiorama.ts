import * as THREE from 'three';

export interface IndraTelemetry {
  planningMs: number;
  clearanceMin: number;
  modeLabel: string;
  frictionMu: number;
  watchdogActive: boolean;
}

interface ObstacleCollider {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  mesh: THREE.Object3D;
  baseX: number;
  baseZ: number;
  active: boolean;
}

export class IndraDiorama {
  public readonly group = new THREE.Group();

  private readonly roadMat: THREE.MeshStandardMaterial;
  private readonly roadTexture: THREE.CanvasTexture;
  private readonly ugvGroup = new THREE.Group();
  private readonly wheels: THREE.Mesh[] = [];
  private readonly safetyHull: THREE.LineLoop;

  private readonly lidarCount = 16;
  private readonly lidarPositions: Float32Array;
  private readonly lidarColors: Float32Array;
  private readonly lidarGeo: THREE.BufferGeometry;
  private readonly lidarHits: THREE.InstancedMesh;

  // Batched into ONE LineSegments draw call for all 13 MPC branches
  private readonly mpcBranchCount = 13;
  private readonly mpcSteps = 14;
  private readonly mpcPositions: Float32Array;
  private readonly mpcColors: Float32Array;
  private readonly mpcGeo: THREE.BufferGeometry;
  private readonly mpcLines: THREE.LineSegments;

  private readonly rainCount = 160;
  private readonly rainPositions: Float32Array;
  private readonly rainGeo: THREE.BufferGeometry;
  private readonly rainMat: THREE.LineBasicMaterial;

  private readonly obstacles: ObstacleCollider[] = [];
  private barricadeObstacle!: ObstacleCollider;

  private readonly dummy = new THREE.Object3D();
  private readonly disposableGeos: THREE.BufferGeometry[] = [];
  private readonly disposableMats: THREE.Material[] = [];

  private mindView = true;
  private monsoon = false;
  private watchdogTimer = 0;
  private ugvX = 0;
  private ugvZ = 1.6;
  private ugvYaw = 0;
  private ugvTargetX = 0;
  private minClearance = 3.2;

  constructor(isMobile: boolean) {
    // 1. Procedural Asphalt Corridor Texture
    this.roadTexture = this.createAsphaltTexture();
    const roadGeo = new THREE.PlaneGeometry(7.2, 16);
    this.disposableGeos.push(roadGeo);

    this.roadMat = new THREE.MeshStandardMaterial({
      map: this.roadTexture,
      color: 0x1e222b,
      roughness: 0.84,
      metalness: 0.14,
    });
    this.disposableMats.push(this.roadMat);

    const roadMesh = new THREE.Mesh(roadGeo, this.roadMat);
    roadMesh.rotation.x = -Math.PI / 2;
    this.group.add(roadMesh);

    // Concrete Curbs
    const curbGeo = new THREE.BoxGeometry(0.45, 0.22, 16);
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x2c303a,
      roughness: 0.9,
      metalness: 0.08,
    });
    this.disposableGeos.push(curbGeo);
    this.disposableMats.push(curbMat);

    const leftCurb = new THREE.Mesh(curbGeo, curbMat);
    leftCurb.position.set(-3.82, 0.11, 0);
    const rightCurb = new THREE.Mesh(curbGeo, curbMat);
    rightCurb.position.set(3.82, 0.11, 0);
    this.group.add(leftCurb, rightCurb);

    // 2. Stylized Indian Dukan, Streetlights & Overhead Utility Corridor
    this.buildStreetArchitecture();

    // 3. Autonomous UGV Rover
    this.buildUGV();
    this.group.add(this.ugvGroup);

    // Dynamic Safety Footprint Hull
    const hullPts: THREE.Vector3[] = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      hullPts.push(new THREE.Vector3(Math.cos(a) * 0.72, 0.04, Math.sin(a) * 0.92));
    }
    const hullGeo = new THREE.BufferGeometry().setFromPoints(hullPts);
    const hullMat = new THREE.LineBasicMaterial({
      color: 0x38d9c0,
      transparent: true,
      opacity: 0.7,
    });
    this.disposableGeos.push(hullGeo);
    this.disposableMats.push(hullMat);
    this.safetyHull = new THREE.LineLoop(hullGeo, hullMat);
    this.ugvGroup.add(this.safetyHull);

    // 4. 16-Beam Radial LiDAR + Hit Markers
    this.lidarPositions = new Float32Array(this.lidarCount * 6);
    this.lidarColors = new Float32Array(this.lidarCount * 6);
    this.lidarGeo = new THREE.BufferGeometry();
    this.lidarGeo.setAttribute('position', new THREE.BufferAttribute(this.lidarPositions, 3));
    this.lidarGeo.setAttribute('color', new THREE.BufferAttribute(this.lidarColors, 3));
    this.disposableGeos.push(this.lidarGeo);

    const lidarMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
    });
    this.disposableMats.push(lidarMat);
    this.group.add(new THREE.LineSegments(this.lidarGeo, lidarMat));

    const hitGeo = new THREE.SphereGeometry(0.055, 8, 8);
    const hitMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.disposableGeos.push(hitGeo);
    this.disposableMats.push(hitMat);
    this.lidarHits = new THREE.InstancedMesh(hitGeo, hitMat, this.lidarCount);
    this.group.add(this.lidarHits);

    // 5. Batched Holographic MPC Trajectory Ribbons (1 draw call total!)
    const totalSegments = this.mpcBranchCount * (this.mpcSteps - 1);
    this.mpcPositions = new Float32Array(totalSegments * 6);
    this.mpcColors = new Float32Array(totalSegments * 6);
    this.mpcGeo = new THREE.BufferGeometry();
    this.mpcGeo.setAttribute('position', new THREE.BufferAttribute(this.mpcPositions, 3));
    this.mpcGeo.setAttribute('color', new THREE.BufferAttribute(this.mpcColors, 3));
    this.disposableGeos.push(this.mpcGeo);

    const mpcMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
    });
    this.disposableMats.push(mpcMat);
    this.mpcLines = new THREE.LineSegments(this.mpcGeo, mpcMat);
    this.group.add(this.mpcLines);

    // 6. Dynamic Indian Urban Obstacles
    this.buildObstacles();

    // 7. Monsoon Rain Streaks
    const activeRain = isMobile ? 80 : this.rainCount;
    this.rainPositions = new Float32Array(activeRain * 6);
    for (let i = 0; i < activeRain; i++) {
      const rx = (Math.random() - 0.5) * 9;
      const ry = Math.random() * 5.5;
      const rz = (Math.random() - 0.5) * 14;
      this.rainPositions[i * 6] = rx;
      this.rainPositions[i * 6 + 1] = ry;
      this.rainPositions[i * 6 + 2] = rz;
      this.rainPositions[i * 6 + 3] = rx - 0.06;
      this.rainPositions[i * 6 + 4] = ry - 0.38;
      this.rainPositions[i * 6 + 5] = rz;
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.disposableGeos.push(this.rainGeo);

    this.rainMat = new THREE.LineBasicMaterial({
      color: 0x9ecbff,
      transparent: true,
      opacity: 0,
    });
    this.disposableMats.push(this.rainMat);
    this.group.add(new THREE.LineSegments(this.rainGeo, this.rainMat));
  }

  private createAsphaltTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#181b22';
      ctx.fillRect(0, 0, 256, 256);

      for (let i = 0; i < 3200; i++) {
        const x = Math.random() * 256;
        const y = Math.random() * 256;
        const v = 22 + Math.floor(Math.random() * 26);
        ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
        ctx.fillRect(x, y, 2, 2);
      }

      ctx.fillStyle = 'rgba(232, 184, 109, 0.4)';
      for (let y = 12; y < 256; y += 44) {
        ctx.fillRect(126, y, 4, 24);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 3);
    return tex;
  }

  private buildStreetArchitecture(): void {
    const structMat = new THREE.MeshStandardMaterial({
      color: 0x151820,
      roughness: 0.75,
      metalness: 0.25,
    });
    const awningMat = new THREE.MeshStandardMaterial({
      color: 0xc97b36,
      emissive: 0x6e360a,
      emissiveIntensity: 0.65,
      roughness: 0.55,
    });
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x353b48,
      metalness: 0.85,
      roughness: 0.3,
    });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffcf87 });
    this.disposableMats.push(structMat, awningMat, poleMat, lampMat);

    // Instanced Dukans + Awnings (2 draw calls instead of 8)
    const dukanGeo = new THREE.BoxGeometry(1.5, 2.2, 3.2);
    const awningGeo = new THREE.BoxGeometry(0.95, 0.1, 3.0);
    this.disposableGeos.push(dukanGeo, awningGeo);

    const dukanMesh = new THREE.InstancedMesh(dukanGeo, structMat, 5);
    const awningMesh = new THREE.InstancedMesh(awningGeo, awningMat, 3);
    const zOffsets = [-4.6, 0.2, 4.8];

    let dIdx = 0;
    for (let i = 0; i < zOffsets.length; i++) {
      const z = zOffsets[i];
      this.dummy.position.set(-4.85, 1.1, z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      dukanMesh.setMatrixAt(dIdx++, this.dummy.matrix);

      this.dummy.position.set(-3.95, 1.65, z);
      this.dummy.rotation.set(0, 0, -0.22);
      this.dummy.updateMatrix();
      awningMesh.setMatrixAt(i, this.dummy.matrix);

      if (i !== 1) {
        this.dummy.position.set(4.85, 1.1, z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.updateMatrix();
        dukanMesh.setMatrixAt(dIdx++, this.dummy.matrix);
      }
    }
    dukanMesh.instanceMatrix.needsUpdate = true;
    awningMesh.instanceMatrix.needsUpdate = true;
    this.group.add(dukanMesh, awningMesh);

    // Instanced Utility Poles + Streetlamp Heads
    const poleGeo = new THREE.CylinderGeometry(0.05, 0.06, 4.2, 8);
    const lampGeo = new THREE.BoxGeometry(0.28, 0.08, 0.16);
    this.disposableGeos.push(poleGeo, lampGeo);

    const poleMesh = new THREE.InstancedMesh(poleGeo, poleMat, 4);
    const lampMesh = new THREE.InstancedMesh(lampGeo, lampMat, 4);
    const polePositions = [
      [-3.75, -5.5],
      [3.75, -5.5],
      [-3.75, 4.5],
      [3.75, 4.5],
    ];
    polePositions.forEach(([px, pz], idx) => {
      this.dummy.position.set(px, 2.1, pz);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      poleMesh.setMatrixAt(idx, this.dummy.matrix);

      this.dummy.position.set(px + (px < 0 ? 0.25 : -0.25), 3.95, pz);
      this.dummy.updateMatrix();
      lampMesh.setMatrixAt(idx, this.dummy.matrix);
    });
    poleMesh.instanceMatrix.needsUpdate = true;
    lampMesh.instanceMatrix.needsUpdate = true;
    this.group.add(poleMesh, lampMesh);

    // Overhead catenary wires
    const wireMat = new THREE.LineBasicMaterial({
      color: 0x475063,
      transparent: true,
      opacity: 0.55,
    });
    this.disposableMats.push(wireMat);

    for (const zBase of [-5.5, 4.5]) {
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-3.75, 4.0, zBase),
        new THREE.Vector3(0, 3.15, zBase + 0.15),
        new THREE.Vector3(3.75, 4.0, zBase)
      );
      const wireGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(16));
      this.disposableGeos.push(wireGeo);
      this.group.add(new THREE.Line(wireGeo, wireMat));
    }
  }

  private buildUGV(): void {
    const chassisGeo = new THREE.BoxGeometry(0.68, 0.22, 0.96);
    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x262c38,
      metalness: 0.85,
      roughness: 0.25,
    });
    const deckGeo = new THREE.BoxGeometry(0.58, 0.08, 0.82);
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0xe8b86d,
      metalness: 0.72,
      roughness: 0.26,
    });
    const mastGeo = new THREE.CylinderGeometry(0.075, 0.095, 0.24, 12);
    const lidarCapGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.1, 16);
    const lidarCapMat = new THREE.MeshStandardMaterial({
      color: 0x38d9c0,
      emissive: 0x38d9c0,
      emissiveIntensity: 1.35,
      roughness: 0.2,
    });
    const ledGeo = new THREE.BoxGeometry(0.42, 0.05, 0.04);
    const ledMat = new THREE.MeshBasicMaterial({ color: 0x9ef8ea });
    const wheelGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.1, 14);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({
      color: 0x111318,
      roughness: 0.85,
      metalness: 0.2,
    });

    this.disposableGeos.push(chassisGeo, deckGeo, mastGeo, lidarCapGeo, ledGeo, wheelGeo);
    this.disposableMats.push(chassisMat, deckMat, lidarCapMat, ledMat, wheelMat);

    const chassis = new THREE.Mesh(chassisGeo, chassisMat);
    chassis.position.y = 0.24;
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.y = 0.38;
    const mast = new THREE.Mesh(mastGeo, chassisMat);
    mast.position.set(0, 0.52, -0.1);
    const lidarCap = new THREE.Mesh(lidarCapGeo, lidarCapMat);
    lidarCap.position.set(0, 0.66, -0.1);
    const frontLed = new THREE.Mesh(ledGeo, ledMat);
    frontLed.position.set(0, 0.26, -0.49);

    this.ugvGroup.add(chassis, deck, mast, lidarCap, frontLed);

    const wheelOffsets = [
      [-0.38, 0.15, -0.32],
      [0.38, 0.15, -0.32],
      [-0.38, 0.15, 0.32],
      [0.38, 0.15, 0.32],
    ];
    for (const [wx, wy, wz] of wheelOffsets) {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.position.set(wx, wy, wz);
      this.wheels.push(wheel);
      this.ugvGroup.add(wheel);
    }
  }

  private buildObstacles(): void {
    // 1. Sculpted Auto-rickshaw (green base, yellow canopy, angled windshield, headlights)
    const rickshaw = new THREE.Group();
    const bodyGeo = new THREE.BoxGeometry(0.95, 0.48, 1.5);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1a6b45, roughness: 0.42, metalness: 0.35 });
    const canopyGeo = new THREE.BoxGeometry(0.9, 0.52, 1.15);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xe6b432, roughness: 0.45, metalness: 0.22 });
    const glassGeo = new THREE.BoxGeometry(0.76, 0.36, 0.08);
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f151d, roughness: 0.15, metalness: 0.9 });
    const headGeo = new THREE.BoxGeometry(0.14, 0.1, 0.06);
    const headMat = new THREE.MeshBasicMaterial({ color: 0xffe4a0 });

    this.disposableGeos.push(bodyGeo, canopyGeo, glassGeo, headGeo);
    this.disposableMats.push(bodyMat, canopyMat, glassMat, headMat);

    const rBody = new THREE.Mesh(bodyGeo, bodyMat);
    rBody.position.y = 0.34;
    const rCanopy = new THREE.Mesh(canopyGeo, canopyMat);
    rCanopy.position.set(0, 0.84, 0.12);
    const rGlass = new THREE.Mesh(glassGeo, glassMat);
    rGlass.position.set(0, 0.78, -0.48);
    rGlass.rotation.x = 0.22;
    const hlL = new THREE.Mesh(headGeo, headMat);
    hlL.position.set(-0.28, 0.36, -0.76);
    const hlR = new THREE.Mesh(headGeo, headMat);
    hlR.position.set(0.28, 0.36, -0.76);

    rickshaw.add(rBody, rCanopy, rGlass, hlL, hlR);
    rickshaw.position.set(1.45, 0, -2.5);
    this.group.add(rickshaw);

    this.obstacles.push({
      x: 1.45,
      z: -2.5,
      halfW: 0.55,
      halfD: 0.85,
      mesh: rickshaw,
      baseX: 1.45,
      baseZ: -2.5,
      active: true,
    });

    // 2. Stylized Sacred Cattle / Biological Agent (torso + neck/head silhouette)
    const cattle = new THREE.Group();
    const torsoGeo = new THREE.BoxGeometry(0.54, 0.56, 1.05);
    const headGeoC = new THREE.BoxGeometry(0.32, 0.36, 0.38);
    const legGeo = new THREE.BoxGeometry(0.12, 0.38, 0.12);
    const cattleMat = new THREE.MeshStandardMaterial({
      color: 0xd8cfc4,
      roughness: 0.72,
      metalness: 0.08,
    });
    this.disposableGeos.push(torsoGeo, headGeoC, legGeo);
    this.disposableMats.push(cattleMat);

    const torso = new THREE.Mesh(torsoGeo, cattleMat);
    torso.position.y = 0.62;
    const cHead = new THREE.Mesh(headGeoC, cattleMat);
    cHead.position.set(0, 0.84, 0.58);
    cattle.add(torso, cHead);

    const legCoords = [
      [-0.18, 0.19, -0.36],
      [0.18, 0.19, -0.36],
      [-0.18, 0.19, 0.36],
      [0.18, 0.19, 0.36],
    ];
    for (const [lx, ly, lz] of legCoords) {
      const leg = new THREE.Mesh(legGeo, cattleMat);
      leg.position.set(lx, ly, lz);
      cattle.add(leg);
    }

    cattle.position.set(-1.35, 0, -0.6);
    this.group.add(cattle);

    this.obstacles.push({
      x: -1.35,
      z: -0.6,
      halfW: 0.42,
      halfD: 0.65,
      mesh: cattle,
      baseX: -1.35,
      baseZ: -0.6,
      active: true,
    });

    // 3. Watchdog Hazard Barricade
    const barGroup = new THREE.Group();
    const barGeo = new THREE.BoxGeometry(1.75, 0.48, 0.22);
    const barMat = new THREE.MeshStandardMaterial({
      color: 0xff4d5a,
      emissive: 0x70141c,
      emissiveIntensity: 0.85,
      roughness: 0.35,
    });
    const beaconGeo = new THREE.BoxGeometry(0.16, 0.12, 0.16);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
    this.disposableGeos.push(barGeo, beaconGeo);
    this.disposableMats.push(barMat, beaconMat);

    const barBody = new THREE.Mesh(barGeo, barMat);
    const bL = new THREE.Mesh(beaconGeo, beaconMat);
    bL.position.set(-0.7, 0.3, 0);
    const bR = new THREE.Mesh(beaconGeo, beaconMat);
    bR.position.set(0.7, 0.3, 0);
    barGroup.add(barBody, bL, bR);
    barGroup.position.set(0, -1.5, -0.2);
    barGroup.visible = false;
    this.group.add(barGroup);

    this.barricadeObstacle = {
      x: 0,
      z: -0.2,
      halfW: 0.95,
      halfD: 0.22,
      mesh: barGroup,
      baseX: 0,
      baseZ: -0.2,
      active: false,
    };
    this.obstacles.push(this.barricadeObstacle);
  }

  public setMindView(enabled: boolean): void {
    this.mindView = enabled;
    this.mpcLines.visible = enabled;
  }

  public setMonsoon(enabled: boolean): void {
    this.monsoon = enabled;
  }

  public triggerWatchdogRecovery(): void {
    if (this.watchdogTimer > 0) return;
    this.watchdogTimer = 4.6;
    this.barricadeObstacle.active = true;
    this.barricadeObstacle.x = this.ugvX;
    this.barricadeObstacle.z = this.ugvZ - 1.35;
    this.barricadeObstacle.mesh.position.set(this.barricadeObstacle.x, 0.26, this.barricadeObstacle.z);
    this.barricadeObstacle.mesh.visible = true;
  }

  public getTelemetry(): IndraTelemetry {
    return {
      planningMs: this.monsoon ? 4.5 : 4.2,
      clearanceMin: Number(this.minClearance.toFixed(2)),
      modeLabel:
        this.watchdogTimer > 0
          ? 'WATCHDOG: REVERSE & PIVOT'
          : this.mindView
            ? 'MIND VIEW: MPC ROLLOUT (H=14)'
            : 'PERCEPTION: 16-BEAM LIDAR',
      frictionMu: this.monsoon ? 0.28 : 0.85,
      watchdogActive: this.watchdogTimer > 0,
    };
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    const motionScale = reducedMotion ? 0.2 : 1.0;

    this.roadTexture.offset.y -= dt * (this.watchdogTimer > 2.2 ? -0.12 : 0.32) * motionScale;

    const targetRoughness = this.monsoon ? 0.14 : 0.84;
    const targetMetalness = this.monsoon ? 0.62 : 0.14;
    const targetRainOpacity = this.monsoon && !reducedMotion ? 0.45 : 0;
    this.roadMat.roughness += (targetRoughness - this.roadMat.roughness) * Math.min(1, dt * 3.5);
    this.roadMat.metalness += (targetMetalness - this.roadMat.metalness) * Math.min(1, dt * 3.5);
    this.rainMat.opacity += (targetRainOpacity - this.rainMat.opacity) * Math.min(1, dt * 4);

    if (this.rainMat.opacity > 0.02) {
      const posAttr = this.rainGeo.getAttribute('position') as THREE.BufferAttribute;
      const count = posAttr.count / 2;
      for (let i = 0; i < count; i++) {
        let y0 = this.rainPositions[i * 6 + 1] - dt * 11.5;
        let x0 = this.rainPositions[i * 6] - dt * 1.4;
        if (y0 < 0) {
          y0 = 5.5;
          x0 = (Math.random() - 0.5) * 9;
        }
        this.rainPositions[i * 6] = x0;
        this.rainPositions[i * 6 + 1] = y0;
        this.rainPositions[i * 6 + 3] = x0 - 0.06;
        this.rainPositions[i * 6 + 4] = y0 - 0.38;
      }
      posAttr.needsUpdate = true;
    }

    // Dynamic obstacles
    this.obstacles[0].z = ((elapsed * 1.15 * motionScale + 6) % 14) - 7;
    this.obstacles[0].mesh.position.z = this.obstacles[0].z;

    const cattleX = this.obstacles[1].baseX + Math.sin(elapsed * 0.65 * motionScale) * 0.75;
    this.obstacles[1].mesh.rotation.y = cattleX > this.obstacles[1].x ? Math.PI * 0.5 : -Math.PI * 0.5;
    this.obstacles[1].x = cattleX;
    this.obstacles[1].mesh.position.x = cattleX;

    // UGV Steering & Watchdog Recovery Kinematics
    if (this.watchdogTimer > 0) {
      this.watchdogTimer = Math.max(0, this.watchdogTimer - dt);
      if (this.watchdogTimer > 2.8) {
        this.ugvZ = Math.min(3.2, this.ugvZ + dt * 0.85);
        this.ugvYaw += (0.45 - this.ugvYaw) * Math.min(1, dt * 3.5);
      } else if (this.watchdogTimer > 1.0) {
        const side = this.barricadeObstacle.x >= 0 ? -1.75 : 1.75;
        this.ugvX += (side - this.ugvX) * Math.min(1, dt * 2.6);
        this.ugvZ = Math.max(1.4, this.ugvZ - dt * 0.6);
        this.ugvYaw += (-side * 0.14 - this.ugvYaw) * Math.min(1, dt * 3.0);
      } else {
        this.ugvX += (0 - this.ugvX) * Math.min(1, dt * 2.2);
        this.ugvYaw += (0 - this.ugvYaw) * Math.min(1, dt * 3.0);
      }
      if (this.watchdogTimer === 0) {
        this.barricadeObstacle.active = false;
        this.barricadeObstacle.mesh.visible = false;
      }
    } else {
      let desiredX = Math.sin(elapsed * 0.45 * motionScale) * 0.45;
      for (const obs of this.obstacles) {
        if (!obs.active) continue;
        const dz = this.ugvZ - obs.z;
        const dx = this.ugvX - obs.x;
        if (dz > -0.5 && dz < 3.4 && Math.abs(dx) < 1.35) {
          desiredX += dx >= 0 ? 1.05 : -1.05;
        }
      }
      desiredX = Math.max(-2.1, Math.min(2.1, desiredX));
      this.ugvTargetX += (desiredX - this.ugvTargetX) * Math.min(1, dt * 3.2);
      const prevX = this.ugvX;
      this.ugvX += (this.ugvTargetX - this.ugvX) * Math.min(1, dt * (this.monsoon ? 2.2 : 3.4));
      this.ugvZ += (1.6 - this.ugvZ) * Math.min(1, dt * 2.5);
      const steer = (this.ugvX - prevX) * -14;
      this.ugvYaw += (steer - this.ugvYaw) * Math.min(1, dt * 5);
    }

    this.ugvGroup.position.set(this.ugvX, 0, this.ugvZ);
    this.ugvGroup.rotation.y = this.ugvYaw;

    for (const w of this.wheels) {
      w.rotation.x -= dt * 7.5 * motionScale;
    }

    // 16-Beam Analytical Radial LiDAR Raycast
    const lidarOriginX = this.ugvX;
    const lidarOriginZ = this.ugvZ - 0.1;
    const maxRange = 4.6;
    let closest = maxRange;

    for (let i = 0; i < this.lidarCount; i++) {
      const angle = (i / this.lidarCount) * Math.PI * 2 + this.ugvYaw;
      const dirX = Math.sin(angle);
      const dirZ = Math.cos(angle);
      let hitDist = maxRange;

      if (Math.abs(dirX) > 0.001) {
        const tLeft = (-3.55 - lidarOriginX) / dirX;
        if (tLeft > 0.2 && tLeft < hitDist) hitDist = tLeft;
        const tRight = (3.55 - lidarOriginX) / dirX;
        if (tRight > 0.2 && tRight < hitDist) hitDist = tRight;
      }

      for (const obs of this.obstacles) {
        if (!obs.active) continue;
        const t = this.intersectRayAABB(
          lidarOriginX,
          lidarOriginZ,
          dirX,
          dirZ,
          obs.x - obs.halfW,
          obs.x + obs.halfW,
          obs.z - obs.halfD,
          obs.z + obs.halfD
        );
        if (t > 0.2 && t < hitDist) hitDist = t;
      }

      if (hitDist < closest) closest = hitDist;

      const hx = lidarOriginX + dirX * hitDist;
      const hz = lidarOriginZ + dirZ * hitDist;
      const idx = i * 6;
      this.lidarPositions[idx] = lidarOriginX;
      this.lidarPositions[idx + 1] = 0.62;
      this.lidarPositions[idx + 2] = lidarOriginZ;
      this.lidarPositions[idx + 3] = hx;
      this.lidarPositions[idx + 4] = 0.32;
      this.lidarPositions[idx + 5] = hz;

      let r = 0.22, g = 0.85, b = 0.75;
      if (hitDist < 1.35) {
        r = 1.0; g = 0.3; b = 0.35;
      } else if (hitDist < 2.4) {
        r = 0.94; g = 0.71; b = 0.22;
      }
      this.lidarColors[idx] = r;
      this.lidarColors[idx + 1] = g;
      this.lidarColors[idx + 2] = b;
      this.lidarColors[idx + 3] = r;
      this.lidarColors[idx + 4] = g;
      this.lidarColors[idx + 5] = b;

      this.dummy.position.set(hx, 0.32, hz);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(hitDist < maxRange - 0.05 ? 1.0 : 0.001);
      this.dummy.updateMatrix();
      this.lidarHits.setMatrixAt(i, this.dummy.matrix);
    }

    this.minClearance = closest;
    (this.lidarGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.lidarGeo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    this.lidarHits.instanceMatrix.needsUpdate = true;

    const hullMat = this.safetyHull.material as THREE.LineBasicMaterial;
    if (this.minClearance < 1.35 || this.watchdogTimer > 0) {
      hullMat.color.setHex(0xff4d5a);
    } else if (this.minClearance < 2.2) {
      hullMat.color.setHex(0xf0b429);
    } else {
      hullMat.color.setHex(0x38d9c0);
    }

    // Batched Holographic MPC Trajectory Ribbons (1 single LineSegments update)
    if (this.mindView) {
      let bestBranch = 0;
      let bestCost = Infinity;
      const branchCosts = new Float32Array(this.mpcBranchCount);
      const segsPerBranch = this.mpcSteps - 1;

      for (let b = 0; b < this.mpcBranchCount; b++) {
        const norm = (b / (this.mpcBranchCount - 1)) * 2 - 1;
        const curvature = norm * (this.monsoon ? 2.1 : 1.75);
        let cost = Math.abs(norm) * 0.45;

        let prevX = this.ugvX;
        let prevY = 0.08;
        let prevZ = this.ugvZ;

        for (let s = 1; s < this.mpcSteps; s++) {
          const t = s / segsPerBranch;
          const px = this.ugvX + curvature * t * t * 1.45;
          const pz = this.ugvZ - t * 3.85;
          const py = 0.08 + Math.sin(t * Math.PI) * 0.06;

          const segIdx = (b * segsPerBranch + (s - 1)) * 6;
          this.mpcPositions[segIdx] = prevX;
          this.mpcPositions[segIdx + 1] = prevY;
          this.mpcPositions[segIdx + 2] = prevZ;
          this.mpcPositions[segIdx + 3] = px;
          this.mpcPositions[segIdx + 4] = py;
          this.mpcPositions[segIdx + 5] = pz;

          prevX = px;
          prevY = py;
          prevZ = pz;

          if (Math.abs(px) > 3.2) cost += 8.0;
          for (const obs of this.obstacles) {
            if (!obs.active) continue;
            const dx = px - obs.x;
            const dz = pz - obs.z;
            const d2 = dx * dx + dz * dz;
            if (d2 < 1.15) cost += 6.5 / Math.max(0.15, d2);
          }
        }
        branchCosts[b] = cost;
        if (cost < bestCost) {
          bestCost = cost;
          bestBranch = b;
        }
      }

      for (let b = 0; b < this.mpcBranchCount; b++) {
        let r = 0.55, g = 0.43, bl = 0.22;
        if (b === bestBranch) {
          r = 0.22; g = 0.95; bl = 0.85;
        } else if (branchCosts[b] > 4.0) {
          r = 0.72; g = 0.16; bl = 0.2;
        }
        for (let s = 0; s < segsPerBranch; s++) {
          const segIdx = (b * segsPerBranch + s) * 6;
          this.mpcColors[segIdx] = r;
          this.mpcColors[segIdx + 1] = g;
          this.mpcColors[segIdx + 2] = bl;
          this.mpcColors[segIdx + 3] = r;
          this.mpcColors[segIdx + 4] = g;
          this.mpcColors[segIdx + 5] = bl;
        }
      }
      (this.mpcGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (this.mpcGeo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  private intersectRayAABB(
    ox: number,
    oz: number,
    dx: number,
    dz: number,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number
  ): number {
    const invDx = Math.abs(dx) > 1e-5 ? 1 / dx : 1e5;
    const invDz = Math.abs(dz) > 1e-5 ? 1 / dz : 1e5;
    const t1 = (minX - ox) * invDx;
    const t2 = (maxX - ox) * invDx;
    const t3 = (minZ - oz) * invDz;
    const t4 = (maxZ - oz) * invDz;
    const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
    const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));
    if (tmax < 0 || tmin > tmax) return Infinity;
    return tmin > 0 ? tmin : tmax;
  }

  public dispose(): void {
    this.roadTexture.dispose();
    for (const g of this.disposableGeos) g.dispose();
    for (const m of this.disposableMats) m.dispose();
  }
}
