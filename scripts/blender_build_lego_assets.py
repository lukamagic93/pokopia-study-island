"""
Blender 5.3.1 Procedural Pop-Mart Matte Soft-Touch Blind-Box Asset Builder & Studio Renderer
Builds and renders a cohesive Pop-Mart style matte polymer-clay / soft-touch vinyl
character collection:
  1. Hero Duck (Matte Plump Tactical Duck with curved ice-blue goggle visor & teardrops)
  2. Hero Capybara (Matte Caramel Peanut Capybara with calm slit-eyes, big cocoa snout,
     peach blush, 3 crown tufts, side whiskers, & tangerine in cheer pose)
  3. Partner Pigeon (Matte Blind-Box Courier Pigeon)
  4. Partner Penguin (Matte Blind-Box Explorer Penguin)
  + 3 Isolated Smooth Matte Blind-Box Gear Icons (Cap, Goggles, Backpack)

Run via PowerShell:
    & "G:\blender\blender.exe" --background --python scripts\blender_build_lego_assets.py
"""

import math
import os
import time
import bpy
import bmesh
from mathutils import Vector, Euler, Matrix

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
OUT_DIR = os.path.join(PROJECT_ROOT, "miniprogram", "assets", "art", "lego")
BLEND_PATH = os.path.join(SCRIPT_DIR, "lego_trio_studio.blend")
os.makedirs(OUT_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Color & Matte Soft-Touch Vinyl / Polymer Clay Material System
# ---------------------------------------------------------------------------
def srgb_to_linear(c: float) -> float:
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_to_rgba(hex_str: str, alpha: float = 1.0):
    h = hex_str.lstrip("#")
    r = srgb_to_linear(int(h[0:2], 16) / 255.0)
    g = srgb_to_linear(int(h[2:4], 16) / 255.0)
    b = srgb_to_linear(int(h[4:6], 16) / 255.0)
    return (r, g, b, alpha)


MAT_CACHE = {}


def make_matte_clay_mat(
    name: str,
    hex_color: str,
    roughness: float = 0.56,
    subsurface: float = 0.14,
    coat_weight: float = 0.05,
    coat_roughness: float = 0.30,
    bump_scale: float = 240.0,
    bump_strength: float = 0.015,
    bump_distance: float = 0.004,
    metallic: float = 0.0,
    specular_ior: float = 0.38,
    emission_strength: float = 0.0,
):
    """Velvety Pop-Mart soft-touch matte vinyl / polymer clay shader with subtle micro-grain."""
    if name in MAT_CACHE:
        return MAT_CACHE[name]

    mat = bpy.data.materials.new(name=name)
    if mat.node_tree is None:
        mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    rgba = hex_to_rgba(hex_color)

    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular_ior
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = 1.46
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_weight
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = coat_roughness
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = subsurface
    if "Subsurface Scale" in bsdf.inputs:
        bsdf.inputs["Subsurface Scale"].default_value = 0.032
    if "Subsurface Radius" in bsdf.inputs:
        bsdf.inputs["Subsurface Radius"].default_value = (1.0, 0.52, 0.30)
    if emission_strength > 0.0 and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = rgba
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    # Subtle micro-velvet clay grain via Noise -> Bump
    if bump_strength > 0.0:
        tex_coord = nt.nodes.new("ShaderNodeTexCoord")
        noise = nt.nodes.new("ShaderNodeTexNoise")
        bump = nt.nodes.new("ShaderNodeBump")

        tex_coord.location = (-680, -240)
        noise.location = (-460, -240)
        bump.location = (-220, -240)

        noise.inputs["Scale"].default_value = bump_scale
        noise.inputs["Detail"].default_value = 4.0
        noise.inputs["Roughness"].default_value = 0.55
        bump.inputs["Strength"].default_value = bump_strength
        bump.inputs["Distance"].default_value = bump_distance

        nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    MAT_CACHE[name] = mat
    return mat


def make_glossy_eye_mat(name: str = "Pop_GlossyEye"):
    """Deep pitch-black glass-bead eye material — clean gloss without multi-softbox clutter."""
    if name in MAT_CACHE:
        return MAT_CACHE[name]
    mat = bpy.data.materials.new(name=name)
    if mat.node_tree is None:
        mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    # 纯净黑曜石豆豆眼：粗糙度提高 + 关闭清漆，避免把地板和三盏柔光箱像镜子一样倒映进眼球
    bsdf.inputs["Base Color"].default_value = hex_to_rgba("#05060A")
    bsdf.inputs["Roughness"].default_value = 0.34
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.0
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.3
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.12
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.0
    MAT_CACHE[name] = mat
    return mat


def make_catchlight_mat(name: str = "Pop_Catchlight"):
    """Crisp pure-white emissive catchlight sphere."""
    if name in MAT_CACHE:
        return MAT_CACHE[name]
    mat = bpy.data.materials.new(name=name)
    if mat.node_tree is None:
        mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    white = (1.0, 1.0, 1.0, 1.0)
    bsdf.inputs["Base Color"].default_value = white
    bsdf.inputs["Roughness"].default_value = 0.5
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.0
    if "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = white
        bsdf.inputs["Emission Strength"].default_value = 1.4
    MAT_CACHE[name] = mat
    return mat


def make_glossy_visor_mat(name: str = "Pop_VisorGlass", hex_color: str = "#5687A3", transmission: float = 0.16):
    """Sleek glossy curved ice-blue goggle visor glass."""
    if name in MAT_CACHE:
        return MAT_CACHE[name]
    mat = bpy.data.materials.new(name=name)
    if mat.node_tree is None:
        mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_to_rgba(hex_color)
    bsdf.inputs["Roughness"].default_value = 0.07
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.92
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.025
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = 1.50
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.0
    MAT_CACHE[name] = mat
    return mat


def make_teardrop_mat(name: str = "Pop_Teardrop"):
    """Shimmering translucent sky-blue teardrop for Duck's contrast-cute charm."""
    if name in MAT_CACHE:
        return MAT_CACHE[name]
    mat = bpy.data.materials.new(name=name)
    if mat.node_tree is None:
        mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    rgba = hex_to_rgba("#5CE1FF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = 0.14
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.0
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.2
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = 0.0
    if "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = rgba
        bsdf.inputs["Emission Strength"].default_value = 0.35
    MAT_CACHE[name] = mat
    return mat


def init_materials():
    MAT_CACHE.clear()
    return {
        # Glossy accents (strict contrast against matte bodies!)
        "eye_black": make_glossy_eye_mat(),
        "catchlight": make_catchlight_mat(),
        "teardrop": make_teardrop_mat(),
        "visor_ice": make_glossy_visor_mat("Pop_VisorIce", "#5E90AA", transmission=0.14),
        "visor_sky": make_glossy_visor_mat("Pop_VisorSky", "#4CC6F7", transmission=0.22),
        "visor_back": make_matte_clay_mat("Pop_VisorBack", "#47728A", roughness=0.32, subsurface=0.0, bump_strength=0.0),
        "blaster_tank": make_glossy_visor_mat("Pop_BlasterTank", "#60DCFF", transmission=0.34),

        # Hero 1: Matte Plump Tactical Duck (rich warm egg-yolk mango yellow matching reference!)
        "duck_yellow": make_matte_clay_mat("Pop_DuckYellow", "#FFA60D", roughness=0.55, subsurface=0.11),
        "duck_bill": make_matte_clay_mat("Pop_DuckBill", "#F05624", roughness=0.52, subsurface=0.11),
        "duck_bill_line": make_matte_clay_mat("Pop_DuckBillLine", "#9C2F10", roughness=0.62, subsurface=0.03),
        "duck_foot": make_matte_clay_mat("Pop_DuckFoot", "#EB5220", roughness=0.54, subsurface=0.10),
        "helmet_charcoal": make_matte_clay_mat("Pop_HelmetCharcoal", "#2A2F38", roughness=0.58, subsurface=0.03, coat_weight=0.04),
        "vest_charcoal": make_matte_clay_mat("Pop_VestCharcoal", "#262B34", roughness=0.60, subsurface=0.02, coat_weight=0.03),
        "vest_trim": make_matte_clay_mat("Pop_VestTrim", "#383F4B", roughness=0.56, subsurface=0.02),
        "vest_patch": make_matte_clay_mat("Pop_VestPatch", "#4B676E", roughness=0.68, subsurface=0.02, bump_scale=360.0, bump_strength=0.024),
        "goggle_frame": make_matte_clay_mat("Pop_GoggleFrame", "#2F3540", roughness=0.54, subsurface=0.02),
        "strap_dark": make_matte_clay_mat("Pop_StrapDark", "#20252E", roughness=0.62, subsurface=0.02),

        # Hero 2: Matte Caramel Capybara (rich toasted caramel clay matching 3-view reference!)
        "capy_caramel": make_matte_clay_mat("Pop_CapyCaramel", "#C5743D", roughness=0.58, subsurface=0.12, coat_weight=0.04),
        "capy_snout": make_matte_clay_mat("Pop_CapySnout", "#7D401E", roughness=0.56, subsurface=0.08, coat_weight=0.05),
        "capy_cocoa": make_matte_clay_mat("Pop_CapyCocoa", "#683518", roughness=0.56, subsurface=0.07, coat_weight=0.05),
        "capy_dark": make_matte_clay_mat("Pop_CapyDark", "#3B1A09", roughness=0.38, subsurface=0.03, coat_weight=0.16, bump_strength=0.008),
        "capy_eye": make_matte_clay_mat("Pop_CapyEye", "#421E0C", roughness=0.26, subsurface=0.02, coat_weight=0.28, bump_strength=0.004),
        "capy_blush": make_matte_clay_mat("Pop_CapyBlush", "#FF8348", roughness=0.54, subsurface=0.12, coat_weight=0.04),
        "tangerine_orange": make_matte_clay_mat("Pop_Tangerine", "#FF6B0A", roughness=0.22, subsurface=0.14, coat_weight=0.65, coat_roughness=0.08, bump_scale=68.0, bump_strength=0.042, bump_distance=0.006),
        "tangerine_leaf": make_matte_clay_mat("Pop_TangerineLeaf", "#44A847", roughness=0.46, subsurface=0.12, coat_weight=0.10),
        "tangerine_stem": make_matte_clay_mat("Pop_TangerineStem", "#5B3B1E", roughness=0.62, subsurface=0.04),
        # Capybara Soldier Gear (warm matte olive-green + sand-gold trim!)
        "capy_helmet_olive": make_matte_clay_mat("Pop_CapyHelmetOlive", "#4A6142", roughness=0.58, subsurface=0.04, coat_weight=0.04),
        "capy_vest_olive": make_matte_clay_mat("Pop_CapyVestOlive", "#3A4E34", roughness=0.60, subsurface=0.03, coat_weight=0.03),
        "capy_vest_trim": make_matte_clay_mat("Pop_CapyVestTrim", "#5B7552", roughness=0.56, subsurface=0.03),
        "capy_patch_gold": make_matte_clay_mat("Pop_CapyPatchGold", "#D9B25F", roughness=0.62, subsurface=0.04),
        "visor_amber": make_glossy_visor_mat("Pop_VisorAmber", "#F2A541", transmission=0.18),
        "visor_amber_back": make_matte_clay_mat("Pop_VisorAmberBack", "#B86E1D", roughness=0.32, subsurface=0.0, bump_strength=0.0),

        # Colorful Child-Friendly Toy Foam/Water Blaster
        "blaster_blue": make_matte_clay_mat("Pop_BlasterBlue", "#1A95F2", roughness=0.48, subsurface=0.08, coat_weight=0.08),
        "blaster_orange": make_matte_clay_mat("Pop_BlasterOrange", "#FF6B1A", roughness=0.48, subsurface=0.08, coat_weight=0.08),
        "blaster_cream": make_matte_clay_mat("Pop_BlasterCream", "#F7F4EC", roughness=0.50, subsurface=0.08, coat_weight=0.06),

        # Partner 3: Matte Blind-Box Pigeon
        "pigeon_grey": make_matte_clay_mat("Pop_PigeonGrey", "#B4C1D1", roughness=0.56, subsurface=0.11),
        "pigeon_grey_dark": make_matte_clay_mat("Pop_PigeonGreyDark", "#8B9BB2", roughness=0.58, subsurface=0.08),
        "pigeon_white": make_matte_clay_mat("Pop_PigeonWhite", "#F7F8FA", roughness=0.54, subsurface=0.11),
        "pigeon_cap": make_matte_clay_mat("Pop_PigeonCap", "#288FF0", roughness=0.54, subsurface=0.09),
        "pigeon_beak": make_matte_clay_mat("Pop_PigeonBeak", "#E6725A", roughness=0.52, subsurface=0.11),
        "satchel_tan": make_matte_clay_mat("Pop_SatchelTan", "#B36C3B", roughness=0.60, subsurface=0.07),
        "satchel_dark": make_matte_clay_mat("Pop_SatchelDark", "#7D4722", roughness=0.62, subsurface=0.05),

        # Partner 4: Matte Blind-Box Penguin
        "penguin_black": make_matte_clay_mat("Pop_PenguinBlack", "#1D232F", roughness=0.55, subsurface=0.04),
        "penguin_khaki": make_matte_clay_mat("Pop_PenguinKhaki", "#C2AA76", roughness=0.58, subsurface=0.08),
        "penguin_khaki_dark": make_matte_clay_mat("Pop_PenguinKhakiDark", "#9A8252", roughness=0.60, subsurface=0.07),
        "penguin_beak": make_matte_clay_mat("Pop_PenguinBeak", "#FF7B14", roughness=0.52, subsurface=0.11),

        # Shared Cute Accents & Gear Props
        "blush_pink": make_matte_clay_mat("Pop_BlushPink", "#FF7495", roughness=0.54, subsurface=0.12),
        "goggles_orange": make_matte_clay_mat("Pop_GogglesOrange", "#FF661E", roughness=0.52, subsurface=0.10),
        "star_gold": make_matte_clay_mat("Pop_StarGold", "#FFB81A", roughness=0.30, subsurface=0.06, coat_weight=0.30, metallic=0.22),
        "teal_pack": make_matte_clay_mat("Pop_TealPack", "#1BA392", roughness=0.56, subsurface=0.10),
        "teal_dark": make_matte_clay_mat("Pop_TealDark", "#0F6E63", roughness=0.60, subsurface=0.06),

        # Studio Floor & Matte Pastel Blind-Box Plinths
        "studio_floor": make_matte_clay_mat("Pop_StudioFloor", "#FBF3E4", roughness=0.72, subsurface=0.02, coat_weight=0.0, bump_strength=0.0),
        "plinth_cream": make_matte_clay_mat("Pop_PlinthCream", "#F4EAD9", roughness=0.58, subsurface=0.06, bump_strength=0.008),
        "plinth_duck": make_matte_clay_mat("Pop_PlinthDuck", "#FFE08A", roughness=0.58, subsurface=0.08, bump_strength=0.008),
        "plinth_capy": make_matte_clay_mat("Pop_PlinthCapy", "#F1C39B", roughness=0.58, subsurface=0.08, bump_strength=0.008),
        "plinth_pigeon": make_matte_clay_mat("Pop_PlinthPigeon", "#B4DAFA", roughness=0.58, subsurface=0.08, bump_strength=0.008),
        "plinth_penguin": make_matte_clay_mat("Pop_PlinthPenguin", "#E2D2B2", roughness=0.58, subsurface=0.08, bump_strength=0.008),
    }


# ---------------------------------------------------------------------------
# Scene & Organic Subsurf Mesh Helpers (Blender 5.3.1 Safe)
# ---------------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def ensure_collection(name: str):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def link_obj(obj, collection=None):
    target = collection if collection is not None else bpy.context.scene.collection
    if obj.name not in target.objects:
        target.objects.link(obj)
    for col in list(obj.users_collection):
        if col != target:
            col.objects.unlink(obj)


def make_empty(name: str, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, collection=None):
    emp = bpy.data.objects.new(name, None)
    emp.empty_display_type = "PLAIN_AXES"
    emp.empty_display_size = 0.2
    emp.location = Vector(loc)
    emp.rotation_euler = Euler(rot, "XYZ")
    if parent is not None:
        emp.parent = parent
    link_obj(emp, collection)
    return emp


def set_smooth_polys(mesh):
    n = len(mesh.polygons)
    if n > 0:
        mesh.polygons.foreach_set("use_smooth", [True] * n)
    mesh.update()


def add_subsurf(obj, levels: int = 3):
    if levels <= 0:
        return
    mod = obj.modifiers.new(name="Subsurf", type="SUBSURF")
    mod.levels = min(levels, 2)
    mod.render_levels = levels


def finish_mesh_obj(name, mesh, mat, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), subsurf=0, parent=None, collection=None):
    set_smooth_polys(mesh)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, "XYZ")
    obj.scale = Vector(scale)
    obj.data.materials.append(mat)
    if subsurf > 0:
        add_subsurf(obj, subsurf)
    if parent is not None:
        obj.parent = parent
    link_obj(obj, collection)
    return obj


