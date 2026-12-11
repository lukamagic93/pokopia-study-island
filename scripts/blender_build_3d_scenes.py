"""
Blender 5.3.1 — 任天堂 × 我的世界 高精细度 3D 卡通微缩场景工坊（V2 精装升级版）
================================================================================
参考工作区 `积木风人物及场景参考`（huaban-6499003593 / 6918784491 / 7256882994 / 2845482971）：
彻底告别单调大色块！每一座浮岛由多色错缝砌筑的圆角乐高砖块、垂边草坪、底层锯齿岩锥、
红白斑点马里奥蘑菇、雏菊小花、木栅栏、铜齿轮、拱形砖桥、发光提灯、冒泡药水试管架与远景群山云海构成！

保持画面中央下方 32%~76% 开阔干净的跑道区，确保前景 3D 战术小黄鸭 / 卡皮巴拉与互动靶标清晰无遮挡。
输出 5 张 16:9 宽屏 3D 卡通场景（1280×720）+ 4 个 3D 透明互动机关道具（384×384 RGBA）到：
  `miniprogram/assets/art/scenes3d/`
"""
import math
import os
import random
import time

import bpy
import bmesh
from mathutils import Euler, Vector

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT_DIR, "miniprogram", "assets", "art", "scenes3d")
BLEND_OUT = os.path.join(ROOT_DIR, "scripts", "scenes3d_studio.blend")

MAT_CACHE = {}


def hex_to_rgba(hex_str: str, alpha: float = 1.0):
    h = hex_str.lstrip("#")
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0
    def to_lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (to_lin(r), to_lin(g), to_lin(b), alpha)


def make_clay_mat(name, hex_color, roughness=0.50, subsurface=0.09, coat=0.08, emission=0.0, transmission=0.0):
    if name in MAT_CACHE:
        return MAT_CACHE[name]
    mat = bpy.data.materials.new(name=name)
    if mat.node_tree is None:
        mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    rgba = hex_to_rgba(hex_color, 1.0)
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = subsurface
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    if emission > 0.0 and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = rgba
        bsdf.inputs["Emission Strength"].default_value = emission
    MAT_CACHE[name] = mat
    return mat


def init_materials():
    MAT_CACHE.clear()
    return {
        # Rich Multi-Tone Grass & Foliage
        "grass_top": make_clay_mat("D_GrassTop", "#52D468", roughness=0.50, subsurface=0.12),
        "grass_bright": make_clay_mat("D_GrassBright", "#8AF078", roughness=0.48, subsurface=0.14),
        "grass_deep": make_clay_mat("D_GrassDeep", "#2DAE56", roughness=0.52, subsurface=0.10),
        "leaf_olive": make_clay_mat("D_LeafOlive", "#65C947", roughness=0.50, subsurface=0.12),
        "leaf_dark": make_clay_mat("D_LeafDark", "#258C48", roughness=0.54, subsurface=0.08),
        # Multi-Tone Terracotta Bricks & Earth Cliffs (inspired by huaban-6499003593!)
        "brick_a": make_clay_mat("D_BrickA", "#E37B44", roughness=0.54, subsurface=0.06),
        "brick_b": make_clay_mat("D_BrickB", "#CE6233", roughness=0.56, subsurface=0.05),
        "brick_c": make_clay_mat("D_BrickC", "#F09B59", roughness=0.52, subsurface=0.07),
        "dirt_a": make_clay_mat("D_DirtA", "#B86E3E", roughness=0.60, subsurface=0.04),
        "dirt_b": make_clay_mat("D_DirtB", "#94522A", roughness=0.62, subsurface=0.03),
        "rock_a": make_clay_mat("D_RockA", "#9BAAC0", roughness=0.58, subsurface=0.03),
        "rock_b": make_clay_mat("D_RockB", "#7C8BA3", roughness=0.60, subsurface=0.02),
        "rock_dark": make_clay_mat("D_RockDark", "#57657A", roughness=0.62, subsurface=0.02),
        "wood_a": make_clay_mat("D_WoodA", "#A66538", roughness=0.58, subsurface=0.05),
        "wood_b": make_clay_mat("D_WoodB", "#D99A5B", roughness=0.55, subsurface=0.06),
        "wood_dark": make_clay_mat("D_WoodDark", "#6E3F1E", roughness=0.62, subsurface=0.03),
        # Accents, Flowers, Mushrooms, Copper, Gold
        "cloud": make_clay_mat("D_Cloud", "#FFFFFF", roughness=0.52, subsurface=0.18, emission=0.16),
        "water": make_clay_mat("D_Water", "#32CCFF", roughness=0.10, subsurface=0.14, coat=0.75, emission=0.22),
        "foam": make_clay_mat("D_Foam", "#DDF7FF", roughness=0.35, emission=0.35),
        "gold": make_clay_mat("D_Gold", "#FFB81C", roughness=0.26, subsurface=0.06, coat=0.55, emission=0.18),
        "gold_glow": make_clay_mat("D_GoldGlow", "#FFE566", roughness=0.18, coat=0.65, emission=0.95),
        "copper": make_clay_mat("D_Copper", "#E07E42", roughness=0.32, coat=0.42),
        "cream": make_clay_mat("D_Cream", "#FFF9EC", roughness=0.45, subsurface=0.08),
        "mush_red": make_clay_mat("D_MushRed", "#F24438", roughness=0.36, subsurface=0.10, coat=0.25),
        "flower_pink": make_clay_mat("D_FlowerPink", "#FF78B4", roughness=0.44, subsurface=0.14),
        "flower_yellow": make_clay_mat("D_FlowerYellow", "#FFD838", roughness=0.44, subsurface=0.12),
        "roof_red": make_clay_mat("D_RoofRed", "#E85143", roughness=0.46, subsurface=0.08, coat=0.15),
        "pipe_green": make_clay_mat("D_PipeGreen", "#22C462", roughness=0.28, subsurface=0.08, coat=0.55),
        "pipe_dark": make_clay_mat("D_PipeDark", "#0E4F28", roughness=0.65),
        "tower_blue": make_clay_mat("D_TowerBlue", "#2E96FF", roughness=0.42, subsurface=0.08, coat=0.25),
        "sail_white": make_clay_mat("D_SailWhite", "#FFFFFF", roughness=0.48, subsurface=0.14),
        "lantern_glow": make_clay_mat("D_LanternGlow", "#FFCC4D", roughness=0.20, emission=2.6),
        "forge_fire": make_clay_mat("D_ForgeFire", "#FF6E1A", roughness=0.22, emission=3.2),
        "redstone": make_clay_mat("D_Redstone", "#FF3848", roughness=0.20, emission=2.0),
        "iron": make_clay_mat("D_Iron", "#4A5468", roughness=0.42, coat=0.32),
        # Chemistry Lab
        "lab_white": make_clay_mat("D_LabWhite", "#F4F9FF", roughness=0.36, subsurface=0.06, coat=0.24),
        "lab_teal": make_clay_mat("D_LabTeal", "#1EC7B3", roughness=0.42, subsurface=0.08, coat=0.22),
        "lab_mint": make_clay_mat("D_LabMint", "#66E6D4", roughness=0.40, subsurface=0.10, coat=0.20),
        "glass": make_clay_mat("D_Glass", "#E6FAFF", roughness=0.06, coat=0.88, transmission=0.68),
        "chem_cyan": make_clay_mat("D_ChemCyan", "#28E6FF", roughness=0.18, coat=0.45, emission=0.95),
        "chem_pink": make_clay_mat("D_ChemPink", "#FF54BE", roughness=0.18, coat=0.45, emission=0.85),
        "chem_lime": make_clay_mat("D_ChemLime", "#78FF42", roughness=0.18, coat=0.45, emission=0.85),
        "chem_purple": make_clay_mat("D_ChemPurple", "#9E66FF", roughness=0.22, coat=0.40, emission=0.65),
        "chem_amber": make_clay_mat("D_ChemAmber", "#FFB82E", roughness=0.18, coat=0.45, emission=0.85),
        # Slime prop
        "slime_jelly": make_clay_mat("D_SlimeJelly", "#4FE39B", roughness=0.16, subsurface=0.28, coat=0.65, emission=0.12),
        "eye_black": make_clay_mat("D_EyeBlack", "#080A0F", roughness=0.32, coat=0.0),
        "eye_white": make_clay_mat("D_EyeWhite", "#FFFFFF", roughness=0.45, emission=1.3),
    }


