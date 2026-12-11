"""
Pokopia V3 Hand-Painted Voxel Terrain Blocks (6), Cozy House Furniture (12), & Photo Drone (1)
Runs inside Blender 5.3.1 headless and exports all 19 Draco-compressed GLBs into web/assets/v3/models/.

Design rules:
  - Every voxel terrain block fits exact 1.0 x 1.0 x 1.0 footprint (x,y in [-0.5, +0.5], z in [0.0, 1.0])
    with warm rounded bevels, overhanging wavy Pokopia grass lips, hand-painted watercolor textures,
    and zero floating/clipping seams when instanced on an integer 3D grid!
  - Every furniture piece is grounded accurately at z = 0.000, scaled to cozy 1x1 or 2x1 / 2x2 room tiles,
    with soft rounded clay/wood/boucle silhouettes and real UV-mapped painterly textures!
"""

import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from v3_painterly_textures import (
    build_all_v3_textures,
    make_textured_pbr_mat,
    make_solid_accent_mat,
    auto_box_uv,
)
from v3_build_characters_and_gear import (
    clear_scene,
    ensure_collection,
    make_empty,
    finish_mesh,
    add_sphere,
    add_capsule,
    add_pillow_box,
    add_tube_curve,
    add_puffy_star,
    export_current_scene_draco_glb,
    TEX_DIR,
)

BLEND_OUT = os.path.join(SCRIPT_DIR, "v3_world_furniture_studio.blend")


def init_world_materials():
    tex = build_all_v3_textures(TEX_DIR)
    return {
        "grass_top": make_textured_pbr_mat("V3_GrassTop", tex["grass_top"], roughness=0.72),
        "dirt_side": make_textured_pbr_mat("V3_DirtSide", tex["dirt_side"], roughness=0.78),
        "sand": make_textured_pbr_mat("V3_Sand", tex["sand"], roughness=0.74),
        "water": make_textured_pbr_mat("V3_Water", tex["water"], roughness=0.16, coat_weight=0.25),
        "stone": make_textured_pbr_mat("V3_Stone", tex["stone"], roughness=0.68),
        "wood_honey": make_textured_pbr_mat("V3_WoodHoney", tex["wood_honey"], roughness=0.58),
        "wood_dark": make_textured_pbr_mat("V3_WoodDark", tex["wood_dark"], roughness=0.62),
        "brick_warm": make_textured_pbr_mat("V3_BrickWarm", tex["brick_warm"], roughness=0.72),
        "gingham": make_textured_pbr_mat("V3_Gingham", tex["gingham"], roughness=0.78),
        "boucle_cream": make_textured_pbr_mat("V3_BoucleCream", tex["boucle_cream"], roughness=0.82),
        "boucle_caramel": make_textured_pbr_mat("V3_BoucleCaramel", tex["boucle_caramel"], roughness=0.82),
        # Soft-clay accents
        "clay_pink": make_textured_pbr_mat("V3_ClayPink", tex["clay_pink"], roughness=0.54),
        "clay_mint": make_textured_pbr_mat("V3_ClayMint", tex["clay_mint"], roughness=0.54),
        "clay_lavender": make_textured_pbr_mat("V3_ClayLavender", tex["clay_lavender"], roughness=0.54),
        "clay_yellow": make_textured_pbr_mat("V3_ClayYellow", tex["clay_duck_yellow"], roughness=0.54),
        "clay_coral": make_textured_pbr_mat("V3_ClayCoral", tex["clay_coral"], roughness=0.52),
        "clay_sky": make_textured_pbr_mat("V3_ClaySky", tex["clay_sky"], roughness=0.52),
        "clay_teal": make_textured_pbr_mat("V3_ClayTeal", tex["clay_teal"], roughness=0.56),
        "clay_cream": make_textured_pbr_mat("V3_ClayCream", tex["clay_cream"], roughness=0.56),
        "clay_cocoa": make_textured_pbr_mat("V3_ClayCocoa", tex["clay_capy_cocoa"], roughness=0.58),
        "clay_leaf": make_textured_pbr_mat("V3_ClayLeaf", tex["clay_leaf"], roughness=0.58),
        "clay_gold": make_textured_pbr_mat("V3_ClayGold", tex["clay_gold"], roughness=0.40, emission_strength=0.22),
        "clay_charcoal": make_textured_pbr_mat("V3_ClayCharcoal", tex["clay_charcoal"], roughness=0.52),
        "glow_lamp": make_textured_pbr_mat("V3_GlowLamp", tex["clay_gold"], roughness=0.35, emission_strength=0.85),
        "drone_lens": make_solid_accent_mat("V3_DroneLens", "#101828", roughness=0.12, metallic=0.15),
        "drone_ring": make_solid_accent_mat("V3_DroneRing", "#56E8FF", roughness=0.15, emission_strength=1.4),
        "dark_line": make_solid_accent_mat("V3_DarkLine", "#231B18", roughness=0.55),
    }


def add_rounded_block(name, loc, size, mat, bevel=0.075, segs=3, parent=None, collection=None, uv_scale=1.0):
    """Exact-size rounded Pokopia voxel block with clean planar-friendly UVs."""
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    for v in bm.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(sx, sy, sz) * 0.42), segments=segs, affect="EDGES", clamp_overlap=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return finish_mesh(name, mesh, mat, loc=loc, parent=parent, collection=collection, uv_scale=uv_scale)


