import * as THREE from 'three';
import type { ThemeId } from './types';

export type BiomeAnimator = (dt: number, elapsedSec: number) => void;

export interface BiomeSharedTextures {
  porcelainVeinTex: THREE.Texture | null;
  brushedGoldTex: THREE.Texture | null;
}

export interface SpiritGuardianMaterialEntry {
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  baseOpacity: number;
  baseEmissive: THREE.Color;
  baseEmissiveIntensity: number;
}

export interface SpiritGuardianRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  orbitRing: THREE.Group;
  tailGroup: THREE.Group;
  materials: SpiritGuardianMaterialEntry[];
}

function makeMat(params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial;
function makeMat(
  params: THREE.MeshPhysicalMaterialParameters,
  physical: true,
): THREE.MeshPhysicalMaterial;
function makeMat(
  params: THREE.MeshStandardMaterialParameters | THREE.MeshPhysicalMaterialParameters,
  physical = false,
): THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial {
  if (physical) {
    return new THREE.MeshPhysicalMaterial(params as THREE.MeshPhysicalMaterialParameters);
  }
  return new THREE.MeshStandardMaterial(params);
}

function createRockyCrag(
  radius: number,
  height: number,
  rockMat: THREE.Material,
  mossMat?: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  const topGeo = new THREE.CylinderGeometry(radius, radius * 0.72, height * 0.45, 7);
  const top = new THREE.Mesh(topGeo, rockMat);
  top.position.y = -height * 0.225;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  const taperGeo = new THREE.ConeGeometry(radius * 0.72, height * 0.75, 7);
  taperGeo.rotateX(Math.PI);
  const taper = new THREE.Mesh(taperGeo, rockMat);
  taper.position.y = -height * 0.8;
  g.add(taper);

  if (mossMat) {
    const capGeo = new THREE.CylinderGeometry(radius * 0.96, radius * 1.01, 0.14, 7);
    const cap = new THREE.Mesh(capGeo, mossMat);
    cap.position.y = 0.04;
    cap.receiveShadow = true;
    g.add(cap);
  }
  return g;
}

function createCurvedEavesRoof(
  radius: number,
  height: number,
  roofMat: THREE.Material,
  goldMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  const lowerSkirt = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.54, radius, height * 0.58, 8), roofMat);
  lowerSkirt.position.y = height * 0.29;
  lowerSkirt.rotation.y = Math.PI / 8;
  lowerSkirt.castShadow = true;
  g.add(lowerSkirt);

  const upperCone = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.62, height * 0.62, 8), roofMat);
  upperCone.position.y = height * 0.74;
  upperCone.rotation.y = Math.PI / 8;
  upperCone.castShadow = true;
  g.add(upperCone);

  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(radius * 0.11, 0), goldMat);
  finial.position.y = height * 1.1;
  finial.scale.set(0.8, 1.5, 0.8);
  g.add(finial);
  return g;
}

function createPagoda(
  stoneMat: THREE.Material,
  wallMat: THREE.Material,
  roofMat: THREE.Material,
  goldMat: THREE.Material,
  scale = 1,
): THREE.Group {
  const pagoda = new THREE.Group();
  pagoda.scale.setScalar(scale);

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.04, 0.34, 8), stoneMat);
  plinth.position.y = 0.17;
  plinth.rotation.y = Math.PI / 8;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  pagoda.add(plinth);

  const firstBody = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.74, 8), wallMat);
  firstBody.position.y = 0.71;
  firstBody.rotation.y = Math.PI / 8;
  firstBody.castShadow = true;
  pagoda.add(firstBody);

  const firstRoof = createCurvedEavesRoof(1.16, 0.52, roofMat, goldMat);
  firstRoof.position.y = 1.06;
  pagoda.add(firstRoof);

  const secondBody = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.54, 0.56, 8), wallMat);
  secondBody.position.y = 1.62;
  secondBody.rotation.y = Math.PI / 8;
  secondBody.castShadow = true;
  pagoda.add(secondBody);

  const secondRoof = createCurvedEavesRoof(0.92, 0.56, roofMat, goldMat);
  secondRoof.position.y = 1.88;
  pagoda.add(secondRoof);

  return pagoda;
}

function createLanternTower(
  stoneMat: THREE.Material,
  glowMat: THREE.Material,
  roofMat: THREE.Material,
  goldMat: THREE.Material,
  height = 1.85,
): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.24, 6), stoneMat);
  base.position.y = 0.12;
  base.castShadow = true;
  g.add(base);

  const shaftH = height * 0.52;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, shaftH, 6), stoneMat);
  shaft.position.y = 0.24 + shaftH * 0.5;
  shaft.castShadow = true;
  g.add(shaft);

  const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.2, 0.12, 6), stoneMat);
  tray.position.y = 0.24 + shaftH + 0.06;
  g.add(tray);

  const coreY = 0.24 + shaftH + 0.28;
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.34, 6), glowMat);
  core.position.y = coreY;
  g.add(core);

  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.04), goldMat);
    strut.position.set(Math.cos(a) * 0.21, coreY, Math.sin(a) * 0.21);
    g.add(strut);
  }

  const roof = createCurvedEavesRoof(0.42, 0.3, roofMat, goldMat);
  roof.position.y = coreY + 0.17;
  g.add(roof);

  return g;
}

function createLeafShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 0.16);
  s.quadraticCurveTo(0.075, 0.04, 0, -0.16);
  s.quadraticCurveTo(-0.075, 0.04, 0, 0.16);
  return s;
}

function createLotusPetalGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0.22, 0.18, 0.26, 0.54, 0, 0.78);
  s.bezierCurveTo(-0.26, 0.54, -0.22, 0.18, 0, 0);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
    curveSegments: 8,
  });
  g.translate(0, 0, -0.02);
  return g;
}

