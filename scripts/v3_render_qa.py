"""
Pokopia V3 Milestone 1 Visual QA Gate Renderer (Truthfulness Test!)
Imports the ACTUAL Draco-compressed .glb files from web/assets/v3/models/ into fresh Cycles scenes,
attaches gear GLBs to hero SOCKET_* nodes via PURE parent=socket with ZERO offset/rotation/scale hacks
(100% identical to Three.js socketNode.add(gearRoot)!), and stitches 2x2 4-view contact sheets:
  Top-Left: Front | Top-Right: Right Side | Bottom-Left: Back | Bottom-Right: 45-deg Isometric

Output directory: miniprogram/assets/art/v3_qa/
"""

import math
import os
import sys
import bpy
import numpy as np
from mathutils import Vector, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
GLB_DIR = os.path.join(PROJECT_ROOT, "web", "assets", "v3", "models")
QA_DIR = os.path.join(PROJECT_ROOT, "miniprogram", "assets", "art", "v3_qa")
TMP_DIR = os.path.join(QA_DIR, "_tmp")
os.makedirs(QA_DIR, exist_ok=True)
os.makedirs(TMP_DIR, exist_ok=True)


def clear_and_setup_studio(bg_hex=(0.94, 0.91, 0.85), floor_z=0.0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    if hasattr(scene.cycles, "denoiser"):
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Standard"
    scene.view_settings.exposure = -0.15

    # Warm sunlit Pokopia sky dome (warm lavender-cream shadows, NEVER pitch black!)
    world = bpy.data.worlds.new("QA_World")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (bg_hex[0], bg_hex[1], bg_hex[2], 1.0)
    bg.inputs["Strength"].default_value = 0.72

    # Warm sunlit key + soft lavender-blue fill + gentle warm rim
    def add_area(name, loc, rot_deg, energy, size, color):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = energy
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        lo.location = Vector(loc)
        lo.rotation_euler = Euler(tuple(math.radians(a) for a in rot_deg), "XYZ")
        scene.collection.objects.link(lo)

    add_area("KeySun", (4.5, -5.5, 7.0), (50, 0, 36), 460, 3.4, (1.0, 0.95, 0.86))
    add_area("WarmFill", (-5.2, -3.5, 4.2), (62, 0, -52), 190, 4.5, (0.85, 0.86, 1.0))
    add_area("BackRim", (0.5, 6.2, 5.5), (56, 0, 175), 220, 4.0, (1.0, 0.93, 0.82))

    # Matte warm sandstone-cream floor disk so warm contact shadow AO pops clearly!
    bpy.ops.mesh.primitive_circle_add(vertices=48, radius=18.0, fill_type="NGON", location=(0, 0, floor_z - 0.002))
    floor = bpy.context.active_object
    floor.name = "QA_Floor"
    fmat = bpy.data.materials.new("QA_FloorMat")
    fmat.use_nodes = True
    bsdf = fmat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.78, 0.74, 0.66, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.90
    floor.data.materials.append(fmat)

    # Camera
    cd = bpy.data.cameras.new("QA_Cam")
    cd.lens = 58.0
    cam = bpy.data.objects.new("QA_Cam", cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def aim_cam(cam, loc, target, lens=58.0):
    cam.data.lens = lens
    cam.location = Vector(loc)
    direction = Vector(target) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def import_glb(filename: str):
    """Import an exported Draco GLB and return (root_objects, all_imported_objects)."""
    before = set(bpy.data.objects)
    filepath = os.path.join(GLB_DIR, filename)
    bpy.ops.import_scene.gltf(filepath=filepath)
    imported = [o for o in bpy.data.objects if o not in before]
    roots = [o for o in imported if o.parent is None or o.parent not in imported]
    return roots, imported


def attach_gear_zero_hack(hero_objs, socket_name: str, gear_glb: str):
    """PURE socket attachment: parent gear root to hero SOCKET_* with (0,0,0) loc, (0,0,0) rot, (1,1,1) scale!"""
    sock = next((o for o in hero_objs if o.name == socket_name or o.name.startswith(socket_name + ".")), None)
    assert sock is not None, f"Socket {socket_name} not found in imported hero GLB!"
    gear_roots, gear_all = import_glb(gear_glb)
    for gr in gear_roots:
        gr.parent = sock
        gr.matrix_parent_inverse.identity()
        gr.location = Vector((0.0, 0.0, 0.0))
        gr.rotation_euler = Euler((0.0, 0.0, 0.0), "XYZ")
        gr.scale = Vector((1.0, 1.0, 1.0))
    return gear_all


def render_4view_sheet(cam, target, radius, height, out_png: str, tile_size: int = 560, lens: float = 56.0):
    """Render 4 canonical angles (Front, Right Side, Back, 45-deg Iso) and stitch into a 2x2 PNG."""
    scene = bpy.context.scene
    scene.render.resolution_x = tile_size
    scene.render.resolution_y = tile_size
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"

    tx, ty, tz = target
    views = [
        ("front", (tx, ty - radius, tz + height * 0.12)),
        ("side", (tx + radius, ty, tz + height * 0.12)),
        ("back", (tx, ty + radius, tz + height * 0.12)),
        ("iso45", (tx + radius * 0.74, ty - radius * 0.74, tz + radius * 0.56)),
    ]
    tiles = []
    for vname, loc in views:
        aim_cam(cam, loc, target, lens=lens)
        tmp_path = os.path.join(TMP_DIR, f"{vname}.png")
        scene.render.filepath = tmp_path
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(tmp_path)
        arr = np.array(img.pixels[:], dtype=np.float32).reshape((tile_size, tile_size, 4))
        arr = np.flipud(arr)
        bpy.data.images.remove(img)
        tiles.append(arr)

    # Stitch 2x2 with subtle 6px cream divider border
    pad = 6
    H = tile_size * 2 + pad
    W = tile_size * 2 + pad
    sheet = np.ones((H, W, 4), dtype=np.float32)
    sheet[:, :, :3] = np.array([0.96, 0.94, 0.90], dtype=np.float32)
    sheet[0:tile_size, 0:tile_size] = tiles[0]
    sheet[0:tile_size, tile_size + pad:W] = tiles[1]
    sheet[tile_size + pad:H, 0:tile_size] = tiles[2]
    sheet[tile_size + pad:H, tile_size + pad:W] = tiles[3]

    out_img = bpy.data.images.new("QA_Sheet", width=W, height=H, alpha=True)
    out_img.pixels.foreach_set(np.flipud(sheet).ravel())
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    out_img.save_render(out_png, scene=scene)
    bpy.data.images.remove(out_img)
    print(f"[QA-RENDER] Saved 4-view sheet -> {out_png}")


def render_hero_gear_sheet(hero_glb: str, head_gear_glb: str, out_name: str):
    cam = clear_and_setup_studio()
    _, hero_objs = import_glb(hero_glb)
    attach_gear_zero_hack(hero_objs, "SOCKET_Head", head_gear_glb)
    attach_gear_zero_hack(hero_objs, "SOCKET_Eyes", "gear_orange_goggles.glb")
    attach_gear_zero_hack(hero_objs, "SOCKET_Back", "gear_brick_pack.glb")
    attach_gear_zero_hack(hero_objs, "SOCKET_HandR", "gear_toy_blaster.glb")
    bpy.context.view_layer.update()
    render_4view_sheet(cam, target=(0.0, 0.0, 1.05), radius=4.1, height=1.2, out_png=os.path.join(QA_DIR, out_name), tile_size=560, lens=58.0)


def render_pokopia_terrain_sheet():
    """Assemble a cozy 5x5 terraced Pokopia diorama strictly from the 6 imported voxel_*.glb blocks + heroes + drone!"""
    cam = clear_and_setup_studio(bg_hex=(0.82, 0.91, 0.98), floor_z=-0.02)

    # Terraced miniature island map: (x, y, z, glb)
    layout = []
    # Base level z=0 (5x5 island)
    for x in range(-2, 3):
        for y in range(-2, 3):
            if y == -2:
                glb = "voxel_sand.glb" if x != 0 else "voxel_water.glb"
            elif y == -1 and x in (0, 1):
                glb = "voxel_water.glb"
            elif y == -1 and x == -1:
                glb = "voxel_step.glb"
            elif y == 0 and x == 0:
                glb = "voxel_stone_bridge.glb"
            elif (x, y) in ((-2, 1), (2, 0), (2, 1)):
                glb = "voxel_flowerbed.glb"
            else:
                glb = "voxel_grass.glb"
            layout.append((x, y, 0.0, glb))

    # Upper terrace z=1.0 on back half (y = 1, 2)
    for x in range(-1, 2):
        layout.append((x, 2, 1.0, "voxel_grass.glb"))
    layout.append((-2, 2, 1.0, "voxel_flowerbed.glb"))
    layout.append((2, 2, 1.0, "voxel_flowerbed.glb"))
    layout.append((-1, 1, 1.0, "voxel_step.glb"))
    layout.append((0, 1, 1.0, "voxel_grass.glb"))
    layout.append((1, 1, 1.0, "voxel_grass.glb"))

    for x, y, z, glb in layout:
        roots, _ = import_glb(glb)
        for r in roots:
            r.location = Vector((float(x), float(y), float(z)))

    # Place Duck (with sun cap + pack + blaster) on upper grass terrace & Capybara (with helmet + goggles) on bridge!
    d_roots, d_all = import_glb("hero_duck.glb")
    attach_gear_zero_hack(d_all, "SOCKET_Head", "gear_sun_cap.glb")
    attach_gear_zero_hack(d_all, "SOCKET_Back", "gear_brick_pack.glb")
    for r in d_roots:
        r.location = Vector((0.35, 1.85, 2.00))
        r.scale = Vector((0.68, 0.68, 0.68))

    c_roots, c_all = import_glb("hero_capybara.glb")
    attach_gear_zero_hack(c_all, "SOCKET_Head", "gear_explorer_helmet.glb")
    attach_gear_zero_hack(c_all, "SOCKET_Eyes", "gear_orange_goggles.glb")
    for r in c_roots:
        r.location = Vector((-1.4, -0.3, 1.00))
        r.rotation_euler = Euler((0, 0, math.radians(24)), "XYZ")
        r.scale = Vector((0.68, 0.68, 0.68))

    dr_roots, _ = import_glb("prop_photo_drone.glb")
    for r in dr_roots:
        r.location = Vector((1.4, -0.6, 2.55))
        r.rotation_euler = Euler((math.radians(8), math.radians(-10), math.radians(-30)), "XYZ")
        r.scale = Vector((0.85, 0.85, 0.85))

    bpy.context.view_layer.update()
    render_4view_sheet(cam, target=(0.0, 0.1, 1.15), radius=8.6, height=4.5, out_png=os.path.join(QA_DIR, "qa_pokopia_terrain_4view.png"), tile_size=600, lens=48.0)


def render_furniture_allies_sheet():
    """Showcase all 12 cozy house furniture GLBs + Pigeon + Penguin + Photo Drone on a warm floor grid from 4 views!"""
    cam = clear_and_setup_studio(bg_hex=(0.95, 0.91, 0.85), floor_z=0.0)

    placements = [
        # Back row (shelves, sofa, desk, lamp)
        ("furn_wood_shelf.glb", (-3.1, 2.2, 0.0), 0),
        ("furn_cozy_sofa.glb", (-0.8, 2.1, 0.0), 0),
        ("furn_study_desk.glb", (1.6, 2.1, 0.0), 0),
        ("furn_star_lamp.glb", (3.2, 2.0, 0.0), 0),
        # Middle row (bookshelf, rug + table + chair, plant, chest)
        ("furn_bookshelf.glb", (-3.0, 0.0, 0.0), 14),
        ("furn_capy_rug.glb", (-0.4, 0.1, 0.0), 0),
        ("furn_round_table.glb", (-0.4, 0.1, 0.05), 0),
        ("furn_wood_chair.glb", (1.2, 0.4, 0.0), -28),
        ("furn_potted_plant.glb", (2.6, 0.4, 0.0), 0),
        ("furn_toy_chest.glb", (3.2, -1.0, 0.0), -18),
        # Front row (picnic mat, macaron stand, pigeon, penguin, photo drone)
        ("furn_picnic_mat.glb", (-1.5, -2.0, 0.0), 0),
        ("furn_macaron_stand.glb", (0.7, -1.8, 0.0), 0),
        ("ally_pigeon.glb", (1.8, -1.7, 0.0), -16),
        ("ally_penguin.glb", (2.9, -2.1, 0.0), -22),
        ("prop_photo_drone.glb", (0.2, -1.0, 1.75), -20),
    ]

    for glb, loc, yaw in placements:
        roots, _ = import_glb(glb)
        for r in roots:
            r.location = Vector(loc)
            r.rotation_euler = Euler((0.0, 0.0, math.radians(yaw)), "XYZ")
            if glb.startswith("ally_"):
                r.scale = Vector((0.72, 0.72, 0.72))

    bpy.context.view_layer.update()
    render_4view_sheet(cam, target=(0.0, 0.1, 0.75), radius=10.8, height=5.8, out_png=os.path.join(QA_DIR, "qa_furniture_allies_4view.png"), tile_size=600, lens=46.0)


def main():
    render_hero_gear_sheet("hero_duck.glb", "gear_sun_cap.glb", "qa_duck_suncap_4view.png")
    render_hero_gear_sheet("hero_duck.glb", "gear_explorer_helmet.glb", "qa_duck_helmet_4view.png")
    render_hero_gear_sheet("hero_capybara.glb", "gear_explorer_helmet.glb", "qa_capy_helmet_4view.png")
    render_hero_gear_sheet("hero_capybara.glb", "gear_sun_cap.glb", "qa_capy_suncap_4view.png")
    render_pokopia_terrain_sheet()
    render_furniture_allies_sheet()


if __name__ == "__main__":
    main()
