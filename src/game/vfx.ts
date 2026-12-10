/** Particle archetype inside the fixed-size 3D particle pool. */
export type ParticleKind = 'spark' | 'shard';

/** Pooled 3D particle or gravity-driven tumbling shard. */
export interface Particle3D {
  active: boolean;
  kind: ParticleKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  gravity: number;
  drag: number;
  age: number;
  life: number;
  size: number;
  color: number;
  alpha: number;
}

/** Pooled expanding 3D shockwave ring on the altar plane. */
export interface Shockwave3D {
  active: boolean;
  x: number;
  y: number;
  z: number;
  radius: number;
  maxRadius: number;
  age: number;
  life: number;
  color: number;
  alpha: number;
}

/** Pooled 3D cubic-Bezier Qi orb gliding from cleared tiles to the HUD gauge. */
export interface QiOrb3D {
  active: boolean;
  sx: number;
  sy: number;
  sz: number;
  c1x: number;
  c1y: number;
  c1z: number;
  c2x: number;
  c2y: number;
  c2z: number;
  tx: number;
  ty: number;
  tz: number;
  x: number;
  y: number;
  z: number;
  t: number;
  duration: number;
  delay: number;
  color: number;
  size: number;
  onArrive?: () => void;
}

/** Pooled vertical golden Breakthrough light & lightning pillar. */
export interface BreakthroughPillar3D {
  active: boolean;
  x: number;
  y: number;
  z: number;
  topY: number;
  radius: number;
  age: number;
  life: number;
  alpha: number;
  seed: number;
  color: number;
}

const GRAVITY_SHARD_Y = -9.8;

function claimPoolSlot<T extends { active: boolean }>(
  pool: T[],
  getRemainingLife: (item: T) => number,
): T {
  let oldestSlot = pool[0];
  let lowestRemaining = Infinity;

  for (let i = 0; i < pool.length; i += 1) {
    const slot = pool[i];
    if (!slot.active) {
      return slot;
    }
    const remaining = getRemainingLife(slot);
    if (remaining < lowestRemaining) {
      lowestRemaining = remaining;
      oldestSlot = slot;
    }
  }

  return oldestSlot;
}

