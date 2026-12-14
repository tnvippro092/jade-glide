import * as THREE from 'three';
import type { ThemeId } from './types';

export type BiomeAnimator = (dt: number, elapsedSec: number) => void;

export interface BiomeSharedTextures {
  porcelainVeinTex: THREE.Texture | null;
  brushedGoldTex: THREE.Texture | null;
  cliffRockTex?: THREE.Texture | null;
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

  // Sculpted upper terraced cliff plateau (multi-tier karst overhang)
  const upperBandGeo = new THREE.CylinderGeometry(radius * 1.02, radius * 0.84, height * 0.24, 9);
  const upperBand = new THREE.Mesh(upperBandGeo, rockMat);
  upperBand.position.y = -height * 0.12;
  upperBand.rotation.y = 0.28;
  upperBand.castShadow = true;
  upperBand.receiveShadow = true;
  g.add(upperBand);

  // Mid recessed stratified rock ledge
  const midBandGeo = new THREE.CylinderGeometry(radius * 0.82, radius * 0.56, height * 0.34, 8);
  const midBand = new THREE.Mesh(midBandGeo, rockMat);
  midBand.position.set(radius * 0.04, -height * 0.4, -radius * 0.03);
  midBand.rotation.y = 0.72;
  midBand.castShadow = true;
  midBand.receiveShadow = true;
  g.add(midBand);

  // Tapered fluted floating rock under-spire
  const taperGeo = new THREE.ConeGeometry(radius * 0.58, height * 0.74, 7);
  taperGeo.rotateX(Math.PI);
  const taper = new THREE.Mesh(taperGeo, rockMat);
  taper.position.y = -height * 0.86;
  taper.rotation.y = 0.42;
  g.add(taper);

  // Asymmetric sculpted cliff buttress spurs & hanging stalactite shards
  const spurGeo = new THREE.ConeGeometry(radius * 0.34, height * 0.56, 6);
  spurGeo.rotateX(Math.PI);
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2 + 0.55;
    const spur = new THREE.Mesh(spurGeo, rockMat);
    spur.position.set(
      Math.cos(a) * radius * 0.58,
      -height * (0.44 + (i % 2) * 0.14),
      Math.sin(a) * radius * 0.58,
    );
    spur.scale.set(0.85 + (i % 2) * 0.25, 0.78 + i * 0.16, 0.85);
    spur.rotation.y = a;
    g.add(spur);
  }

  // Secondary stepped rock shelf protruding slightly on one side
  const shelfGeo = new THREE.CylinderGeometry(radius * 0.48, radius * 0.32, height * 0.26, 7);
  const shelf = new THREE.Mesh(shelfGeo, rockMat);
  shelf.position.set(radius * 0.56, -height * 0.24, radius * 0.24);
  shelf.receiveShadow = true;
  g.add(shelf);

  if (mossMat) {
    // Lush two-tier mossy jade top cap with soft terraced contour
    const capGeo = new THREE.CylinderGeometry(radius * 0.98, radius * 1.06, 0.15, 9);
    const cap = new THREE.Mesh(capGeo, mossMat);
    cap.position.y = 0.05;
    cap.rotation.y = 0.28;
    cap.receiveShadow = true;
    g.add(cap);

    const innerMoundGeo = new THREE.CylinderGeometry(radius * 0.74, radius * 0.86, 0.12, 9);
    const innerMound = new THREE.Mesh(innerMoundGeo, mossMat);
    innerMound.position.set(-radius * 0.06, 0.15, -radius * 0.04);
    innerMound.receiveShadow = true;
    g.add(innerMound);

    const shelfCapGeo = new THREE.CylinderGeometry(radius * 0.45, radius * 0.5, 0.09, 7);
    const shelfCap = new THREE.Mesh(shelfCapGeo, mossMat);
    shelfCap.position.set(radius * 0.56, -height * 0.1, radius * 0.24);
    shelfCap.receiveShadow = true;
    g.add(shelfCap);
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

  // Wide flared upturned lower eaves skirt
  const flareRim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.86, radius * 1.08, height * 0.24, 8),
    roofMat,
  );
  flareRim.position.y = height * 0.12;
  flareRim.rotation.y = Math.PI / 8;
  flareRim.castShadow = true;
  g.add(flareRim);

  // Mid sweeping concave roof slope
  const lowerSkirt = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.48, radius * 0.88, height * 0.42, 8),
    roofMat,
  );
  lowerSkirt.position.y = height * 0.42;
  lowerSkirt.rotation.y = Math.PI / 8;
  lowerSkirt.castShadow = true;
  g.add(lowerSkirt);

  // Steep upper pagoda crown cone
  const upperCone = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.52, height * 0.58, 8), roofMat);
  upperCone.position.y = height * 0.82;
  upperCone.rotation.y = Math.PI / 8;
  upperCone.castShadow = true;
  g.add(upperCone);

  // Gilded ridge trim collar & upturned corner accents
  const goldTrim = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.96, radius * 0.025, 6, 8),
    goldMat,
  );
  goldTrim.rotation.x = Math.PI / 2;
  goldTrim.rotation.z = Math.PI / 8;
  goldTrim.position.y = height * 0.04;
  g.add(goldTrim);

  // Sculpted golden lotus finial spire
  const finialBase = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.09, radius * 0.14, height * 0.16, 8), goldMat);
  finialBase.position.y = height * 1.1;
  g.add(finialBase);

  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(radius * 0.11, 0), goldMat);
  finial.position.y = height * 1.24;
  finial.scale.set(0.75, 1.65, 0.75);
  g.add(finial);
  return g;
}