function buildJadeBiome(
  group: THREE.Group,
  textures: BiomeSharedTextures,
  animators: BiomeAnimator[],
): void {
  const rockMat = makeMat({
    color: 0xa8bdb3,
    map: textures.porcelainVeinTex,
    roughness: 0.86,
    metalness: 0.02,
    flatShading: true,
  });
  const mossMat = makeMat({ color: 0x7ca994, roughness: 0.78, metalness: 0.02 });
  const bambooMat = makeMat({ color: 0x5c9a7e, roughness: 0.36, metalness: 0.04 });
  const nodeMat = makeMat({ color: 0x99bea9, roughness: 0.42, metalness: 0.08 });
  const leafMat = makeMat({
    color: 0x78b898,
    roughness: 0.45,
    side: THREE.DoubleSide,
  });
  const flakeMat = makeMat({
    color: 0xbfe2cd,
    roughness: 0.35,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });

  // Flanking floating bamboo ledges tucked cleanly inside 390x844 camera frustum
  const ledges = [
    { x: -4.85, y: -0.35, z: -1.65, r: 1.18, h: 2.6, stalks: 5 },
    { x: -3.0, y: -0.1, z: -4.45, r: 1.22, h: 2.3, stalks: 4 },
    { x: 1.65, y: -0.45, z: -4.75, r: 1.12, h: 2.5, stalks: 4 },
  ];

  const leafShape = createLeafShape();
  const leafGeo = new THREE.ShapeGeometry(leafShape, 4);
  const culmGeo = new THREE.CylinderGeometry(0.062, 0.075, 0.72, 8);
  const ringGeo = new THREE.TorusGeometry(0.072, 0.014, 6, 12);
  ringGeo.rotateX(Math.PI / 2);

  const swayingStalks: Array<{ pivot: THREE.Group; phase: number; amp: number }> = [];

  for (let l = 0; l < ledges.length; l += 1) {
    const cfg = ledges[l];
    const crag = createRockyCrag(cfg.r, cfg.h, rockMat, mossMat);
    crag.position.set(cfg.x, cfg.y, cfg.z);
    group.add(crag);

    for (let s = 0; s < cfg.stalks; s += 1) {
      const stalkPivot = new THREE.Group();
      const angle = (s / cfg.stalks) * Math.PI * 2 + l;
      const offsetR = 0.25 + (s % 2) * 0.42;
      stalkPivot.position.set(
        cfg.x + Math.cos(angle) * offsetR,
        cfg.y + 0.08,
        cfg.z + Math.sin(angle) * offsetR,
      );

      const segCount = 4 + (s % 3);
      for (let seg = 0; seg < segCount; seg += 1) {
        const segScale = Math.pow(0.91, seg);
        const culm = new THREE.Mesh(culmGeo, bambooMat);
        culm.scale.set(segScale, 1, segScale);
        culm.position.y = seg * 0.7 + 0.36;
        culm.castShadow = true;
        stalkPivot.add(culm);

        const node = new THREE.Mesh(ringGeo, nodeMat);
        node.scale.setScalar(segScale);
        node.position.y = (seg + 1) * 0.7;
        stalkPivot.add(node);

        if (seg >= 1) {
          for (let lf = 0; lf < 2; lf += 1) {
            const leaf = new THREE.Mesh(leafGeo, leafMat);
            const sideSign = lf === 0 ? 1 : -1;
            leaf.position.set(sideSign * 0.14 * segScale, (seg + 0.75) * 0.7, 0);
            leaf.rotation.set(0.55, sideSign * 0.7 + seg, sideSign * 0.95);
            leaf.scale.setScalar(1.35 * segScale);
            stalkPivot.add(leaf);
          }
        }
      }

      group.add(stalkPivot);
      swayingStalks.push({ pivot: stalkPivot, phase: l * 1.4 + s * 0.85, amp: 0.045 + (s % 2) * 0.02 });
    }
  }

  // Drifting pale-jade leaf flakes along outer sanctuary rim & back breeze
  const flakeData: Array<{
    mesh: THREE.Mesh;
    baseX: number;
    y: number;
    baseZ: number;
    phase: number;
    speed: number;
  }> = [];
  for (let i = 0; i < 18; i += 1) {
    const m = new THREE.Mesh(leafGeo, flakeMat);
    m.scale.setScalar(0.85 + (i % 3) * 0.25);
    const arcAngle = -2.85 + (i / 17) * 1.55;
    const rad = 4.95 + (i % 4) * 0.35;
    const fx = Math.cos(arcAngle) * rad;
    const fy = 0.6 + (i % 5) * 0.72;
    const fz = Math.sin(arcAngle) * rad;
    m.position.set(fx, fy, fz);
    group.add(m);
    flakeData.push({ mesh: m, baseX: fx, y: fy, baseZ: fz, phase: i * 0.73, speed: 0.28 + (i % 3) * 0.1 });
  }

  animators.push((dt, elapsed) => {
    for (const st of swayingStalks) {
      st.pivot.rotation.z = Math.sin(elapsed * 1.35 + st.phase) * st.amp;
      st.pivot.rotation.x = Math.cos(elapsed * 1.05 + st.phase) * st.amp * 0.6;
    }
    for (const fl of flakeData) {
      fl.y -= fl.speed * dt;
      if (fl.y < -0.9) fl.y = 4.2;
      fl.mesh.position.set(
        fl.baseX + Math.sin(elapsed * 0.9 + fl.phase) * 0.85,
        fl.y,
        fl.baseZ + Math.cos(elapsed * 0.7 + fl.phase) * 0.65,
      );
      fl.mesh.rotation.set(elapsed * 1.4 + fl.phase, elapsed * 1.1, Math.sin(elapsed + fl.phase));
    }
  });
}

