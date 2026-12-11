"""
Blender 4.x 离线正交精灵图集一键烘焙脚本（可选进阶升级管线）
用途：将腾讯混元3D / Tripo3D / Meshy 导出的积木鸭与换装配件 .glb 模型，
     以固定 25° 俯角正交机位（Orthographic Camera）批量渲染为像素级锚点对齐的
     256x256 透明 PNG 纸娃娃切片，直接替换进 `miniprogram/assets/art/` 与 `spriteManifest`。

运行方式：
  blender --background --python scripts/blender_bake_sprites.py -- --input model.glb --out miniprogram/assets/art/baked
"""
import argparse
import math
import os
import sys

try:
    import bpy
except ImportError:
    print("请在 Blender 内通过 `blender --background --python scripts/blender_bake_sprites.py` 运行本脚本。")
    sys.exit(0)


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, help="输入 GLB/GLTF 3D 模型路径")
    parser.add_argument("--out", default="baked_sprites", help="透明 PNG 精灵输出目录")
    parser.add_argument("--size", type=int, default=256, help="输出单帧边长像素（默认 256）")
    return parser.parse_args(argv)


def setup_scene(size):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT" if hasattr(scene, "eevee") else "CYCLES"
    scene.render.resolution_x = size
    scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.film_transparent = True  # 强制透明通道，供 Canvas 2D 纸娃娃分层叠加

    # 2.5D 25° 俯角正交相机（与浮岛视口 100% 透视统一）
    cam_data = bpy.data.cameras.new("OrthoSpriteCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 2.8
    cam_obj = bpy.data.objects.new("OrthoSpriteCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = (0.0, -5.0, 2.35)
    cam_obj.rotation_euler = (math.radians(65.0), 0.0, 0.0)
    scene.camera = cam_obj

    # 柔和三点潮玩手办布光
    for name, loc, energy in [
        ("KeyLight", (3.2, -3.5, 4.5), 420.0),
        ("FillLight", (-3.5, -2.2, 2.5), 180.0),
        ("RimLight", (0.0, 3.8, 3.8), 260.0),
    ]:
        light_data = bpy.data.lights.new(name=name, type="AREA")
        light_data.energy = energy
        light_data.size = 2.5
        light_obj = bpy.data.objects.new(name=name, object_data=light_data)
        scene.collection.objects.link(light_obj)
        light_obj.location = loc


def bake_layers(input_glb, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    bpy.ops.import_scene.gltf(filepath=input_glb)

    # 按部件命名约定自动分图层烘焙（素体 + 头饰 + 护目镜 + 背包 + 彩弹发射器）
    layer_keywords = {
        "duck_base": ["body", "duck", "base"],
        "gear_helmet": ["helmet", "cap", "hat"],
        "gear_goggles": ["goggles", "glasses"],
        "gear_backpack": ["backpack", "pack", "bag"],
        "gear_blaster": ["blaster", "gun", "launcher"],
    }

    mesh_objs = [o for o in bpy.data.objects if o.type == "MESH"]

    # 1. 全装合体预览帧（正面 + 3/4 射击视角）
    for angle_name, deg in [("front", 0), ("aim_right", -22)]:
        for obj in mesh_objs:
            obj.hide_render = False
            obj.rotation_euler.z = math.radians(deg)
        bpy.context.scene.render.filepath = os.path.join(out_dir, f"hero_full_{angle_name}.png")
        bpy.ops.render.render(write_still=True)

    # 2. 纸娃娃独立透明图层烘焙（像素锚点 100% 对齐）
    for layer_name, keys in layer_keywords.items():
        matched = False
        for obj in mesh_objs:
            name_low = obj.name.lower()
            is_match = any(k in name_low for k in keys)
            obj.hide_render = not is_match
            obj.rotation_euler.z = math.radians(-22)
            if is_match:
                matched = True
        if matched:
            bpy.context.scene.render.filepath = os.path.join(out_dir, f"{layer_name}.png")
            bpy.ops.render.render(write_still=True)

    print(f"烘焙完成！输出目录：{out_dir}")


if __name__ == "__main__":
    args = parse_args()
    setup_scene(args.size)
    bake_layers(args.input, args.out)