def add_lathe_body(
    name: str,
    profile_rings,
    mat,
    segments: int = 32,
    subsurf: int = 3,
    loc=(0.0, 0.0, 0.0),
    rot=(0.0, 0.0, 0.0),
    parent=None,
    collection=None,
):
    """
    Create a smooth closed organic body from profile rings:
      profile_rings: list of (z, rx, ry, y_offset) ordered bottom -> top.
      Automatically creates clean quad rings + tiny smooth cap poles so SUBSURF L3
      yields a zero-pinch designer blind-box toy silhouette!
    """
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm = bmesh.new()

    rings = []
    for (z, rx, ry, y_off) in profile_rings:
        ring = []
        for i in range(segments):
            ang = 2.0 * math.pi * i / segments
            x = math.cos(ang) * rx
            y = math.sin(ang) * ry + y_off
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)

    for r_idx in range(len(rings) - 1):
        r0 = rings[r_idx]
        r1 = rings[r_idx + 1]
        for i in range(segments):
            j = (i + 1) % segments
            bm.faces.new([r0[i], r0[j], r1[j], r1[i]])

    # Smooth bottom cap (small inner ring + fan pole)
    z_bot, rx_bot, ry_bot, y_bot = profile_rings[0]
    bot_pole = bm.verts.new((0.0, y_bot, z_bot - 0.008))
    r_first = rings[0]
    for i in range(segments):
        j = (i + 1) % segments
        bm.faces.new([r_first[j], r_first[i], bot_pole])

    # Smooth top cap
    z_top, rx_top, ry_top, y_top = profile_rings[-1]
    top_pole = bm.verts.new((0.0, y_top, z_top + 0.008))
    r_last = rings[-1]
    for i in range(segments):
        j = (i + 1) % segments
        bm.faces.new([r_last[i], r_last[j], top_pole])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    return finish_mesh_obj(name, mesh, mat, loc=loc, rot=rot, subsurf=subsurf, parent=parent, collection=collection)


def add_sphere_part(
    name: str,
    loc,
    scale,
    mat,
    rot=(0.0, 0.0, 0.0),
    segments: int = 28,
    rings: int = 18,
    subsurf: int = 1,
    parent=None,
    collection=None,
):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=1.0)
    sx, sy, sz = scale
    for v in bm.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
    bm.to_mesh(mesh)
    bm.free()
    return finish_mesh_obj(name, mesh, mat, loc=loc, rot=rot, subsurf=subsurf, parent=parent, collection=collection)


def add_capsule(
    name: str,
    loc,
    radius: float,
    length: float,
    mat,
    rot=(0.0, 0.0, 0.0),
    scale=(1.0, 1.0, 1.0),
    segments: int = 20,
    cap_rings: int = 6,
    subsurf: int = 2,
    parent=None,
    collection=None,
):
    """Smooth rounded capsule centered at origin along local Z (total height = length + 2*radius)."""
    half_l = max(0.001, length * 0.5)
    profile = []
    # Bottom hemisphere
    for i in range(cap_rings):
        t = (i + 0.35) / cap_rings  # avoid 0 radius ring (pole added by add_lathe_body)
        ang = -0.5 * math.pi + t * 0.5 * math.pi
        r = max(0.002, math.cos(ang) * radius)
        z = -half_l + math.sin(ang) * radius
        profile.append((z, r * scale[0], r * scale[1], 0.0))
    # Middle shaft rings
    profile.append((-half_l * 0.4, radius * scale[0], radius * scale[1], 0.0))
    profile.append((+half_l * 0.4, radius * scale[0], radius * scale[1], 0.0))
    # Top hemisphere
    for i in range(cap_rings):
        t = (i + 0.65) / cap_rings
        ang = t * 0.5 * math.pi
        r = max(0.002, math.cos(ang) * radius)
        z = +half_l + math.sin(ang) * radius
        profile.append((z, r * scale[0], r * scale[1], 0.0))
    return add_lathe_body(
        name,
        profile,
        mat,
        segments=segments,
        subsurf=subsurf,
        loc=loc,
        rot=rot,
        parent=parent,
        collection=collection,
    )


def add_superellipsoid(
    name: str,
    loc,
    dim,
    mat,
    p_xy: float = 3.6,
    p_z: float = 3.4,
    taper_top: float = 1.0,
    rot=(0.0, 0.0, 0.0),
    u_seg: int = 32,
    v_seg: int = 18,
    subsurf: int = 2,
    parent=None,
    collection=None,
):
    """
    Ultra-clean parametric superellipsoid (rounded clay pillow-box / trapezoid)!
    100% smooth quad-rings with ZERO wavy bevel ripples or corner pinches!
    """
    def spow(val: float, exp: float) -> float:
        return math.copysign(abs(val) ** exp, val)

    sx, sy, sz = dim[0] * 0.5, dim[1] * 0.5, dim[2] * 0.5
    e1 = 2.0 / max(1.2, p_z)
    e2 = 2.0 / max(1.2, p_xy)

    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm = bmesh.new()

    rings = []
    for iv in range(1, v_seg):
        v = -0.5 * math.pi + math.pi * iv / v_seg
        cv = math.cos(v)
        sv = math.sin(v)
        c_e1 = spow(cv, e1)
        z = sz * spow(sv, e1)
        # Smooth upward width taper for rounded-trapezoid shapes (e.g., Capybara snout & backpack)
        t_up = (sv + 1.0) * 0.5
        taper_x = 1.0 - (1.0 - taper_top) * (t_up ** 1.35)
        taper_y = 1.0 - (1.0 - taper_top) * 0.35 * (t_up ** 1.35)
        ring = []
        for iu in range(u_seg):
            u = 2.0 * math.pi * iu / u_seg
            x = sx * taper_x * c_e1 * spow(math.cos(u), e2)
            y = sy * taper_y * c_e1 * spow(math.sin(u), e2)
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)

    for r_idx in range(len(rings) - 1):
        r0 = rings[r_idx]
        r1 = rings[r_idx + 1]
        for iu in range(u_seg):
            jn = (iu + 1) % u_seg
            bm.faces.new([r0[iu], r0[jn], r1[jn], r1[iu]])

    bot_pole = bm.verts.new((0.0, 0.0, -sz))
    top_pole = bm.verts.new((0.0, 0.0, +sz))
    for iu in range(u_seg):
        jn = (iu + 1) % u_seg
        bm.faces.new([rings[0][jn], rings[0][iu], bot_pole])
        bm.faces.new([rings[-1][iu], rings[-1][jn], top_pole])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return finish_mesh_obj(name, mesh, mat, loc=loc, rot=rot, subsurf=subsurf, parent=parent, collection=collection)


def add_pillow_box(
    name: str,
    loc,
    dim,
    mat,
    bevel_ratio: float = 0.24,
    rot=(0.0, 0.0, 0.0),
    subsurf: int = 2,
    taper_top: float = 1.0,
    parent=None,
    collection=None,
):
    """Smooth organic rounded clay pillow-box via superellipsoid — zero corner ripples!"""
    # Map bevel_ratio (~0.22..0.40) into superellipsoid roundness exponent (p=4.6..2.6)
    p = max(2.4, min(5.2, 5.4 - bevel_ratio * 6.5))
    return add_superellipsoid(
        name,
        loc,
        dim,
        mat,
        p_xy=p,
        p_z=p * 0.94,
        taper_top=taper_top,
        rot=rot,
        subsurf=min(subsurf, 2),
        parent=parent,
        collection=collection,
    )


def add_puffy_star(
    name: str,
    loc,
    outer_r: float,
    inner_r: float,
    depth: float,
    mat,
    rot=(0.0, 0.0, 0.0),
    parent=None,
    collection=None,
):
    """Plump rounded puffy Pop-Mart 5-point star facing -Y."""
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm = bmesh.new()
    pts = []
    for i in range(10):
        ang = math.radians(90.0 + i * 36.0)
        r = outer_r if i % 2 == 0 else inner_r
        pts.append((math.cos(ang) * r, math.sin(ang) * r))

    hd = depth * 0.42
    mid_ring = [bm.verts.new((x, 0.0, z)) for (x, z) in pts]
    front_ring = [bm.verts.new((x * 0.72, -hd, z * 0.72)) for (x, z) in pts]
    back_ring = [bm.verts.new((x * 0.72, +hd, z * 0.72)) for (x, z) in pts]
    front_c = bm.verts.new((0.0, -depth * 0.65, 0.0))
    back_c = bm.verts.new((0.0, +depth * 0.65, 0.0))

    for i in range(10):
        j = (i + 1) % 10
        bm.faces.new([mid_ring[i], mid_ring[j], front_ring[j], front_ring[i]])
        bm.faces.new([front_ring[i], front_ring[j], front_c])
        bm.faces.new([mid_ring[j], mid_ring[i], back_ring[i], back_ring[j]])
        bm.faces.new([back_ring[j], back_ring[i], back_c])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return finish_mesh_obj(name, mesh, mat, loc=loc, rot=rot, subsurf=2, parent=parent, collection=collection)


def add_arc_curve(
    name: str,
    pts,
    radius: float,
    mat,
    parent=None,
    collection=None,
):
    """Smooth rounded clay tube along 3D polyline points (great for happy crescent eyes & straps!)."""
    curve_data = bpy.data.curves.new(name + "_Curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.resolution_u = 16
    curve_data.bevel_depth = radius
    curve_data.bevel_resolution = 6
    curve_data.use_fill_caps = True

    spline = curve_data.splines.new("NURBS")
    spline.points.add(len(pts) - 1)
    for idx, p in enumerate(pts):
        spline.points[idx].co = (p[0], p[1], p[2], 1.0)
    spline.use_endpoint_u = True
    spline.order_u = min(4, len(pts))

    obj = bpy.data.objects.new(name, curve_data)
    obj.data.materials.append(mat)
    if parent is not None:
        obj.parent = parent
    link_obj(obj, collection)
    return obj


# ---------------------------------------------------------------------------
# Reusable Organic Sub-Builders (Glossy Eyes, Webbed Feet, Curved Helmet & Goggles, Toy Blaster)
# ---------------------------------------------------------------------------
def build_glass_bead_eyes(
    prefix: str,
    parent,
    mats,
    eye_x: float = 0.275,
    eye_y: float = -0.455,
    eye_z: float = 1.44,
    eye_rx: float = 0.122,
    eye_ry: float = 0.095,
    eye_rz: float = 0.132,
    toe_out_deg: float = 16.0,
    include_blush: bool = False,
    cheek_x: float = 0.40,
    cheek_y: float = -0.44,
    cheek_z: float = 1.29,
    blush_mat_key: str = "blush_pink",
    collection=None,
):
    """Glossy black glass-bead eyes with twin pure-white emissive catchlights."""
    for side, sx in (("L", -1.0), ("R", 1.0)):
        ex = sx * eye_x
        rot_z = -sx * math.radians(toe_out_deg)
        eye_pivot = make_empty(
            f"{prefix}_EyePivot_{side}",
            loc=(ex, eye_y, eye_z),
            rot=(0.0, 0.0, rot_z),
            parent=parent,
            collection=collection,
        )
        add_sphere_part(
            f"{prefix}_Eye_{side}",
            (0.0, 0.0, 0.0),
            (eye_rx, eye_ry, eye_rz),
            mats["eye_black"],
            segments=32,
            rings=22,
            subsurf=1,
            parent=eye_pivot,
            collection=collection,
        )
        # Twin crisp emissive catchlights hugging the curved glossy dome
        # 一颗干净的右上主高光 + 一颗极小的左下辅助高光（不再叠加环境乱反射）
        catch_specs = [
            ("Big", +0.034 * eye_rx / 0.14, +0.040 * eye_rz / 0.14, 0.030 * eye_rx / 0.14),
            ("Tiny", -0.032 * eye_rx / 0.14, -0.040 * eye_rz / 0.14, 0.011 * eye_rx / 0.14),
        ]
        for cname, dx, dz, cr in catch_specs:
            u = dx / eye_rx
            v = dz / eye_rz
            w = math.sqrt(max(0.06, 1.0 - u * u - v * v))
            cy = -eye_ry * w - 0.002
            add_sphere_part(
                f"{prefix}_Catch_{side}_{cname}",
                (dx, cy, dz),
                (cr, cr * 0.42, cr),
                mats["catchlight"],
                segments=18,
                rings=12,
                subsurf=0,
                parent=eye_pivot,
                collection=collection,
            )

        if include_blush:
            add_sphere_part(
                f"{prefix}_Blush_{side}",
                (sx * cheek_x, cheek_y, cheek_z),
                (0.095, 0.032, 0.068),
                mats[blush_mat_key],
                rot=(0.0, 0.0, -sx * math.radians(26.0)),
                segments=22,
                rings=14,
                subsurf=1,
                parent=parent,
                collection=collection,
            )


def build_plump_webbed_feet(prefix: str, root, foot_mat, x_off: float = 0.27, collection=None):
    """Two plump smooth clay webbed bird feet with 3 cute rounded toes sitting cleanly on z=0.0."""
    for side, sx in (("L", -1.0), ("R", 1.0)):
        fp = make_empty(
            f"{prefix}_Foot_{side}",
            loc=(sx * x_off, -0.04, 0.0),
            rot=(0.0, 0.0, -sx * math.radians(8.0)),
            parent=root,
            collection=collection,
        )
        # Soft ankle nub connecting into plump bottom belly
        add_capsule(
            f"{prefix}_Ankle_{side}",
            (0.0, +0.02, 0.14),
            radius=0.10,
            length=0.12,
            mat=foot_mat,
            subsurf=2,
            parent=fp,
            collection=collection,
        )
        # Main rounded foot cushion (bottom touches z=0.0)
        add_sphere_part(
            f"{prefix}_FootPad_{side}",
            (0.0, -0.07, 0.068),
            (0.18, 0.19, 0.070),
            foot_mat,
            subsurf=2,
            parent=fp,
            collection=collection,
        )
        # 3 plump rounded webbed toes fanned forward
        for t_idx, (tx, ty, ang_deg, r_toe) in enumerate([
            (-0.115, -0.20, +24.0, 0.064),
            (0.000, -0.23, 0.0, 0.068),
            (+0.115, -0.20, -24.0, 0.064),
        ]):
            add_sphere_part(
                f"{prefix}_Toe_{side}_{t_idx}",
                (tx, ty, 0.056),
                (r_toe * 0.92, r_toe * 1.45, 0.058),
                foot_mat,
                rot=(0.0, 0.0, math.radians(ang_deg)),
                subsurf=2,
                parent=fp,
                collection=collection,
            )


def build_curved_dome_helmet(
    prefix: str,
    parent,
    helmet_mat,
    center_z: float = 1.48,
    rx: float = 0.59,
    ry: float = 0.57,
    rz: float = 0.55,
    brow_z_rel: float = 0.16,
    ear_drop_z_rel: float = -0.10,
    back_drop_z_rel: float = -0.18,
    thickness: float = 0.065,
    collection=None,
):
    """
    Smooth organic tactical dome helmet sculpted as a curved quad-mesh shell + SOLIDIFY + SUBSURF L3.
    Cleanly exposes the eyes in front while sweeping down into cute rounded temple/ear guards on the sides!
    """
    mesh = bpy.data.meshes.new(f"{prefix}_HelmetDome_Mesh")
    bm = bmesh.new()

    n_u = 36
    n_v = 10
    rings = []

    for iv in range(n_v):
        t = iv / (n_v - 1)  # 0 = bottom rim edge, 1 = near crown top
        ring = []
        for iu in range(n_u):
            # theta = 0 is FRONT (-Y), pi/2 is RIGHT (+X), pi is BACK (+Y), 3pi/2 is LEFT (-X)
            theta = 2.0 * math.pi * iu / n_u
            sin_t = math.sin(theta)
            cos_t = math.cos(theta)  # +1 at front, -1 at back, 0 at sides

            # Compute lower rim elevation depending on angle around head:
            # High arch in front (exposes eyes!), dipping at temples/ears, dipping nicely at back!
            front_mask = max(0.0, cos_t) ** 2.0
            back_mask = max(0.0, -cos_t) ** 1.6
            side_mask = (sin_t * sin_t) ** 1.3
            z_rim = (
                brow_z_rel * front_mask
                + ear_drop_z_rel * side_mask
                + back_drop_z_rel * back_mask
            ) / max(1e-4, front_mask + side_mask + back_mask)

            # Slight flare outward right at the lower rim for classic matte tactical helmet silhouette
            rim_flare = 1.0 + 0.055 * ((1.0 - t) ** 2.4) * (0.45 + 0.55 * side_mask)

            # Interpolate spherical latitude from rim angle up to crown pole
            phi_min = math.asin(max(-0.85, min(0.85, z_rim / rz)))
            phi_max = math.radians(84.0)
            phi = phi_min + t * (phi_max - phi_min)

            c_phi = math.cos(phi)
            s_phi = math.sin(phi)
            x = sin_t * c_phi * rx * rim_flare
            y = -cos_t * c_phi * ry * rim_flare
            z = center_z + s_phi * rz
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)

    for iv in range(n_v - 1):
        for iu in range(n_u):
            jn = (iu + 1) % n_u
            bm.faces.new([rings[iv][iu], rings[iv][jn], rings[iv + 1][jn], rings[iv + 1][iu]])

    # Close crown top cleanly
    top_pole = bm.verts.new((0.0, 0.0, center_z + rz * 1.005))
    top_ring = rings[-1]
    for iu in range(n_u):
        jn = (iu + 1) % n_u
        bm.faces.new([top_ring[iu], top_ring[jn], top_pole])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = finish_mesh_obj(
        f"{prefix}_HelmetDome",
        mesh,
        helmet_mat,
        subsurf=0,
        parent=parent,
        collection=collection,
    )
    sol = obj.modifiers.new(name="Solidify", type="SOLIDIFY")
    sol.thickness = thickness
    sol.offset = 0.85
    sol.use_rim = True
    add_subsurf(obj, 3)
    return obj