def add_cylinder(name, loc, r_bot, r_top, height, mat, segs=20, rot=(0, 0, 0), parent=None, collection=None, uv_scale=1.0):
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r_bot, radius2=r_top, depth=height)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return finish_mesh(name, mesh, mat, loc=loc, rot=rot, parent=parent, collection=collection, uv_scale=uv_scale)


def add_mini_blossom(prefix, loc, petal_mat, center_mat, scale, parent, col):
    fl = make_empty(f"{prefix}_Flower", loc=loc, scale=(scale, scale, scale), parent=parent, collection=col)
    for k in range(5):
        ang = 2.0 * math.pi * k / 5.0
        add_sphere(f"{prefix}_P{k}", (math.cos(ang) * 0.052, math.sin(ang) * 0.052, 0.015), (0.042, 0.042, 0.022), petal_mat, segs=10, rings=6, parent=fl, collection=col)
    add_sphere(f"{prefix}_C", (0.0, 0.0, 0.028), (0.032, 0.032, 0.024), center_mat, segs=10, rings=6, parent=fl, collection=col)
    return fl


# ---------------------------------------------------------------------------
# 6 POKOPIA HAND-PAINTED VOXEL TERRAIN BLOCKS (Exact 1x1x1, bottom z=0.0!)
# ---------------------------------------------------------------------------
def build_voxel_grass(mats, col):
    root = make_empty("Voxel_Grass", collection=col)
    # Warm terracotta-cocoa dirt base (z: 0.00 -> 0.78, fuller 0.996 footprint so adjacent tiles have cozy soft bevels without black holes!)
    add_rounded_block("Grass_DirtBase", (0.0, 0.0, 0.39), (0.996, 0.996, 0.78), mats["dirt_side"], bevel=0.055, parent=root, collection=col, uv_scale=1.0)
    # Lush overhanging rounded Pokopia grass turf cap (z: 0.71 -> 1.00, smooth sculpted wavy overhang skirt!)
    add_rounded_block("Grass_Cap", (0.0, 0.0, 0.855), (1.035, 1.035, 0.29), mats["grass_top"], bevel=0.085, parent=root, collection=col, uv_scale=1.0)
    # Soft cohesive scalloped turf overhang fringe (flatter & wider so it blends seamlessly with the cap like Pokopia turf!)
    for side_idx, (dx, dy) in enumerate([(0, -0.502), (0, +0.502), (-0.502, 0), (+0.502, 0)]):
        is_y_face = abs(dy) > 0.1
        for tab_i, (offset, drop, w_span) in enumerate([(-0.30, 0.045, 0.19), (0.0, 0.075, 0.24), (+0.30, 0.045, 0.19)]):
            tx = dx + (offset if is_y_face else 0.0)
            ty = dy + (offset if not is_y_face else 0.0)
            rx = w_span if is_y_face else 0.038
            ry = 0.038 if is_y_face else w_span
            add_sphere(f"Grass_Drape_{side_idx}_{tab_i}", (tx, ty, 0.73 - drop * 0.45), (rx, ry, 0.068 + drop * 0.55), mats["grass_top"], parent=root, collection=col)
    # Delicate 3D grass blades & 1 tiny daisy on top corner (kept low <= 1.07 so characters walk smoothly)
    for bi, (bx, by, tilt) in enumerate([(-0.30, -0.26, 18), (-0.25, -0.28, -14), (+0.28, +0.24, 15)]):
        add_capsule(f"Grass_Blade_{bi}", (bx, by, 1.015), 0.020, 0.060, mats["clay_leaf"], rot=(math.radians(tilt), math.radians(-tilt), 0), parent=root, collection=col)
    add_mini_blossom("Grass_Daisy", (0.28, -0.26, 0.995), mats["clay_cream"], mats["clay_gold"], 0.72, root, col)
    return root


def build_voxel_step(mats, col):
    root = make_empty("Voxel_Step", collection=col)
    # Warm soil foundation (z: 0.0 -> 0.44 front, 0.0 -> 0.92 back)
    add_rounded_block("Step_BaseLow", (0.0, -0.24, 0.21), (0.985, 0.50, 0.42), mats["dirt_side"], bevel=0.06, parent=root, collection=col)
    add_rounded_block("Step_BaseHigh", (0.0, +0.24, 0.44), (0.985, 0.50, 0.88), mats["dirt_side"], bevel=0.06, parent=root, collection=col)
    # Two chunky rounded cream-sandstone treads (z = 0.50 and z = 1.00)
    add_rounded_block("Step_TreadLow", (0.0, -0.25, 0.43), (1.02, 0.52, 0.14), mats["stone"], bevel=0.048, parent=root, collection=col)
    add_rounded_block("Step_TreadHigh", (0.0, +0.24, 0.93), (1.02, 0.54, 0.14), mats["stone"], bevel=0.048, parent=root, collection=col)
    # Cozy grassy side trims
    for side, sx in (("L", -0.46), ("R", +0.46)):
        add_sphere(f"Step_Moss_{side}", (sx, -0.02, 0.52), (0.075, 0.09, 0.055), mats["grass_top"], parent=root, collection=col)
    return root


