"""
Pokopia V3 Zero-Clipping Co-Origin Socket Characters, Allies, Animations & Gear Builder
Runs inside Blender 5.3.1 headless:
  - Hero_Duck (clean base body + SOCKET_Head / SOCKET_Eyes / SOCKET_Back / SOCKET_HandR + Idle/Walk/Cheer/Cast clips)
  - Hero_Capybara (clean base body + SOCKET_Head / SOCKET_Eyes / SOCKET_Back / SOCKET_HandR + Idle/Walk/Cheer/Cast clips)
  - Ally_Pigeon & Ally_Penguin (Idle/Cheer clips)
  - 5 Co-Origin Gear GLBs matching GEAR_CATALOG 1:1 (origin = exact socket origin (0,0,0), ZERO runtime Box3 math!):
      gear_explorer_helmet.glb  -> SOCKET_Head
      gear_sun_cap.glb          -> SOCKET_Head
      gear_orange_goggles.glb   -> SOCKET_Eyes
      gear_brick_pack.glb       -> SOCKET_Back
      gear_toy_blaster.glb      -> SOCKET_HandR
All meshes carry real UV maps + hand-painted soft-clay textures (zero dropped Blender procedural nodes).
"""

import math
import os
import sys
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Euler, Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from v3_painterly_textures import (
    build_all_v3_textures,
    make_textured_pbr_mat,
    make_solid_accent_mat,
    auto_box_uv,
)

PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
TEX_DIR = os.path.join(SCRIPT_DIR, "v3_textures")
OUT_GLB_DIR = os.path.join(PROJECT_ROOT, "web", "assets", "v3", "models")
BLEND_OUT = os.path.join(SCRIPT_DIR, "v3_characters_studio.blend")
os.makedirs(OUT_GLB_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Material Library (glTF-2.0-safe Textured Soft Polymer Clay + Clean Accents)
# ---------------------------------------------------------------------------
def init_v3_materials():
    tex = build_all_v3_textures(TEX_DIR)
    vn = tex["clay_velvet_normal"]

    def _clay(name, key, rough=0.54, emit=0.05, metal=0.0, n_str=0.18, coat=0.04):
        return make_textured_pbr_mat(
            name, tex[key], roughness=rough, metallic=metal,
            specular_ior=0.38, coat_weight=coat, coat_roughness=0.30,
            emission_strength=emit, normal_path=vn, normal_strength=n_str,
        )

    m = {
        "duck_yellow": _clay("V3_DuckYellow", "clay_duck_yellow", rough=0.54, emit=0.06, coat=0.05),
        "duck_bill": _clay("V3_DuckBill", "clay_duck_bill", rough=0.50, emit=0.05, coat=0.06),
        "duck_foot": _clay("V3_DuckFoot", "clay_duck_orange", rough=0.52, emit=0.05, coat=0.05),
        "vest_charcoal": _clay("V3_VestCharcoal", "clay_charcoal", rough=0.58, emit=0.0, coat=0.03),
        "vest_trim": _clay("V3_VestTrim", "clay_charcoal_trim", rough=0.55, emit=0.0, coat=0.03),
        "vest_patch": _clay("V3_VestPatch", "clay_teal", rough=0.62, emit=0.0, n_str=0.24),
        "helmet_charcoal": _clay("V3_HelmetCharcoal", "clay_charcoal", rough=0.56, emit=0.0, coat=0.04),
        "capy_caramel": _clay("V3_CapyCaramel", "clay_capy_caramel", rough=0.56, emit=0.05, coat=0.04),
        "capy_cocoa": _clay("V3_CapyCocoa", "clay_capy_cocoa", rough=0.55, emit=0.02, coat=0.05),
        "capy_blush": _clay("V3_CapyBlush", "clay_coral", rough=0.56, emit=0.05),
        "capy_olive": _clay("V3_CapyOlive", "clay_olive", rough=0.56, emit=0.0),
        "capy_olive_trim": _clay("V3_CapyOliveTrim", "clay_olive_trim", rough=0.54, emit=0.0),
        "star_gold": _clay("V3_StarGold", "clay_gold", rough=0.38, emit=0.10, coat=0.08),
        "teal_pack": _clay("V3_TealPack", "clay_teal", rough=0.56, emit=0.0),
        "sky_blue": _clay("V3_SkyBlue", "clay_sky", rough=0.52, emit=0.03),
        "coral_red": _clay("V3_CoralRed", "clay_coral", rough=0.52, emit=0.03),
        "cream_white": _clay("V3_CreamWhite", "clay_cream", rough=0.54, emit=0.03),
        "leaf_green": _clay("V3_LeafGreen", "clay_leaf", rough=0.54, emit=0.0),
        "pigeon_grey": _clay("V3_PigeonGrey", "clay_pigeon_grey", rough=0.55, emit=0.04),
        "pigeon_grey_dark": _clay("V3_PigeonGreyDark", "clay_pigeon_grey_dark", rough=0.56, emit=0.02),
        "satchel_tan": _clay("V3_SatchelTan", "clay_satchel_tan", rough=0.58, emit=0.0),
        "satchel_dark": _clay("V3_SatchelDark", "clay_satchel_dark", rough=0.60, emit=0.0),
        "penguin_navy": _clay("V3_PenguinNavy", "clay_penguin_navy", rough=0.56, emit=0.0),
        "khaki": _clay("V3_Khaki", "clay_khaki", rough=0.56, emit=0.02),
        "khaki_dark": _clay("V3_KhakiDark", "clay_khaki_dark", rough=0.58, emit=0.0),
        "goggles_orange": _clay("V3_GogglesOrange", "clay_rock_orange", rough=0.46, emit=0.04, coat=0.06),
        # 4-Class Modern Tactical Toy Squad Materials (01 Patrol / 02 Rock-Orange / 03 Moss-Green / 04 Copper-Red)
        "patrol_navy": _clay("V3_PatrolNavy", "clay_patrol_navy", rough=0.54, emit=0.0),
        "patrol_slate": _clay("V3_PatrolSlate", "clay_patrol_slate", rough=0.52, emit=0.0),
        "patrol_cyan": _clay("V3_PatrolCyan", "clay_patrol_cyan", rough=0.48, emit=0.04),
        "rock_cream": _clay("V3_RockCream", "clay_rock_cream", rough=0.52, emit=0.03),
        "rock_stone": _clay("V3_RockStone", "clay_rock_stone", rough=0.54, emit=0.0),
        "rock_orange": _clay("V3_RockOrange", "clay_rock_orange", rough=0.46, emit=0.04, coat=0.06),
        "moss_dark": _clay("V3_MossDark", "clay_moss_dark", rough=0.56, emit=0.0),
        "moss_lime": _clay("V3_MossLime", "clay_moss_lime", rough=0.46, emit=0.04),
        "copper_red": _clay("V3_CopperRed", "clay_copper_red", rough=0.54, emit=0.0),
        "copper_metal": _clay("V3_CopperMetal", "clay_copper_metal", rough=0.34, emit=0.0, metal=0.28, n_str=0.10, coat=0.10),
        "copper_tan": _clay("V3_CopperTan", "clay_copper_tan", rough=0.54, emit=0.0),
        "mint_accent": _clay("V3_MintAccent", "clay_mint", rough=0.48, emit=0.02),
        # Clean crisp Pop-Mart glossy accents (zero clay grain on glass eyes & lenses!)
        "eye_black": make_solid_accent_mat("V3_EyeBlack", "#07080E", roughness=0.03),
        "catchlight": make_solid_accent_mat("V3_Catchlight", "#FFFFFF", roughness=0.06, emission_strength=1.40),
        "teardrop": make_solid_accent_mat("V3_Teardrop", "#72E6FF", roughness=0.06, emission_strength=0.22),
        "visor_sky": make_solid_accent_mat("V3_VisorSky", "#88CDE0", roughness=0.10, emission_strength=0.10),
        "visor_amber": make_solid_accent_mat("V3_VisorAmber", "#FFB224", roughness=0.08, emission_strength=0.16),
        "visor_back": make_solid_accent_mat("V3_VisorBack", "#3E5B6E", roughness=0.28),
        "bill_crease": make_solid_accent_mat("V3_BillCrease", "#A63412", roughness=0.56),
        "dark_line": make_solid_accent_mat("V3_DarkLine", "#2A160B", roughness=0.42),
        "strap_dark": make_solid_accent_mat("V3_StrapDark", "#262B34", roughness=0.56),
    }
    return m


# ---------------------------------------------------------------------------
# Clean Low-Poly Smooth Geometry Helpers (Optimized for 60fps + Draco!)
# ---------------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def ensure_collection(name: str):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    return col


def link_obj(obj, collection=None):
    target = collection or bpy.context.scene.collection
    if obj.name not in target.objects:
        target.objects.link(obj)
    for col in list(obj.users_collection):
        if col != target:
            col.objects.unlink(obj)
    return obj


def make_empty(name: str, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), parent=None, collection=None):
    emp = bpy.data.objects.new(name, None)
    emp.empty_display_type = "ARROWS"
    emp.empty_display_size = 0.25
    emp.location = Vector(loc)
    emp.rotation_euler = Euler(rot, "XYZ")
    emp.scale = Vector(scale)
    link_obj(emp, collection)
    if parent is not None:
        emp.parent = parent
    return emp


def set_smooth_polys(mesh):
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))


def finish_mesh(
    name, mesh, mat, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1),
    parent=None, collection=None, uv_scale=1.0, subsurf=0,
    solidify=0.0, solidify_offset=0.85,
):
    set_smooth_polys(mesh)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, "XYZ")
    obj.scale = Vector(scale)
    if mat is not None:
        obj.data.materials.append(mat)
    link_obj(obj, collection)
    if parent is not None:
        obj.parent = parent
    if solidify > 0.0 or subsurf > 0:
        if solidify > 0.0:
            sol = obj.modifiers.new("Solidify", "SOLIDIFY")
            sol.thickness = solidify
            sol.offset = solidify_offset
            sol.use_rim = True
        if subsurf > 0:
            mod = obj.modifiers.new("Subsurf", "SUBSURF")
            mod.levels = subsurf
            mod.render_levels = subsurf
        depsgraph = bpy.context.evaluated_depsgraph_get()
        eval_obj = obj.evaluated_get(depsgraph)
        new_mesh = bpy.data.meshes.new_from_object(eval_obj)
        set_smooth_polys(new_mesh)
        old_mesh = obj.data
        obj.modifiers.clear()
        obj.data = new_mesh
        if mat is not None and len(obj.data.materials) == 0:
            obj.data.materials.append(mat)
        bpy.data.meshes.remove(old_mesh)
    auto_box_uv(obj, scale=uv_scale)
    return obj


def add_lathe_body(name, profile, mat, segments=64, parent=None, collection=None, uv_scale=0.65, subsurf=1):
    """High-Definition silky-smooth Pop-Mart watertight lathe body with Catmull-Rom rings + Subsurf!"""
    smooth_prof = []
    n = len(profile)
    for i in range(n - 1):
        p0 = profile[max(0, i - 1)]
        p1 = profile[i]
        p2 = profile[i + 1]
        p3 = profile[min(n - 1, i + 2)]
        for s in range(3):
            t = s / 3.0
            t2, t3 = t * t, t * t * t
            interp = tuple(
                0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)
                for k in range(4)
            )
            smooth_prof.append(interp)
    smooth_prof.append(profile[-1])

    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm = bmesh.new()
    rings = []
    for z, rx, ry, y_off in smooth_prof:
        row = []
        for i in range(segments):
            th = (2.0 * math.pi * i) / segments
            x = math.sin(th) * max(0.02, rx)
            y = -math.cos(th) * max(0.02, ry) + y_off
            row.append(bm.verts.new((x, y, z)))
        rings.append(row)

    for r in range(len(rings) - 1):
        for i in range(segments):
            jn = (i + 1) % segments
            bm.faces.new([rings[r][i], rings[r][jn], rings[r + 1][jn], rings[r + 1][i]])

    z0, _, _, y0 = profile[0]
    bot = bm.verts.new((0.0, y0, z0 - 0.015))
    for i in range(segments):
        jn = (i + 1) % segments
        bm.faces.new([bot, rings[0][jn], rings[0][i]])

    z1, _, _, y1 = profile[-1]
    top = bm.verts.new((0.0, y1, z1 + 0.015))
    for i in range(segments):
        jn = (i + 1) % segments
        bm.faces.new([top, rings[-1][i], rings[-1][jn]])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return finish_mesh(name, mesh, mat, parent=parent, collection=collection, uv_scale=uv_scale, subsurf=subsurf)


def add_sphere(name, loc, radii, mat, rot=(0, 0, 0), segs=36, rings=24, parent=None, collection=None):
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    rx, ry, rz = radii
    for v in bm.verts:
        v.co.x *= rx
        v.co.y *= ry
        v.co.z *= rz
    bm.to_mesh(mesh)
    bm.free()
    return finish_mesh(name, mesh, mat, loc=loc, rot=rot, parent=parent, collection=collection)


def add_capsule(name, loc, radius, length, mat, rot=(0, 0, 0), segs=28, cap_rings=10, parent=None, collection=None):
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm = bmesh.new()
    half_h = max(0.001, length * 0.5)
    ring_verts = []
    for k in range(cap_rings, 0, -1):
        phi = (math.pi * 0.5) * (k / cap_rings)
        r = radius * math.cos(phi)
        z = -half_h - radius * math.sin(phi)
        if r > 1e-4:
            row = [bm.verts.new((r * math.cos(2 * math.pi * i / segs), r * math.sin(2 * math.pi * i / segs), z)) for i in range(segs)]
            ring_verts.append(row)
    for z in (-half_h, +half_h):
        row = [bm.verts.new((radius * math.cos(2 * math.pi * i / segs), radius * math.sin(2 * math.pi * i / segs), z)) for i in range(segs)]
        ring_verts.append(row)
    for k in range(1, cap_rings):
        phi = (math.pi * 0.5) * (k / cap_rings)
        r = radius * math.cos(phi)
        z = +half_h + radius * math.sin(phi)
        if r > 1e-4:
            row = [bm.verts.new((r * math.cos(2 * math.pi * i / segs), r * math.sin(2 * math.pi * i / segs), z)) for i in range(segs)]
            ring_verts.append(row)

    for r_idx in range(len(ring_verts) - 1):
        for i in range(segs):
            jn = (i + 1) % segs
            bm.faces.new([ring_verts[r_idx][i], ring_verts[r_idx][jn], ring_verts[r_idx + 1][jn], ring_verts[r_idx + 1][i]])

    bot_v = bm.verts.new((0, 0, -half_h - radius))
    top_v = bm.verts.new((0, 0, +half_h + radius))
    for i in range(segs):
        jn = (i + 1) % segs
        bm.faces.new([bot_v, ring_verts[0][jn], ring_verts[0][i]])
        bm.faces.new([top_v, ring_verts[-1][i], ring_verts[-1][jn]])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return finish_mesh(name, mesh, mat, loc=loc, rot=rot, parent=parent, collection=collection)


def sample_lathe_surface(profile, z, theta_deg, normal_offset=0.0):
    """Exact mathematical surface point (x, y, z) on a lathe profile at angle theta_deg (0 = front -Y, +90 = right +X, -90 = left -X)."""
    # Piecewise linear interpolation along profile rings
    if z <= profile[0][0]:
        rx, ry, y_off = profile[0][1], profile[0][2], profile[0][3]
    elif z >= profile[-1][0]:
        rx, ry, y_off = profile[-1][1], profile[-1][2], profile[-1][3]
    else:
        rx, ry, y_off = profile[-1][1], profile[-1][2], profile[-1][3]
        for i in range(len(profile) - 1):
            z0, rx0, ry0, yo0 = profile[i]
            z1, rx1, ry1, yo1 = profile[i + 1]
            if z0 <= z <= z1:
                t = (z - z0) / max(1e-5, z1 - z0)
                rx = rx0 + (rx1 - rx0) * t
                ry = ry0 + (ry1 - ry0) * t
                y_off = yo0 + (yo1 - yo0) * t
                break
    th = math.radians(theta_deg)
    st, ct = math.sin(th), math.cos(th)
    x = st * (rx + normal_offset)
    y = -ct * (ry + normal_offset) + y_off
    return (x, y, z)


def add_pillow_box(name, loc, size, mat, bevel_ratio=0.28, taper_top=1.0, rot=(0, 0, 0), parent=None, collection=None, subsurf=0):
    """Smooth parametric Pop-Mart clay pillow-box via superellipsoid (crisp rounded rectangles, zero blobby spheres!)."""
    sx, sy, sz = size
    p = max(2.6, min(4.8, 5.2 - bevel_ratio * 5.8))
    return add_superellipsoid(
        name, loc, (sx * 0.5, sy * 0.5, sz * 0.5), mat,
        p_xy=p, p_z=p * 0.94, taper_top=taper_top, rot=rot, parent=parent, collection=collection,
    )