def build_curved_visor_goggles(
    prefix: str,
    parent,
    frame_mat,
    lens_mat,
    back_mat,
    strap_mat,
    loc=(0.0, 0.0, 1.84),
    arc_radius_x: float = 0.56,
    arc_radius_y: float = 0.56,
    half_angle_deg: float = 48.0,
    visor_height: float = 0.30,
    include_strap: bool = True,
    strap_rx: float = 0.63,
    strap_ry: float = 0.61,
    tilt_x_deg: float = -16.0,
    collection=None,
):
    """
    Wide curved single-piece Pop-Mart tactical ski/pilot goggle visor matching the Duck reference!
    Features a smooth arched top, cute gentle nose-bridge dip at the bottom center, chunky matte
    rubber bezel frame, glossy curved ice-blue visor lens, and wrap-around matte strap.
    """
    g_root = make_empty(
        f"{prefix}_VisorRoot",
        loc=loc,
        rot=(math.radians(tilt_x_deg), 0.0, 0.0),
        parent=parent,
        collection=collection,
    )

    def make_curved_visor_panel(panel_name, mat, r_offset, h_scale, ang_scale, thickness, is_frame=False):
        mesh = bpy.data.meshes.new(panel_name + "_Mesh")
        bm = bmesh.new()
        nu = 24
        nv = 8
        rx = arc_radius_x + r_offset
        ry = arc_radius_y + r_offset
        half_ang = math.radians(half_angle_deg * ang_scale)
        hh = visor_height * 0.5 * h_scale

        grid = []
        for iv in range(nv):
            v = iv / (nv - 1)  # 0 = bottom, 1 = top
            row = []
            for iu in range(nu):
                u = (iu / (nu - 1)) * 2.0 - 1.0  # -1 = left, +1 = right
                theta = u * half_ang

                # Smooth rounded corner envelope & cute nose-bridge dip at bottom center!
                corner_taper = math.sqrt(max(0.18, 1.0 - (u ** 4) * 0.72))
                top_z = +hh * (0.88 + 0.16 * (1.0 - u * u)) * corner_taper
                nose_dip = 0.28 * hh * math.exp(-((u * 3.1) ** 2))
                bot_z = (-hh * 0.92 + nose_dip) * corner_taper

                z = bot_z + v * (top_z - bot_z)
                # Gentle vertical dome curvature so visor looks sleek & 3D
                dome_bulge = 0.045 * (1.0 - (2.0 * v - 1.0) ** 2)
                x = math.sin(theta) * (rx + dome_bulge)
                y = -math.cos(theta) * (ry + dome_bulge)
                row.append(bm.verts.new((x, y, z)))
            grid.append(row)

        for iv in range(nv - 1):
            for iu in range(nu - 1):
                if is_frame:
                    # Leave hollow inner cutout for the glossy visor lens!
                    if 1 <= iv <= nv - 3 and 2 <= iu <= nu - 4:
                        continue
                bm.faces.new([grid[iv][iu], grid[iv][iu + 1], grid[iv + 1][iu + 1], grid[iv + 1][iu]])

        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()

        obj = finish_mesh_obj(panel_name, mesh, mat, subsurf=0, parent=g_root, collection=collection)
        sol = obj.modifiers.new(name="Solidify", type="SOLIDIFY")
        sol.thickness = thickness
        sol.offset = 0.0
        sol.use_rim = True
        add_subsurf(obj, 3)
        return obj

    # 1. Chunky smooth matte bezel frame around the perimeter
    make_curved_visor_panel(
        f"{prefix}_Frame",
        frame_mat,
        r_offset=0.075,
        h_scale=1.18,
        ang_scale=1.08,
        thickness=0.095,
        is_frame=True,
    )
    # 2. Inner slate-ice backing behind lens (gives deep glossy tint!)
    make_curved_visor_panel(
        f"{prefix}_LensBack",
        back_mat,
        r_offset=0.032,
        h_scale=0.92,
        ang_scale=0.92,
        thickness=0.025,
        is_frame=False,
    )
    # 3. Glossy curved ice-blue visor lens
    make_curved_visor_panel(
        f"{prefix}_Lens",
        lens_mat,
        r_offset=0.068,
        h_scale=0.94,
        ang_scale=0.94,
        thickness=0.035,
        is_frame=False,
    )

    # 4. Wrap-around matte rubber strap hugging the helmet
    if include_strap:
        mesh = bpy.data.meshes.new(f"{prefix}_Strap_Mesh")
        bm = bmesh.new()
        n_seg = 40
        band_h = 0.105
        ring_bot = []
        ring_top = []
        for i in range(n_seg):
            theta = 2.0 * math.pi * i / n_seg
            # Slightly widen at back so it cleanly wraps helmet shell
            x = math.sin(theta) * strap_rx
            y = -math.cos(theta) * strap_ry
            ring_bot.append(bm.verts.new((x, y, -band_h * 0.5)))
            ring_top.append(bm.verts.new((x, y, +band_h * 0.5)))
        for i in range(n_seg):
            j = (i + 1) % n_seg
            bm.faces.new([ring_bot[i], ring_bot[j], ring_top[j], ring_top[i]])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()

        strap_obj = finish_mesh_obj(
            f"{prefix}_Strap",
            mesh,
            strap_mat,
            loc=(0.0, 0.0, -0.02),
            subsurf=0,
            parent=g_root,
            collection=collection,
        )
        sol = strap_obj.modifiers.new(name="Solidify", type="SOLIDIFY")
        sol.thickness = 0.035
        sol.offset = 0.6
        add_subsurf(strap_obj, 2)

    return g_root


def build_toy_foam_blaster(prefix: str, parent, mats, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0, collection=None):
    """
    Child-friendly, super-cute rounded Pop-Mart toy foam/water blaster!
    Bright sky-blue + tangerine-orange + cream-white + translucent cyan bubble dome.
    Points toward -Y in local space.
    """
    b_root = make_empty(f"{prefix}_Blaster", loc=loc, rot=rot, parent=parent, collection=collection)
    b_root.scale = Vector((scale, scale, scale))

    # Main rounded sky-blue body
    add_pillow_box(
        f"{prefix}_Body",
        (0.0, -0.05, 0.0),
        (0.18, 0.48, 0.20),
        mats["blaster_blue"],
        bevel_ratio=0.30,
        subsurf=3,
        parent=b_root,
        collection=collection,
    )
    # Chunky cream-white side plates
    for side, sx in (("L", -1.0), ("R", 1.0)):
        add_pillow_box(
            f"{prefix}_SidePlate_{side}",
            (sx * 0.088, -0.02, 0.0),
            (0.04, 0.28, 0.13),
            mats["blaster_cream"],
            bevel_ratio=0.32,
            subsurf=2,
            parent=b_root,
            collection=collection,
        )
    # Bright tangerine rounded barrel extending forward (-Y)
    add_capsule(
        f"{prefix}_Barrel",
        (0.0, -0.34, 0.02),
        radius=0.068,
        length=0.22,
        mat=mats["blaster_orange"],
        rot=(math.radians(90.0), 0.0, 0.0),
        subsurf=2,
        parent=b_root,
        collection=collection,
    )
    # Wide flared cartoon toy nozzle tip (tangerine + cream collar)
    add_capsule(
        f"{prefix}_NozzleCollar",
        (0.0, -0.42, 0.02),
        radius=0.082,
        length=0.04,
        mat=mats["blaster_cream"],
        rot=(math.radians(90.0), 0.0, 0.0),
        subsurf=2,
        parent=b_root,
        collection=collection,
    )
    add_capsule(
        f"{prefix}_NozzleTip",
        (0.0, -0.49, 0.02),
        radius=0.092,
        length=0.05,
        mat=mats["blaster_orange"],
        rot=(math.radians(90.0), 0.0, 0.0),
        subsurf=2,
        parent=b_root,
        collection=collection,
    )
    # Cute glossy translucent sky-blue bubble water tank on top!
    add_sphere_part(
        f"{prefix}_BubbleTank",
        (0.0, -0.02, 0.155),
        (0.095, 0.135, 0.095),
        mats["blaster_tank"],
        subsurf=2,
        parent=b_root,
        collection=collection,
    )
    # Tangerine tank cap
    add_sphere_part(
        f"{prefix}_TankCap",
        (0.0, -0.02, 0.245),
        (0.046, 0.046, 0.028),
        mats["blaster_orange"],
        subsurf=1,
        parent=b_root,
        collection=collection,
    )
    # Chunky angled tangerine grip handle
    add_capsule(
        f"{prefix}_Grip",
        (0.0, +0.10, -0.15),
        radius=0.058,
        length=0.16,
        mat=mats["blaster_orange"],
        rot=(math.radians(-18.0), 0.0, 0.0),
        subsurf=2,
        parent=b_root,
        collection=collection,
    )
    # Rounded rear stock bumper
    add_sphere_part(
        f"{prefix}_RearCap",
        (0.0, +0.20, 0.01),
        (0.088, 0.075, 0.095),
        mats["blaster_cream"],
        subsurf=2,
        parent=b_root,
        collection=collection,
    )
    return b_root


