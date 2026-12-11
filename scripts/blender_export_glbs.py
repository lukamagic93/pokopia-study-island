"""
Export all real Blender 3D characters, 3D gear, 3D props, and 3D worlds
from lego_trio_studio.blend and scenes3d_studio.blend into optimized GLB files
for real-time Three.js WebGL rendering in web/models/.
"""
import os
import sys
import bpy
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(SCRIPT_DIR)
OUT_DIR = os.path.join(PROJECT_ROOT, "web", "models")
os.makedirs(OUT_DIR, exist_ok=True)


def lower_subsurf_for_realtime(objs, max_level=1):
    for obj in objs:
        if obj.type != "MESH":
            continue
        poly_count = len(obj.data.polygons) if obj.data else 0
        for mod in obj.modifiers:
            if mod.type == "SUBSURF":
                lvl = 0 if poly_count > 1000 else min(mod.levels, max_level)
                mod.levels = lvl
                mod.render_levels = lvl
            elif mod.type == "BEVEL":
                mod.segments = min(mod.segments, 2)


def get_world_bbox_min_max(objs):
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    depsgraph = bpy.context.evaluated_depsgraph_get()
    found = False
    for obj in objs:
        if obj.type != "MESH":
            continue
        eval_obj = obj.evaluated_get(depsgraph)
        for corner in eval_obj.bound_box:
            wc = eval_obj.matrix_world @ Vector(corner)
            min_v.x = min(min_v.x, wc.x)
            min_v.y = min(min_v.y, wc.y)
            min_v.z = min(min_v.z, wc.z)
            max_v.x = max(max_v.x, wc.x)
            max_v.y = max(max_v.y, wc.y)
            max_v.z = max(max_v.z, wc.z)
            found = True
    return (min_v, max_v) if found else (Vector((0, 0, 0)), Vector((0, 0, 0)))


def export_collection_glb(collection_name, out_filename, recenter_xy=True, ground_z=True, subsurf_level=1):
    col = bpy.data.collections.get(collection_name)
    if col is None:
        print(f"[WARN] Collection not found: {collection_name}")
        return

    # Make sure collection is visible & selectable for export
    col.hide_viewport = False
    col.hide_render = False
    objs = list(col.all_objects)
    for o in objs:
        o.hide_viewport = False
        o.hide_set(False)
        o.hide_render = False

    lower_subsurf_for_realtime(objs, max_level=subsurf_level)
    bpy.context.view_layer.update()

    # Record original root locations so we can restore after centered export
    roots = [o for o in objs if o.parent is None or o.parent not in objs]
    orig_locs = {r: r.location.copy() for r in roots}

    if recenter_xy or ground_z:
        min_v, max_v = get_world_bbox_min_max(objs)
        dx = -0.5 * (min_v.x + max_v.x) if recenter_xy else 0.0
        dy = -0.5 * (min_v.y + max_v.y) if recenter_xy else 0.0
        dz = -min_v.z if ground_z else 0.0
        for r in roots:
            r.location.x += dx
            r.location.y += dy
            r.location.z += dz
        bpy.context.view_layer.update()

    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)

    out_path = os.path.join(OUT_DIR, out_filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
    )

    # Restore original positions
    for r, loc in orig_locs.items():
        r.location = loc
    bpy.context.view_layer.update()

    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"[OK] {collection_name} -> {out_filename} ({size_kb:.1f} KB)")


def main():
    mode = sys.argv[-1] if len(sys.argv) > 1 else ""
    if mode == "characters":
        export_collection_glb("Hero_Duck", "hero_duck.glb", recenter_xy=True, ground_z=True, subsurf_level=1)
        export_collection_glb("Hero_Capybara", "hero_capybara.glb", recenter_xy=True, ground_z=True, subsurf_level=1)
        export_collection_glb("Hero_Pigeon", "ally_pigeon.glb", recenter_xy=True, ground_z=True, subsurf_level=1)
        export_collection_glb("Hero_Penguin", "ally_penguin.glb", recenter_xy=True, ground_z=True, subsurf_level=1)
        export_collection_glb("Gear_Cap", "gear_cap.glb", recenter_xy=True, ground_z=True, subsurf_level=1)
        export_collection_glb("Gear_Goggles", "gear_goggles.glb", recenter_xy=True, ground_z=True, subsurf_level=1)
        export_collection_glb("Gear_Backpack", "gear_backpack.glb", recenter_xy=True, ground_z=True, subsurf_level=1)
    elif mode == "scenes":
        export_collection_glb("Prop_QuestionBlock", "prop_question_block.glb", recenter_xy=True, ground_z=True, subsurf_level=1)
        export_collection_glb("Prop_GreenPipe", "prop_green_pipe.glb", recenter_xy=True, ground_z=True, subsurf_level=1)
        export_collection_glb("Prop_TreasureChest", "prop_treasure_chest.glb", recenter_xy=True, ground_z=True, subsurf_level=1)
        export_collection_glb("Prop_SlimeShield", "prop_slime_shield.glb", recenter_xy=True, ground_z=True, subsurf_level=1)
        export_collection_glb("World_ChineseForest", "world_chinese.glb", recenter_xy=True, ground_z=False, subsurf_level=1)
        export_collection_glb("World_MathWorkshop", "world_math.glb", recenter_xy=True, ground_z=False, subsurf_level=1)
        export_collection_glb("World_EnglishStation", "world_english.glb", recenter_xy=True, ground_z=False, subsurf_level=1)
        export_collection_glb("World_ChemistryLab", "world_science.glb", recenter_xy=True, ground_z=False, subsurf_level=1)
        export_collection_glb("World_PinyinForge", "world_pinyin.glb", recenter_xy=True, ground_z=False, subsurf_level=1)


if __name__ == "__main__":
    main()