def add_superellipsoid(name, loc, radii, mat, p_xy=3.0, p_z=2.8, taper_top=0.72, rot=(0, 0, 0), parent=None, collection=None):
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm = bmesh.new()
    nu, nv = 40, 24
    rx, ry, rz = radii

    def spow(val, exp):
        return math.copysign(abs(val) ** exp, val)

    rings = []
    for iv in range(1, nv):
        phi = -math.pi * 0.5 + math.pi * (iv / nv)
        cp, sp = math.cos(phi), math.sin(phi)
        z = rz * spow(sp, 2.0 / p_z)
        r_xy = spow(cp, 2.0 / p_z)
        t_top = max(0.0, (z / max(rz, 1e-4) + 1.0) * 0.5)
        taper = 1.0 + (taper_top - 1.0) * (t_top ** 1.5)
        row = []
        for iu in range(nu):
            th = 2.0 * math.pi * iu / nu
            x = rx * taper * r_xy * spow(math.cos(th), 2.0 / p_xy)
            y = ry * taper * r_xy * spow(math.sin(th), 2.0 / p_xy)
            row.append(bm.verts.new((x, y, z)))
        rings.append(row)

    bot = bm.verts.new((0, 0, -rz))
    top = bm.verts.new((0, 0, +rz))
    for iu in range(nu):
        jn = (iu + 1) % nu
        bm.faces.new([bot, rings[0][jn], rings[0][iu]])
        bm.faces.new([top, rings[-1][iu], rings[-1][jn]])
    for r in range(len(rings) - 1):
        for iu in range(nu):
            jn = (iu + 1) % nu
            bm.faces.new([rings[r][iu], rings[r][jn], rings[r + 1][jn], rings[r + 1][iu]])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return finish_mesh(name, mesh, mat, loc=loc, rot=rot, parent=parent, collection=collection)


def add_tube_curve(name, pts, radius, mat, parent=None, collection=None, closed=False, segs=18):
    """Build a silky-smooth watertight mesh tube directly from polyline points (Pop-Mart HD curvature!)."""
    # Catmull-Rom / subdiv smoothing along pts
    dense = []
    n = len(pts)
    pvecs = [Vector(p) for p in pts]
    if n >= 3:
        steps = 6
        for i in range(n if closed else n - 1):
            p0 = pvecs[(i - 1) % n] if closed else pvecs[max(0, i - 1)]
            p1 = pvecs[i]
            p2 = pvecs[(i + 1) % n]
            p3 = pvecs[(i + 2) % n] if closed else pvecs[min(n - 1, i + 2)]
            for s in range(steps):
                t = s / steps
                t2, t3 = t * t, t * t * t
                pos = 0.5 * (
                    (2 * p1)
                    + (-p0 + p2) * t
                    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
                    + (-p0 + 3 * p1 - 3 * p2 + p3) * t3
                )
                dense.append(pos)
        if not closed:
            dense.append(pvecs[-1])
    else:
        dense = pvecs

    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm = bmesh.new()
    rings = []
    m = len(dense)
    prev_n = None
    for idx, p in enumerate(dense):
        if closed:
            tang = (dense[(idx + 1) % m] - dense[(idx - 1) % m]).normalized()
        elif idx == 0:
            tang = (dense[1] - dense[0]).normalized()
        elif idx == m - 1:
            tang = (dense[-1] - dense[-2]).normalized()
        else:
            tang = (dense[idx + 1] - dense[idx - 1]).normalized()
        if tang.length < 1e-6:
            tang = Vector((0, 0, 1))
        if prev_n is None:
            ref = Vector((0, 0, 1)) if abs(tang.z) < 0.9 else Vector((1, 0, 0))
            norm = tang.cross(ref).normalized()
        else:
            norm = (prev_n - tang * prev_n.dot(tang))
            norm = norm.normalized() if norm.length > 1e-5 else tang.cross(Vector((0, 0, 1))).normalized()
        prev_n = norm
        binorm = tang.cross(norm).normalized()
        row = []
        for s in range(segs):
            ang = 2.0 * math.pi * s / segs
            vpos = p + (norm * math.cos(ang) + binorm * math.sin(ang)) * radius
            row.append(bm.verts.new(vpos))
        rings.append(row)

    for r in range(m if closed else m - 1):
        rn = (r + 1) % m
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new([rings[r][s], rings[r][sn], rings[rn][sn], rings[rn][s]])

    if not closed:
        c0 = bm.verts.new(dense[0] - (dense[1] - dense[0]).normalized() * (radius * 0.6))
        c1 = bm.verts.new(dense[-1] + (dense[-1] - dense[-2]).normalized() * (radius * 0.6))
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new([c0, rings[0][sn], rings[0][s]])
            bm.faces.new([c1, rings[-1][s], rings[-1][sn]])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return finish_mesh(name, mesh, mat, parent=parent, collection=collection)


