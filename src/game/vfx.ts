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

/** Lightweight 3D point container reused in pooled midpoint-displacement lightning arcs. */
export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

/** Pooled 3D Xianxia Flying Sword arcing along a curved trajectory toward a target. */
export interface FlyingSword3D {
  active: boolean;
  sx: number;
  sy: number;
  sz: number;
  cx: number;
  cy: number;
  cz: number;
  tx: number;
  ty: number;
  tz: number;
  x: number;
  y: number;
  z: number;
  /** Normalized forward tangent vector aligned with instantaneous flight velocity. */
  fx: number;
  fy: number;
  fz: number;
  t: number;
  duration: number;
  delay: number;
  color: number;
  trailColor: number;
  scale: number;
  roll: number;
  onImpact?: () => void;
}

/** Options when launching a pooled 3D Flying Sword. */
export interface SpawnFlyingSwordOptions {
  color?: number;
  trailColor?: number;
  duration?: number;
  delay?: number;
  scale?: number;
  arcOffsetX?: number;
  arcHeight?: number;
  onImpact?: () => void;
}

/** Pooled 3D fractal electric arc built via recursive midpoint displacement. */
export interface LightningArc3D {
  active: boolean;
  x1: number;
  y1: number;
  z1: number;
  x2: number;
  y2: number;
  z2: number;
  points: Vec3Like[];
  age: number;
  life: number;
  alpha: number;
  color: number;
  jitterTimer: number;
}

const GRAVITY_SHARD_Y = -9.8;
const LIGHTNING_POINT_COUNT = 9;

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

function evalQuadBezier(p0: number, p1: number, p2: number, t: number): number {
  const u = 1 - t;
  return u * u * p0 + 2 * u * t * p1 + t * t * p2;
}

