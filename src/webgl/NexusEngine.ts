import * as THREE from 'three';
import { createProceduralEnvironment } from './env';
import {
  SceneManager,
  SharedRenderer,
  ViewportRegistry,
  type FrameStats,
  type SectionViewportScene,
  type StageId,
} from './core';
import { CreeperHero } from './scenes/CreeperHero';
import {
  TerritoryRunnerScene,
  type TerritoryDemoInfo,
  type TerritoryViewMode,
} from './scenes/TerritoryRunnerScene';
import type { TerritorySimulationState } from './scenes/TerritorySimulation';
import {
  UlpinArchitecturalModel,
  type UlpinState,
} from './scenes/UlpinArchitecturalModel';
import {
  CompanionRobot,
  type RobotExpression,
} from './scenes/CompanionRobot';
import { VoxelDisplayCase } from './scenes/VoxelDisplayCase';
import type { IntroController } from '../core/IntroController';

export type ActiveStageId = StageId;

export interface NexusEngineCallbacks {
  onIntroComplete?: (skipped: boolean) => void;
  onCreeperBubble?: (msg: string | null) => void;
  onRobotBubble?: (msg: string | null) => void;
  onRobotExpressionChange?: (exp: RobotExpression) => void;
  onRobotWarning?: () => void;
}

class VoxelSandboxViewportAdapter implements SectionViewportScene {
  public readonly id: StageId = 'sandbox';
  public readonly scene = new THREE.Scene();
  public readonly camera = new THREE.PerspectiveCamera(42, 1.5, 0.1, 80);
  public readonly clearColor = 0x11151d;
  public readonly clearAlpha = 1;
  private readonly sandbox: VoxelDisplayCase;

  constructor(sandbox: VoxelDisplayCase) {
    this.sandbox = sandbox;
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x334155, 0.85);
    const fill = new THREE.DirectionalLight(0xcbd5e1, 0.65);
    fill.position.set(-5, 4, 4);
    this.scene.add(hemi, fill, this.sandbox.group);
    this.camera.position.set(0, 1.6, 6.5);
    this.camera.lookAt(0, 0.2, 0);
  }

  public resize(_width: number, _height: number, _dpr: number, aspect: number): void {
    this.camera.aspect = Math.max(0.1, aspect);
    this.camera.updateProjectionMatrix();
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    this.sandbox.update(elapsed, dt, reducedMotion);
  }

  public dispose(): void {
    this.sandbox.dispose();
  }
}

/**
 * Centralized WebGL2 Orchestrator using section-owned bounded viewports
 * (gl.viewport + gl.scissor), offscreen culling, and per-scene lighting.
 */
export class NexusEngine {
  private readonly viewportRegistry = new ViewportRegistry();
  private readonly sceneManager = new SceneManager();
  private readonly sharedRenderer: SharedRenderer;
  private readonly envTexture: THREE.Texture;

  public readonly creeper: CreeperHero;
  public readonly territory: TerritoryRunnerScene;
  public readonly ulpin: UlpinArchitecturalModel;
  public readonly robot: CompanionRobot;
  private readonly sandbox: VoxelDisplayCase;
  private readonly sandboxAdapter: VoxelSandboxViewportAdapter;

  constructor(canvas: HTMLCanvasElement, callbacks: NexusEngineCallbacks = {}) {
    this.sharedRenderer = new SharedRenderer(
      canvas,
      this.sceneManager,
      this.viewportRegistry
    );

    this.envTexture = createProceduralEnvironment(this.sharedRenderer.renderer);
    const isMobile = window.innerWidth < 768;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.sceneManager.setContext({
      renderer: this.sharedRenderer.renderer,
      envTexture: this.envTexture,
      reducedMotion,
      isMobile,
    });

    this.creeper = new CreeperHero({
      reducedMotion,
      onBubble: callbacks.onCreeperBubble,
      onIntroComplete: callbacks.onIntroComplete,
    });

    this.territory = new TerritoryRunnerScene(isMobile);
    this.ulpin = new UlpinArchitecturalModel();
    this.robot = new CompanionRobot({
      onBubble: callbacks.onRobotBubble,
      onExpressionChange: callbacks.onRobotExpressionChange,
      onWarning: callbacks.onRobotWarning,
    });
    this.sandbox = new VoxelDisplayCase();
    this.sandboxAdapter = new VoxelSandboxViewportAdapter(this.sandbox);

    this.sceneManager.register(this.creeper);
    this.sceneManager.register(this.territory);
    this.sceneManager.register(this.ulpin);
    this.sceneManager.register(this.robot);
    this.sceneManager.register(this.sandboxAdapter);

    this.registerDomViewports();
    this.bindEvents();
    this.sharedRenderer.start();
  }

