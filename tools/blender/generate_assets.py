"""Headless Blender Python (`bpy`) procedural 3D asset generator for Linh Tien Dot Pha.

Generates the canonical 7-mesh PBR asset pack matching `src/game/assetLoader.ts`
and the Studio Art Bible palette (`docs/game-designs/art/hero-assets-sheet.jpg`),
then exports a universal zero-decoder GLB file (`export_yup=True`, no Draco).

Usage:
    blender --background --python tools/blender/generate_assets.py -- --out public/models/linh-tien-pack.glb
"""

from __future__ import annotations

import argparse
import math
import os
import sys
from typing import Iterable, Sequence

import addon_utils
import bmesh
import bpy
from mathutils import Matrix


CANONICAL_MODEL_NAMES = (
    "TileBase",
    "ArrowGlyph",
    "IceShell",
    "SpinnerRing",
    "KeyGlyph",
    "SealBlock",
    "RealmEmblem",
)


def srgb_channel_to_linear(c: float) -> float:
    """Convert one sRGB [0, 1] channel to linear RGB for Blender Principled BSDF."""
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear_rgba(hex_color: str, alpha: float = 1.0) -> tuple[float, float, float, float]:
    """Convert `#RRGGBB` sRGB hex string to Blender linear RGBA tuple."""
    clean = hex_color.lstrip("#")
    r = srgb_channel_to_linear(int(clean[0:2], 16) / 255.0)
    g = srgb_channel_to_linear(int(clean[2:4], 16) / 255.0)
    b = srgb_channel_to_linear(int(clean[4:6], 16) / 255.0)
    return (r, g, b, alpha)


def set_bsdf_input(bsdf: bpy.types.Node, candidate_names: Sequence[str], value: object) -> None:
    """Set the first matching Principled BSDF input socket across Blender 3.6 and 4.x."""
    for socket_name in candidate_names:
        if socket_name in bsdf.inputs:
            bsdf.inputs[socket_name].default_value = value
            return


def create_pbr_material(
    name: str,
    hex_color: str,
    *,
    metallic: float = 0.0,
    roughness: float = 0.4,
    coat_weight: float = 0.0,
    coat_roughness: float = 0.15,
    transmission: float = 0.0,
    alpha: float = 1.0,
    ior: float = 1.45,
    emission_hex: str | None = None,
    emission_strength: float = 0.0,
) -> bpy.types.Material:
    """Create a Principled BSDF material compatible with both Blender 3.6 LTS and 4.x."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes.get("Principled BSDF")
    if bsdf is None:
        bsdf = nodes.new(type="ShaderNodeBsdfPrincipled")

    set_bsdf_input(bsdf, ("Base Color",), hex_to_linear_rgba(hex_color, 1.0))
    set_bsdf_input(bsdf, ("Metallic",), metallic)
    set_bsdf_input(bsdf, ("Roughness",), roughness)
    set_bsdf_input(bsdf, ("IOR",), ior)
    set_bsdf_input(bsdf, ("Alpha",), alpha)
    set_bsdf_input(bsdf, ("Coat Weight", "Clearcoat"), coat_weight)
    set_bsdf_input(bsdf, ("Coat Roughness", "Clearcoat Roughness"), coat_roughness)
    set_bsdf_input(bsdf, ("Transmission Weight", "Transmission"), transmission)

    if emission_hex is not None and emission_strength > 0.0:
        set_bsdf_input(bsdf, ("Emission Color", "Emission"), hex_to_linear_rgba(emission_hex, 1.0))
        set_bsdf_input(bsdf, ("Emission Strength",), emission_strength)

    if alpha < 1.0 and hasattr(mat, "blend_method"):
        mat.blend_method = "BLEND"

    return mat


def clear_scene() -> None:
    """Remove all objects and orphan datablocks without disturbing enabled add-ons."""
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for mesh in list(bpy.data.meshes):
        bpy.data.meshes.remove(mesh)
    for mat in list(bpy.data.materials):
        bpy.data.materials.remove(mat)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)


def ensure_gltf_exporter() -> None:
    """Ensure the built-in glTF 2.0 exporter add-on is loaded in headless mode."""
    if not hasattr(bpy.ops.export_scene, "gltf"):
        addon_utils.enable("io_scene_gltf2", default_set=False, persistent=False)


def create_collection(name: str) -> bpy.types.Collection:
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    return collection


def finalize_bmesh_object(
    name: str,
    bm: bmesh.types.BMesh,
    materials: Sequence[bpy.types.Material],
    collection: bpy.types.Collection,
    *,
    smooth: bool = True,
    bevel_width: float = 0.0,
    bevel_segments: int = 2,
    edge_split_deg: float | None = 40.0,
) -> bpy.types.Object:
    """Convert a BMesh into a scene Object with optional Bevel and EdgeSplit modifiers."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    for poly in mesh.polygons:
        poly.use_smooth = smooth

    for mat in materials:
        mesh.materials.append(mat)

    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)

    if bevel_width > 0.0:
        bevel = obj.modifiers.new(name="Bevel", type="BEVEL")
        bevel.offset_type = "OFFSET"
        bevel.width = bevel_width
        bevel.segments = bevel_segments
        bevel.limit_method = "ANGLE"
        bevel.angle_limit = math.radians(32.0)

    if smooth and edge_split_deg is not None:
        split = obj.modifiers.new(name="EdgeSplit", type="EDGE_SPLIT")
        split.split_angle = math.radians(edge_split_deg)
        split.use_edge_angle = True

    return obj


