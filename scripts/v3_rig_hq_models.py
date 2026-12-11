"""
Pokopia V3 — Automated Blender 5.3 Rigging & 4-Clip NLA Animation Baker for 9 HQ 2K PBR Figurines
Rig hierarchy:
  Root -> Body -> Head
               -> Foot_L / Foot_R
               -> Arm_L / Arm_R

Uses conservative volumetric cosine-falloff skinning weights so chest armor,
backpacks, and front-held shields never tear or clip during Walk / Cheer / Cast.
Preserves original 2K PBR textures and white-balance (1,1,1).

Usage:
  /Applications/Blender.app/Contents/MacOS/Blender -b --python scripts/v3_rig_hq_models.py
  (or pass --single duck_classic_hq.glb to test one model)
"""

import glob
import math
import os
import sys
import bpy
from mathutils import Euler, Vector

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
HQ_DIR = os.path.join(ROOT_DIR, "web", "assets", "v3", "models", "hq")


def smoothstep01(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return 0.5 - 0.5 * math.cos(math.pi * t)


def ramp_in(val: float, edge0: float, edge1: float) -> float:
    if edge1 == edge0:
        return 1.0 if val >= edge1 else 0.0
    return smoothstep01((val - edge0) / (edge1 - edge0))


def ramp_out(val: float, edge0: float, edge1: float) -> float:
    return 1.0 - ramp_in(val, edge0, edge1)


def create_blindbox_armature(name: str, bbox_min: Vector, bbox_max: Vector):
    """Create Root -> Body -> Head + Foot_L/R + Arm_L/R armature scaled to normalized figurine."""
    arm_data = bpy.data.armatures.new(f"{name}_ArmatureData")
    arm_obj = bpy.data.objects.new(f"{name}_Armature", arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    eb = arm_data.edit_bones

    def add_bone(bname, head, tail, parent=None):
        b = eb.new(bname)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent is not None:
            b.parent = parent
        return b

    root = add_bone("Root", (0.0, 0.0, 0.0), (0.0, 0.0, 0.14))
    body = add_bone("Body", (0.0, 0.0, 0.14), (0.0, 0.0, 0.56), root)
    add_bone("Head", (0.0, 0.0, 0.56), (0.0, 0.0, 0.94), body)

    foot_x = max(0.11, min(0.16, (bbox_max.x - bbox_min.x) * 0.18))
    add_bone("Foot_L", (+foot_x, 0.0, 0.20), (+foot_x, -0.06, 0.02), body)
    add_bone("Foot_R", (-foot_x, 0.0, 0.20), (-foot_x, -0.06, 0.02), body)

    arm_x = max(0.22, min(0.29, (bbox_max.x - bbox_min.x) * 0.34))
    add_bone("Arm_L", (+arm_x, 0.0, 0.50), (+arm_x + 0.10, -0.04, 0.34), body)
    add_bone("Arm_R", (-arm_x, 0.0, 0.50), (-arm_x - 0.10, -0.04, 0.34), body)

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def assign_conservative_weights(mesh_obj, arm_obj):
    """Assign smooth, tear-free volumetric weights directly to vertex groups."""
    bone_names = ["Root", "Body", "Head", "Foot_L", "Foot_R", "Arm_L", "Arm_R"]
    vgroups = {}
    for bname in bone_names:
        vg = mesh_obj.vertex_groups.get(bname) or mesh_obj.vertex_groups.new(name=bname)
        vgroups[bname] = vg

    mw = mesh_obj.matrix_world
    verts = mesh_obj.data.vertices

    for v in verts:
        p = mw @ v.co
        x, y, z = p.x, p.y, p.z

        # 1. Head: smooth transition across neck/collar Z = [0.50, 0.64]
        w_head = ramp_in(z, 0.50, 0.64)

        # 2. Feet: Z <= 0.25 with clean left/right split around X = ±0.02..0.07
        w_foot_z = ramp_out(z, 0.15, 0.25)
        w_foot_l = w_foot_z * ramp_in(x, 0.015, 0.075)
        w_foot_r = w_foot_z * ramp_in(-x, 0.015, 0.075)

        # 3. Arms: conservative outer lateral envelope so chest armor & front shield stay intact!
        w_arm_z = ramp_in(z, 0.23, 0.31) * ramp_out(z, 0.51, 0.59)
        # Front shield / chest-hugging attenuation when Y < -0.10 and |X| < 0.34
        front_shield_damp = 0.45 if (y < -0.10 and abs(x) < 0.34) else 0.72
        w_arm_l = w_arm_z * ramp_in(x, 0.22, 0.31) * front_shield_damp
        w_arm_r = w_arm_z * ramp_in(-x, 0.22, 0.31) * front_shield_damp

        # 4. Body absorbs the remainder so total weight == 1.0
        used = w_head + w_foot_l + w_foot_r + w_arm_l + w_arm_r
        if used > 1.0:
            inv = 1.0 / used
            w_head *= inv
            w_foot_l *= inv
            w_foot_r *= inv
            w_arm_l *= inv
            w_arm_r *= inv
            w_body = 0.0
        else:
            w_body = 1.0 - used

        weights = {
            "Body": w_body,
            "Head": w_head,
            "Foot_L": w_foot_l,
            "Foot_R": w_foot_r,
            "Arm_L": w_arm_l,
            "Arm_R": w_arm_r,
        }
        for bname, w in weights.items():
            if w > 0.0005:
                vgroups[bname].add([v.index], w, "REPLACE")

    # Parent mesh to armature with Armature modifier
    mesh_obj.parent = arm_obj
    mod = mesh_obj.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm_obj
    mod.use_vertex_groups = True


def _push_armature_nla(arm_obj, clip_name: str, frame_start: int, frame_end: int):
    if not arm_obj.animation_data or not arm_obj.animation_data.action:
        return
    act = arm_obj.animation_data.action
    act.name = f"{clip_name}_{arm_obj.name}"
    track = arm_obj.animation_data.nla_tracks.new()
    track.name = clip_name
    strip = track.strips.new(clip_name, frame_start, act)
    strip.action_frame_start = frame_start
    strip.action_frame_end = frame_end
    arm_obj.animation_data.action = None


def author_hq_nla_animations(arm_obj):
    """Author 4 crisp NLA clips (Idle, Walk, Cheer, Cast) on the rigged HQ Armature."""
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm_obj.pose.bones

    for b in pb:
        b.rotation_mode = "XYZ"

    def reset_pose():
        for b in pb:
            b.location = Vector((0.0, 0.0, 0.0))
            b.rotation_euler = Euler((0.0, 0.0, 0.0), "XYZ")
            b.scale = Vector((1.0, 1.0, 1.0))

    def key_bone(bname, frame, loc=None, rot_deg=None, scale=None):
        b = pb[bname]
        if loc is not None:
            b.location = Vector(loc)
            b.keyframe_insert(data_path="location", frame=frame)
        if rot_deg is not None:
            b.rotation_euler = Euler([math.radians(a) for a in rot_deg], "XYZ")
            b.keyframe_insert(data_path="rotation_euler", frame=frame)
        if scale is not None:
            b.scale = Vector(scale)
            b.keyframe_insert(data_path="scale", frame=frame)

    # 1. Idle (1..48): gentle breathing, subtle head nod, soft arm sway
    reset_pose()
    for f, bz, sy, head_x, arm_z in [
        (1, 0.000, 1.000, 0.0, 0.0),
        (24, 0.014, 1.022, 3.0, 4.5),
        (48, 0.000, 1.000, 0.0, 0.0),
    ]:
        key_bone("Body", f, loc=(0.0, bz, 0.0), scale=(1.0 / math.sqrt(sy), sy, 1.0 / math.sqrt(sy)))
        key_bone("Head", f, rot_deg=(head_x, 0.0, 0.0))
        key_bone("Arm_L", f, rot_deg=(0.0, 0.0, -arm_z))
        key_bone("Arm_R", f, rot_deg=(0.0, 0.0, +arm_z))
    _push_armature_nla(arm_obj, "Idle", 1, 48)

    # 2. Walk (1..24): bouncy Pokopia waddle + alternating Foot_L/Foot_R + counter-arm swing
    reset_pose()
    for f, bz, waddle_z, fl_x, fr_x, arm_x in [
        (1, 0.000, +4.5, -18.0, +16.0, +12.0),
        (7, 0.032, 0.0, 0.0, 0.0, 0.0),
        (13, 0.000, -4.5, +16.0, -18.0, -12.0),
        (19, 0.032, 0.0, 0.0, 0.0, 0.0),
        (24, 0.000, +4.5, -18.0, +16.0, +12.0),
    ]:
        key_bone("Body", f, loc=(0.0, bz, 0.0), rot_deg=(-3.0, 0.0, waddle_z))
        key_bone("Head", f, rot_deg=(2.0, 0.0, -waddle_z * 0.55))
        key_bone("Foot_L", f, rot_deg=(fl_x, 0.0, 0.0))
        key_bone("Foot_R", f, rot_deg=(fr_x, 0.0, 0.0))
        key_bone("Arm_L", f, rot_deg=(arm_x, 0.0, 0.0))
        key_bone("Arm_R", f, rot_deg=(-arm_x, 0.0, 0.0))
    _push_armature_nla(arm_obj, "Walk", 1, 24)

    # 3. Cheer (1..36): joyful hop + raised arms + happy head tilt
    reset_pose()
    for f, bz, roll_z, head_x, arm_up, foot_tuck in [
        (1, 0.000, 0.0, 0.0, 0.0, 0.0),
        (6, -0.025, 0.0, 4.0, -6.0, 0.0),
        (14, 0.145, +4.0, -7.0, +24.0, 14.0),
        (22, 0.115, -4.0, -5.0, +20.0, 10.0),
        (30, -0.010, 0.0, 2.0, +6.0, 0.0),
        (36, 0.000, 0.0, 0.0, 0.0, 0.0),
    ]:
        key_bone("Body", f, loc=(0.0, bz, 0.0), rot_deg=(0.0, 0.0, roll_z))
        key_bone("Head", f, rot_deg=(head_x, 0.0, -roll_z * 0.6))
        key_bone("Arm_L", f, rot_deg=(0.0, 0.0, +arm_up))
        key_bone("Arm_R", f, rot_deg=(0.0, 0.0, -arm_up))
        key_bone("Foot_L", f, rot_deg=(foot_tuck, 0.0, 0.0))
        key_bone("Foot_R", f, rot_deg=(foot_tuck, 0.0, 0.0))
    _push_armature_nla(arm_obj, "Cheer", 1, 36)

    # 4. Cast (1..28): aim & blaster recoil kick
    reset_pose()
    for f, pitch_x, yaw_y, ar_x, bz in [
        (1, 0.0, 0.0, 0.0, 0.000),
        (8, -4.0, +10.0, -16.0, 0.012),
        (14, +6.0, +14.0, -26.0, -0.018),
        (22, -2.0, +6.0, -10.0, 0.008),
        (28, 0.0, 0.0, 0.0, 0.000),
    ]:
        key_bone("Body", f, loc=(0.0, bz, 0.0), rot_deg=(pitch_x, yaw_y, 0.0))
        key_bone("Head", f, rot_deg=(-pitch_x * 0.5, -yaw_y * 0.4, 0.0))
        key_bone("Arm_R", f, rot_deg=(ar_x, 0.0, -6.0))
        key_bone("Arm_L", f, rot_deg=(6.0, 0.0, 6.0))
    _push_armature_nla(arm_obj, "Cast", 1, 28)

    reset_pose()
    bpy.ops.object.mode_set(mode="OBJECT")


def rig_single_hq_glb(src_path: str, dst_path: str):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    bpy.ops.import_scene.gltf(filepath=src_path)
    bpy.context.view_layer.update()

    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError(f"No mesh found in {src_path}")
    mesh_obj = meshes[0]

    # Bake any existing node transform into mesh vertices so armature & mesh share clean origin
    bpy.context.view_layer.objects.active = mesh_obj
    mesh_obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    pts = [v.co for v in mesh_obj.data.vertices]
    bbox_min = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    bbox_max = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))

    # Clear any pre-existing vertex groups or animation data
    mesh_obj.vertex_groups.clear()
    mesh_obj.modifiers.clear()
    mesh_obj.animation_data_clear()

    base_name = os.path.splitext(os.path.basename(src_path))[0]
    arm_obj = create_blindbox_armature(base_name, bbox_min, bbox_max)
    assign_conservative_weights(mesh_obj, arm_obj)
    author_hq_nla_animations(arm_obj)

    export_kwargs = dict(
        filepath=dst_path,
        export_format="GLB",
        use_selection=False,
        export_apply=False,
        export_texcoords=True,
        export_normals=True,
        export_tangents=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
        export_skins=True,
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_nla_strips_merged_animation_name="",
        export_bake_animation=True,
        export_frame_step=2,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=12,
        export_draco_texcoord_quantization=12,
    )
    valid_props = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
    safe_kwargs = {k: v for k, v in export_kwargs.items() if k in valid_props}
    bpy.ops.export_scene.gltf(**safe_kwargs)

    kb = os.path.getsize(dst_path) / 1024.0
    print(f"[HQ-RIGGED] {os.path.basename(dst_path):26s} ({kb:7.1f} KB)")


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    src_dir = HQ_DIR
    single_file = None
    for i, a in enumerate(argv):
        if a == "--src-dir" and i + 1 < len(argv):
            src_dir = argv[i + 1]
        elif a == "--single" and i + 1 < len(argv):
            single_file = argv[i + 1]

    files = (
        [os.path.join(src_dir, single_file)]
        if single_file
        else sorted(glob.glob(os.path.join(src_dir, "*.glb")))
    )
    for src in files:
        dst = os.path.join(HQ_DIR, os.path.basename(src))
        rig_single_hq_glb(src, dst)


if __name__ == "__main__":
    main()