function evalQuadBezierDeriv(p0: number, p1: number, p2: number, t: number): number {
  return 2 * (1 - t) * (p1 - p0) + 2 * t * (p2 - p1);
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
  readonly maxSwords: number;
  readonly maxLightningArcs: number;

  hitstopFrames = 0;
  shakeIntensity = 0;

  private readonly particles: Particle3D[];
  private readonly shockwaves: Shockwave3D[];
  private readonly qiOrbs: QiOrb3D[];
  private readonly pillars: BreakthroughPillar3D[];
  private readonly swords: FlyingSword3D[];
  private readonly lightningArcs: LightningArc3D[];
  private rngState = 0x51a7c3d9;

  constructor(
    maxParticles = 300,
    maxShockwaves = 16,
    maxQiOrbs = 24,
    maxPillars = 6,
    maxSwords = 12,
    maxLightningArcs = 8,
  ) {
    this.maxParticles = maxParticles;
    this.maxShockwaves = maxShockwaves;
    this.maxQiOrbs = maxQiOrbs;
    this.maxPillars = maxPillars;
    this.maxSwords = maxSwords;
    this.maxLightningArcs = maxLightningArcs;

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

    this.swords = Array.from({ length: maxSwords }, () => ({
      active: false,
      sx: 0,
      sy: 0,
      sz: 0,
      cx: 0,
      cy: 0,
      cz: 0,
      tx: 0,
      ty: 0,
      tz: 0,
      x: 0,
      y: 0,
      z: 0,
      fx: 0,
      fy: 1,
      fz: 0,
      t: 0,
      duration: 0.42,
      delay: 0,
      color: 0x4b947c,
      trailColor: 0xd4a14e,
      scale: 1,
      roll: 0,
      onImpact: undefined,
    }));

    this.lightningArcs = Array.from({ length: maxLightningArcs }, () => ({
      active: false,
      x1: 0,
      y1: 0,
      z1: 0,
      x2: 0,
      y2: 0,
      z2: 0,
      points: Array.from({ length: LIGHTNING_POINT_COUNT }, () => ({ x: 0, y: 0, z: 0 })),
      age: 0,
      life: 0.35,
      alpha: 0,
      color: 0x8be4ff,
      jitterTimer: 0,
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

  /** Spawn tangential swirling wind-fan particles around a board center for shuffle VFX. */
  spawnWindSwirl3D(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    count: number,
    color: number,
  ): void {
    const clamped = Math.max(0, Math.floor(count));
    const safeRadius = Math.max(0.4, radius);
    for (let i = 0; i < clamped; i += 1) {
      const slot = claimPoolSlot(this.particles, (p) => p.life - p.age);
      const angle = (i / Math.max(1, clamped)) * Math.PI * 2 + this.randRange(-0.2, 0.2);
      const r = safeRadius * this.randRange(0.32, 1.05);
      const tangentSpeed = this.randRange(2.4, 4.4);
      const outwardSpeed = this.randRange(0.4, 1.1);

      slot.active = true;
      slot.kind = 'spark';
      slot.x = cx + Math.cos(angle) * r;
      slot.y = cy + this.randRange(0.0, 0.28);
      slot.z = cz + Math.sin(angle) * r;
      slot.vx = -Math.sin(angle) * tangentSpeed + Math.cos(angle) * outwardSpeed;
      slot.vy = this.randRange(0.9, 1.85);
      slot.vz = Math.cos(angle) * tangentSpeed + Math.sin(angle) * outwardSpeed;
      slot.rx = this.randRange(0, Math.PI);
      slot.ry = this.randRange(0, Math.PI);
      slot.rz = this.randRange(0, Math.PI);
      slot.vrx = this.randRange(-6, 6);
      slot.vry = this.randRange(-6, 6);
      slot.vrz = this.randRange(-6, 6);
      slot.gravity = -0.5;
      slot.drag = 1.65;
      slot.age = 0;
      slot.life = this.randRange(0.45, 0.8);
      slot.size = this.randRange(0.85, 1.45);
      slot.color = color;
      slot.alpha = 1;
    }
  }

  /** Spawn gently rising golden petals/motes for Fever Overdrive ambient sheen. */
  spawnFloatingPetals3D(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    count: number,
    color = 0xffdf7a,
  ): void {
    const clamped = Math.max(0, Math.floor(count));
    const safeRadius = Math.max(0.3, radius);
    for (let i = 0; i < clamped; i += 1) {
      const slot = claimPoolSlot(this.particles, (p) => p.life - p.age);
      const angle = this.randRange(0, Math.PI * 2);
      const r = safeRadius * Math.sqrt(this.nextRand());

      slot.active = true;
      slot.kind = 'spark';
      slot.x = cx + Math.cos(angle) * r;
      slot.y = cy + this.randRange(-0.08, 0.22);
      slot.z = cz + Math.sin(angle) * r;
      slot.vx = this.randRange(-0.45, 0.45);
      slot.vy = this.randRange(0.65, 1.35);
      slot.vz = this.randRange(-0.45, 0.45);
      slot.rx = this.randRange(0, Math.PI);
      slot.ry = this.randRange(0, Math.PI);
      slot.rz = this.randRange(0, Math.PI);
      slot.vrx = this.randRange(-2.5, 2.5);
      slot.vry = this.randRange(-3.5, 3.5);
      slot.vrz = this.randRange(-2.5, 2.5);
      slot.gravity = 0.35;
      slot.drag = 0.85;
      slot.age = 0;
      slot.life = this.randRange(0.85, 1.4);
      slot.size = this.randRange(0.75, 1.3);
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

  /** Launch a pooled 3D Flying Sword along a curved quadratic arc toward target. */
  spawnFlyingSword3D(
    sx: number,
    sy: number,
    sz: number,
    tx: number,
    ty: number,
    tz: number,
    options: SpawnFlyingSwordOptions = {},
  ): FlyingSword3D {
    const slot = claimPoolSlot(this.swords, (s) => s.duration * (1 - s.t) + s.delay);
    const midX = (sx + tx) * 0.5;
    const midZ = (sz + tz) * 0.5;
    const lateral =
      options.arcOffsetX ??
      (Math.abs(sx) > 0.15 ? Math.sign(sx) * 0.85 : this.randRange(-0.9, 0.9));
    const arcHeight = options.arcHeight ?? 1.25;

    slot.active = true;
    slot.sx = sx;
    slot.sy = sy;
    slot.sz = sz;
    slot.cx = midX + lateral + this.randRange(-0.22, 0.22);
    slot.cy = Math.max(sy, ty) * 0.72 + arcHeight + this.randRange(0.05, 0.4);
    slot.cz = midZ + this.randRange(-0.35, 0.35);
    slot.tx = tx;
    slot.ty = ty;
    slot.tz = tz;
    slot.x = sx;
    slot.y = sy;
    slot.z = sz;
    slot.t = 0;
    slot.duration = Math.max(0.12, options.duration ?? 0.42);
    slot.delay = Math.max(0, options.delay ?? 0);
    slot.color = options.color ?? 0x4b947c;
    slot.trailColor = options.trailColor ?? 0xd4a14e;
    slot.scale = options.scale ?? 1;
    slot.roll = this.randRange(-0.35, 0.35);
    slot.onImpact = options.onImpact;

    this.updateSwordTangent(slot, 0);
    return slot;
  }

  /** Spawn a 3D midpoint-displacement fractal lightning bolt between two world points. */
  spawnLightningArc3D(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    color = 0x8be4ff,
    life = 0.35,
  ): LightningArc3D {
    const slot = claimPoolSlot(this.lightningArcs, (a) => a.life - a.age);
    slot.active = true;
    slot.x1 = x1;
    slot.y1 = y1;
    slot.z1 = z1;
    slot.x2 = x2;
    slot.y2 = y2;
    slot.z2 = z2;
    slot.age = 0;
    slot.life = Math.max(0.08, life);
    slot.alpha = 1;
    slot.color = color;
    slot.jitterTimer = 0;
    this.populateLightningPoints(slot);
    return slot;
  }

  private updateSwordTangent(sword: FlyingSword3D, u: number): void {
    const dx = evalQuadBezierDeriv(sword.sx, sword.cx, sword.tx, u);
    const dy = evalQuadBezierDeriv(sword.sy, sword.cy, sword.ty, u);
    const dz = evalQuadBezierDeriv(sword.sz, sword.cz, sword.tz, u);
    const len = Math.hypot(dx, dy, dz);
    if (len > 1e-6) {
      sword.fx = dx / len;
      sword.fy = dy / len;
      sword.fz = dz / len;
      return;
    }
    const fx = sword.tx - sword.sx;
    const fy = sword.ty - sword.sy;
    const fz = sword.tz - sword.sz;
    const fallbackLen = Math.hypot(fx, fy, fz) || 1;
    sword.fx = fx / fallbackLen;
    sword.fy = fy / fallbackLen;
    sword.fz = fz / fallbackLen;
  }

  private populateLightningPoints(arc: LightningArc3D): void {
    const pts = arc.points;
    const lastIdx = pts.length - 1;
    pts[0].x = arc.x1;
    pts[0].y = arc.y1;
    pts[0].z = arc.z1;
    pts[lastIdx].x = arc.x2;
    pts[lastIdx].y = arc.y2;
    pts[lastIdx].z = arc.z2;

    const dx = arc.x2 - arc.x1;
    const dy = arc.y2 - arc.y1;
    const dz = arc.z2 - arc.z1;
    const dist = Math.hypot(dx, dy, dz) || 1;
    const baseAmp = Math.max(0.14, Math.min(0.42, dist * 0.26));

    const lenXZ = Math.hypot(dx, dz) || 1;
    const px = -dz / lenXZ;
    const pz = dx / lenXZ;

    const subdivide = (i0: number, i1: number, amp: number, archBias: number): void => {
      const mid = (i0 + i1) >> 1;
      if (mid === i0 || mid === i1) return;
      const mx = (pts[i0].x + pts[i1].x) * 0.5;
      const my = (pts[i0].y + pts[i1].y) * 0.5;
      const mz = (pts[i0].z + pts[i1].z) * 0.5;
      const side = this.randRange(-1, 1) * amp;
      const up = archBias + this.randRange(-0.4, 0.75) * amp;
      pts[mid].x = mx + px * side;
      pts[mid].y = Math.max(0.15, my + up);
      pts[mid].z = mz + pz * side;
      subdivide(i0, mid, amp * 0.58, archBias * 0.45);
      subdivide(mid, i1, amp * 0.58, archBias * 0.45);
    };

    subdivide(0, lastIdx, baseAmp, baseAmp * 0.65);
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

    // 5. Update Flying Swords
    for (let i = 0; i < this.swords.length; i += 1) {
      const sword = this.swords[i];
      if (!sword.active) continue;

      if (sword.delay > 0) {
        if (dtSec <= sword.delay) {
          sword.delay -= dtSec;
          continue;
        }
        const activeDt = dtSec - sword.delay;
        sword.delay = 0;
        sword.t += activeDt / sword.duration;
      } else {
        sword.t += dtSec / sword.duration;
      }

      if (sword.t >= 1) {
        sword.t = 1;
        this.updateSwordTangent(sword, 1);
        sword.x = sword.tx;
        sword.y = sword.ty;
        sword.z = sword.tz;
        sword.active = false;
        const cb = sword.onImpact;
        sword.onImpact = undefined;
        cb?.();
        continue;
      }

      const u = 0.35 * sword.t + 0.65 * sword.t * sword.t;
      sword.x = evalQuadBezier(sword.sx, sword.cx, sword.tx, u);
      sword.y = evalQuadBezier(sword.sy, sword.cy, sword.ty, u);
      sword.z = evalQuadBezier(sword.sz, sword.cz, sword.tz, u);
      this.updateSwordTangent(sword, u);
    }

    // 6. Update Lightning Arcs
    for (let i = 0; i < this.lightningArcs.length; i += 1) {
      const arc = this.lightningArcs[i];
      if (!arc.active) continue;

      arc.age += dtSec;
      if (arc.age >= arc.life) {
        arc.active = false;
        arc.alpha = 0;
        continue;
      }

      const progress = arc.age / arc.life;
      arc.alpha = Math.max(0, 1 - Math.pow(progress, 1.5));
      arc.jitterTimer += dtSec;
      if (arc.jitterTimer >= 0.05) {
        arc.jitterTimer = 0;
        this.populateLightningPoints(arc);
      }
    }

    // 7. Decay camera shake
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

  /** Return current number of active Flying Swords in flight. */
  getActiveSwordCount(): number {
    let count = 0;
    for (let i = 0; i < this.swords.length; i += 1) {
      if (this.swords[i].active) count += 1;
    }
    return count;
  }

  /** Return current number of active 3D lightning arcs. */
  getActiveLightningArcCount(): number {
    let count = 0;
    for (let i = 0; i < this.lightningArcs.length; i += 1) {
      if (this.lightningArcs[i].active) count += 1;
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

  getSwords(): readonly FlyingSword3D[] {
    return this.swords;
  }

  getLightningArcs(): readonly LightningArc3D[] {
    return this.lightningArcs;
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
    for (let i = 0; i < this.swords.length; i += 1) {
      this.swords[i].active = false;
      this.swords[i].onImpact = undefined;
    }
    for (let i = 0; i < this.lightningArcs.length; i += 1) {
      this.lightningArcs[i].active = false;
    }
  }
}