  private registerDomViewports(): void {
    const map: [StageId, string][] = [
      ['territory', 'territory-viewport'],
      ['ulpin', 'ulpin-viewport'],
      ['robot', 'robot-viewport'],
      ['sandbox', 'sandbox-viewport'],
    ];
    for (const [stageId, domId] of map) {
      const el = document.getElementById(domId);
      if (el) {
        this.viewportRegistry.register(stageId, el);
      }
    }
    this.sharedRenderer.syncRendererSize();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    document.addEventListener('visibilitychange', this.handleVisibility);
  }

  private handleResize = (): void => {
    this.sharedRenderer.syncRendererSize();
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const activeStage = this.sceneManager.getActiveStage();
    for (const scene of this.sceneManager.getAll()) {
      if (!scene.setPointer || scene.id !== activeStage) continue;
      const rect = this.viewportRegistry.measure(scene.id);
      if (!rect || !rect.visible || rect.width <= 0 || rect.height <= 0) continue;

      // Normalize pointer relative to this viewport container
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      if (nx >= -1.2 && nx <= 1.2 && ny >= -1.2 && ny <= 1.2) {
        scene.setPointer(
          Math.max(-1, Math.min(1, nx)),
          Math.max(-1, Math.min(1, ny))
        );
      }
    }
  };

  private handleVisibility = (): void => {
    this.sharedRenderer.setPaused(document.hidden);
  };

  public setActiveStage(stage: ActiveStageId): void {
    this.sceneManager.setActiveStage(stage);
  }

  public setPlainView(enabled: boolean): void {
    this.sharedRenderer.setPlainView(enabled);
  }

  public getFrameStats(): FrameStats {
    return this.sharedRenderer.getLastFrameStats();
  }

  // Hero / Creeper Intro API
  public getIntroController(): IntroController {
    return this.creeper.intro;
  }
  public skipIntro(): void {
    this.creeper.skipIntro();
  }

  // Territory Runner API
  public startTerritoryDemo(): void { this.territory.startDemo(); }
  public resetTerritory(): void { this.territory.reset(); }
  public extrudeCustomPolygon(coords: [number, number][]): number {
    return this.territory.extrudeLoopPolygon(coords);
  }
  public setPhoneScreen(m: 'map' | 'live' | 'home'): void { this.territory.setPhoneScreen(m); }
  public setTerritoryView(v: TerritoryViewMode): void { this.territory.setViewMode(v); }
  public getTerritoryInfo(): TerritoryDemoInfo { return this.territory.getDemoInfo(); }
  public subscribeTerritory(cb: (state: TerritorySimulationState) => void): () => void {
    return this.territory.subscribe(cb);
  }

  // 3D ULPIN API
  public setUlpinExplode(v: number): void { this.ulpin.setExplode(v); }
  public setUlpin2D(e: boolean): void { this.ulpin.set2DMode(e); }
  public selectUlpinFloor(idx: number | null): void { this.ulpin.setSelectedFloor(idx); }
  public setUlpinUnderground(s: boolean): void { this.ulpin.setShowUnderground(s); }
  public rotateUlpin(d: number): void { this.ulpin.rotateBy(d); }
  public resetUlpin(): void { this.ulpin.reset(); }
  public getUlpinState(): UlpinState { return this.ulpin.getState(); }
  public subscribeUlpin(cb: (state: UlpinState) => void): () => void {
    return this.ulpin.onStateChange(cb);
  }

  // Companion Robot API
  public setRobotExpression(exp: RobotExpression): void { this.robot.setExpression(exp); }
  public pokeRobot(): RobotExpression { return this.robot.poke(); }

  // Voxel Display Case API
  public sandboxAdd(): void { this.sandbox.addBlock(); }
  public sandboxRemove(): void { this.sandbox.removeBlock(); }
  public sandboxDayNight(): boolean { return this.sandbox.toggleDayNight(); }
  public sandboxRotate(): void { this.sandbox.rotateBy(Math.PI / 4); }
  public sandboxReset(): void { this.sandbox.reset(); }

  public dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);
    document.removeEventListener('visibilitychange', this.handleVisibility);

    this.sceneManager.disposeAll();
    this.viewportRegistry.dispose();
    this.envTexture.dispose();
    this.sharedRenderer.dispose();
  }
}