function buildAzureBiome(
  group: THREE.Group,
  textures: BiomeSharedTextures,
  animators: BiomeAnimator[],
): void {
  const cliffMat = makeMat({
    color: 0x7e9bb0,
    map: textures.porcelainVeinTex,
    roughness: 0.82,
    metalness: 0.04,
    flatShading: true,
  });
  const lanternStoneMat = makeMat({
    color: 0xc2d0da,
    map: textures.porcelainVeinTex,
    roughness: 0.65,
    metalness: 0.05,
  });
  const lanternRoofMat = makeMat({ color: 0x4b7796, roughness: 0.42, metalness: 0.18 });
  const goldMat = makeMat({
    color: 0xd6b062,
    metalness: 0.85,
    roughness: 0.25,
    roughnessMap: textures.brushedGoldTex,
  });
  const glowMat = makeMat({
    color: 0xffe49c,
    emissive: 0xf4b952,
    emissiveIntensity: 1.25,
    roughness: 0.2,
  });
  const waterMat = makeMat({
    color: 0xaee3f7,
    emissive: 0x5ca4c9,
    emissiveIntensity: 0.28,
    roughness: 0.15,
    transparent: true,
    opacity: 0.64,
    side: THREE.DoubleSide,
  });
  const mistMat = makeMat({
    color: 0xedf8fc,
    roughness: 0.9,
    transparent: true,
    opacity: 0.56,
  });

  // Tiered slate-blue cliff ledges balanced in 390x844 camera view
  const cliffs = [
    { x: -4.85, y: 0.1, z: -1.65, r: 1.2, h: 3.2 },
    { x: -2.9, y: 0.55, z: -4.6, r: 1.45, h: 3.9 },
    { x: 1.6, y: 0.2, z: -4.85, r: 1.25, h: 3.4 },
    { x: -4.95, y: -0.7, z: 0.1, r: 1.1, h: 2.2 },
  ];
  for (const c of cliffs) {
    const crag = createRockyCrag(c.r, c.h, cliffMat);
    crag.position.set(c.x, c.y, c.z);
    group.add(crag);
  }

  // 4 sculpted stone lantern pillars
  const lanternCoords = [
    { x: -4.7, y: 0.14, z: -1.4 },
    { x: -3.1, y: 0.58, z: -4.25 },
    { x: 1.6, y: 0.24, z: -4.65 },
    { x: -4.75, y: -0.65, z: 0.2 },
  ];
  for (const lc of lanternCoords) {
    const tower = createLanternTower(lanternStoneMat, glowMat, lanternRoofMat, goldMat, 1.75);
    tower.position.set(lc.x, lc.y, lc.z);
    group.add(tower);
  }

  // Translucent shimmering waterfall ribbon strips cascading downward
  const waterfalls: Array<{ mesh: THREE.Mesh; foam: THREE.Mesh; phase: number }> = [];
  const wfConfigs = [
    { x: -2.6, y: 0.45, z: -4.15, ry: 0.48, w: 0.82, h: 3.4 },
    { x: 1.25, y: 0.14, z: -4.3, ry: -0.55, w: 0.7, h: 3.1 },
  ];
  for (let i = 0; i < wfConfigs.length; i += 1) {
    const wf = wfConfigs[i];
    const ribbonGeo = new THREE.PlaneGeometry(wf.w, wf.h, 2, 12);
    const pos = ribbonGeo.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v += 1) {
      const py = pos.getY(v);
      const norm = (wf.h * 0.5 - py) / wf.h;
      pos.setZ(v, Math.sin(norm * Math.PI * 0.5) * 0.42);
    }
    ribbonGeo.computeVertexNormals();
    const mesh = new THREE.Mesh(ribbonGeo, waterMat);
    mesh.position.set(wf.x, wf.y - wf.h * 0.48, wf.z);
    mesh.rotation.y = wf.ry;
    group.add(mesh);

    const foam = new THREE.Mesh(new THREE.CylinderGeometry(wf.w * 0.85, wf.w * 1.1, 0.16, 12), mistMat);
    foam.position.set(wf.x + Math.sin(wf.ry) * 0.35, wf.y - wf.h + 0.1, wf.z + Math.cos(wf.ry) * 0.35);
    group.add(foam);
    waterfalls.push({ mesh, foam, phase: i * 1.9 });
  }

  animators.push((_dt, elapsed) => {
    glowMat.emissiveIntensity = 1.15 + Math.sin(elapsed * 2.8) * 0.18;
    waterMat.opacity = 0.58 + Math.sin(elapsed * 4.5) * 0.08;
    for (const wf of waterfalls) {
      const s = 1 + Math.sin(elapsed * 3.4 + wf.phase) * 0.09;
      wf.foam.scale.set(s, 1, s);
    }
  });
}

function buildGoldBiome(
  group: THREE.Group,
  textures: BiomeSharedTextures,
  animators: BiomeAnimator[],
): void {
  const cragMat = makeMat({
    color: 0xcab999,
    map: textures.porcelainVeinTex,
    roughness: 0.82,
    metalness: 0.04,
    flatShading: true,
  });
  const wallMat = makeMat({ color: 0xf4ece0, map: textures.porcelainVeinTex, roughness: 0.46 });
  const roofGoldMat = makeMat({
    color: 0xd4a449,
    metalness: 0.82,
    roughness: 0.26,
    roughnessMap: textures.brushedGoldTex,
  });
  const trimGoldMat = makeMat({
    color: 0xe6c36c,
    metalness: 0.9,
    roughness: 0.2,
    roughnessMap: textures.brushedGoldTex,
    emissive: 0x3b2a0a,
    emissiveIntensity: 0.12,
  });
  const jadeBeadMat = makeMat({
    color: 0x56a388,
    roughness: 0.2,
    clearcoat: 0.7,
    emissive: 0x265947,
    emissiveIntensity: 0.25,
  }, true);

  // Two miniature tiered curved-roof gilded pagodas on flanking floating crags
  const leftCrag = createRockyCrag(1.3, 3.1, cragMat);
  leftCrag.position.set(-4.65, 0.25, -2.1);
  group.add(leftCrag);

  const leftPagoda = createPagoda(wallMat, wallMat, roofGoldMat, trimGoldMat, 1.05);
  leftPagoda.position.set(-4.65, 0.28, -2.1);
  leftPagoda.rotation.y = 0.55;
  group.add(leftPagoda);

  const rightCrag = createRockyCrag(1.25, 2.7, cragMat);
  rightCrag.position.set(1.65, -0.1, -4.75);
  group.add(rightCrag);

  const rightPagoda = createPagoda(wallMat, wallMat, roofGoldMat, trimGoldMat, 0.9);
  rightPagoda.position.set(1.65, -0.08, -4.75);
  rightPagoda.rotation.y = -0.25;
  group.add(rightPagoda);

  // Large tilted rotating brushed-gold Golden Halo Ring orbiting gracefully around the altar
  const haloPivot = new THREE.Group();
  // Tilt along screen-right axis so front-bottom dips under altar & back rises behind altar
  haloPivot.rotation.set(0.28, 0.45, -0.22);
  haloPivot.position.y = 0.2;

  const haloSpinner = new THREE.Group();
  const mainHalo = new THREE.Mesh(new THREE.TorusGeometry(5.1, 0.09, 14, 72), trimGoldMat);
  mainHalo.rotation.x = Math.PI / 2;
  haloSpinner.add(mainHalo);

  const innerFiligree = new THREE.Mesh(new THREE.TorusGeometry(4.88, 0.028, 8, 72), roofGoldMat);
  innerFiligree.rotation.x = Math.PI / 2;
  haloSpinner.add(innerFiligree);

  const beadGeo = new THREE.OctahedronGeometry(0.11, 0);
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const bead = new THREE.Mesh(beadGeo, jadeBeadMat);
    bead.position.set(Math.cos(a) * 5.1, 0, Math.sin(a) * 5.1);
    haloSpinner.add(bead);
  }

  haloPivot.add(haloSpinner);
  group.add(haloPivot);

  animators.push((dt, elapsed) => {
    haloSpinner.rotation.y += dt * 0.24;
    haloPivot.position.y = 0.22 + Math.sin(elapsed * 0.9) * 0.08;
  });
}