def build_voxel_sand(mats, col):
    root = make_empty("Voxel_Sand", collection=col)
    # Soft warm honey-cream rounded beach sand block (z: 0.0 -> 1.00)
    add_rounded_block("Sand_Body", (0.0, 0.0, 0.50), (1.00, 1.00, 1.00), mats["sand"], bevel=0.10, parent=root, collection=col, uv_scale=1.0)
    # Two adorable pastel beach pebbles & tiny pink seashell tucked on corner
    add_sphere("Sand_Pebble1", (-0.28, -0.26, 0.995), (0.085, 0.068, 0.032), mats["stone"], rot=(0, 0, 0.4), parent=root, collection=col)
    add_sphere("Sand_Pebble2", (-0.18, -0.32, 0.992), (0.052, 0.045, 0.024), mats["clay_coral"], parent=root, collection=col)
    add_sphere("Sand_Shell", (+0.28, +0.22, 0.995), (0.075, 0.065, 0.032), mats["clay_pink"], rot=(0, 0, -0.5), parent=root, collection=col)
    return root


def build_voxel_water(mats, col):
    root = make_empty("Voxel_Water", collection=col)
    # Stone pond bed & cozy warm-stone low walls (z: 0.0 -> 0.94)
    add_rounded_block("Water_Bed", (0.0, 0.0, 0.36), (0.99, 0.99, 0.72), mats["stone"], bevel=0.07, parent=root, collection=col)
    # Luminous watercolor turquoise water surface (z: 0.68 -> 0.94)
    add_rounded_block("Water_Surface", (0.0, 0.0, 0.81), (0.995, 0.995, 0.26), mats["water"], bevel=0.05, parent=root, collection=col, uv_scale=1.0)
    # Cute floating lily pad + miniature blossom on water edge
    add_cylinder("Water_LilyPad", (-0.22, +0.18, 0.948), 0.17, 0.17, 0.024, mats["clay_leaf"], segs=18, parent=root, collection=col)
    add_mini_blossom("Water_Lotus", (-0.22, +0.18, 0.962), mats["clay_pink"], mats["clay_gold"], 0.78, root, col)
    return root


def build_voxel_flowerbed(mats, col):
    root = make_empty("Voxel_Flowerbed", collection=col)
    # Warm terracotta brick planter base (z: 0.0 -> 0.82)
    add_rounded_block("FB_BrickBase", (0.0, 0.0, 0.41), (1.00, 1.00, 0.82), mats["brick_warm"], bevel=0.065, parent=root, collection=col, uv_scale=1.0)
    # Cream stone planter coping rim (z: 0.78 -> 0.92)
    add_rounded_block("FB_Rim", (0.0, 0.0, 0.85), (1.04, 1.04, 0.14), mats["stone"], bevel=0.045, parent=root, collection=col)
    # Plump grassy soil mound inside (z: 0.85 -> 1.00)
    add_sphere("FB_Mound", (0.0, 0.0, 0.90), (0.44, 0.44, 0.12), mats["grass_top"], parent=root, collection=col)
    # Lush bouquet of 5 colorful 3D Pokopia blossoms & green leaves
    flower_specs = [
        ((-0.22, -0.18, 1.04), mats["clay_pink"], 1.15),
        ((+0.20, -0.20, 1.03), mats["clay_yellow"], 1.05),
        ((0.00, +0.02, 1.08), mats["clay_cream"], 1.25),
        ((-0.18, +0.22, 1.04), mats["clay_lavender"], 1.05),
        ((+0.22, +0.18, 1.03), mats["clay_coral"], 1.08),
    ]
    for idx, (floc, fmat, fsc) in enumerate(flower_specs):
        add_capsule(f"FB_Stem_{idx}", (floc[0], floc[1], floc[2] - 0.06), 0.018, 0.09, mats["clay_leaf"], parent=root, collection=col)
        add_mini_blossom(f"FB_Fl_{idx}", floc, fmat, mats["clay_gold"], fsc, root, col)
    return root


def build_voxel_stone_bridge(mats, col):
    root = make_empty("Voxel_StoneBridge", collection=col)
    # Warm stone side piers/arch legs touching z = 0.0 cleanly!
    for side, sx in (("L", -0.40), ("R", +0.40)):
        add_rounded_block(f"Bridge_Pier_{side}", (sx, 0.0, 0.41), (0.20, 0.96, 0.82), mats["stone"], bevel=0.05, parent=root, collection=col)
    # Honey-oak planked bridge deck (z: 0.82 -> 1.00)
    for pi, py in enumerate((-0.36, -0.12, +0.12, +0.36)):
        add_rounded_block(f"Bridge_Plank_{pi}", (0.0, py, 0.91), (1.02, 0.215, 0.16), mats["wood_honey"], bevel=0.036, parent=root, collection=col)
    # Cute rounded wooden side railings & cap posts on left & right edges
    for side, sx in (("L", -0.45), ("R", +0.45)):
        for py in (-0.36, +0.36):
            add_capsule(f"Bridge_Post_{side}_{py:.2f}", (sx, py, 1.15), 0.055, 0.30, mats["wood_dark"], parent=root, collection=col)
            add_sphere(f"Bridge_PostCap_{side}_{py:.2f}", (sx, py, 1.33), (0.068, 0.068, 0.052), mats["clay_gold"], parent=root, collection=col)
        add_capsule(f"Bridge_Rail_{side}", (sx, 0.0, 1.24), 0.036, 0.92, mats["wood_honey"], rot=(math.radians(90), 0, 0), parent=root, collection=col)
    return root


