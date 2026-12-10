import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { AudioEngine } from '../src/core/audio/AudioEngine';
import { VfxPool3D } from '../src/game/vfx';
import { findNamedMeshGeometry, loadGameModels } from '../src/game/assetLoader';
import {
  type BiomeAnimator,
  createFlyingSwordGroup,
  createLightningCrestGeometry,
  createSpiritGuardianRig,
  populateBiomeGroup,
} from '../src/game/biomes3d';
import { computeFramingMetrics, ThreeGameRenderer } from '../src/game/renderer3d';
import type { ThemeId } from '../src/game/types';

describe('VfxPool3D', () => {
  it('enforces the fixed 300-particle pool cap and recycles expired slots', () => {
    const pool = new VfxPool3D();
    expect(pool.maxParticles).toBe(300);
    expect(pool.getActiveParticleCount()).toBe(0);

    pool.spawnBurst3D(0, 1, 0, 200, 0xd4a14e, 3.0);
    expect(pool.getActiveParticleCount()).toBe(200);

    pool.spawnShards3D(1, 2, -1, 250, 0x99d9f7);
    expect(pool.getActiveParticleCount()).toBe(300);

    // Stepping well past max lifetime clears all particles
    for (let i = 0; i < 30; i += 1) {
      pool.step(0.1);
    }
    expect(pool.getActiveParticleCount()).toBe(0);

    // Recycled slots can be spawned again without exceeding cap
    pool.spawnBurst3D(0, 0, 0, 50, 0x4b947c);
    expect(pool.getActiveParticleCount()).toBe(50);
  });

  it('applies -9.8 m/s^2 gravity to 3D shards so vy decreases and shards fall along -Y', () => {
    const pool = new VfxPool3D();
    pool.spawnShards3D(0, 4, 0, 16, 0x99d9f7);

    const activeShards = pool.getParticles().filter((p) => p.active && p.kind === 'shard');
    expect(activeShards).toHaveLength(16);

    const initialVelocities = activeShards.map((p) => p.vy);

    // First small step: vy must decrease by 9.8 * 0.05 = 0.49
    const advanced = pool.step(0.05);
    expect(advanced).toBe(true);

    activeShards.forEach((shard, idx) => {
      expect(shard.vy).toBeCloseTo(initialVelocities[idx] - 9.8 * 0.05, 4);
    });

    // Advance until all shards are falling downward (-Y)
    for (let i = 0; i < 5; i += 1) {
      pool.step(0.08);
    }
    const yBeforeDrop = activeShards.map((p) => p.y);
    pool.step(0.1);

    activeShards.forEach((shard, idx) => {
      expect(shard.active).toBe(true);
      expect(shard.vy).toBeLessThan(0);
      expect(shard.y).toBeLessThan(yBeforeDrop[idx]);
    });
  });

  it('freezes simulation and returns false during hitstop countdown', () => {
    const pool = new VfxPool3D();
    pool.spawnBurst3D(0, 1, 0, 10, 0xe5b85c, 4.0);
    pool.triggerHitstop(3);
    pool.triggerShake(0.4);

    const firstActive = pool.getParticles().find((p) => p.active)!;
    const initialX = firstActive.x;
    const initialY = firstActive.y;
    const initialAge = firstActive.age;

    expect(pool.hitstopFrames).toBe(3);

    expect(pool.step(0.016)).toBe(false);
    expect(pool.hitstopFrames).toBe(2);
    expect(firstActive.x).toBe(initialX);
    expect(firstActive.y).toBe(initialY);
    expect(firstActive.age).toBe(initialAge);
    expect(pool.shakeIntensity).toBeCloseTo(0.4, 5);

    expect(pool.step(0.016)).toBe(false);
    expect(pool.hitstopFrames).toBe(1);

    expect(pool.step(0.016)).toBe(false);
    expect(pool.hitstopFrames).toBe(0);

    // 4th step resumes simulation, advances particles, and decays shake
    expect(pool.step(0.016)).toBe(true);
    expect(firstActive.age).toBeGreaterThan(initialAge);
    expect(pool.shakeIntensity).toBeLessThan(0.4);
  });

  it('moves 3D Bezier Qi orbs to target and fires onArrive once per orb', () => {
    const pool = new VfxPool3D();
    const onArrive = vi.fn();

    pool.spawnQiOrbs3D(0, 0.3, 0, 0, 5.0, -3.0, 4, 0xd4a14e, onArrive);
    expect(pool.getActiveQiOrbCount()).toBe(4);

    // Early step: orbs are mid-flight along the Bezier curve
    pool.step(0.05);
    expect(onArrive).not.toHaveBeenCalled();

    const firstOrb = pool.getQiOrbs().find((o) => o.active)!;
    expect(firstOrb.t).toBeGreaterThan(0);
    expect(firstOrb.t).toBeLessThan(1);

    // Advance enough steps for all staggered orbs to complete flight
    for (let i = 0; i < 30; i += 1) {
      pool.step(0.05);
    }

    expect(onArrive).toHaveBeenCalledTimes(4);
    expect(pool.getActiveQiOrbCount()).toBe(0);

    // Additional steps must not re-fire arrived callbacks
    pool.step(0.1);
    expect(onArrive).toHaveBeenCalledTimes(4);
  });

  it('caps shockwaves at 16 and breakthrough pillars at 6 and updates their lifecycles', () => {
    const pool = new VfxPool3D();

    for (let i = 0; i < 20; i += 1) {
      pool.spawnShockwave3D(i * 0.2, 0.1, 0, 2.0, 0xc59b52);
    }
    expect(pool.getActiveShockwaveCount()).toBe(16);

    for (let i = 0; i < 10; i += 1) {
      pool.spawnBreakthroughPillar(0, 0, 0, 8.0);
    }
    expect(pool.getActivePillarCount()).toBe(6);

    pool.step(0.1);
    const activeWave = pool.getShockwaves().find((w) => w.active)!;
    expect(activeWave.radius).toBeGreaterThan(0);
    expect(activeWave.radius).toBeLessThanOrEqual(activeWave.maxRadius);

    // Expire both pools cleanly
    for (let i = 0; i < 40; i += 1) {
      pool.step(0.1);
    }
    expect(pool.getActiveShockwaveCount()).toBe(0);
    expect(pool.getActivePillarCount()).toBe(0);
  });

  it('caps FlyingSword3D pool at 12, advances along curved 3D trajectory with unit tangent, and fires onImpact once', () => {
    const pool = new VfxPool3D();
    expect(pool.maxSwords).toBe(12);
    expect(pool.getActiveSwordCount()).toBe(0);

    const impacts: number[] = [];
    for (let i = 0; i < 16; i += 1) {
      pool.spawnFlyingSword3D(-1.5 + i * 0.2, 0.25, 1.2, 0, 3.8, -5.1, {
        color: 0x4b947c,
        duration: 0.4,
        onImpact: () => impacts.push(i),
      });
    }
    expect(pool.getActiveSwordCount()).toBe(12);

    // Step mid-flight: swords advance along curved arc with normalized forward tangent
    pool.step(0.16);
    expect(impacts).toHaveLength(0);

    const activeSwords = pool.getSwords().filter((s) => s.active);
    expect(activeSwords).toHaveLength(12);
    for (const sword of activeSwords) {
      expect(sword.t).toBeGreaterThan(0);
      expect(sword.t).toBeLessThan(1);
      expect(sword.y).toBeGreaterThan(0.25);
      const tangentLen = Math.hypot(sword.fx, sword.fy, sword.fz);
      expect(tangentLen).toBeCloseTo(1, 4);
    }

    // Complete flight: all remaining active swords fire onImpact exactly once
    for (let i = 0; i < 15; i += 1) {
      pool.step(0.05);
    }
    expect(pool.getActiveSwordCount()).toBe(0);
    expect(impacts).toHaveLength(12);

    // Further stepping does not re-fire callbacks
    pool.step(0.1);
    expect(impacts).toHaveLength(12);
  });

  it('caps LightningArc3D pool at 8, generates midpoint-displacement 3D polylines, and fades out cleanly', () => {
    const pool = new VfxPool3D();
    expect(pool.maxLightningArcs).toBe(8);
    expect(pool.getActiveLightningArcCount()).toBe(0);

    for (let i = 0; i < 12; i += 1) {
      pool.spawnLightningArc3D(-1, 0.3, 0, 2, 0.35, -1, 0x8be4ff, 0.35);
    }
    expect(pool.getActiveLightningArcCount()).toBe(8);

    const activeArc = pool.getLightningArcs().find((a) => a.active)!;
    expect(activeArc.points.length).toBeGreaterThanOrEqual(5);

    const first = activeArc.points[0];
    const last = activeArc.points[activeArc.points.length - 1];
    expect(first.x).toBeCloseTo(-1, 4);
    expect(first.y).toBeCloseTo(0.3, 4);
    expect(first.z).toBeCloseTo(0, 4);
    expect(last.x).toBeCloseTo(2, 4);
    expect(last.y).toBeCloseTo(0.35, 4);
    expect(last.z).toBeCloseTo(-1, 4);

    // At least one interior vertex exhibits non-zero midpoint displacement off the straight chord
    const hasDisplacement = activeArc.points.slice(1, -1).some((pt, idx, arr) => {
      const frac = (idx + 1) / (arr.length + 1);
      const lineX = first.x + (last.x - first.x) * frac;
      const lineY = first.y + (last.y - first.y) * frac;
      const lineZ = first.z + (last.z - first.z) * frac;
      return Math.hypot(pt.x - lineX, pt.y - lineY, pt.z - lineZ) > 0.01;
    });
    expect(hasDisplacement).toBe(true);

    // Fades out over lifetime
    pool.step(0.15);
    expect(activeArc.alpha).toBeGreaterThan(0);
    expect(activeArc.alpha).toBeLessThan(1);

    for (let i = 0; i < 10; i += 1) {
      pool.step(0.05);
    }
    expect(pool.getActiveLightningArcCount()).toBe(0);
  });

  it('pauses FlyingSwords and LightningArcs during hitstop and clears them on reset()', () => {
    const pool = new VfxPool3D();
    const onImpact = vi.fn();
    const sword = pool.spawnFlyingSword3D(0, 0.2, 0, 0, 3.8, -5.1, {
      duration: 0.3,
      onImpact,
    });
    const arc = pool.spawnLightningArc3D(0, 0.3, 0, 1, 0.3, 0, 0x8be4ff, 0.3);

    pool.triggerHitstop(2);
    const prevY = sword.y;
    expect(pool.step(0.05)).toBe(false);
    expect(sword.y).toBe(prevY);
    expect(arc.age).toBe(0);

    expect(pool.step(0.05)).toBe(false);
    expect(pool.step(0.05)).toBe(true);
    expect(sword.y).toBeGreaterThan(prevY);
    expect(arc.age).toBeGreaterThan(0);

    pool.reset();
    expect(pool.getActiveSwordCount()).toBe(0);
    expect(pool.getActiveLightningArcCount()).toBe(0);
    for (let i = 0; i < 10; i += 1) {
      pool.step(0.1);
    }
    expect(onImpact).not.toHaveBeenCalled();
  });

  it('spawns swirling emerald wind particles and rising golden Fever petals within the 300-particle cap', () => {
    const pool = new VfxPool3D();
    pool.spawnWindSwirl3D(0, 0.3, 0, 2.4, 34, 0x52e5b4);
    expect(pool.getActiveParticleCount()).toBe(34);

    pool.spawnFloatingPetals3D(0, 0.3, 0, 2.2, 16, 0xffdf7a);
    expect(pool.getActiveParticleCount()).toBe(50);

    const petals = pool.getParticles().filter((p) => p.active && p.color === 0xffdf7a);
    expect(petals).toHaveLength(16);
    const initialY = petals.map((p) => p.y);

    pool.step(0.12);
    petals.forEach((p, idx) => {
      expect(p.y).toBeGreaterThan(initialY[idx]);
    });

    // Expire cleanly
    for (let i = 0; i < 30; i += 1) {
      pool.step(0.1);
    }
    expect(pool.getActiveParticleCount()).toBe(0);
  });
});