function createPagoda(
  stoneMat: THREE.Material,
  wallMat: THREE.Material,
  roofMat: THREE.Material,
  goldMat: THREE.Material,
  scale = 1,
  lanternGlowMat?: THREE.Material,
): THREE.Group {
  const pagoda = new THREE.Group();
  pagoda.scale.setScalar(scale);

  const glowMat =
    lanternGlowMat ??
    makeMat({
      color: 0xffebb0,
      emissive: 0xffb845,
      emissiveIntensity: 1.45,
      roughness: 0.2,
    });

  // Stepped carved octagonal stone plinth + golden terrace trim
  const lowerPlinth = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.16, 0.22, 8), stoneMat);
  lowerPlinth.position.y = 0.11;
  lowerPlinth.rotation.y = Math.PI / 8;
  lowerPlinth.castShadow = true;
  lowerPlinth.receiveShadow = true;
  pagoda.add(lowerPlinth);

  const upperPlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.96, 0.18, 8), stoneMat);
  upperPlinth.position.y = 0.30;
  upperPlinth.rotation.y = Math.PI / 8;
  upperPlinth.castShadow = true;
  upperPlinth.receiveShadow = true;
  pagoda.add(upperPlinth);

  // First floor: glowing golden inner lantern core surrounded by 8 slender pillars
  const firstCore = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.72, 8), glowMat);
  firstCore.position.y = 0.76;
  firstCore.rotation.y = Math.PI / 8;
  pagoda.add(firstCore);

  const pillarGeo1 = new THREE.CylinderGeometry(0.048, 0.056, 0.76, 6);
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const pillar = new THREE.Mesh(pillarGeo1, wallMat);
    pillar.position.set(Math.cos(a) * 0.68, 0.76, Math.sin(a) * 0.68);
    pillar.castShadow = true;
    pagoda.add(pillar);
  }

  const firstRoof = createCurvedEavesRoof(1.22, 0.54, roofMat, goldMat);
  firstRoof.position.y = 1.12;
  pagoda.add(firstRoof);

  // Second floor: elevated warm glowing sanctuary chamber + 6 pillars
  const secondCore = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.54, 8), glowMat);
  secondCore.position.y = 1.72;
  secondCore.rotation.y = Math.PI / 8;
  pagoda.add(secondCore);

  const pillarGeo2 = new THREE.CylinderGeometry(0.038, 0.044, 0.56, 6);
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const pillar = new THREE.Mesh(pillarGeo2, wallMat);
    pillar.position.set(Math.cos(a) * 0.50, 1.72, Math.sin(a) * 0.50);
    pillar.castShadow = true;
    pagoda.add(pillar);
  }

  const secondRoof = createCurvedEavesRoof(0.94, 0.56, roofMat, goldMat);
  secondRoof.position.y = 1.98;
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