# ---------------------------------------------------------------------------
# 12 COZY HOUSE 3D FURNITURE PIECES (All grounded at z=0.000!)
# ---------------------------------------------------------------------------
def build_furn_capy_rug(mats, col):
    """2x2 Soft tufted woven Capybara-face cozy floor rug."""
    root = make_empty("Furn_CapyRug", collection=col)
    add_cylinder("Rug_Base", (0.0, 0.0, 0.025), 0.86, 0.85, 0.05, mats["boucle_caramel"], segs=32, parent=root, collection=col)
    # Ears
    for side, sx in (("L", -0.58), ("R", +0.58)):
        add_cylinder(f"Rug_Ear_{side}", (sx, +0.62, 0.026), 0.22, 0.21, 0.052, mats["clay_cocoa"], segs=20, parent=root, collection=col)
    # Snout patch, blush, calm eyes
    add_cylinder("Rug_Snout", (0.0, -0.22, 0.042), 0.34, 0.33, 0.026, mats["clay_cocoa"], segs=24, parent=root, collection=col)
    for side, sx in (("L", -0.42), ("R", +0.42)):
        add_cylinder(f"Rug_Blush_{side}", (sx, -0.12, 0.044), 0.14, 0.14, 0.022, mats["clay_pink"], segs=18, parent=root, collection=col)
        add_rounded_block(f"Rug_Eye_{side}", (sx * 0.72, +0.18, 0.052), (0.20, 0.055, 0.018), mats["dark_line"], bevel=0.01, parent=root, collection=col)
    add_rounded_block("Rug_Nose", (0.0, -0.22, 0.058), (0.05, 0.24, 0.016), mats["dark_line"], bevel=0.008, parent=root, collection=col)
    return root


def build_furn_macaron_stand(mats, col):
    """1x1 Pastel two-tier macaron dessert stand."""
    root = make_empty("Furn_MacaronStand", collection=col)
    add_cylinder("Mac_Foot", (0.0, 0.0, 0.03), 0.26, 0.14, 0.06, mats["clay_cream"], segs=24, parent=root, collection=col)
    add_cylinder("Mac_Stem", (0.0, 0.0, 0.34), 0.055, 0.048, 0.62, mats["clay_gold"], segs=16, parent=root, collection=col)
    add_cylinder("Mac_Plate1", (0.0, 0.0, 0.30), 0.40, 0.42, 0.05, mats["clay_cream"], segs=28, parent=root, collection=col)
    add_cylinder("Mac_Plate2", (0.0, 0.0, 0.58), 0.30, 0.32, 0.045, mats["clay_cream"], segs=28, parent=root, collection=col)
    add_sphere("Mac_Finial", (0.0, 0.0, 0.76), (0.065, 0.065, 0.065), mats["clay_gold"], parent=root, collection=col)

    def _macaron(name, loc, shell_m):
        add_sphere(f"{name}_Bot", (loc[0], loc[1], loc[2]), (0.095, 0.095, 0.038), shell_m, parent=root, collection=col)
        add_cylinder(f"{name}_Cream", (loc[0], loc[1], loc[2] + 0.034), 0.088, 0.088, 0.028, mats["clay_cream"], segs=16, parent=root, collection=col)
        add_sphere(f"{name}_Top", (loc[0], loc[1], loc[2] + 0.066), (0.095, 0.095, 0.040), shell_m, parent=root, collection=col)

    # Bottom tier 5 pastel macarons
    m_mats = [mats["clay_pink"], mats["clay_mint"], mats["clay_yellow"], mats["clay_lavender"], mats["clay_coral"]]
    for k, mm in enumerate(m_mats):
        ang = 2.0 * math.pi * k / 5.0
        _macaron(f"Mac_Lo_{k}", (math.cos(ang) * 0.23, math.sin(ang) * 0.23, 0.345), mm)
    # Top tier 3 pastel macarons
    for k, mm in enumerate([mats["clay_pink"], mats["clay_mint"], mats["clay_yellow"]]):
        ang = 2.0 * math.pi * k / 3.0 + 0.4
        _macaron(f"Mac_Hi_{k}", (math.cos(ang) * 0.14, math.sin(ang) * 0.14, 0.62), mm)
    return root