# ---------------------------------------------------------------------------
# HERO 1: Matte Plump Tactical Duck (matching reference media_1796910582812_02e7fea5.jpg)
# ---------------------------------------------------------------------------
def build_pop_duck(mats, collection=None):
    name = "PopDuck"
    root = make_empty(f"{name}_Root", collection=collection)
    parts = {"root": root}

    # 1. Plump Webbed Orange Feet (sitting cleanly at z=0.0)
    build_plump_webbed_feet(name, root, mats["duck_foot"], x_off=0.255, collection=collection)

    # 2. Seamless Plump Sunny-Yellow Teardrop Egg-Bean Body (z=0.14 to z=1.94)
    body_pivot = make_empty(f"{name}_BodyPivot", loc=(0.0, 0.0, 0.14), parent=root, collection=collection)
    parts["body"] = body_pivot

    duck_profile = [
        (0.00, 0.16, 0.15, 0.00),
        (0.08, 0.44, 0.41, 0.00),
        (0.24, 0.62, 0.57, 0.00),
        (0.46, 0.67, 0.61, 0.00),
        (0.72, 0.62, 0.56, 0.00),
        (0.96, 0.55, 0.51, 0.00),
        (1.22, 0.53, 0.50, 0.00),
        (1.46, 0.52, 0.49, 0.00),
        (1.66, 0.44, 0.42, 0.00),
        (1.78, 0.24, 0.23, 0.00),
    ]
    add_lathe_body(
        f"{name}_Body",
        duck_profile,
        mats["duck_yellow"],
        segments=36,
        subsurf=3,
        parent=body_pivot,
        collection=collection,
    )

    # 3. Snug Matte Charcoal Tactical Chest Vest hugging the plump lower torso
    # Build vest as a smooth curved wrap-around shell matching the duck belly profile!
    vest_mesh = bpy.data.meshes.new(f"{name}_VestShell_Mesh")
    bm = bmesh.new()
    nu = 36
    nv = 9
    v_rings = []
    # Profile slices matching z_rel = 0.22 to 0.90 of body_pivot
    vest_z_samples = [
        (0.22, 0.64, 0.59),
        (0.32, 0.685, 0.625),
        (0.44, 0.70, 0.64),
        (0.56, 0.685, 0.625),
        (0.68, 0.655, 0.60),
        (0.80, 0.615, 0.565),
        (0.90, 0.585, 0.535),
    ]
    for iz, (zv, rxv, ryv) in enumerate(vest_z_samples):
        row = []
        for iu in range(nu):
            theta = 2.0 * math.pi * iu / nu  # 0 = front (-Y)
            sin_t = math.sin(theta)
            cos_t = math.cos(theta)
            # U-shaped scoop neckline in the front upper rings!
            front_u = max(0.0, cos_t) ** 1.8
            scoop = 0.14 * front_u * (iz / (len(vest_z_samples) - 1)) ** 1.6
            # Also slightly lower armhole dip on exact sides (|sin_t| near 1)
            arm_dip = 0.08 * (abs(sin_t) ** 3.5) * (iz / (len(vest_z_samples) - 1)) ** 1.4
            z_cur = zv - scoop - arm_dip
            x = sin_t * rxv
            y = -cos_t * ryv
            row.append(bm.verts.new((x, y, z_cur)))
        v_rings.append(row)

    for iz in range(len(v_rings) - 1):
        for iu in range(nu):
            jn = (iu + 1) % nu
            bm.faces.new([v_rings[iz][iu], v_rings[iz][jn], v_rings[iz + 1][jn], v_rings[iz + 1][iu]])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(vest_mesh)
    bm.free()
    vest_obj = finish_mesh_obj(
        f"{name}_VestShell",
        vest_mesh,
        mats["vest_charcoal"],
        subsurf=0,
        parent=body_pivot,
        collection=collection,
    )
    v_sol = vest_obj.modifiers.new(name="Solidify", type="SOLIDIFY")
    v_sol.thickness = 0.048
    v_sol.offset = 0.8
    add_subsurf(vest_obj, 3)

    # Vest shoulder straps + chunky buckles hugging cleanly over upper chest
    for side, sx in (("L", -1.0), ("R", 1.0)):
        strap_pts = [
            (sx * 0.34, -0.575, 0.78),
            (sx * 0.44, -0.455, 0.91),
            (sx * 0.555, -0.14, 0.98),
            (sx * 0.545, +0.20, 0.95),
            (sx * 0.34, +0.56, 0.80),
        ]
        add_arc_curve(
            f"{name}_VestStrap_{side}",
            strap_pts,
            radius=0.044,
            mat=mats["vest_trim"],
            parent=body_pivot,
            collection=collection,
        )
        # Front strap buckle block sitting neatly on the strap
        add_pillow_box(
            f"{name}_VestBuckle_{side}",
            (sx * 0.385, -0.545, 0.84),
            (0.11, 0.055, 0.125),
            mats["vest_trim"],
            bevel_ratio=0.22,
            rot=(math.radians(18.0), math.radians(-sx * 20.0), math.radians(-sx * 28.0)),
            subsurf=2,
            parent=body_pivot,
            collection=collection,
        )

    # Slate-teal Velcro chest badge strip (exact detail from reference!)
    add_pillow_box(
        f"{name}_ChestPatch",
        (0.0, -0.632, 0.675),
        (0.42, 0.045, 0.105),
        mats["vest_patch"],
        bevel_ratio=0.24,
        rot=(math.radians(8.0), 0.0, 0.0),
        subsurf=2,
        parent=body_pivot,
        collection=collection,
    )

    # Two chunky rounded matte-charcoal front tactical pouches
    # Left pouch (viewer's left, -X): smooth pillow pouch with rounded flap & subtle vertical ribs
    pouch_l = make_empty(
        f"{name}_PouchL",
        loc=(-0.215, -0.66, 0.44),
        rot=(math.radians(-4.0), 0.0, math.radians(+16.0)),
        parent=body_pivot,
        collection=collection,
    )
    add_pillow_box(
        f"{name}_PouchL_Body",
        (0.0, 0.0, 0.0),
        (0.32, 0.19, 0.31),
        mats["vest_trim"],
        bevel_ratio=0.24,
        subsurf=3,
        parent=pouch_l,
        collection=collection,
    )
    add_pillow_box(
        f"{name}_PouchL_Flap",
        (0.0, -0.025, 0.065),
        (0.31, 0.16, 0.18),
        mats["vest_charcoal"],
        bevel_ratio=0.25,
        subsurf=3,
        parent=pouch_l,
        collection=collection,
    )
    for rx_rib in (-0.08, 0.0, +0.08):
        add_capsule(
            f"{name}_PouchL_Rib_{rx_rib:.2f}",
            (rx_rib, -0.105, -0.02),
            radius=0.015,
            length=0.20,
            mat=mats["vest_trim"],
            subsurf=1,
            parent=pouch_l,
            collection=collection,
        )

    # Right pouch (viewer's right, +X): plump rounded pouch with twin vertical buckle straps
    pouch_r = make_empty(
        f"{name}_PouchR",
        loc=(+0.215, -0.66, 0.44),
        rot=(math.radians(-4.0), 0.0, math.radians(-16.0)),
        parent=body_pivot,
        collection=collection,
    )
    add_pillow_box(
        f"{name}_PouchR_Body",
        (0.0, 0.0, 0.0),
        (0.32, 0.19, 0.31),
        mats["vest_trim"],
        bevel_ratio=0.24,
        subsurf=3,
        parent=pouch_r,
        collection=collection,
    )
    add_pillow_box(
        f"{name}_PouchR_Flap",
        (0.0, -0.022, 0.085),
        (0.325, 0.18, 0.14),
        mats["vest_charcoal"],
        bevel_ratio=0.26,
        subsurf=3,
        parent=pouch_r,
        collection=collection,
    )
    for sx_st in (-0.075, +0.075):
        add_pillow_box(
            f"{name}_PouchR_Strap_{sx_st:.2f}",
            (sx_st, -0.102, 0.005),
            (0.048, 0.04, 0.24),
            mats["strap_dark"],
            bevel_ratio=0.28,
            subsurf=2,
            parent=pouch_r,
            collection=collection,
        )

    # Small matte tactical backpack tucked on Duck's upper back
    add_pillow_box(
        f"{name}_BackPack",
        (0.0, +0.62, 0.64),
        (0.56, 0.22, 0.50),
        mats["vest_charcoal"],
        bevel_ratio=0.26,
        subsurf=3,
        parent=body_pivot,
        collection=collection,
    )

    # 4. Plump Stubby Yellow Wings with 3 Soft Scalloped Feather-Finger Tips!
    wing_l = make_empty(f"{name}_WingL_Pivot", loc=(-0.60, -0.02, 0.72), parent=body_pivot, collection=collection)
    wing_r = make_empty(f"{name}_WingR_Pivot", loc=(+0.60, -0.02, 0.72), parent=body_pivot, collection=collection)
    parts["wing_l"] = wing_l  # viewer's left (-X)
    parts["wing_r"] = wing_r  # viewer's right (+X)

    for side, sx, wp in (("L", -1.0, wing_l), ("R", +1.0, wing_r)):
        # Plump paddle wing body
        add_sphere_part(
            f"{name}_WingMain_{side}",
            (sx * 0.18, -0.02, -0.10),
            (0.24, 0.125, 0.165),
            mats["duck_yellow"],
            rot=(0.0, sx * math.radians(34.0), 0.0),
            subsurf=2,
            parent=wp,
            collection=collection,
        )
        # 3 adorable rounded feather-finger tips scalloped along outer edge
        for f_idx, (fx, fz, fr) in enumerate([
            (0.32, -0.14, 0.068),
            (0.34, -0.21, 0.072),
            (0.28, -0.25, 0.064),
        ]):
            add_sphere_part(
                f"{name}_WingTip_{side}_{f_idx}",
                (sx * fx, -0.02, fz),
                (fr * 1.15, fr * 0.92, fr),
                mats["duck_yellow"],
                subsurf=2,
                parent=wp,
                collection=collection,
            )

    # 5. Expressive Face Pivot (moves subtly with head tilt while staying seamless on body!)
    face_pivot = make_empty(f"{name}_FacePivot", loc=(0.0, 0.0, 1.24), parent=body_pivot, collection=collection)
    parts["head"] = face_pivot

    # Giant Glossy Jet-Black Glass-Bead Eyes + Twin White Catchlights
    build_glass_bead_eyes(
        name,
        face_pivot,
        mats,
        eye_x=0.285,
        eye_y=-0.435,
        eye_z=0.10,
        eye_rx=0.118,
        eye_ry=0.095,
        eye_rz=0.130,
        toe_out_deg=22.0,
        include_blush=False,
        collection=collection,
    )

    # Iconic 2 Shimmering Sky-Blue Teardrops under viewer's LEFT eye (-X side, matching reference!)
    tear_group = make_empty(f"{name}_TearGroup", loc=(0.0, 0.0, 0.0), parent=face_pivot, collection=collection)
    parts["teardrops"] = tear_group
    add_sphere_part(
        f"{name}_Tear_Big",
        (-0.368, -0.455, -0.005),
        (0.056, 0.036, 0.044),
        mats["teardrop"],
        rot=(0.0, math.radians(-22.0), math.radians(28.0)),
        subsurf=2,
        parent=tear_group,
        collection=collection,
    )
    add_sphere_part(
        f"{name}_Tear_Tiny",
        (-0.422, -0.420, -0.082),
        (0.024, 0.020, 0.026),
        mats["teardrop"],
        rot=(0.0, math.radians(-16.0), math.radians(32.0)),
        subsurf=2,
        parent=tear_group,
        collection=collection,
    )

    # Sculpted Full Pouty Orange Duck Bill (Upper cupid-bow curved lip + plump lower lip!)
    bill_root = make_empty(f"{name}_BillRoot", loc=(0.0, -0.49, -0.01), parent=face_pivot, collection=collection)
    # Upper pouty lip — wide, softly arched center peak, gently pinched corners
    upper_lip_pts = [
        (-0.195, +0.025, -0.008),
        (-0.105, -0.055, +0.015),
        (0.000, -0.082, +0.042),
        (+0.105, -0.055, +0.015),
        (+0.195, +0.025, -0.008),
    ]
    add_arc_curve(f"{name}_BillUpper", upper_lip_pts, radius=0.052, mat=mats["duck_bill"], parent=bill_root, collection=collection)
    # Soft central upper mound for plump sculpted fullness
    add_sphere_part(
        f"{name}_BillUpperPad",
        (0.0, -0.035, +0.032),
        (0.145, 0.078, 0.058),
        mats["duck_bill"],
        subsurf=2,
        parent=bill_root,
        collection=collection,
    )
    # Lower fuller pouty lip tucked underneath
    lower_lip_pts = [
        (-0.160, +0.020, -0.026),
        (-0.082, -0.048, -0.052),
        (0.000, -0.068, -0.060),
        (+0.082, -0.048, -0.052),
        (+0.160, +0.020, -0.026),
    ]
    add_arc_curve(f"{name}_BillLower", lower_lip_pts, radius=0.046, mat=mats["duck_bill"], parent=bill_root, collection=collection)
    # Clean dark recessed mouth-crease line between upper & lower lips
    mouth_line_pts = [
        (-0.155, +0.005, -0.018),
        (-0.075, -0.078, -0.016),
        (0.000, -0.095, -0.010),
        (+0.075, -0.078, -0.016),
        (+0.155, +0.005, -0.018),
    ]
    add_arc_curve(f"{name}_BillCrease", mouth_line_pts, radius=0.010, mat=mats["duck_bill_line"], parent=bill_root, collection=collection)

    # 6. Snug Matte Charcoal Tactical Dome Helmet + Wide Curved Ice-Blue Goggle Visor!
    build_curved_dome_helmet(
        name,
        face_pivot,
        mats["helmet_charcoal"],
        center_z=0.14,
        rx=0.565,
        ry=0.545,
        rz=0.54,
        brow_z_rel=0.165,      # z_local = 0.305 -> cleanly ABOVE eye top (0.230)!
        ear_drop_z_rel=-0.06,  # cute rounded temple guards on left & right!
        back_drop_z_rel=-0.16,
        thickness=0.058,
        collection=collection,
    )
    build_curved_visor_goggles(
        name,
        face_pivot,
        frame_mat=mats["goggle_frame"],
        lens_mat=mats["visor_ice"],
        back_mat=mats["visor_back"],
        strap_mat=mats["strap_dark"],
        loc=(0.0, -0.01, 0.46),
        arc_radius_x=0.52,
        arc_radius_y=0.51,
        half_angle_deg=48.0,
        visor_height=0.285,
        include_strap=True,
        strap_rx=0.555,
        strap_ry=0.545,
        tilt_x_deg=-22.0,
        collection=collection,
    )

    # 7. Colorful Rounded Toy Foam/Water Blaster (slung diagonally behind right shoulder in showcase; held 3/4 right in aim!)
    blaster_back = build_toy_foam_blaster(
        f"{name}_BlasterBack",
        body_pivot,
        mats,
        loc=(+0.47, +0.34, 1.38),
        rot=(math.radians(78.0), math.radians(-22.0), math.radians(-18.0)),
        scale=1.12,
        collection=collection,
    )
    blaster_hand = build_toy_foam_blaster(
        f"{name}_BlasterHand",
        wing_r,
        mats,
        loc=(+0.34, -0.18, -0.08),
        rot=(math.radians(-6.0), math.radians(-4.0), math.radians(+34.0)),
        scale=1.14,
        collection=collection,
    )
    parts["blaster_back"] = blaster_back
    parts["blaster_hand"] = blaster_hand

    # 8. Cheer Floating Puffy Golden Stars (hidden unless cheer pose!)
    stars_root = make_empty(f"{name}_CheerStars", loc=(0.0, 0.0, 2.26), parent=root, collection=collection)
    parts["cheer_stars"] = stars_root
    for s_idx, (sx, sy, sz, sr, rdeg) in enumerate([
        (-0.52, -0.10, +0.06, 0.14, +14.0),
        (0.00, -0.14, +0.26, 0.17, 0.0),
        (+0.52, -0.10, +0.06, 0.14, -14.0),
    ]):
        add_puffy_star(
            f"{name}_Star_{s_idx}",
            (sx, sy, sz),
            outer_r=sr,
            inner_r=sr * 0.48,
            depth=0.075,
            mat=mats["star_gold"],
            rot=(0.0, math.radians(rdeg), 0.0),
            parent=stars_root,
            collection=collection,
        )

    return parts


def set_hierarchy_visible(root_obj, visible: bool):
    root_obj.hide_render = not visible
    root_obj.hide_viewport = not visible
    for child in root_obj.children_recursive:
        child.hide_render = not visible
        child.hide_viewport = not visible