function buildVioletBiome(
  group: THREE.Group,
  textures: BiomeSharedTextures,
  animators: BiomeAnimator[],
): void {
  const crystalMat = makeMat(
    {
      color: 0x9b74bd,
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 0.92,
      transparent: true,
      opacity: 0.85,
      emissive: 0x4b2f69,
      emissiveIntensity: 0.28,
      flatShading: true,
    },
    true,
  );
  const darkBaseMat = makeMat({
    color: 0x5c4f6b,
    map: textures.porcelainVeinTex,
    roughness: 0.78,
    flatShading: true,
  });
  const pearlMoonMat = makeMat({
    color: 0xf9f3fc,
    emissive: 0xe6d6f5,
    emissiveIntensity: 0.55,
    roughness: 0.3,
  });
  const crescentMoonMat = makeMat({
    color: 0xf4e8ff,
    emissive: 0xcbaee8,
    emissiveIntensity: 0.62,
    roughness: 0.28,
  });

  // 6 floating faceted translucent amethyst crystal spires orbiting slowly inside 390x844 frustum
  const crystalOrbitPivot = new THREE.Group();
  const crystals: Array<{ holder: THREE.Group; baseY: number; phase: number; spin: number }> = [];
  const angles = [-2.95, -2.55, -2.2, -1.85, -1.48, -1.15];
  for (let i = 0; i < 6; i += 1) {
    const a = angles[i];
    const r = 4.95 + (i % 3) * 0.25;
    const baseY = -0.2 + (i % 4) * 0.55;
    const holder = new THREE.Group();
    holder.position.set(Math.cos(a) * r, baseY, Math.sin(a) * r);

    const h = 1.25 + (i % 3) * 0.42;
    const rad = 0.32 + (i % 2) * 0.1;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.75, rad, h, 6), crystalMat);
    body.castShadow = true;
    holder.add(body);

    const topCap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.75, rad * 1.45, 6), crystalMat);
    topCap.position.y = h * 0.5 + rad * 0.725;
    holder.add(topCap);

    const botCap = new THREE.Mesh(new THREE.ConeGeometry(rad, rad * 1.2, 6), darkBaseMat);
    botCap.rotation.x = Math.PI;
    botCap.position.y = -h * 0.5 - rad * 0.6;
    holder.add(botCap);

    crystalOrbitPivot.add(holder);
    crystals.push({ holder, baseY, phase: i * 1.05, spin: 0.25 + (i % 3) * 0.1 });
  }
  group.add(crystalOrbitPivot);

  // Twin pale crescent / pearl moons framed inside fogNear & upper-center sky
  const pearlMoon = new THREE.Mesh(new THREE.SphereGeometry(0.78, 24, 24), pearlMoonMat);
  pearlMoon.position.set(-5.6, 3.25, -6.7);
  group.add(pearlMoon);

  const crescentShape = new THREE.Shape();
  crescentShape.absarc(0, 0, 0.95, -Math.PI * 0.45, Math.PI * 0.45, false);
  crescentShape.absarc(0.38, 0, 0.74, Math.PI * 0.42, -Math.PI * 0.42, true);
  const crescentGeo = new THREE.ExtrudeGeometry(crescentShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 24,
  });
  const crescentMoon = new THREE.Mesh(crescentGeo, crescentMoonMat);
  crescentMoon.position.set(-3.8, 3.75, -7.7);
  crescentMoon.rotation.set(0.1, 0.52, -0.35);
  group.add(crescentMoon);

  animators.push((dt, elapsed) => {
    crystalOrbitPivot.rotation.y = Math.sin(elapsed * 0.22) * 0.18;
    for (const c of crystals) {
      c.holder.position.y = c.baseY + Math.sin(elapsed * 1.25 + c.phase) * 0.26;
      c.holder.rotation.y += dt * c.spin;
    }
  });
}