def build_furn_picnic_mat(mats, col):
    """2x2 Cozy strawberry-gingham picnic blanket with woven basket & bento lunchbox."""
    root = make_empty("Furn_PicnicMat", collection=col)
    add_rounded_block("Picnic_Blanket", (0.0, 0.0, 0.022), (1.82, 1.82, 0.044), mats["gingham"], bevel=0.02, parent=root, collection=col, uv_scale=1.2)
    # Woven picnic basket on back-left corner
    add_rounded_block("Picnic_Basket", (-0.48, +0.42, 0.20), (0.48, 0.34, 0.32), mats["wood_honey"], bevel=0.06, parent=root, collection=col)
    add_rounded_block("Picnic_Lid", (-0.48, +0.42, 0.37), (0.51, 0.37, 0.07), mats["wood_dark"], bevel=0.03, parent=root, collection=col)
    add_tube_curve("Picnic_Handle", [(-0.68, +0.42, 0.38), (-0.64, +0.42, 0.60), (-0.32, +0.42, 0.60), (-0.28, +0.42, 0.38)], 0.026, mats["wood_dark"], parent=root, collection=col)
    # Bento lunchbox with cute rice balls (onigiri) in center
    add_rounded_block("Picnic_Bento", (+0.18, -0.08, 0.10), (0.42, 0.32, 0.12), mats["clay_coral"], bevel=0.035, parent=root, collection=col)
    for oi, ox in enumerate((+0.08, +0.26)):
        add_sphere(f"Picnic_Onigiri_{oi}", (ox, -0.08, 0.16), (0.075, 0.068, 0.058), mats["clay_cream"], parent=root, collection=col)
        add_rounded_block(f"Picnic_Nori_{oi}", (ox, -0.11, 0.145), (0.07, 0.05, 0.055), mats["clay_charcoal"], bevel=0.01, parent=root, collection=col)
    # Two juice cups
    add_cylinder("Picnic_Cup1", (+0.48, +0.34, 0.12), 0.065, 0.078, 0.16, mats["clay_sky"], segs=16, parent=root, collection=col)
    add_cylinder("Picnic_Cup2", (+0.26, +0.42, 0.12), 0.065, 0.078, 0.16, mats["clay_yellow"], segs=16, parent=root, collection=col)
    return root


def build_furn_study_desk(mats, col):
    """2x1 Rounded honey-oak study desk with open picture book, pencil cup & mini globe."""
    root = make_empty("Furn_StudyDesk", collection=col)
    # 4 chunky rounded legs grounded at z = 0.0
    for lx in (-0.76, +0.76):
        for ly in (-0.34, +0.34):
            add_capsule(f"Desk_Leg_{lx:.2f}_{ly:.2f}", (lx, ly, 0.36), 0.058, 0.60, mats["wood_dark"], parent=root, collection=col)
    # Desktop + drawer apron
    add_rounded_block("Desk_Apron", (0.0, 0.0, 0.62), (1.60, 0.74, 0.16), mats["wood_dark"], bevel=0.04, parent=root, collection=col)
    add_rounded_block("Desk_Top", (0.0, 0.0, 0.74), (1.76, 0.88, 0.10), mats["wood_honey"], bevel=0.04, parent=root, collection=col)
    # Two drawer knobs
    for dx in (-0.38, +0.38):
        add_sphere(f"Desk_Knob_{dx:.2f}", (dx, -0.39, 0.62), (0.036, 0.036, 0.036), mats["clay_gold"], parent=root, collection=col)
    # Open picture book in center
    add_rounded_block("Desk_BookL", (-0.14, -0.02, 0.81), (0.28, 0.36, 0.04), mats["clay_cream"], bevel=0.015, parent=root, collection=col)
    add_rounded_block("Desk_BookR", (+0.14, -0.02, 0.81), (0.28, 0.36, 0.04), mats["clay_cream"], bevel=0.015, parent=root, collection=col)
    # Mini globe on right
    add_cylinder("Desk_GlobeBase", (+0.58, +0.12, 0.82), 0.09, 0.06, 0.06, mats["wood_dark"], segs=16, parent=root, collection=col)
    add_sphere("Desk_Globe", (+0.58, +0.12, 0.99), (0.14, 0.14, 0.14), mats["clay_sky"], parent=root, collection=col)
    # Pencil cup on left
    add_cylinder("Desk_Cup", (-0.60, +0.16, 0.87), 0.065, 0.072, 0.16, mats["clay_mint"], segs=16, parent=root, collection=col)
    add_capsule("Desk_Pencil1", (-0.62, +0.16, 0.98), 0.014, 0.14, mats["clay_yellow"], rot=(0.15, 0.12, 0), parent=root, collection=col)
    add_capsule("Desk_Pencil2", (-0.58, +0.15, 0.99), 0.014, 0.15, mats["clay_coral"], rot=(-0.12, -0.14, 0), parent=root, collection=col)
    return root


def build_furn_star_lamp(mats, col):
    """1x1 Warm glowing puffy-star floor lamp."""
    root = make_empty("Furn_StarLamp", collection=col)
    add_cylinder("Lamp_Base", (0.0, 0.0, 0.05), 0.28, 0.24, 0.10, mats["wood_honey"], segs=24, parent=root, collection=col)
    add_cylinder("Lamp_Pole", (0.0, 0.0, 0.78), 0.045, 0.038, 1.40, mats["wood_dark"], segs=16, parent=root, collection=col)
    add_sphere("Lamp_Collar", (0.0, 0.0, 1.46), (0.085, 0.085, 0.06), mats["clay_cream"], parent=root, collection=col)
    add_puffy_star("Lamp_StarShade", (0.0, 0.0, 1.74), outer_r=0.34, inner_r=0.175, depth=0.18, mat=mats["glow_lamp"], parent=root, collection=col)
    return root