function evalCubicBezier(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

/**
 * Pure, DOM-free fixed-capacity 3D VFX object pool.
 * Designed for zero per-frame allocations on mobile WebGL and deterministic Vitest testing.
 */
export class VfxPool3D {
  readonly maxParticles: number;
  readonly maxShockwaves: number;
  readonly maxQiOrbs: number;
  readonly maxPillars: number;

  hitstopFrames = 0;
  shakeIntensity = 0;

  private readonly particles: Particle3D[];
  private readonly shockwaves: Shockwave3D[];
  private readonly qiOrbs: QiOrb3D[];
  private readonly pillars: BreakthroughPillar3D[];
  private rngState = 0x51a7c3d9;

  constructor(
    maxParticles = 300,
    maxShockwaves = 16,
    maxQiOrbs = 24,
    maxPillars = 6,
  ) {
    this.maxParticles = maxParticles;
    this.maxShockwaves = maxShockwaves;
    this.maxQiOrbs = maxQiOrbs;
    this.maxPillars = maxPillars;

    this.particles = Array.from({ length: maxParticles }, () => ({
      active: false,
      kind: 'spark' as ParticleKind,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      vrx: 0,
      vry: 0,
      vrz: 0,
      gravity: 0,
      drag: 1.5,
      age: 0,
      life: 0.5,
      size: 1,
      color: 0xd4a14e,
      alpha: 0,
    }));

    this.shockwaves = Array.from({ length: maxShockwaves }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      radius: 0,
      maxRadius: 1,
      age: 0,
      life: 0.4,
      color: 0xc59b52,
      alpha: 0,
    }));

    this.qiOrbs = Array.from({ length: maxQiOrbs }, () => ({
      active: false,
      sx: 0,
      sy: 0,
      sz: 0,
      c1x: 0,
      c1y: 0,
      c1z: 0,
      c2x: 0,
      c2y: 0,
      c2z: 0,
      tx: 0,
      ty: 0,
      tz: 0,
      x: 0,
      y: 0,
      z: 0,
      t: 0,
      duration: 0.5,
      delay: 0,
      color: 0xd4a14e,
      size: 1,
      onArrive: undefined,
    }));

    this.pillars = Array.from({ length: maxPillars }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      topY: 7,
      radius: 0.5,
      age: 0,
      life: 1.4,
      alpha: 0,
      seed: 1,
      color: 0xd4a14e,
    }));
  }

  private nextRand(): number {
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 0x100000000;
  }

  private randRange(min: number, max: number): number {
    return min + (max - min) * this.nextRand();
  }

  /** Spawn radial additive spark motes in 3D space. */
  spawnBurst3D(
    x: number,
    y: number,
    z: number,
    count: number,
    color: number,
    speed = 3.2,
  ): void {
    const clamped = Math.max(0, Math.floor(count));
    for (let i = 0; i < clamped; i += 1) {
      const slot = claimPoolSlot(this.particles, (p) => p.life - p.age);
      const theta = this.randRange(0, Math.PI * 2);
      const phi = this.randRange(-0.35, Math.PI * 0.45);
      const spd = speed * this.randRange(0.45, 1.15);

      slot.active = true;
      slot.kind = 'spark';
      slot.x = x + this.randRange(-0.08, 0.08);
      slot.y = y + this.randRange(-0.04, 0.08);
      slot.z = z + this.randRange(-0.08, 0.08);
      slot.vx = Math.cos(theta) * Math.cos(phi) * spd;
      slot.vy = Math.sin(phi) * spd + this.randRange(0.4, 1.4);
      slot.vz = Math.sin(theta) * Math.cos(phi) * spd;
      slot.rx = this.randRange(0, Math.PI);
      slot.ry = this.randRange(0, Math.PI);
      slot.rz = this.randRange(0, Math.PI);
      slot.vrx = this.randRange(-4, 4);
      slot.vry = this.randRange(-4, 4);
      slot.vrz = this.randRange(-4, 4);
      slot.gravity = -1.6;
      slot.drag = 2.6;
      slot.age = 0;
      slot.life = this.randRange(0.32, 0.65);
      slot.size = this.randRange(0.7, 1.35);
      slot.color = color;
      slot.alpha = 1;
    }
  }

  /** Spawn physical 3D ice/stone shards accelerating under -9.8 m/s^2 gravity. */
  spawnShards3D(
    x: number,
    y: number,
    z: number,
    count: number,
    color: number,
  ): void {
    const clamped = Math.max(0, Math.floor(count));
    for (let i = 0; i < clamped; i += 1) {
      const slot = claimPoolSlot(this.particles, (p) => p.life - p.age);
      const angle = (i / Math.max(1, clamped)) * Math.PI * 2 + this.randRange(-0.35, 0.35);
      const radialSpeed = this.randRange(1.4, 3.6);

      slot.active = true;
      slot.kind = 'shard';
      slot.x = x + this.randRange(-0.14, 0.14);
      slot.y = y + this.randRange(0.0, 0.18);
      slot.z = z + this.randRange(-0.14, 0.14);
      slot.vx = Math.cos(angle) * radialSpeed;
      slot.vy = this.randRange(0.8, 2.2);
      slot.vz = Math.sin(angle) * radialSpeed;
      slot.rx = this.randRange(0, Math.PI * 2);
      slot.ry = this.randRange(0, Math.PI * 2);
      slot.rz = this.randRange(0, Math.PI * 2);
      slot.vrx = this.randRange(-9, 9);
      slot.vry = this.randRange(-9, 9);
      slot.vrz = this.randRange(-9, 9);
      slot.gravity = GRAVITY_SHARD_Y;
      slot.drag = 0.35;
      slot.age = 0;
      slot.life = this.randRange(0.7, 1.15);
      slot.size = this.randRange(0.75, 1.35);
      slot.color = color;
      slot.alpha = 1;
    }
  }

  /** Spawn an expanding horizontal shockwave ring at (x, y, z). */
  spawnShockwave3D(
    x: number,
    y: number,
    z: number,
    maxRadius: number,
    color: number,
  ): void {
    const slot = claimPoolSlot(this.shockwaves, (w) => w.life - w.age);
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.radius = Math.max(0.08, maxRadius * 0.14);
    slot.maxRadius = Math.max(0.2, maxRadius);
    slot.age = 0;
    slot.life = 0.42;
    slot.color = color;
    slot.alpha = 0.9;
  }

  /** Spawn 3D cubic-Bezier Qi orbs curving from source to target and firing onArrive each. */
  spawnQiOrbs3D(
    sx: number,
    sy: number,
    sz: number,
    tx: number,
    ty: number,
    tz: number,
    count: number,
    color: number,
    onArrive?: () => void,
  ): void {
    const clamped = Math.max(0, Math.floor(count));
    for (let i = 0; i < clamped; i += 1) {
      const slot = claimPoolSlot(this.qiOrbs, (o) => o.duration * (1 - o.t) + o.delay);
      const spreadAngle = (i / Math.max(1, clamped)) * Math.PI * 2 + this.randRange(-0.25, 0.25);
      const arcSpread = this.randRange(0.7, 1.35);

      slot.active = true;
      slot.sx = sx;
      slot.sy = sy;
      slot.sz = sz;
      slot.c1x = sx + Math.cos(spreadAngle) * arcSpread;
      slot.c1y = sy + this.randRange(1.2, 2.0);
      slot.c1z = sz + Math.sin(spreadAngle) * arcSpread;
      slot.c2x = (sx + tx) * 0.5 + Math.cos(spreadAngle + 0.8) * 0.65;
      slot.c2y = Math.max(sy, ty) + this.randRange(0.4, 1.1);
      slot.c2z = (sz + tz) * 0.5 + Math.sin(spreadAngle + 0.8) * 0.65;
      slot.tx = tx;
      slot.ty = ty;
      slot.tz = tz;
      slot.x = sx;
      slot.y = sy;
      slot.z = sz;
      slot.t = 0;
      slot.duration = 0.46 + (i % 3) * 0.06;
      slot.delay = i * 0.035;
      slot.color = color;
      slot.size = this.randRange(0.85, 1.25);
      slot.onArrive = onArrive;
    }
  }

  /** Spawn a vertical golden Breakthrough light/lightning pillar. */
  spawnBreakthroughPillar(
    cx: number,
    cy: number,
    cz: number,
    topY: number,
    color = 0xd4a14e,
  ): void {
    const slot = claimPoolSlot(this.pillars, (p) => p.life - p.age);
    slot.active = true;
    slot.x = cx;
    slot.y = cy;
    slot.z = cz;
    slot.topY = Math.max(cy + 1, topY);
    slot.radius = this.randRange(0.32, 0.55);
    slot.age = 0;
    slot.life = this.randRange(1.35, 1.75);
    slot.alpha = 1;
    slot.seed = Math.floor(this.randRange(1, 9999));
    slot.color = color;
  }

  /** Freeze VFX simulation for a crisp tactile hitstop frame count. */
  triggerHitstop(frames: number): void {
    const cleanFrames = Math.max(0, Math.floor(frames));
    if (cleanFrames > this.hitstopFrames) {
      this.hitstopFrames = cleanFrames;
    }
  }

  /** Trigger damped camera micro-shake impulse. */
  triggerShake(intensity: number): void {
    const clean = Math.max(0, intensity);
    this.shakeIntensity = Math.min(1.5, Math.max(this.shakeIntensity, clean));
  }

  /**
   * Advance all pooled 3D VFX by dtSec seconds.
   * Returns false while frozen by hitstop, true when simulation advances.
   */
  step(dtSec: number): boolean {
    if (this.hitstopFrames > 0) {
      this.hitstopFrames -= 1;
      return false;
    }

    if (dtSec <= 0) {
      return true;
    }

    // 1. Update particles & gravity shards
    const halfDtSq = 0.5 * dtSec * dtSec;
    for (let i = 0; i < this.particles.length; i += 1) {
      const p = this.particles[i];
      if (!p.active) continue;

      p.age += dtSec;
      if (p.age >= p.life) {
        p.active = false;
        p.alpha = 0;
        continue;
      }

      const damp = Math.exp(-p.drag * dtSec);
      p.vx *= damp;
      p.vz *= damp;

      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec + p.gravity * halfDtSq;
      p.z += p.vz * dtSec;
      p.vy += p.gravity * dtSec;

      p.rx += p.vrx * dtSec;
      p.ry += p.vry * dtSec;
      p.rz += p.vrz * dtSec;

      const progress = p.age / p.life;
      p.alpha = progress < 0.72 ? 1 : Math.max(0, 1 - (progress - 0.72) / 0.28);
    }

    // 2. Update shockwave rings
    for (let i = 0; i < this.shockwaves.length; i += 1) {
      const w = this.shockwaves[i];
      if (!w.active) continue;

      w.age += dtSec;
      if (w.age >= w.life) {
        w.active = false;
        w.alpha = 0;
        continue;
      }

      const progress = w.age / w.life;
      const eased = 1 - Math.pow(1 - progress, 3);
      w.radius = w.maxRadius * (0.14 + 0.86 * eased);
      w.alpha = Math.max(0, 0.9 * (1 - progress));
    }

    // 3. Update 3D Bezier Qi orbs
    for (let i = 0; i < this.qiOrbs.length; i += 1) {
      const orb = this.qiOrbs[i];
      if (!orb.active) continue;

      if (orb.delay > 0) {
        if (dtSec <= orb.delay) {
          orb.delay -= dtSec;
          continue;
        }
        const activeDt = dtSec - orb.delay;
        orb.delay = 0;
        orb.t += activeDt / orb.duration;
      } else {
        orb.t += dtSec / orb.duration;
      }

      if (orb.t >= 1) {
        orb.t = 1;
        orb.x = orb.tx;
        orb.y = orb.ty;
        orb.z = orb.tz;
        orb.active = false;
        const cb = orb.onArrive;
        orb.onArrive = undefined;
        cb?.();
        continue;
      }

      const easedT = orb.t * orb.t * (3 - 2 * orb.t);
      orb.x = evalCubicBezier(orb.sx, orb.c1x, orb.c2x, orb.tx, easedT);
      orb.y = evalCubicBezier(orb.sy, orb.c1y, orb.c2y, orb.ty, easedT);
      orb.z = evalCubicBezier(orb.sz, orb.c1z, orb.c2z, orb.tz, easedT);
    }

    // 4. Update breakthrough pillars
    for (let i = 0; i < this.pillars.length; i += 1) {
      const p = this.pillars[i];
      if (!p.active) continue;

      p.age += dtSec;
      if (p.age >= p.life) {
        p.active = false;
        p.alpha = 0;
        continue;
      }

      const progress = p.age / p.life;
      if (progress < 0.14) {
        p.alpha = progress / 0.14;
      } else {
        p.alpha = Math.max(0, 1 - (progress - 0.14) / 0.86);
      }
    }

    // 5. Decay camera shake
    if (this.shakeIntensity > 0) {
      this.shakeIntensity *= Math.exp(-11 * dtSec);
      if (this.shakeIntensity < 0.004) {
        this.shakeIntensity = 0;
      }
    }

    return true;
  }

  /** Return current number of active particles/shards in the 300-slot pool. */
  getActiveParticleCount(): number {
    let count = 0;
    for (let i = 0; i < this.particles.length; i += 1) {
      if (this.particles[i].active) count += 1;
    }
    return count;
  }

  /** Return current number of active shockwaves. */
  getActiveShockwaveCount(): number {
    let count = 0;
    for (let i = 0; i < this.shockwaves.length; i += 1) {
      if (this.shockwaves[i].active) count += 1;
    }
    return count;
  }

  /** Return current number of active Qi orbs in flight. */
  getActiveQiOrbCount(): number {
    let count = 0;
    for (let i = 0; i < this.qiOrbs.length; i += 1) {
      if (this.qiOrbs[i].active) count += 1;
    }
    return count;
  }

  /** Return current number of active breakthrough pillars. */
  getActivePillarCount(): number {
    let count = 0;
    for (let i = 0; i < this.pillars.length; i += 1) {
      if (this.pillars[i].active) count += 1;
    }
    return count;
  }

  getParticles(): readonly Particle3D[] {
    return this.particles;
  }

  getShockwaves(): readonly Shockwave3D[] {
    return this.shockwaves;
  }

  getQiOrbs(): readonly QiOrb3D[] {
    return this.qiOrbs;
  }

  getPillars(): readonly BreakthroughPillar3D[] {
    return this.pillars;
  }

  /** Deactivate all pooled VFX entries and clear hitstop/shake without allocating. */
  reset(): void {
    this.hitstopFrames = 0;
    this.shakeIntensity = 0;
    for (let i = 0; i < this.particles.length; i += 1) {
      this.particles[i].active = false;
    }
    for (let i = 0; i < this.shockwaves.length; i += 1) {
      this.shockwaves[i].active = false;
    }
    for (let i = 0; i < this.qiOrbs.length; i += 1) {
      this.qiOrbs[i].active = false;
      this.qiOrbs[i].onArrive = undefined;
    }
    for (let i = 0; i < this.pillars.length; i += 1) {
      this.pillars[i].active = false;
    }
  }
}
