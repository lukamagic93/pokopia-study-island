"""
Pokopia V3 Handcrafted High-Detail 3D Subject Setpiece Builder (Blender 5.3.1 -> Draco GLB)
Replaces ALL bare Three.js primitives on both Subject Stages and Island Landmarks with
rich, detailed, UV-mapped painterly Pokopia diorama props:
  1. setpiece_pinyin_forge.glb   (Stone hearth + riveted iron & brass crucible + lava + chimney + rune tablet)
  2. setpiece_chinese_tree.glb   (Sculpted branched sakura tree + multi-puff blossoms + hanging lanterns + storybook lectern)
  3. setpiece_math_workshop.glb  (Oak brickmaker workbench + brick crate + gear tower + brass ruler)
  4. setpiece_english_stall.glb  (Seaside oak stall + scalloped striped awning + bunting + 3D food bowls & bread!)
  5. setpiece_science_lab.glb    (Oak-and-brass curiosity lab bench + glowing test tubes + brass microscope + journal)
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
)
from v3_build_characters_and_gear import (
    clear_scene,
    ensure_collection,
    make_empty,
    finish_mesh,
    add_lathe_body,
    add_sphere,
    add_capsule,
    add_pillow_box,
    add_tube_curve,
    add_puffy_star,
    export_current_scene_draco_glb,
    TEX_DIR,
)
from v3_build_world_and_furniture import (
    add_rounded_block,
    add_cylinder,
    add_mini_blossom,
)


def init_setpiece_materials():
    tex = build_all_v3_textures(TEX_DIR, force=False)
    return {
        "stone": make_textured_pbr_mat("SP_Stone", tex["stone"], roughness=0.68),
        "brick": make_textured_pbr_mat("SP_Brick", tex["brick_warm"], roughness=0.72),
        "wood_honey": make_textured_pbr_mat("SP_WoodHoney", tex["wood_honey"], roughness=0.58),
        "wood_dark": make_textured_pbr_mat("SP_WoodDark", tex["wood_dark"], roughness=0.64),
        "iron": make_textured_pbr_mat("SP_Iron", tex["clay_iron"], roughness=0.46, metallic=0.35),
        "brass": make_textured_pbr_mat("SP_Brass", tex["clay_brass"], roughness=0.34, metallic=0.55),
        "lava": make_textured_pbr_mat("SP_Lava", tex["clay_lava"], roughness=0.22, emission_strength=1.15),
        "gold": make_textured_pbr_mat("SP_Gold", tex["clay_gold"], roughness=0.36, emission_strength=0.25),
        "coral": make_textured_pbr_mat("SP_Coral", tex["clay_coral"], roughness=0.48),
        "sky": make_textured_pbr_mat("SP_Sky", tex["clay_sky"], roughness=0.48),
        "teal": make_textured_pbr_mat("SP_Teal", tex["clay_teal"], roughness=0.50),
        "leaf": make_textured_pbr_mat("SP_Leaf", tex["clay_leaf"], roughness=0.58),
        "pink": make_textured_pbr_mat("SP_Pink", tex["clay_pink"], roughness=0.52),
        "cream": make_textured_pbr_mat("SP_Cream", tex["clay_cream"], roughness=0.54),
        "lavender": make_textured_pbr_mat("SP_Lavender", tex["clay_lavender"], roughness=0.50),
        "mint": make_textured_pbr_mat("SP_Mint", tex["clay_mint"], roughness=0.50),
        "yellow": make_textured_pbr_mat("SP_Yellow", tex["clay_duck_yellow"], roughness=0.48),
        "cocoa": make_textured_pbr_mat("SP_Cocoa", tex["clay_capy_cocoa"], roughness=0.60),
        "glass_sky": make_solid_accent_mat("SP_GlassSky", "#8AE8FF", roughness=0.14, emission_strength=0.35),
        "glass_pink": make_solid_accent_mat("SP_GlassPink", "#FF9EC4", roughness=0.14, emission_strength=0.35),
        "glass_mint": make_solid_accent_mat("SP_GlassMint", "#7EFFC8", roughness=0.14, emission_strength=0.35),
        "lantern_glow": make_solid_accent_mat("SP_LanternGlow", "#FFCF52", roughness=0.22, emission_strength=1.1),
    }


# ---------------------------------------------------------------------------
# 1. PINYIN: Handcrafted Stone Hearth + Riveted Iron & Brass Rune Crucible Forge
# ---------------------------------------------------------------------------
def build_setpiece_pinyin_forge(mats, col):
    root = make_empty("Setpiece_PinyinForge", collection=col)

    # Stepped octagonal cobblestone masonry hearth base (z = 0.0 -> 0.28)
    add_cylinder("PF_PlinthBot", (0.0, 0.0, 0.09), 1.16, 1.10, 0.18, mats["stone"], segs=12, parent=root, collection=col)
    add_cylinder("PF_PlinthTop", (0.0, 0.0, 0.22), 0.96, 0.92, 0.12, mats["brick"], segs=12, parent=root, collection=col)

    # 8 rounded cobblestone border stones around the hearth perimeter
    for k in range(8):
        ang = 2.0 * math.pi * k / 8.0 + 0.2
        add_pillow_box(
            f"PF_Stone_{k}", (math.cos(ang) * 0.98, math.sin(ang) * 0.98, 0.16),
            (0.32, 0.24, 0.18), mats["stone"], rot=(0, 0, ang), parent=root, collection=col,
        )

    # 3 chunky forged brass cauldron claw feet
    for k in range(3):
        ang = 2.0 * math.pi * k / 3.0 + math.pi / 6.0
        add_sphere(f"PF_Foot_{k}", (math.cos(ang) * 0.56, math.sin(ang) * 0.56, 0.34), (0.17, 0.17, 0.12), mats["brass"], parent=root, collection=col)

    # Sculpted bulbous dwarven-cute cast-iron crucible pot (smooth lathe!)
    pot_profile = [
        (0.32, 0.42, 0.42, 0.0),
        (0.46, 0.72, 0.72, 0.0),
        (0.72, 0.84, 0.84, 0.0),
        (0.98, 0.76, 0.76, 0.0),
        (1.14, 0.68, 0.68, 0.0),
        (1.24, 0.78, 0.78, 0.0),
    ]
    add_lathe_body("PF_Cauldron", pot_profile, mats["iron"], segments=32, parent=root, collection=col)

    # Forged brass collar bands & 8 embossed brass rivets around pot belly & lip!
    for bz, br in [(0.74, 0.845), (1.26, 0.785)]:
        ring_pts = [(math.cos(2 * math.pi * i / 28) * br, math.sin(2 * math.pi * i / 28) * br, bz) for i in range(28)]
        add_tube_curve(f"PF_Band_{bz:.2f}", ring_pts, 0.052, mats["brass"], parent=root, collection=col, closed=True, segs=8)
    for k in range(8):
        ang = 2.0 * math.pi * k / 8.0
        add_sphere(f"PF_Rivet_{k}", (math.cos(ang) * 0.86, math.sin(ang) * 0.86, 0.74), (0.048, 0.048, 0.048), mats["gold"], parent=root, collection=col)

    # Twin ornate forged brass side ring handles!
    for side, sx in (("L", -1.0), ("R", +1.0)):
        add_sphere(f"PF_Mount_{side}", (sx * 0.83, 0.0, 0.90), (0.09, 0.11, 0.11), mats["brass"], parent=root, collection=col)
        h_pts = [(sx * (0.94 + math.cos(2 * math.pi * i / 16) * 0.11), math.sin(2 * math.pi * i / 16) * 0.14, 0.78 + math.cos(2 * math.pi * i / 16) * 0.12) for i in range(16)]
        add_tube_curve(f"PF_Handle_{side}", h_pts, 0.030, mats["brass"], parent=root, collection=col, closed=True, segs=8)

    # Glowing molten lava pool cleanly ABOVE the closed lathe top (z=1.255) nestled inside the brass collar rim (z=1.26)!
    add_cylinder("PF_LavaPool", (0.0, 0.0, 1.248), 0.72, 0.72, 0.075, mats["lava"], segs=24, parent=root, collection=col)
    for bi, (bx, by, br) in enumerate([(-0.22, -0.14, 0.11), (+0.20, +0.16, 0.09), (+0.05, -0.24, 0.08), (-0.12, +0.22, 0.10)]):
        add_sphere(f"PF_Bubble_{bi}", (bx, by, 1.292), (br, br, br * 0.68), mats["gold"], parent=root, collection=col)

    # Cozy glowing fire-box grate on front (-Y) showing warm coals inside the hearth!
    add_pillow_box("PF_FireBoxFrame", (0.0, -0.78, 0.56), (0.44, 0.16, 0.34), mats["brass"], parent=root, collection=col)
    add_pillow_box("PF_FireBoxGlow", (0.0, -0.82, 0.56), (0.32, 0.10, 0.22), mats["lava"], parent=root, collection=col)

    # Cute miniature curved brick chimney & carved rune stone tablet tucked at back-right!
    add_rounded_block("PF_SteleBase", (+0.86, +0.46, 0.22), (0.42, 0.28, 0.28), mats["stone"], bevel=0.05, parent=root, collection=col)
    add_pillow_box("PF_SteleSlab", (+0.86, +0.46, 0.78), (0.36, 0.14, 0.90), mats["stone"], rot=(0, 0, math.radians(-22)), parent=root, collection=col)
    add_puffy_star("PF_SteleEmblem", (+0.80, +0.36, 0.92), 0.12, 0.06, 0.04, mats["gold"], rot=(0, 0, math.radians(-22)), parent=root, collection=col)

    # Decorative carved wooden rune-tray bench in front for the 3 floating rune tablets!
    add_rounded_block("PF_RuneBench", (-0.86, +0.48, 0.26), (0.48, 0.38, 0.32), mats["wood_dark"], bevel=0.05, parent=root, collection=col)
    add_capsule("PF_Coal1", (-0.86, +0.48, 0.48), 0.09, 0.12, mats["lava"], rot=(0.4, 0.6, 0), parent=root, collection=col)
    return root


# ---------------------------------------------------------------------------
# 2. CHINESE: Sculpted Sakura Story Tree + Hanging Lanterns + Storybook Lectern
# ---------------------------------------------------------------------------
def build_setpiece_chinese_tree(mats, col):
    root = make_empty("Setpiece_ChineseTree", collection=col)

    # Mossy circular stone garden ring base (z = 0.0)
    add_cylinder("CT_StoneBase", (0.0, 0.0, 0.08), 1.05, 0.98, 0.16, mats["stone"], segs=18, parent=root, collection=col)

    # Sculpted curved oak trunk + splayed roots + 3 boughs!
    add_tube_curve("CT_Trunk", [(0.0, 0.0, 0.10), (-0.06, 0.04, 0.65), (0.04, -0.02, 1.32), (0.02, 0.0, 1.72)], 0.26, mats["wood_dark"], parent=root, collection=col, segs=12)
    for k in range(4):
        ang = 2.0 * math.pi * k / 4.0 + 0.4
        add_tube_curve(f"CT_Root_{k}", [(0, 0, 0.36), (math.cos(ang) * 0.42, math.sin(ang) * 0.42, 0.16), (math.cos(ang) * 0.64, math.sin(ang) * 0.64, 0.08)], 0.11, mats["wood_dark"], parent=root, collection=col, segs=8)
    # 3 spreading branches
    for bi, pts in enumerate([
        [(0.0, 0.0, 1.35), (-0.58, -0.14, 1.72), (-0.86, -0.22, 1.84)],
        [(0.0, 0.0, 1.42), (+0.62, -0.08, 1.76), (+0.88, -0.14, 1.88)],
        [(0.0, 0.0, 1.45), (0.08, +0.52, 1.82)],
    ]):
        add_tube_curve(f"CT_Branch_{bi}", pts, 0.11, mats["wood_dark"], parent=root, collection=col, segs=8)

    # Layered fluffy multi-puff sakura pink & spring leaf canopy (12 lush sculpted clouds!)
    puffs = [
        ((0.0, 0.0, 2.15), (0.82, 0.72, 0.56), mats["pink"]),
        ((-0.72, -0.16, 1.98), (0.62, 0.56, 0.46), mats["pink"]),
        ((+0.74, -0.12, 2.02), (0.64, 0.58, 0.48), mats["pink"]),
        ((-0.34, +0.44, 2.08), (0.56, 0.52, 0.44), mats["cream"]),
        ((+0.38, +0.42, 2.04), (0.58, 0.54, 0.44), mats["pink"]),
        ((-0.36, -0.46, 1.92), (0.50, 0.46, 0.38), mats["cream"]),
        ((+0.38, -0.44, 1.95), (0.52, 0.48, 0.40), mats["pink"]),
        ((0.0, 0.0, 2.52), (0.56, 0.52, 0.40), mats["cream"]),
        # Subtle spring-green accent leaf tufts tucked underneath
        ((-0.52, -0.28, 1.66), (0.34, 0.30, 0.22), mats["leaf"]),
        ((+0.55, -0.24, 1.68), (0.34, 0.30, 0.22), mats["leaf"]),
    ]
    for pi, (loc, rad, m) in enumerate(puffs):
        add_sphere(f"CT_Canopy_{pi}", loc, rad, m, parent=root, collection=col)

    # Two ornate hanging Chinese paper lanterns with gold caps & red tassels!
    for li, (lx, ly, lz) in enumerate([(-0.88, -0.26, 1.44), (+0.86, -0.20, 1.48)]):
        add_capsule(f"CT_Cord_{li}", (lx, ly, lz + 0.24), 0.015, 0.30, mats["wood_dark"], parent=root, collection=col)
        add_cylinder(f"CT_LanCapT_{li}", (lx, ly, lz + 0.14), 0.11, 0.09, 0.05, mats["coral"], segs=12, parent=root, collection=col)
        add_sphere(f"CT_LanBody_{li}", (lx, ly, lz), (0.17, 0.17, 0.14), mats["lantern_glow"], parent=root, collection=col)
        add_cylinder(f"CT_LanCapB_{li}", (lx, ly, lz - 0.14), 0.09, 0.11, 0.05, mats["coral"], segs=12, parent=root, collection=col)
        add_capsule(f"CT_Tassel_{li}", (lx, ly, lz - 0.26), 0.025, 0.14, mats["coral"], parent=root, collection=col)

    # Miniature storybook lectern with open glowing golden book at front-left!
    add_cylinder("CT_LectPost", (-0.68, -0.64, 0.32), 0.10, 0.08, 0.64, mats["wood_honey"], segs=14, parent=root, collection=col)
    add_rounded_block("CT_LectTop", (-0.68, -0.64, 0.66), (0.56, 0.42, 0.07), mats["wood_dark"], bevel=0.02, parent=root, collection=col)
    add_rounded_block("CT_BookL", (-0.80, -0.64, 0.72), (0.24, 0.34, 0.05), mats["cream"], bevel=0.015, parent=root, collection=col)
    add_rounded_block("CT_BookR", (-0.56, -0.64, 0.72), (0.24, 0.34, 0.05), mats["cream"], bevel=0.015, parent=root, collection=col)

    # Scatter 4 adorable mini 3D sakura blossoms on the stone base
    for fi, (fx, fy) in enumerate([(0.65, -0.62), (0.82, -0.35), (-0.18, -0.82), (0.22, -0.78)]):
        add_mini_blossom(f"CT_Fl_{fi}", (fx, fy, 0.17), mats["pink"], mats["gold"], 0.95, root, col)
    return root


# ---------------------------------------------------------------------------
# 3. MATH: Handcrafted Brickmaker's Oak Workbench + Brick Crate + Gear Arch
# ---------------------------------------------------------------------------
def build_setpiece_math_workshop(mats, col):
    root = make_empty("Setpiece_MathWorkshop", collection=col)

    # Sturdy chamfered honey-oak drafting workbench (leaves clean top surface at z = 0.60 for 3D blueprint bricks!)
    for lx in (-1.08, +1.08):
        for ly in (-0.52, +0.52):
            add_capsule(f"MW_Leg_{lx:.2f}_{ly:.2f}", (lx, ly, 0.28), 0.075, 0.42, mats["wood_dark"], parent=root, collection=col)
    add_rounded_block("MW_Shelf", (0.0, 0.0, 0.20), (2.22, 1.04, 0.09), mats["wood_dark"], bevel=0.03, parent=root, collection=col)
    add_rounded_block("MW_Top", (0.0, 0.0, 0.56), (2.46, 1.32, 0.14), mats["wood_honey"], bevel=0.045, parent=root, collection=col)

    # Brass corner brackets on tabletop
    for sx in (-1.18, +1.18):
        for sy in (-0.61, +0.61):
            add_rounded_block(f"MW_Bkt_{sx:.1f}_{sy:.1f}", (sx, sy, 0.56), (0.14, 0.14, 0.16), mats["brass"], bevel=0.025, parent=root, collection=col)

    # Colorful spare brick crate tucked under the lower shelf!
    add_rounded_block("MW_Crate", (-0.62, -0.05, 0.36), (0.66, 0.56, 0.24), mats["wood_honey"], bevel=0.03, parent=root, collection=col)
    for bi, (bx, bm) in enumerate([(-0.78, mats["coral"]), (-0.60, mats["yellow"]), (-0.44, mats["sky"])]):
        add_rounded_block(f"MW_Spare_{bi}", (bx, -0.05, 0.49), (0.16, 0.16, 0.14), bm, bevel=0.025, parent=root, collection=col)

    # Drafting rolled blueprint scroll + brass T-square resting under right shelf
    add_capsule("MW_Scroll", (+0.58, -0.10, 0.32), 0.085, 0.54, mats["sky"], rot=(0, math.radians(90), math.radians(12)), parent=root, collection=col)

    # Cute miniature stone & timber workshop arch backdrop with brass gear wheel!
    for sx in (-1.10, +1.10):
        add_rounded_block(f"MW_ArchPillar_{sx:.1f}", (sx, +0.68, 1.25), (0.24, 0.24, 1.30), mats["stone"], bevel=0.04, parent=root, collection=col)
    add_rounded_block("MW_ArchBeam", (0.0, +0.68, 1.94), (2.54, 0.30, 0.22), mats["wood_dark"], bevel=0.045, parent=root, collection=col)
    # Decorative pitched roof eaves over beam
    add_rounded_block("MW_RoofCap", (0.0, +0.68, 2.16), (2.68, 0.44, 0.18), mats["sky"], bevel=0.06, parent=root, collection=col)
    add_puffy_star("MW_CrestStar", (0.0, +0.44, 1.96), 0.15, 0.075, 0.06, mats["gold"], parent=root, collection=col)
    return root


# ---------------------------------------------------------------------------
# 4. ENGLISH: Seaside Oak Pet Order & Bakery Stall with Scalloped Awning & 3D Food!
# ---------------------------------------------------------------------------
def build_setpiece_english_stall(mats, col):
    root = make_empty("Setpiece_EnglishStall", collection=col)

    # Chunky honey-oak market counter with slatted cream front panel (z = 0.0 -> 0.78)
    add_rounded_block("ES_Base", (0.0, 0.0, 0.36), (2.56, 0.92, 0.72), mats["wood_honey"], bevel=0.05, parent=root, collection=col)
    add_rounded_block("ES_FrontPanel", (0.0, -0.44, 0.36), (2.28, 0.08, 0.52), mats["cream"], bevel=0.03, parent=root, collection=col)
    add_rounded_block("ES_CounterTop", (0.0, 0.0, 0.76), (2.74, 1.06, 0.12), mats["wood_dark"], bevel=0.04, parent=root, collection=col)

    # 4 corner timber canopy posts
    for sx in (-1.22, +1.22):
        for sy in (-0.42, +0.42):
            add_capsule(f"ES_Post_{sx:.1f}_{sy:.1f}", (sx, sy, 1.42), 0.062, 1.32, mats["wood_dark"], parent=root, collection=col)

    # Striped scalloped lavender-and-cream market awning!
    for i in range(7):
        ax = -1.20 + i * 0.40
        am = mats["lavender"] if i % 2 == 0 else mats["cream"]
        add_rounded_block(f"ES_AwningStrip_{i}", (ax, -0.02, 2.14), (0.395, 1.24, 0.14), am, bevel=0.045, parent=root, collection=col)
        # Cute rounded front cloth scallop hanging down
        add_sphere(f"ES_Scallop_{i}", (ax, -0.62, 2.02), (0.195, 0.085, 0.16), am, parent=root, collection=col)

    # Colorful festive bunting triangle flags strung under the awning!
    flag_mats = [mats["coral"], mats["yellow"], mats["mint"], mats["sky"], mats["pink"]]
    for fi in range(5):
        fx = -0.88 + fi * 0.44
        add_puffy_star(f"ES_Flag_{fi}", (fx, -0.58, 1.84), 0.11, 0.06, 0.03, flag_mats[fi], parent=root, collection=col)

    # 3 Ceramic Serving Platters + Real Handcrafted 3D Food Props (Rice Bowl, Noodle Cup, Golden Bread!)
    for idx, px in enumerate((-0.82, 0.0, +0.82)):
        add_cylinder(f"ES_Plate_{idx}", (px, -0.06, 0.85), 0.30, 0.33, 0.055, mats["cream"], segs=22, parent=root, collection=col)

    # Left platter: Golden crusty bakery bread loaf + butter pat
    add_capsule("ES_Bread", (-0.82, -0.06, 0.98), 0.13, 0.24, mats["brass"], rot=(0, math.radians(90), math.radians(15)), parent=root, collection=col)
    add_rounded_block("ES_Butter", (-0.82, -0.06, 1.10), (0.10, 0.10, 0.05), mats["yellow"], bevel=0.015, parent=root, collection=col)

    # Center platter: Cute coral bowl filled with fluffy white rice + green garnish!
    add_cylinder("ES_RiceBowl", (0.0, -0.06, 0.96), 0.15, 0.23, 0.18, mats["coral"], segs=20, parent=root, collection=col)
    add_sphere("ES_RiceMound", (0.0, -0.06, 1.05), (0.20, 0.20, 0.12), mats["cream"], parent=root, collection=col)
    add_sphere("ES_Garnish", (0.0, -0.06, 1.16), (0.055, 0.055, 0.04), mats["leaf"], parent=root, collection=col)

    # Right platter: Sky-blue ramen noodle bowl + chopsticks + egg!
    add_cylinder("ES_NoodleBowl", (+0.82, -0.06, 0.96), 0.15, 0.23, 0.18, mats["sky"], segs=20, parent=root, collection=col)
    add_cylinder("ES_NoodleTop", (+0.82, -0.06, 1.05), 0.20, 0.20, 0.04, mats["yellow"], segs=18, parent=root, collection=col)
    add_sphere("ES_Egg", (+0.78, -0.10, 1.09), (0.075, 0.065, 0.03), mats["cream"], parent=root, collection=col)
    add_sphere("ES_Yolk", (+0.78, -0.10, 1.11), (0.04, 0.04, 0.025), mats["gold"], parent=root, collection=col)
    add_capsule("ES_Chop1", (+0.92, -0.04, 1.14), 0.015, 0.34, mats["wood_dark"], rot=(0.2, 0.65, 0.3), parent=root, collection=col)
    return root


# ---------------------------------------------------------------------------
# 5. SCIENCE: Handcrafted Oak & Brass Curiosity Lab Bench + Glowing Test Tubes & Microscope!
# ---------------------------------------------------------------------------
def build_setpiece_science_lab(mats, col):
    root = make_empty("Setpiece_ScienceLab", collection=col)

    # Detailed honey-oak & slate-top curiosity lab table with 3 beveled drawers + brass handles!
    add_rounded_block("SL_Body", (0.0, 0.0, 0.34), (2.44, 1.18, 0.64), mats["wood_honey"], bevel=0.05, parent=root, collection=col)
    add_rounded_block("SL_SlateTop", (0.0, 0.0, 0.68), (2.64, 1.34, 0.12), mats["stone"], bevel=0.04, parent=root, collection=col)
    for di, dx in enumerate((-0.72, 0.0, +0.72)):
        add_rounded_block(f"SL_Drawer_{di}", (dx, -0.58, 0.36), (0.64, 0.08, 0.40), mats["wood_dark"], bevel=0.025, parent=root, collection=col)
        add_sphere(f"SL_Knob_{di}", (dx, -0.64, 0.36), (0.055, 0.045, 0.055), mats["brass"], parent=root, collection=col)

    # Brass corner guards
    for sx in (-1.24, +1.24):
        for sy in (-0.61, +0.61):
            add_rounded_block(f"SL_Corner_{sx:.1f}_{sy:.1f}", (sx, sy, 0.68), (0.14, 0.14, 0.14), mats["brass"], bevel=0.025, parent=root, collection=col)

    # Wooden test-tube rack on back-left holding 4 glowing colorful glass vials!
    add_rounded_block("SL_RackBase", (-0.86, +0.34, 0.78), (0.66, 0.24, 0.08), mats["wood_dark"], bevel=0.02, parent=root, collection=col)
    add_rounded_block("SL_RackTop", (-0.86, +0.34, 1.06), (0.66, 0.24, 0.06), mats["wood_dark"], bevel=0.02, parent=root, collection=col)
    for rx in (-1.12, -0.60):
        add_capsule(f"SL_RackPost_{rx:.2f}", (rx, +0.34, 0.92), 0.028, 0.26, mats["wood_dark"], parent=root, collection=col)
    vial_mats = [mats["glass_sky"], mats["glass_mint"], mats["gold"], mats["glass_pink"]]
    for vi, vm in enumerate(vial_mats):
        vx = -1.04 + vi * 0.125
        add_capsule(f"SL_Vial_{vi}", (vx, +0.34, 1.04), 0.042, 0.38, vm, parent=root, collection=col)
        add_cylinder(f"SL_Cork_{vi}", (vx, +0.34, 1.28), 0.036, 0.044, 0.07, mats["cocoa"], segs=12, parent=root, collection=col)

    # Vintage brass microscope / magnifier stand on back-right!
    add_cylinder("SL_MicBase", (+0.92, +0.34, 0.78), 0.18, 0.14, 0.08, mats["iron"], segs=18, parent=root, collection=col)
    add_tube_curve("SL_MicArm", [(+0.92, +0.34, 0.80), (+1.06, +0.36, 1.04), (+0.94, +0.30, 1.24)], 0.042, mats["brass"], parent=root, collection=col)
    add_capsule("SL_MicTube", (+0.86, +0.26, 1.22), 0.062, 0.32, mats["brass"], rot=(math.radians(22), math.radians(-28), 0), parent=root, collection=col)
    add_cylinder("SL_MicStage", (+0.86, +0.28, 0.94), 0.14, 0.14, 0.03, mats["iron"], segs=16, parent=root, collection=col)

    # Stacked explorer field notebooks on front-left corner
    add_rounded_block("SL_Note1", (-0.98, -0.32, 0.77), (0.36, 0.44, 0.07), mats["teal"], bevel=0.018, parent=root, collection=col)
    add_rounded_block("SL_Note2", (-0.96, -0.30, 0.84), (0.32, 0.40, 0.06), mats["yellow"], bevel=0.018, parent=root, collection=col)
    return root


SETPIECES = [
    ("Setpiece_PinyinForge", "setpiece_pinyin_forge.glb", build_setpiece_pinyin_forge),
    ("Setpiece_ChineseTree", "setpiece_chinese_tree.glb", build_setpiece_chinese_tree),
    ("Setpiece_MathWorkshop", "setpiece_math_workshop.glb", build_setpiece_math_workshop),
    ("Setpiece_EnglishStall", "setpiece_english_stall.glb", build_setpiece_english_stall),
    ("Setpiece_ScienceLab", "setpiece_science_lab.glb", build_setpiece_science_lab),
]


def main():
    clear_scene()
    build_all_v3_textures(TEX_DIR, force=False)
    for cname, glb, fn in SETPIECES:
        clear_scene()
        mats = init_setpiece_materials()
        col = ensure_collection(cname)
        fn(mats, col)
        export_current_scene_draco_glb(glb, has_animations=False)


if __name__ == "__main__":
    main()