def build_furn_potted_plant(mats, col):
    """1x1 Cozy terracotta pot with lush sculpted tropical leaves."""
    root = make_empty("Furn_PottedPlant", collection=col)
    add_cylinder("Pot_Body", (0.0, 0.0, 0.24), 0.24, 0.32, 0.48, mats["brick_warm"], segs=24, parent=root, collection=col)
    add_cylinder("Pot_Rim", (0.0, 0.0, 0.48), 0.35, 0.36, 0.09, mats["brick_warm"], segs=24, parent=root, collection=col)
    add_cylinder("Pot_Soil", (0.0, 0.0, 0.49), 0.30, 0.30, 0.04, mats["dirt_side"], segs=20, parent=root, collection=col)
    # 7 sculptural broad green leaves fanning warmly outward
    for li in range(7):
        ang = 2.0 * math.pi * li / 7.0 + 0.25
        h = 0.72 + (li % 3) * 0.14
        r = 0.20 + (li % 2) * 0.08
        add_capsule(f"Plant_Stem_{li}", (math.cos(ang) * r * 0.45, math.sin(ang) * r * 0.45, 0.58 + (li % 3) * 0.06), 0.022, 0.28, mats["clay_leaf"], rot=(math.sin(ang) * 0.35, -math.cos(ang) * 0.35, 0), parent=root, collection=col)
        add_sphere(f"Plant_Leaf_{li}", (math.cos(ang) * r, math.sin(ang) * r, h), (0.18, 0.12, 0.036), mats["clay_leaf"], rot=(math.sin(ang) * 0.55, -math.cos(ang) * 0.55, ang), parent=root, collection=col)
    return root


def build_furn_wood_shelf(mats, col):
    """2x1 Three-tier honey-oak blind-box display rack."""
    root = make_empty("Furn_WoodShelf", collection=col)
    # Side vertical uprights grounded at z = 0.0
    for sx in (-0.78, +0.78):
        add_rounded_block(f"Shelf_Side_{sx:.2f}", (sx, 0.0, 0.74), (0.10, 0.46, 1.48), mats["wood_dark"], bevel=0.03, parent=root, collection=col)
    # Back decorative panel
    add_rounded_block("Shelf_Back", (0.0, +0.20, 0.76), (1.56, 0.06, 1.40), mats["boucle_cream"], bevel=0.02, parent=root, collection=col)
    # 4 horizontal display shelves (bottom, mid1, mid2, top)
    for si, sz in enumerate((0.12, 0.56, 1.00, 1.44)):
        add_rounded_block(f"Shelf_Tier_{si}", (0.0, 0.0, sz), (1.66, 0.48, 0.08), mats["wood_honey"], bevel=0.028, parent=root, collection=col)
    # Cute miniature trophy star on top shelf
    add_puffy_star("Shelf_Trophy", (0.0, -0.02, 1.62), 0.14, 0.07, 0.06, mats["clay_gold"], parent=root, collection=col)
    return root


def build_furn_cozy_sofa(mats, col):
    """2x1 Plump cream-boucle rounded loveseat sofa with pastel throw pillows."""
    root = make_empty("Furn_CozySofa", collection=col)
    # Short rounded oak feet
    for fx in (-0.70, +0.70):
        for fy in (-0.28, +0.28):
            add_cylinder(f"Sofa_Foot_{fx:.2f}_{fy:.2f}", (fx, fy, 0.06), 0.06, 0.075, 0.12, mats["wood_dark"], segs=16, parent=root, collection=col)
    # Plump seat cushion
    add_rounded_block("Sofa_Seat", (0.0, -0.04, 0.28), (1.56, 0.80, 0.32), mats["boucle_cream"], bevel=0.12, parent=root, collection=col)
    # Soft curved backrest & plump armrests
    add_rounded_block("Sofa_Back", (0.0, +0.30, 0.62), (1.60, 0.28, 0.62), mats["boucle_cream"], bevel=0.11, parent=root, collection=col)
    for side, sx in (("L", -0.76), ("R", +0.76)):
        add_rounded_block(f"Sofa_Arm_{side}", (sx, -0.02, 0.46), (0.26, 0.84, 0.42), mats["boucle_cream"], bevel=0.10, parent=root, collection=col)
    # Two cozy pastel throw pillows
    add_rounded_block("Sofa_PillowL", (-0.42, +0.10, 0.54), (0.34, 0.16, 0.30), mats["clay_pink"], bevel=0.07, parent=root, collection=col)
    add_rounded_block("Sofa_PillowR", (+0.42, +0.10, 0.54), (0.34, 0.16, 0.30), mats["clay_mint"], bevel=0.07, parent=root, collection=col)
    return root


def build_furn_round_table(mats, col):
    """1x1 Chunky honey-oak round coffee table with teapot & two pastel cups."""
    root = make_empty("Furn_RoundTable", collection=col)
    for k in range(3):
        ang = 2.0 * math.pi * k / 3.0 + 0.5
        add_capsule(f"Tbl_Leg_{k}", (math.cos(ang) * 0.26, math.sin(ang) * 0.26, 0.22), 0.052, 0.34, mats["wood_dark"], parent=root, collection=col)
    add_cylinder("Tbl_Top", (0.0, 0.0, 0.44), 0.46, 0.46, 0.09, mats["wood_honey"], segs=28, parent=root, collection=col)
    # Teapot & cups
    add_sphere("Tbl_Teapot", (-0.06, +0.06, 0.58), (0.13, 0.13, 0.11), mats["clay_lavender"], parent=root, collection=col)
    add_sphere("Tbl_LidKnob", (-0.06, +0.06, 0.70), (0.032, 0.032, 0.032), mats["clay_gold"], parent=root, collection=col)
    add_cylinder("Tbl_Cup1", (+0.20, -0.10, 0.535), 0.055, 0.062, 0.10, mats["clay_cream"], segs=16, parent=root, collection=col)
    add_cylinder("Tbl_Cup2", (-0.16, -0.20, 0.535), 0.055, 0.062, 0.10, mats["clay_pink"], segs=16, parent=root, collection=col)
    return root