def set_duck_pose(duck_parts, mode: str):
    root = duck_parts["root"]
    body = duck_parts["body"]
    head = duck_parts["head"]
    wing_l = duck_parts["wing_l"]
    wing_r = duck_parts["wing_r"]
    blaster_back = duck_parts["blaster_back"]
    blaster_hand = duck_parts["blaster_hand"]
    stars = duck_parts["cheer_stars"]

    # Reset
    body.rotation_euler = Euler((0.0, 0.0, 0.0), "XYZ")
    head.rotation_euler = Euler((0.0, 0.0, 0.0), "XYZ")

    if mode == "showcase":
        # 略微向右前方持枪展示，完全避开右侧卡皮巴拉的手臂
        root.rotation_euler = Euler((0.0, 0.0, math.radians(+6.0)), "XYZ")
        wing_l.rotation_euler = Euler((0.0, math.radians(-8.0), 0.0), "XYZ")
        wing_r.rotation_euler = Euler((math.radians(-10.0), math.radians(-12.0), math.radians(-42.0)), "XYZ")
        set_hierarchy_visible(blaster_back, False)
        set_hierarchy_visible(blaster_hand, True)
        set_hierarchy_visible(stars, False)
    elif mode == "aim":
        # Facing ~26 deg toward viewer's right, aiming colorful rounded toy blaster clearly in 3/4 profile!
        root.rotation_euler = Euler((0.0, 0.0, math.radians(+26.0)), "XYZ")
        body.rotation_euler = Euler((math.radians(-2.0), 0.0, 0.0), "XYZ")
        wing_l.rotation_euler = Euler((math.radians(-8.0), math.radians(-12.0), 0.0), "XYZ")
        wing_r.rotation_euler = Euler((math.radians(-8.0), math.radians(-18.0), math.radians(+10.0)), "XYZ")
        set_hierarchy_visible(blaster_back, False)
        set_hierarchy_visible(blaster_hand, True)
        set_hierarchy_visible(stars, False)
    elif mode == "cheer":
        # Right-hand rule around +Y: +rot raises wing_l (-X) UP; -rot raises wing_r (+X) UP!
        root.rotation_euler = Euler((0.0, 0.0, math.radians(+5.0)), "XYZ")
        body.rotation_euler = Euler((math.radians(+3.0), 0.0, 0.0), "XYZ")
        wing_l.rotation_euler = Euler((math.radians(-10.0), math.radians(+68.0), 0.0), "XYZ")
        wing_r.rotation_euler = Euler((math.radians(-10.0), math.radians(-68.0), 0.0), "XYZ")
        set_hierarchy_visible(blaster_back, False)
        set_hierarchy_visible(blaster_hand, False)
        set_hierarchy_visible(stars, True)
    elif mode == "oops":
        root.rotation_euler = Euler((0.0, 0.0, math.radians(-8.0)), "XYZ")
        body.rotation_euler = Euler((math.radians(+3.0), math.radians(+9.0), 0.0), "XYZ")
        wing_l.rotation_euler = Euler((math.radians(-16.0), math.radians(+64.0), math.radians(-12.0)), "XYZ")
        wing_r.rotation_euler = Euler((0.0, math.radians(+10.0), 0.0), "XYZ")
        set_hierarchy_visible(blaster_back, True)
        set_hierarchy_visible(blaster_hand, False)
        set_hierarchy_visible(stars, False)


# ---------------------------------------------------------------------------
# HERO 2 (NEW!): Matte Caramel Capybara (matching 3-view reference media_1796911132286_9b21ac95.jpg!)
# ---------------------------------------------------------------------------
def build_pop_capybara(mats, collection=None):
    name = "PopCapybara"
    root = make_empty(f"{name}_Root", collection=collection)
    parts = {"root": root}

    # 1. Plump Dark-Cocoa Semi-Dome Feet sitting cleanly on z=0.0 with 2 subtle toe creases!
    for side, sx in (("L", -1.0), ("R", +1.0)):
        fp = make_empty(
            f"{name}_Foot_{side}",
            loc=(sx * 0.365, -0.10, 0.0),
            rot=(0.0, 0.0, -sx * math.radians(10.0)),
            parent=root,
            collection=collection,
        )
        # Flattened plump semi-dome foot
        foot_profile = [
            (0.005, 0.145, 0.180, -0.02),
            (0.032, 0.195, 0.235, -0.02),
            (0.088, 0.190, 0.228, -0.02),
            (0.145, 0.145, 0.175, -0.01),
            (0.178, 0.068, 0.082, 0.00),
        ]
        add_lathe_body(
            f"{name}_FootDome_{side}",
            foot_profile,
            mats["capy_cocoa"],
            segments=28,
            subsurf=3,
            parent=fp,
            collection=collection,
        )
        # Two crisp dark toe-divider creases on front of each foot
        for tx in (-0.052, +0.052):
            add_arc_curve(
                f"{name}_ToeLine_{side}_{tx:.2f}",
                [
                    (tx, -0.242, 0.022),
                    (tx, -0.246, 0.072),
                    (tx, -0.220, 0.122),
                ],
                radius=0.009,
                mat=mats["capy_dark"],
                parent=fp,
                collection=collection,
            )

    # 2. Iconic Chubby Peanut / Pear Caramel-Clay Body (SUBSURF L3, exact 3-view silhouette!)
    body_pivot = make_empty(f"{name}_BodyPivot", loc=(0.0, 0.0, 0.07), parent=root, collection=collection)
    parts["body"] = body_pivot

    capy_profile = [
        (0.00, 0.24, 0.22, +0.02),
        (0.08, 0.50, 0.47, +0.02),
        (0.24, 0.65, 0.61, +0.01),
        (0.46, 0.675, 0.64, +0.00),  # fullest plump lower pear belly
        (0.68, 0.60, 0.585, +0.01),  # subtle gentle peanut waist pinch
        (0.84, 0.59, 0.575, +0.01),  # waist center
        (1.04, 0.675, 0.61, +0.00),  # widening into chubby cheeks
        (1.22, 0.690, 0.605, +0.01), # chubbiest cheek bulge
        (1.42, 0.605, 0.565, +0.03), # upper temples tapering gently
        (1.60, 0.455, 0.450, +0.07), # gently sloped forehead (matches side view!)
        (1.73, 0.240, 0.245, +0.10), # smooth rounded crown
        (1.78, 0.095, 0.095, +0.11),
    ]
    add_lathe_body(
        f"{name}_Body",
        capy_profile,
        mats["capy_caramel"],
        segments=36,
        subsurf=3,
        parent=body_pivot,
        collection=collection,
    )

    # 3. 3 Tiny Cute Caramel Crown Hair Tufts (center tallest, side two fanned outward!)
    tufts_root = make_empty(f"{name}_CrownTufts", loc=(0.0, +0.07, 1.77), parent=body_pivot, collection=collection)
    parts["tufts"] = tufts_root
    for t_idx, (tx, ty, tz, r_t, l_t, rot_y) in enumerate([
        (-0.078, +0.00, -0.010, 0.032, 0.080, -24.0),
        (0.000, -0.01, +0.012, 0.038, 0.115, 0.0),
        (+0.078, +0.00, -0.010, 0.032, 0.080, +24.0),
    ]):
        add_capsule(
            f"{name}_Tuft_{t_idx}",
            (tx, ty, tz),
            radius=r_t,
            length=l_t,
            mat=mats["capy_caramel"],
            rot=(math.radians(-6.0), math.radians(rot_y), 0.0),
            subsurf=2,
            parent=tufts_root,
            collection=collection,
        )

    # 4. Two Small Plump Dark-Cocoa Rounded Ears peeking adorably outside the soldier helmet sides!
    for side, sx in (("L", -1.0), ("R", +1.0)):
        ear_p = make_empty(
            f"{name}_EarPivot_{side}",
            loc=(sx * 0.54, +0.04, 1.67),
            rot=(math.radians(-6.0), math.radians(sx * 44.0), math.radians(-sx * 12.0)),
            parent=body_pivot,
            collection=collection,
        )
        # Outer plump rounded dark-cocoa ear cup
        add_sphere_part(
            f"{name}_EarOuter_{side}",
            (0.0, 0.0, 0.0),
            (0.145, 0.105, 0.155),
            mats["capy_cocoa"],
            subsurf=2,
            parent=ear_p,
            collection=collection,
        )
        # Recessed inner ear dimple on front face
        add_sphere_part(
            f"{name}_EarInner_{side}",
            (0.0, -0.072, -0.010),
            (0.078, 0.042, 0.088),
            mats["capy_dark"],
            subsurf=2,
            parent=ear_p,
            collection=collection,
        )

    # 5. Huge Plump Dark-Cocoa Rounded-Trapezoid Snout + Sculpted Dark Y-Nose & Vertical Cleft!
    snout_root = make_empty(f"{name}_SnoutRoot", loc=(0.0, -0.535, 1.07), parent=body_pivot, collection=collection)
    # Ultra-smooth superellipsoid rounded-trapezoid muzzle matching 3-view reference!
    add_superellipsoid(
        f"{name}_SnoutMesh",
        (0.0, -0.042, 0.0),
        (0.55, 0.34, 0.49),
        mats["capy_snout"],
        p_xy=3.2,
        p_z=3.0,
        taper_top=0.66,
        rot=(math.radians(-4.0), 0.0, 0.0),
        subsurf=2,
        parent=snout_root,
        collection=collection,
    )
    # Clean dark-cocoa sculpted Y-shaped nose nostrils + vertical center philtrum groove!
    add_arc_curve(
        f"{name}_NoseY_Left",
        [
            (-0.082, -0.188, +0.168),
            (-0.038, -0.208, +0.150),
            (0.000, -0.214, +0.120),
        ],
        radius=0.0135,
        mat=mats["capy_dark"],
        parent=snout_root,
        collection=collection,
    )
    add_arc_curve(
        f"{name}_NoseY_Right",
        [
            (+0.082, -0.188, +0.168),
            (+0.038, -0.208, +0.150),
            (0.000, -0.214, +0.120),
        ],
        radius=0.0135,
        mat=mats["capy_dark"],
        parent=snout_root,
        collection=collection,
    )
    add_arc_curve(
        f"{name}_NoseCleft",
        [
            (0.000, -0.214, +0.120),
            (0.000, -0.216, -0.015),
            (0.000, -0.206, -0.150),
        ],
        radius=0.0135,
        mat=mats["capy_dark"],
        parent=snout_root,
        collection=collection,
    )

    # 6. Two Warm Peach-Orange Circular Flat Blush Cheeks hugging smoothly beside the snout!
    for side, sx in (("L", -1.0), ("R", +1.0)):
        add_sphere_part(
            f"{name}_Blush_{side}",
            (sx * 0.44, -0.482, 1.115),
            (0.122, 0.028, 0.114),
            mats["capy_blush"],
            rot=(math.radians(-4.0), 0.0, -sx * math.radians(38.0)),
            segments=26,
            rings=16,
            subsurf=2,
            parent=body_pivot,
            collection=collection,
        )

    # 7. 3 Tiny Horizontal Caramel Whisker Nubs protruding on BOTH outer cheeks!
    for side, sx in (("L", -1.0), ("R", +1.0)):
        for w_idx, (wz, wy, ang_y, wlen) in enumerate([
            (1.315, -0.16, -12.0, 0.072),
            (1.255, -0.17, 0.0, 0.082),
            (1.195, -0.16, +12.0, 0.072),
        ]):
            add_capsule(
                f"{name}_Whisker_{side}_{w_idx}",
                (sx * 0.655, wy, wz),
                radius=0.022,
                length=wlen,
                mat=mats["capy_caramel"],
                rot=(0.0, math.radians(90.0 + sx * ang_y), -sx * math.radians(14.0)),
                subsurf=2,
                parent=body_pivot,
                collection=collection,
            )

    # 8. Swappable Eyes (Calm Slit-Eyes for showcase/aim, Happy ^ ^ Arcs for cheer, Cute o o for oops!)
    eyes_calm = make_empty(f"{name}_EyesCalm", parent=body_pivot, collection=collection)
    eyes_cheer = make_empty(f"{name}_EyesCheer", parent=body_pivot, collection=collection)
    eyes_oops = make_empty(f"{name}_EyesOops", parent=body_pivot, collection=collection)
    parts["eyes_calm"] = eyes_calm
    parts["eyes_cheer"] = eyes_cheer
    parts["eyes_oops"] = eyes_oops

    for side, sx in (("L", -1.0), ("R", +1.0)):
        # 平缓放松的佛系一字眼（仅 6° 柔和弧度，消除凶巴巴感，还原淡定卡皮巴拉神态）
        add_capsule(
            f"{name}_CalmEye_{side}",
            (sx * 0.275, -0.535, 1.385),
            radius=0.032,
            length=0.105,
            mat=mats["capy_eye"],
            rot=(0.0, math.radians(90.0 - sx * 6.0), -sx * math.radians(22.0)),
            subsurf=2,
            parent=eyes_calm,
            collection=collection,
        )
        # Happy upward crescent arc eyes (^  ^) for cheer pose!
        ex = sx * 0.275
        add_arc_curve(
            f"{name}_CheerEye_{side}",
            [
                (ex - 0.072, -0.525, 1.365),
                (ex, -0.555, 1.420),
                (ex + 0.072, -0.525, 1.365),
            ],
            radius=0.028,
            mat=mats["capy_eye"],
            parent=eyes_cheer,
            collection=collection,
        )
        # Cute wide surprised glossy bead eyes for oops pose!
        add_sphere_part(
            f"{name}_OopsEye_{side}",
            (ex, -0.532, 1.385),
            (0.064, 0.048, 0.072),
            mats["eye_black"],
            subsurf=1,
            parent=eyes_oops,
            collection=collection,
        )
        add_sphere_part(
            f"{name}_OopsCatch_{side}",
            (ex + 0.020, -0.576, 1.406),
            (0.020, 0.012, 0.020),
            mats["catchlight"],
            subsurf=0,
            parent=eyes_oops,
            collection=collection,
        )

    # 9. Stubby Caramel Arms Tipped with Smooth Rounded Dark-Cocoa Mittens!
    arm_l = make_empty(f"{name}_ArmL_Pivot", loc=(-0.56, -0.10, 0.78), parent=body_pivot, collection=collection)
    arm_r = make_empty(f"{name}_ArmR_Pivot", loc=(+0.56, -0.10, 0.78), parent=body_pivot, collection=collection)
    parts["arm_l"] = arm_l
    parts["arm_r"] = arm_r

    for side, sx, ap in (("L", -1.0, arm_l), ("R", +1.0, arm_r)):
        # Stubby caramel forearm extending outward-forward
        add_capsule(
            f"{name}_ArmShaft_{side}",
            (sx * 0.11, -0.08, 0.02),
            radius=0.132,
            length=0.14,
            mat=mats["capy_caramel"],
            rot=(math.radians(26.0), math.radians(sx * 68.0), 0.0),
            subsurf=2,
            parent=ap,
            collection=collection,
        )
        # 圆润深咖小手掌 + 3 根可爱肉垫小手指（保留卡皮巴拉萌感的同时让持枪真正有“握持感”！）
        paw_root = make_empty(f"{name}_PawRoot_{side}", loc=(sx * 0.215, -0.155, 0.055), parent=ap, collection=collection)
        add_sphere_part(
            f"{name}_ArmPalm_{side}",
            (0.0, 0.0, 0.0),
            (0.112, 0.102, 0.106),
            mats["capy_cocoa"],
            subsurf=2,
            parent=paw_root,
            collection=collection,
        )
        # 内侧可爱小拇指（在右侧持枪时自然从内前侧扣住橙色握把！）
        add_capsule(
            f"{name}_PawThumb_{side}",
            (-sx * 0.055, -0.075, +0.048),
            radius=0.040,
            length=0.068,
            mat=mats["capy_cocoa"],
            rot=(math.radians(52.0), math.radians(-sx * 32.0), math.radians(sx * 24.0)),
            subsurf=2,
            parent=paw_root,
            collection=collection,
        )
        # 3 根圆滚滚微弯小手指，右手持枪时稳稳包住玩具发射器手柄前侧
        for f_idx, (fz, fx_off, fy_off) in enumerate([(+0.036, 0.072, -0.072), (-0.010, 0.082, -0.078), (-0.054, 0.068, -0.066)]):
            add_capsule(
                f"{name}_PawFinger_{side}_{f_idx}",
                (sx * fx_off, fy_off, fz),
                radius=0.034,
                length=0.062,
                mat=mats["capy_cocoa"],
                rot=(math.radians(72.0), math.radians(sx * 26.0), math.radians(-sx * 28.0)),
                subsurf=2,
                parent=paw_root,
                collection=collection,
            )

    # 10. Colorful Rounded Toy Blaster (seated snugly INSIDE Capybara's right paw palm & curled fingers!)
    blaster_hand = build_toy_foam_blaster(
        f"{name}_BlasterHand",
        arm_r,
        mats,
        loc=(+0.265, -0.225, 0.095),
        rot=(math.radians(-4.0), math.radians(-2.0), math.radians(+34.0)),
        scale=1.12,
        collection=collection,
    )
    parts["blaster_hand"] = blaster_hand

    # 10.5. Matte Olive-Green Tactical Soldier Helmet, Curved Amber Goggles & 2-Pocket Chest Vest!
    capy_head_anchor = make_empty(f"{name}_HelmetAnchor", loc=(0.0, +0.04, 1.41), parent=body_pivot, collection=collection)
    build_curved_dome_helmet(
        name,
        capy_head_anchor,
        mats["capy_helmet_olive"],
        center_z=0.07,
        rx=0.615,
        ry=0.585,
        rz=0.47,
        brow_z_rel=0.075,      # z = 1.485 -> cleanly ABOVE calm slit-eyes (1.385)!
        ear_drop_z_rel=-0.06,
        back_drop_z_rel=-0.16,
        thickness=0.055,
        collection=collection,
    )
    build_curved_visor_goggles(
        name,
        capy_head_anchor,
        frame_mat=mats["goggle_frame"],
        lens_mat=mats["visor_amber"],
        back_mat=mats["visor_amber_back"],
        strap_mat=mats["strap_dark"],
        loc=(0.0, -0.02, 0.34),
        arc_radius_x=0.56,
        arc_radius_y=0.54,
        half_angle_deg=44.0,
        visor_height=0.255,
        include_strap=True,
        strap_rx=0.605,
        strap_ry=0.585,
        tilt_x_deg=-24.0,
        collection=collection,
    )

    # Matte olive tactical chest vest hugging Capybara's plump peanut belly (leaving snout 100% clear!)
    c_vest_mesh = bpy.data.meshes.new(f"{name}_VestShell")
    cbm = bmesh.new()
    c_vest_z = [
        (0.24, 0.675, 0.640),
        (0.42, 0.705, 0.670),
        (0.60, 0.645, 0.625),
        (0.76, 0.625, 0.605),
        (0.86, 0.620, 0.600),
    ]
    c_nu = 36
    c_rings = []
    for iz, (zv, rxv, ryv) in enumerate(c_vest_z):
        row = []
        for iu in range(c_nu):
            theta = (2.0 * math.pi * iu) / c_nu
            sin_t = math.sin(theta)
            cos_t = math.cos(theta)
            front_u = max(0.0, cos_t) ** 1.8
            scoop = 0.14 * front_u * (iz / (len(c_vest_z) - 1)) ** 1.5
            arm_dip = 0.08 * (abs(sin_t) ** 3.5) * (iz / (len(c_vest_z) - 1)) ** 1.4
            row.append(cbm.verts.new((sin_t * rxv, -cos_t * ryv, zv - scoop - arm_dip)))
        c_rings.append(row)
    for iz in range(len(c_rings) - 1):
        for iu in range(c_nu):
            jn = (iu + 1) % c_nu
            cbm.faces.new([c_rings[iz][iu], c_rings[iz][jn], c_rings[iz + 1][jn], c_rings[iz + 1][iu]])
    bmesh.ops.recalc_face_normals(cbm, faces=cbm.faces)
    cbm.to_mesh(c_vest_mesh)
    cbm.free()
    c_vest_obj = finish_mesh_obj(f"{name}_VestShell", c_vest_mesh, mats["capy_vest_olive"], subsurf=0, parent=body_pivot, collection=collection)
    c_sol = c_vest_obj.modifiers.new(name="Solidify", type="SOLIDIFY")
    c_sol.thickness = 0.044
    c_sol.offset = 0.8
    add_subsurf(c_vest_obj, 3)

    # Soldier chest straps, golden velcro patch, two chunky rounded pouches, and mini pack
    for side, sx in (("L", -1.0), ("R", +1.0)):
        add_arc_curve(
            f"{name}_VestStrap_{side}",
            [
                (sx * 0.34, -0.585, 0.72),
                (sx * 0.45, -0.440, 0.88),
                (sx * 0.56, -0.100, 0.94),
                (sx * 0.54, +0.240, 0.90),
                (sx * 0.34, +0.580, 0.74),
            ],
            radius=0.040,
            mat=mats["capy_vest_trim"],
            parent=body_pivot,
            collection=collection,
        )
    add_pillow_box(
        f"{name}_ChestPatch",
        (0.0, -0.660, 0.65),
        (0.38, 0.045, 0.095),
        mats["capy_patch_gold"],
        bevel_ratio=0.24,
        rot=(math.radians(6.0), 0.0, 0.0),
        subsurf=2,
        parent=body_pivot,
        collection=collection,
    )
    for side, sx in (("L", -1.0), ("R", +1.0)):
        cp = make_empty(
            f"{name}_Pouch_{side}",
            loc=(sx * 0.215, -0.695, 0.44),
            rot=(math.radians(-4.0), 0.0, math.radians(-sx * 16.0)),
            parent=body_pivot,
            collection=collection,
        )
        add_pillow_box(f"{name}_PouchBody_{side}", (0.0, 0.0, 0.0), (0.31, 0.18, 0.28), mats["capy_vest_trim"], bevel_ratio=0.24, subsurf=3, parent=cp, collection=collection)
        add_pillow_box(f"{name}_PouchFlap_{side}", (0.0, -0.022, 0.075), (0.315, 0.16, 0.14), mats["capy_vest_olive"], bevel_ratio=0.26, subsurf=3, parent=cp, collection=collection)
    add_pillow_box(f"{name}_BackPack", (0.0, +0.65, 0.60), (0.54, 0.21, 0.46), mats["capy_vest_olive"], bevel_ratio=0.26, subsurf=3, parent=body_pivot, collection=collection)

    # 11. Glossy Mini Orange Tangerine with Cute Green Leaf (balanced right on top of the soldier helmet in cheer pose!)
    tangerine_root = make_empty(f"{name}_Tangerine", loc=(0.0, +0.05, 2.09), parent=body_pivot, collection=collection)
    parts["tangerine"] = tangerine_root
    # Slightly oblate glossy dimpled mini tangerine
    add_sphere_part(
        f"{name}_TangerineFruit",
        (0.0, 0.0, 0.0),
        (0.215, 0.215, 0.172),
        mats["tangerine_orange"],
        segments=32,
        rings=20,
        subsurf=2,
        parent=tangerine_root,
        collection=collection,
    )
    # Tiny stem
    add_capsule(
        f"{name}_TangerineStem",
        (0.0, 0.0, 0.175),
        radius=0.016,
        length=0.045,
        mat=mats["tangerine_stem"],
        rot=(math.radians(8.0), math.radians(-10.0), 0.0),
        subsurf=1,
        parent=tangerine_root,
        collection=collection,
    )
    # Cute curved matte-green leaf sprouting beside stem
    add_sphere_part(
        f"{name}_TangerineLeaf",
        (+0.088, -0.02, 0.195),
        (0.095, 0.048, 0.018),
        mats["tangerine_leaf"],
        rot=(math.radians(-16.0), math.radians(-22.0), math.radians(-12.0)),
        subsurf=2,
        parent=tangerine_root,
        collection=collection,
    )

    # 12. Cheer Floating Golden Puffy Stars
    stars_root = make_empty(f"{name}_CheerStars", loc=(0.0, 0.0, 2.22), parent=root, collection=collection)
    parts["cheer_stars"] = stars_root
    for s_idx, (sx, sy, sz, sr, rdeg) in enumerate([
        (-0.56, -0.10, +0.02, 0.135, +16.0),
        (+0.56, -0.10, +0.04, 0.145, -16.0),
        (+0.32, -0.12, +0.26, 0.115, -8.0),
    ]):
        add_puffy_star(
            f"{name}_Star_{s_idx}",
            (sx, sy, sz),
            outer_r=sr,
            inner_r=sr * 0.48,
            depth=0.072,
            mat=mats["star_gold"],
            rot=(0.0, math.radians(rdeg), 0.0),
            parent=stars_root,
            collection=collection,
        )

    return parts


