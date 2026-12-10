import { describe, it, expect, vi } from 'vitest';
import { VfxPool3D } from '../src/game/vfx';
import { loadGameModels } from '../src/game/assetLoader';
import { ThreeGameRenderer } from '../src/game/renderer3d';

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

  it('safely handles theme/trail updates and destroy before WebGL init in headless environments', () => {
    const renderer = new ThreeGameRenderer();
    renderer.setTheme('gold');
    renderer.setTrail('golden_thunder');
    renderer.setComboAura(5);
    renderer.showHintHighlight(null);
    renderer.destroy();
  });
});