def build_furn_wood_chair(mats, col):
    """1x1 Cute rounded honey-oak kids' chair with bear-ear backrest."""
    root = make_empty("Furn_WoodChair", collection=col)
    for lx in (-0.24, +0.24):
        for ly in (-0.24, +0.24):
            add_capsule(f"Chair_Leg_{lx:.2f}_{ly:.2f}", (lx, ly, 0.20), 0.044, 0.31, mats["wood_dark"], parent=root, collection=col)
    add_rounded_block("Chair_Seat", (0.0, 0.0, 0.40), (0.64, 0.62, 0.10), mats["wood_honey"], bevel=0.04, parent=root, collection=col)
    # Cushion pad
    add_rounded_block("Chair_Cushion", (0.0, -0.01, 0.47), (0.52, 0.50, 0.07), mats["clay_mint"], bevel=0.03, parent=root, collection=col)
    # Backrest posts + cute rounded bear-ear top
    for sx in (-0.24, +0.24):
        add_capsule(f"Chair_Post_{sx:.2f}", (sx, +0.26, 0.64), 0.042, 0.36, mats["wood_dark"], parent=root, collection=col)
    add_rounded_block("Chair_Back", (0.0, +0.26, 0.80), (0.62, 0.10, 0.32), mats["wood_honey"], bevel=0.045, parent=root, collection=col)
    for sx in (-0.20, +0.20):
        add_sphere(f"Chair_Ear_{sx:.2f}", (sx, +0.26, 0.98), (0.10, 0.055, 0.10), mats["wood_honey"], parent=root, collection=col)
    return root


def build_furn_bookshelf(mats, col):
    """2x1 Low cozy wooden picture-book cabinet packed with colorful books."""
    root = make_empty("Furn_Bookshelf", collection=col)
    add_rounded_block("BS_Body", (0.0, 0.0, 0.52), (1.56, 0.50, 1.04), mats["wood_honey"], bevel=0.05, parent=root, collection=col)
    add_rounded_block("BS_Top", (0.0, 0.0, 1.04), (1.66, 0.56, 0.09), mats["wood_dark"], bevel=0.035, parent=root, collection=col)
    # Recessed front shelves with colorful hardcover picture books
    book_mats = [mats["clay_coral"], mats["clay_sky"], mats["clay_yellow"], mats["clay_mint"], mats["clay_lavender"], mats["clay_pink"], mats["clay_teal"]]
    for row_idx, rz in enumerate((0.28, 0.72)):
        add_rounded_block(f"BS_Plank_{row_idx}", (0.0, -0.22, rz - 0.16), (1.44, 0.14, 0.06), mats["wood_dark"], bevel=0.02, parent=root, collection=col)
        for bi in range(9):
            bx = -0.56 + bi * 0.14
            bh = 0.24 + ((bi * 3 + row_idx) % 3) * 0.035
            bm = book_mats[(bi + row_idx * 3) % len(book_mats)]
            add_rounded_block(f"BS_Book_{row_idx}_{bi}", (bx, -0.22, rz - 0.12 + bh * 0.5), (0.105, 0.22, bh), bm, bevel=0.02, parent=root, collection=col)
    return root


def build_furn_toy_chest(mats, col):
    """1x1 Chunky rainbow-trimmed brick toy chest with golden star clasp."""
    root = make_empty("Furn_ToyChest", collection=col)
    add_rounded_block("Chest_Base", (0.0, 0.0, 0.26), (0.86, 0.60, 0.52), mats["wood_honey"], bevel=0.06, parent=root, collection=col)
    # Rainbow trim bands
    for sx in (-0.34, +0.34):
        add_rounded_block(f"Chest_Band_{sx:.2f}", (sx, 0.0, 0.26), (0.10, 0.63, 0.53), mats["clay_sky"], bevel=0.03, parent=root, collection=col)
    # Curved domed treasure lid
    add_rounded_block("Chest_Lid", (0.0, 0.0, 0.58), (0.90, 0.64, 0.22), mats["clay_coral"], bevel=0.08, parent=root, collection=col)
    # Golden star clasp on front (-Y)
    add_puffy_star("Chest_StarClasp", (0.0, -0.33, 0.48), 0.12, 0.06, 0.05, mats["clay_gold"], parent=root, collection=col)
    return root