def set_capybara_pose(capy_parts, mode: str):
    root = capy_parts["root"]
    body = capy_parts["body"]
    arm_l = capy_parts["arm_l"]
    arm_r = capy_parts["arm_r"]
    eyes_calm = capy_parts["eyes_calm"]
    eyes_cheer = capy_parts["eyes_cheer"]
    eyes_oops = capy_parts["eyes_oops"]
    blaster = capy_parts["blaster_hand"]
    tangerine = capy_parts["tangerine"]
    stars = capy_parts["cheer_stars"]

    body.rotation_euler = Euler((0.0, 0.0, 0.0), "XYZ")

    if mode == "showcase":
        root.rotation_euler = Euler((0.0, 0.0, math.radians(-3.0)), "XYZ")
        arm_l.rotation_euler = Euler((0.0, 0.0, 0.0), "XYZ")
        arm_r.rotation_euler = Euler((math.radians(-8.0), math.radians(-8.0), math.radians(-34.0)), "XYZ")
        set_hierarchy_visible(eyes_calm, True)
        set_hierarchy_visible(eyes_cheer, False)
        set_hierarchy_visible(eyes_oops, False)
        set_hierarchy_visible(blaster, True)
        set_hierarchy_visible(tangerine, False)
        set_hierarchy_visible(stars, False)
    elif mode == "aim":
        # Hilarious chill zen capybara calmly aiming colorful rounded toy blaster in 3/4 profile!
        root.rotation_euler = Euler((0.0, 0.0, math.radians(+26.0)), "XYZ")
        arm_l.rotation_euler = Euler((math.radians(-6.0), math.radians(-8.0), 0.0), "XYZ")
        arm_r.rotation_euler = Euler((math.radians(-6.0), math.radians(-10.0), math.radians(+10.0)), "XYZ")
        set_hierarchy_visible(eyes_calm, True)
        set_hierarchy_visible(eyes_cheer, False)
        set_hierarchy_visible(eyes_oops, False)
        set_hierarchy_visible(blaster, True)
        set_hierarchy_visible(tangerine, False)
        set_hierarchy_visible(stars, False)
    elif mode == "cheer":
        # Arms raised happily UPWARD (+rot raises arm_l, -rot raises arm_r) + glossy tangerine + stars!
        root.rotation_euler = Euler((0.0, 0.0, math.radians(+5.0)), "XYZ")
        body.rotation_euler = Euler((math.radians(+3.0), 0.0, 0.0), "XYZ")
        arm_l.rotation_euler = Euler((math.radians(-14.0), math.radians(+42.0), 0.0), "XYZ")
        arm_r.rotation_euler = Euler((math.radians(-14.0), math.radians(-42.0), 0.0), "XYZ")
        set_hierarchy_visible(eyes_calm, False)
        set_hierarchy_visible(eyes_cheer, True)
        set_hierarchy_visible(eyes_oops, False)
        set_hierarchy_visible(blaster, False)
        set_hierarchy_visible(tangerine, True)
        set_hierarchy_visible(stars, True)
    elif mode == "oops":
        # Adorable curious tilt + tiny wide surprised eyes + left paw lifted up near cheek!
        root.rotation_euler = Euler((0.0, 0.0, math.radians(-8.0)), "XYZ")
        body.rotation_euler = Euler((math.radians(+3.0), math.radians(+9.0), 0.0), "XYZ")
        arm_l.rotation_euler = Euler((math.radians(-18.0), math.radians(+40.0), math.radians(-12.0)), "XYZ")
        arm_r.rotation_euler = Euler((math.radians(+4.0), math.radians(+10.0), 0.0), "XYZ")
        set_hierarchy_visible(eyes_calm, False)
        set_hierarchy_visible(eyes_cheer, False)
        set_hierarchy_visible(eyes_oops, True)
        set_hierarchy_visible(blaster, False)
        set_hierarchy_visible(tangerine, False)
        set_hierarchy_visible(stars, False)


# ---------------------------------------------------------------------------
# PARTNER 3: Matte Blind-Box Pigeon (Cohesive Smooth Pop-Mart Collection!)
# ---------------------------------------------------------------------------
def build_pop_pigeon(mats, collection=None):
    name = "PopPigeon"
    root = make_empty(f"{name}_Root", collection=collection)
    parts = {"root": root}

    # 1. Plump Coral Webbed Feet
    build_plump_webbed_feet(name, root, mats["pigeon_beak"], x_off=0.25, collection=collection)

    # 2. Smooth Dove-Grey Plump Egg-Bean Body
    body_pivot = make_empty(f"{name}_BodyPivot", loc=(0.0, 0.0, 0.14), parent=root, collection=collection)
    parts["body"] = body_pivot

    pigeon_profile = [
        (0.00, 0.16, 0.15, 0.00),
        (0.08, 0.44, 0.41, 0.00),
        (0.24, 0.61, 0.57, 0.00),
        (0.46, 0.65, 0.60, 0.00),
        (0.74, 0.59, 0.55, 0.00),
        (1.00, 0.53, 0.50, 0.00),
        (1.26, 0.52, 0.49, 0.00),
        (1.48, 0.50, 0.47, 0.00),
        (1.66, 0.39, 0.38, 0.00),
        (1.76, 0.18, 0.18, 0.00),
    ]
    add_lathe_body(
        f"{name}_Body",
        pigeon_profile,
        mats["pigeon_grey"],
        segments=36,
        subsurf=3,
        parent=body_pivot,
        collection=collection,
    )

    # Soft Cream-White Plump Belly Patch
    add_sphere_part(
        f"{name}_BellyPatch",
        (0.0, -0.35, 0.50),
        (0.44, 0.28, 0.36),
        mats["pigeon_white"],
        subsurf=2,
        parent=body_pivot,
        collection=collection,
    )

    # Plump Matte-Grey Courier Wings (tucked neatly at sides, pointing gently downward)
    for side, sx in (("L", -1.0), ("R", +1.0)):
        add_sphere_part(
            f"{name}_Wing_{side}",
            (sx * 0.62, -0.01, 0.58),
            (0.145, 0.21, 0.30),
            mats["pigeon_grey_dark"],
            rot=(0.0, -sx * math.radians(16.0), 0.0),
            subsurf=2,
            parent=body_pivot,
            collection=collection,
        )

    # Smooth Matte Tan Messenger Satchel slung cleanly OUTSIDE front belly!
    strap_pts = [
        (-0.42, -0.42, 0.94),
        (-0.18, -0.62, 0.78),
        (+0.10, -0.67, 0.58),
        (+0.34, -0.58, 0.42),
        (+0.62, -0.10, 0.42),
        (+0.28, +0.62, 0.68),
        (-0.32, +0.52, 0.92),
    ]
    add_arc_curve(f"{name}_SatchelStrap", strap_pts, radius=0.034, mat=mats["satchel_dark"], parent=body_pivot, collection=collection)
    satchel = make_empty(
        f"{name}_Satchel",
        loc=(+0.34, -0.54, 0.40),
        rot=(math.radians(-6.0), 0.0, math.radians(-30.0)),
        parent=body_pivot,
        collection=collection,
    )
    add_pillow_box(
        f"{name}_SatchelBody",
        (0.0, 0.0, 0.0),
        (0.38, 0.18, 0.30),
        mats["satchel_tan"],
        bevel_ratio=0.28,
        subsurf=3,
        parent=satchel,
        collection=collection,
    )
    add_pillow_box(
        f"{name}_SatchelFlap",
        (0.0, -0.025, 0.07),
        (0.39, 0.17, 0.14),
        mats["satchel_dark"],
        bevel_ratio=0.28,
        subsurf=3,
        parent=satchel,
        collection=collection,
    )
    add_sphere_part(
        f"{name}_SatchelButton",
        (0.0, -0.115, 0.02),
        (0.035, 0.022, 0.035),
        mats["star_gold"],
        subsurf=1,
        parent=satchel,
        collection=collection,
    )

    # Cute Face: Big Glossy Black Glass-Bead Eyes + Coral Blush + Rounded Sculpted Beak
    build_glass_bead_eyes(
        name,
        body_pivot,
        mats,
        eye_x=0.265,
        eye_y=-0.435,
        eye_z=1.32,
        eye_rx=0.115,
        eye_ry=0.092,
        eye_rz=0.126,
        toe_out_deg=22.0,
        include_blush=True,
        cheek_x=0.385,
        cheek_y=-0.395,
        cheek_z=1.18,
        collection=collection,
    )
    # Cute plump rounded pigeon beak + soft white cere nub
    add_sphere_part(
        f"{name}_BeakTop",
        (0.0, -0.535, 1.215),
        (0.115, 0.110, 0.075),
        mats["pigeon_beak"],
        rot=(math.radians(10.0), 0.0, 0.0),
        subsurf=2,
        parent=body_pivot,
        collection=collection,
    )
    add_sphere_part(
        f"{name}_BeakCere",
        (0.0, -0.515, 1.268),
        (0.078, 0.045, 0.036),
        mats["pigeon_white"],
        subsurf=2,
        parent=body_pivot,
        collection=collection,
    )

    # Matte Sky-Blue Rounded Pop-Mart Courier Cap with Curved Brim & Golden Star!
    build_curved_dome_helmet(
        f"{name}_Cap",
        body_pivot,
        mats["pigeon_cap"],
        center_z=1.34,
        rx=0.545,
        ry=0.525,
        rz=0.50,
        brow_z_rel=0.18,
        ear_drop_z_rel=0.14,
        back_drop_z_rel=0.08,
        thickness=0.052,
        collection=collection,
    )
    # Smooth curved forward cap visor brim
    add_pillow_box(
        f"{name}_CapBrim",
        (0.0, -0.58, 1.50),
        (0.76, 0.36, 0.072),
        mats["pigeon_cap"],
        bevel_ratio=0.38,
        rot=(math.radians(12.0), 0.0, 0.0),
        subsurf=3,
        parent=body_pivot,
        collection=collection,
    )
    # Cute top cap button nub
    add_sphere_part(
        f"{name}_CapButton",
        (0.0, 0.0, 1.88),
        (0.075, 0.075, 0.042),
        mats["star_gold"],
        subsurf=2,
        parent=body_pivot,
        collection=collection,
    )
    # Mini golden star badge on front of cap
    add_puffy_star(
        f"{name}_CapStar",
        (0.0, -0.515, 1.66),
        outer_r=0.115,
        inner_r=0.055,
        depth=0.045,
        mat=mats["star_gold"],
        rot=(math.radians(-18.0), 0.0, 0.0),
        parent=body_pivot,
        collection=collection,
    )

    return parts