function buildCrimsonBiome(
  group: THREE.Group,
  textures: BiomeSharedTextures,
  animators: BiomeAnimator[],
): void {
  const basaltMat = makeMat({
    color: 0x3b3030,
    map: textures.porcelainVeinTex,
    roughness: 0.84,
    metalness: 0.08,
    flatShading: true,
  });
  const magmaMat = makeMat({
    color: 0xe38a3d,
    emissive: 0xc95f24,
    emissiveIntensity: 0.92,
    roughness: 0.35,
  });
  const lacquerMat = makeMat({
    color: 0x993a37,
    roughness: 0.28,
    metalness: 0.18,
  });
  const goldMat = makeMat({
    color: 0xd9b05c,
    metalness: 0.86,
    roughness: 0.24,
    roughnessMap: textures.brushedGoldTex,
  });
  const flameGlowMat = makeMat({
    color: 0xf7cf7e,
    emissive: 0xe88a35,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });
  const emberMat = new THREE.MeshBasicMaterial({
    color: 0xf6b95c,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Dramatic volcanic basalt spires with warm magma-amber fissure rings
  const spires = [
    { x: -4.85, y: -0.1, z: -2.0, r: 1.05, h: 3.4 },
    { x: -2.85, y: 0.2, z: -4.75, r: 1.2, h: 4.0 },
    { x: 1.4, y: 0.0, z: -4.85, r: 1.1, h: 3.5 },
    { x: -0.7, y: -0.25, z: -5.0, r: 0.98, h: 2.9 },
  ];
  for (let i = 0; i < spires.length; i += 1) {
    const sp = spires[i];
    const spire = new THREE.Mesh(new THREE.ConeGeometry(sp.r, sp.h, 6), basaltMat);
    spire.position.set(sp.x, sp.y + sp.h * 0.35, sp.z);
    spire.rotation.y = i * 0.7;
    spire.castShadow = true;
    group.add(spire);

    const fissureRing = new THREE.Mesh(
      new THREE.TorusGeometry(sp.r * 0.76, 0.04, 6, 18),
      magmaMat,
    );
    fissureRing.rotation.x = Math.PI / 2 + 0.12;
    fissureRing.position.set(sp.x, sp.y + sp.h * 0.12, sp.z);
    group.add(fissureRing);
  }

  // 4 tall lacquer-and-gold flame lantern towers
  const towers = [
    { x: -4.85, y: -0.35, z: -0.2 },
    { x: -3.8, y: -0.15, z: -3.65 },
    { x: 0.45, y: -0.25, z: -4.9 },
    { x: 1.95, y: -0.4, z: -4.4 },
  ];
  for (const t of towers) {
    const crag = createRockyCrag(0.88, 2.0, basaltMat);
    crag.position.set(t.x, t.y, t.z);
    group.add(crag);

    const tower = createLanternTower(lacquerMat, flameGlowMat, lacquerMat, goldMat, 2.0);
    tower.position.set(t.x, t.y + 0.05, t.z);
    group.add(tower);
  }

  // Rising golden ember particles
  const emberCount = 24;
  const emberGeo = new THREE.OctahedronGeometry(0.055, 0);
  const emberInst = new THREE.InstancedMesh(emberGeo, emberMat, emberCount);
  emberInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(emberInst);

  const embers = Array.from({ length: emberCount }, (_, idx) => {
    const a = -2.95 + (idx / emberCount) * 1.75;
    const r = 4.9 + (idx % 4) * 0.28;
    return {
      r,
      angle: a,
      y: -0.5 + (idx % 6) * 0.8,
      speed: 0.45 + (idx % 4) * 0.16,
      phase: idx * 0.71,
    };
  });

  const dummyPos = new THREE.Vector3();
  const dummyQuat = new THREE.Quaternion();
  const dummyScale = new THREE.Vector3();
  const dummyMat = new THREE.Matrix4();

  animators.push((dt, elapsed) => {
    magmaMat.emissiveIntensity = 0.78 + Math.sin(elapsed * 2.4) * 0.18;
    flameGlowMat.emissiveIntensity = 1.2 + Math.sin(elapsed * 5.2) * 0.22;

    for (let i = 0; i < embers.length; i += 1) {
      const e = embers[i];
      e.y += e.speed * dt;
      if (e.y > 4.2) e.y = -0.6;
      const swirl = e.angle + Math.sin(elapsed * 1.1 + e.phase) * 0.08;
      dummyPos.set(Math.cos(swirl) * e.r, e.y, Math.sin(swirl) * e.r);
      dummyQuat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, elapsed * 2 + e.phase);
      const s = 0.6 + 0.5 * Math.sin(elapsed * 3.5 + e.phase);
      dummyScale.setScalar(Math.max(0.2, s));
      dummyMat.compose(dummyPos, dummyQuat, dummyScale);
      emberInst.setMatrixAt(i, dummyMat);
    }
    emberInst.instanceMatrix.needsUpdate = true;
  });
}

function buildIndigoBiome(
  group: THREE.Group,
  textures: BiomeSharedTextures,
  animators: BiomeAnimator[],
): void {
  const bronzeMat = makeMat({
    color: 0xa17c4c,
    metalness: 0.84,
    roughness: 0.28,
    roughnessMap: textures.brushedGoldTex,
  });
  const indigoStoneMat = makeMat({
    color: 0x5c6791,
    map: textures.porcelainVeinTex,
    roughness: 0.64,
    metalness: 0.08,
  });
  const starMat = new THREE.MeshBasicMaterial({
    color: 0xf7e7ba,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  // Dual counter-rotating antique-bronze Armillary / Astrolabe Rings tilted around floating island
  const outerRingPivot = new THREE.Group();
  outerRingPivot.rotation.set(0.32, 0.3, -0.24);
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(5.25, 0.075, 12, 72), bronzeMat);
  outerRing.rotation.x = Math.PI / 2;
  outerRingPivot.add(outerRing);

  const tickGeo = new THREE.BoxGeometry(0.08, 0.15, 0.16);
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    const tick = new THREE.Mesh(tickGeo, bronzeMat);
    tick.position.set(Math.cos(a) * 5.25, 0, Math.sin(a) * 5.25);
    tick.rotation.y = -a;
    outerRingPivot.add(tick);
  }
  group.add(outerRingPivot);

  const innerRingPivot = new THREE.Group();
  innerRingPivot.rotation.set(0.26, -0.55, 0.28);
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(4.95, 0.055, 10, 64), bronzeMat);
  innerRing.rotation.x = Math.PI / 2;
  innerRingPivot.add(innerRing);
  group.add(innerRingPivot);

  // Subtle flanking indigo astral stone monoliths
  const monolithCoords = [
    { x: -4.75, y: 0.1, z: -2.1 },
    { x: -2.65, y: 0.35, z: -4.85 },
    { x: 1.6, y: 0.0, z: -4.7 },
  ];
  for (let i = 0; i < monolithCoords.length; i += 1) {
    const mc = monolithCoords[i];
    const crag = createRockyCrag(1.05, 2.1, indigoStoneMat);
    crag.position.set(mc.x, mc.y, mc.z);
    group.add(crag);

    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.8, 0.22), indigoStoneMat);
    pillar.position.set(mc.x, mc.y + 0.9, mc.z);
    pillar.rotation.y = i * 0.6;
    pillar.castShadow = true;
    group.add(pillar);
  }

  // Shimmering distant starlight specks framed cleanly inside fogNear and mobile sky
  const starCount = 36;
  const starGeo = new THREE.OctahedronGeometry(0.065, 0);
  const starInst = new THREE.InstancedMesh(starGeo, starMat, starCount);
  starInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(starInst);

  const stars = Array.from({ length: starCount }, (_, i) => ({
    x: -6.4 + (i % 9) * 0.68,
    y: 1.9 + (i % 5) * 0.52,
    z: -5.8 - Math.floor(i / 9) * 0.72,
    phase: i * 0.83,
    scale: 0.65 + (i % 3) * 0.3,
  }));

  const dummyPos = new THREE.Vector3();
  const dummyQuat = new THREE.Quaternion();
  const dummyScale = new THREE.Vector3();
  const dummyMat = new THREE.Matrix4();

  animators.push((dt, elapsed) => {
    outerRingPivot.rotation.y += dt * 0.22;
    innerRingPivot.rotation.y -= dt * 0.3;

    for (let i = 0; i < stars.length; i += 1) {
      const s = stars[i];
      dummyPos.set(s.x, s.y + Math.sin(elapsed * 0.7 + s.phase) * 0.12, s.z);
      dummyQuat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, elapsed * 0.9 + s.phase);
      const twinkle = s.scale * (0.45 + 0.55 * Math.sin(elapsed * 2.8 + s.phase));
      dummyScale.setScalar(Math.max(0.15, twinkle));
      dummyMat.compose(dummyPos, dummyQuat, dummyScale);
      starInst.setMatrixAt(i, dummyMat);
    }
    starInst.instanceMatrix.needsUpdate = true;
  });
}