def chamfered_square_points(half_span: float, chamfer: float) -> list[tuple[float, float]]:
    """Return 8 2D points of an octagonal chamfered square centered at (0, 0)."""
    h = half_span
    c = min(chamfer, h * 0.45)
    return [
        (-h + c, -h),
        (h - c, -h),
        (h, -h + c),
        (h, h - c),
        (h - c, h),
        (-h + c, h),
        (-h, h - c),
        (-h, -h + c),
    ]


def add_prism_from_2d(
    bm: bmesh.types.BMesh,
    points_xy: Sequence[tuple[float, float]],
    z_min: float,
    z_max: float,
    *,
    mat_index: int = 0,
    top_scale: float = 1.0,
) -> list[bmesh.types.BMFace]:
    """Add a closed extruded prism between z_min and z_max from a 2D polygon."""
    bottom_verts = [bm.verts.new((x, y, z_min)) for x, y in points_xy]
    top_verts = [bm.verts.new((x * top_scale, y * top_scale, z_max)) for x, y in points_xy]

    created: list[bmesh.types.BMFace] = [
        bm.faces.new(list(reversed(bottom_verts))),
        bm.faces.new(top_verts),
    ]

    n = len(points_xy)
    for i in range(n):
        j = (i + 1) % n
        created.append(bm.faces.new([bottom_verts[i], bottom_verts[j], top_verts[j], top_verts[i]]))

    for face in created:
        face.material_index = mat_index
    return created


def add_ring_prism_from_2d(
    bm: bmesh.types.BMesh,
    outer_xy: Sequence[tuple[float, float]],
    inner_xy: Sequence[tuple[float, float]],
    z_min: float,
    z_max: float,
    *,
    mat_index: int = 0,
) -> list[bmesh.types.BMFace]:
    """Add a manifold annular prism bridging outer and inner 2D loops of equal length."""
    if len(outer_xy) != len(inner_xy):
        raise ValueError("outer_xy and inner_xy must have the same vertex count")

    n = len(outer_xy)
    ob = [bm.verts.new((x, y, z_min)) for x, y in outer_xy]
    ot = [bm.verts.new((x, y, z_max)) for x, y in outer_xy]
    ib = [bm.verts.new((x, y, z_min)) for x, y in inner_xy]
    it = [bm.verts.new((x, y, z_max)) for x, y in inner_xy]

    created: list[bmesh.types.BMFace] = []
    for i in range(n):
        j = (i + 1) % n
        created.append(bm.faces.new([ob[i], ob[j], ib[j], ib[i]]))
        created.append(bm.faces.new([it[i], it[j], ot[j], ot[i]]))
        created.append(bm.faces.new([ob[i], ob[j], ot[j], ot[i]]))
        created.append(bm.faces.new([ib[j], ib[i], it[i], it[j]]))

    for face in created:
        face.material_index = mat_index
    return created