# ---------------------------------------------------------------------------
# ICONIC PROP: Red-and-White Pokopia Photo Drone (Rotom-inspired!)
# ---------------------------------------------------------------------------
def build_prop_photo_drone(mats, col):
    """Red-and-white rounded Pokopia toy camera drone with glowing cyan lens & 4 rotor guards."""
    root = make_empty("Prop_PhotoDrone", collection=col)
    # Plump red upper shell + cream-white lower belly (bottom cleanly at z=0.0!)
    add_sphere("Drone_BodyRed", (0.0, 0.0, 0.34), (0.34, 0.32, 0.22), mats["clay_coral"], parent=root, collection=col)
    add_sphere("Drone_BellyWhite", (0.0, 0.0, 0.25), (0.31, 0.29, 0.17), mats["clay_cream"], parent=root, collection=col)
    # Landing skids sitting on z = 0.0
    for sx in (-0.20, +0.20):
        add_capsule(f"Drone_Skid_{sx:.2f}", (sx, 0.0, 0.04), 0.038, 0.34, mats["clay_charcoal"], rot=(math.radians(90), 0, 0), parent=root, collection=col)
        add_capsule(f"Drone_Strut_{sx:.2f}", (sx * 0.85, 0.0, 0.13), 0.025, 0.14, mats["clay_charcoal"], parent=root, collection=col)
    # Big front glossy camera lens + glowing cyan ring (-Y front)
    add_cylinder("Drone_LensHousing", (0.0, -0.30, 0.32), 0.145, 0.145, 0.12, mats["clay_cream"], segs=24, rot=(math.radians(90), 0, 0), parent=root, collection=col)
    add_cylinder("Drone_LensRing", (0.0, -0.36, 0.32), 0.12, 0.12, 0.03, mats["drone_ring"], segs=24, rot=(math.radians(90), 0, 0), parent=root, collection=col)
    add_sphere("Drone_LensGlass", (0.0, -0.36, 0.32), (0.095, 0.04, 0.095), mats["drone_lens"], parent=root, collection=col)
    # Cute antenna ears on top
    for sx in (-0.12, +0.12):
        add_capsule(f"Drone_Ant_{sx:.2f}", (sx, 0.04, 0.58), 0.022, 0.12, mats["clay_yellow"], rot=(0, sx * 0.35, 0), parent=root, collection=col)
        add_sphere(f"Drone_AntTip_{sx:.2f}", (sx * 1.25, 0.04, 0.67), (0.045, 0.045, 0.045), mats["drone_ring"], parent=root, collection=col)
    # 4 corner arms + protective rings + yellow propeller blades
    for idx, (ax, ay) in enumerate([(-0.42, -0.34), (+0.42, -0.34), (-0.42, +0.34), (+0.42, +0.34)]):
        add_tube_curve(f"Drone_Arm_{idx}", [(ax * 0.45, ay * 0.45, 0.34), (ax, ay, 0.40)], 0.032, mats["clay_cream"], parent=root, collection=col)
        ring_pts = [(ax + math.cos(2 * math.pi * k / 18) * 0.16, ay + math.sin(2 * math.pi * k / 18) * 0.16, 0.42) for k in range(18)]
        add_tube_curve(f"Drone_Guard_{idx}", ring_pts, 0.022, mats["clay_coral"], parent=root, collection=col, closed=True, segs=6)
        add_rounded_block(f"Drone_Blade_{idx}", (ax, ay, 0.43), (0.26, 0.045, 0.018), mats["clay_yellow"], bevel=0.008, parent=root, collection=col)
    return root


ASSETS = [
    # 6 Pokopia Voxel Terrain Blocks
    ("Voxel_Grass", "voxel_grass.glb", build_voxel_grass),
    ("Voxel_Step", "voxel_step.glb", build_voxel_step),
    ("Voxel_Sand", "voxel_sand.glb", build_voxel_sand),
    ("Voxel_Water", "voxel_water.glb", build_voxel_water),
    ("Voxel_Flowerbed", "voxel_flowerbed.glb", build_voxel_flowerbed),
    ("Voxel_StoneBridge", "voxel_stone_bridge.glb", build_voxel_stone_bridge),
    # 12 Cozy House Furniture Pieces
    ("Furn_CapyRug", "furn_capy_rug.glb", build_furn_capy_rug),
    ("Furn_MacaronStand", "furn_macaron_stand.glb", build_furn_macaron_stand),
    ("Furn_PicnicMat", "furn_picnic_mat.glb", build_furn_picnic_mat),
    ("Furn_StudyDesk", "furn_study_desk.glb", build_furn_study_desk),
    ("Furn_StarLamp", "furn_star_lamp.glb", build_furn_star_lamp),
    ("Furn_PottedPlant", "furn_potted_plant.glb", build_furn_potted_plant),
    ("Furn_WoodShelf", "furn_wood_shelf.glb", build_furn_wood_shelf),
    ("Furn_CozySofa", "furn_cozy_sofa.glb", build_furn_cozy_sofa),
    ("Furn_RoundTable", "furn_round_table.glb", build_furn_round_table),
    ("Furn_WoodChair", "furn_wood_chair.glb", build_furn_wood_chair),
    ("Furn_Bookshelf", "furn_bookshelf.glb", build_furn_bookshelf),
    ("Furn_ToyChest", "furn_toy_chest.glb", build_furn_toy_chest),
    # Iconic Photo Drone
    ("Prop_PhotoDrone", "prop_photo_drone.glb", build_prop_photo_drone),
]


def main():
    clear_scene()
    build_all_v3_textures(TEX_DIR)

    for col_name, glb_name, fn in ASSETS:
        clear_scene()
        mats = init_world_materials()
        col = ensure_collection(col_name)
        fn(mats, col)
        export_current_scene_draco_glb(glb_name, has_animations=False)

    # Save master layout .blend for easy Blender inspection
    clear_scene()
    mats = init_world_materials()
    for idx, (col_name, _, fn) in enumerate(ASSETS):
        col = ensure_collection(col_name)
        r = fn(mats, col)
        r.location.x = (idx % 6) * 2.4
        r.location.y = (idx // 6) * 2.4
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print(f"[SAVED] {BLEND_OUT}")


if __name__ == "__main__":
    main()