describe('assetLoader & ThreeGameRenderer headless contract', () => {
  it('builds all 7 beveled procedural BufferGeometries cleanly when .glb is absent', async () => {
    const assets = await loadGameModels('./nonexistent-base/');
    expect(assets.source).toBe('procedural');

    const geoms = [
      assets.tileBase,
      assets.arrowGlyph,
      assets.iceShell,
      assets.spinnerRing,
      assets.keyGlyph,
      assets.sealBlock,
      assets.realmEmblem,
    ];

    for (const geom of geoms) {
      expect(geom.attributes.position.count).toBeGreaterThan(20);
      expect(geom.attributes.normal.count).toBe(geom.attributes.position.count);
      geom.dispose();
    }
  });

  it('safely handles theme/trail updates, combat/lightning/portal hooks, and destroy before WebGL init in headless environments', () => {
    const renderer = new ThreeGameRenderer();
    renderer.setTheme('gold');
    renderer.setTrail('golden_thunder');
    renderer.setComboAura(5);
    renderer.showHintHighlight(null);
    renderer.loadBoard(
      {
        rows: 4,
        cols: 4,
        tiles: [
          {
            id: 1,
            row: 0,
            col: 0,
            dir: 'right',
            color: 'jade',
            kind: 'arrow',
            frozen: 0,
            spinner: false,
            lightning: true,
          },
        ],
        portals: [{ id: 1, a: { row: 0, col: 2 }, b: { row: 3, col: 2 }, color: 'azure' }],
      },
      undefined,
      { isBossStage: true },
    );
    renderer.setBossHpRatio(0.5);
    renderer.animateLightningArc(1, []);
    const onExitDone = vi.fn();
    renderer.animateTileExit(1, 'right', onExitDone, {
      usedPortalId: 1,
      triggerSwordClash: true,
      rayWaypoints: [{ row: 0, col: 2 }, { row: -1, col: 2 }],
      feverActive: true,
    });
    expect(onExitDone).toHaveBeenCalledTimes(1);
    renderer.setFeverMode(true);
    renderer.setFeverMode(false);
    renderer.setHammerMode(true);
    renderer.setHammerMode(false);
    renderer.animateHammerImpact(1, 'shattered', { rows: 4, cols: 4, tiles: [] });
    renderer.animateBoardShuffle(
      {
        rows: 4,
        cols: 4,
        tiles: [
          {
            id: 2,
            row: 1,
            col: 1,
            dir: 'up',
            color: 'azure',
            kind: 'arrow',
            frozen: 0,
            spinner: false,
          },
        ],
        mirrors: [{ id: 1, row: 0, col: 2, kind: '/' }],
      },
      [2],
    );
    const onFinaleDone = vi.fn();
    renderer.playBossDefeatFinale(onFinaleDone);
    renderer.skipBossFinale();
    expect(onFinaleDone).toHaveBeenCalledTimes(1);
    renderer.destroy();
  });

  it('safely triggers procedural AudioEngine v2 SFX as no-ops when AudioContext is absent', () => {
    const audio = new AudioEngine(true);
    expect(() => {
      audio.playSwordClash();
      audio.playLightningZap();
      audio.playPortalWarp();
      audio.playBossDefeat();
    }).not.toThrow();
  });

  it('schedules Web Audio oscillators/gains for v2 combat, lightning, portal, and boss SFX', () => {
    const started: number[] = [];
    const createParam = () => ({
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    });
    class MockAudioContext {
      currentTime = 0;
      sampleRate = 0;
      state = 'running';
      destination = {};
      resume = vi.fn(async () => {});
      createOscillator = vi.fn(() => ({
        type: 'sine',
        frequency: createParam(),
        connect: vi.fn(),
        start: vi.fn(() => started.push(1)),
        stop: vi.fn(),
      }));
      createGain = vi.fn(() => ({
        gain: createParam(),
        connect: vi.fn(),
      }));
      createBuffer = vi.fn((_c: number, len: number) => ({
        getChannelData: () => new Float32Array(len),
      }));
      createBufferSource = vi.fn(() => ({
        buffer: null,
        connect: vi.fn(),
        start: vi.fn(() => started.push(1)),
        stop: vi.fn(),
      }));
      createBiquadFilter = vi.fn(() => ({
        type: 'bandpass',
        Q: createParam(),
        frequency: createParam(),
        connect: vi.fn(),
      }));
    }

    const prevCtx = (globalThis as { AudioContext?: unknown }).AudioContext;
    (globalThis as { AudioContext?: unknown }).AudioContext = MockAudioContext;
    try {
      const audio = new AudioEngine(true);
      audio.playSwordClash();
      const afterClash = started.length;
      expect(afterClash).toBeGreaterThan(2);

      audio.playLightningZap();
      expect(started.length).toBeGreaterThan(afterClash + 3);
      const afterZap = started.length;

      audio.playPortalWarp();
      expect(started.length).toBeGreaterThan(afterZap + 2);
      const afterWarp = started.length;

      audio.playBossDefeat();
      expect(started.length).toBeGreaterThan(afterWarp + 5);
    } finally {
      (globalThis as { AudioContext?: unknown }).AudioContext = prevCtx;
    }
  });

  it('builds and animates all 8 evolving 3D biomes, Spirit Guardian rig, Flying Sword, and Lightning Crest cleanly', () => {
    const themeIds: ThemeId[] = [
      'jade',
      'azure',
      'gold',
      'violet',
      'crimson',
      'indigo',
      'celestial',
      'prismatic',
    ];

    const biomeGroup = new THREE.Group();
    const animators: BiomeAnimator[] = [];

    for (const themeId of themeIds) {
      animators.length = 0;
      biomeGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m?.dispose());
        }
      });
      biomeGroup.clear();

      populateBiomeGroup(
        themeId,
        biomeGroup,
        { porcelainVeinTex: null, brushedGoldTex: null },
        animators,
      );
      expect(biomeGroup.children.length).toBeGreaterThan(0);
      expect(animators.length).toBeGreaterThan(0);
      animators.forEach((fn) => fn(0.016, 1.2));

      // Verify all top-level biome landmarks stay inside 390x844 fogNear (44.33 from camera at ~(16.1, 22.5, 23.9))
      biomeGroup.updateMatrixWorld(true);
      const camPos = new THREE.Vector3(16.1, 22.49, 23.87);
      const tmp = new THREE.Vector3();
      for (const child of biomeGroup.children) {
        child.getWorldPosition(tmp);
        expect(tmp.distanceTo(camPos)).toBeLessThan(44.3);
      }
    }

    const rig = createSpiritGuardianRig({ porcelainVeinTex: null, brushedGoldTex: null });
    expect(rig.materials.length).toBe(4);
    expect(rig.bodyPivot.children.length).toBeGreaterThan(5);

    const bladeMat = new THREE.MeshStandardMaterial();
    const goldMat = new THREE.MeshStandardMaterial();
    const auraMat = new THREE.MeshBasicMaterial();
    const sword = createFlyingSwordGroup(bladeMat, goldMat, auraMat);
    expect(sword.children.length).toBe(5);

    const crestGeo = createLightningCrestGeometry();
    expect(crestGeo.attributes.position.count).toBeGreaterThan(12);

    crestGeo.dispose();
    bladeMat.dispose();
    goldMat.dispose();
    auraMat.dispose();
  });

  it('keeps Spirit Guardian hidden after skipBossFinale() or shatter on subsequent frame ticks and clamps wide-aspect Y', () => {
    const renderer = new ThreeGameRenderer();
    const internal = renderer as unknown as {
      renderer: unknown;
      scene: THREE.Scene;
      spiritGuardian: ReturnType<typeof createSpiritGuardianRig>;
      currentViewportAspect: number;
      getBossTargetCoords: () => { x: number; y: number; z: number };
      updateBossAndFinale: (dt: number) => void;
    };

    const scene = new THREE.Scene();
    const rig = createSpiritGuardianRig({ porcelainVeinTex: null, brushedGoldTex: null });
    scene.add(rig.root);
    const spriteMat = new THREE.SpriteMaterial();
    const sprite = new THREE.Sprite(spriteMat);
    const spriteGeomDisposeSpy = vi.spyOn(sprite.geometry, 'dispose');
    scene.add(sprite);

    internal.renderer = {
      domElement: { removeEventListener: vi.fn(), remove: vi.fn() },
      dispose: vi.fn(),
    };
    internal.scene = scene;
    internal.spiritGuardian = rig;

    // Landscape aspect (> 1.2) clamps guardian Y below 3.8 so horns stay below top HUD
    internal.currentViewportAspect = 1280 / 720;
    expect(internal.getBossTargetCoords().y).toBeLessThan(3.0);
    internal.currentViewportAspect = 390 / 844;
    expect(internal.getBossTargetCoords().y).toBe(3.8);

    const onDone = vi.fn();
    renderer.playBossDefeatFinale(onDone);
    internal.updateBossAndFinale(0.016);
    expect(rig.root.visible).toBe(true);

    renderer.skipBossFinale();
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(rig.root.visible).toBe(false);

    // Subsequent frame ticks must NOT pop the Spirit Guardian back into view
    for (let i = 0; i < 10; i += 1) {
      internal.updateBossAndFinale(0.016);
      expect(rig.root.visible).toBe(false);
    }

    renderer.destroy();
    expect(spriteGeomDisposeSpy).not.toHaveBeenCalled();
    spriteGeomDisposeSpy.mockRestore();
  });

  it('scales fog, camera far, shadow frustum, and exit distance across portrait/desktop and 4x4/8x8 boards', () => {
    const viewports = [
      { w: 390, h: 844 },
      { w: 360, h: 640 },
      { w: 1280, h: 720 },
    ];
    const boards = [
      { rows: 4, cols: 4 },
      { rows: 8, cols: 8 },
    ];

    for (const vp of viewports) {
      for (const b of boards) {
        const m = computeFramingMetrics(b.rows, b.cols, vp.w, vp.h, 34);
        expect(m.fogNear).toBeGreaterThan(m.cameraDist + m.boardRadius);
        expect(m.fogFar).toBeGreaterThan(m.fogNear);
        expect(m.cameraFar).toBeGreaterThan(m.cameraDist + 30);
        expect(m.shadowHalfExtent).toBeGreaterThanOrEqual(m.altarRadius);
        expect(m.exitDist).toBeGreaterThanOrEqual(m.maxSpan);
      }
    }
  });

  it('frames 3x3 through 8x8 boards large (86-95% portrait width) and unclipped on 390x844 portrait', () => {
    const w = 390;
    const h = 844;
    const fovDeg = 34;
    const aspect = w / h;
    const tanY = Math.tan(THREE.MathUtils.degToRad(fovDeg * 0.5));
    const tanX = tanY * aspect;
    const yawRad = THREE.MathUtils.degToRad(0);
    const rotatedFactor = Math.cos(yawRad) + Math.sin(yawRad);

    for (let size = 3; size <= 8; size += 1) {
      const m = computeFramingMetrics(size, size, w, h, fovDeg);
      const visibleHalfW = m.cameraDist * tanX;

      // Board framing radius fills ~92.2% of portrait width across all grid sizes
      const radiusCoverage = m.boardRadius / visibleHalfW;
      expect(radiusCoverage).toBeGreaterThanOrEqual(0.86);
      expect(radiusCoverage).toBeLessThanOrEqual(0.95);

      // Snug carved octagonal altar radius hugs the grid without clipping portrait edges
      expect(m.altarRadius).toBeCloseTo(m.maxSpan * 0.5 * 1.18 + 0.20, 4);

      // Every tile center stays strictly unclipped inside the horizontal viewport frustum
      const farthestTileCenterAxis = ((size - 1) * 0.5) * 1.04;
      const projectedHalfW = farthestTileCenterAxis * rotatedFactor;
      expect(projectedHalfW).toBeLessThan(visibleHalfW);
    }
  });

  it('renders 3D mirror prisms, 2-layer vs 1-layer frost contrast, bent mirror flight, hammer impact, and wind-fan shuffle', () => {
    const renderer = new ThreeGameRenderer();
    const assets = {
      tileBase: new THREE.BoxGeometry(0.8, 0.2, 0.8),
      arrowGlyph: new THREE.BoxGeometry(0.4, 0.08, 0.5),
      iceShell: new THREE.BoxGeometry(0.86, 0.26, 0.86),
      spinnerRing: new THREE.BoxGeometry(0.6, 0.05, 0.6),
      keyGlyph: new THREE.BoxGeometry(0.2, 0.2, 0.2),
      sealBlock: new THREE.BoxGeometry(0.8, 0.45, 0.8),
      realmEmblem: new THREE.BoxGeometry(0.5, 0.5, 0.1),
      source: 'procedural' as const,
    };

    const internal = renderer as unknown as {
      assets: typeof assets;
      scene: THREE.Scene;
      boardGroup: THREE.Group;
      portalsGroup: THREE.Group;
      mirrorsGroup: THREE.Group;
      altarGroup: THREE.Group;
      vfx: VfxPool3D;
      tilesById: Map<
        number,
        {
          id: number;
          dir: string | null;
          frozenLayers: number;
          iceMesh: THREE.Mesh | null;
          glacierSpikesGroup: THREE.Group | null;
          arrowMesh: THREE.Mesh | null;
          bodyGroup: THREE.Group;
          group: THREE.Group;
          isPopping: boolean;
          isSpinning: boolean;
          exitTriggeredBounces: Set<number>;
        }
      >;
      mirrorVisuals: Array<{
        mirror: { id: number; kind: '/' | '\\' };
        group: THREE.Group;
        glassMaterial: THREE.MeshPhysicalMaterial;
        flashTimer: number;
      }>;
      iceMaterialLayer1: THREE.MeshPhysicalMaterial | null;
      iceMaterialLayer2: THREE.MeshPhysicalMaterial | null;
      gridBasinMaterial: THREE.MeshStandardMaterial | null;
      gridInlayGoldMaterial: THREE.MeshStandardMaterial | null;
      altarTrimGoldMaterial: THREE.MeshStandardMaterial | null;
      updateTileAnimations: (dt: number) => void;
      updateMirrors: (dt: number) => void;
    };

    const scene = new THREE.Scene();
    const boardGroup = new THREE.Group();
    const portalsGroup = new THREE.Group();
    const mirrorsGroup = new THREE.Group();
    const altarGroup = new THREE.Group();
    boardGroup.add(portalsGroup, mirrorsGroup);
    scene.add(altarGroup, boardGroup);

    internal.assets = assets;
    internal.scene = scene;
    internal.boardGroup = boardGroup;
    internal.portalsGroup = portalsGroup;
    internal.mirrorsGroup = mirrorsGroup;
    internal.altarGroup = altarGroup;
    // Set up minimal shared materials & geometries directly (avoids DOM canvas in Node)
    internal.iceMaterialLayer1 = new THREE.MeshPhysicalMaterial({ opacity: 0.42, transparent: true });
    internal.iceMaterialLayer2 = new THREE.MeshPhysicalMaterial({ opacity: 0.76, transparent: true });
    internal.gridBasinMaterial = new THREE.MeshStandardMaterial({ color: 0x1e4439 });
    internal.gridInlayGoldMaterial = new THREE.MeshStandardMaterial({ color: 0xc49746 });
    internal.altarTrimGoldMaterial = new THREE.MeshStandardMaterial({ color: 0xc89b4b });
    const rendererAny = renderer as unknown as Record<string, unknown>;
    rendererAny.tileMaterials = {
      jade: new THREE.MeshPhysicalMaterial({ color: 0x4b947c }),
      azure: new THREE.MeshPhysicalMaterial({ color: 0x5c93b8 }),
      gold: new THREE.MeshPhysicalMaterial({ color: 0xd4a14e }),
      violet: new THREE.MeshPhysicalMaterial({ color: 0x8e6d98 }),
    };
    rendererAny.goldMaterial = new THREE.MeshStandardMaterial({ color: 0xe0be6f });
    rendererAny.bronzeMaterial = new THREE.MeshStandardMaterial({ color: 0x8e6d3f });
    rendererAny.basaltMaterial = new THREE.MeshStandardMaterial({ color: 0x2f3437 });
    rendererAny.contactShadowMaterial = new THREE.MeshBasicMaterial();
    rendererAny.frostBadge1Material = new THREE.SpriteMaterial();
    rendererAny.frostBadge2Material = new THREE.SpriteMaterial();
    rendererAny.shadowPlaneGeo = new THREE.PlaneGeometry(0.98, 0.98);
    rendererAny.icicleSpikeGeo = new THREE.ConeGeometry(0.105, 0.34, 5);
    rendererAny.mirrorPlinthGeo = new THREE.CylinderGeometry(0.3, 0.34, 0.04, 8);
    rendererAny.mirrorFrameTopGeo = new THREE.BoxGeometry(0.86, 0.044, 0.128);
    rendererAny.mirrorFrameSideGeo = new THREE.BoxGeometry(0.052, 0.34, 0.128);
    rendererAny.mirrorGlassGeo = new THREE.BoxGeometry(0.76, 0.28, 0.1);
    rendererAny.mirrorBaseMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x36d6c4,
      emissive: 0x14998b,
      emissiveIntensity: 0.42,
    });

    const board = {
      rows: 4,
      cols: 4,
      tiles: [
        { id: 1, row: 1, col: 0, dir: 'right' as const, color: 'jade' as const, kind: 'arrow' as const, frozen: 0, spinner: false },
        { id: 2, row: 2, col: 1, dir: 'up' as const, color: 'azure' as const, kind: 'arrow' as const, frozen: 2, spinner: false },
        { id: 3, row: 2, col: 2, dir: 'left' as const, color: 'gold' as const, kind: 'arrow' as const, frozen: 1, spinner: false },
      ],
      mirrors: [
        { id: 10, row: 1, col: 2, kind: '/' as const },
        { id: 11, row: 3, col: 3, kind: '\\' as const },
      ],
    };

    renderer.loadBoard(board);

    // 1. Mirror prisms rendered with exact +PI/4 ('/') and -PI/4 ('\\') rotations
    expect(internal.mirrorVisuals).toHaveLength(2);
    expect(internal.mirrorVisuals[0].group.rotation.y).toBeCloseTo(Math.PI / 4, 5);
    expect(internal.mirrorVisuals[1].group.rotation.y).toBeCloseTo(-Math.PI / 4, 5);

    // 2. 2-layer vs 1-layer frost shell contrast
    const tile2 = internal.tilesById.get(2)!;
    const tile3 = internal.tilesById.get(3)!;
    expect((tile2.iceMesh!.material as THREE.MeshPhysicalMaterial).opacity).toBeCloseTo(0.76, 3);
    expect(tile2.glacierSpikesGroup).not.toBeNull();
    expect(tile2.glacierSpikesGroup!.children.length).toBeGreaterThanOrEqual(2);
    expect((tile3.iceMesh!.material as THREE.MeshPhysicalMaterial).opacity).toBeCloseTo(0.42, 3);
    expect(tile3.glacierSpikesGroup).toBeNull();

    // Cracking 2 -> 1 swaps opacity to 0.42 and removes glacier spikes
    renderer.syncFrozenCounters({
      ...board,
      tiles: board.tiles.map((t) => (t.id === 2 ? { ...t, frozen: 1 } : t)),
    });
    expect((tile2.iceMesh!.material as THREE.MeshPhysicalMaterial).opacity).toBeCloseTo(0.42, 3);
    expect(tile2.glacierSpikesGroup).toBeNull();

    // 3. Bent 90-degree mirror polyline flight + 24ms anticipation squash + bounce sparks
    const onExitDone = vi.fn();
    renderer.animateTileExit(1, 'right', onExitDone, {
      rayWaypoints: [{ row: 1, col: 2 }, { row: -1, col: 2 }],
      feverActive: true,
    });
    // Mid-anticipation (22ms): squash toward (1.12, 0.85, 1.12)
    internal.updateTileAnimations(0.022);
    const tile1 = internal.tilesById.get(1)!;
    expect(tile1.bodyGroup.scale.x).toBeGreaterThan(1.1);
    expect(tile1.bodyGroup.scale.y).toBeLessThan(0.87);

    // Advance flight through mirror bounce to completion
    for (let i = 0; i < 35; i += 1) {
      internal.updateTileAnimations(0.02);
      internal.updateMirrors(0.02);
    }
    expect(onExitDone).toHaveBeenCalledTimes(1);
    expect(internal.vfx.getActiveParticleCount()).toBeGreaterThan(0);

    // 4. Hammer impact ('shattered') & board shuffle
    const afterHammer = {
      rows: 4,
      cols: 4,
      tiles: [{ id: 3, row: 2, col: 2, dir: 'down' as const, color: 'gold' as const, kind: 'arrow' as const, frozen: 1, spinner: false }],
      mirrors: board.mirrors,
    };
    renderer.animateHammerImpact(2, 'shattered', afterHammer);
    expect(internal.tilesById.has(2)).toBe(false);
    expect(internal.vfx.shakeIntensity).toBeGreaterThan(0);

    const afterShuffle = {
      rows: 4,
      cols: 4,
      tiles: [{ id: 3, row: 2, col: 2, dir: 'up' as const, color: 'gold' as const, kind: 'arrow' as const, frozen: 1, spinner: false }],
      mirrors: board.mirrors,
    };
    renderer.animateBoardShuffle(afterShuffle, [3]);
    const shuffledTile3 = internal.tilesById.get(3)!;
    expect(shuffledTile3.isSpinning).toBe(true);
    expect(shuffledTile3.isPopping).toBe(true);

    // Reloading board disposes previous mirror materials cleanly
    const mirrorDisposeSpy = vi.spyOn(internal.mirrorVisuals[0].glassMaterial, 'dispose');
    renderer.loadBoard({ rows: 4, cols: 4, tiles: [], mirrors: [] });
    expect(mirrorDisposeSpy).toHaveBeenCalledTimes(1);
    expect(internal.mirrorVisuals).toHaveLength(0);

    renderer.destroy();
  });

  it('bakes relative child transforms and merges multi-mesh Group nodes in findNamedMeshGeometry', () => {
    const scene = new THREE.Scene();
    const wrapper = new THREE.Group();
    wrapper.position.set(10, 0, 0);
    scene.add(wrapper);

    const sealRoot = new THREE.Group();
    sealRoot.name = 'SealBlock';
    sealRoot.position.set(2, 0, 0);
    wrapper.add(sealRoot);

    const lowerGeo = new THREE.BoxGeometry(1, 1, 1);
    const vertCountLower = lowerGeo.attributes.position.count;
    lowerGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(vertCountLower * 3), 3));
    const lowerMesh = new THREE.Mesh(lowerGeo);
    lowerMesh.name = 'SealBlock_0';
    lowerMesh.position.set(0, 0.5, 0);
    lowerMesh.rotation.y = Math.PI / 4;
    sealRoot.add(lowerMesh);

    const upperSubGroup = new THREE.Group();
    upperSubGroup.position.set(0, 2.0, 0);
    sealRoot.add(upperSubGroup);

    const upperGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
    upperGeo.deleteAttribute('uv');
    const upperMesh = new THREE.Mesh(upperGeo);
    upperMesh.name = 'SealBlock_1';
    upperMesh.scale.set(2, 1, 1);
    upperSubGroup.add(upperMesh);

    const merged = findNamedMeshGeometry(scene, 'SealBlock');
    expect(merged).not.toBeNull();

    // Two non-indexed BoxGeometries (36 + 36 = 72 vertices) merged cleanly
    expect(merged!.attributes.position.count).toBe(72);
    expect(merged!.attributes.normal.count).toBe(72);
    expect(merged!.attributes.uv.count).toBe(72);

    merged!.computeBoundingBox();
    const box = merged!.boundingBox!;
    // Relative to SealBlock root (x=0, y=0..2.25), ignoring wrapper(10) + sealRoot(2) offset
    expect(box.min.y).toBeCloseTo(0, 3);
    expect(box.max.y).toBeCloseTo(2.25, 3);
    expect(box.min.x).toBeGreaterThan(-0.85);
    expect(box.max.x).toBeLessThan(0.85);

    lowerGeo.dispose();
    upperGeo.dispose();
    merged!.dispose();
  });

  it('safely handles syncBoardBadges, animateArmorCrack, animateCountdownExplosion, animateBossCounterStrike, and animateBossStunned in headless mode before init', () => {
    const renderer = new ThreeGameRenderer();
    const board = {
      rows: 4,
      cols: 4,
      tiles: [
        {
          id: 1,
          row: 0,
          col: 0,
          dir: 'right' as const,
          color: 'jade' as const,
          kind: 'arrow' as const,
          frozen: 0,
          spinner: false,
          linkedId: 2,
          armor: 2,
        },
        {
          id: 2,
          row: 0,
          col: 2,
          dir: 'down' as const,
          color: 'azure' as const,
          kind: 'arrow' as const,
          frozen: 1,
          spinner: false,
          linkedId: 1,
          countdown: 3,
        },
        {
          id: 3,
          row: 2,
          col: 1,
          dir: 'up' as const,
          color: 'gold' as const,
          kind: 'arrow' as const,
          frozen: 0,
          spinner: false,
          bossLocked: true,
        },
      ],
    };

    expect(() => {
      renderer.loadBoard(board, undefined, { isBossStage: true });
      renderer.syncBoardBadges(board);
      renderer.animateArmorCrack([1], {
        ...board,
        tiles: board.tiles.map((t) => (t.id === 1 ? { ...t, armor: 1 } : t)),
      });
      renderer.animateCountdownExplosion([2]);
      renderer.animateBossCounterStrike(3, board);
      renderer.animateBossStunned([3], {
        ...board,
        tiles: board.tiles.map((t) => (t.id === 3 ? { ...t, bossLocked: false } : t)),
      });
      renderer.destroy();
    }).not.toThrow();
  });

  it('renders, animates, syncs, and cleanly disposes Song Liên Tiễn cords, Tâm Ma Đếm Ngược, Huyền Thiết Giáp, and Boss Thiên Kiếp Lôi Phù', () => {
    const renderer = new ThreeGameRenderer();
    const assets = {
      tileBase: new THREE.BoxGeometry(0.8, 0.2, 0.8),
      arrowGlyph: new THREE.BoxGeometry(0.4, 0.08, 0.5),
      iceShell: new THREE.BoxGeometry(0.86, 0.26, 0.86),
      spinnerRing: new THREE.BoxGeometry(0.6, 0.05, 0.6),
      keyGlyph: new THREE.BoxGeometry(0.2, 0.2, 0.2),
      sealBlock: new THREE.BoxGeometry(0.8, 0.45, 0.8),
      realmEmblem: new THREE.BoxGeometry(0.5, 0.5, 0.1),
      source: 'procedural' as const,
    };

    const internal = renderer as unknown as {
      assets: typeof assets;
      scene: THREE.Scene;
      boardGroup: THREE.Group;
      portalsGroup: THREE.Group;
      mirrorsGroup: THREE.Group;
      linksGroup: THREE.Group;
      altarGroup: THREE.Group;
      spiritGuardian: ReturnType<typeof createSpiritGuardianRig>;
      vfx: VfxPool3D;
      elapsedSec: number;
      tilesById: Map<
        number,
        {
          id: number;
          linkedId: number | null;
          armorLayers: number;
          armorGroup: THREE.Group | null;
          countdownValue: number | null;
          countdownRing: THREE.Mesh | null;
          countdownBadge: THREE.Sprite | null;
          bossLocked: boolean;
          bossLockGroup: THREE.Group | null;
          isClinking: boolean;
        }
      >;
      linkCords: Map<
        string,
        {
          key: string;
          tileIdA: number;
          tileIdB: number;
          cordGeometry: THREE.TubeGeometry;
          group: THREE.Group;
        }
      >;
      countdownBadgeMaterials: Map<number, THREE.SpriteMaterial>;
      countdownRingNormalMat: THREE.MeshStandardMaterial | null;
      countdownRingUrgentMat: THREE.MeshStandardMaterial | null;
      updateTileAnimations: (dt: number) => void;
      updateLinkCords: (dt: number) => void;
    };

    const scene = new THREE.Scene();
    const boardGroup = new THREE.Group();
    const portalsGroup = new THREE.Group();
    const mirrorsGroup = new THREE.Group();
    const linksGroup = new THREE.Group();
    const altarGroup = new THREE.Group();
    boardGroup.add(portalsGroup, mirrorsGroup, linksGroup);
    scene.add(altarGroup, boardGroup);

    const rig = createSpiritGuardianRig({ porcelainVeinTex: null, brushedGoldTex: null });
    rig.root.position.set(0, 3.8, -4.5);
    rig.root.visible = true;
    scene.add(rig.root);

    internal.assets = assets;
    internal.scene = scene;
    internal.boardGroup = boardGroup;
    internal.portalsGroup = portalsGroup;
    internal.mirrorsGroup = mirrorsGroup;
    internal.linksGroup = linksGroup;
    internal.altarGroup = altarGroup;
    internal.spiritGuardian = rig;

    const rendererAny = renderer as unknown as Record<string, unknown>;
    rendererAny.tileMaterials = {
      jade: new THREE.MeshPhysicalMaterial({ color: 0x4b947c }),
      azure: new THREE.MeshPhysicalMaterial({ color: 0x5c93b8 }),
      gold: new THREE.MeshPhysicalMaterial({ color: 0xd4a14e }),
      violet: new THREE.MeshPhysicalMaterial({ color: 0x8e6d98 }),
    };
    rendererAny.goldMaterial = new THREE.MeshStandardMaterial({ color: 0xe0be6f });
    rendererAny.bronzeMaterial = new THREE.MeshStandardMaterial({ color: 0x8e6d3f });
    rendererAny.basaltMaterial = new THREE.MeshStandardMaterial({ color: 0x2f3437 });
    rendererAny.contactShadowMaterial = new THREE.MeshBasicMaterial();
    rendererAny.iceMaterialLayer1 = new THREE.MeshPhysicalMaterial({ opacity: 0.42, transparent: true });
    rendererAny.iceMaterialLayer2 = new THREE.MeshPhysicalMaterial({ opacity: 0.76, transparent: true });
    rendererAny.frostBadge1Material = new THREE.SpriteMaterial();
    rendererAny.frostBadge2Material = new THREE.SpriteMaterial();
    rendererAny.gridBasinMaterial = new THREE.MeshStandardMaterial({ color: 0x1e4439 });
    rendererAny.gridInlayGoldMaterial = new THREE.MeshStandardMaterial({ color: 0xc49746 });
    rendererAny.altarTrimGoldMaterial = new THREE.MeshStandardMaterial({ color: 0xc89b4b });
    rendererAny.shadowPlaneGeo = new THREE.PlaneGeometry(0.98, 0.98);
    rendererAny.icicleSpikeGeo = new THREE.ConeGeometry(0.105, 0.34, 5);

    const board = {
      rows: 4,
      cols: 4,
      tiles: [
        {
          id: 1,
          row: 0,
          col: 0,
          dir: 'right' as const,
          color: 'jade' as const,
          kind: 'arrow' as const,
          frozen: 0,
          spinner: false,
          linkedId: 2,
        },
        {
          id: 2,
          row: 0,
          col: 3,
          dir: 'left' as const,
          color: 'azure' as const,
          kind: 'arrow' as const,
          frozen: 0,
          spinner: false,
          linkedId: 1,
        },
        {
          id: 3,
          row: 1,
          col: 1,
          dir: 'up' as const,
          color: 'gold' as const,
          kind: 'arrow' as const,
          frozen: 0,
          spinner: false,
          countdown: 4,
        },
        {
          id: 4,
          row: 2,
          col: 2,
          dir: 'down' as const,
          color: 'violet' as const,
          kind: 'arrow' as const,
          frozen: 0,
          spinner: false,
          armor: 2,
        },
        {
          id: 5,
          row: 3,
          col: 1,
          dir: 'up' as const,
          color: 'jade' as const,
          kind: 'arrow' as const,
          frozen: 0,
          spinner: false,
          bossLocked: false,
        },
      ],
    };

    renderer.loadBoard(board, undefined, { isBossStage: true });

    // 1. Song Liên Tiễn: exactly 1 unique silk cord created for pair (1, 2)
    expect(internal.linkCords.size).toBe(1);
    const cordEntry = internal.linkCords.get('1:2')!;
    expect(cordEntry).toBeDefined();
    expect(cordEntry.group.children.length).toBe(4); // tube + 2 knots + apex charm
    internal.elapsedSec = 0.5;
    internal.updateLinkCords(0.016);

    // 2. Tâm Ma Đếm Ngược: normal ring (countdown 4) -> urgent vermilion pulse (countdown 2) + cached badge materials
    const tile3 = internal.tilesById.get(3)!;
    expect(tile3.countdownRing).not.toBeNull();
    expect(tile3.countdownBadge).not.toBeNull();
    expect(tile3.countdownRing!.material).toBe(internal.countdownRingNormalMat);
    const mat4 = tile3.countdownBadge!.material;

    const boardCountdown2 = {
      ...board,
      tiles: board.tiles.map((t) => (t.id === 3 ? { ...t, countdown: 2 } : t)),
    };
    renderer.syncBoardBadges(boardCountdown2);
    expect(tile3.countdownValue).toBe(2);
    expect(tile3.countdownRing!.material).toBe(internal.countdownRingUrgentMat);
    internal.elapsedSec = 0.14;
    internal.updateTileAnimations(0.016);
    expect(tile3.countdownBadge!.scale.x).toBeGreaterThan(0.35);

    // Revisiting digit 4 reuses the exact cached SpriteMaterial (zero leaks)
    renderer.syncBoardBadges(board);
    expect(tile3.countdownBadge!.material).toBe(mat4);
    expect(internal.countdownBadgeMaterials.size).toBe(2);

    // Countdown explosion produces vermilion-amber burst + stronger shake
    renderer.animateCountdownExplosion([3]);
    expect(internal.vfx.shakeIntensity).toBeGreaterThanOrEqual(0.35);
    expect(internal.vfx.getActiveShockwaveCount()).toBeGreaterThanOrEqual(2);
    expect(tile3.isClinking).toBe(true);

    // 3. Huyền Thiết Giáp: armor 2 -> 1 (cracked band with golden fissure) -> 0 (removed)
    const tile4 = internal.tilesById.get(4)!;
    expect(tile4.armorLayers).toBe(2);
    expect(tile4.armorGroup).not.toBeNull();
    expect(tile4.armorGroup!.children.length).toBe(6); // 2 crossed straps + 4 corner rivets

    const boardArmor1 = {
      ...board,
      tiles: board.tiles.map((t) => (t.id === 4 ? { ...t, armor: 1 } : t)),
    };
    renderer.animateArmorCrack([4], boardArmor1);
    expect(tile4.armorLayers).toBe(1);
    expect(tile4.armorGroup).not.toBeNull();
    expect(tile4.armorGroup!.children.length).toBe(3); // 1 cracked band + 2 corner rivets
    expect(tile4.isClinking).toBe(true);

    const boardArmor0 = {
      ...board,
      tiles: board.tiles.map((t) => (t.id === 4 ? { ...t, armor: 0 } : t)),
    };
    renderer.animateArmorCrack([4], boardArmor0);
    expect(tile4.armorLayers).toBe(0);
    expect(tile4.armorGroup).toBeNull();

    // 4. Boss Thiên Kiếp Lôi Phù: counter-strike lightning bolt + hovering talisman + Boss Stun shatter
    const tile5 = internal.tilesById.get(5)!;
    expect(tile5.bossLockGroup).toBeNull();
    const boardBossLocked = {
      ...board,
      tiles: board.tiles.map((t) => (t.id === 5 ? { ...t, bossLocked: true } : t)),
    };
    renderer.animateBossCounterStrike(5, boardBossLocked);
    expect(tile5.bossLocked).toBe(true);
    expect(tile5.bossLockGroup).not.toBeNull();
    expect(internal.vfx.getActiveLightningArcCount()).toBeGreaterThanOrEqual(2);

    internal.elapsedSec = 0.4;
    internal.updateTileAnimations(0.016);
    expect(tile5.bossLockGroup!.position.y).toBeGreaterThanOrEqual(0.41);
    expect(tile5.bossLockGroup!.position.y).toBeLessThanOrEqual(0.47);

    const boardBossUnlocked = {
      ...board,
      tiles: board.tiles.map((t) => (t.id === 5 ? { ...t, bossLocked: false } : t)),
    };
    renderer.animateBossStunned([5], boardBossUnlocked);
    expect(tile5.bossLocked).toBe(false);
    expect(tile5.bossLockGroup).toBeNull();
    expect(internal.vfx.getActivePillarCount()).toBeGreaterThanOrEqual(1);

    // 5. Exiting a linked tile disposes its silk cord cleanly
    const cordDisposeSpy = vi.spyOn(cordEntry.cordGeometry, 'dispose');
    renderer.animateTileExit(1, 'right');
    expect(cordDisposeSpy).toHaveBeenCalledTimes(1);
    expect(internal.linkCords.size).toBe(0);

    // 6. Board reload with Linked/Countdown/Armored/BossLocked tiles disposes previous cords cleanly
    renderer.loadBoard(boardBossLocked, undefined, { isBossStage: true });
    expect(internal.linkCords.size).toBe(1);
    const reloadCord = internal.linkCords.get('1:2')!;
    const reloadCordDisposeSpy = vi.spyOn(reloadCord.cordGeometry, 'dispose');

    renderer.loadBoard({ rows: 4, cols: 4, tiles: [] });
    expect(reloadCordDisposeSpy).toHaveBeenCalledTimes(1);
    expect(internal.linkCords.size).toBe(0);

    // 7. Destroy disposes cached countdown materials cleanly
    const cachedMatDisposeSpy = vi.spyOn(mat4, 'dispose');
    renderer.destroy();
    expect(cachedMatDisposeSpy).toHaveBeenCalled();
    expect(internal.countdownBadgeMaterials.size).toBe(0);
  });

  it('safely handles playRowKoiDance([0, 2]) and playColSwordDance([1]) in headless mode before WebGL init', () => {
    const renderer = new ThreeGameRenderer();
    const internal = renderer as unknown as {
      vfx: VfxPool3D;
    };

    expect(() => {
      renderer.playRowKoiDance([]);
      renderer.playColSwordDance([]);
      expect(internal.vfx.getActiveParticleCount()).toBe(0);
      expect(internal.vfx.getActiveShockwaveCount()).toBe(0);

      renderer.playRowKoiDance([0, 2]);
      expect(internal.vfx.getActiveParticleCount()).toBeGreaterThan(0);
      expect(internal.vfx.getActiveShockwaveCount()).toBeGreaterThanOrEqual(6);

      renderer.playColSwordDance([1]);
      expect(internal.vfx.getActiveShockwaveCount()).toBeGreaterThanOrEqual(9);
      expect(internal.vfx.shakeIntensity).toBeGreaterThan(0);

      renderer.destroy();
    }).not.toThrow();
  });

  it('spawns, animates, emits VFX, and cleanly disposes 3D Twin Spirit Koi (row clear) and 3D Triple Flying Sword (col clear) spectacles', () => {
    const renderer = new ThreeGameRenderer();
    const scene = new THREE.Scene();

    const internal = renderer as unknown as {
      scene: THREE.Scene | null;
      vfx: VfxPool3D;
      currentBoardRows: number;
      currentBoardCols: number;
      rowKoiDances: Array<{
        row: number;
        rowZ: number;
        elapsed: number;
        duration: number;
        root: THREE.Group;
        kois: [
          { group: THREE.Group; tailPivot: THREE.Group; dir: 1 | -1 },
          { group: THREE.Group; tailPivot: THREE.Group; dir: 1 | -1 },
        ];
      }>;
      colSwordDances: Array<{
        col: number;
        colX: number;
        elapsed: number;
        duration: number;
        root: THREE.Group;
        swords: [
          { group: THREE.Group },
          { group: THREE.Group },
          { group: THREE.Group },
        ];
      }>;
      updateLineClearDances: (dt: number) => void;
    };

    internal.scene = scene;
    internal.currentBoardRows = 4;
    internal.currentBoardCols = 4;

    // 1. Trigger Row Clear Twin Spirit Koi Dance on rows [0, 2] & Column Clear Triple Flying Sword Dance on col [1]
    renderer.playRowKoiDance([0, 2]);
    renderer.playColSwordDance([1]);

    expect(internal.rowKoiDances).toHaveLength(2);
    expect(internal.colSwordDances).toHaveLength(1);
    expect(scene.children).toHaveLength(3);

    const koiDance0 = internal.rowKoiDances[0];
    const [jadeKoi, vermilionKoi] = koiDance0.kois;
    expect(jadeKoi.dir).toBe(1);
    expect(vermilionKoi.dir).toBe(-1);

    const swordDance0 = internal.colSwordDances[0];
    expect(swordDance0.swords).toHaveLength(3);
    for (const s of swordDance0.swords) {
      // Built via createFlyingSwordGroup (blade, aura, guard, grip, pommel)
      expect(s.group.children).toHaveLength(5);
    }

    // Record initial positions & collect geometry/material disposal spies
    const jadeStartX = jadeKoi.group.position.x;
    const vermilionStartX = vermilionKoi.group.position.x;
    const sword0StartZ = swordDance0.swords[0].group.position.z;

    const koiGeos = new Set<THREE.BufferGeometry>();
    const koiMats = new Set<THREE.Material>();
    koiDance0.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        koiGeos.add(obj.geometry);
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => koiMats.add(m));
      }
    });
    const swordGeos = new Set<THREE.BufferGeometry>();
    const swordMats = new Set<THREE.Material>();
    swordDance0.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        swordGeos.add(obj.geometry);
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => swordMats.add(m));
      }
    });

    const koiGeoSpies = Array.from(koiGeos).map((g) => vi.spyOn(g, 'dispose'));
    const koiMatSpies = Array.from(koiMats).map((m) => vi.spyOn(m, 'dispose'));
    const swordGeoSpies = Array.from(swordGeos).map((g) => vi.spyOn(g, 'dispose'));
    const swordMatSpies = Array.from(swordMats).map((m) => vi.spyOn(m, 'dispose'));

    // 2. Step mid-dance (~0.35s) and verify choreography, tail wag, helix sweep, and continuous VFX emission
    internal.vfx.reset();
    for (let step = 0; step < 7; step += 1) {
      internal.updateLineClearDances(0.05);
    }

    expect(jadeKoi.group.position.x).toBeGreaterThan(jadeStartX + 0.8);
    expect(vermilionKoi.group.position.x).toBeLessThan(vermilionStartX - 0.8);
    expect(jadeKoi.group.position.y).toBeGreaterThanOrEqual(0.55);
    expect(Math.abs(jadeKoi.tailPivot.rotation.y)).toBeGreaterThan(0.05);

    expect(swordDance0.swords[0].group.position.z).toBeLessThan(sword0StartZ - 0.8);
    expect(swordDance0.swords[0].group.position.y).toBeGreaterThan(0.2);

    expect(internal.vfx.getActiveParticleCount()).toBeGreaterThan(0);
    expect(internal.vfx.getActiveShockwaveCount()).toBeGreaterThan(0);

    // 3. Advance past full duration (~1.25s total) -> auto-removed & cleanly disposed
    for (let step = 0; step < 18; step += 1) {
      internal.updateLineClearDances(0.05);
    }

    expect(internal.rowKoiDances).toHaveLength(0);
    expect(internal.colSwordDances).toHaveLength(0);
    expect(scene.children).toHaveLength(0);

    for (const spy of [...koiGeoSpies, ...koiMatSpies, ...swordGeoSpies, ...swordMatSpies]) {
      expect(spy).toHaveBeenCalledTimes(1);
    }

    // 4. Mid-animation destroy() cleanly disposes active spectacles without leaks
    renderer.playRowKoiDance([1]);
    renderer.playColSwordDance([2]);
    expect(internal.rowKoiDances).toHaveLength(1);
    expect(internal.colSwordDances).toHaveLength(1);

    const destroyMeshes: THREE.Mesh[] = [];
    internal.rowKoiDances[0].root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) destroyMeshes.push(obj);
    });
    internal.colSwordDances[0].root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) destroyMeshes.push(obj);
    });
    const destroyGeoSpy = vi.spyOn(destroyMeshes[0].geometry, 'dispose');
    const destroySwordGeoSpy = vi.spyOn(destroyMeshes[destroyMeshes.length - 1].geometry, 'dispose');

    renderer.destroy();
    expect(internal.rowKoiDances).toHaveLength(0);
    expect(internal.colSwordDances).toHaveLength(0);
    expect(destroyGeoSpy).toHaveBeenCalledTimes(1);
    expect(destroySwordGeoSpy).toHaveBeenCalledTimes(1);
  });

  it('keeps static 3D Spirit Guardian hidden during normal Boss patrol while preserving aerial counter-strike lightning origin', () => {
    const renderer = new ThreeGameRenderer();
    const scene = new THREE.Scene();
    const rig = createSpiritGuardianRig({ porcelainVeinTex: null, brushedGoldTex: null });
    scene.add(rig.root);

    const internal = renderer as unknown as {
      scene: THREE.Scene;
      spiritGuardian: ReturnType<typeof createSpiritGuardianRig>;
      vfx: VfxPool3D;
      updateBossAndFinale: (dt: number) => void;
    };
    internal.scene = scene;
    internal.spiritGuardian = rig;

    const bossBoard = {
      rows: 4,
      cols: 4,
      tiles: [
        {
          id: 1,
          row: 1,
          col: 1,
          dir: 'up' as const,
          color: 'jade' as const,
          kind: 'arrow' as const,
          frozen: 0,
          spinner: false,
          bossLocked: true,
        },
      ],
    };

    renderer.loadBoard(bossBoard, undefined, { isBossStage: true });
    for (let i = 0; i < 10; i += 1) {
      internal.updateBossAndFinale(0.016);
      expect(rig.root.visible).toBe(false);
    }

    // Counter-strike lightning still fires cleanly from the upper-center aerial origin
    renderer.animateBossCounterStrike(1, bossBoard);
    expect(internal.vfx.getActiveLightningArcCount()).toBeGreaterThanOrEqual(3);
    const arc = internal.vfx.getLightningArcs().find((a) => a.active)!;
    expect(arc.y1).toBeGreaterThan(2.0);
    expect(rig.root.visible).toBe(false);

    renderer.destroy();
  });
});