def add_box(
    bm: bmesh.types.BMesh,
    center: tuple[float, float, float],
    size: tuple[float, float, float],
    *,
    mat_index: int = 0,
) -> None:
    """Add an axis-aligned box centered at `center` with dimensions `size`."""
    cx, cy, cz = center
    sx, sy, sz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
    pts = [(-sx + cx, -sy + cy), (sx + cx, -sy + cy), (sx + cx, sy + cy), (-sx + cx, sy + cy)]
    add_prism_from_2d(bm, pts, cz - sz, cz + sz, mat_index=mat_index)


def add_cylinder(
    bm: bmesh.types.BMesh,
    center: tuple[float, float, float],
    radius_bottom: float,
    radius_top: float,
    height: float,
    segments: int = 24,
    *,
    mat_index: int = 0,
) -> None:
    """Add a vertical cylinder whose center sits at `center`."""
    cx, cy, cz = center
    z0 = cz - height * 0.5
    z1 = cz + height * 0.5
    bot_xy = [
        (
            cx + math.cos((i / segments) * math.tau) * radius_bottom,
            cy + math.sin((i / segments) * math.tau) * radius_bottom,
        )
        for i in range(segments)
    ]
    top_xy = [
        (
            cx + math.cos((i / segments) * math.tau) * radius_top,
            cy + math.sin((i / segments) * math.tau) * radius_top,
        )
        for i in range(segments)
    ]
    b_verts = [bm.verts.new((x, y, z0)) for x, y in bot_xy]
    t_verts = [bm.verts.new((x, y, z1)) for x, y in top_xy]
    faces = [bm.faces.new(list(reversed(b_verts))), bm.faces.new(t_verts)]
    for i in range(segments):
        j = (i + 1) % segments
        faces.append(bm.faces.new([b_verts[i], b_verts[j], t_verts[j], t_verts[i]]))
    for face in faces:
        face.material_index = mat_index


def add_chevron_prism(
    bm: bmesh.types.BMesh,
    tip_y: float,
    wing_x: float,
    wing_y: float,
    notch_y: float,
    leg_x: float,
    leg_y: float,
    z_min: float,
    z_max: float,
    *,
    mat_index: int = 0,
) -> None:
    """Add a watertight manifold chevron pointing toward Blender +Y (glTF -Z)."""
    pts_xy = [
        (0.0, tip_y),
        (-wing_x, wing_y),
        (-leg_x, leg_y),
        (0.0, notch_y),
        (leg_x, leg_y),
        (wing_x, wing_y),
    ]
    b = [bm.verts.new((x, y, z_min)) for x, y in pts_xy]
    t = [bm.verts.new((x, y, z_max)) for x, y in pts_xy]

    # Split top and bottom faces along the (tip -> notch) spine into 2 convex quads each
    created = [
        bm.faces.new([b[0], b[3], b[2], b[1]]),
        bm.faces.new([b[0], b[5], b[4], b[3]]),
        bm.faces.new([t[0], t[1], t[2], t[3]]),
        bm.faces.new([t[0], t[3], t[4], t[5]]),
    ]
    for i in range(6):
        j = (i + 1) % 6
        created.append(bm.faces.new([b[i], b[j], t[j], t[i]]))

    for face in created:
        face.material_index = mat_index


def add_star_prism(
    bm: bmesh.types.BMesh,
    rim_xy: Sequence[tuple[float, float]],
    z_min: float,
    z_max: float,
    *,
    mat_index: int = 0,
) -> None:
    """Add a watertight manifold star prism fanned from a central spine."""
    c_bot = bm.verts.new((0.0, 0.0, z_min))
    c_top = bm.verts.new((0.0, 0.0, z_max))
    r_bot = [bm.verts.new((x, y, z_min)) for x, y in rim_xy]
    r_top = [bm.verts.new((x, y, z_max)) for x, y in rim_xy]

    n = len(rim_xy)
    created: list[bmesh.types.BMFace] = []
    for i in range(n):
        j = (i + 1) % n
        created.append(bm.faces.new([c_bot, r_bot[j], r_bot[i]]))
        created.append(bm.faces.new([c_top, r_top[i], r_top[j]]))
        created.append(bm.faces.new([r_bot[i], r_bot[j], r_top[j], r_top[i]]))

    for face in created:
        face.material_index = mat_index