def make_collection(name):
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def link_obj(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


def add_box(name, loc, dim, mat, col, bevel=0.06, rot=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=dim, verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = Euler(rot, "XYZ")
    obj.data.materials.append(mat)
    link_obj(obj, col)
    if bevel > 0.0:
        bev = obj.modifiers.new("Bevel", "BEVEL")
        bev.width = min(bevel, min(dim) * 0.28)
        bev.segments = 2
        bev.limit_method = "ANGLE"
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def add_cyl(name, loc, radius, depth, mat, col, rot=(0, 0, 0), segs=22):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=radius, radius2=radius, depth=depth)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = Euler(rot, "XYZ")
    obj.data.materials.append(mat)
    link_obj(obj, col)
    bev = obj.modifiers.new("Bevel", "BEVEL")
    bev.width = min(0.03, radius * 0.22, depth * 0.22)
    bev.segments = 2
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def add_sphere(name, loc, scale, mat, col, segs=20, rings=14):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.data.materials.append(mat)
    link_obj(obj, col)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


# ---------------------------------------------------------------------------
# HIGH-DETAIL REUSABLE DIORAMA BUILDERS (Brick Masonry, Lush Trees, Flowers, Mushrooms, Bridges, Gears)
# ---------------------------------------------------------------------------
def add_brick_floating_island(prefix, cx, cy, top_z, cols_x, rows_z, depth_y, mats, col, style="terra", seed=1):
    """Build a rich Nintendo/Minecraft floating island from staggered multi-tone rounded bricks,
    overhanging tufted grass tiles, hanging vines, and jagged stepped rock underside!"""
    rng = random.Random(seed)
    bw = 0.92
    bh = 0.56
    total_w = cols_x * bw

    if style == "terra":
        wall_mats = [mats["brick_a"], mats["brick_b"], mats["brick_c"]]
        top_mats = [mats["grass_top"], mats["grass_bright"], mats["grass_deep"]]
        under_mat = mats["dirt_b"]
    elif style == "forest":
        wall_mats = [mats["dirt_a"], mats["dirt_b"], mats["brick_b"]]
        top_mats = [mats["grass_top"], mats["grass_bright"], mats["grass_deep"]]
        under_mat = mats["rock_b"]
    elif style == "stone":
        wall_mats = [mats["rock_a"], mats["rock_b"], mats["rock_dark"]]
        top_mats = [mats["rock_a"], mats["wood_b"], mats["rock_b"]]
        under_mat = mats["rock_dark"]
    elif style == "lab":
        wall_mats = [mats["lab_teal"], mats["lab_mint"], mats["tower_blue"]]
        top_mats = [mats["lab_white"], mats["lab_white"], mats["cream"]]
        under_mat = mats["rock_b"]
    else:
        wall_mats = [mats["brick_c"], mats["wood_b"], mats["brick_a"]]
        top_mats = [mats["grass_bright"], mats["grass_top"], mats["grass_top"]]
        under_mat = mats["dirt_a"]

    # Core solid backing so no hairline light leaks between staggered front bricks
    add_box(
        f"{prefix}_Core",
        (cx, cy + 0.16, top_z - rows_z * bh * 0.5 - 0.14),
        (total_w - 0.25, depth_y - 0.35, rows_z * bh - 0.12),
        wall_mats[1],
        col,
        bevel=0.06,
    )

    # Staggered masonry courses across front face & sides!
    for rz in range(rows_z):
        z_cur = top_z - 0.28 - rz * bh
        stagger = 0.42 if (rz % 2 == 1) else 0.0
        n_bricks = cols_x - (1 if rz % 2 == 1 else 0)
        start_x = cx - total_w * 0.5 + bw * 0.5 + stagger
        for bx in range(n_bricks):
            x_cur = start_x + bx * bw
            j_y = rng.uniform(-0.07, 0.05)
            mat = wall_mats[(bx + rz * 2 + rng.randint(0, 1)) % len(wall_mats)]
            add_box(
                f"{prefix}_Br_{rz}_{bx}",
                (x_cur, cy - depth_y * 0.5 + 0.34 + j_y, z_cur),
                (bw - 0.05, 0.68, bh - 0.05),
                mat,
                col,
                bevel=0.07,
            )

    # Chunky overhanging voxel grass/tile top cap + protruding edge overhang teeth + studs!
    add_box(
        f"{prefix}_TopCap",
        (cx, cy, top_z),
        (total_w + 0.28, depth_y + 0.22, 0.44),
        top_mats[0],
        col,
        bevel=0.10,
    )
    # Overhanging voxel grass teeth dripping irregularly down front rim
    for gx in range(cols_x + 1):
        tx = cx - total_w * 0.5 + gx * (total_w / max(1, cols_x))
        if (gx + seed) % 2 == 0:
            drop_h = rng.uniform(0.24, 0.44)
            add_box(
                f"{prefix}_Tooth_{gx}",
                (tx, cy - depth_y * 0.5 - 0.04, top_z - 0.18 - drop_h * 0.35),
                (0.46, 0.28, drop_h),
                top_mats[gx % len(top_mats)],
                col,
                bevel=0.06,
            )
        if gx < cols_x:
            add_cyl(
                f"{prefix}_Stud_{gx}",
                (cx - total_w * 0.5 + (gx + 0.5) * bw, cy - depth_y * 0.25, top_z + 0.26),
                0.15,
                0.11,
                top_mats[1],
                col,
            )

    # Jagged layered stalactite underside cubes (classic floating sky-island silhouette!)
    bot_z = top_z - 0.28 - rows_z * bh
    for ui in range(max(2, cols_x - 1)):
        ux = cx - (total_w * 0.34) + (ui / max(1, cols_x - 2)) * (total_w * 0.68)
        uh = rng.uniform(0.45, 1.05) * (1.2 - abs(ux - cx) / max(1.0, total_w * 0.6))
        add_box(
            f"{prefix}_Under_{ui}",
            (ux, cy + rng.uniform(-0.25, 0.25), bot_z - uh * 0.42),
            (rng.uniform(0.65, 1.15), rng.uniform(0.65, 1.15), uh),
            under_mat if ui % 2 == 0 else wall_mats[1],
            col,
            bevel=0.09,
        )


def add_lush_cartoon_tree(prefix, x, y, z, scale, mats, col, kind="puff"):
    """Rich multi-puff Nintendo clay tree OR tiered Minecraft oak tree."""
    # Curved/tapered warm wood trunk + root flares
    add_cyl(f"{prefix}_Trunk", (x, y, z + 0.95 * scale), 0.24 * scale, 1.9 * scale, mats["wood_a"], col, segs=16)
    add_box(f"{prefix}_Root1", (x - 0.22 * scale, y - 0.10 * scale, z + 0.16 * scale), (0.34 * scale, 0.28 * scale, 0.30 * scale), mats["wood_dark"], col, bevel=0.06)
    add_box(f"{prefix}_Root2", (x + 0.22 * scale, y - 0.08 * scale, z + 0.14 * scale), (0.30 * scale, 0.26 * scale, 0.26 * scale), mats["wood_dark"], col, bevel=0.06)

    if kind == "puff":
        # Nintendo Super Mario Wonder bubbly clustered canopy (matches huaban-6499003593.webp!)
        puffs = [
            ((0.0, 0.0, 2.35), (1.02, 0.95, 0.88), mats["grass_top"]),
            ((-0.68, -0.18, 1.95), (0.72, 0.68, 0.64), mats["grass_deep"]),
            ((+0.68, -0.14, 2.02), (0.70, 0.66, 0.62), mats["leaf_olive"]),
            ((0.0, -0.45, 2.05), (0.66, 0.62, 0.58), mats["grass_bright"]),
            ((-0.32, +0.28, 2.75), (0.64, 0.60, 0.56), mats["grass_bright"]),
            ((+0.36, +0.20, 2.68), (0.58, 0.56, 0.52), mats["leaf_olive"]),
        ]
        for idx, (pl, ps, pm) in enumerate(puffs):
            add_sphere(
                f"{prefix}_Puff_{idx}",
                (x + pl[0] * scale, y + pl[1] * scale, z + pl[2] * scale),
                (ps[0] * scale, ps[1] * scale, ps[2] * scale),
                pm,
                col,
            )
    else:
        # Tiered rounded-voxel canopy with clustered leaf sub-blocks
        add_box(f"{prefix}_V1", (x, y, z + 2.05 * scale), (1.85 * scale, 1.75 * scale, 0.85 * scale), mats["leaf_dark"], col, bevel=0.14)
        add_box(f"{prefix}_V2", (x - 0.12 * scale, y - 0.08 * scale, z + 2.72 * scale), (1.42 * scale, 1.38 * scale, 0.78 * scale), mats["grass_top"], col, bevel=0.14)
        add_box(f"{prefix}_V3", (x + 0.06 * scale, y - 0.05 * scale, z + 3.28 * scale), (0.88 * scale, 0.86 * scale, 0.58 * scale), mats["grass_bright"], col, bevel=0.12)


def add_mario_mushroom(prefix, x, y, z, scale, mats, col):
    add_cyl(f"{prefix}_Stem", (x, y, z + 0.18 * scale), 0.16 * scale, 0.36 * scale, mats["cream"], col, segs=16)
    add_sphere(f"{prefix}_Cap", (x, y, z + 0.38 * scale), (0.34 * scale, 0.34 * scale, 0.24 * scale), mats["mush_red"], col)
    for idx, (dx, dy, dz) in enumerate([(-0.14, -0.22, 0.44), (+0.16, -0.20, 0.43), (0.0, -0.05, 0.58)]):
        add_sphere(f"{prefix}_Spot_{idx}", (x + dx * scale, y + dy * scale, z + dz * scale), (0.085 * scale, 0.075 * scale, 0.065 * scale), mats["cream"], col, segs=12, rings=8)


def add_daisy_cluster(prefix, x, y, z, scale, mats, col, petal_mat):
    for i in range(5):
        ang = i * (2.0 * math.pi / 5.0)
        add_sphere(
            f"{prefix}_P_{i}",
            (x + math.cos(ang) * 0.13 * scale, y + math.sin(ang) * 0.13 * scale, z + 0.07 * scale),
            (0.08 * scale, 0.08 * scale, 0.045 * scale),
            petal_mat,
            col,
            segs=10,
            rings=8,
        )
    add_sphere(f"{prefix}_C", (x, y, z + 0.09 * scale), (0.075 * scale, 0.075 * scale, 0.055 * scale), mats["flower_yellow"], col, segs=10, rings=8)


def add_puffy_cloud_cluster(prefix, x, y, z, scale, mats, col):
    parts = [
        ((0.0, 0.0, 0.0), (1.35, 0.85, 0.72)),
        ((-0.95, 0.1, -0.12), (0.88, 0.70, 0.58)),
        ((+0.98, 0.08, -0.15), (0.82, 0.68, 0.54)),
        ((-0.38, -0.05, +0.46), (0.78, 0.66, 0.56)),
        ((+0.44, 0.0, +0.36), (0.68, 0.60, 0.48)),
    ]
    for i, (pl, ps) in enumerate(parts):
        add_sphere(f"{prefix}_{i}", (x + pl[0] * scale, y + pl[1] * scale, z + pl[2] * scale), (ps[0] * scale, ps[1] * scale, ps[2] * scale), mats["cloud"], col)


def add_arched_bridge(prefix, cx, cy, z, span, mats, col, brick_mat=None):
    mat = brick_mat or mats["wood_b"]
    n = 7
    for i in range(n):
        t = i / (n - 1) - 0.5
        bx = cx + t * span
        arch_z = z + (1.0 - (t * 2.0) ** 2) * 0.58
        slope = -t * 0.42
        add_box(f"{prefix}_Plank_{i}", (bx, cy, arch_z), (span / n - 0.05, 1.35, 0.24), mat, col, bevel=0.04, rot=(0, slope, 0))
    # Cute side railing posts
    for sx in (-1.0, 1.0):
        add_cyl(f"{prefix}_Post_{sx}", (cx + sx * span * 0.45, cy - 0.58, z + 0.45), 0.09, 0.85, mats["wood_a"], col)


def add_copper_gear(prefix, loc, radius, mats, col):
    add_cyl(f"{prefix}_Ring", loc, radius, 0.26, mats["copper"], col, rot=(math.radians(90), 0, 0), segs=24)
    add_cyl(f"{prefix}_Hub", (loc[0], loc[1] - 0.06, loc[2]), radius * 0.36, 0.34, mats["gold"], col, rot=(math.radians(90), 0, 0), segs=18)
    for i in range(8):
        ang = i * (2.0 * math.pi / 8.0)
        add_box(
            f"{prefix}_T_{i}",
            (loc[0] + math.cos(ang) * radius * 1.04, loc[1], loc[2] + math.sin(ang) * radius * 1.04),
            (radius * 0.28, 0.24, radius * 0.28),
            mats["copper"],
            col,
            bevel=0.04,
            rot=(0, ang, 0),
        )


def add_question_block_mesh(prefix, loc, size, mats, col, rot=(0, 0, 0)):
    root = bpy.data.objects.new(f"{prefix}_Root", None)
    root.location = loc
    root.rotation_euler = Euler(rot, "XYZ")
    link_obj(root, col)

    cube = add_box(f"{prefix}_Cube", (0, 0, 0), (size, size, size), mats["gold"], col, bevel=size * 0.14)
    cube.parent = root
    r_off = size * 0.34
    for rx in (-r_off, r_off):
        for rz in (-r_off, r_off):
            rv = add_sphere(f"{prefix}_R_{rx:.2f}_{rz:.2f}", (rx, -size * 0.49, rz), (size * 0.06, size * 0.04, size * 0.06), mats["brick_b"], col)
            rv.parent = root
    q_y = -size * 0.51
    q_parts = [
        ((0.0, q_y, size * 0.22), (size * 0.36, size * 0.08, size * 0.11)),
        ((-size * 0.13, q_y, size * 0.15), (size * 0.11, size * 0.08, size * 0.14)),
        ((+size * 0.13, q_y, size * 0.10), (size * 0.11, size * 0.08, size * 0.20)),
        ((+0.02, q_y, -0.01 * size), (size * 0.20, size * 0.08, size * 0.11)),
        ((0.0, q_y, -size * 0.10), (size * 0.12, size * 0.08, size * 0.14)),
        ((0.0, q_y, -size * 0.26), (size * 0.13, size * 0.08, size * 0.13)),
    ]
    for idx, (pl, pd) in enumerate(q_parts):
        qp = add_box(f"{prefix}_Q_{idx}", pl, pd, mats["cream"], col, bevel=size * 0.025)
        qp.parent = root
    return root


def add_wooden_fence(prefix, x_start, x_end, y, z, count, mats, col):
    for i in range(count):
        t = i / max(1, count - 1)
        px = x_start + t * (x_end - x_start)
        add_box(f"{prefix}_P_{i}", (px, y, z + 0.35), (0.14, 0.14, 0.70), mats["wood_a"], col, bevel=0.03)
    cx = (x_start + x_end) * 0.5
    span = abs(x_end - x_start) + 0.15
    add_box(f"{prefix}_Rail1", (cx, y, z + 0.48), (span, 0.09, 0.11), mats["wood_b"], col, bevel=0.02)
    add_box(f"{prefix}_Rail2", (cx, y, z + 0.22), (span, 0.09, 0.11), mats["wood_b"], col, bevel=0.02)


# ---------------------------------------------------------------------------
# 5 RICH, MULTI-LAYERED 3D CARTOON DIORAMA WORLDS
# ---------------------------------------------------------------------------
def build_world_chinese(mats):
    col = make_collection("World_ChineseForest")
    # Foreground left & right stepped mossy islands + far scenic valley arch island
    add_brick_floating_island("CN_L", -6.2, 4.4, -0.7, 5, 3, 3.8, mats, col, "forest", seed=11)
    add_brick_floating_island("CN_R", +6.2, 4.6, -0.5, 5, 3, 3.8, mats, col, "forest", seed=22)
    add_brick_floating_island("CN_MidFar", 0.0, 9.6, 0.2, 7, 4, 3.8, mats, col, "forest", seed=33)
    add_brick_floating_island("CN_SkyL", -4.8, 12.2, 3.2, 3, 2, 2.5, mats, col, "forest", seed=44)
    add_brick_floating_island("CN_SkyR", +5.2, 12.6, 3.4, 3, 2, 2.5, mats, col, "forest", seed=55)

    # Sparkling curved waterfall + foam splash blocks on far valley island
    add_box("CN_Pond", (0.0, 8.6, 0.32), (2.2, 1.8, 0.22), mats["water"], col, bevel=0.06)
    add_box("CN_Fall", (0.0, 7.62, -2.0), (1.75, 0.42, 4.6), mats["water"], col, bevel=0.10)
    for fi, (fx, fz, fs) in enumerate([(-0.6, -3.5, 0.45), (0.0, -3.7, 0.58), (+0.65, -3.4, 0.42), (-0.25, -1.8, 0.24), (+0.3, -0.8, 0.22)]):
        add_sphere(f"CN_Foam_{fi}", (fx, 7.35, fz), (fs, fs * 0.7, fs * 0.8), mats["foam"], col)

    # Charming Mossy Stone Archway + Hanging Lantern + Wooden Signpost on far valley!
    add_box("CN_ArchL", (-1.35, 9.5, 1.55), (0.62, 0.62, 2.2), mats["rock_a"], col, bevel=0.08)
    add_box("CN_ArchR", (+1.35, 9.5, 1.55), (0.62, 0.62, 2.2), mats["rock_a"], col, bevel=0.08)
    add_box("CN_ArchCap", (0.0, 9.5, 2.85), (3.55, 0.78, 0.66), mats["rock_b"], col, bevel=0.09)
    add_box("CN_ArchMoss", (-0.8, 9.3, 3.16), (1.2, 0.55, 0.24), mats["grass_bright"], col, bevel=0.07)
    add_sphere("CN_ArchLantern", (0.0, 9.3, 2.25), (0.22, 0.22, 0.28), mats["lantern_glow"], col)

    # Cozy Red-Roof Story Treehouse Cabin tucked on right island border!
    add_box("CN_CabinBody", (+6.4, 4.9, 0.65), (1.8, 1.6, 1.45), mats["wood_b"], col, bevel=0.08)
    add_box("CN_CabinRoof", (+6.4, 4.9, 1.65), (2.25, 2.0, 0.68), mats["roof_red"], col, bevel=0.14)
    add_box("CN_CabinWin", (+6.4, 4.06, 0.72), (0.58, 0.12, 0.58), mats["lantern_glow"], col, bevel=0.05)

    # Lush puff & voxel trees framing left and right edges, mushrooms, daisies, wooden fence
    add_lush_cartoon_tree("CN_TreeL1", -6.9, 3.9, -0.45, 1.35, mats, col, "puff")
    add_lush_cartoon_tree("CN_TreeL2", -4.5, 5.4, -0.45, 0.92, mats, col, "voxel")
    add_lush_cartoon_tree("CN_TreeR1", +7.5, 4.1, -0.25, 1.15, mats, col, "puff")
    add_lush_cartoon_tree("CN_TreeSkyL", -4.8, 12.2, 3.45, 0.82, mats, col, "puff")
    add_lush_cartoon_tree("CN_TreeSkyR", +5.2, 12.6, 3.65, 0.85, mats, col, "voxel")

    add_wooden_fence("CN_FenceL", -6.4, -4.6, 3.0, -0.48, 4, mats, col)
    add_mario_mushroom("CN_Mush1", -5.2, 3.2, -0.48, 0.88, mats, col)
    add_mario_mushroom("CN_Mush2", +4.9, 3.4, -0.28, 0.78, mats, col)
    add_daisy_cluster("CN_Fl1", -5.8, 2.9, -0.48, 0.95, mats, col, mats["flower_pink"])
    add_daisy_cluster("CN_Fl2", +5.5, 3.1, -0.28, 0.95, mats, col, mats["cream"])
    add_puffy_cloud_cluster("CN_C1", -3.2, 14.5, 6.2, 1.25, mats, col)
    add_puffy_cloud_cluster("CN_C2", +3.4, 15.0, 5.8, 1.15, mats, col)
    return col


def build_world_math(mats):
    col = make_collection("World_MathWorkshop")
    # Inspired directly by huaban-6499003593.webp + huaban-2845482971.webp!
    add_brick_floating_island("MA_L", -6.0, 4.4, -0.7, 5, 3, 3.6, mats, col, "terra", seed=101)
    add_brick_floating_island("MA_R", +6.0, 4.4, -0.6, 5, 3, 3.6, mats, col, "terra", seed=102)
    add_brick_floating_island("MA_MidFar", 0.0, 9.8, 0.4, 6, 3, 3.2, mats, col, "terra", seed=103)
    add_brick_floating_island("MA_HighL", -4.2, 8.8, 2.5, 3, 2, 2.6, mats, col, "terra", seed=104)
    add_brick_floating_island("MA_HighR", +4.4, 9.0, 2.9, 3, 2, 2.6, mats, col, "terra", seed=105)

    # Charming Arched Brick Bridge spanning the far islands + Stepped Brick Stairs!
    add_arched_bridge("MA_FarBridge", 0.0, 9.6, 0.52, 4.8, mats, col, mats["brick_c"])
    for si in range(4):
        add_box(f"MA_StairL_{si}", (-5.1 + si * 0.68, 4.4, -0.22 + si * 0.44), (0.72, 1.35, 0.42), mats["brick_c"], col, bevel=0.06)

    # Floating Golden '?' Blocks + Spinning Gold Coins in upper sky!
    add_question_block_mesh("MA_Q1", (-4.2, 8.4, 4.45), 1.20, mats, col, rot=(0.08, -0.06, math.radians(14)))
    add_question_block_mesh("MA_Q2", (+4.4, 8.6, 4.85), 1.20, mats, col, rot=(0.08, +0.06, math.radians(-16)))
    for ci, (cx, cz) in enumerate([(-1.2, 2.5), (0.0, 2.8), (+1.2, 2.5)]):
        add_cyl(f"MA_Coin_{ci}", (cx, 9.2, cz), 0.32, 0.12, mats["gold_glow"], col, rot=(math.radians(90), 0, math.radians(18)))

    # Workshop Copper Gears on cliff faces + Iconic Emerald Green Pipe on right island!
    add_copper_gear("MA_GearL", (-4.8, 2.48, -1.65), 0.72, mats, col)
    add_copper_gear("MA_GearR", (+4.9, 2.48, -1.55), 0.65, mats, col)
    add_cyl("MA_PipeShaft", (+6.4, 4.3, 0.45), 0.66, 1.55, mats["pipe_green"], col)
    add_cyl("MA_PipeLip", (+6.4, 4.3, 1.28), 0.82, 0.42, mats["pipe_green"], col)
    add_cyl("MA_PipeHole", (+6.4, 4.3, 1.44), 0.56, 0.16, mats["pipe_dark"], col)

    add_lush_cartoon_tree("MA_TreeL", -6.9, 4.5, -0.48, 1.20, mats, col, "puff")
    add_mario_mushroom("MA_Mush1", -5.8, 3.1, -0.48, 0.86, mats, col)
    add_mario_mushroom("MA_Mush2", +4.7, 3.2, -0.38, 0.76, mats, col)
    add_puffy_cloud_cluster("MA_C1", -1.4, 14.5, 6.2, 1.35, mats, col)
    add_puffy_cloud_cluster("MA_C2", +5.8, 14.2, 6.5, 1.05, mats, col)
    return col


def build_world_english(mats):
    col = make_collection("World_EnglishStation")
    add_brick_floating_island("EN_L", -6.0, 4.6, -0.7, 5, 3, 3.8, mats, col, "warm", seed=201)
    add_brick_floating_island("EN_R", +5.9, 4.8, -0.6, 5, 3, 4.0, mats, col, "warm", seed=202)
    add_brick_floating_island("EN_Far", -0.6, 11.2, -0.2, 5, 2, 2.8, mats, col, "warm", seed=203)

    # Sparkling turquoise ocean below with foam ripples
    add_box("EN_Ocean", (0.0, 14.0, -5.8), (38.0, 26.0, 0.8), mats["water"], col, bevel=0.1)

    # Detailed Blue & Cream Harbor Lighthouse / Radio Signal Station on right edge!
    tx, ty, tz = +6.3, 4.9, -0.35
    add_box("EN_Tw1", (tx, ty, tz + 1.05), (2.15, 2.15, 2.1), mats["cream"], col, bevel=0.14)
    add_box("EN_TwDoor", (tx, ty - 1.06, tz + 0.58), (0.68, 0.14, 1.05), mats["tower_blue"], col, bevel=0.06)
    add_box("EN_TwBand", (tx, ty, tz + 2.25), (2.42, 2.42, 0.44), mats["tower_blue"], col, bevel=0.10)
    add_box("EN_Tw2", (tx, ty, tz + 3.10), (1.68, 1.68, 1.35), mats["cream"], col, bevel=0.12)
    add_box("EN_TwWin", (tx, ty - 0.84, tz + 3.12), (0.55, 0.12, 0.55), mats["lantern_glow"], col, bevel=0.05)
    add_box("EN_TwRoof", (tx, ty, tz + 4.02), (2.05, 2.05, 0.56), mats["tower_blue"], col, bevel=0.14)
    add_cyl("EN_Ant", (tx, ty, tz + 4.9), 0.08, 1.35, mats["rock_dark"], col)
    add_sphere("EN_Beacon", (tx, ty, tz + 5.65), (0.32, 0.32, 0.32), mats["gold_glow"], col)
    # Cute rotating radar dish beside tower roof
    add_cyl("EN_Dish", (tx - 0.95, ty - 0.35, tz + 4.45), 0.42, 0.12, mats["cream"], col, rot=(math.radians(58), math.radians(-24), 0))

    # Left Island Harbor Pier, Crates, Pennant Flag String & Cute Distant Sailboat!
    add_wooden_fence("EN_Pier", -6.8, -4.4, 3.1, -0.48, 4, mats, col)
    add_box("EN_Crate1", (-6.2, 4.5, 0.02), (1.05, 1.05, 0.95), mats["wood_b"], col, bevel=0.08)
    add_box("EN_Crate2", (-5.0, 4.8, -0.08), (0.82, 0.82, 0.78), mats["wood_a"], col, bevel=0.07)
    add_cyl("EN_PoleL", (-4.4, 4.3, 1.35), 0.08, 3.1, mats["wood_a"], col)
    for fi, (fz, fm) in enumerate([(2.55, mats["mush_red"]), (2.0, mats["gold"]), (1.45, mats["tower_blue"])]):
        add_box(f"EN_Flag_{fi}", (-5.0, 4.3, fz), (1.05, 0.08, 0.42), fm, col, bevel=0.04)

    # Charming Mini Sailboat on far island horizon
    add_box("EN_BoatHull", (-0.6, 10.6, 0.35), (1.9, 0.85, 0.55), mats["wood_a"], col, bevel=0.12)
    add_cyl("EN_BoatMast", (-0.6, 10.6, 1.45), 0.07, 1.85, mats["wood_dark"], col)
    add_box("EN_BoatSail", (-0.15, 10.6, 1.55), (0.95, 0.10, 1.25), mats["sail_white"], col, bevel=0.04)

    add_lush_cartoon_tree("EN_TreeL", -7.2, 5.1, -0.48, 1.10, mats, col, "puff")
    add_puffy_cloud_cluster("EN_C1", -2.8, 14.5, 5.8, 1.35, mats, col)
    add_puffy_cloud_cluster("EN_C2", +2.6, 15.0, 6.2, 1.18, mats, col)
    return col


def build_world_pinyin(mats):
    col = make_collection("World_PinyinForge")
    add_brick_floating_island("PY_L", -5.9, 4.5, -0.7, 5, 3, 3.8, mats, col, "stone", seed=301)
    add_brick_floating_island("PY_R", +5.9, 4.5, -0.7, 5, 3, 3.8, mats, col, "stone", seed=302)
    add_brick_floating_island("PY_Far", 0.0, 9.8, 0.4, 6, 3, 3.2, mats, col, "terra", seed=303)

    # Cozy Detailed Stone Crafting Furnace with Glowing Grate & Smoke Puffs on Left Island!
    fx, fy, fz = -6.2, 4.5, -0.45
    add_box("PY_FBody", (fx, fy, fz + 1.15), (2.25, 1.9, 2.2), mats["rock_a"], col, bevel=0.14)
    add_box("PY_FArch", (fx, fy - 0.94, fz + 0.85), (1.35, 0.22, 1.05), mats["rock_dark"], col, bevel=0.07)
    add_box("PY_FFire", (fx, fy - 0.98, fz + 0.78), (1.02, 0.16, 0.72), mats["forge_fire"], col, bevel=0.06)
    for gi in (-0.28, 0.0, +0.28):
        add_box(f"PY_FBar_{gi}", (fx + gi, fy - 1.06, fz + 0.80), (0.08, 0.08, 0.82), mats["iron"], col, bevel=0.02)
    add_box("PY_Chimney", (fx, fy + 0.15, fz + 2.85), (0.95, 0.95, 1.45), mats["rock_dark"], col, bevel=0.09)
    add_sphere("PY_Smoke1", (fx, fy + 0.15, fz + 4.1), (0.45, 0.42, 0.38), mats["cloud"], col)
    add_sphere("PY_Smoke2", (fx + 0.35, fy + 0.2, fz + 4.85), (0.58, 0.52, 0.46), mats["cloud"], col)

    # Right Island: Enchanting Anvil Pedestal + Glowing Redstone Crystal Cluster + Floating Gold Runes!
    rx, ry, rz = +6.1, 4.5, -0.45
    add_box("PY_AnvilBase", (rx, ry, rz + 0.55), (1.75, 1.45, 0.95), mats["iron"], col, bevel=0.10)
    add_box("PY_AnvilTop", (rx, ry, rz + 1.25), (2.15, 1.25, 0.55), mats["rock_dark"], col, bevel=0.09)
    for ci, (cx, cz, ch, ang) in enumerate([(-0.95, 0.5, 0.95, 0.28), (-1.25, 0.38, 0.68, 0.52), (+0.95, 0.45, 0.85, -0.32)]):
        add_box(f"PY_Cry_{ci}", (rx + cx, ry - 0.45, rz + cz), (0.34, 0.34, ch), mats["redstone"], col, bevel=0.06, rot=(0.15, ang, 0.2))

    # Glowing Floating Enchanting Rune Cubes across upper sky
    for idx, (ux, uy, uz, mk) in enumerate([
        (-3.6, 8.2, 3.4, "gold_glow"),
        (+3.8, 8.4, 3.7, "forge_fire"),
        (0.0, 9.6, 3.2, "redstone"),
        (+6.1, 4.4, 2.75, "gold_glow"),
    ]):
        add_box(f"PY_Rune_{idx}", (ux, uy, uz), (0.76, 0.76, 0.76), mats[mk], col, bevel=0.11, rot=(0.45, 0.55, 0.35))

    add_arched_bridge("PY_FarBridge", 0.0, 9.6, 0.65, 4.6, mats, col, mats["wood_b"])
    add_puffy_cloud_cluster("PY_C1", -3.4, 14.5, 6.2, 1.15, mats, col)
    add_puffy_cloud_cluster("PY_C2", +3.6, 14.8, 6.0, 1.15, mats, col)
    return col


def build_world_chemistry(mats):
    col = make_collection("World_ChemistryLab")
    # Joyful Kid-Safe 3D Cartoon Science & Magic Potion Floating Laboratory!
    add_brick_floating_island("CH_L", -5.9, 4.5, -0.7, 5, 3, 3.8, mats, col, "lab", seed=401)
    add_brick_floating_island("CH_R", +5.9, 4.5, -0.7, 5, 3, 3.8, mats, col, "lab", seed=402)
    add_brick_floating_island("CH_Far", 0.0, 9.8, 0.3, 6, 3, 3.2, mats, col, "lab", seed=403)

    # Left Bench: Wooden Lab Table + Bubbling Cyan & Pink Round-Bottom Flasks + Colorful 4-Tube Test Rack!
    add_box("CH_BenchL", (-6.0, 4.4, 0.08), (3.45, 2.0, 1.05), mats["wood_b"], col, bevel=0.10)
    # Big Cyan Flask
    add_sphere("CH_F1_Liq", (-6.85, 4.2, 1.18), (0.68, 0.68, 0.60), mats["chem_cyan"], col)
    add_sphere("CH_F1_Gl", (-6.85, 4.2, 1.26), (0.76, 0.76, 0.74), mats["glass"], col)
    add_cyl("CH_F1_Nk", (-6.85, 4.2, 2.18), 0.23, 0.85, mats["glass"], col)
    add_cyl("CH_F1_Rm", (-6.85, 4.2, 2.62), 0.30, 0.14, mats["lab_white"], col)
    # Big Pink Flask
    add_sphere("CH_F2_Liq", (-5.45, 4.5, 1.08), (0.54, 0.54, 0.48), mats["chem_pink"], col)
    add_sphere("CH_F2_Gl", (-5.45, 4.5, 1.14), (0.62, 0.62, 0.60), mats["glass"], col)
    add_cyl("CH_F2_Nk", (-5.45, 4.5, 1.92), 0.19, 0.70, mats["glass"], col)
    # 3-Tube Rainbow Test-Tube Rack on Far Island Centerpiece!
    add_box("CH_RackBase", (0.0, 9.4, 0.72), (3.4, 0.9, 0.32), mats["wood_a"], col, bevel=0.06)
    add_box("CH_RackTop", (0.0, 9.4, 1.85), (3.4, 0.82, 0.22), mats["wood_b"], col, bevel=0.05)
    for ti, (tx, tmat) in enumerate([(-1.1, "chem_cyan"), (-0.36, "chem_lime"), (+0.36, "chem_amber"), (+1.1, "chem_pink")]):
        add_cyl(f"CH_TubeLiq_{ti}", (tx, 9.4, 1.55), 0.22, 1.25, mats[tmat], col)
        add_cyl(f"CH_TubeGl_{ti}", (tx, 9.4, 1.95), 0.26, 2.05, mats["glass"], col)
        add_cyl(f"CH_TubeRim_{ti}", (tx, 9.4, 2.98), 0.31, 0.12, mats["lab_white"], col)
    # Rising Rainbow Bubbles above Left Flasks
    for bi, (bx, by, bz, br, mk) in enumerate([
        (-6.8, 4.2, 3.15, 0.24, "chem_cyan"),
        (-6.35, 4.3, 3.85, 0.16, "chem_lime"),
        (-5.45, 4.4, 2.85, 0.20, "chem_pink"),
        (-5.0, 4.5, 3.55, 0.14, "chem_amber"),
    ]):
        add_sphere(f"CH_Bub_{bi}", (bx, by, bz), (br, br, br), mats[mk], col)

    # Right Bench: Glowing Giant 3D Molecule Sculpture on Pedestal!
    add_box("CH_BenchR", (+6.0, 4.4, 0.08), (3.3, 2.0, 1.05), mats["wood_b"], col, bevel=0.10)
    add_cyl("CH_MolStand", (+6.0, 4.3, 0.95), 0.42, 0.65, mats["lab_white"], col)
    center_p = Vector((+6.0, 4.3, 2.45))
    add_sphere("CH_AtomC", center_p, (0.64, 0.64, 0.64), mats["chem_purple"], col)
    for ai, (ax, ay, az, mk) in enumerate([(-1.05, -0.15, 0.78, "chem_cyan"), (+1.05, -0.10, 0.68, "chem_lime"), (0.0, -0.25, -1.02, "chem_pink"), (0.15, +0.45, 0.95, "chem_amber")]):
        vec = Vector((ax, ay, az))
        add_sphere(f"CH_AtomS_{ai}", center_p + vec, (0.38, 0.38, 0.38), mats[mk], col)
        rod = add_cyl(f"CH_Bond_{ai}", center_p + vec * 0.5, 0.11, vec.length, mats["lab_white"], col)
        rod.rotation_euler = vec.to_track_quat("Z", "Y").to_euler()

    add_puffy_cloud_cluster("CH_C1", -3.2, 14.5, 6.2, 1.25, mats, col)
    add_puffy_cloud_cluster("CH_C2", +3.4, 14.5, 6.0, 1.20, mats, col)
    return col


# ---------------------------------------------------------------------------
# 4 TRANSPARENT 3D CARTOON PROPS (384x384 RGBA)
# ---------------------------------------------------------------------------
def build_prop_question_block(mats):
    col = make_collection("Prop_QuestionBlock")
    add_question_block_mesh("P_QBlock", (0, 0, 0), 1.65, mats, col, rot=(math.radians(8), math.radians(-10), math.radians(18)))
    return col


def build_prop_green_pipe(mats):
    col = make_collection("Prop_GreenPipe")
    add_cyl("P_PipeShaft", (0, 0, -0.25), 0.72, 1.55, mats["pipe_green"], col, segs=36)
    add_cyl("P_PipeLip", (0, 0, +0.62), 0.90, 0.44, mats["pipe_green"], col, segs=36)
    add_cyl("P_PipeHole", (0, 0, +0.76), 0.62, 0.22, mats["pipe_dark"], col, segs=32)
    return col


def build_prop_treasure_chest(mats):
    col = make_collection("Prop_TreasureChest")
    add_box("P_ChestBase", (0, 0, -0.35), (1.65, 1.15, 0.95), mats["wood_a"], col, bevel=0.10)
    add_box("P_ChestBand", (0, 0, +0.06), (1.72, 1.22, 0.18), mats["gold"], col, bevel=0.05)
    add_box("P_ChestLatch", (0, -0.60, +0.02), (0.32, 0.16, 0.36), mats["gold_glow"], col, bevel=0.05)
    add_box("P_ChestLid", (0, +0.28, +0.58), (1.66, 1.16, 0.48), mats["wood_b"], col, bevel=0.10, rot=(math.radians(-28), 0, 0))
    add_box("P_ChestGlow", (0, -0.05, +0.16), (1.35, 0.85, 0.24), mats["gold_glow"], col, bevel=0.08)
    add_sphere("P_Coin1", (-0.34, -0.34, +0.34), (0.19, 0.08, 0.19), mats["gold_glow"], col)
    add_sphere("P_Coin2", (+0.30, -0.38, +0.44), (0.21, 0.08, 0.21), mats["gold_glow"], col)
    return col


def build_prop_slime_shield(mats):
    col = make_collection("Prop_SlimeShield")
    add_box("P_SlimeBody", (0, 0, -0.05), (1.55, 1.38, 1.38), mats["slime_jelly"], col, bevel=0.38)
    for sx in (-1.0, +1.0):
        add_sphere(f"P_SEye_{sx}", (sx * 0.34, -0.68, +0.16), (0.16, 0.10, 0.18), mats["eye_black"], col)
        add_sphere(f"P_SCatch_{sx}", (sx * 0.34 + 0.05, -0.76, +0.22), (0.045, 0.03, 0.045), mats["eye_white"], col)
        add_sphere(f"P_SBlush_{sx}", (sx * 0.52, -0.64, -0.06), (0.12, 0.05, 0.08), mats["flower_pink"], col)
    add_box("P_SSmile", (0, -0.69, -0.14), (0.34, 0.08, 0.11), mats["eye_black"], col, bevel=0.04)
    add_box("P_SCrown", (0, 0, +0.76), (0.62, 0.42, 0.28), mats["gold"], col, bevel=0.07)
    return col


def set_world_sky(top_hex, horizon_hex, strength=1.55):
    world = bpy.context.scene.world
    if world is None:
        world = bpy.data.worlds.new("SceneWorld")
        bpy.context.scene.world = world
    if world.node_tree is None:
        world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    map_r = nt.nodes.new("ShaderNodeMapRange")
    tc = nt.nodes.new("ShaderNodeTexCoord")

    map_r.inputs["From Min"].default_value = -0.18
    map_r.inputs["From Max"].default_value = 0.32
    map_r.inputs["To Min"].default_value = 0.0
    map_r.inputs["To Max"].default_value = 1.0
    map_r.clamp = True

    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = hex_to_rgba(horizon_hex)
    ramp.color_ramp.elements[1].position = 0.85
    ramp.color_ramp.elements[1].color = hex_to_rgba(top_hex)
    bg.inputs["Strength"].default_value = strength

    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], map_r.inputs["Value"])
    nt.links.new(map_r.outputs["Result"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def setup_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Punchy"
    except Exception:
        pass

    lights_col = make_collection("StudioLights")
    sun_d = bpy.data.lights.new("SunKey", type="SUN")
    sun_d.energy = 3.5
    sun_d.angle = math.radians(3.8)
    sun_o = bpy.data.objects.new("SunKey", sun_d)
    sun_o.rotation_euler = Euler((math.radians(40), math.radians(18), math.radians(-30)), "XYZ")
    link_obj(sun_o, lights_col)

    fill_d = bpy.data.lights.new("SoftFill", type="AREA")
    fill_d.energy = 280.0
    fill_d.size = 11.0
    fill_o = bpy.data.objects.new("SoftFill", fill_d)
    fill_o.location = (-8.5, -9.5, 6.8)
    fill_o.rotation_euler = Euler((math.radians(52), 0.0, math.radians(-36)), "XYZ")
    link_obj(fill_o, lights_col)

    cam_d = bpy.data.cameras.new("MainCam")
    cam_d.lens = 34.0
    cam_o = bpy.data.objects.new("MainCam", cam_d)
    link_obj(cam_o, lights_col)
    scene.camera = cam_o
    return scene, cam_o


def aim_camera(cam, loc, target):
    cam.location = Vector(loc)
    direction = Vector(target) - Vector(loc)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def hide_all(cols):
    for c in cols:
        c.hide_render = True
        c.hide_viewport = True


def show_only(col, cols):
    hide_all(cols)
    col.hide_render = False
    col.hide_viewport = False


def main():
    t0 = time.time()
    os.makedirs(OUT_DIR, exist_ok=True)
    scene, cam = setup_scene()
    mats = init_materials()

    worlds = [
        ("scene_chinese_forest_3d.png", build_world_chinese(mats), "#159AF5", "#C4F9DC"),
        ("scene_math_workshop_3d.png", build_world_math(mats), "#0C8BE8", "#B2E8FF"),
        ("scene_english_station_3d.png", build_world_english(mats), "#087FE0", "#A6E4FF"),
        ("scene_pinyin_forge_3d.png", build_world_pinyin(mats), "#FF8633", "#FFEBBE"),
        ("scene_chemistry_lab_3d.png", build_world_chemistry(mats), "#17A5F8", "#CCF9FF"),
    ]
    props = [
        ("prop_question_block_3d.png", build_prop_question_block(mats)),
        ("prop_green_pipe_3d.png", build_prop_green_pipe(mats)),
        ("prop_treasure_chest_3d.png", build_prop_treasure_chest(mats)),
        ("prop_slime_shield_3d.png", build_prop_slime_shield(mats)),
    ]
    all_cols = [w[1] for w in worlds] + [p[1] for p in props]

    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print(f"[SAVED] {BLEND_OUT}")

    # 1. Render 5 Rich Scenic 16:9 3D Diorama Worlds
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.film_transparent = False
    aim_camera(cam, (0.0, -10.5, 2.3), (0.0, 4.8, 0.8))

    for fname, col, sky_top, sky_hor in worlds:
        ts = time.time()
        show_only(col, all_cols)
        set_world_sky(sky_top, sky_hor, strength=1.55)
        scene.render.filepath = os.path.join(OUT_DIR, fname)
        bpy.ops.render.render(write_still=True)
        print(f"[RENDERED] {fname} in {time.time() - ts:.2f}s")

    # 2. Render 4 Transparent 3D Props
    scene.render.resolution_x = 384
    scene.render.resolution_y = 384
    scene.render.film_transparent = True
    set_world_sky("#FFFFFF", "#FFF7EB", strength=0.85)
    aim_camera(cam, (0.85, -4.4, 1.05), (0.0, 0.0, 0.05))

    for fname, col in props:
        ts = time.time()
        show_only(col, all_cols)
        scene.render.filepath = os.path.join(OUT_DIR, fname)
        bpy.ops.render.render(write_still=True)
        print(f"[RENDERED] {fname} in {time.time() - ts:.2f}s")

    print(f"[ALL_SCENES_V2_DONE] total={time.time() - t0:.2f}s")


if __name__ == "__main__":
    main()