def add_puffy_star(name, loc, outer_r, inner_r, depth, mat, rot=(0, 0, 0), parent=None, collection=None):
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm = bmesh.new()
    rim = []
    for k in range(10):
        ang = math.radians(90.0 + k * 36.0)
        r = outer_r if k % 2 == 0 else inner_r
        rim.append(bm.verts.new((r * math.cos(ang), 0.0, r * math.sin(ang))))
    front = bm.verts.new((0.0, -depth * 0.65, 0.0))
    back = bm.verts.new((0.0, +depth * 0.65, 0.0))
    for k in range(10):
        kn = (k + 1) % 10
        bm.faces.new([front, rim[k], rim[kn]])
        bm.faces.new([back, rim[kn], rim[k]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return finish_mesh(name, mesh, mat, loc=loc, rot=rot, parent=parent, collection=collection)


def build_curved_shell_helmet(
    name, parent, mat,
    center_z=0.04, rx=0.565, ry=0.545, rz=0.51,
    brow_z_rel=0.165, ear_z_rel=-0.04, back_z_rel=-0.14,
    thickness=0.056, collection=None
):
    """Exact Pop-Mart flared tactical dome helmet with sweeping temple ear guards + Solidify + Subsurf L2!"""
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm = bmesh.new()
    n_u = 48
    n_v = 14
    rings = []
    for iv in range(n_v):
        t = iv / (n_v - 1)
        row = []
        for iu in range(n_u):
            theta = 2.0 * math.pi * iu / n_u
            sin_t = math.sin(theta)
            cos_t = math.cos(theta)
            front_mask = max(0.0, cos_t) ** 2.0
            back_mask = max(0.0, -cos_t) ** 1.6
            side_mask = (sin_t * sin_t) ** 1.3
            z_rim = (
                brow_z_rel * front_mask + ear_z_rel * side_mask + back_z_rel * back_mask
            ) / max(1e-4, front_mask + side_mask + back_mask)
            # Signature subtle outward rim flare matching Pop-Mart reference!
            rim_flare = 1.0 + 0.052 * ((1.0 - t) ** 2.4) * (0.45 + 0.55 * side_mask)
            phi_min = math.asin(max(-0.85, min(0.85, z_rim / rz)))
            phi_max = math.radians(84.0)
            phi = phi_min + t * (phi_max - phi_min)
            c_phi, s_phi = math.cos(phi), math.sin(phi)
            x = sin_t * c_phi * rx * rim_flare
            y = -cos_t * c_phi * ry * rim_flare
            z = center_z + s_phi * rz
            row.append(bm.verts.new((x, y, z)))
        rings.append(row)

    for iv in range(n_v - 1):
        for iu in range(n_u):
            jn = (iu + 1) % n_u
            bm.faces.new([rings[iv][iu], rings[iv][jn], rings[iv + 1][jn], rings[iv + 1][iu]])

    top_pole = bm.verts.new((0.0, 0.0, center_z + rz * 1.005))
    for iu in range(n_u):
        jn = (iu + 1) % n_u
        bm.faces.new([rings[-1][iu], rings[-1][jn], top_pole])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return finish_mesh(
        name, mesh, mat, parent=parent, collection=collection,
        solidify=thickness, solidify_offset=0.85, subsurf=2,
    )


def build_curved_visor_goggles_mesh(
    prefix, parent, frame_mat, lens_mat, back_mat, strap_mat,
    arc_rx=0.495, arc_ry=0.482, half_angle_deg=46.0, visor_height=0.255,
    strap_rx=0.542, strap_ry=0.525, collection=None,
):
    """Exact 4-layer sculpted Pop-Mart curved ski/pilot goggle visor (Solidify+Subsurf L2, ZERO black corner gaps!)."""
    def _panel(pname, mat, r_off, h_scale, ang_scale, thick, is_frame=False, sub=2):
        mesh = bpy.data.meshes.new(pname + "_Mesh")
        bm = bmesh.new()
        nu, nv = 32, 10
        rx = arc_rx + r_off
        ry = arc_ry + r_off
        half_ang = math.radians(half_angle_deg * ang_scale)
        hh = visor_height * 0.5 * h_scale
        grid = []
        for iv in range(nv):
            v = iv / (nv - 1)
            row = []
            for iu in range(nu):
                u = (iu / (nu - 1)) * 2.0 - 1.0
                theta = u * half_ang
                corner_taper = math.sqrt(max(0.20, 1.0 - (u ** 4) * 0.70))
                top_z = +hh * (0.88 + 0.16 * (1.0 - u * u)) * corner_taper
                nose_dip = 0.26 * hh * math.exp(-((u * 3.1) ** 2))
                bot_z = (-hh * 0.92 + nose_dip) * corner_taper
                z = bot_z + v * (top_z - bot_z)
                dome_bulge = 0.040 * (1.0 - (2.0 * v - 1.0) ** 2)
                x = math.sin(theta) * (rx + dome_bulge)
                y = -math.cos(theta) * (ry + dome_bulge)
                row.append(bm.verts.new((x, y, z)))
            grid.append(row)
        for iv in range(nv - 1):
            for iu in range(nu - 1):
                if is_frame and (1 <= iv <= nv - 3 and 2 <= iu <= nu - 4):
                    continue
                bm.faces.new([grid[iv][iu], grid[iv][iu + 1], grid[iv + 1][iu + 1], grid[iv + 1][iu]])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        return finish_mesh(
            pname, mesh, mat, parent=parent, collection=collection,
            solidify=thick, solidify_offset=0.0, subsurf=sub,
        )

    # 1. Chunky sculpted matte bezel frame
    _panel(f"{prefix}_Frame", frame_mat, r_off=0.068, h_scale=1.18, ang_scale=1.08, thick=0.088, is_frame=True, sub=2)
    # 2. Inner deep backing behind lens (guarantees zero transparent corner gaps!)
    _panel(f"{prefix}_LensBack", back_mat, r_off=0.032, h_scale=0.94, ang_scale=0.94, thick=0.022, is_frame=False, sub=1)
    # 3. Glossy curved ice-sky visor lens dome
    _panel(f"{prefix}_Lens", lens_mat, r_off=0.062, h_scale=0.96, ang_scale=0.96, thick=0.030, is_frame=False, sub=2)

    # 4. 360° Horizontally-Compensated Contour Strap:
    # Compensates for -22° SOCKET_Eyes tilt so rear half rises gently and wraps 100% OUTSIDE the skull/helmet all around!
    sm = bpy.data.meshes.new(f"{prefix}_Strap_Mesh")
    sbm = bmesh.new()
    n_seg = 56
    band_h = 0.086
    rb, rt = [], []
    for i in range(n_seg):
        th = 2.0 * math.pi * i / n_seg
        ct = math.cos(th)
        st = math.sin(th)
        # Rear elevation lift (+0.175 at back th=pi) cancels the -22° tilt so strap stays level on the upper dome!
        rear_t = 0.5 * (1.0 - ct)
        z_lift = 0.175 * (rear_t ** 1.15)
        # Subtle side/rear clearance expansion so strap hugs OUTSIDE both Duck & Capybara profiles cleanly
        r_boost = 1.0 + 0.045 * (st * st) + 0.035 * rear_t
        x = st * strap_rx * r_boost
        y = -ct * strap_ry * r_boost
        rb.append(sbm.verts.new((x, y, z_lift - band_h * 0.5)))
        rt.append(sbm.verts.new((x, y, z_lift + band_h * 0.5)))
    for i in range(n_seg):
        j = (i + 1) % n_seg
        sbm.faces.new([rb[i], rb[j], rt[j], rt[i]])
    bmesh.ops.recalc_face_normals(sbm, faces=sbm.faces)
    sbm.to_mesh(sm)
    sbm.free()
    finish_mesh(
        f"{prefix}_Strap", sm, strap_mat, loc=(0.0, 0.0, -0.008),
        parent=parent, collection=collection, solidify=0.030, solidify_offset=0.85, subsurf=1,
    )


def build_vest_shell(name, parent, mat, z_samples, thickness=0.046, collection=None):
    """High-Definition Pop-Mart curved vest/sweater shell hugging torso smoothly (exact scoop neckline + armhole dip + Subsurf L2!)."""
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    bm = bmesh.new()
    nu = 48
    o_rings, i_rings = [], []
    n_z = len(z_samples)
    for iz, (zv, rxv, ryv) in enumerate(z_samples):
        o_row, i_row = [], []
        t_top = iz / (n_z - 1)
        for iu in range(nu):
            th = 2.0 * math.pi * iu / nu
            st, ct = math.sin(th), math.cos(th)
            scoop = 0.14 * (max(0.0, ct) ** 1.8) * (t_top ** 1.6)
            arm_dip = 0.08 * (abs(st) ** 3.5) * (t_top ** 1.4)
            z_cur = zv - scoop - arm_dip
            i_row.append(bm.verts.new((st * rxv, -ct * ryv, z_cur)))
            o_row.append(bm.verts.new((st * (rxv + thickness), -ct * (ryv + thickness), z_cur)))
        i_rings.append(i_row)
        o_rings.append(o_row)

    for iz in range(n_z - 1):
        for iu in range(nu):
            jn = (iu + 1) % nu
            bm.faces.new([o_rings[iz][iu], o_rings[iz][jn], o_rings[iz + 1][jn], o_rings[iz + 1][iu]])
            bm.faces.new([i_rings[iz][jn], i_rings[iz][iu], i_rings[iz + 1][iu], i_rings[iz + 1][jn]])

    for iu in range(nu):
        jn = (iu + 1) % nu
        bm.faces.new([i_rings[0][iu], i_rings[0][jn], o_rings[0][jn], o_rings[0][iu]])
        bm.faces.new([o_rings[-1][iu], o_rings[-1][jn], i_rings[-1][jn], i_rings[-1][iu]])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return finish_mesh(name, mesh, mat, parent=parent, collection=collection, subsurf=2)


# ---------------------------------------------------------------------------
# HERO 1: Hero_Duck (1:1 Reference 00/01 Base + 00/02 Wing-Hands + 01/01 Patrol Light Vest + 5 Exact Sockets!)
# ---------------------------------------------------------------------------
def build_hero_duck(mats, col):
    p = "Duck"
    root = make_empty("HeroDuck_Root", collection=col)

    # Plump 3-toe red-orange webbed feet resting cleanly at z = 0.00 (exact 00/01 proportions!)
    feet = {}
    for side, sx in (("L", -1.0), ("R", +1.0)):
        fp = make_empty(f"{p}_Foot_{side}", loc=(sx * 0.27, 0.0, 0.065), rot=(0, 0, -sx * math.radians(10)), parent=root, collection=col)
        feet[side] = fp
        add_sphere(f"{p}_FootAnkle_{side}", (0.0, 0.02, 0.075), (0.11, 0.11, 0.095), mats["duck_foot"], parent=fp, collection=col)
        add_sphere(f"{p}_FootPad_{side}", (0.0, -0.05, -0.005), (0.19, 0.22, 0.064), mats["duck_foot"], parent=fp, collection=col)
        for ti, (tx, ty, tr) in enumerate([(-0.11, -0.21, 0.064), (0.0, -0.25, 0.070), (+0.11, -0.21, 0.064)]):
            add_sphere(f"{p}_Toe_{side}_{ti}", (tx, ty, -0.010), (tr, tr * 1.15, 0.055), mats["duck_foot"], parent=fp, collection=col)

    body = make_empty(f"{p}_BodyPivot", loc=(0.0, 0.0, 0.10), parent=root, collection=col)

    # Exact 00/01 Golden-Butter Peanut/Pear Silhouette (wide plump belly -> slight waist -> smooth dome head!)
    duck_profile = [
        (0.00, 0.18, 0.17, 0.00),
        (0.08, 0.46, 0.43, 0.00),
        (0.24, 0.65, 0.60, 0.00),
        (0.46, 0.69, 0.64, 0.00),
        (0.72, 0.61, 0.56, 0.00),
        (0.96, 0.54, 0.51, 0.00),
        (1.20, 0.535, 0.51, 0.00),
        (1.44, 0.525, 0.50, 0.00),
        (1.66, 0.44, 0.42, 0.00),
        (1.78, 0.22, 0.21, 0.00),
    ]
    add_lathe_body(f"{p}_Body", duck_profile, mats["duck_yellow"], segments=64, parent=body, collection=col, subsurf=1)

    # Signature cute round golden duck tail nub at lower rear
    add_sphere(f"{p}_TailNub", (0.0, +0.62, 0.30), (0.145, 0.145, 0.135), mats["duck_yellow"], parent=body, collection=col)

    # High-Definition 7-ring Pop-Mart Curved Vest / Casual Knit Sweater Shell (exact scooped neckline + armhole dip!)
    vest_rings = [
        (0.24, 0.652, 0.602),
        (0.34, 0.688, 0.630),
        (0.46, 0.700, 0.642),
        (0.58, 0.680, 0.622),
        (0.70, 0.642, 0.588),
        (0.81, 0.598, 0.550),
        (0.90, 0.568, 0.525),
    ]
    build_vest_shell(f"{p}_Vest", body, mats["vest_charcoal"], vest_rings, thickness=0.046, collection=col)

    # Scoop-hugging refined ribbed neckline collar & lower hem (silky clean in Casual Sweater mode & Soldier mode!)
    collar_pts = []
    for a_idx in range(36):
        th = 2.0 * math.pi * a_idx / 36.0
        st, ct = math.sin(th), math.cos(th)
        scoop = 0.14 * (max(0.0, ct) ** 1.8)
        arm_dip = 0.08 * (abs(st) ** 3.5)
        z_c = 0.90 - scoop - arm_dip
        collar_pts.append((st * (0.568 + 0.036), -ct * (0.525 + 0.036), z_c))
    add_tube_curve(f"{p}_VestCollar", collar_pts, 0.032, mats["patrol_cyan"], parent=body, collection=col, closed=True)

    hem_pts = [sample_lathe_surface(duck_profile, 0.24, a, 0.048) for a in range(0, 360, 10)]
    add_tube_curve(f"{p}_VestHem", hem_pts, 0.022, mats["strap_dark"], parent=body, collection=col, closed=True)

    # Yesterday's Sculpted Pop-Mart Tactical Straps, Buckles, Slate Velcro Chest Patch & Twin Chunky Sculpted Pouches!
    # (All automatically hidden in Stage 0 Casual Sweater mode by assetManager.js!)
    for side, sx in (("L", -1.0), ("R", +1.0)):
        strap_pts = [
            (sx * 0.34, -0.575, 0.78),
            (sx * 0.44, -0.455, 0.91),
            (sx * 0.555, -0.14, 0.98),
            (sx * 0.545, +0.20, 0.95),
            (sx * 0.34, +0.56, 0.80),
        ]
        add_tube_curve(f"{p}_VestStrap_{side}", strap_pts, 0.040, mats["vest_trim"], parent=body, collection=col)
        add_pillow_box(
            f"{p}_VestBuckle_{side}",
            (sx * 0.385, -0.548, 0.84),
            (0.11, 0.058, 0.125),
            mats["vest_trim"],
            bevel_ratio=0.22,
            rot=(math.radians(18.0), math.radians(-sx * 20.0), math.radians(-sx * 28.0)),
            parent=body, collection=col,
        )

    # Slate-teal Velcro chest badge strip (exact Pop-Mart reference!)
    add_pillow_box(
        f"{p}_VestPatch",
        (0.0, -0.642, 0.675),
        (0.40, 0.048, 0.102),
        mats["vest_patch"],
        bevel_ratio=0.24,
        rot=(math.radians(8.0), 0.0, 0.0),
        parent=body, collection=col,
    )

    # Left chunky rounded front tactical pouch with rounded flap & 3 crisp vertical sculpted ribs!
    pouch_l = make_empty(f"{p}_VestPouchL", loc=(-0.215, -0.668, 0.44), rot=(math.radians(-4.0), 0.0, math.radians(+16.0)), parent=body, collection=col)
    add_pillow_box(f"{p}_VestPouchL_Body", (0.0, 0.0, 0.0), (0.31, 0.18, 0.30), mats["vest_trim"], bevel_ratio=0.24, parent=pouch_l, collection=col)
    add_pillow_box(f"{p}_VestPouchL_Flap", (0.0, -0.025, 0.065), (0.30, 0.155, 0.17), mats["vest_charcoal"], bevel_ratio=0.25, parent=pouch_l, collection=col)
    for rx_rib in (-0.078, 0.0, +0.078):
        add_capsule(f"{p}_VestPouchL_Rib_{rx_rib:.2f}", (rx_rib, -0.098, -0.02), 0.015, 0.19, mats["vest_trim"], parent=pouch_l, collection=col)

    # Right chunky rounded front tactical pouch with flap & twin vertical buckle straps!
    pouch_r = make_empty(f"{p}_VestPouchR", loc=(+0.215, -0.668, 0.44), rot=(math.radians(-4.0), 0.0, math.radians(-16.0)), parent=body, collection=col)
    add_pillow_box(f"{p}_VestPouchR_Body", (0.0, 0.0, 0.0), (0.31, 0.18, 0.30), mats["vest_trim"], bevel_ratio=0.24, parent=pouch_r, collection=col)
    add_pillow_box(f"{p}_VestPouchR_Flap", (0.0, -0.022, 0.085), (0.315, 0.17, 0.135), mats["vest_charcoal"], bevel_ratio=0.26, parent=pouch_r, collection=col)
    for sx_st in (-0.072, +0.072):
        add_pillow_box(f"{p}_VestPouchR_Strap_{sx_st:.2f}", (sx_st, -0.098, 0.005), (0.046, 0.038, 0.23), mats["strap_dark"], bevel_ratio=0.28, parent=pouch_r, collection=col)

    # Rear compact graphite waist box with cyan accent strip cleanly above tail nub
    add_pillow_box(f"{p}_VestRearBox", (0.0, +0.635, 0.46), (0.44, 0.16, 0.18), mats["vest_trim"], bevel_ratio=0.28, parent=body, collection=col)
    add_pillow_box(f"{p}_VestRearCyan", (0.0, +0.715, 0.46), (0.22, 0.04, 0.055), mats["patrol_cyan"], bevel_ratio=0.35, parent=body, collection=col)

    # Articulated plump forward-curving Wing-Hands (opposable inner thumb + 3 scalloped short wing fingers!)
    wing_l = make_empty(f"{p}_WingL_Pivot", loc=(-0.58, -0.02, 0.72), parent=body, collection=col)
    wing_r = make_empty(f"{p}_WingR_Pivot", loc=(+0.58, -0.02, 0.72), parent=body, collection=col)
    for side, sx, wp in (("L", -1.0, wing_l), ("R", +1.0, wing_r)):
        add_sphere(f"{p}_WingMain_{side}", (sx * 0.16, -0.05, -0.10), (0.22, 0.14, 0.17), mats["duck_yellow"], rot=(math.radians(10), sx * math.radians(28), -sx * math.radians(14)), parent=wp, collection=col)
        add_capsule(f"{p}_WingThumb_{side}", (sx * 0.19, -0.17, -0.02), 0.052, 0.085, mats["duck_yellow"], rot=(math.radians(65), -sx * math.radians(22), 0), parent=wp, collection=col)
        for fi, (fx, fy, fz, fr) in enumerate([(0.29, -0.12, -0.09, 0.060), (0.31, -0.15, -0.16, 0.062), (0.27, -0.13, -0.22, 0.056)]):
            add_sphere(f"{p}_WingTip_{side}_{fi}", (sx * fx, fy, fz), (fr * 1.15, fr * 1.05, fr * 0.92), mats["duck_yellow"], parent=wp, collection=col)

    # Iconic Pop-Mart Expressive Face (Glossy obsidian glass-bead eyes + twin catchlights + twin sky-blue teardrops + sculpted pouty cupid-bow bill!)
    face = make_empty(f"{p}_FacePivot", loc=(0.0, 0.0, 1.25), parent=body, collection=col)
    for side, sx in (("L", -1.0), ("R", +1.0)):
        ex = sx * 0.275
        ep = make_empty(f"{p}_EyePiv_{side}", loc=(ex, -0.435, 0.105), rot=(0, 0, math.radians(sx * 23.0)), parent=face, collection=col)
        add_sphere(f"{p}_Eye_{side}", (0.0, 0.0, 0.0), (0.116, 0.072, 0.128), mats["eye_black"], segs=36, rings=24, parent=ep, collection=col)
        add_sphere(f"{p}_CatchBig_{side}", (+0.032, -0.068, +0.042), (0.032, 0.015, 0.034), mats["catchlight"], segs=20, rings=14, parent=ep, collection=col)
        add_sphere(f"{p}_CatchTiny_{side}", (-0.028, -0.068, -0.034), (0.014, 0.009, 0.014), mats["catchlight"], segs=16, rings=12, parent=ep, collection=col)

    # Iconic 2 Shimmering Sky-Blue Teardrops beneath viewer's LEFT eye (exact Pop-Mart reference!)
    add_sphere(
        f"{p}_TearBig", (-0.365, -0.452, -0.005), (0.054, 0.034, 0.042), mats["teardrop"],
        rot=(0.0, math.radians(-22.0), math.radians(28.0)), parent=face, collection=col,
    )
    add_sphere(
        f"{p}_TearTiny", (-0.418, -0.418, -0.080), (0.024, 0.019, 0.025), mats["teardrop"],
        rot=(0.0, math.radians(-16.0), math.radians(32.0)), parent=face, collection=col,
    )

    # Sculpted Full Pouty Orange Duck Bill (exact cupid-bow arched upper lip + central mound + tucked lower lip + recessed crease!)
    bill = make_empty(f"{p}_Bill", loc=(0.0, -0.492, -0.010), parent=face, collection=col)
    upper_lip_pts = [
        (-0.192, +0.024, -0.008),
        (-0.104, -0.054, +0.015),
        (0.000, -0.080, +0.041),
        (+0.104, -0.054, +0.015),
        (+0.192, +0.024, -0.008),
    ]
    add_tube_curve(f"{p}_BillUpper", upper_lip_pts, 0.050, mats["duck_bill"], parent=bill, collection=col)
    add_sphere(f"{p}_BillUpperPad", (0.0, -0.034, +0.030), (0.142, 0.076, 0.056), mats["duck_bill"], parent=bill, collection=col)
    lower_lip_pts = [
        (-0.158, +0.020, -0.026),
        (-0.080, -0.048, -0.050),
        (0.000, -0.066, -0.058),
        (+0.080, -0.048, -0.050),
        (+0.158, +0.020, -0.026),
    ]
    add_tube_curve(f"{p}_BillLower", lower_lip_pts, 0.044, mats["duck_bill"], parent=bill, collection=col)
    mouth_line_pts = [
        (-0.152, +0.005, -0.018),
        (-0.074, -0.076, -0.016),
        (0.000, -0.092, -0.010),
        (+0.074, -0.076, -0.016),
        (+0.152, +0.005, -0.018),
    ]
    add_tube_curve(f"{p}_BillCrease", mouth_line_pts, 0.010, mats["bill_crease"], parent=bill, collection=col)

    # ---- 5 EXACT CO-ORIGIN SOCKETS (SOCKET_Eyes sits at EXACT Eye Line z=1.35 -> ZERO overlap with ANY helmet above!) ----
    sock_head = make_empty("SOCKET_Head", loc=(0.0, 0.0, 1.38), scale=(1.00, 1.00, 1.00), parent=body, collection=col)
    sock_eyes = make_empty("SOCKET_Eyes", loc=(0.0, 0.0, 1.35), rot=(0.0, 0.0, 0.0), scale=(1.00, 1.00, 1.00), parent=body, collection=col)
    sock_back = make_empty("SOCKET_Back", loc=(0.0, +0.60, 0.65), scale=(1.00, 1.00, 1.00), parent=body, collection=col)
    sock_hand = make_empty("SOCKET_HandR", loc=(+0.30, -0.22, -0.08), rot=(0.0, 0.0, math.radians(+10.0)), scale=(0.94, 0.94, 0.94), parent=wing_r, collection=col)
    sock_hand_l = make_empty("SOCKET_HandL", loc=(-0.32, -0.22, -0.08), rot=(0.0, 0.0, math.radians(-10.0)), scale=(0.94, 0.94, 0.94), parent=wing_l, collection=col)

    return {
        "root": root,
        "body": body,
        "foot_l": feet["L"],
        "foot_r": feet["R"],
        "arm_l": wing_l,
        "arm_r": wing_r,
        "sockets": {
            "SOCKET_Head": sock_head,
            "SOCKET_Eyes": sock_eyes,
            "SOCKET_Back": sock_back,
            "SOCKET_HandR": sock_hand,
            "SOCKET_HandL": sock_hand_l,
        },
    }


# ---------------------------------------------------------------------------
# HERO 2: Clean Base Hero_Capybara (Zero baked swappable gear + 4 Exact Sockets!)
# ---------------------------------------------------------------------------
def build_hero_capybara(mats, col):
    p = "Capy"
    root = make_empty("HeroCapybara_Root", collection=col)

    # Sculpted Pop-Mart Dark-Cocoa Semi-Dome Feet sitting cleanly on z = 0.00 with 2 crisp toe creases!
    feet = {}
    foot_profile = [
        (0.005, 0.145, 0.180, -0.02),
        (0.032, 0.195, 0.235, -0.02),
        (0.088, 0.190, 0.228, -0.02),
        (0.145, 0.145, 0.175, -0.01),
        (0.178, 0.068, 0.082, 0.00),
    ]
    for side, sx in (("L", -1.0), ("R", +1.0)):
        fp = make_empty(f"{p}_Foot_{side}", loc=(sx * 0.360, -0.09, 0.00), rot=(0, 0, -sx * math.radians(10.0)), parent=root, collection=col)
        feet[side] = fp
        add_lathe_body(f"{p}_FootDome_{side}", foot_profile, mats["capy_cocoa"], segments=40, parent=fp, collection=col, subsurf=1)
        for tx in (-0.052, +0.052):
            add_tube_curve(f"{p}_ToeLine_{side}_{tx:.2f}", [(tx, -0.240, 0.022), (tx, -0.244, 0.072), (tx, -0.218, 0.122)], 0.0085, mats["dark_line"], parent=fp, collection=col)

    body = make_empty(f"{p}_BodyPivot", loc=(0.0, 0.0, 0.08), parent=root, collection=col)

    capy_profile = [
        (0.00, 0.24, 0.22, +0.02),
        (0.08, 0.50, 0.47, +0.02),
        (0.24, 0.65, 0.61, +0.01),
        (0.46, 0.67, 0.635, +0.00),
        (0.68, 0.60, 0.585, +0.01),
        (0.84, 0.59, 0.575, +0.01),
        (1.04, 0.665, 0.605, +0.00),
        (1.22, 0.675, 0.595, +0.01),
        (1.42, 0.580, 0.545, +0.03),
        (1.58, 0.455, 0.445, +0.05),
        (1.70, 0.260, 0.260, +0.06),
        (1.75, 0.100, 0.100, +0.06),
    ]
    add_lathe_body(f"{p}_Body", capy_profile, mats["capy_caramel"], segments=64, parent=body, collection=col, subsurf=1)

    # Compact 3 cute caramel crown tufts (cleanly enclosed inside helmet/cap dome!)
    for ti, (tx, tz, rt, lt, ry) in enumerate([(-0.068, 1.760, 0.026, 0.052, -22), (0.0, 1.775, 0.030, 0.068, 0), (+0.068, 1.760, 0.026, 0.052, +22)]):
        add_capsule(f"{p}_Tuft_{ti}", (tx, +0.055, tz), rt, lt, mats["capy_caramel"], rot=(math.radians(-6), math.radians(ry), 0), parent=body, collection=col)

    # Cupped semi-circular dark-cocoa ears high on upper corners (exact 00/01 height ~90% -> peek adorably above helmets!)
    for side, sx in (("L", -1.0), ("R", +1.0)):
        ex, ey, ez = sample_lathe_surface(capy_profile, 1.54, sx * 68.0, +0.025)
        ep = make_empty(f"{p}_Ear_{side}", loc=(ex, ey, ez), rot=(math.radians(-6), math.radians(sx * 36), math.radians(sx * 14)), parent=body, collection=col)
        add_sphere(f"{p}_EarOut_{side}", (0, 0, 0), (0.145, 0.098, 0.148), mats["capy_cocoa"], parent=ep, collection=col)
        add_sphere(f"{p}_EarIn_{side}", (0, -0.068, -0.008), (0.072, 0.034, 0.078), mats["dark_line"], parent=ep, collection=col)

    # Huge plump cocoa rounded-trapezoid snout seamlessly embedded into face + 100%-flush sculpted Y-nose!
    snout = make_empty(f"{p}_Snout", loc=(0.0, -0.495, 1.07), parent=body, collection=col)
    add_superellipsoid(f"{p}_SnoutMesh", (0.0, -0.045, 0.0), (0.275, 0.172, 0.242), mats["capy_cocoa"], p_xy=3.2, p_z=3.0, taper_top=0.68, rot=(math.radians(-4), 0, 0), parent=snout, collection=col)
    add_tube_curve(f"{p}_NoseYL", [(-0.072, -0.168, 0.130), (-0.032, -0.186, 0.112), (0.0, -0.194, 0.084)], 0.013, mats["dark_line"], parent=snout, collection=col)
    add_tube_curve(f"{p}_NoseYR", [(+0.072, -0.168, 0.130), (+0.032, -0.186, 0.112), (0.0, -0.194, 0.084)], 0.013, mats["dark_line"], parent=snout, collection=col)
    add_tube_curve(f"{p}_NoseMid", [(0.0, -0.194, 0.084), (0.0, -0.200, -0.012), (0.0, -0.192, -0.122)], 0.013, mats["dark_line"], parent=snout, collection=col)

    # 360°-Flush Peach Cheek Blush (exact outward normal +sx*44°!) + Flush Curved Calm Slit Eyes + Flush Cheek Whiskers!
    for side, sx in (("L", -1.0), ("R", +1.0)):
        # Blush flush against cheek curve — ZERO protruding fin from side view!
        bx, by, bz = sample_lathe_surface(capy_profile, 1.11, sx * 42.0, -0.014)
        add_sphere(f"{p}_Blush_{side}", (bx, by, bz), (0.105, 0.038, 0.095), mats["capy_blush"], rot=(math.radians(-4), 0.0, math.radians(sx * 42.0)), parent=body, collection=col)

        # Curved calm slit eye hugging the EXACT forehead lathe surface — ZERO floating stick in side view!
        eye_pts = [
            sample_lathe_surface(capy_profile, 1.380, sx * 19.0, 0.008),
            sample_lathe_surface(capy_profile, 1.374, sx * 27.0, 0.010),
            sample_lathe_surface(capy_profile, 1.364, sx * 35.0, 0.008),
        ]
        add_tube_curve(f"{p}_CalmEye_{side}", eye_pts, 0.027, mats["dark_line"], parent=body, collection=col)

        # 3 crisp sculptural caramel cheek whisker nubs clearly visible from front AND smoothly rooted in side view!
        for wi, (wz, ang_y, wlen) in enumerate([(1.305, -12, 0.088), (1.242, 0, 0.100), (1.178, +12, 0.088)]):
            wx, wy, _ = sample_lathe_surface(capy_profile, wz, sx * 80.0, -0.002)
            add_capsule(f"{p}_Whisker_{side}_{wi}", (wx, wy, wz), 0.021, wlen, mats["capy_caramel"], rot=(0, math.radians(90 + sx * ang_y), math.radians(sx * 10.0)), parent=body, collection=col)

    # High-Definition 7-ring Curved Vest / Casual Island Tee Shell for Capybara
    c_vest_rings = [
        (0.22, 0.655, 0.620),
        (0.32, 0.680, 0.642),
        (0.44, 0.690, 0.652),
        (0.56, 0.662, 0.632),
        (0.67, 0.628, 0.608),
        (0.76, 0.612, 0.596),
        (0.85, 0.605, 0.590),
    ]
    build_vest_shell(f"{p}_Vest", body, mats["vest_charcoal"], c_vest_rings, thickness=0.044, collection=col)

    # Refined scoop-hugging neckline collar & hem (neat Casual Island Tee in Stage 0!)
    c_collar = []
    for a_idx in range(36):
        th = 2.0 * math.pi * a_idx / 36.0
        st, ct = math.sin(th), math.cos(th)
        scoop = 0.14 * (max(0.0, ct) ** 1.8)
        arm_dip = 0.08 * (abs(st) ** 3.5)
        c_collar.append((st * (0.605 + 0.034), -ct * (0.590 + 0.034), 0.85 - scoop - arm_dip))
    add_tube_curve(f"{p}_VestCollar", c_collar, 0.030, mats["patrol_cyan"], parent=body, collection=col, closed=True)
    c_hem = [sample_lathe_surface(capy_profile, 0.22, a, 0.046) for a in range(0, 360, 10)]
    add_tube_curve(f"{p}_VestHem", c_hem, 0.022, mats["strap_dark"], parent=body, collection=col, closed=True)

    # Sculpted Twin Shoulder Straps + Cream Chest Bar + Twin Chunky Rounded Tactical Front Pouches (hidden in Casual mode!)
    for side, sx in (("L", -1.0), ("R", +1.0)):
        c_str = [
            (sx * 0.34, -0.60, 0.72),
            (sx * 0.44, -0.49, 0.84),
            (sx * 0.58, -0.14, 0.90),
            (sx * 0.56, +0.20, 0.88),
            (sx * 0.35, +0.58, 0.74),
        ]
        add_tube_curve(f"{p}_VestStrap_{side}", c_str, 0.038, mats["capy_olive_trim"], parent=body, collection=col)
    add_pillow_box(f"{p}_VestPatch", (0.0, -0.658, 0.625), (0.34, 0.048, 0.092), mats["rock_cream"], bevel_ratio=0.28, rot=(math.radians(6), 0, 0), parent=body, collection=col)

    for side, sx, zang in (("L", -1.0, +15.0), ("R", +1.0, -15.0)):
        pc = make_empty(f"{p}_VestPouch{side}", loc=(sx * 0.21, -0.678, 0.42), rot=(math.radians(-4), 0.0, math.radians(zang)), parent=body, collection=col)
        add_pillow_box(f"{p}_VestPouch{side}_Body", (0.0, 0.0, 0.0), (0.30, 0.165, 0.26), mats["capy_olive_trim"], bevel_ratio=0.25, parent=pc, collection=col)
        add_pillow_box(f"{p}_VestPouch{side}_Flap", (0.0, -0.025, 0.068), (0.31, 0.145, 0.12), mats["capy_olive"], bevel_ratio=0.26, parent=pc, collection=col)
        add_sphere(f"{p}_VestPouch{side}_Btn", (0.0, -0.098, 0.035), (0.024, 0.016, 0.024), mats["star_gold"], parent=pc, collection=col)

    add_pillow_box(f"{p}_VestRearPack", (0.0, +0.665, 0.48), (0.44, 0.18, 0.24), mats["capy_olive_trim"], bevel_ratio=0.28, parent=body, collection=col)

    # Stubby caramel arms + curled cocoa paw + thumb & 3 fingers
    arm_l = make_empty(f"{p}_ArmL_Pivot", loc=(-0.56, -0.10, 0.78), parent=body, collection=col)
    arm_r = make_empty(f"{p}_ArmR_Pivot", loc=(+0.56, -0.10, 0.78), parent=body, collection=col)
    for side, sx, ap in (("L", -1.0, arm_l), ("R", +1.0, arm_r)):
        add_capsule(f"{p}_ArmShaft_{side}", (sx * 0.11, -0.08, 0.02), 0.128, 0.14, mats["capy_caramel"], rot=(math.radians(26), math.radians(sx * 68), 0), parent=ap, collection=col)
        paw = make_empty(f"{p}_Paw_{side}", loc=(sx * 0.215, -0.155, 0.055), parent=ap, collection=col)
        add_sphere(f"{p}_Palm_{side}", (0, 0, 0), (0.108, 0.098, 0.102), mats["capy_cocoa"], parent=paw, collection=col)
        add_capsule(f"{p}_Thumb_{side}", (-sx * 0.052, -0.072, 0.045), 0.038, 0.064, mats["capy_cocoa"], rot=(math.radians(52), math.radians(-sx * 32), math.radians(sx * 24)), parent=paw, collection=col)
        for fi, (fz, fxo, fyo) in enumerate([(+0.034, 0.068, -0.068), (-0.010, 0.078, -0.074), (-0.052, 0.065, -0.062)]):
            add_capsule(f"{p}_Finger_{side}_{fi}", (sx * fxo, fyo, fz), 0.032, 0.058, mats["capy_cocoa"], rot=(math.radians(72), math.radians(sx * 26), math.radians(-sx * 28)), parent=paw, collection=col)

    # Mini tangerine for Cheer animation — tucked completely INSIDE torso (0,0,0.90) when idle so ZERO floating speck ever appears!
    tangerine = make_empty(f"{p}_CheerTangerine", loc=(0.0, 0.0, 0.90), scale=(0.0001, 0.0001, 0.0001), parent=body, collection=col)
    add_sphere(f"{p}_TangFruit", (0, 0, 0), (0.19, 0.19, 0.15), mats["goggles_orange"], parent=tangerine, collection=col)
    add_capsule(f"{p}_TangStem", (0, 0, 0.155), 0.015, 0.040, mats["capy_cocoa"], parent=tangerine, collection=col)
    add_sphere(f"{p}_TangLeaf", (0.075, -0.02, 0.175), (0.082, 0.042, 0.016), mats["leaf_green"], rot=(math.radians(-16), math.radians(-22), 0), parent=tangerine, collection=col)

    # ---- 5 EXACT CO-ORIGIN SOCKETS (SOCKET_Eyes at exact Eye Line z=1.37 -> ZERO helmet collision!) ----
    sock_head = make_empty("SOCKET_Head", loc=(0.0, +0.03, 1.40), scale=(1.04, 1.01, 0.92), parent=body, collection=col)
    sock_eyes = make_empty("SOCKET_Eyes", loc=(0.0, +0.02, 1.37), rot=(0.0, 0.0, 0.0), scale=(1.05, 1.03, 0.96), parent=body, collection=col)
    sock_back = make_empty("SOCKET_Back", loc=(0.0, +0.64, 0.62), scale=(1.00, 1.00, 1.00), parent=body, collection=col)
    sock_hand = make_empty("SOCKET_HandR", loc=(+0.255, -0.245, +0.055), rot=(0.0, 0.0, math.radians(+10.0)), scale=(0.94, 0.94, 0.94), parent=arm_r, collection=col)
    sock_hand_l = make_empty("SOCKET_HandL", loc=(-0.255, -0.245, +0.055), rot=(0.0, 0.0, math.radians(-10.0)), scale=(0.94, 0.94, 0.94), parent=arm_l, collection=col)

    return {
        "root": root,
        "body": body,
        "foot_l": feet["L"],
        "foot_r": feet["R"],
        "arm_l": arm_l,
        "arm_r": arm_r,
        "tangerine": tangerine,
        "sockets": {
            "SOCKET_Head": sock_head,
            "SOCKET_Eyes": sock_eyes,
            "SOCKET_Back": sock_back,
            "SOCKET_HandR": sock_hand,
            "SOCKET_HandL": sock_hand_l,
        },
    }


# ---------------------------------------------------------------------------
# 13 CO-ORIGIN TACTICAL SQUAD MODULAR GEAR ASSETS (1:1 Reference Disassembly Sheets!)
# ---------------------------------------------------------------------------
def build_gear_explorer_helmet(mats, col):
    """SOCKET_Head: 01/03 青灰战术护目盔 (Patrol blue-grey ribbed dome + cyan ear trim + flipped-up slate goggles + rear cyan buckle!)."""
    root = make_empty("Gear_ExplorerHelmet", collection=col)
    build_curved_shell_helmet(
        "Patrol_Dome", root, mats["patrol_navy"],
        center_z=0.02, rx=0.568, ry=0.548, rz=0.525,
        brow_z_rel=0.165, ear_z_rel=-0.03, back_z_rel=-0.12,
        thickness=0.056, collection=col,
    )
    # Twin sculpted slate ridge ribs arching across the dome top (exact 01/03 disassembly!)
    for side, sx in (("L", -1.0), ("R", +1.0)):
        rib_pts = [
            (sx * 0.16, -0.44, 0.34),
            (sx * 0.19, -0.18, 0.54),
            (sx * 0.19, +0.18, 0.54),
            (sx * 0.16, +0.44, 0.34),
        ]
        add_tube_curve(f"Patrol_Rib_{side}", rib_pts, 0.048, mats["patrol_slate"], parent=root, collection=col)
        # Side ear guard pad with bright cyan-teal trim (exact 01/03!)
        add_pillow_box(f"Patrol_EarPad_{side}", (sx * 0.575, 0.02, 0.01), (0.11, 0.22, 0.18), mats["strap_dark"], bevel_ratio=0.35, rot=(0, 0, sx * math.radians(6)), parent=root, collection=col)
        add_pillow_box(f"Patrol_EarCyan_{side}", (sx * 0.625, 0.00, -0.01), (0.036, 0.12, 0.08), mats["patrol_cyan"], bevel_ratio=0.38, parent=root, collection=col)
    # Flipped-up dark-charcoal-frame ice-slate goggles resting cleanly on helmet brow + rear cyan buckle!
    dg = make_empty("Patrol_FlipGoggles", loc=(0.0, -0.01, +0.23), rot=(math.radians(-22.0), 0.0, 0.0), scale=(0.98, 0.98, 0.98), parent=root, collection=col)
    build_curved_visor_goggles_mesh(
        "PatrolGoggles", dg,
        frame_mat=mats["vest_charcoal"],
        lens_mat=mats["visor_sky"],
        back_mat=mats["visor_back"],
        strap_mat=mats["strap_dark"],
        arc_rx=0.502, arc_ry=0.490,
        half_angle_deg=44.0, visor_height=0.252,
        strap_rx=0.562, strap_ry=0.546,
        collection=col,
    )
    # Rear strap buckle with cyan bar (exact 01/03 back view!)
    add_pillow_box("Patrol_RearBuckle", (0.0, +0.60, 0.19), (0.19, 0.075, 0.145), mats["vest_trim"], bevel_ratio=0.28, parent=root, collection=col)
    add_pillow_box("Patrol_RearCyan", (0.0, +0.635, 0.19), (0.11, 0.032, 0.042), mats["patrol_cyan"], bevel_ratio=0.35, parent=root, collection=col)
    return root


def build_gear_sun_cap(mats, col):
    """SOCKET_Head: 03/03 苔绿轻型侦察盔 (Moss-green low recon dome + twin cream brow pads + amber flip visor + sleek dark band!)."""
    root = make_empty("Gear_SunCap", collection=col)
    build_curved_shell_helmet(
        "Recon_Dome", root, mats["capy_olive"],
        center_z=0.05, rx=0.562, ry=0.542, rz=0.475,
        brow_z_rel=0.14, ear_z_rel=0.09, back_z_rel=0.04,
        thickness=0.048, collection=col,
    )
    # Twin cream rectangular forehead pads (1:1 03/03!)
    for side, sx in (("L", -1.0), ("R", +1.0)):
        add_pillow_box(
            f"Recon_Pad_{side}",
            (sx * 0.22, -0.39, 0.415), (0.18, 0.055, 0.13), mats["rock_cream"],
            bevel_ratio=0.30, rot=(math.radians(-38), math.radians(-sx * 16), math.radians(sx * 18)), parent=root, collection=col,
        )
    # Sleek slim translucent-amber recon visor + wrap-around dark band (exact 03/03!)
    rg = make_empty("Recon_AmberVisor", loc=(0.0, -0.01, +0.20), rot=(math.radians(-14.0), 0.0, 0.0), scale=(0.99, 0.99, 0.99), parent=root, collection=col)
    build_curved_visor_goggles_mesh(
        "ReconVisor", rg,
        frame_mat=mats["strap_dark"],
        lens_mat=mats["visor_amber"],
        back_mat=mats["visor_amber"],
        strap_mat=mats["strap_dark"],
        arc_rx=0.515, arc_ry=0.498,
        half_angle_deg=44.0, visor_height=0.155,
        strap_rx=0.565, strap_ry=0.545,
        collection=col,
    )
    return root


def build_gear_orange_goggles(mats, col):
    """SOCKET_Eyes: 02/01 岩橙琥珀战术眼部护目镜 (Generous +0.055 forward eye clearance & deepened bill/teardrop arch -> ZERO eye slicing!)."""
    root = make_empty("Gear_OrangeGoggles", collection=col)

    def _eye_panel(pname, mat, r_off, h_scale, ang_scale, thick, is_frame=False, sub=2):
        mesh = bpy.data.meshes.new(pname + "_Mesh")
        bm = bmesh.new()
        nu, nv = 36, 10
        # Generous radial clearance outside BOTH Duck's glossy glass eyes (r~0.585) & Capybara's brow!
        rx = 0.566 + r_off
        ry = 0.558 + r_off
        half_ang = math.radians(45.0 * ang_scale)
        hh = 0.132 * h_scale
        z_shift = 0.004
        grid = []
        for iv in range(nv):
            v = iv / (nv - 1)
            row = []
            for iu in range(nu):
                u = (iu / (nu - 1)) * 2.0 - 1.0
                theta = u * half_ang
                corner_taper = math.sqrt(max(0.30, 1.0 - (u ** 4) * 0.55))
                top_z = +hh * (0.92 + 0.12 * (1.0 - u * u)) * corner_taper
                # Deepened center nose/beak bridge arch clearing Duck's upper bill peak while framing BOTH eyes centered!
                nose_dip = 0.58 * hh * math.exp(-((u * 3.2) ** 2))
                outer_lift = 0.08 * hh * (u ** 2)
                bot_z = (-hh * 0.92 + nose_dip + outer_lift) * corner_taper
                z = z_shift + bot_z + v * (top_z - bot_z)
                bulge = 0.036 * (1.0 - (2.0 * v - 1.0) ** 2)
                x = math.sin(theta) * (rx + bulge)
                y = -math.cos(theta) * (ry + bulge)
                row.append(bm.verts.new((x, y, z)))
            grid.append(row)
        for iv in range(nv - 1):
            for iu in range(nu - 1):
                if is_frame and (1 <= iv <= nv - 3 and 2 <= iu <= nu - 4):
                    continue
                bm.faces.new([grid[iv][iu], grid[iv][iu + 1], grid[iv + 1][iu + 1], grid[iv + 1][iu]])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        return finish_mesh(pname, mesh, mat, parent=root, collection=col, solidify=thick, solidify_offset=0.0, subsurf=sub)

    _eye_panel("EyeGog_Frame", mats["rock_orange"], r_off=0.056, h_scale=1.18, ang_scale=1.06, thick=0.052, is_frame=True, sub=2)
    # Single-sheet crystal-clear glossy amber visor (zero double-layer orange wash -> jet-black eyes shine crisp & clear!)
    amber_glass = make_solid_accent_mat("V3_AmberEyeGlass", "#FFA010", roughness=0.04, emission_strength=0.0)
    bsdf = amber_glass.node_tree.nodes.get("Principled BSDF")
    if bsdf and "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = 0.22
    if hasattr(amber_glass, "blend_method"):
        amber_glass.blend_method = "BLEND"
    _eye_panel("EyeGog_AmberLens", amber_glass, r_off=0.052, h_scale=0.96, ang_scale=0.96, thick=0.0, is_frame=False, sub=2)

    # Open temple-to-temple back strap (wraps +42° around the back to +318° -> NEVER crosses behind the clear front lens!)
    sm = bpy.data.meshes.new("EyeGog_Strap_Mesh")
    sbm = bmesh.new()
    n_seg = 44
    start_ang = math.radians(43.0)
    end_ang = math.radians(317.0)
    rb, rt = [], []
    for i in range(n_seg + 1):
        th = start_ang + (end_ang - start_ang) * (i / n_seg)
        ct = math.cos(th)
        st = math.sin(th)
        front_blend = max(0.0, ct) ** 2.0
        sx_r = 0.566 + 0.044 * front_blend
        sy_r = 0.548 + 0.046 * front_blend
        x = st * sx_r
        y = -ct * sy_r
        rb.append(sbm.verts.new((x, y, 0.004 - 0.036)))
        rt.append(sbm.verts.new((x, y, 0.004 + 0.036)))
    for i in range(n_seg):
        sbm.faces.new([rb[i], rb[i + 1], rt[i + 1], rt[i]])
    bmesh.ops.recalc_face_normals(sbm, faces=sbm.faces)
    sbm.to_mesh(sm)
    sbm.free()
    finish_mesh("EyeGog_Strap", sm, mats["strap_dark"], parent=root, collection=col, solidify=0.024, solidify_offset=0.85, subsurf=1)
    return root


def build_gear_brick_pack(mats, col):
    """SOCKET_Back: 03/01 苔绿侦察竖直薄背包 (Slim vertical rounded moss-green recon pack + cream center panel + zipper!)."""
    root = make_empty("Gear_BrickPack", collection=col)
    add_pillow_box("ReconPack_Base", (0.0, +0.05, 0.0), (0.44, 0.12, 0.56), mats["moss_dark"], bevel_ratio=0.38, parent=root, collection=col)
    add_pillow_box("ReconPack_Main", (0.0, +0.16, 0.0), (0.48, 0.24, 0.64), mats["capy_olive"], bevel_ratio=0.40, parent=root, collection=col)
    add_pillow_box("ReconPack_CenterPad", (0.0, +0.28, -0.02), (0.24, 0.075, 0.38), mats["rock_cream"], bevel_ratio=0.38, parent=root, collection=col)
    # Top zipper pull & dark top trim loop
    add_capsule("ReconPack_Zip", (0.0, +0.26, +0.28), 0.026, 0.075, mats["patrol_slate"], parent=root, collection=col)
    add_tube_curve("ReconPack_Handle", [(-0.08, +0.14, +0.30), (-0.06, +0.14, +0.39), (+0.06, +0.14, +0.39), (+0.08, +0.14, +0.30)], 0.024, mats["moss_dark"], parent=root, collection=col)
    return root


def build_gear_toy_blaster(mats, col):
    """SOCKET_HandR: 01/02 青灰短卡宾玩具枪 (1:1 disassembly: slate-blue shell + bright orange domed nozzle + mint top bar + dark-teal curved grip!)."""
    root = make_empty("Gear_ToyBlaster", collection=col)
    # Curved dark-teal ergonomic grip right at (0,0,0)
    add_capsule("PatrolGun_Grip", (0.0, +0.01, -0.01), 0.056, 0.16, mats["patrol_navy"], rot=(math.radians(18), 0, 0), parent=root, collection=col)
    # Chunky rounded slate-blue main shell (exact 01/02 silhouette!)
    add_pillow_box("PatrolGun_Body", (0.0, -0.14, +0.15), (0.20, 0.42, 0.23), mats["patrol_navy"], bevel_ratio=0.38, parent=root, collection=col)
    # Rounded mint-green top rail bar + twin olive-mint side accent bars!
    add_pillow_box("PatrolGun_TopBar", (0.0, -0.14, +0.275), (0.12, 0.26, 0.072), mats["mint_accent"], bevel_ratio=0.42, parent=root, collection=col)
    for side, sx in (("L", -1.0), ("R", +1.0)):
        add_pillow_box(f"PatrolGun_SideBar_{side}", (sx * 0.102, -0.15, +0.15), (0.042, 0.25, 0.095), mats["capy_olive_trim"], bevel_ratio=0.40, parent=root, collection=col)
    # Bright rounded rock-orange domed front nozzle cap + dark-teal short rear cap!
    add_sphere("PatrolGun_Nozzle", (0.0, -0.37, +0.15), (0.105, 0.115, 0.112), mats["rock_orange"], parent=root, collection=col)
    add_sphere("PatrolGun_RearCap", (0.0, +0.06, +0.15), (0.092, 0.068, 0.102), mats["strap_dark"], parent=root, collection=col)
    return root


def build_gear_crown(mats, col):
    """SOCKET_Head: 02/03 岩橙重装防护盔 (Stone-cream & charcoal segmented heavy dome + bright rock-orange flank plates + heavy webbing!)."""
    root = make_empty("Gear_RockHeavyHelmet", collection=col)
    build_curved_shell_helmet(
        "Rock_Dome", root, mats["rock_stone"],
        center_z=0.02, rx=0.578, ry=0.558, rz=0.535,
        brow_z_rel=0.145, ear_z_rel=-0.04, back_z_rel=-0.12,
        thickness=0.062, collection=col,
    )
    # Center charcoal armor spine + brow reinforcement visor!
    spine_pts = [(0.0, -0.44, 0.36), (0.0, -0.18, 0.58), (0.0, +0.18, 0.58), (0.0, +0.46, 0.36)]
    add_tube_curve("Rock_CenterSpine", spine_pts, 0.095, mats["vest_charcoal"], parent=root, collection=col)
    brow_pts = [
        (-0.46, -0.36, 0.21), (-0.24, -0.55, 0.24), (0.0, -0.60, 0.25), (+0.24, -0.55, 0.24), (+0.46, -0.36, 0.21),
    ]
    add_tube_curve("Rock_BrowRim", brow_pts, 0.056, mats["vest_charcoal"], parent=root, collection=col)
    # Bright rock-orange chamfered flank armor blocks on left & right crown (exact 02/01!)
    for side, sx in (("L", -1.0), ("R", +1.0)):
        add_pillow_box(
            f"Rock_Flank_{side}",
            (sx * 0.44, -0.06, 0.40), (0.14, 0.22, 0.12), mats["rock_orange"],
            bevel_ratio=0.28, rot=(math.radians(-8), math.radians(sx * 36), 0), parent=root, collection=col,
        )
    # Heavy charcoal webbing wrap band + rear buckle!
    web_pts = [(math.sin(2 * math.pi * i / 36) * 0.615, -math.cos(2 * math.pi * i / 36) * 0.595, 0.24 - 0.04 * math.cos(2 * math.pi * i / 36)) for i in range(36)]
    add_tube_curve("Rock_WebBand", web_pts, 0.054, mats["strap_dark"], parent=root, collection=col, closed=True)
    add_pillow_box("Rock_RearBuckle", (0.0, +0.62, 0.26), (0.20, 0.08, 0.15), mats["vest_trim"], bevel_ratio=0.28, parent=root, collection=col)
    return root


def build_gear_wizard_hat(mats, col):
    """SOCKET_Head: 04/03 赤铜双筒观察盔 (Brick-crimson segmented shell + copper trim & rivets + slate goggles + twin flip-up copper NVGs!)."""
    root = make_empty("Gear_CopperNVGHelmet", collection=col)
    build_curved_shell_helmet(
        "Copper_Dome", root, mats["copper_red"],
        center_z=0.02, rx=0.572, ry=0.552, rz=0.530,
        brow_z_rel=0.16, ear_z_rel=-0.04, back_z_rel=-0.12,
        thickness=0.058, collection=col,
    )
    # Metallic copper accent piping & ear rivets (exact 04/03!)
    for side, sx in (("L", -1.0), ("R", +1.0)):
        pipe_pts = [(sx * 0.22, -0.46, 0.32), (sx * 0.44, -0.10, 0.43), (sx * 0.46, +0.26, 0.34)]
        add_tube_curve(f"Copper_Trim_{side}", pipe_pts, 0.026, mats["copper_metal"], parent=root, collection=col)
        add_sphere(f"Copper_Rivet_{side}", (sx * 0.585, -0.02, 0.02), (0.052, 0.052, 0.052), mats["copper_metal"], parent=root, collection=col)
    # Slate curved ski goggles on brow + rear buckle
    cg = make_empty("Copper_GogglesAnchor", loc=(0.0, -0.01, +0.22), rot=(math.radians(-20.0), 0.0, 0.0), scale=(0.98, 0.98, 0.98), parent=root, collection=col)
    build_curved_visor_goggles_mesh(
        "CopperGoggles", cg,
        frame_mat=mats["capy_cocoa"],
        lens_mat=mats["visor_sky"],
        back_mat=mats["visor_back"],
        strap_mat=mats["strap_dark"],
        arc_rx=0.502, arc_ry=0.490,
        half_angle_deg=44.0, visor_height=0.235,
        strap_rx=0.568, strap_ry=0.550,
        collection=col,
    )
    # Signature Twin Flip-Up Binocular NVG Tubes with glowing copper-orange lenses perched on upper front crown (1:1 04/03!)
    nvg = make_empty("Copper_BinocularNVG", loc=(0.0, -0.26, +0.52), rot=(math.radians(-22), 0, 0), parent=root, collection=col)
    add_pillow_box("NVG_Mount", (0.0, +0.02, -0.06), (0.34, 0.14, 0.09), mats["strap_dark"], bevel_ratio=0.30, parent=nvg, collection=col)
    add_pillow_box("NVG_BridgeCopper", (0.0, -0.05, -0.04), (0.14, 0.06, 0.05), mats["copper_metal"], bevel_ratio=0.35, parent=nvg, collection=col)
    for side, sx in (("L", -1.0), ("R", +1.0)):
        add_capsule(f"NVG_Tube_{side}", (sx * 0.135, -0.04, +0.10), 0.092, 0.18, mats["strap_dark"], rot=(math.radians(90), 0, 0), parent=nvg, collection=col)
        add_sphere(f"NVG_Lens_{side}", (sx * 0.135, -0.17, +0.10), (0.072, 0.036, 0.072), mats["rock_orange"], parent=nvg, collection=col)
    add_pillow_box("Copper_RearBuckle", (0.0, +0.60, 0.19), (0.19, 0.075, 0.145), mats["capy_cocoa"], bevel_ratio=0.28, parent=root, collection=col)
    return root


def build_gear_flower_halo(mats, col):
    """SOCKET_Head: 特工战术通讯耳机 (Curved tactical headset arching cleanly across top crown + cyan/orange ear cups + boom mic!)."""
    root = make_empty("Gear_TacticalHeadset", collection=col)
    band_pts = [
        (-0.56, 0.0, 0.04), (-0.54, 0.0, 0.28), (-0.38, 0.0, 0.50),
        (0.0, 0.0, 0.58),
        (+0.38, 0.0, 0.50), (+0.54, 0.0, 0.28), (+0.56, 0.0, 0.04),
    ]
    add_tube_curve("Headset_Band", band_pts, 0.052, mats["vest_charcoal"], parent=root, collection=col)
    add_pillow_box("Headset_TopPad", (0.0, 0.0, 0.59), (0.34, 0.12, 0.065), mats["patrol_cyan"], bevel_ratio=0.38, parent=root, collection=col)
    for side, sx in (("L", -1.0), ("R", +1.0)):
        add_sphere(f"Headset_Cup_{side}", (sx * 0.58, 0.0, 0.02), (0.11, 0.16, 0.18), mats["vest_charcoal"], parent=root, collection=col)
        add_sphere(f"Headset_Ring_{side}", (sx * 0.65, 0.0, 0.02), (0.045, 0.11, 0.13), mats["patrol_cyan"] if sx < 0 else mats["rock_orange"], parent=root, collection=col)
    # Cute slim boom microphone curving forward cleanly beside cheek (never touches bill/snout!)
    mic_pts = [(-0.58, -0.08, -0.02), (-0.56, -0.32, -0.10), (-0.38, -0.50, -0.14)]
    add_tube_curve("Headset_MicBoom", mic_pts, 0.018, mats["strap_dark"], parent=root, collection=col)
    add_sphere("Headset_MicTip", (-0.36, -0.52, -0.14), (0.042, 0.048, 0.036), mats["rock_orange"], parent=root, collection=col)
    return root


def build_gear_angel_wings(mats, col):
    """SOCKET_Back: 04/01 赤铜双仓能量背盒 (1:1 reference: twin smooth graphite vertical energy canisters + metallic copper bands!)."""
    root = make_empty("Gear_TwinEnergyPack", collection=col)
    add_pillow_box("TwinPack_Plate", (0.0, +0.06, 0.0), (0.56, 0.12, 0.52), mats["copper_red"], bevel_ratio=0.35, parent=root, collection=col)
    for side, sx in (("L", -1.0), ("R", +1.0)):
        add_capsule(f"TwinPack_Cell_{side}", (sx * 0.175, +0.20, 0.0), 0.155, 0.36, mats["vest_charcoal"], parent=root, collection=col)
        # Metallic copper vertical accent bar + horizontal strap band (exact 04/01!)
        add_pillow_box(f"TwinPack_CopperBar_{side}", (sx * 0.175, +0.34, 0.0), (0.065, 0.045, 0.28), mats["copper_metal"], bevel_ratio=0.40, parent=root, collection=col)
        add_capsule(f"TwinPack_Band_{side}", (sx * 0.175, +0.20, 0.0), 0.165, 0.075, mats["copper_metal"], parent=root, collection=col)
    return root


def build_gear_magic_wand(mats, col):
    """SOCKET_HandR: 04/02 赤铜重型泡泡炮 (1:1 disassembly: sand-tan thick cylinder + crimson domed cap + brick-red fins & side plates!)."""
    root = make_empty("Gear_CopperHeavyCannon", collection=col)
    add_capsule("HeavyGun_Grip", (0.0, +0.01, -0.02), 0.056, 0.17, mats["strap_dark"], rot=(math.radians(18), 0, 0), parent=root, collection=col)
    # Chunky warm sand-tan main cylinder barrel
    add_capsule("HeavyGun_Barrel", (0.0, -0.20, +0.16), 0.135, 0.32, mats["copper_tan"], rot=(math.radians(90), 0, 0), parent=root, collection=col)
    # Bright crimson domed front end cap + dark rear stock cap
    add_sphere("HeavyGun_FrontCap", (0.0, -0.42, +0.16), (0.128, 0.092, 0.128), mats["coral_red"], parent=root, collection=col)
    add_sphere("HeavyGun_RearCap", (0.0, +0.03, +0.16), (0.105, 0.080, 0.110), mats["strap_dark"], parent=root, collection=col)
    # Brick-red top & bottom fins + side plates (exact 04/02!)
    add_pillow_box("HeavyGun_TopFin", (0.0, -0.22, +0.315), (0.072, 0.24, 0.095), mats["copper_red"], bevel_ratio=0.35, parent=root, collection=col)
    add_pillow_box("HeavyGun_BotFin", (0.0, -0.24, +0.015), (0.072, 0.20, 0.085), mats["copper_red"], bevel_ratio=0.35, parent=root, collection=col)
    for side, sx in (("L", -1.0), ("R", +1.0)):
        add_pillow_box(f"HeavyGun_Side_{side}", (sx * 0.135, -0.20, +0.16), (0.042, 0.20, 0.10), mats["copper_red"], bevel_ratio=0.32, parent=root, collection=col)
    return root


def build_gear_orange_pistol(mats, col):
    """SOCKET_HandR: 02/02 岩橙短枪道具 (1:1 disassembly: cream chamfered shell + vivid orange front cap & side ring + charcoal grip!)."""
    root = make_empty("Gear_OrangePistol", collection=col)
    add_capsule("Pistol_Grip", (0.0, +0.01, -0.02), 0.054, 0.16, mats["strap_dark"], rot=(math.radians(20), 0, 0), parent=root, collection=col)
    add_pillow_box("Pistol_Body", (0.0, -0.12, +0.14), (0.16, 0.30, 0.20), mats["rock_cream"], bevel_ratio=0.32, parent=root, collection=col)
    add_pillow_box("Pistol_FrontCap", (0.0, -0.30, +0.145), (0.175, 0.11, 0.215), mats["rock_orange"], bevel_ratio=0.36, parent=root, collection=col)
    for side, sx in (("L", -1.0), ("R", +1.0)):
        ring_pts = [(sx * 0.088, -0.12 + math.cos(2 * math.pi * i / 18) * 0.062, +0.145 + math.sin(2 * math.pi * i / 18) * 0.062) for i in range(18)]
        add_tube_curve(f"Pistol_Ring_{side}", ring_pts, 0.018, mats["rock_orange"], parent=root, collection=col, closed=True)
    return root


def build_gear_recon_blaster(mats, col):
    """SOCKET_HandR: 03/02 苔绿细长侦察枪 (1:1 disassembly: slender moss-dark barrel + mint side rails + lime double-ring tip + sky optic!)."""
    root = make_empty("Gear_ReconBlaster", collection=col)
    add_capsule("ReconGun_Grip", (0.0, +0.01, -0.02), 0.052, 0.17, mats["moss_dark"], rot=(math.radians(22), 0, 0), parent=root, collection=col)
    add_pillow_box("ReconGun_Barrel", (0.0, -0.22, +0.15), (0.125, 0.56, 0.135), mats["moss_dark"], bevel_ratio=0.40, parent=root, collection=col)
    add_pillow_box("ReconGun_Optic", (0.0, -0.14, +0.245), (0.11, 0.22, 0.105), mats["sky_blue"], bevel_ratio=0.38, parent=root, collection=col)
    for side, sx in (("L", -1.0), ("R", +1.0)):
        add_pillow_box(f"ReconGun_Rail_{side}", (sx * 0.068, -0.28, +0.115), (0.036, 0.34, 0.062), mats["mint_accent"], bevel_ratio=0.40, parent=root, collection=col)
    # Signature bright lime double-ring front nozzle + olive rear cap!
    add_capsule("ReconGun_TipRing", (0.0, -0.52, +0.15), 0.088, 0.075, mats["moss_lime"], rot=(math.radians(90), 0, 0), parent=root, collection=col)
    add_sphere("ReconGun_TipCap", (0.0, -0.57, +0.15), (0.078, 0.048, 0.078), mats["moss_lime"], parent=root, collection=col)
    add_sphere("ReconGun_Rear", (0.0, +0.06, +0.15), (0.068, 0.052, 0.095), mats["capy_olive"], parent=root, collection=col)
    return root


def build_gear_orange_shield(mats, col):
    """SOCKET_HandL: 02/05 岩橙八角战术护盾 (1:1 disassembly: thick charcoal octagonal rim + cream shield face + raised orange crest + D-handle!)."""
    root = make_empty("Gear_OrangeShield", collection=col)
    # Build chunky rounded octagonal shield face facing outward-forward!
    def _octa_prism(name, mat, sx, sz, thick, y_pos):
        mesh = bpy.data.meshes.new(name + "_Mesh")
        bm = bmesh.new()
        pts_2d = []
        for i in range(8):
            ang = math.radians(22.5 + i * 45.0)
            pts_2d.append((math.cos(ang) * sx, math.sin(ang) * sz))
        f_verts = [bm.verts.new((px, y_pos - thick * 0.5, pz)) for px, pz in pts_2d]
        b_verts = [bm.verts.new((px, y_pos + thick * 0.5, pz)) for px, pz in pts_2d]
        bm.faces.new(list(reversed(f_verts)))
        bm.faces.new(b_verts)
        for i in range(8):
            j = (i + 1) % 8
            bm.faces.new([f_verts[i], f_verts[j], b_verts[j], b_verts[i]])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        return finish_mesh(name, mesh, mat, parent=root, collection=col, subsurf=1)

    # Thick charcoal octagonal outer rim + warm cream inner shield face + raised bright orange octagonal center crest!
    _octa_prism("Shield_Rim", mats["strap_dark"], 0.34, 0.44, 0.11, -0.14)
    _octa_prism("Shield_Face", mats["rock_cream"], 0.275, 0.365, 0.125, -0.14)
    _octa_prism("Shield_Crest", mats["rock_orange"], 0.155, 0.215, 0.08, -0.21)
    # Sturdy charcoal rear D-handle positioned cleanly at (0, 0, 0) for SOCKET_HandL grip!
    handle_pts = [(0.0, -0.08, +0.16), (0.0, +0.02, +0.14), (0.0, +0.03, 0.0), (0.0, +0.02, -0.14), (0.0, -0.08, -0.16)]
    add_tube_curve("Shield_Handle", handle_pts, 0.044, mats["strap_dark"], parent=root, collection=col)
    return root


# ---------------------------------------------------------------------------
# 6 CLASSIC ORIGINAL POP-MART BLIND-BOX GEAR ASSETS (1:1 lego_trio_showcase.png!)
# ---------------------------------------------------------------------------
def build_gear_classic_duck_helmet(mats, col):
    """SOCKET_Head: 经典炭黑特工头盔 (1:1 original Pop-Mart Duck matte charcoal dome + wide curved ice-blue goggles!)."""
    root = make_empty("Gear_ClassicDuckHelmet", collection=col)
    build_curved_shell_helmet(
        "ClassicDuck_Dome", root, mats["helmet_charcoal"],
        center_z=0.02, rx=0.568, ry=0.548, rz=0.530,
        brow_z_rel=0.165, ear_z_rel=-0.05, back_z_rel=-0.15,
        thickness=0.058, collection=col,
    )
    cg = make_empty("ClassicDuck_Goggles", loc=(0.0, -0.01, +0.25), rot=(math.radians(-22.0), 0.0, 0.0), scale=(0.99, 0.99, 0.99), parent=root, collection=col)
    build_curved_visor_goggles_mesh(
        "ClassicDuckVisor", cg,
        frame_mat=mats["vest_trim"],
        lens_mat=mats["visor_sky"],
        back_mat=mats["visor_back"],
        strap_mat=mats["strap_dark"],
        arc_rx=0.505, arc_ry=0.492,
        half_angle_deg=47.0, visor_height=0.275,
        strap_rx=0.565, strap_ry=0.548,
        collection=col,
    )
    return root


def build_gear_classic_capy_helmet(mats, col):
    """SOCKET_Head: 经典橄榄绿士兵盔 (1:1 original Pop-Mart Capybara olive soldier dome + warm peach-amber visor goggles!)."""
    root = make_empty("Gear_ClassicCapyHelmet", collection=col)
    build_curved_shell_helmet(
        "ClassicCapy_Dome", root, mats["capy_olive"],
        center_z=0.02, rx=0.568, ry=0.548, rz=0.525,
        brow_z_rel=0.165, ear_z_rel=-0.04, back_z_rel=-0.14,
        thickness=0.056, collection=col,
    )
    peach_lens = make_solid_accent_mat("V3_VisorPeach", "#F4B47C", roughness=0.12, emission_strength=0.10)
    cg = make_empty("ClassicCapy_Goggles", loc=(0.0, -0.01, +0.25), rot=(math.radians(-22.0), 0.0, 0.0), scale=(0.99, 0.99, 0.99), parent=root, collection=col)
    build_curved_visor_goggles_mesh(
        "ClassicCapyVisor", cg,
        frame_mat=mats["vest_charcoal"],
        lens_mat=peach_lens,
        back_mat=mats["capy_cocoa"],
        strap_mat=mats["strap_dark"],
        arc_rx=0.505, arc_ry=0.492,
        half_angle_deg=47.0, visor_height=0.270,
        strap_rx=0.565, strap_ry=0.548,
        collection=col,
    )
    return root


def build_gear_courier_star_cap(mats, col):
    """SOCKET_Head: 经典邮差星星帽 (1:1 original Courier Pigeon sky-blue dome cap + flared brim + puffy gold star & crown button!)."""
    root = make_empty("Gear_CourierStarCap", collection=col)
    build_curved_shell_helmet(
        "CourierCap_Dome", root, mats["sky_blue"],
        center_z=0.03, rx=0.562, ry=0.542, rz=0.490,
        brow_z_rel=0.17, ear_z_rel=0.13, back_z_rel=0.07,
        thickness=0.050, collection=col,
    )
    add_pillow_box("CourierCap_Brim", (0.0, -0.58, 0.19), (0.78, 0.36, 0.072), mats["sky_blue"], bevel_ratio=0.38, rot=(math.radians(10), 0, 0), parent=root, collection=col)
    add_puffy_star("CourierCap_Star", (0.0, -0.54, 0.36), 0.118, 0.058, 0.046, mats["star_gold"], rot=(math.radians(-18), 0, 0), parent=root, collection=col)
    add_sphere("CourierCap_TopBtn", (0.0, 0.0, 0.56), (0.078, 0.078, 0.044), mats["star_gold"], parent=root, collection=col)
    return root


def build_gear_explorer_khaki_helmet(mats, col):
    """SOCKET_Head: 经典卡其探险盔 (1:1 original Explorer Penguin warm khaki dome helmet + coral-orange framed ice-blue ski goggles!)."""
    root = make_empty("Gear_ExplorerKhakiHelmet", collection=col)
    build_curved_shell_helmet(
        "ClassicKhaki_Dome", root, mats["khaki"],
        center_z=0.02, rx=0.568, ry=0.548, rz=0.525,
        brow_z_rel=0.165, ear_z_rel=-0.04, back_z_rel=-0.14,
        thickness=0.056, collection=col,
    )
    kg = make_empty("ClassicKhaki_Goggles", loc=(0.0, -0.01, +0.25), rot=(math.radians(-22.0), 0.0, 0.0), scale=(0.99, 0.99, 0.99), parent=root, collection=col)
    build_curved_visor_goggles_mesh(
        "ClassicKhakiVisor", kg,
        frame_mat=mats["goggles_orange"],
        lens_mat=mats["visor_sky"],
        back_mat=mats["visor_back"],
        strap_mat=mats["strap_dark"],
        arc_rx=0.505, arc_ry=0.492,
        half_angle_deg=47.0, visor_height=0.270,
        strap_rx=0.565, strap_ry=0.548,
        collection=col,
    )
    return root


def build_gear_classic_tactical_pack(mats, col):
    """SOCKET_Back: 经典炭黑战术背包 (1:1 original Pop-Mart Duck rounded charcoal tactical mini backpack + teal Velcro patch!)."""
    root = make_empty("Gear_ClassicTacticalPack", collection=col)
    add_pillow_box("ClassicPack_Main", (0.0, +0.14, 0.0), (0.56, 0.24, 0.52), mats["vest_charcoal"], bevel_ratio=0.28, parent=root, collection=col)
    add_pillow_box("ClassicPack_Pocket", (0.0, +0.27, -0.06), (0.44, 0.12, 0.28), mats["vest_trim"], bevel_ratio=0.30, parent=root, collection=col)
    add_pillow_box("ClassicPack_Patch", (0.0, +0.27, +0.15), (0.30, 0.045, 0.085), mats["vest_patch"], bevel_ratio=0.30, parent=root, collection=col)
    add_tube_curve("ClassicPack_Handle", [(-0.09, +0.14, +0.25), (-0.07, +0.14, +0.34), (+0.07, +0.14, +0.34), (+0.09, +0.14, +0.25)], 0.026, mats["strap_dark"], parent=root, collection=col)
    return root


def build_gear_classic_foam_blaster(mats, col):
    """SOCKET_HandR: 经典蓝橙泡泡发射器 (1:1 original Pop-Mart sky-blue + cream + tangerine bubble-tank toy blaster!)."""
    root = make_empty("Gear_ClassicFoamBlaster", collection=col)
    # Grip centered cleanly at (0,0,0) for SOCKET_HandR
    add_capsule("FoamGun_Grip", (0.0, +0.01, -0.01), 0.056, 0.16, mats["duck_foot"], rot=(math.radians(18.0), 0.0, 0.0), parent=root, collection=col)
    # Main rounded sky-blue body
    add_pillow_box("FoamGun_Body", (0.0, -0.14, +0.14), (0.18, 0.46, 0.20), mats["sky_blue"], bevel_ratio=0.32, parent=root, collection=col)
    # Chunky cream-white side plates
    for side, sx in (("L", -1.0), ("R", +1.0)):
        add_pillow_box(f"FoamGun_Side_{side}", (sx * 0.088, -0.11, +0.14), (0.042, 0.26, 0.125), mats["cream_white"], bevel_ratio=0.34, parent=root, collection=col)
    # Bright tangerine rounded barrel + cream collar + wide flared nozzle tip!
    add_capsule("FoamGun_Barrel", (0.0, -0.41, +0.155), 0.068, 0.20, mats["duck_foot"], rot=(math.radians(90.0), 0.0, 0.0), parent=root, collection=col)
    add_capsule("FoamGun_NozzleCollar", (0.0, -0.48, +0.155), 0.082, 0.042, mats["cream_white"], rot=(math.radians(90.0), 0.0, 0.0), parent=root, collection=col)
    add_capsule("FoamGun_NozzleTip", (0.0, -0.54, +0.155), 0.092, 0.052, mats["duck_foot"], rot=(math.radians(90.0), 0.0, 0.0), parent=root, collection=col)
    # Cute glossy sky-blue bubble water tank on top + tangerine cap!
    add_sphere("FoamGun_BubbleTank", (0.0, -0.12, +0.295), (0.095, 0.135, 0.095), mats["visor_sky"], parent=root, collection=col)
    add_sphere("FoamGun_TankCap", (0.0, -0.12, +0.385), (0.046, 0.046, 0.028), mats["duck_foot"], parent=root, collection=col)
    # Rounded cream rear bumper
    add_sphere("FoamGun_RearCap", (0.0, +0.09, +0.145), (0.088, 0.075, 0.095), mats["cream_white"], parent=root, collection=col)
    return root


# ---------------------------------------------------------------------------
# SUPPORT ALLIES: Ally_Pigeon & Ally_Penguin (upgraded with painterly clay + Idle/Cheer!)
# ---------------------------------------------------------------------------
def build_ally_pigeon(mats, col):
    """Pop-Mart Courier Pigeon 1:1 matching reference: white belly patch, flared sky cap w/ gold star, rosy cheeks, 2-tone leather mail satchel!"""
    p = "Pigeon"
    root = make_empty("AllyPigeon_Root", collection=col)
    feet = {}
    for side, sx in (("L", -1.0), ("R", +1.0)):
        fp = make_empty(f"{p}_Foot_{side}", loc=(sx * 0.22, -0.02, 0.06), rot=(0, 0, math.radians(sx * 8.0)), parent=root, collection=col)
        feet[side] = fp
        add_sphere(f"{p}_FootPad_{side}", (0.0, -0.05, 0.0), (0.15, 0.18, 0.058), mats["coral_red"], parent=fp, collection=col)
        for ti, (tx, ty) in enumerate([(-0.085, -0.17), (0.0, -0.20), (+0.085, -0.17)]):
            add_sphere(f"{p}_Toe_{side}_{ti}", (tx, ty, -0.004), (0.054, 0.072, 0.048), mats["coral_red"], parent=fp, collection=col)

    body = make_empty(f"{p}_BodyPivot", loc=(0.0, 0.0, 0.11), parent=root, collection=col)
    prof = [
        (0.00, 0.16, 0.15, 0.00),
        (0.08, 0.44, 0.41, 0.00),
        (0.24, 0.60, 0.56, 0.00),
        (0.46, 0.64, 0.59, 0.00),
        (0.74, 0.58, 0.54, 0.00),
        (1.00, 0.52, 0.49, 0.00),
        (1.26, 0.50, 0.47, 0.00),
        (1.48, 0.48, 0.45, 0.00),
        (1.66, 0.37, 0.36, 0.00),
        (1.75, 0.18, 0.18, 0.00),
    ]
    add_lathe_body(f"{p}_Body", prof, mats["pigeon_grey"], segments=64, parent=body, collection=col, subsurf=1)
    # Soft Snow-White Plump Belly Patch (signature detail in reference!)
    add_sphere(f"{p}_BellyPatch", (0.0, -0.34, 0.48), (0.43, 0.28, 0.36), mats["cream_white"], parent=body, collection=col)
    # Curved sky-blue courier dome cap + flared brim + top gold button + front gold star!
    build_curved_shell_helmet(
        f"{p}_CapDome", body, mats["sky_blue"],
        center_z=1.32, rx=0.525, ry=0.505, rz=0.475,
        brow_z_rel=0.17, ear_z_rel=0.13, back_z_rel=0.07, thickness=0.048, collection=col,
    )
    add_pillow_box(f"{p}_CapBrim", (0.0, -0.56, 1.48), (0.74, 0.35, 0.068), mats["sky_blue"], bevel_ratio=0.38, rot=(math.radians(10), 0, 0), parent=body, collection=col)
    add_puffy_star(f"{p}_CapStar", (0.0, -0.51, 1.64), 0.11, 0.054, 0.042, mats["star_gold"], rot=(math.radians(-18), 0, 0), parent=body, collection=col)
    add_sphere(f"{p}_CapBtn", (0.0, 0.0, 1.84), (0.072, 0.072, 0.040), mats["star_gold"], parent=body, collection=col)
    # Giant glossy twin-catchlight eyes + flush rosy cheeks + plump coral beak w/ white cere
    for side, sx in (("L", -1.0), ("R", +1.0)):
        ep = make_empty(f"{p}_EyePiv_{side}", loc=(sx * 0.255, -0.43, 1.30), rot=(0, 0, math.radians(sx * 22.0)), parent=body, collection=col)
        add_sphere(f"{p}_Eye_{side}", (0, 0, 0), (0.112, 0.088, 0.122), mats["eye_black"], parent=ep, collection=col)
        add_sphere(f"{p}_Catch1_{side}", (+0.030, -0.082, +0.040), (0.030, 0.015, 0.032), mats["catchlight"], parent=ep, collection=col)
        add_sphere(f"{p}_Catch2_{side}", (-0.026, -0.082, -0.034), (0.014, 0.010, 0.014), mats["catchlight"], parent=ep, collection=col)
        bx, by, bz = sample_lathe_surface(prof, 1.16, sx * 42.0, -0.010)
        add_sphere(f"{p}_Blush_{side}", (bx, by, bz), (0.090, 0.034, 0.068), mats["capy_blush"], rot=(0, 0, math.radians(sx * 42.0)), parent=body, collection=col)
    add_sphere(f"{p}_Beak", (0.0, -0.525, 1.20), (0.112, 0.108, 0.074), mats["coral_red"], rot=(math.radians(10), 0, 0), parent=body, collection=col)
    add_sphere(f"{p}_BeakCere", (0.0, -0.505, 1.252), (0.074, 0.044, 0.034), mats["cream_white"], parent=body, collection=col)
    # Sleek crossbody dark-leather strap + 2-tone tan/dark leather satchel with gold button!
    strap_pts = [
        sample_lathe_surface(prof, 0.92, -46.0, 0.032),
        sample_lathe_surface(prof, 0.74, -18.0, 0.034),
        sample_lathe_surface(prof, 0.54, +14.0, 0.034),
        sample_lathe_surface(prof, 0.40, +38.0, 0.034),
        sample_lathe_surface(prof, 0.44, +90.0, 0.032),
        sample_lathe_surface(prof, 0.70, +154.0, 0.032),
        sample_lathe_surface(prof, 0.92, -138.0, 0.032),
        sample_lathe_surface(prof, 0.92, -46.0, 0.032),
    ]
    add_tube_curve(f"{p}_CrossStrap", strap_pts, 0.032, mats["satchel_dark"], parent=body, collection=col)
    sx_b, sy_b, sz_b = sample_lathe_surface(prof, 0.40, +34.0, 0.052)
    bag = make_empty(f"{p}_MailBag", loc=(sx_b, sy_b, sz_b), rot=(math.radians(-6), 0, math.radians(+34.0)), parent=body, collection=col)
    add_pillow_box(f"{p}_BagBody", (0.0, -0.02, 0.0), (0.36, 0.17, 0.28), mats["satchel_tan"], bevel_ratio=0.28, parent=bag, collection=col)
    add_pillow_box(f"{p}_BagFlap", (0.0, -0.04, 0.068), (0.37, 0.16, 0.13), mats["satchel_dark"], bevel_ratio=0.28, parent=bag, collection=col)
    add_sphere(f"{p}_BagBtn", (0.0, -0.125, 0.02), (0.034, 0.022, 0.034), mats["star_gold"], parent=bag, collection=col)
    wl = make_empty(f"{p}_WingL", loc=(-0.58, 0.0, 0.68), parent=body, collection=col)
    wr = make_empty(f"{p}_WingR", loc=(+0.58, 0.0, 0.68), parent=body, collection=col)
    for side, sx, wp in (("L", -1.0, wl), ("R", +1.0, wr)):
        add_sphere(f"{p}_WingM_{side}", (sx * 0.08, 0.0, -0.12), (0.14, 0.20, 0.29), mats["pigeon_grey_dark"], rot=(0, -sx * math.radians(16), 0), parent=wp, collection=col)
    return {"root": root, "body": body, "foot_l": feet["L"], "foot_r": feet["R"], "arm_l": wl, "arm_r": wr}


def build_ally_penguin(mats, col):
    """Pop-Mart Explorer Penguin 1:1 matching reference: heart face mask, khaki dome helmet, sculpted orange/sky ski goggles, khaki harness + radio!"""
    p = "Penguin"
    root = make_empty("AllyPenguin_Root", collection=col)
    feet = {}
    for side, sx in (("L", -1.0), ("R", +1.0)):
        fp = make_empty(f"{p}_Foot_{side}", loc=(sx * 0.24, -0.02, 0.06), rot=(0, 0, math.radians(sx * 8.0)), parent=root, collection=col)
        feet[side] = fp
        add_sphere(f"{p}_FootPad_{side}", (0.0, -0.05, 0.0), (0.17, 0.20, 0.060), mats["duck_foot"], parent=fp, collection=col)
        for ti, (tx, ty) in enumerate([(-0.09, -0.19), (0.0, -0.22), (+0.09, -0.19)]):
            add_sphere(f"{p}_Toe_{side}_{ti}", (tx, ty, -0.004), (0.056, 0.072, 0.048), mats["duck_foot"], parent=fp, collection=col)

    body = make_empty(f"{p}_BodyPivot", loc=(0.0, 0.0, 0.11), parent=root, collection=col)
    prof = [
        (0.00, 0.16, 0.15, 0.00),
        (0.08, 0.45, 0.42, 0.00),
        (0.24, 0.62, 0.58, 0.00),
        (0.48, 0.66, 0.61, 0.00),
        (0.76, 0.60, 0.56, 0.00),
        (1.02, 0.54, 0.51, 0.00),
        (1.26, 0.53, 0.50, 0.00),
        (1.48, 0.51, 0.48, 0.00),
        (1.66, 0.42, 0.41, 0.00),
        (1.78, 0.22, 0.21, 0.00),
    ]
    add_lathe_body(f"{p}_Body", prof, mats["penguin_navy"], segments=64, parent=body, collection=col, subsurf=1)
    add_sphere(f"{p}_Belly", (0.0, -0.34, 0.54), (0.45, 0.30, 0.42), mats["cream_white"], parent=body, collection=col)
    # Seamless Penguin Heart-Face Mask (flattened twin cheek lobes + chin so they never bulge!)
    for side, sx in (("L", -1.0), ("R", +1.0)):
        add_sphere(f"{p}_FaceLobe_{side}", (sx * 0.155, -0.355, 1.30), (0.23, 0.165, 0.235), mats["cream_white"], parent=body, collection=col)
    add_sphere(f"{p}_FaceChin", (0.0, -0.36, 1.15), (0.32, 0.17, 0.18), mats["cream_white"], parent=body, collection=col)

    # Khaki explorer dome helmet + exact sculpted orange-rimmed sky-blue curved ski goggles!
    build_curved_shell_helmet(
        f"{p}_Helmet", body, mats["khaki"],
        center_z=1.38, rx=0.560, ry=0.540, rz=0.515,
        brow_z_rel=0.165, ear_z_rel=-0.04, back_z_rel=-0.14, thickness=0.054, collection=col,
    )
    pg = make_empty(f"{p}_GogglesAnchor", loc=(0.0, -0.01, 1.62), rot=(math.radians(-22), 0, 0), scale=(0.98, 0.98, 0.98), parent=body, collection=col)
    build_curved_visor_goggles_mesh(
        f"{p}_Visor", pg,
        frame_mat=mats["goggles_orange"], lens_mat=mats["visor_sky"],
        back_mat=mats["visor_back"], strap_mat=mats["strap_dark"],
        arc_rx=0.495, arc_ry=0.482, half_angle_deg=46.0, visor_height=0.258,
        strap_rx=0.542, strap_ry=0.525, collection=col,
    )

    # Glossy twin-catchlight eyes (flush on flattened face mask) + flush rosy cheeks + plump orange beak
    for side, sx in (("L", -1.0), ("R", +1.0)):
        ep = make_empty(f"{p}_EyePiv_{side}", loc=(sx * 0.235, -0.478, 1.31), rot=(0, 0, math.radians(sx * 18.0)), parent=body, collection=col)
        add_sphere(f"{p}_Eye_{side}", (0, 0, 0), (0.098, 0.048, 0.108), mats["eye_black"], parent=ep, collection=col)
        add_sphere(f"{p}_Catch1_{side}", (+0.024, -0.045, +0.032), (0.026, 0.012, 0.028), mats["catchlight"], parent=ep, collection=col)
        add_sphere(f"{p}_Catch2_{side}", (-0.022, -0.045, -0.028), (0.012, 0.008, 0.012), mats["catchlight"], parent=ep, collection=col)
        bx, by, bz = sample_lathe_surface(prof, 1.18, sx * 42.0, -0.008)
        add_sphere(f"{p}_Blush_{side}", (bx, by, bz), (0.086, 0.032, 0.064), mats["capy_blush"], rot=(0, 0, math.radians(sx * 42.0)), parent=body, collection=col)
    add_sphere(f"{p}_Beak", (0.0, -0.545, 1.21), (0.135, 0.120, 0.078), mats["duck_bill"], parent=body, collection=col)

    # Khaki explorer belt + flush surface-hugged chest harness + belt pouch + mini walkie-talkie!
    belt_pts = [sample_lathe_surface(prof, 0.46, i * 12.0, 0.032) for i in range(30)]
    add_tube_curve(f"{p}_Belt", belt_pts, 0.044, mats["khaki"], parent=body, collection=col, closed=True)
    px_b, py_b, pz_b = sample_lathe_surface(prof, 0.46, -20.0, 0.045)
    add_pillow_box(f"{p}_BeltPouch", (px_b, py_b, pz_b), (0.27, 0.15, 0.22), mats["khaki_dark"], bevel_ratio=0.25, rot=(0, 0, math.radians(-20.0)), parent=body, collection=col)
    for side, sx in (("L", -1.0), ("R", +1.0)):
        h_pts = [
            sample_lathe_surface(prof, 0.48, sx * 28.0, 0.032),
            sample_lathe_surface(prof, 0.78, sx * 42.0, 0.034),
            sample_lathe_surface(prof, 0.96, sx * 84.0, 0.030),
            sample_lathe_surface(prof, 0.84, sx * 134.0, 0.032),
            sample_lathe_surface(prof, 0.48, sx * 154.0, 0.032),
        ]
        add_tube_curve(f"{p}_Harness_{side}", h_pts, 0.036, mats["khaki"], parent=body, collection=col)
    rx_w, ry_w, rz_w = sample_lathe_surface(prof, 0.64, +26.0, 0.048)
    wt = make_empty(f"{p}_RadioRoot", loc=(rx_w, ry_w, rz_w), rot=(math.radians(-6), 0, math.radians(+26.0)), parent=body, collection=col)
    add_pillow_box(f"{p}_Radio", (0.0, -0.02, 0.0), (0.15, 0.09, 0.22), mats["helmet_charcoal"], bevel_ratio=0.24, parent=wt, collection=col)
    add_capsule(f"{p}_RadioAnt", (-0.04, -0.02, 0.16), 0.015, 0.14, mats["strap_dark"], parent=wt, collection=col)
    wl = make_empty(f"{p}_FlipperL", loc=(-0.58, -0.02, 0.76), parent=body, collection=col)
    wr = make_empty(f"{p}_FlipperR", loc=(+0.58, -0.02, 0.76), parent=body, collection=col)
    for side, sx, wp in (("L", -1.0, wl), ("R", +1.0, wr)):
        add_sphere(f"{p}_FlipM_{side}", (sx * 0.12, -0.02, -0.16), (0.14, 0.20, 0.30), mats["penguin_navy"], rot=(0, -sx * math.radians(18), 0), parent=wp, collection=col)
    return {"root": root, "body": body, "foot_l": feet["L"], "foot_r": feet["R"], "arm_l": wl, "arm_r": wr}


# ---------------------------------------------------------------------------
# Native glTF NLA Animation Authoring (Idle, Walk, Cheer, Cast!)
# ---------------------------------------------------------------------------
def _push_clip_to_nla(objs, clip_name: str, frame_start: int, frame_end: int):
    """Push every animated object's current Action into a named NLA track with exact name so glTF exports distinct clips."""
    for obj in objs:
        if obj is None or obj.animation_data is None or obj.animation_data.action is None:
            continue
        act = obj.animation_data.action
        act.name = f"{clip_name}_{obj.name}"
        track = obj.animation_data.nla_tracks.new()
        track.name = clip_name
        strip = track.strips.new(clip_name, frame_start, act)
        strip.action_frame_start = frame_start
        strip.action_frame_end = frame_end
        obj.animation_data.action = None


def _key(obj, prop, val, frame):
    setattr(obj, prop, val)
    obj.keyframe_insert(data_path=prop, frame=frame)


def author_character_animations(rig: dict, include_walk_cast: bool = True):
    """Author crisp, joyful Pokopia-style Idle, Walk, Cheer, Cast animations as glTF NLA tracks."""
    body = rig["body"]
    fl = rig["foot_l"]
    fr = rig["foot_r"]
    al = rig["arm_l"]
    ar = rig["arm_r"]
    tang = rig.get("tangerine")
    objs = [o for o in (body, fl, fr, al, ar, tang) if o is not None]

    base_body_loc = body.location.copy()
    base_fl_loc = fl.location.copy()
    base_fr_loc = fr.location.copy()

    def _reset():
        body.location = base_body_loc.copy()
        body.rotation_euler = Euler((0, 0, 0), "XYZ")
        body.scale = Vector((1, 1, 1))
        fl.location = base_fl_loc.copy()
        fl.rotation_euler = Euler((0, 0, 0), "XYZ")
        fr.location = base_fr_loc.copy()
        fr.rotation_euler = Euler((0, 0, 0), "XYZ")
        al.rotation_euler = Euler((0, 0, 0), "XYZ")
        ar.rotation_euler = Euler((0, 0, 0), "XYZ")
        if tang is not None:
            tang.location = Vector((0.0, 0.0, 0.90))
            tang.scale = Vector((0.0001, 0.0001, 0.0001))

    # 1. Idle (frames 1..48, 2.0s breathing & gentle arm sway)
    _reset()
    for f, bz, bsy, bsz, arm_deg in [
        (1, 0.0, 1.0, 1.0, 0.0),
        (24, 0.025, 0.985, 1.028, 7.0),
        (48, 0.0, 1.0, 1.0, 0.0),
    ]:
        _key(body, "location", base_body_loc + Vector((0, 0, bz)), f)
        _key(body, "scale", Vector((1.0 / math.sqrt(bsz), bsy, bsz)), f)
        _key(al, "rotation_euler", Euler((0, math.radians(-arm_deg), 0), "XYZ"), f)
        _key(ar, "rotation_euler", Euler((0, math.radians(+arm_deg), 0), "XYZ"), f)
        if tang is not None:
            _key(tang, "location", Vector((0.0, 0.0, 0.90)), f)
            _key(tang, "scale", Vector((0.0001, 0.0001, 0.0001)), f)
    _push_clip_to_nla(objs, "Idle", 1, 48)

    # 2. Cheer (frames 1..36, 1.5s joyful hop + raised arms + tangerine pop onto crown!)
    _reset()
    for f, bz, roll_deg, arm_up, tang_z, tang_s in [
        (1, 0.0, 0.0, 0.0, 0.90, 0.0001),
        (6, -0.04, 0.0, -10.0, 1.75, 0.35),
        (14, 0.28, +5.0, +62.0, 2.06, 1.08),
        (22, 0.22, -5.0, +58.0, 2.04, 1.00),
        (30, -0.02, 0.0, +16.0, 2.02, 0.95),
        (36, 0.0, 0.0, 0.0, 0.90, 0.0001),
    ]:
        _key(body, "location", base_body_loc + Vector((0, 0, bz)), f)
        _key(body, "rotation_euler", Euler((0, math.radians(roll_deg), 0), "XYZ"), f)
        _key(al, "rotation_euler", Euler((math.radians(-10), math.radians(+arm_up), 0), "XYZ"), f)
        _key(ar, "rotation_euler", Euler((math.radians(-10), math.radians(-arm_up), 0), "XYZ"), f)
        if tang is not None:
            _key(tang, "location", Vector((0.0, 0.05 if tang_s > 0.01 else 0.0, tang_z)), f)
            _key(tang, "scale", Vector((tang_s, tang_s, tang_s)), f)
    _push_clip_to_nla(objs, "Cheer", 1, 36)

    if include_walk_cast:
        # 3. Walk (frames 1..24, 1.0s bouncy Pokopia waddle cycle!)
        _reset()
        for f, bz, waddle_deg, fl_y, fl_z, fr_y, fr_z, swing in [
            (1, 0.00, +6.0, -0.10, 0.06, +0.08, 0.00, +24.0),
            (7, 0.045, 0.0, 0.00, 0.00, 0.00, 0.00, 0.0),
            (13, 0.00, -6.0, +0.08, 0.00, -0.10, 0.06, -24.0),
            (19, 0.045, 0.0, 0.00, 0.00, 0.00, 0.00, 0.0),
            (24, 0.00, +6.0, -0.10, 0.06, +0.08, 0.00, +24.0),
        ]:
            _key(body, "location", base_body_loc + Vector((0, 0, bz)), f)
            _key(body, "rotation_euler", Euler((math.radians(-4), math.radians(waddle_deg), 0), "XYZ"), f)
            _key(fl, "location", base_fl_loc + Vector((0, fl_y, fl_z)), f)
            _key(fr, "location", base_fr_loc + Vector((0, fr_y, fr_z)), f)
            _key(al, "rotation_euler", Euler((math.radians(swing), 0, 0), "XYZ"), f)
            _key(ar, "rotation_euler", Euler((math.radians(-swing), 0, 0), "XYZ"), f)
            if tang is not None:
                _key(tang, "location", Vector((0.0, 0.0, 0.90)), f)
                _key(tang, "scale", Vector((0.0001, 0.0001, 0.0001)), f)
        _push_clip_to_nla(objs, "Walk", 1, 24)

        # 4. Cast (frames 1..28, aim & energetic toy-blaster recoil kick!)
        _reset()
        for f, pitch_deg, yaw_deg, ar_x, ar_y, bz in [
            (1, 0.0, 0.0, 0.0, 0.0, 0.0),
            (8, -5.0, +16.0, -20.0, -18.0, 0.02),
            (14, +10.0, +22.0, -42.0, -28.0, -0.03),
            (22, -2.0, +10.0, -14.0, -12.0, 0.01),
            (28, 0.0, 0.0, 0.0, 0.0, 0.0),
        ]:
            _key(body, "location", base_body_loc + Vector((0, 0, bz)), f)
            _key(body, "rotation_euler", Euler((math.radians(pitch_deg), 0, math.radians(yaw_deg)), "XYZ"), f)
            _key(ar, "rotation_euler", Euler((math.radians(ar_x), math.radians(ar_y), math.radians(8)), "XYZ"), f)
            _key(al, "rotation_euler", Euler((math.radians(8), math.radians(-10), 0), "XYZ"), f)
            if tang is not None:
                _key(tang, "location", Vector((0.0, 0.0, 0.90)), f)
                _key(tang, "scale", Vector((0.0001, 0.0001, 0.0001)), f)
        _push_clip_to_nla(objs, "Cast", 1, 28)

    _reset()


# ---------------------------------------------------------------------------
# REAL Blender Cycles Ambient Occlusion Atlas Baker -> glTF 2.0 occlusionTexture (TEXCOORD_1)!
# ---------------------------------------------------------------------------
_SKIP_AO_TOKENS = ("Eye_", "Catch", "Tear", "Lens", "Visor", "TangFruit", "TangStem", "TangLeaf")
_TACTICAL_TOKENS = ("VestPouch", "VestStrap", "VestBuckle", "VestPatch", "VestBadge", "VestRear", "VestDiag")


def _get_or_create_gltf_ao_group():
    grp = bpy.data.node_groups.get("glTF Material Output")
    if grp is None:
        grp = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        grp.interface.new_socket(name="Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    return grp


def bake_cycles_ao_atlas(asset_name: str, resolution: int = 1024, samples: int = 24, two_pass_hero: bool = False, rig=None):
    """
    Bake silky-smooth Cycles CPU Ambient Occlusion with OpenImageDenoise onto a dedicated
    non-overlapping UV_AO (TEXCOORD_1) atlas, then wire it into glTF 2.0 occlusionTexture!
    For Heroes, runs a 2-pass ghost-free bake so Stage 0 Casual Sweater has ZERO ghost pouch shadows!
    """
    scene = bpy.context.scene
    bpy.context.view_layer.update()

    # Ensure World exists for Cycles AO baking
    if scene.world is None:
        w = bpy.data.worlds.new("AO_World")
        w.use_nodes = True
        bg = w.node_tree.nodes.get("Background")
        if bg:
            bg.inputs["Color"].default_value = (1.0, 1.0, 1.0, 1.0)
            bg.inputs["Strength"].default_value = 1.0
        scene.world = w

    all_meshes = [o for o in bpy.data.objects if o.type == "MESH" and o.data and len(o.data.polygons) > 0]
    bake_meshes = [o for o in all_meshes if not any(tok in o.name for tok in _SKIP_AO_TOKENS)]
    hidden_tang = [o for o in all_meshes if "Tang" in o.name]
    if not bake_meshes:
        return

    # 1. Create clean UV_AO (TEXCOORD_1) on every bakeable mesh & pack all islands non-overlapping!
    for o in bake_meshes:
        me = o.data
        if len(me.uv_layers) == 0:
            me.uv_layers.new(name="UVMap")
        uv_ao = me.uv_layers.get("UV_AO") or me.uv_layers.new(name="UV_AO")
        me.uv_layers.active = uv_ao

    bpy.ops.object.select_all(action="DESELECT")
    for o in bake_meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = bake_meshes[0]

    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.014, scale_to_bounds=True)
    bpy.ops.uv.pack_islands(margin=0.012)
    bpy.ops.object.mode_set(mode="OBJECT")

    # 2. Allocate Cycles AO target image & configure Cycles CPU + OpenImageDenoise
    ao_name = f"ao_{asset_name}.png"
    if ao_name in bpy.data.images:
        bpy.data.images.remove(bpy.data.images[ao_name])
    ao_img = bpy.data.images.new(ao_name, width=resolution, height=resolution, alpha=False, float_buffer=False)
    ao_img.colorspace_settings.name = "Non-Color"

    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_denoising = True
    if hasattr(scene.cycles, "denoiser"):
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.render.bake.margin = 6
    if hasattr(scene.render.bake, "margin_type"):
        scene.render.bake.margin_type = "EXTEND"

    # Collect unique materials on bakeable meshes & point active Image Texture node to ao_img
    baked_mats = set()
    temp_nodes = []
    for o in bake_meshes:
        for slot in o.material_slots:
            if slot.material and slot.material.use_nodes:
                baked_mats.add(slot.material)

    for mat in baked_mats:
        nt = mat.node_tree
        bnode = nt.nodes.new("ShaderNodeTexImage")
        bnode.image = ao_img
        bnode.location = (220, -340)
        nt.nodes.active = bnode
        temp_nodes.append((nt, bnode))

    # Hide cheer tangerine so it never occludes torso
    for o in hidden_tang:
        o.hide_render = True

    def _run_bake(targets, clear_img: bool):
        if not targets:
            return
        bpy.ops.object.select_all(action="DESELECT")
        for o in targets:
            o.select_set(True)
        bpy.context.view_layer.objects.active = targets[0]
        bpy.ops.object.bake(type="AO", use_clear=clear_img, margin=6)

    # Temporarily offset articulated arms/wings outward slightly during Hero AO bake so moving wings
    # NEVER bake a dark intersection stain onto bright Casual/Rock-Orange vests when posed!
    saved_arm_locs = []
    if two_pass_hero and isinstance(rig, dict):
        for key, dx in (("arm_l", -0.22), ("arm_r", +0.22)):
            arm_obj = rig.get(key)
            if arm_obj is not None:
                saved_arm_locs.append((arm_obj, arm_obj.location.copy()))
                arm_obj.location.x += dx
        bpy.context.view_layer.update()

    if two_pass_hero:
        tactical_meshes = [o for o in bake_meshes if any(tok in o.name for tok in _TACTICAL_TOKENS)]
        base_meshes = [o for o in bake_meshes if o not in tactical_meshes]
        # Pass 1: Base body + vest shell + collar + hem + face + wings + feet (tactical pouches hidden -> ZERO ghost shadows in Casual mode!)
        for o in tactical_meshes:
            o.hide_render = True
        _run_bake(base_meshes, clear_img=True)
        # Pass 2: Tactical pouches/straps/buckles/patches/rear (body & vest visible as natural occluders!)
        for o in tactical_meshes:
            o.hide_render = False
        _run_bake(tactical_meshes, clear_img=False)
    else:
        _run_bake(bake_meshes, clear_img=True)

    for arm_obj, orig_loc in saved_arm_locs:
        arm_obj.location = orig_loc
    if saved_arm_locs:
        bpy.context.view_layer.update()

    for o in hidden_tang:
        o.hide_render = False

    # 3. Gentle Pop-Mart velvety AO curve (rich soft crevices, spotless bright cream vests, zero harsh black!) & save PNG
    px = np.empty(resolution * resolution * 4, dtype=np.float32)
    ao_img.pixels.foreach_get(px)
    px = px.reshape((resolution, resolution, 4))
    ao_val = np.clip(px[:, :, 0], 0.0, 1.0)
    ao_soft = np.clip(0.40 + 0.60 * np.power(ao_val, 0.82), 0.0, 1.0)
    px[:, :, 0] = ao_soft
    px[:, :, 1] = ao_soft
    px[:, :, 2] = ao_soft
    px[:, :, 3] = 1.0
    ao_img.pixels.foreach_set(px.ravel())

    ao_path = os.path.join(TEX_DIR, ao_name)
    ao_img.filepath_raw = ao_path
    ao_img.file_format = "PNG"
    ao_img.save()
    ao_img.pack()

    # 4. Wire UV_AO -> ao_img -> glTF Material Output (Occlusion) cleanly on every baked material!
    ao_group = _get_or_create_gltf_ao_group()
    for nt, bnode in temp_nodes:
        nt.nodes.remove(bnode)

    for mat in baked_mats:
        nt = mat.node_tree
        uv_ao_node = nt.nodes.new("ShaderNodeUVMap")
        uv_ao_node.uv_map = "UV_AO"
        uv_ao_node.location = (-420, -420)

        ao_tex = nt.nodes.new("ShaderNodeTexImage")
        ao_tex.image = ao_img
        ao_tex.location = (-160, -420)

        gltf_out = nt.nodes.new("ShaderNodeGroup")
        gltf_out.node_tree = ao_group
        gltf_out.location = (180, -420)

        nt.links.new(uv_ao_node.outputs["UV"], ao_tex.inputs["Vector"])
        nt.links.new(ao_tex.outputs["Color"], gltf_out.inputs["Occlusion"])

    # Restore UVMap (TEXCOORD_0) as active default UV layer on every mesh!
    for o in bake_meshes:
        o.data.uv_layers.active_index = 0

    print(f"[CYCLES-AO] {asset_name:24s} {resolution}px x{samples}spp baked -> {ao_name}")


# ---------------------------------------------------------------------------
# High-Precision Draco GLB Export (ZERO recentering on gear so socket origin = exact (0,0,0)!)
# ---------------------------------------------------------------------------
def export_current_scene_draco_glb(out_filename: str, has_animations: bool = False):
    bpy.context.view_layer.update()
    out_path = os.path.join(OUT_GLB_DIR, out_filename)
    kwargs = dict(
        filepath=out_path,
        export_format="GLB",
        use_selection=False,
        export_yup=True,
        export_apply=False,  # Preserve exact socket Empty transforms & clean node hierarchy!
        export_materials="EXPORT",
        export_image_format="AUTO",  # Lossless PNG for normal & AO maps, crisp JPEG for clay diffuse!
        export_image_quality=92,
        export_cameras=False,
        export_lights=False,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=12,
        export_draco_texcoord_quantization=12,
        export_animations=has_animations,
    )
    if has_animations:
        kwargs["export_animation_mode"] = "NLA_TRACKS"
        kwargs["export_nla_strips_merged_animation_name"] = ""
        kwargs["export_bake_animation"] = True
        kwargs["export_frame_step"] = 2

    valid_props = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
    safe_kwargs = {k: v for k, v in kwargs.items() if k in valid_props}

    bpy.ops.export_scene.gltf(**safe_kwargs)
    kb = os.path.getsize(out_path) / 1024.0
    print(f"[GLB-HD-DRACO] {out_filename:28s} ({kb:6.1f} KB)")


def _build_and_export(name: str, out_filename: str, builder_fn, animate_mode=None):
    clear_scene()
    bpy.context.scene.render.fps = 24
    mats = init_v3_materials()
    col = ensure_collection(name)
    rig = builder_fn(mats, col)
    # Bake genuine Blender Cycles AO soft shadows BEFORE authoring NLA animations (at clean bind pose!)
    if animate_mode == "hero":
        bake_cycles_ao_atlas(name, resolution=1024, samples=24, two_pass_hero=True, rig=rig)
    elif animate_mode == "ally":
        bake_cycles_ao_atlas(name, resolution=1024, samples=20, two_pass_hero=False)
    else:
        bake_cycles_ao_atlas(name, resolution=512, samples=16, two_pass_hero=False)
    has_anim = animate_mode is not None
    if animate_mode == "hero":
        author_character_animations(rig, include_walk_cast=True)
    elif animate_mode == "ally":
        author_character_animations(rig, include_walk_cast=False)
    export_current_scene_draco_glb(out_filename, has_animations=has_anim)


def main():
    # Regenerate all upgraded vibrant Pokopia painterly textures once!
    clear_scene()
    build_all_v3_textures(TEX_DIR, force=True)

    # Export each hero, ally, and gear from an isolated clean scene:
    # Guarantees exact SOCKET_Head / SOCKET_Eyes / SOCKET_Back / SOCKET_HandR node names
    # and clean per-character NLA clips with zero .001 suffixes or cross-talk!
    _build_and_export("Hero_Duck", "hero_duck.glb", build_hero_duck, animate_mode="hero")
    _build_and_export("Hero_Capybara", "hero_capybara.glb", build_hero_capybara, animate_mode="hero")
    _build_and_export("Ally_Pigeon", "ally_pigeon.glb", build_ally_pigeon, animate_mode="ally")
    _build_and_export("Ally_Penguin", "ally_penguin.glb", build_ally_penguin, animate_mode="ally")
    _build_and_export("Gear_ExplorerHelmet", "gear_explorer_helmet.glb", build_gear_explorer_helmet)
    _build_and_export("Gear_SunCap", "gear_sun_cap.glb", build_gear_sun_cap)
    _build_and_export("Gear_OrangeGoggles", "gear_orange_goggles.glb", build_gear_orange_goggles)
    _build_and_export("Gear_BrickPack", "gear_brick_pack.glb", build_gear_brick_pack)
    _build_and_export("Gear_ToyBlaster", "gear_toy_blaster.glb", build_gear_toy_blaster)
    _build_and_export("Gear_Crown", "gear_crown.glb", build_gear_crown)
    _build_and_export("Gear_WizardHat", "gear_wizard_hat.glb", build_gear_wizard_hat)
    _build_and_export("Gear_FlowerHalo", "gear_flower_halo.glb", build_gear_flower_halo)
    _build_and_export("Gear_AngelWings", "gear_angel_wings.glb", build_gear_angel_wings)
    _build_and_export("Gear_MagicWand", "gear_magic_wand.glb", build_gear_magic_wand)
    _build_and_export("Gear_OrangePistol", "gear_orange_pistol.glb", build_gear_orange_pistol)
    _build_and_export("Gear_ReconBlaster", "gear_recon_blaster.glb", build_gear_recon_blaster)
    _build_and_export("Gear_OrangeShield", "gear_orange_shield.glb", build_gear_orange_shield)
    # 6 Classic Original Pop-Mart Blind-Box Gear Assets!
    _build_and_export("Gear_ClassicDuckHelmet", "gear_classic_duck_helmet.glb", build_gear_classic_duck_helmet)
    _build_and_export("Gear_ClassicCapyHelmet", "gear_classic_capy_helmet.glb", build_gear_classic_capy_helmet)
    _build_and_export("Gear_CourierStarCap", "gear_courier_star_cap.glb", build_gear_courier_star_cap)
    _build_and_export("Gear_ExplorerKhakiHelmet", "gear_explorer_khaki_helmet.glb", build_gear_explorer_khaki_helmet)
    _build_and_export("Gear_ClassicTacticalPack", "gear_classic_tactical_pack.glb", build_gear_classic_tactical_pack)
    _build_and_export("Gear_ClassicFoamBlaster", "gear_classic_foam_blaster.glb", build_gear_classic_foam_blaster)

    # Also build combined showcase .blend for easy inspection in Blender GUI
    clear_scene()
    bpy.context.scene.render.fps = 24
    mats = init_v3_materials()
    for idx, (cname, fn) in enumerate([
        ("Hero_Duck", build_hero_duck),
        ("Hero_Capybara", build_hero_capybara),
        ("Ally_Pigeon", build_ally_pigeon),
        ("Ally_Penguin", build_ally_penguin),
    ]):
        c = ensure_collection(cname)
        rig = fn(mats, c)
        rig["root"].location.x = (idx - 1.5) * 2.2
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print(f"[SAVED] {BLEND_OUT}")


if __name__ == "__main__":
    main()