function createCurvedBambooStalk(
  culmGeo: THREE.BufferGeometry,
  ringGeo: THREE.BufferGeometry,
  leafGeo: THREE.BufferGeometry,
  bambooMat: THREE.Material,
  nodeMat: THREE.Material,
  leafMat: THREE.Material,
  leafMatLight: THREE.Material,
  segCount: number,
  leanAngle: number,
  leanStep: number,
): THREE.Group {
  const stalkPivot = new THREE.Group();
  let curX = 0;
  let curY = 0;
  let curZ = 0;
  const dirX = Math.cos(leanAngle);
  const dirZ = Math.sin(leanAngle);

  for (let seg = 0; seg < segCount; seg += 1) {
    const segScale = Math.pow(0.87, seg);
    const segH = 0.66 * Math.pow(0.95, seg);
    const tilt = leanStep * (seg + 0.5);

    const segGroup = new THREE.Group();
    segGroup.position.set(curX, curY, curZ);
    segGroup.rotation.set(dirZ * tilt, 0, -dirX * tilt);

    const culm = new THREE.Mesh(culmGeo, bambooMat);
    culm.scale.set(segScale, segH / 0.72, segScale);
    culm.position.y = segH * 0.5;
    culm.castShadow = true;
    segGroup.add(culm);

    const node = new THREE.Mesh(ringGeo, nodeMat);
    node.scale.setScalar(segScale * 1.05);
    node.position.y = segH;
    segGroup.add(node);

    // Lush layered foliage fan clusters on upper culm nodes
    if (seg >= 1) {
      const clusterCount = seg >= segCount - 2 ? 5 : 3;
      const matChoice = seg % 2 === 0 ? leafMat : leafMatLight;
      for (let lf = 0; lf < clusterCount; lf += 1) {
        const fanAngle = (lf / clusterCount) * Math.PI * 2 + seg * 1.1;
        const leaf = new THREE.Mesh(leafGeo, matChoice);
        const reach = (0.14 + (lf % 2) * 0.08) * segScale;
        leaf.position.set(
          Math.cos(fanAngle) * reach,
          segH * (0.72 + (lf % 2) * 0.24),
          Math.sin(fanAngle) * reach,
        );
        leaf.rotation.set(0.62 + (lf % 3) * 0.14, fanAngle + 0.4, 0.85 - (lf % 2) * 0.25);
        const ls = (1.35 + (seg >= segCount - 1 ? 0.35 : 0)) * segScale;
        leaf.scale.set(ls * 1.05, ls * 1.35, ls);
        segGroup.add(leaf);
      }
    }

    stalkPivot.add(segGroup);

    // Advance tip along curved arc
    curX += dirX * Math.sin(tilt) * segH;
    curY += Math.cos(tilt) * segH;
    curZ += dirZ * Math.sin(tilt) * segH;
  }

  return stalkPivot;
}

function createWaterfallRibbon(
  width: number,
  height: number,
  waterMat: THREE.Material,
  foamMat: THREE.Material,
  mistMat: THREE.Material,
): { group: THREE.Group; foam: THREE.Mesh; coreStreak: THREE.Mesh } {
  const group = new THREE.Group();

  const ribbonGeo = new THREE.PlaneGeometry(width, height, 3, 12);
  const pos = ribbonGeo.attributes.position as THREE.BufferAttribute;
  for (let v = 0; v < pos.count; v += 1) {
    const py = pos.getY(v);
    const norm = (height * 0.5 - py) / height;
    // Graceful outward parabolic waterfall arc from cliff lip
    pos.setZ(v, Math.sin(norm * Math.PI * 0.55) * 0.52);
  }
  ribbonGeo.computeVertexNormals();

  const mainSheet = new THREE.Mesh(ribbonGeo, waterMat);
  mainSheet.position.y = -height * 0.48;
  group.add(mainSheet);

  // Bright aqua inner foam streak for luminous liquid contrast
  const coreStreak = new THREE.Mesh(ribbonGeo, foamMat);
  coreStreak.position.set(0, -height * 0.48, 0.03);
  coreStreak.scale.set(0.46, 0.98, 1);
  group.add(coreStreak);

  // Swirling turquoise-white mist pool ring at the base of the cascade
  const foam = new THREE.Mesh(
    new THREE.CylinderGeometry(width * 0.72, width * 1.22, 0.2, 12),
    mistMat,
  );
  foam.position.set(0, -height + 0.08, 0.48);
  group.add(foam);

  return { group, foam, coreStreak };
}