# ---------------------------------------------------------------------------
# PARTNER 4: Matte Blind-Box Penguin (Cohesive Smooth Pop-Mart Collection!)
# ---------------------------------------------------------------------------
def build_pop_penguin(mats, collection=None):
    name = "PopPenguin"
    root = make_empty(f"{name}_Root", collection=collection)
    parts = {"root": root}

    # 1. Plump Orange Webbed Feet
    build_plump_webbed_feet(name, root, mats["penguin_beak"], x_off=0.255, collection=collection)

    # 2. Smooth Matte Jet-Charcoal Plump Egg-Bean Body
    body_pivot = make_empty(f"{name}_BodyPivot", loc=(0.0, 0.0, 0.14), parent=root, collection=collection)
    parts["body"] = body_pivot

    peng_profile = [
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
    add_lathe_body(
        f"{name}_Body",
        peng_profile,
        mats["penguin_black"],
        segments=36,
        subsurf=3,
        parent=body_pivot,
        collection=collection,
    )

    # Smooth Snow-White Belly & Seamless Heart-Topped Cheek/Face Patch!
    add_sphere_part(
        f"{name}_WhiteBelly",
        (0.0, -0.34, 0.54),
        (0.45, 0.30, 0.42),
        mats["pigeon_white"],
        subsurf=2,
        parent=body_pivot,
        collection=collection,
    )
    # Twin overlapping white rounded cheek lobes forming iconic smooth penguin heart-face!
    for side, sx in (("L", -1.0), ("R", +1.0)):
        add_sphere_part(
            f"{name}_FaceLobe_{side}",
            (sx * 0.185, -0.315, 1.30),
            (0.27, 0.23, 0.255),
            mats["pigeon_white"],
            subsurf=2,
            parent=body_pivot,
            collection=collection,
        )
    add_sphere_part(
        f"{name}_FaceChin",
        (0.0, -0.34, 1.15),
        (0.36, 0.22, 0.20),
        mats["pigeon_white"],
        subsurf=2,
        parent=body_pivot,
        collection=collection,
    )

    # Snug Matte Khaki Explorer Utility Belt Ring (smooth lathe ring hugging belly!) + Straps + Pouch + Walkie-Talkie
    belt_profile = [
        (0.39, 0.675, 0.635, 0.0),
        (0.42, 0.695, 0.655, 0.0),
        (0.50, 0.695, 0.655, 0.0),
        (0.53, 0.668, 0.630, 0.0),
    ]
    add_lathe_body(
        f"{name}_KhakiBelt",
        belt_profile,
        mats["penguin_khaki"],
        segments=36,
        subsurf=2,
        parent=body_pivot,
        collection=collection,
    )
    for side, sx in (("L", -1.0), ("R", +1.0)):
        add_arc_curve(
            f"{name}_KhakiStrap_{side}",
            [
                (sx * 0.30, -0.625, 0.48),
                (sx * 0.38, -0.555, 0.78),
                (sx * 0.50, -0.34, 0.94),
                (sx * 0.54, +0.02, 0.98),
                (sx * 0.44, +0.44, 0.86),
                (sx * 0.30, +0.62, 0.48),
            ],
            radius=0.038,
            mat=mats["penguin_khaki"],
            parent=body_pivot,
            collection=collection,
        )
    add_pillow_box(
        f"{name}_KhakiPouch",
        (-0.22, -0.66, 0.46),
        (0.28, 0.15, 0.22),
        mats["penguin_khaki_dark"],
        bevel_ratio=0.25,
        rot=(0.0, 0.0, math.radians(+18.0)),
        subsurf=2,
        parent=body_pivot,
        collection=collection,
    )
    # Cute rounded mini walkie-talkie clipped cleanly to right chest strap
    wt = make_empty(
        f"{name}_WalkieTalkie",
        loc=(+0.28, -0.63, 0.62),
        rot=(math.radians(-6.0), 0.0, math.radians(-22.0)),
        parent=body_pivot,
        collection=collection,
    )
    add_pillow_box(
        f"{name}_WT_Body",
        (0.0, 0.0, 0.0),
        (0.16, 0.09, 0.22),
        mats["helmet_charcoal"],
        bevel_ratio=0.24,
        subsurf=2,
        parent=wt,
        collection=collection,
    )
    add_capsule(
        f"{name}_WT_Ant",
        (-0.045, 0.0, 0.16),
        radius=0.015,
        length=0.14,
        mat=mats["strap_dark"],
        subsurf=1,
        parent=wt,
        collection=collection,
    )

    # Plump Matte-Black Flipper Wings with Pivots (relaxed downward along sides!)
    wing_l = make_empty(f"{name}_WingL_Pivot", loc=(-0.58, -0.02, 0.76), parent=body_pivot, collection=collection)
    wing_r = make_empty(f"{name}_WingR_Pivot", loc=(+0.58, -0.02, 0.76), parent=body_pivot, collection=collection)
    parts["wing_l"] = wing_l
    parts["wing_r"] = wing_r

    for side, sx, wp in (("L", -1.0, wing_l), ("R", +1.0, wing_r)):
        add_sphere_part(
            f"{name}_Flipper_{side}",
            (sx * 0.15, -0.02, -0.17),
            (0.135, 0.18, 0.30),
            mats["penguin_black"],
            rot=(0.0, -sx * math.radians(18.0), 0.0),
            subsurf=2,
            parent=wp,
            collection=collection,
        )

    # Face: Big Glossy Black Glass-Bead Eyes + Coral Blush + Plump Rounded Orange Beak
    build_glass_bead_eyes(
        name,
        body_pivot,
        mats,
        eye_x=0.255,
        eye_y=-0.465,
        eye_z=1.32,
        eye_rx=0.115,
        eye_ry=0.090,
        eye_rz=0.126,
        toe_out_deg=20.0,
        include_blush=True,
        cheek_x=0.375,
        cheek_y=-0.435,
        cheek_z=1.18,
        collection=collection,
    )
    add_sphere_part(
        f"{name}_BeakTop",
        (0.0, -0.555, 1.215),
        (0.155, 0.125, 0.082),
        mats["penguin_beak"],
        rot=(math.radians(8.0), 0.0, 0.0),
        subsurf=2,
        parent=body_pivot,
        collection=collection,
    )
    add_sphere_part(
        f"{name}_BeakLow",
        (0.0, -0.525, 1.158),
        (0.110, 0.085, 0.048),
        mats["duck_bill"],
        subsurf=2,
        parent=body_pivot,
        collection=collection,
    )

    # Matte Khaki Explorer Dome Helmet + Bright Orange Curved Goggles with Glossy Sky Lens!
    build_curved_dome_helmet(
        name,
        body_pivot,
        mats["penguin_khaki"],
        center_z=1.38,
        rx=0.555,
        ry=0.535,
        rz=0.525,
        brow_z_rel=0.175,
        ear_drop_z_rel=-0.04,
        back_drop_z_rel=-0.14,
        thickness=0.056,
        collection=collection,
    )
    build_curved_visor_goggles(
        name,
        body_pivot,
        frame_mat=mats["goggles_orange"],
        lens_mat=mats["visor_sky"],
        back_mat=mats["visor_back"],
        strap_mat=mats["strap_dark"],
        loc=(0.0, -0.01, 1.70),
        arc_radius_x=0.51,
        arc_radius_y=0.50,
        half_angle_deg=46.0,
        visor_height=0.27,
        include_strap=True,
        strap_rx=0.55,
        strap_ry=0.54,
        tilt_x_deg=-22.0,
        collection=collection,
    )

    return parts


def set_penguin_pose(peng_parts, mode: str):
    root = peng_parts["root"]
    body = peng_parts["body"]
    wing_l = peng_parts["wing_l"]
    wing_r = peng_parts["wing_r"]

    if mode == "showcase":
        root.rotation_euler = Euler((0.0, 0.0, math.radians(-5.0)), "XYZ")
        body.rotation_euler = Euler((0.0, 0.0, 0.0), "XYZ")
        wing_l.rotation_euler = Euler((0.0, math.radians(-4.0), 0.0), "XYZ")
        wing_r.rotation_euler = Euler((0.0, math.radians(+4.0), 0.0), "XYZ")
    elif mode == "ally":
        # Cheerful 22 deg right-front wingman wave pose (right-hand rule: +rot raises wing_l UP!)
        root.rotation_euler = Euler((0.0, 0.0, math.radians(+22.0)), "XYZ")
        body.rotation_euler = Euler((math.radians(+3.0), math.radians(-4.0), 0.0), "XYZ")
        wing_l.rotation_euler = Euler((math.radians(-16.0), math.radians(+110.0), 0.0), "XYZ")
        wing_r.rotation_euler = Euler((math.radians(-8.0), math.radians(-16.0), 0.0), "XYZ")


# ---------------------------------------------------------------------------
# Isolated Smooth Matte Blind-Box Hero Gear Props (384x384 RGBA)
# ---------------------------------------------------------------------------
def build_gear_star_cap(mats, collection=None):
    """Smooth matte sunny-yellow Pop-Mart Star Cap with sky-blue brim & puffy gold star."""
    root = make_empty("Gear_StarCap", collection=collection)
    build_curved_dome_helmet(
        "GearCap",
        root,
        mats["duck_yellow"],
        center_z=-0.06,
        rx=0.58,
        ry=0.56,
        rz=0.52,
        brow_z_rel=0.00,
        ear_drop_z_rel=0.00,
        back_drop_z_rel=-0.02,
        thickness=0.06,
        collection=collection,
    )
    add_pillow_box(
        "GearCap_Brim",
        (0.0, -0.58, -0.05),
        (0.86, 0.44, 0.085),
        mats["pigeon_cap"],
        bevel_ratio=0.40,
        rot=(math.radians(10.0), 0.0, 0.0),
        subsurf=3,
        parent=root,
        collection=collection,
    )
    add_sphere_part(
        "GearCap_Button",
        (0.0, 0.0, 0.51),
        (0.095, 0.095, 0.052),
        mats["pigeon_cap"],
        subsurf=2,
        parent=root,
        collection=collection,
    )
    add_puffy_star(
        "GearCap_Star",
        (0.0, -0.575, 0.18),
        outer_r=0.20,
        inner_r=0.096,
        depth=0.075,
        mat=mats["star_gold"],
        rot=(math.radians(-16.0), 0.0, 0.0),
        parent=root,
        collection=collection,
    )
    root.rotation_euler = Euler((math.radians(14.0), 0.0, math.radians(26.0)), "XYZ")
    return root


def build_gear_goggles(mats, collection=None):
    """Smooth matte tangerine curved Pop-Mart explorer goggles with glossy ice-blue lens."""
    root = make_empty("Gear_OrangeGoggles", collection=collection)
    g = build_curved_visor_goggles(
        "HeroGoggles",
        root,
        frame_mat=mats["goggles_orange"],
        lens_mat=mats["visor_sky"],
        back_mat=mats["visor_back"],
        strap_mat=mats["strap_dark"],
        loc=(0.0, 0.14, 0.0),
        arc_radius_x=0.55,
        arc_radius_y=0.54,
        half_angle_deg=50.0,
        visor_height=0.34,
        include_strap=True,
        strap_rx=0.60,
        strap_ry=0.56,
        tilt_x_deg=0.0,
        collection=collection,
    )
    g.scale = Vector((1.22, 1.22, 1.22))
    root.rotation_euler = Euler((math.radians(12.0), 0.0, math.radians(24.0)), "XYZ")
    return root


def build_gear_backpack(mats, collection=None):
    """Smooth matte teal-and-yellow pillowy Pop-Mart blind-box backpack."""
    root = make_empty("Gear_TealBackpack", collection=collection)
    add_pillow_box(
        "Pack_Main",
        (0.0, 0.0, 0.0),
        (0.92, 0.56, 1.04),
        mats["teal_pack"],
        bevel_ratio=0.30,
        taper_top=0.88,
        subsurf=3,
        parent=root,
        collection=collection,
    )
    add_pillow_box(
        "Pack_TopFlap",
        (0.0, -0.05, +0.34),
        (0.84, 0.54, 0.34),
        mats["duck_yellow"],
        bevel_ratio=0.30,
        subsurf=3,
        parent=root,
        collection=collection,
    )
    for side, sx in (("L", -1.0), ("R", +1.0)):
        add_capsule(
            f"Pack_FlapStrap_{side}",
            (sx * 0.22, -0.32, +0.26),
            radius=0.042,
            length=0.28,
            mat=mats["teal_dark"],
            subsurf=2,
            parent=root,
            collection=collection,
        )
        add_sphere_part(
            f"Pack_Buckle_{side}",
            (sx * 0.22, -0.355, +0.16),
            (0.045, 0.025, 0.045),
            mats["star_gold"],
            subsurf=1,
            parent=root,
            collection=collection,
        )
    add_pillow_box(
        "Pack_FrontPocket",
        (0.0, -0.32, -0.22),
        (0.66, 0.22, 0.40),
        mats["teal_pack"],
        bevel_ratio=0.30,
        subsurf=3,
        parent=root,
        collection=collection,
    )
    add_pillow_box(
        "Pack_FrontPocketFlap",
        (0.0, -0.35, -0.06),
        (0.65, 0.18, 0.14),
        mats["duck_yellow"],
        bevel_ratio=0.32,
        subsurf=3,
        parent=root,
        collection=collection,
    )
    for side, sx in (("L", -1.0), ("R", +1.0)):
        add_pillow_box(
            f"Pack_SidePouch_{side}",
            (sx * 0.50, -0.02, -0.18),
            (0.20, 0.30, 0.34),
            mats["teal_pack"],
            bevel_ratio=0.30,
            subsurf=3,
            parent=root,
            collection=collection,
        )
        add_pillow_box(
            f"Pack_SideLid_{side}",
            (sx * 0.51, -0.02, -0.02),
            (0.20, 0.28, 0.11),
            mats["duck_yellow"],
            bevel_ratio=0.32,
            subsurf=3,
            parent=root,
            collection=collection,
        )
        # Soft curved shoulder straps tucked neatly on back of backpack
        add_arc_curve(
            f"Pack_BackStrap_{side}",
            [
                (sx * 0.25, +0.20, +0.34),
                (sx * 0.29, +0.36, +0.02),
                (sx * 0.25, +0.20, -0.36),
            ],
            radius=0.048,
            mat=mats["teal_dark"],
            parent=root,
            collection=collection,
        )
    # Soft arched carry handle on top
    add_arc_curve(
        "Pack_Handle",
        [
            (-0.16, +0.02, +0.50),
            (-0.12, +0.02, +0.66),
            (+0.12, +0.02, +0.66),
            (+0.16, +0.02, +0.50),
        ],
        radius=0.044,
        mat=mats["teal_dark"],
        parent=root,
        collection=collection,
    )
    root.rotation_euler = Euler((math.radians(8.0), 0.0, math.radians(-24.0)), "XYZ")
    return root


# ---------------------------------------------------------------------------
# Warm Creamy Pop-Mart Softbox Studio Stage, Lighting & Camera
# ---------------------------------------------------------------------------
def build_studio_stage(mats, collection=None):
    stage_root = make_empty("Studio_Stage", collection=collection)

    # Seamless warm cream cyclorama floor + curved backdrop
    mesh = bpy.data.meshes.new("StudioFloor_Mesh")
    bm = bmesh.new()
    profile = [
        (-14.0, 0.0),
        (3.8, 0.0),
        (5.4, 0.18),
        (6.8, 0.72),
        (8.0, 1.80),
        (8.9, 3.60),
        (9.3, 6.20),
        (9.5, 11.0),
    ]
    rows = []
    for y, z in profile:
        v_l = bm.verts.new((-22.0, y, z))
        v_r = bm.verts.new((+22.0, y, z))
        rows.append((v_l, v_r))
    for i in range(len(rows) - 1):
        bm.faces.new([rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    finish_mesh_obj("Studio_Cyclorama", mesh, mats["studio_floor"], subsurf=2, parent=stage_root, collection=collection)

    # 4 Smooth Matte Pastel Blind-Box Display Plinths (generous airy spacing — zero touching!)
    plinth_specs = [
        ("Plinth_Duck", -3.00, mats["plinth_duck"]),
        ("Plinth_Capybara", -1.00, mats["plinth_capy"]),
        ("Plinth_Pigeon", +1.00, mats["plinth_pigeon"]),
        ("Plinth_Penguin", +3.00, mats["plinth_penguin"]),
    ]
    for pname, px, pmat in plinth_specs:
        # Smooth rounded cream base disc (z=0.0 to 0.11)
        plinth_profile = [
            (0.005, 0.70, 0.70, 0.0),
            (0.025, 0.75, 0.75, 0.0),
            (0.088, 0.74, 0.74, 0.0),
            (0.108, 0.68, 0.68, 0.0),
        ]
        add_lathe_body(
            pname,
            plinth_profile,
            mats["plinth_cream"],
            segments=44,
            subsurf=2,
            loc=(px, -0.02, 0.0),
            parent=stage_root,
            collection=collection,
        )
        # Soft pastel recessed top disc
        inlay_profile = [
            (0.102, 0.56, 0.56, 0.0),
            (0.116, 0.57, 0.57, 0.0),
            (0.122, 0.53, 0.53, 0.0),
        ]
        add_lathe_body(
            pname + "_Inlay",
            inlay_profile,
            pmat,
            segments=44,
            subsurf=2,
            loc=(px, -0.02, 0.0),
            parent=stage_root,
            collection=collection,
        )

    return stage_root


def setup_lighting_and_world():
    scene = bpy.context.scene
    world = bpy.data.worlds.new("PopMart_Studio_World")
    scene.world = world
    if world.node_tree is None:
        world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes.get("Background")
    bg.inputs["Color"].default_value = hex_to_rgba("#FBF3E4")
    bg.inputs["Strength"].default_value = 0.58

    light_col = ensure_collection("Studio_Lights")

    def add_area_light(name, loc, target, energy, size_x, size_y, color_hex, glossy_vis: bool = False):
        ldata = bpy.data.lights.new(name=name, type="AREA")
        ldata.energy = energy
        ldata.shape = "RECTANGLE"
        ldata.size = size_x
        ldata.size_y = size_y
        ldata.color = hex_to_rgba(color_hex)[:3]
        lobj = bpy.data.objects.new(name, ldata)
        lobj.location = Vector(loc)
        direction = Vector(target) - lobj.location
        lobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        try:
            lobj.visible_glossy = glossy_vis
        except Exception:
            pass
        link_obj(lobj, light_col)
        return lobj

    # Dreamy Warm Pop-Mart Blind-Box Softbox Studio Rig
    # Only Key_WarmSoftbox reflects in glossy eyes/visor so eyes stay deep pitch-black with clean sparkle!
    add_area_light("Key_WarmSoftbox", (-4.8, -6.4, 5.4), (0.0, 0.0, 1.10), energy=680.0, size_x=4.6, size_y=3.4, color_hex="#FFF8EC", glossy_vis=True)
    add_area_light("Fill_SoftCream", (+5.8, -4.8, 3.6), (0.0, 0.0, 1.00), energy=290.0, size_x=5.8, size_y=4.4, color_hex="#F5F7FF", glossy_vis=False)
    add_area_light("Top_VelvetOverhead", (0.0, -1.0, 7.2), (0.0, 0.0, 1.20), energy=240.0, size_x=6.2, size_y=3.6, color_hex="#FFFDF8", glossy_vis=False)
    add_area_light("Rim_SculptBack", (+0.5, +5.4, 4.6), (0.0, 0.0, 1.15), energy=360.0, size_x=6.8, size_y=3.2, color_hex="#FFFDF5", glossy_vis=False)


def setup_camera():
    cam_col = ensure_collection("Studio_Camera")
    cam_data = bpy.data.cameras.new("Studio_Camera")
    cam_data.lens = 85.0
    cam_data.sensor_width = 36.0
    cam_obj = bpy.data.objects.new("Studio_Camera", cam_data)
    link_obj(cam_obj, cam_col)
    bpy.context.scene.camera = cam_obj
    return cam_obj


def aim_camera(cam_obj, loc, target, lens: float = 85.0):
    cam_obj.data.lens = lens
    cam_obj.location = Vector(loc)
    direction = Vector(target) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def configure_render_engine(samples: int = 40):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.015
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
    except Exception:
        pass
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 4
    scene.cycles.glossy_bounces = 4
    scene.cycles.transmission_bounces = 6

    try:
        scene.view_settings.view_transform = "AgX"
        try:
            scene.view_settings.look = "AgX - Medium High Contrast"
        except Exception:
            scene.view_settings.look = "AgX - Punchy"
    except Exception:
        scene.view_settings.view_transform = "Filmic"
    scene.view_settings.exposure = 0.05

    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.compression = 15


def set_collection_visibility(col, visible: bool):
    col.hide_render = not visible
    col.hide_viewport = not visible


def render_shot(filename: str, width: int, height: int, transparent: bool, timings: list):
    scene = bpy.context.scene
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = transparent
    scene.render.image_settings.color_mode = "RGBA" if transparent else "RGB"

    out_path = os.path.join(OUT_DIR, filename)
    scene.render.filepath = out_path

    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    dt = time.time() - t0
    timings.append((filename, width, height, dt, out_path))
    print(f"[RENDERED] {filename} ({width}x{height}, transparent={transparent}) in {dt:.2f}s -> {out_path}")


# ---------------------------------------------------------------------------
# Main Build & Render Pipeline (11 Clean Assets + Studio .blend)
# ---------------------------------------------------------------------------
def main():
    t_start = time.time()
    clear_scene()
    mats = init_materials()
    setup_lighting_and_world()
    cam = setup_camera()
    configure_render_engine(samples=40)

    # Organized Collections
    col_stage = ensure_collection("Stage")
    col_duck = ensure_collection("Hero_Duck")
    col_capy = ensure_collection("Hero_Capybara")
    col_pigeon = ensure_collection("Hero_Pigeon")
    col_penguin = ensure_collection("Hero_Penguin")
    col_cap = ensure_collection("Gear_Cap")
    col_goggles = ensure_collection("Gear_Goggles")
    col_backpack = ensure_collection("Gear_Backpack")

    # Build All Characters & Gear
    build_studio_stage(mats, collection=col_stage)
    duck = build_pop_duck(mats, collection=col_duck)
    capy = build_pop_capybara(mats, collection=col_capy)
    pigeon = build_pop_pigeon(mats, collection=col_pigeon)
    penguin = build_pop_penguin(mats, collection=col_penguin)
    cap_root = build_gear_star_cap(mats, collection=col_cap)
    goggles_root = build_gear_goggles(mats, collection=col_goggles)
    backpack_root = build_gear_backpack(mats, collection=col_backpack)

    # Position 4-Character Pop-Mart Lineup on Pastel Plinths (z = 0.122, spacious separation!)
    duck["root"].location = Vector((-3.00, 0.0, 0.122))
    capy["root"].location = Vector((-1.00, 0.0, 0.122))
    pigeon["root"].location = Vector((+1.00, 0.0, 0.122))
    penguin["root"].location = Vector((+3.00, 0.0, 0.122))

    set_duck_pose(duck, "showcase")
    set_capybara_pose(capy, "showcase")
    pigeon["root"].rotation_euler = Euler((0.0, 0.0, math.radians(+3.0)), "XYZ")
    set_penguin_pose(penguin, "showcase")

    # Center Gear Props for solo renders
    cap_root.location = Vector((0.0, 0.0, 0.85))
    goggles_root.location = Vector((0.0, 0.0, 0.85))
    backpack_root.location = Vector((0.0, 0.0, 0.85))

    all_cols = [col_stage, col_duck, col_capy, col_pigeon, col_penguin, col_cap, col_goggles, col_backpack]

    def show_only(active_cols):
        for c in all_cols:
            set_collection_visibility(c, c in active_cols)

    # Frame 4-Character Showcase & Save Studio .blend
    show_only([col_stage, col_duck, col_capy, col_pigeon, col_penguin])
    aim_camera(cam, loc=(0.0, -21.2, 2.48), target=(0.0, 0.0, 1.06), lens=85.0)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
    print(f"[SAVED] Studio .blend -> {BLEND_PATH}")

    timings = []

    # 1. Showcase (1440x720 RGB, warm cream studio backdrop, all 4 characters!)
    render_shot("lego_trio_showcase.png", 1440, 720, transparent=False, timings=timings)

    # 2-4. Hero Duck Sprites (512x512 RGBA)
    show_only([col_duck])
    duck["root"].location = Vector((0.0, 0.0, 0.0))

    set_duck_pose(duck, "aim")
    aim_camera(cam, loc=(0.0, -8.3, 1.40), target=(0.14, 0.0, 1.06), lens=85.0)
    render_shot("lego_duck_aim.png", 512, 512, transparent=True, timings=timings)

    set_duck_pose(duck, "cheer")
    aim_camera(cam, loc=(0.0, -8.8, 1.56), target=(0.0, 0.0, 1.24), lens=85.0)
    render_shot("lego_duck_cheer.png", 512, 512, transparent=True, timings=timings)

    set_duck_pose(duck, "oops")
    aim_camera(cam, loc=(0.0, -8.1, 1.42), target=(-0.05, 0.0, 1.08), lens=85.0)
    render_shot("lego_duck_oops.png", 512, 512, transparent=True, timings=timings)

    # 5-7. Hero Capybara Sprites (512x512 RGBA)
    show_only([col_capy])
    capy["root"].location = Vector((0.0, 0.0, 0.0))

    set_capybara_pose(capy, "aim")
    aim_camera(cam, loc=(0.0, -8.1, 1.32), target=(0.14, 0.0, 0.96), lens=85.0)
    render_shot("lego_capybara_aim.png", 512, 512, transparent=True, timings=timings)

    set_capybara_pose(capy, "cheer")
    aim_camera(cam, loc=(0.0, -8.6, 1.48), target=(0.0, 0.0, 1.18), lens=85.0)
    render_shot("lego_capybara_cheer.png", 512, 512, transparent=True, timings=timings)

    set_capybara_pose(capy, "oops")
    aim_camera(cam, loc=(0.0, -7.6, 1.30), target=(-0.05, 0.0, 0.96), lens=85.0)
    render_shot("lego_capybara_oops.png", 512, 512, transparent=True, timings=timings)

    # 8. Partner Penguin Ally Sprite (512x512 RGBA)
    show_only([col_penguin])
    penguin["root"].location = Vector((0.0, 0.0, 0.0))
    set_penguin_pose(penguin, "ally")
    aim_camera(cam, loc=(0.0, -7.9, 1.38), target=(-0.06, 0.0, 1.06), lens=85.0)
    render_shot("lego_penguin_ally.png", 512, 512, transparent=True, timings=timings)

    # 9-11. Isolated Smooth Matte Gear Icons (384x384 RGBA)
    show_only([col_cap])
    aim_camera(cam, loc=(0.0, -4.4, 1.28), target=(0.0, 0.0, 0.88), lens=85.0)
    render_shot("lego_gear_cap.png", 384, 384, transparent=True, timings=timings)

    show_only([col_goggles])
    aim_camera(cam, loc=(0.0, -4.4, 1.18), target=(0.0, 0.0, 0.84), lens=85.0)
    render_shot("lego_gear_goggles.png", 384, 384, transparent=True, timings=timings)

    show_only([col_backpack])
    aim_camera(cam, loc=(0.0, -4.8, 1.22), target=(0.0, 0.0, 0.86), lens=85.0)
    render_shot("lego_gear_backpack.png", 384, 384, transparent=True, timings=timings)

    total_dt = time.time() - t_start
    print("\n================ RENDER SUMMARY ================")
    for fname, w, h, dt, path in timings:
        print(f"  {fname:28s} {w}x{h:4d}  {dt:6.2f}s  {path}")
    print(f"Total pipeline time: {total_dt:.2f}s")
    print("================================================")


if __name__ == "__main__":
    main()