function buildCelestialBiome(
  group: THREE.Group,
  textures: BiomeSharedTextures,
  animators: BiomeAnimator[],
): void {
  const marbleMat = makeMat({
    color: 0xf4f7f5,
    map: textures.porcelainVeinTex,
    roughness: 0.34,
    metalness: 0.04,
  });
  const jadeInlayMat = makeMat({
    color: 0x6ca895,
    roughness: 0.25,
    clearcoat: 0.65,
  }, true);
  const goldMat = makeMat({
    color: 0xd9b363,
    metalness: 0.86,
    roughness: 0.24,
    roughnessMap: textures.brushedGoldTex,
  });
  const petalMat = makeMat({
    color: 0xf7dae1,
    emissive: 0xd999a8,
    emissiveIntensity: 0.18,
    roughness: 0.32,
    side: THREE.DoubleSide,
  });

  // Twin symmetrical white-marble celestial archways framing the upper rim in camera view
  const archConfigs = [
    { x: -4.65, y: 0.0, z: -2.0, ry: 0.72 },
    { x: 1.55, y: 0.0, z: -4.8, ry: -0.18 },
  ];
  for (const ac of archConfigs) {
    const crag = createRockyCrag(1.28, 3.0, marbleMat, jadeInlayMat);
    crag.position.set(ac.x, ac.y, ac.z);
    group.add(crag);

    const arch = new THREE.Group();
    arch.position.set(ac.x, ac.y + 0.05, ac.z);
    arch.rotation.y = ac.ry;

    for (const side of [-0.72, 0.72]) {
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.42), marbleMat);
      plinth.position.set(side, 0.13, 0);
      arch.add(plinth);

      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.95, 12), marbleMat);
      col.position.set(side, 1.22, 0);
      col.castShadow = true;
      arch.add(col);

      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.14, 12), goldMat);
      collar.position.set(side, 2.22, 0);
      arch.add(collar);
    }

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.24, 0.34), marbleMat);
    lintel.position.set(0, 2.38, 0);
    lintel.castShadow = true;
    arch.add(lintel);

    const topCrest = createCurvedEavesRoof(1.18, 0.46, jadeInlayMat, goldMat);
    topCrest.position.set(0, 2.48, 0);
    arch.add(topCrest);

    group.add(arch);
  }

  // Floating pink-ivory lotus petals drifting peacefully
  const petalGeo = createLotusPetalGeometry();
  const petals: Array<{
    mesh: THREE.Mesh;
    baseX: number;
    y: number;
    baseZ: number;
    phase: number;
    speed: number;
  }> = [];

  for (let i = 0; i < 20; i += 1) {
    const m = new THREE.Mesh(petalGeo, petalMat);
    m.scale.setScalar(0.32 + (i % 3) * 0.1);
    const arcAngle = -2.95 + (i / 19) * 1.7;
    const rad = 4.9 + (i % 4) * 0.3;
    const px = Math.cos(arcAngle) * rad;
    const py = 0.4 + (i % 4) * 0.95;
    const pz = Math.sin(arcAngle) * rad;
    m.position.set(px, py, pz);
    group.add(m);
    petals.push({ mesh: m, baseX: px, y: py, baseZ: pz, phase: i * 0.81, speed: 0.24 + (i % 3) * 0.08 });
  }

  animators.push((dt, elapsed) => {
    for (const p of petals) {
      p.y -= p.speed * dt;
      if (p.y < -0.8) p.y = 4.6;
      p.mesh.position.set(
        p.baseX + Math.sin(elapsed * 0.75 + p.phase) * 0.7,
        p.y,
        p.baseZ + Math.cos(elapsed * 0.6 + p.phase) * 0.55,
      );
      p.mesh.rotation.set(elapsed * 0.9 + p.phase, elapsed * 0.7, Math.sin(elapsed + p.phase) * 0.6);
    }
  });
}