def build_tile_base(
    collection: bpy.types.Collection,
    celadon_mat: bpy.types.Material,
) -> bpy.types.Object:
    """TileBase: beveled octagonal celadon stoneware tile seated on Z=0 up to Z=0.205."""
    bm = bmesh.new()
    add_prism_from_2d(bm, chamfered_square_points(0.415, 0.125), 0.0, 0.185, mat_index=0)
    add_prism_from_2d(bm, chamfered_square_points(0.325, 0.095), 0.185, 0.205, mat_index=0)
    return finalize_bmesh_object(
        "TileBase",
        bm,
        [celadon_mat],
        collection,
        smooth=True,
        bevel_width=0.016,
        bevel_segments=3,
        edge_split_deg=42.0,
    )


def build_arrow_glyph(
    collection: bpy.types.Collection,
    gold_mat: bpy.types.Material,
) -> bpy.types.Object:
    """ArrowGlyph: raised brushed antique-gold double-chevron pointing along +Y (glTF -Z)."""
    bm = bmesh.new()
    add_chevron_prism(bm, 0.225, 0.205, 0.015, 0.100, 0.135, -0.045, 0.0, 0.046, mat_index=0)
    add_chevron_prism(bm, 0.035, 0.180, -0.145, -0.080, 0.115, -0.205, 0.0, 0.046, mat_index=0)
    return finalize_bmesh_object(
        "ArrowGlyph",
        bm,
        [gold_mat],
        collection,
        smooth=True,
        bevel_width=0.006,
        bevel_segments=2,
        edge_split_deg=35.0,
    )


def build_ice_shell(
    collection: bpy.types.Collection,
    ice_mat: bpy.types.Material,
) -> bpy.types.Object:
    """IceShell: faceted translucent crystal prism enveloping the tile."""
    bm = bmesh.new()
    add_prism_from_2d(
        bm,
        chamfered_square_points(0.455, 0.16),
        0.0,
        0.34,
        mat_index=0,
        top_scale=0.88,
    )
    return finalize_bmesh_object(
        "IceShell",
        bm,
        [ice_mat],
        collection,
        smooth=False,
        bevel_width=0.055,
        bevel_segments=1,
        edge_split_deg=None,
    )


def build_spinner_ring(
    collection: bpy.types.Collection,
    bronze_mat: bpy.types.Material,
    gold_mat: bpy.types.Material,
) -> bpy.types.Object:
    """SpinnerRing: carved antique-bronze notched compass disk with directional pointer (+Y)."""
    bm = bmesh.new()
    teeth = 8
    steps = teeth * 4
    outer_xy: list[tuple[float, float]] = []
    inner_xy: list[tuple[float, float]] = []
    for i in range(steps):
        angle = (i / steps) * math.tau
        phase = i % 4
        r_out = 0.362 if phase == 0 else (0.332 if phase in (1, 3) else 0.326)
        outer_xy.append((math.cos(angle) * r_out, math.sin(angle) * r_out))
        inner_xy.append((math.cos(angle) * 0.245, math.sin(angle) * 0.245))

    add_ring_prism_from_2d(bm, outer_xy, inner_xy, 0.0, 0.052, mat_index=0)
    add_cylinder(bm, (0.0, 0.0, 0.016), 0.255, 0.255, 0.032, segments=32, mat_index=0)
    add_cylinder(bm, (0.0, 0.0, 0.030), 0.072, 0.056, 0.060, segments=20, mat_index=0)
    add_box(bm, (0.0, 0.0, 0.036), (0.50, 0.024, 0.020), mat_index=0)
    add_box(bm, (0.0, 0.0, 0.036), (0.024, 0.50, 0.020), mat_index=0)

    # Directional compass pointer needle pointing along Blender +Y (glTF -Z)
    needle_xy = [(0.0, 0.235), (-0.034, 0.045), (0.0, -0.095), (0.034, 0.045)]
    add_prism_from_2d(bm, needle_xy, 0.038, 0.062, mat_index=1)

    return finalize_bmesh_object(
        "SpinnerRing",
        bm,
        [bronze_mat, gold_mat],
        collection,
        smooth=True,
        bevel_width=0.004,
        bevel_segments=2,
        edge_split_deg=38.0,
    )


