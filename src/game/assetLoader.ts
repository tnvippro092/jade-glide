import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Canonical mesh names exported by Blender and consumed by ThreeGameRenderer. */
export const CANONICAL_MODEL_NAMES = [
  'TileBase',
  'ArrowGlyph',
  'IceShell',
  'SpinnerRing',
  'KeyGlyph',
  'SealBlock',
  'RealmEmblem',
] as const;

export type CanonicalModelName = (typeof CANONICAL_MODEL_NAMES)[number];

/** Shared 3D geometry kit loaded from Blender `.glb` or procedural beveled fallbacks. */
export interface LoadedAssets3D {
  tileBase: THREE.BufferGeometry;
  arrowGlyph: THREE.BufferGeometry;
  iceShell: THREE.BufferGeometry;
  spinnerRing: THREE.BufferGeometry;
  keyGlyph: THREE.BufferGeometry;
  sealBlock: THREE.BufferGeometry;
  realmEmblem: THREE.BufferGeometry;
  source: 'glb' | 'procedural';
}

function createChamferedSquareShape(halfSpan: number, chamfer: number): THREE.Shape {
  const s = new THREE.Shape();
  const h = halfSpan;
  const c = Math.min(chamfer, h * 0.45);
  s.moveTo(-h + c, -h);
  s.lineTo(h - c, -h);
  s.lineTo(h, -h + c);
  s.lineTo(h, h - c);
  s.lineTo(h - c, h);
  s.lineTo(-h + c, h);
  s.lineTo(-h, h - c);
  s.lineTo(-h, -h + c);
  s.closePath();
  return s;
}

function normalizePart(geom: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geom.index ? geom.toNonIndexed() : geom.clone();
  for (const attrName of Object.keys(g.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      g.deleteAttribute(attrName);
    }
  }
  if (!g.attributes.normal) {
    g.computeVertexNormals();
  }
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  return g;
}

function mergeProceduralParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map((part) => normalizePart(part));
  const merged = mergeGeometries(normalized, false);
  for (const part of parts) part.dispose();
  for (const norm of normalized) norm.dispose();
  if (!merged) {
    return new THREE.BoxGeometry(0.5, 0.2, 0.5);
  }
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function seatOnGround(geom: THREE.BufferGeometry, yOffset = 0): THREE.BufferGeometry {
  geom.computeBoundingBox();
  if (geom.boundingBox) {
    geom.translate(0, -geom.boundingBox.min.y + yOffset, 0);
  }
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

function buildProceduralTileBase(): THREE.BufferGeometry {
  const outer = new THREE.ExtrudeGeometry(createChamferedSquareShape(0.385, 0.115), {
    depth: 0.145,
    bevelEnabled: true,
    bevelThickness: 0.032,
    bevelSize: 0.032,
    bevelSegments: 3,
    curveSegments: 4,
  });
  outer.rotateX(-Math.PI / 2);
  seatOnGround(outer, 0);

  // Subtle top plateau ridge echoing carved celadon stoneware
  const innerRim = new THREE.ExtrudeGeometry(createChamferedSquareShape(0.305, 0.09), {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 4,
  });
  innerRim.rotateX(-Math.PI / 2);
  seatOnGround(innerRim, 0.195);

  const merged = mergeProceduralParts([outer, innerRim]);
  return seatOnGround(merged, 0);
}

function buildChevronShape(
  tipY: number,
  wingX: number,
  wingY: number,
  notchY: number,
  legX: number,
  legY: number,
): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, tipY);
  s.lineTo(-wingX, wingY);
  s.lineTo(-legX, legY);
  s.lineTo(0, notchY);
  s.lineTo(legX, legY);
  s.lineTo(wingX, wingY);
  s.closePath();
  return s;
}