function buildPrismaticBiome(
  group: THREE.Group,
  textures: BiomeSharedTextures,
  animators: BiomeAnimator[],
): void {
  const ivoryMat = makeMat({
    color: 0xf7f4eb,
    map: textures.porcelainVeinTex,
    roughness: 0.32,
    metalness: 0.05,
  });
  const goldCrownMat = makeMat({
    color: 0xe6c166,
    metalness: 0.88,
    roughness: 0.2,
    roughnessMap: textures.brushedGoldTex,
    emissive: 0x6b4f15,
    emissiveIntensity: 0.35,
  });
  const pearlOrbMat = makeMat(
    {
      color: 0xfff8ea,
      emissive: 0xf0d692,
      emissiveIntensity: 0.75,
      roughness: 0.12,
      clearcoat: 0.95,
    },
    true,
  );
  const lotusMat = makeMat({
    color: 0xf8e5db,
    emissive: 0xc59b52,
    emissiveIntensity: 0.14,
    roughness: 0.28,
  });

  // Sculpted blooming golden-ivory lotus pedestal rim around base of altar
  const petalGeo = createLotusPetalGeometry();
  const petalCount = 12;
  for (let i = 0; i < petalCount; i += 1) {
    const a = (i / petalCount) * Math.PI * 2;
    const petalPivot = new THREE.Group();
    petalPivot.position.set(Math.cos(a) * 4.95, -0.45, Math.sin(a) * 4.95);
    petalPivot.rotation.y = -a + Math.PI / 2;

    const outerPetal = new THREE.Mesh(petalGeo, lotusMat);
    outerPetal.scale.set(2.0, 1.75, 1.4);
    outerPetal.rotation.x = 1.05;
    petalPivot.add(outerPetal);

    const goldRimPetal = new THREE.Mesh(petalGeo, goldCrownMat);
    goldRimPetal.scale.set(1.4, 1.3, 1.05);
    goldRimPetal.rotation.x = 0.78;
    goldRimPetal.position.y = 0.08;
    petalPivot.add(goldRimPetal);

    group.add(petalPivot);
  }

  // Grand triple-ring glowing Celestial Astrolabe Crown hovering behind the altar
  const crownRoot = new THREE.Group();
  crownRoot.position.set(-3.6, 3.05, -5.6);

  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.055, 12, 48), goldCrownMat);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.048, 12, 42), goldCrownMat);
  const ring3 = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.042, 10, 36), ivoryMat);
  const coreOrb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 20), pearlOrbMat);
  crownRoot.add(ring1, ring2, ring3, coreOrb);
  group.add(crownRoot);

  // Subtle pearlescent aurora ribbons inside fogNear & upper-center sky
  const auroraColors = [0x9fe3c8, 0xf2d99b, 0xcab2eb];
  const auroraRibbons: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number; baseY: number }> = [];
  for (let i = 0; i < 3; i += 1) {
    const geo = new THREE.PlaneGeometry(6.2, 1.05, 18, 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v += 1) {
      const px = pos.getX(v);
      pos.setZ(v, Math.sin(px * 0.55 + i) * 0.45);
      pos.setY(v, pos.getY(v) + Math.cos(px * 0.4 + i) * 0.18);
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshBasicMaterial({
      color: auroraColors[i],
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    const baseY = 3.25 + i * 0.42;
    mesh.position.set(-5.6 + i * 1.1, baseY, -6.8 - i * 0.6);
    mesh.rotation.y = 0.52 - i * 0.1;
    group.add(mesh);
    auroraRibbons.push({ mesh, mat, phase: i * 1.4, baseY });
  }

  animators.push((dt, elapsed) => {
    crownRoot.position.y = 3.05 + Math.sin(elapsed * 1.2) * 0.15;
    ring1.rotation.x += dt * 0.42;
    ring1.rotation.y += dt * 0.25;
    ring2.rotation.y -= dt * 0.55;
    ring2.rotation.z += dt * 0.32;
    ring3.rotation.x -= dt * 0.68;
    ring3.rotation.z -= dt * 0.4;

    for (const ar of auroraRibbons) {
      ar.mesh.position.y = ar.baseY + Math.sin(elapsed * 0.65 + ar.phase) * 0.25;
      ar.mat.opacity = 0.18 + Math.sin(elapsed * 0.9 + ar.phase) * 0.06;
    }
  });
}

/**
 * Populate `biomeGroup` with one of the 8 progressively grander Xianxia floating-island biomes.
 * All geometries and materials created here belong exclusively to `biomeGroup` and are disposed
 * cleanly whenever `setTheme()` switches biomes or on `destroy()`.
 */
export function populateBiomeGroup(
  themeId: ThemeId,
  biomeGroup: THREE.Group,
  textures: BiomeSharedTextures,
  animators: BiomeAnimator[],
): void {
  switch (themeId) {
    case 'jade':
      buildJadeBiome(biomeGroup, textures, animators);
      break;
    case 'azure':
      buildAzureBiome(biomeGroup, textures, animators);
      break;
    case 'gold':
      buildGoldBiome(biomeGroup, textures, animators);
      break;
    case 'violet':
      buildVioletBiome(biomeGroup, textures, animators);
      break;
    case 'crimson':
      buildCrimsonBiome(biomeGroup, textures, animators);
      break;
    case 'indigo':
      buildIndigoBiome(biomeGroup, textures, animators);
      break;
    case 'celestial':
      buildCelestialBiome(biomeGroup, textures, animators);
      break;
    case 'prismatic':
      buildPrismaticBiome(biomeGroup, textures, animators);
      break;
  }
}

/**
 * Construct the procedural 3D sculpted Spirit Guardian (Tâm Ma Yêu Thú) in obsidian-ink
 * and violet-mist materials matching the Celadon Porcelain studio aesthetic.
 */
export function createSpiritGuardianRig(
  textures: BiomeSharedTextures,
): SpiritGuardianRig {
  const materials: SpiritGuardianMaterialEntry[] = [];
  const trackMat = <T extends THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial>(
    mat: T,
  ): T => {
    materials.push({
      material: mat,
      baseOpacity: mat.opacity,
      baseEmissive: mat.emissive.clone(),
      baseEmissiveIntensity: mat.emissiveIntensity,
    });
    return mat;
  };

  const obsidianMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x261f30,
      map: textures.porcelainVeinTex,
      roughness: 0.36,
      metalness: 0.18,
      clearcoat: 0.52,
      emissive: 0x201330,
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 1,
    }),
  );

  const mistMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8260a6,
      roughness: 0.34,
      metalness: 0.08,
      emissive: 0x523175,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.82,
    }),
  );

  const eyeAmberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf7ca62,
      emissive: 0xeb9b2d,
      emissiveIntensity: 1.45,
      roughness: 0.18,
      transparent: true,
      opacity: 1,
    }),
  );

  const hornGoldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc29958,
      metalness: 0.78,
      roughness: 0.28,
      emissive: 0x3b2a0e,
      emissiveIntensity: 0.18,
      transparent: true,
      opacity: 1,
    }),
  );

  const root = new THREE.Group();
  root.visible = false;

  const bodyPivot = new THREE.Group();
  bodyPivot.rotation.y = -0.52;
  root.add(bodyPivot);

  // Arched obsidian beast torso & proud chest
  const chest = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5, 1), obsidianMat);
  chest.scale.set(0.95, 1.15, 1.15);
  chest.position.set(0, 0.12, 0.15);
  chest.castShadow = true;
  bodyPivot.add(chest);

  const haunch = new THREE.Mesh(new THREE.DodecahedronGeometry(0.4, 1), obsidianMat);
  haunch.scale.set(0.88, 0.95, 1.18);
  haunch.position.set(0, -0.22, -0.38);
  bodyPivot.add(haunch);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 0.56, 8), obsidianMat);
  neck.position.set(0, 0.56, 0.34);
  neck.rotation.x = 0.28;
  bodyPivot.add(neck);

  // Sculpted Dragon-Qilin Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.88, 0.52);
  headGroup.rotation.x = 0.14;
  bodyPivot.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 1), obsidianMat);
  cranium.scale.set(0.94, 0.9, 1.15);
  headGroup.add(cranium);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.34), obsidianMat);
  snout.position.set(0, -0.05, 0.28);
  headGroup.add(snout);

  const browCrest = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 4), hornGoldMat);
  browCrest.position.set(0, 0.26, 0.18);
  browCrest.rotation.x = -0.35;
  headGroup.add(browCrest);

  // Twin swept-back antlers & glowing amber eyes
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), eyeAmberMat);
    eye.position.set(side * 0.2, 0.06, 0.22);
    eye.scale.set(0.9, 0.65, 1.2);
    headGroup.add(eye);

    const hornLower = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.48, 6), obsidianMat);
    hornLower.position.set(side * 0.2, 0.36, -0.06);
    hornLower.rotation.set(-0.55, 0, -side * 0.36);
    headGroup.add(hornLower);

    const hornTip = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.28, 6), hornGoldMat);
    hornTip.position.set(side * 0.34, 0.62, -0.26);
    hornTip.rotation.set(-0.78, 0, -side * 0.42);
    headGroup.add(hornTip);
  }

  // Flowing violet-mist mane ridges along neck & spine
  const maneGeo = new THREE.ConeGeometry(0.16, 0.46, 5);
  for (let i = 0; i < 5; i += 1) {
    const mane = new THREE.Mesh(maneGeo, mistMat);
    mane.position.set(0, 0.88 - i * 0.24, 0.22 - i * 0.18);
    mane.rotation.x = -1.05;
    mane.scale.setScalar(1.05 - i * 0.08);
    bodyPivot.add(mane);
  }

  // Sculpted clawed forelimbs
  for (const side of [-1, 1]) {
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.065, 0.46, 6), obsidianMat);
    limb.position.set(side * 0.32, -0.18, 0.32);
    limb.rotation.set(0.45, 0, side * 0.18);
    bodyPivot.add(limb);

    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.18, 4), hornGoldMat);
    claw.position.set(side * 0.36, -0.36, 0.44);
    claw.rotation.x = 1.1;
    bodyPivot.add(claw);
  }

  // Curling smoky tail wisps
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, -0.22, -0.68);
  bodyPivot.add(tailGroup);

  const tailCoil = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.075, 8, 20, Math.PI * 1.45), mistMat);
  tailCoil.rotation.y = Math.PI / 2;
  tailCoil.position.set(0, 0.15, -0.18);
  tailGroup.add(tailCoil);

  const tailTip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 6), mistMat);
  tailTip.position.set(0, 0.46, -0.38);
  tailTip.rotation.x = -0.5;
  tailGroup.add(tailTip);

  // Orbiting dark-mist seal ring around the Spirit Guardian
  const orbitRing = new THREE.Group();
  orbitRing.rotation.set(0.42, 0.2, 0.15);
  const sealTorus = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.032, 8, 36), mistMat);
  orbitRing.add(sealTorus);

  const shardGeo = new THREE.OctahedronGeometry(0.075, 0);
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const shard = new THREE.Mesh(shardGeo, i % 2 === 0 ? eyeAmberMat : obsidianMat);
    shard.position.set(Math.cos(a) * 0.98, Math.sin(a) * 0.98, 0);
    orbitRing.add(shard);
  }
  root.add(orbitRing);

  return {
    root,
    bodyPivot,
    orbitRing,
    tailGroup,
    materials,
  };
}