function buildJadeBiome(
  group: THREE.Group,
  textures: BiomeSharedTextures,
  animators: BiomeAnimator[],
): void {
  const rockTex = textures.cliffRockTex ?? textures.porcelainVeinTex;
  const rockMat = makeMat({
    color: 0x8ea69c,
    map: rockTex,
    roughness: 0.84,
    metalness: 0.03,
    flatShading: true,
  });
  const mossMat = makeMat({ color: 0x5c9a7c, roughness: 0.74, metalness: 0.02 });
  const bambooMat = makeMat({ color: 0x458c6d, roughness: 0.34, metalness: 0.05 });
  const nodeMat = makeMat({ color: 0x9ec9b0, roughness: 0.4, metalness: 0.08 });
  const leafMat = makeMat({
    color: 0x5ba882,
    roughness: 0.42,
    side: THREE.DoubleSide,
  });
  const leafMatLight = makeMat({
    color: 0x88cba5,
    roughness: 0.38,
    side: THREE.DoubleSide,
  });
  const flakeMat = makeMat({
    color: 0xc2ead2,
    roughness: 0.35,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });

  // Sculpted inner flanking bamboo ledges framing mobile & desktop
  const ledges = [
    { x: -4.85, y: -0.35, z: -1.65, r: 1.22, h: 2.8, stalks: 4 },
    { x: -3.0, y: -0.1, z: -4.65, r: 1.28, h: 2.6, stalks: 4 },
    { x: 2.35, y: -0.35, z: -4.85, r: 1.2, h: 2.7, stalks: 4 },
  ];

  const leafShape = createLeafShape();
  const leafGeo = new THREE.ShapeGeometry(leafShape, 4);
  const culmGeo = new THREE.CylinderGeometry(0.058, 0.072, 0.72, 7);
  const ringGeo = new THREE.TorusGeometry(0.068, 0.013, 5, 10);
  ringGeo.rotateX(Math.PI / 2);

  const swayingStalks: Array<{ pivot: THREE.Group; phase: number; amp: number }> = [];

  for (let l = 0; l < ledges.length; l += 1) {
    const cfg = ledges[l];
    const crag = createRockyCrag(cfg.r, cfg.h, rockMat, mossMat);
    crag.position.set(cfg.x, cfg.y, cfg.z);
    group.add(crag);

    for (let s = 0; s < cfg.stalks; s += 1) {
      const angle = (s / cfg.stalks) * Math.PI * 2 + l * 1.1;
      const offsetR = 0.24 + (s % 2) * 0.42;
      const stalkPivot = createCurvedBambooStalk(
        culmGeo,
        ringGeo,
        leafGeo,
        bambooMat,
        nodeMat,
        leafMat,
        leafMatLight,
        4 + (s % 3),
        angle + 0.3,
        0.065 + (s % 2) * 0.025,
      );
      stalkPivot.position.set(
        cfg.x + Math.cos(angle) * offsetR,
        cfg.y + 0.14,
        cfg.z + Math.sin(angle) * offsetR,
      );
      group.add(stalkPivot);
      swayingStalks.push({ pivot: stalkPivot, phase: l * 1.4 + s * 0.85, amp: 0.042 + (s % 2) * 0.02 });
    }
  }

  // Drifting pale-jade leaf flakes sweeping gently across the widescreen breeze
  const flakeData: Array<{
    mesh: THREE.Mesh;
    baseX: number;
    y: number;
    baseZ: number;
    phase: number;
    speed: number;
  }> = [];
  for (let i = 0; i < 20; i += 1) {
    const m = new THREE.Mesh(leafGeo, flakeMat);
    m.scale.setScalar(0.85 + (i % 3) * 0.28);
    const arcAngle = -3.05 + (i / 19) * 2.95;
    const rad = 5.2 + (i % 4) * 0.65;
    const fx = Math.cos(arcAngle) * rad;
    const fy = 0.6 + (i % 5) * 0.72;
    const fz = Math.sin(arcAngle) * rad * 0.72;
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

interface VistaPalette {
  rockHex: number;
  mossHex: number;
  roofHex: number;
  pillarHex: number;
  stoneHex: number;
  lanternGlowHex: number;
  bambooHex: number;
  leafHex: number;
  leafLightHex: number;
  waterHex: number;
  waterEmissiveHex: number;
  mountainNearHex: number;
  mountainMidHex: number;
  mountainFarHex: number;
  mistRibbonHex: number;
}

const VISTA_PALETTES: Record<ThemeId, VistaPalette> = {
  jade: {
    rockHex: 0x7d968d,
    mossHex: 0x4e8f72,
    roofHex: 0x245e52,
    pillarHex: 0x9b4034,
    stoneHex: 0xd8e2dc,
    lanternGlowHex: 0xffc65c,
    bambooHex: 0x3f8465,
    leafHex: 0x529e78,
    leafLightHex: 0x82c79f,
    waterHex: 0x62e5db,
    waterEmissiveHex: 0x26b5ad,
    mountainNearHex: 0x4c7c77,
    mountainMidHex: 0x6c9d96,
    mountainFarHex: 0x92bfb8,
    mistRibbonHex: 0xdff2ec,
  },
  azure: {
    rockHex: 0x6d8aa0,
    mossHex: 0x4c8a88,
    roofHex: 0x2e5b82,
    pillarHex: 0xdce6ee,
    stoneHex: 0xd2dfe8,
    lanternGlowHex: 0xffd070,
    bambooHex: 0x458080,
    leafHex: 0x5b9ca3,
    leafLightHex: 0x8ac4cc,
    waterHex: 0x7ae3ff,
    waterEmissiveHex: 0x35a8d4,
    mountainNearHex: 0x3e6b8f,
    mountainMidHex: 0x5f8fb5,
    mountainFarHex: 0x89b4d4,
    mistRibbonHex: 0xe3f3fc,
  },
  gold: {
    rockHex: 0xa89678,
    mossHex: 0x6c9462,
    roofHex: 0xc29238,
    pillarHex: 0x9e3a2c,
    stoneHex: 0xeee4d2,
    lanternGlowHex: 0xffd86b,
    bambooHex: 0x5d8d58,
    leafHex: 0x7aa865,
    leafLightHex: 0xb2cc7c,
    waterHex: 0x7ce3d4,
    waterEmissiveHex: 0x38b5a6,
    mountainNearHex: 0x756c72,
    mountainMidHex: 0x9c8b7f,
    mountainFarHex: 0xc9b095,
    mistRibbonHex: 0xf7e8ce,
  },
  violet: {
    rockHex: 0x716385,
    mossHex: 0x5f8084,
    roofHex: 0x5a3e78,
    pillarHex: 0xebe2f4,
    stoneHex: 0xdcd2e8,
    lanternGlowHex: 0xffcf88,
    bambooHex: 0x51787e,
    leafHex: 0x6f969e,
    leafLightHex: 0xa5b9cf,
    waterHex: 0x8ad8f0,
    waterEmissiveHex: 0x589ec9,
    mountainNearHex: 0x514070,
    mountainMidHex: 0x755f96,
    mountainFarHex: 0x9e89ba,
    mistRibbonHex: 0xebdff7,
  },
  crimson: {
    rockHex: 0x594848,
    mossHex: 0x6e7858,
    roofHex: 0x8c2e2b,
    pillarHex: 0x452626,
    stoneHex: 0xd8cac4,
    lanternGlowHex: 0xffb347,
    bambooHex: 0x587250,
    leafHex: 0x995a46,
    leafLightHex: 0xc97b55,
    waterHex: 0x7cd8d0,
    waterEmissiveHex: 0x3ca39c,
    mountainNearHex: 0x663e45,
    mountainMidHex: 0x8f5b5a,
    mountainFarHex: 0xbd887b,
    mistRibbonHex: 0xf5ddd2,
  },
  indigo: {
    rockHex: 0x5a658c,
    mossHex: 0x44787a,
    roofHex: 0x2c3c6e,
    pillarHex: 0xd8dff0,
    stoneHex: 0xcdd6e8,
    lanternGlowHex: 0xffd778,
    bambooHex: 0x3f6e78,
    leafHex: 0x558c98,
    leafLightHex: 0x85b6c4,
    waterHex: 0x70d8f0,
    waterEmissiveHex: 0x339bc4,
    mountainNearHex: 0x2e3c6b,
    mountainMidHex: 0x4b5d91,
    mountainFarHex: 0x7588b8,
    mistRibbonHex: 0xd8e2f5,
  },
  celestial: {
    rockHex: 0x92a8a4,
    mossHex: 0x62a08c,
    roofHex: 0x3e7e78,
    pillarHex: 0xf4f7f5,
    stoneHex: 0xedf2ef,
    lanternGlowHex: 0xffe08a,
    bambooHex: 0x529480,
    leafHex: 0x6cb09a,
    leafLightHex: 0x9ed4c0,
    waterHex: 0x7eeae0,
    waterEmissiveHex: 0x3cc4b8,
    mountainNearHex: 0x598585,
    mountainMidHex: 0x7ea8a6,
    mountainFarHex: 0xa8ccc8,
    mistRibbonHex: 0xeef7f4,
  },
  prismatic: {
    rockHex: 0x889b96,
    mossHex: 0x57987e,
    roofHex: 0x2d6d68,
    pillarHex: 0xf5efe2,
    stoneHex: 0xeee9dc,
    lanternGlowHex: 0xffda70,
    bambooHex: 0x4a8e72,
    leafHex: 0x62aa8a,
    leafLightHex: 0x9cd4b2,
    waterHex: 0x75e8de,
    waterEmissiveHex: 0x35bfb5,
    mountainNearHex: 0x4a7682,
    mountainMidHex: 0x74989a,
    mountainFarHex: 0xa7bfb8,
    mistRibbonHex: 0xf2eee0,
  },
};

/**
 * Add full 16:9 widescreen Xianxia vistas to every Realm biome:
 * - 3 atmospheric distant karst mountain ranges sweeping across x = -26..+26, z = -24..-12
 * - Sculpted left & right floating sanctuary cliffs (x ~ ±6.6..±8.8) with terraced undersides,
 *   mossy jade caps, authored multi-tier Pagoda Pavilions with warm golden lantern cores,
 *   curved bamboo groves with layered foliage clusters, and glowing turquoise waterfall ribbons.
 */
function buildWidescreenSanctuaryVista(
  themeId: ThemeId,
  group: THREE.Group,
  textures: BiomeSharedTextures,
  animators: BiomeAnimator[],
): void {
  const pal = VISTA_PALETTES[themeId] ?? VISTA_PALETTES.jade;
  const rockTex = textures.cliffRockTex ?? textures.porcelainVeinTex;

  const rockMat = makeMat({
    color: pal.rockHex,
    map: rockTex,
    roughness: 0.85,
    metalness: 0.03,
    flatShading: true,
  });
  const mossMat = makeMat({
    color: pal.mossHex,
    roughness: 0.74,
    metalness: 0.02,
  });
  const stoneMat = makeMat({
    color: pal.stoneHex,
    map: textures.porcelainVeinTex,
    roughness: 0.56,
    metalness: 0.05,
  });
  const pillarMat = makeMat({
    color: pal.pillarHex,
    roughness: 0.36,
    metalness: 0.14,
  });
  const roofMat = makeMat({
    color: pal.roofHex,
    roughness: 0.34,
    metalness: 0.22,
  });
  const goldMat = makeMat({
    color: 0xe0b960,
    metalness: 0.88,
    roughness: 0.22,
    roughnessMap: textures.brushedGoldTex,
    emissive: 0x3a2808,
    emissiveIntensity: 0.12,
  });
  const lanternGlowMat = makeMat({
    color: 0xfff0c4,
    emissive: pal.lanternGlowHex,
    emissiveIntensity: 1.45,
    roughness: 0.18,
  });
  const bambooMat = makeMat({ color: pal.bambooHex, roughness: 0.34, metalness: 0.04 });
  const nodeMat = makeMat({ color: 0xaad1ba, roughness: 0.4, metalness: 0.06 });
  const leafMat = makeMat({ color: pal.leafHex, roughness: 0.42, side: THREE.DoubleSide });
  const leafMatLight = makeMat({ color: pal.leafLightHex, roughness: 0.38, side: THREE.DoubleSide });

  const waterMat = makeMat({
    color: pal.waterHex,
    emissive: pal.waterEmissiveHex,
    emissiveIntensity: 0.52,
    roughness: 0.12,
    transparent: true,
    opacity: 0.74,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xdffef9,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mistMat = makeMat({
    color: pal.mistRibbonHex,
    roughness: 0.92,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });

  // 1. Distant 3-tier Karst Mountain Silhouettes (x = -26..+26, z = -24..-12)
  // Wrapped at origin (0,0,0) so scene hierarchy stays compact and fog transitions smoothly.
  const distantMountains = new THREE.Group();
  const peakGeo = new THREE.ConeGeometry(1, 1, 6);
  const shoulderGeo = new THREE.CylinderGeometry(0.45, 1.0, 1, 6);

  const rangeConfigs = [
    {
      z: -13.2,
      yBase: -5.4,
      mat: makeMat({ color: pal.mountainNearHex, roughness: 0.92, flatShading: true }),
      peaks: [
        { x: -21.5, h: 7.4, r: 4.0 },
        { x: -14.8, h: 8.8, r: 4.4 },
        { x: -8.6, h: 6.2, r: 3.5 },
        { x: 9.2, h: 6.8, r: 3.6 },
        { x: 15.6, h: 9.1, r: 4.5 },
        { x: 22.0, h: 7.6, r: 4.1 },
      ],
    },
    {
      z: -18.4,
      yBase: -5.8,
      mat: makeMat({ color: pal.mountainMidHex, roughness: 0.94, flatShading: true }),
      peaks: [
        { x: -24.5, h: 10.6, r: 5.2 },
        { x: -17.2, h: 11.8, r: 5.4 },
        { x: -9.8, h: 9.2, r: 4.8 },
        { x: -2.6, h: 8.6, r: 4.9 },
        { x: 4.4, h: 9.4, r: 4.8 },
        { x: 11.8, h: 11.5, r: 5.2 },
        { x: 19.2, h: 10.8, r: 5.3 },
        { x: 25.2, h: 9.6, r: 4.8 },
      ],
    },
    {
      z: -23.6,
      yBase: -6.2,
      mat: makeMat({ color: pal.mountainFarHex, roughness: 0.96, flatShading: true }),
      peaks: [
        { x: -26.0, h: 13.5, r: 6.4 },
        { x: -16.0, h: 14.8, r: 6.6 },
        { x: -6.2, h: 12.6, r: 6.2 },
        { x: 2.8, h: 13.4, r: 6.4 },
        { x: 13.5, h: 14.5, r: 6.6 },
        { x: 24.5, h: 13.0, r: 6.2 },
      ],
    },
  ];

  for (let rIdx = 0; rIdx < rangeConfigs.length; rIdx += 1) {
    const range = rangeConfigs[rIdx];
    for (let pIdx = 0; pIdx < range.peaks.length; pIdx += 1) {
      const pk = range.peaks[pIdx];
      const mainPeak = new THREE.Mesh(peakGeo, range.mat);
      mainPeak.scale.set(pk.r, pk.h, pk.r * 0.72);
      mainPeak.position.set(pk.x, range.yBase + pk.h * 0.5, range.z + ((pIdx % 3) - 1) * 0.65);
      mainPeak.rotation.y = (rIdx * 1.1 + pIdx * 0.7) % Math.PI;
      distantMountains.add(mainPeak);

      // Secondary karst ridge shoulder for organic mountain silhouette
      const shoulder = new THREE.Mesh(shoulderGeo, range.mat);
      const side = pIdx % 2 === 0 ? 1 : -1;
      shoulder.scale.set(pk.r * 0.68, pk.h * 0.62, pk.r * 0.55);
      shoulder.position.set(
        pk.x + side * pk.r * 0.52,
        range.yBase + pk.h * 0.31,
        range.z + 0.55,
      );
      shoulder.rotation.y = pIdx * 0.5;
      distantMountains.add(shoulder);
    }
  }

  // Soft drifting mist veil strips nestled between the distant mountain ridges
  const mistVeils: Array<{ mesh: THREE.Mesh; baseX: number; phase: number }> = [];
  const mistVeilGeo = new THREE.PlaneGeometry(14, 1.8, 1, 1);
  for (let i = 0; i < 4; i += 1) {
    const veil = new THREE.Mesh(mistVeilGeo, mistMat);
    const bx = -16 + i * 10.8;
    veil.position.set(bx, -1.6 + (i % 2) * 0.9, -15.4 - (i % 2) * 4.2);
    veil.rotation.x = -0.35;
    distantMountains.add(veil);
    mistVeils.push({ mesh: veil, baseX: bx, phase: i * 1.55 });
  }
  group.add(distantMountains);

  // Shared bamboo geometries for left & right sanctuary groves
  const leafGeo = new THREE.ShapeGeometry(createLeafShape(), 4);
  const culmGeo = new THREE.CylinderGeometry(0.056, 0.072, 0.72, 7);
  const ringGeo = new THREE.TorusGeometry(0.066, 0.012, 5, 10);
  ringGeo.rotateX(Math.PI / 2);

  const swayingBamboo: Array<{ pivot: THREE.Group; phase: number; amp: number }> = [];
  const waterfalls: Array<{ foam: THREE.Mesh; coreStreak: THREE.Mesh; phase: number }> = [];

  // 2. Left Widescreen Floating Sanctuary Cliff (x = -7.0, z = -1.8): Pagoda + Bamboo + Waterfall
  const leftSanctuary = new THREE.Group();
  leftSanctuary.position.set(-7.0, -0.22, -1.85);
  leftSanctuary.add(createRockyCrag(1.72, 4.1, rockMat, mossMat));

  const leftPagoda = createPagoda(stoneMat, pillarMat, roofMat, goldMat, 0.96, lanternGlowMat);
  leftPagoda.position.set(-0.18, 0.18, -0.15);
  leftPagoda.rotation.y = 0.48;
  leftSanctuary.add(leftPagoda);

  for (let s = 0; s < 4; s += 1) {
    const a = 2.0 + s * 0.58;
    const stalk = createCurvedBambooStalk(
      culmGeo,
      ringGeo,
      leafGeo,
      bambooMat,
      nodeMat,
      leafMat,
      leafMatLight,
      5 + (s % 2),
      a + 0.35,
      0.075,
    );
    stalk.position.set(Math.cos(a) * 1.05, 0.14, Math.sin(a) * 0.98);
    leftSanctuary.add(stalk);
    swayingBamboo.push({ pivot: stalk, phase: s * 0.95, amp: 0.045 });
  }

  const leftWf = createWaterfallRibbon(0.72, 3.85, waterMat, foamMat, mistMat);
  leftWf.group.position.set(1.12, 0.02, 0.58);
  leftWf.group.rotation.y = 0.72;
  leftSanctuary.add(leftWf.group);
  waterfalls.push({ foam: leftWf.foam, coreStreak: leftWf.coreStreak, phase: 0.4 });
  group.add(leftSanctuary);

  // 3. Left Foreground-Flank Floating Islet (x = -8.7, z = 1.15): Lantern Tower + Curved Bamboo
  const leftFore = new THREE.Group();
  leftFore.position.set(-8.65, -0.82, 1.15);
  leftFore.add(createRockyCrag(1.18, 2.7, rockMat, mossMat));

  const leftLantern = createLanternTower(stoneMat, lanternGlowMat, roofMat, goldMat, 1.75);
  leftLantern.position.set(0.18, 0.16, -0.12);
  leftFore.add(leftLantern);

  for (let s = 0; s < 3; s += 1) {
    const a = 2.4 + s * 0.75;
    const stalk = createCurvedBambooStalk(
      culmGeo,
      ringGeo,
      leafGeo,
      bambooMat,
      nodeMat,
      leafMat,
      leafMatLight,
      4 + (s % 2),
      a + 0.25,
      0.08,
    );
    stalk.position.set(Math.cos(a) * 0.62, 0.14, Math.sin(a) * 0.62);
    leftFore.add(stalk);
    swayingBamboo.push({ pivot: stalk, phase: 2.1 + s * 0.8, amp: 0.05 });
  }
  group.add(leftFore);

  // 4. Right Widescreen Floating Sanctuary Cliff (x = +6.85, z = -2.0): Grand Pagoda + Bamboo + Waterfall
  const rightSanctuary = new THREE.Group();
  rightSanctuary.position.set(6.85, -0.16, -2.0);
  rightSanctuary.add(createRockyCrag(1.78, 4.3, rockMat, mossMat));

  const rightPagoda = createPagoda(stoneMat, pillarMat, roofMat, goldMat, 1.04, lanternGlowMat);
  rightPagoda.position.set(0.16, 0.18, -0.12);
  rightPagoda.rotation.y = -0.45;
  rightSanctuary.add(rightPagoda);

  for (let s = 0; s < 5; s += 1) {
    const a = -0.65 + s * 0.56;
    const stalk = createCurvedBambooStalk(
      culmGeo,
      ringGeo,
      leafGeo,
      bambooMat,
      nodeMat,
      leafMat,
      leafMatLight,
      5 + (s % 2),
      a - 0.2,
      0.072,
    );
    stalk.position.set(Math.cos(a) * 1.08, 0.14, Math.sin(a) * 1.02);
    rightSanctuary.add(stalk);
    swayingBamboo.push({ pivot: stalk, phase: 3.4 + s * 0.82, amp: 0.044 });
  }

  const rightWf = createWaterfallRibbon(0.76, 4.05, waterMat, foamMat, mistMat);
  rightWf.group.position.set(-1.14, 0.02, 0.56);
  rightWf.group.rotation.y = -0.78;
  rightSanctuary.add(rightWf.group);
  waterfalls.push({ foam: rightWf.foam, coreStreak: rightWf.coreStreak, phase: 2.2 });
  group.add(rightSanctuary);

  // 5. Right Foreground-Flank Floating Islet (x = +8.55, z = 1.1): Lantern Shrine + Curved Bamboo
  const rightFore = new THREE.Group();
  rightFore.position.set(8.55, -0.78, 1.1);
  rightFore.add(createRockyCrag(1.22, 2.75, rockMat, mossMat));

  const rightLantern = createLanternTower(stoneMat, lanternGlowMat, roofMat, goldMat, 1.85);
  rightLantern.position.set(-0.2, 0.16, -0.1);
  rightFore.add(rightLantern);

  for (let s = 0; s < 3; s += 1) {
    const a = -0.5 + s * 0.72;
    const stalk = createCurvedBambooStalk(
      culmGeo,
      ringGeo,
      leafGeo,
      bambooMat,
      nodeMat,
      leafMat,
      leafMatLight,
      4 + (s % 2),
      a + 0.15,
      0.078,
    );
    stalk.position.set(Math.cos(a) * 0.64, 0.14, Math.sin(a) * 0.64);
    rightFore.add(stalk);
    swayingBamboo.push({ pivot: stalk, phase: 5.0 + s * 0.9, amp: 0.048 });
  }
  group.add(rightFore);

  animators.push((_dt, elapsed) => {
    // Gentle lantern core breathing glow
    lanternGlowMat.emissiveIntensity = 1.32 + Math.sin(elapsed * 2.5) * 0.22;

    // Flowing turquoise waterfall shimmer & foam pool breathing
    waterMat.opacity = 0.68 + Math.sin(elapsed * 4.2) * 0.08;
    foamMat.opacity = 0.46 + Math.sin(elapsed * 6.4) * 0.14;
    for (const wf of waterfalls) {
      const s = 1 + Math.sin(elapsed * 3.6 + wf.phase) * 0.1;
      wf.foam.scale.set(s, 1, s);
      wf.coreStreak.scale.x = 0.42 + Math.sin(elapsed * 7.2 + wf.phase) * 0.08;
    }

    // Organic wind sway on bamboo groves
    for (const st of swayingBamboo) {
      st.pivot.rotation.z = Math.sin(elapsed * 1.3 + st.phase) * st.amp;
      st.pivot.rotation.x = Math.cos(elapsed * 1.0 + st.phase) * st.amp * 0.55;
    }

    // Subtle floating island levitation breath
    leftSanctuary.position.y = -0.22 + Math.sin(elapsed * 0.65) * 0.08;
    rightSanctuary.position.y = -0.16 + Math.sin(elapsed * 0.65 + 1.8) * 0.08;
    leftFore.position.y = -0.82 + Math.sin(elapsed * 0.8 + 0.9) * 0.07;
    rightFore.position.y = -0.78 + Math.sin(elapsed * 0.8 + 2.7) * 0.07;

    // Slow mist veil drift between distant mountains
    for (const mv of mistVeils) {
      mv.mesh.position.x = mv.baseX + Math.sin(elapsed * 0.18 + mv.phase) * 1.8;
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
  buildWidescreenSanctuaryVista(themeId, biomeGroup, textures, animators);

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