def build_key_glyph(
    collection: bpy.types.Collection,
    gold_mat: bpy.types.Material,
) -> bpy.types.Object:
    """KeyGlyph: sculpted brushed-gold imperial key medallion standing upright in XZ."""
    bm = bmesh.new()
    segments = 24
    bow_center_y = 0.305
    outer_bow: list[tuple[float, float]] = []
    inner_bow: list[tuple[float, float]] = []
    for i in range(segments):
        angle = (i / segments) * math.tau
        outer_bow.append((math.cos(angle) * 0.105, bow_center_y + math.sin(angle) * 0.105))
        inner_bow.append((math.cos(angle) * 0.046, bow_center_y + math.sin(angle) * 0.046))

    add_ring_prism_from_2d(bm, outer_bow, inner_bow, -0.015, 0.015, mat_index=0)

    # Central shaft + collar + dual teeth bit (in XY before +90 deg X rotation, seated at Y=0)
    add_box(bm, (0.0, 0.1075, 0.0), (0.048, 0.215, 0.024), mat_index=0)
    add_box(bm, (0.0, 0.205, 0.0), (0.095, 0.026, 0.038), mat_index=0)
    add_box(bm, (0.056, 0.084, 0.0), (0.070, 0.040, 0.024), mat_index=0)
    add_box(bm, (0.052, 0.020, 0.0), (0.062, 0.040, 0.024), mat_index=0)

    # Rotate XY -> upright XZ so bottom sits at Z=0 and bow rises to Z≈0.41
    bmesh.ops.rotate(
        bm,
        verts=bm.verts,
        cent=(0.0, 0.0, 0.0),
        matrix=Matrix.Rotation(math.pi * 0.5, 3, "X"),
    )

    return finalize_bmesh_object(
        "KeyGlyph",
        bm,
        [gold_mat],
        collection,
        smooth=True,
        bevel_width=0.004,
        bevel_segments=2,
        edge_split_deg=38.0,
    )


def build_seal_block(
    collection: bpy.types.Collection,
    basalt_mat: bpy.types.Material,
    gold_mat: bpy.types.Material,
) -> bpy.types.Object:
    """SealBlock: chiseled dark basalt monolith with recessed golden rune bands."""
    bm = bmesh.new()
    # Stepped plinth base
    add_prism_from_2d(bm, chamfered_square_points(0.35, 0.10), 0.0, 0.115, mat_index=0)
    # Lower shaft -> recessed lower rune band -> mid shaft -> recessed upper rune band -> upper shaft
    add_prism_from_2d(bm, chamfered_square_points(0.275, 0.08), 0.115, 0.190, mat_index=0)
    add_prism_from_2d(bm, chamfered_square_points(0.255, 0.075), 0.190, 0.230, mat_index=1)
    add_prism_from_2d(bm, chamfered_square_points(0.275, 0.08), 0.230, 0.350, mat_index=0)
    add_prism_from_2d(bm, chamfered_square_points(0.255, 0.075), 0.350, 0.390, mat_index=1)
    add_prism_from_2d(bm, chamfered_square_points(0.270, 0.08), 0.390, 0.465, mat_index=0)
    # Chiseled cap
    add_prism_from_2d(
        bm,
        chamfered_square_points(0.220, 0.065),
        0.465,
        0.545,
        mat_index=0,
        top_scale=0.88,
    )

    return finalize_bmesh_object(
        "SealBlock",
        bm,
        [basalt_mat, gold_mat],
        collection,
        smooth=True,
        bevel_width=0.012,
        bevel_segments=2,
        edge_split_deg=40.0,
    )