function buildProceduralArrowGlyph(): THREE.BufferGeometry {
  const frontChevron = buildChevronShape(0.22, 0.2, 0.015, 0.1, 0.135, -0.045);
  const rearChevron = buildChevronShape(0.03, 0.175, -0.145, -0.08, 0.115, -0.2);

  const extrudeOpts: THREE.ExtrudeGeometryOptions = {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 2,
  };

  const front = new THREE.ExtrudeGeometry(frontChevron, extrudeOpts);
  front.rotateX(-Math.PI / 2);

  const rear = new THREE.ExtrudeGeometry(rearChevron, extrudeOpts);
  rear.rotateX(-Math.PI / 2);

  const merged = mergeProceduralParts([front, rear]);
  return seatOnGround(merged, 0);
}

function buildProceduralIceShell(): THREE.BufferGeometry {
  const shell = new THREE.ExtrudeGeometry(createChamferedSquareShape(0.415, 0.145), {
    depth: 0.21,
    bevelEnabled: true,
    bevelThickness: 0.075,
    bevelSize: 0.065,
    bevelSegments: 1, // Single segment yields crisp crystalline facets
    curveSegments: 2,
  });
  shell.rotateX(-Math.PI / 2);
  const nonIndexed = shell.index ? shell.toNonIndexed() : shell;
  if (nonIndexed !== shell) shell.dispose();
  nonIndexed.computeVertexNormals();
  return seatOnGround(nonIndexed, 0);
}

function buildProceduralSpinnerRing(): THREE.BufferGeometry {
  // Notched antique-bronze compass ring with 8 radial cardinal lugs
  const outerShape = new THREE.Shape();
  const teeth = 8;
  const steps = teeth * 4;
  for (let i = 0; i <= steps; i += 1) {
    const a = (i / steps) * Math.PI * 2;
    const phase = i % 4;
    const r = phase === 0 ? 0.355 : phase === 1 || phase === 3 ? 0.328 : 0.325;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) outerShape.moveTo(x, y);
    else outerShape.lineTo(x, y);
  }
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.245, 0, Math.PI * 2, true);
  outerShape.holes.push(hole);

  const ring = new THREE.ExtrudeGeometry(outerShape, {
    depth: 0.042,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 24,
  });
  ring.rotateX(-Math.PI / 2);
  seatOnGround(ring, 0);

  const plate = new THREE.CylinderGeometry(0.255, 0.255, 0.032, 24);
  plate.translate(0, 0.016, 0);

  const hub = new THREE.CylinderGeometry(0.055, 0.072, 0.058, 16);
  hub.translate(0, 0.029, 0);

  const spokeX = new THREE.BoxGeometry(0.51, 0.022, 0.024);
  spokeX.translate(0, 0.036, 0);

  const spokeZ = new THREE.BoxGeometry(0.024, 0.022, 0.51);
  spokeZ.translate(0, 0.036, 0);

  return seatOnGround(mergeProceduralParts([ring, plate, hub, spokeX, spokeZ]), 0);
}