/**
 * Create a luminous Jade-and-Gold Xianxia Flying Sword (Phi Kiếm) pointing along +Y.
 */
export function createFlyingSwordGroup(
  bladeMat: THREE.Material,
  goldMat: THREE.Material,
  auraMat: THREE.Material,
): THREE.Group {
  const sword = new THREE.Group();

  // Double-edged faceted celadon-jade blade pointing along +Y
  const blade = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.78, 4), bladeMat);
  blade.scale.set(1.1, 1, 0.36);
  blade.position.y = 0.22;
  sword.add(blade);

  // Additive luminous aura sheath
  const aura = new THREE.Mesh(new THREE.ConeGeometry(0.125, 0.86, 4), auraMat);
  aura.scale.set(1.15, 1, 0.42);
  aura.position.y = 0.22;
  sword.add(aura);

  // Winged brushed-gold crossguard
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.048, 0.07), goldMat);
  guard.position.y = -0.15;
  sword.add(guard);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.18, 8), goldMat);
  grip.position.y = -0.26;
  sword.add(grip);

  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), goldMat);
  pommel.position.y = -0.36;
  sword.add(pommel);

  return sword;
}

/** Create beveled Lightning Rune Crest geometry for Chain Lightning tiles. */
export function createLightningCrestGeometry(): THREE.BufferGeometry {
  const bolt = new THREE.Shape();
  bolt.moveTo(0.03, 0.13);
  bolt.lineTo(-0.07, 0.01);
  bolt.lineTo(-0.005, 0.01);
  bolt.lineTo(-0.045, -0.13);
  bolt.lineTo(0.07, -0.005);
  bolt.lineTo(0.008, -0.005);
  bolt.closePath();

  const geo = new THREE.ExtrudeGeometry(bolt, {
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.007,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}