def build_realm_emblem(
    collection: bpy.types.Collection,
    jade_mat: bpy.types.Material,
    gold_mat: bpy.types.Material,
) -> bpy.types.Object:
    """RealmEmblem: hexagonal lotus & jade medallion standing upright in XZ centered at origin."""
    bm = bmesh.new()

    hex_outer = [
        (
            math.cos((i / 6) * math.tau + math.pi / 6) * 0.68,
            math.sin((i / 6) * math.tau + math.pi / 6) * 0.68,
        )
        for i in range(6)
    ]
    hex_inner = [
        (
            math.cos((i / 6) * math.tau + math.pi / 6) * 0.42,
            math.sin((i / 6) * math.tau + math.pi / 6) * 0.42,
        )
        for i in range(6)
    ]
    add_ring_prism_from_2d(bm, hex_outer, hex_inner, -0.050, 0.050, mat_index=1)

    # Inner 6-petal lotus star as one watertight manifold star prism
    lotus_rim = [
        (
            math.cos((i / 12) * math.tau) * (0.46 if i % 2 == 0 else 0.22),
            math.sin((i / 12) * math.tau) * (0.46 if i % 2 == 0 else 0.22),
        )
        for i in range(12)
    ]
    add_star_prism(bm, lotus_rim, -0.0375, 0.0375, mat_index=0)

    # Faceted core octahedron gem
    res = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.145)
    core_verts = res["verts"]
    bmesh.ops.scale(bm, vec=(1.0, 1.0, 0.55), verts=core_verts)
    core_faces = {f for v in core_verts for f in v.link_faces}
    for face in core_faces:
        face.material_index = 1

    # Rotate XY medallion into upright XZ plane
    bmesh.ops.rotate(
        bm,
        verts=bm.verts,
        cent=(0.0, 0.0, 0.0),
        matrix=Matrix.Rotation(math.pi * 0.5, 3, "X"),
    )

    return finalize_bmesh_object(
        "RealmEmblem",
        bm,
        [jade_mat, gold_mat],
        collection,
        smooth=True,
        bevel_width=0.010,
        bevel_segments=2,
        edge_split_deg=38.0,
    )


def generate_pack(out_path: str) -> None:
    """Build all 7 canonical assets and export a single GLB file."""
    clear_scene()
    ensure_gltf_exporter()
    collection = create_collection("LinhTienAssetPack")

    celadon_mat = create_pbr_material(
        "CeladonPorcelain",
        "#4B947C",
        metallic=0.0,
        roughness=0.24,
        coat_weight=0.32,
        coat_roughness=0.12,
    )
    gold_mat = create_pbr_material(
        "BrushedAntiqueGold",
        "#C59B52",
        metallic=0.86,
        roughness=0.28,
    )
    ice_mat = create_pbr_material(
        "TranslucentIce",
        "#5C93B8",
        metallic=0.0,
        roughness=0.08,
        transmission=0.78,
        alpha=0.58,
        ior=1.31,
    )
    bronze_mat = create_pbr_material(
        "AntiqueBronze",
        "#8F6E3D",
        metallic=0.82,
        roughness=0.36,
    )
    basalt_mat = create_pbr_material(
        "DarkBasalt",
        "#2F3437",
        metallic=0.04,
        roughness=0.72,
    )
    jade_lotus_mat = create_pbr_material(
        "JadeLotus",
        "#4B947C",
        metallic=0.05,
        roughness=0.22,
        coat_weight=0.35,
        coat_roughness=0.10,
        emission_hex="#4B947C",
        emission_strength=0.15,
    )

    built_objects = [
        build_tile_base(collection, celadon_mat),
        build_arrow_glyph(collection, gold_mat),
        build_ice_shell(collection, ice_mat),
        build_spinner_ring(collection, bronze_mat, gold_mat),
        build_key_glyph(collection, gold_mat),
        build_seal_block(collection, basalt_mat, gold_mat),
        build_realm_emblem(collection, jade_lotus_mat, gold_mat),
    ]

    built_names = tuple(obj.name for obj in built_objects)
    if built_names != CANONICAL_MODEL_NAMES:
        raise RuntimeError(f"Canonical mesh mismatch: {built_names} != {CANONICAL_MODEL_NAMES}")

    abs_out = os.path.abspath(out_path)
    out_dir = os.path.dirname(abs_out)
    if out_dir:
        os.makedirs(out_dir, exist_ok=True)

    bpy.ops.export_scene.gltf(
        filepath=abs_out,
        export_format='GLB',
        export_draco_mesh_compression_enable=False,
        export_yup=True,
        export_apply=True,
        export_materials='EXPORT',
    )


def parse_args(argv: Iterable[str]) -> argparse.Namespace:
    args_list = list(argv)
    if "--" in args_list:
        args_list = args_list[args_list.index("--") + 1 :]
    else:
        args_list = []

    parser = argparse.ArgumentParser(description="Export Linh Tien Dot Pha 3D asset pack (.glb)")
    parser.add_argument(
        "--out",
        default="public/models/linh-tien-pack.glb",
        help="Destination GLB output path",
    )
    return parser.parse_args(args_list)


def main() -> None:
    parsed = parse_args(sys.argv)
    generate_pack(parsed.out)


if __name__ == "__main__":
    main()