function buildProceduralKeyGlyph(): THREE.BufferGeometry {
  // Ornate circular bow with inner cutout
  const bowShape = new THREE.Shape();
  bowShape.absarc(0, 0.145, 0.105, 0, Math.PI * 2, false);
  const bowHole = new THREE.Path();
  bowHole.absarc(0, 0.145, 0.045, 0, Math.PI * 2, true);
  bowShape.holes.push(bowHole);

  const bow = new THREE.ExtrudeGeometry(bowShape, {
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 18,
  });
  bow.translate(0, 0, -0.014);

  // Shaft + collar + dual teeth bit
  const stemShape = new THREE.Shape();
  stemShape.moveTo(-0.024, 0.055);
  stemShape.lineTo(0.024, 0.055);
  stemShape.lineTo(0.024, -0.055);
  stemShape.lineTo(0.095, -0.055);
  stemShape.lineTo(0.095, -0.095);
  stemShape.lineTo(0.038, -0.095);
  stemShape.lineTo(0.038, -0.12);
  stemShape.lineTo(0.085, -0.12);
  stemShape.lineTo(0.085, -0.16);
  stemShape.lineTo(-0.024, -0.16);
  stemShape.closePath();

  const stem = new THREE.ExtrudeGeometry(stemShape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  stem.translate(0, 0, -0.012);

  const collar = new THREE.BoxGeometry(0.095, 0.026, 0.044);
  collar.translate(0, 0.045, 0);

  return seatOnGround(mergeProceduralParts([bow, stem, collar]), 0);
}

function buildProceduralSealBlock(): THREE.BufferGeometry {
  const base = new THREE.ExtrudeGeometry(createChamferedSquareShape(0.35, 0.1), {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.024,
    bevelSegments: 2,
    curveSegments: 3,
  });
  base.rotateX(-Math.PI / 2);
  seatOnGround(base, 0);

  const body = new THREE.ExtrudeGeometry(createChamferedSquareShape(0.255, 0.075), {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 3,
  });
  body.rotateX(-Math.PI / 2);
  seatOnGround(body, 0.115);

  const cap = new THREE.ExtrudeGeometry(createChamferedSquareShape(0.205, 0.06), {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.02,
    bevelSegments: 2,
    curveSegments: 3,
  });
  cap.rotateX(-Math.PI / 2);
  seatOnGround(cap, 0.465);

  return seatOnGround(mergeProceduralParts([base, body, cap]), 0);
}

function buildProceduralRealmEmblem(): THREE.BufferGeometry {
  // Hexagonal lotus medallion standing upright in XY centered at origin
  const hexShape = new THREE.Shape();
  const outerR = 0.68;
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(a) * outerR;
    const y = Math.sin(a) * outerR;
    if (i === 0) hexShape.moveTo(x, y);
    else hexShape.lineTo(x, y);
  }
  hexShape.closePath();

  const innerCut = new THREE.Path();
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(a) * 0.42;
    const y = Math.sin(a) * 0.42;
    if (i === 0) innerCut.moveTo(x, y);
    else innerCut.lineTo(x, y);
  }
  innerCut.closePath();
  hexShape.holes.push(innerCut);

  const frame = new THREE.ExtrudeGeometry(hexShape, {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.024,
    bevelSegments: 2,
  });
  frame.translate(0, 0, -0.05);

  // Inner 6-petal lotus star
  const lotusShape = new THREE.Shape();
  const petals = 6;
  const totalPts = petals * 2;
  for (let i = 0; i < totalPts; i += 1) {
    const a = (i / totalPts) * Math.PI * 2;
    const r = i % 2 === 0 ? 0.46 : 0.22;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) lotusShape.moveTo(x, y);
    else lotusShape.lineTo(x, y);
  }
  lotusShape.closePath();

  const lotus = new THREE.ExtrudeGeometry(lotusShape, {
    depth: 0.075,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  lotus.translate(0, 0, -0.0375);

  const coreGem = new THREE.OctahedronGeometry(0.16, 0);
  coreGem.scale(1, 1, 0.55);

  const merged = mergeProceduralParts([frame, lotus, coreGem]);
  merged.center();
  return merged;
}

/** Build the complete procedural beveled PBR geometry kit synchronously. */
export function buildProceduralAssets(): LoadedAssets3D {
  return {
    tileBase: buildProceduralTileBase(),
    arrowGlyph: buildProceduralArrowGlyph(),
    iceShell: buildProceduralIceShell(),
    spinnerRing: buildProceduralSpinnerRing(),
    keyGlyph: buildProceduralKeyGlyph(),
    sealBlock: buildProceduralSealBlock(),
    realmEmblem: buildProceduralRealmEmblem(),
    source: 'procedural',
  };
}

/**
 * Extract and merge all mesh geometries under a named root node in a loaded scene/GLB,
 * baking descendant transforms relative to that named root.
 */
export function findNamedMeshGeometry(
  root: THREE.Object3D,
  name: CanonicalModelName | string,
): THREE.BufferGeometry | null {
  root.updateMatrixWorld(true);
  const targetNode = root.getObjectByName(name);
  if (!targetNode) {
    return null;
  }

  const invRootMatrix = new THREE.Matrix4().copy(targetNode.matrixWorld).invert();
  const relMatrix = new THREE.Matrix4();
  const bakedParts: THREE.BufferGeometry[] = [];

  targetNode.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry) {
      const cloned = obj.geometry.clone();
      relMatrix.multiplyMatrices(invRootMatrix, obj.matrixWorld);
      cloned.applyMatrix4(relMatrix);
      bakedParts.push(cloned);
    }
  });

  if (bakedParts.length === 0) {
    return null;
  }

  if (bakedParts.length === 1) {
    const single = normalizePart(bakedParts[0]);
    bakedParts[0].dispose();
    single.computeBoundingBox();
    single.computeBoundingSphere();
    return single;
  }

  return mergeProceduralParts(bakedParts);
}

function disposeTempObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        for (const value of Object.values(mat)) {
          if (value instanceof THREE.Texture) {
            value.dispose();
          }
        }
        mat.dispose();
      }
    }
  });
}

/**
 * Load canonical 3D asset pack from `${baseUrl}models/linh-tien-pack.glb` via GLTFLoader.
 * Seamlessly constructs matching beveled procedural ExtrudeGeometry meshes if `.glb` is absent.
 */
export async function loadGameModels(baseUrl = './'): Promise<LoadedAssets3D> {
  // Use the built-in procedural beveled 3D geometry kit directly unless an external GLB pack is opted in.
  // This avoids a guaranteed 404 network error in Chrome DevTools / CrazyGames QA when no .glb file is bundled.
  const enableExternalGlb =
    typeof import.meta !== 'undefined' &&
    Boolean((import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env?.VITE_ENABLE_GLB_PACK === 'true');
  if (!enableExternalGlb) {
    return buildProceduralAssets();
  }

  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const url = `${normalizedBase}models/linh-tien-pack.glb`;

  try {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(url);

    const tileBase = findNamedMeshGeometry(gltf.scene, 'TileBase');
    const arrowGlyph = findNamedMeshGeometry(gltf.scene, 'ArrowGlyph');
    const iceShell = findNamedMeshGeometry(gltf.scene, 'IceShell');
    const spinnerRing = findNamedMeshGeometry(gltf.scene, 'SpinnerRing');
    const keyGlyph = findNamedMeshGeometry(gltf.scene, 'KeyGlyph');
    const sealBlock = findNamedMeshGeometry(gltf.scene, 'SealBlock');
    const realmEmblem = findNamedMeshGeometry(gltf.scene, 'RealmEmblem');

    disposeTempObjectTree(gltf.scene);

    const allFound =
      tileBase !== null &&
      arrowGlyph !== null &&
      iceShell !== null &&
      spinnerRing !== null &&
      keyGlyph !== null &&
      sealBlock !== null &&
      realmEmblem !== null;

    if (allFound) {
      return {
        tileBase,
        arrowGlyph,
        iceShell,
        spinnerRing,
        keyGlyph,
        sealBlock,
        realmEmblem,
        source: 'glb',
      };
    }

    const fallback = buildProceduralAssets();
    if (tileBase) fallback.tileBase.dispose();
    if (arrowGlyph) fallback.arrowGlyph.dispose();
    if (iceShell) fallback.iceShell.dispose();
    if (spinnerRing) fallback.spinnerRing.dispose();
    if (keyGlyph) fallback.keyGlyph.dispose();
    if (sealBlock) fallback.sealBlock.dispose();
    if (realmEmblem) fallback.realmEmblem.dispose();

    return {
      tileBase: tileBase ?? fallback.tileBase,
      arrowGlyph: arrowGlyph ?? fallback.arrowGlyph,
      iceShell: iceShell ?? fallback.iceShell,
      spinnerRing: spinnerRing ?? fallback.spinnerRing,
      keyGlyph: keyGlyph ?? fallback.keyGlyph,
      sealBlock: sealBlock ?? fallback.sealBlock,
      realmEmblem: realmEmblem ?? fallback.realmEmblem,
      source: 'procedural',
    };
  } catch {
    return buildProceduralAssets();
  }
}
