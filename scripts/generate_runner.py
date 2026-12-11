r"""
generate_runner.py

Generates a rigged, articulated athletic human runner (public/models/human_runner.glb)
with 6 NLA animation clips: Idle, Start, Run, Turn, Stop, Celebrate.

Run via Blender 5.3:
  "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python scripts/generate_runner.py
"""

import bpy
import math
import os
from mathutils import Euler

OUT_PATH = r"c:\Users\AYUSH\Desktop\Portfolio\public\models\human_runner.glb"
os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, base_color, metallic=0.0, roughness=0.6):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def set_smooth(obj):
    if obj.type == "MESH":
        for poly in obj.data.polygons:
            poly.use_smooth = True


def attach_to_bone(obj, arm_obj, bone_name):
    obj.parent = arm_obj
    obj.parent_type = "BONE"
    obj.parent_bone = bone_name
    # Convert world matrix so object stays in place relative to bone tail
    bone = arm_obj.data.bones[bone_name]
    # In Blender bone parenting, child origin is placed at bone tail;
    # we build meshes in bone-local or world space and compensate via matrix_parent_inverse
    obj.matrix_parent_inverse = (arm_obj.matrix_world @ bone.matrix_local).inverted()


def make_capsule_limb(name, r_top, r_bot, length, mat, segments=14):
    """Creates a tapered limb mesh centered along Z from 0 to -length (or +length)."""
    bpy.ops.mesh.primitive_cone_add(
        vertices=segments,
        radius1=r_bot,
        radius2=r_top,
        depth=length,
        location=(0, 0, length * 0.5),
    )
    obj = bpy.context.active_object
    obj.name = name
    set_smooth(obj)
    obj.data.materials.append(mat)
    return obj


def build_armature():
    arm_data = bpy.data.armatures.new("RunnerArmature")
    arm_obj = bpy.data.objects.new("RunnerRig", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    eb = arm_data.edit_bones

    def add_bone(name, head, tail, parent_name=None, roll=0.0):
        b = eb.new(name)
        b.head = head
        b.tail = tail
        b.roll = roll
        if parent_name:
            b.parent = eb[parent_name]
        return b

    # Blender coords: +Z Up, -Y Forward, +X Left
    add_bone("Root", (0, 0, 0.0), (0, -0.15, 0.0))
    add_bone("Pelvis", (0, 0, 0.94), (0, 0, 1.07), "Root")
    add_bone("Spine", (0, 0, 1.07), (0, 0, 1.27), "Pelvis")
    add_bone("Chest", (0, 0, 1.27), (0, 0, 1.48), "Spine")
    add_bone("Neck", (0, 0, 1.48), (0, 0, 1.56), "Chest")
    add_bone("Head", (0, 0, 1.56), (0, 0, 1.78), "Neck")

    for side, sx in (("L", 1.0), ("R", -1.0)):
        add_bone(
            f"UpperArm_{side}",
            (sx * 0.20, 0.0, 1.43),
            (sx * 0.23, 0.0, 1.15),
            "Chest",
        )
        add_bone(
            f"Forearm_{side}",
            (sx * 0.23, 0.0, 1.15),
            (sx * 0.24, -0.02, 0.89),
            f"UpperArm_{side}",
        )
        add_bone(
            f"Hand_{side}",
            (sx * 0.24, -0.02, 0.89),
            (sx * 0.24, -0.03, 0.79),
            f"Forearm_{side}",
        )

        add_bone(
            f"Thigh_{side}",
            (sx * 0.10, 0.0, 0.94),
            (sx * 0.10, 0.0, 0.52),
            "Pelvis",
        )
        add_bone(
            f"Shin_{side}",
            (sx * 0.10, 0.0, 0.52),
            (sx * 0.10, 0.01, 0.10),
            f"Thigh_{side}",
        )
        add_bone(
            f"Foot_{side}",
            (sx * 0.10, 0.01, 0.10),
            (sx * 0.10, -0.15, 0.03),
            f"Shin_{side}",
        )

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def build_meshes(arm_obj):
    skin = make_mat("RunnerSkin", (0.76, 0.55, 0.42), roughness=0.62)
    shirt = make_mat("RunnerShirt", (0.06, 0.68, 0.48), roughness=0.58)
    shirt_trim = make_mat("RunnerShirtTrim", (0.94, 0.96, 0.95), roughness=0.45)
    shorts = make_mat("RunnerShorts", (0.10, 0.11, 0.14), roughness=0.72)
    shoe_white = make_mat("RunnerShoeWhite", (0.94, 0.94, 0.96), roughness=0.38)
    shoe_accent = make_mat("RunnerShoeAccent", (0.06, 0.68, 0.48), roughness=0.42)
    shoe_sole = make_mat("RunnerShoeSole", (0.14, 0.15, 0.18), roughness=0.75)
    hair = make_mat("RunnerHair", (0.09, 0.08, 0.08), roughness=0.78)
    headband = make_mat("RunnerHeadband", (0.95, 0.95, 0.97), roughness=0.5)

    def place_part(obj, loc, scale=(1, 1, 1), rot=(0, 0, 0), bone_name="Pelvis"):
        obj.location = loc
        obj.scale = scale
        obj.rotation_euler = rot
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        # Keep world position and parent to bone
        obj.parent = arm_obj
        obj.parent_type = "BONE"
        obj.parent_bone = bone_name
        bone = arm_obj.data.bones[bone_name]
        # Matrix of bone tail in armature space
        tail_mat = bone.matrix_local.copy()
        tail_mat.translation = bone.tail_local
        obj.matrix_parent_inverse = (arm_obj.matrix_world @ tail_mat).inverted()

    # Pelvis / Shorts Waist
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.145, depth=0.16)
    pelvis_mesh = bpy.context.active_object
    pelvis_mesh.name = "ShortsWaist"
    set_smooth(pelvis_mesh)
    pelvis_mesh.data.materials.append(shorts)
    place_part(pelvis_mesh, (0, 0, 0.96), scale=(1.12, 0.78, 1.0), bone_name="Pelvis")

    # Lower Torso / Waist T-Shirt
    bpy.ops.mesh.primitive_cone_add(vertices=18, radius1=0.148, radius2=0.162, depth=0.24)
    spine_mesh = bpy.context.active_object
    spine_mesh.name = "TorsoWaist"
    set_smooth(spine_mesh)
    spine_mesh.data.materials.append(shirt)
    place_part(spine_mesh, (0, 0, 1.15), scale=(1.10, 0.75, 1.0), bone_name="Spine")

    # Upper Chest T-Shirt
    bpy.ops.mesh.primitive_cone_add(vertices=18, radius1=0.162, radius2=0.185, depth=0.25)
    chest_mesh = bpy.context.active_object
    chest_mesh.name = "TorsoChest"
    set_smooth(chest_mesh)
    chest_mesh.data.materials.append(shirt)
    place_part(chest_mesh, (0, 0, 1.37), scale=(1.15, 0.76, 1.0), bone_name="Chest")

    # Reflective chest stripe
    bpy.ops.mesh.primitive_cube_add(size=1.0)
    stripe = bpy.context.active_object
    stripe.name = "ChestStripe"
    stripe.data.materials.append(shirt_trim)
    place_part(stripe, (0, -0.135, 1.38), scale=(0.18, 0.02, 0.025), bone_name="Chest")

    # Neck
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.052, depth=0.12)
    neck_mesh = bpy.context.active_object
    neck_mesh.name = "NeckMesh"
    set_smooth(neck_mesh)
    neck_mesh.data.materials.append(skin)
    place_part(neck_mesh, (0, 0, 1.52), bone_name="Neck")

    # Head
    bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=0.105)
    head_mesh = bpy.context.active_object
    head_mesh.name = "HeadMesh"
    set_smooth(head_mesh)
    head_mesh.data.materials.append(skin)
    place_part(head_mesh, (0, -0.01, 1.66), scale=(0.90, 0.98, 1.12), bone_name="Head")

    # Hair Cap
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.109)
    hair_mesh = bpy.context.active_object
    hair_mesh.name = "HairMesh"
    set_smooth(hair_mesh)
    hair_mesh.data.materials.append(hair)
    place_part(hair_mesh, (0, 0.015, 1.70), scale=(0.92, 0.96, 0.72), bone_name="Head")

    # Athletic Headband
    bpy.ops.mesh.primitive_torus_add(major_radius=0.098, minor_radius=0.012, major_segments=20, minor_segments=8)
    band = bpy.context.active_object
    band.name = "Headband"
    set_smooth(band)
    band.data.materials.append(headband)
    place_part(band, (0, -0.005, 1.69), scale=(0.92, 1.0, 1.0), rot=(math.radians(8), 0, 0), bone_name="Head")

    # Arms
    for side, sx in (("L", 1.0), ("R", -1.0)):
        # Sleeve
        bpy.ops.mesh.primitive_cone_add(vertices=14, radius1=0.056, radius2=0.064, depth=0.14)
        sleeve = bpy.context.active_object
        sleeve.name = f"Sleeve_{side}"
        set_smooth(sleeve)
        sleeve.data.materials.append(shirt)
        place_part(sleeve, (sx * 0.21, 0, 1.37), bone_name=f"UpperArm_{side}")

        # Upper Arm Skin
        bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.044, radius2=0.052, depth=0.18)
        uarm = bpy.context.active_object
        uarm.name = f"UpperArmMesh_{side}"
        set_smooth(uarm)
        uarm.data.materials.append(skin)
        place_part(uarm, (sx * 0.225, 0, 1.24), bone_name=f"UpperArm_{side}")

        # Forearm
        bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.035, radius2=0.043, depth=0.26)
        farm = bpy.context.active_object
        farm.name = f"ForearmMesh_{side}"
        set_smooth(farm)
        farm.data.materials.append(skin)
        place_part(farm, (sx * 0.235, -0.01, 1.02), bone_name=f"Forearm_{side}")

        # Hand
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=0.038)
        hand = bpy.context.active_object
        hand.name = f"HandMesh_{side}"
        set_smooth(hand)
        hand.data.materials.append(skin)
        place_part(hand, (sx * 0.24, -0.025, 0.85), scale=(0.75, 0.95, 1.25), bone_name=f"Hand_{side}")

    # Legs & Running Shoes
    for side, sx in (("L", 1.0), ("R", -1.0)):
        # Shorts Leg
        bpy.ops.mesh.primitive_cone_add(vertices=14, radius1=0.082, radius2=0.095, depth=0.24)
        sh_leg = bpy.context.active_object
        sh_leg.name = f"ShortsLeg_{side}"
        set_smooth(sh_leg)
        sh_leg.data.materials.append(shorts)
        place_part(sh_leg, (sx * 0.10, 0, 0.82), bone_name=f"Thigh_{side}")

        # Lower Thigh
        bpy.ops.mesh.primitive_cone_add(vertices=14, radius1=0.062, radius2=0.076, depth=0.22)
        thigh = bpy.context.active_object
        thigh.name = f"ThighMesh_{side}"
        set_smooth(thigh)
        thigh.data.materials.append(skin)
        place_part(thigh, (sx * 0.10, 0, 0.63), bone_name=f"Thigh_{side}")

        # Calf / Shin
        bpy.ops.mesh.primitive_cone_add(vertices=14, radius1=0.044, radius2=0.060, depth=0.40)
        shin = bpy.context.active_object
        shin.name = f"ShinMesh_{side}"
        set_smooth(shin)
        shin.data.materials.append(skin)
        place_part(shin, (sx * 0.10, 0.005, 0.31), bone_name=f"Shin_{side}")

        # Running Shoe Upper
        bpy.ops.mesh.primitive_cube_add(size=1.0)
        shoe_up = bpy.context.active_object
        shoe_up.name = f"ShoeUpper_{side}"
        shoe_up.data.materials.append(shoe_white)
        place_part(shoe_up, (sx * 0.10, -0.055, 0.055), scale=(0.095, 0.22, 0.065), bone_name=f"Foot_{side}")

        # Running Shoe Sole (touches z = 0.0!)
        bpy.ops.mesh.primitive_cube_add(size=1.0)
        sole = bpy.context.active_object
        sole.name = f"ShoeSole_{side}"
        sole.data.materials.append(shoe_sole)
        place_part(sole, (sx * 0.10, -0.055, 0.012), scale=(0.102, 0.23, 0.024), bone_name=f"Foot_{side}")

        # Shoe Heel Accent
        bpy.ops.mesh.primitive_cube_add(size=1.0)
        heel = bpy.context.active_object
        heel.name = f"ShoeAccent_{side}"
        heel.data.materials.append(shoe_accent)
        place_part(heel, (sx * 0.10, 0.035, 0.055), scale=(0.10, 0.05, 0.068), bone_name=f"Foot_{side}")


def pose_bone(arm_obj, bone_name, rot_deg=(0, 0, 0), loc=(0, 0, 0)):
    pb = arm_obj.pose.bones[bone_name]
    pb.rotation_mode = "XYZ"
    pb.rotation_euler = Euler(
        (math.radians(rot_deg[0]), math.radians(rot_deg[1]), math.radians(rot_deg[2])),
        "XYZ",
    )
    pb.location = loc


def keyframe_all_bones(arm_obj, frame):
    for pb in arm_obj.pose.bones:
        pb.keyframe_insert(data_path="rotation_euler", frame=frame)
        pb.keyframe_insert(data_path="location", frame=frame)


def reset_pose(arm_obj):
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = (0, 0, 0)
        pb.location = (0, 0, 0)


def create_nla_clip(arm_obj, name, keyframes_fn, frame_end):
    action = bpy.data.actions.new(name=name)
    if arm_obj.animation_data is None:
        arm_obj.animation_data_create()
    arm_obj.animation_data.action = action

    keyframes_fn(arm_obj)

    # Push to NLA track so glTF exporter exports every clip cleanly
    track = arm_obj.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 1, action)
    strip.frame_end = frame_end
    arm_obj.animation_data.action = None


def anim_idle(arm_obj):
    for f, dz, arm_s, head_x in ((1, 0.0, 2.0, 0.0), (24, 0.012, 4.0, 2.0), (48, 0.0, 2.0, 0.0)):
        reset_pose(arm_obj)
        pose_bone(arm_obj, "Pelvis", loc=(0, 0, dz))
        pose_bone(arm_obj, "Head", rot_deg=(head_x, 0, 0))
        pose_bone(arm_obj, "UpperArm_L", rot_deg=(0, 0, -arm_s))
        pose_bone(arm_obj, "UpperArm_R", rot_deg=(0, 0, arm_s))
        pose_bone(arm_obj, "Forearm_L", rot_deg=(-12, 0, 0))
        pose_bone(arm_obj, "Forearm_R", rot_deg=(-12, 0, 0))
        keyframe_all_bones(arm_obj, f)


def anim_start(arm_obj):
    # Frame 1: standing -> Frame 14: lean forward & push off
    reset_pose(arm_obj)
    keyframe_all_bones(arm_obj, 1)

    reset_pose(arm_obj)
    pose_bone(arm_obj, "Pelvis", rot_deg=(-12, 0, 0), loc=(0, 0, -0.04))
    pose_bone(arm_obj, "Spine", rot_deg=(-10, 0, 0))
    pose_bone(arm_obj, "Thigh_L", rot_deg=(-38, 0, 0))
    pose_bone(arm_obj, "Shin_L", rot_deg=(48, 0, 0))
    pose_bone(arm_obj, "Thigh_R", rot_deg=(28, 0, 0))
    pose_bone(arm_obj, "Shin_R", rot_deg=(22, 0, 0))
    pose_bone(arm_obj, "UpperArm_L", rot_deg=(35, 0, 0))
    pose_bone(arm_obj, "Forearm_L", rot_deg=(-75, 0, 0))
    pose_bone(arm_obj, "UpperArm_R", rot_deg=(-45, 0, 0))
    pose_bone(arm_obj, "Forearm_R", rot_deg=(-85, 0, 0))
    keyframe_all_bones(arm_obj, 14)


def anim_run(arm_obj):
    # 24-frame loop (1.0s at 24fps, scaled dynamically in Three.js)
    # Note: -X rotation swings legs/arms FORWARD (toward -Y in Blender)
    poses = [
        # (frame, pelvis_z, pelvis_yaw, l_thigh, l_shin, l_foot, r_thigh, r_shin, r_foot, l_arm, r_arm)
        (1, -0.02, 5, -44, 24, 10, 34, 62, 18, 42, -46),     # L leg forward strike, R leg trailing
        (7, -0.05, 0, -6, 14, 0, -14, 88, -12, 6, -6),        # L mid-stance (foot flat at ground), R passing
        (13, -0.02, -5, 34, 62, 18, -44, 24, 10, -46, 42),    # R leg forward strike, L leg trailing
        (19, -0.05, 0, -14, 88, -12, -6, 14, 0, -6, 6),       # R mid-stance, L passing
        (25, -0.02, 5, -44, 24, 10, 34, 62, 18, 42, -46),     # Loop back to frame 1
    ]
    for f, pz, pyaw, lt, ls, lf, rt, rs, rf, la, ra in poses:
        reset_pose(arm_obj)
        pose_bone(arm_obj, "Pelvis", rot_deg=(-6, 0, pyaw), loc=(0, 0, pz))
        pose_bone(arm_obj, "Spine", rot_deg=(-8, 0, -pyaw * 0.7))
        pose_bone(arm_obj, "Chest", rot_deg=(-5, 0, -pyaw * 0.6))
        pose_bone(arm_obj, "Head", rot_deg=(10, 0, 0))

        pose_bone(arm_obj, "Thigh_L", rot_deg=(lt, 0, 0))
        pose_bone(arm_obj, "Shin_L", rot_deg=(ls, 0, 0))
        pose_bone(arm_obj, "Foot_L", rot_deg=(lf, 0, 0))

        pose_bone(arm_obj, "Thigh_R", rot_deg=(rt, 0, 0))
        pose_bone(arm_obj, "Shin_R", rot_deg=(rs, 0, 0))
        pose_bone(arm_obj, "Foot_R", rot_deg=(rf, 0, 0))

        pose_bone(arm_obj, "UpperArm_L", rot_deg=(la, 0, -5))
        pose_bone(arm_obj, "Forearm_L", rot_deg=(-85, 0, 0))
        pose_bone(arm_obj, "UpperArm_R", rot_deg=(ra, 0, 5))
        pose_bone(arm_obj, "Forearm_R", rot_deg=(-85, 0, 0))
        keyframe_all_bones(arm_obj, f)


def anim_turn(arm_obj):
    # Subtle banking lean during curved path turns (layered or blended)
    for f, bank in ((1, 0), (10, 10), (20, 0)):
        reset_pose(arm_obj)
        pose_bone(arm_obj, "Pelvis", rot_deg=(-6, bank, 0))
        pose_bone(arm_obj, "Spine", rot_deg=(-6, bank * 0.5, 0))
        pose_bone(arm_obj, "Head", rot_deg=(6, 0, -bank * 0.8))
        keyframe_all_bones(arm_obj, f)


def anim_stop(arm_obj):
    # Deceleration from forward lean to upright idle
    reset_pose(arm_obj)
    pose_bone(arm_obj, "Pelvis", rot_deg=(-8, 0, 0), loc=(0, 0, -0.03))
    pose_bone(arm_obj, "Thigh_L", rot_deg=(-22, 0, 0))
    pose_bone(arm_obj, "Shin_L", rot_deg=(24, 0, 0))
    pose_bone(arm_obj, "Thigh_R", rot_deg=(16, 0, 0))
    pose_bone(arm_obj, "Shin_R", rot_deg=(18, 0, 0))
    pose_bone(arm_obj, "UpperArm_L", rot_deg=(20, 0, 0))
    pose_bone(arm_obj, "Forearm_L", rot_deg=(-55, 0, 0))
    pose_bone(arm_obj, "UpperArm_R", rot_deg=(-20, 0, 0))
    pose_bone(arm_obj, "Forearm_R", rot_deg=(-55, 0, 0))
    keyframe_all_bones(arm_obj, 1)

    reset_pose(arm_obj)
    keyframe_all_bones(arm_obj, 16)


def anim_celebrate(arm_obj):
    # Arms raised in victory + joyful hop
    reset_pose(arm_obj)
    keyframe_all_bones(arm_obj, 1)

    for f, hop in ((10, 0.14), (20, 0.0), (28, 0.10), (36, 0.0)):
        reset_pose(arm_obj)
        pose_bone(arm_obj, "Pelvis", loc=(0, 0, hop))
        pose_bone(arm_obj, "Chest", rot_deg=(8, 0, 0))
        pose_bone(arm_obj, "Head", rot_deg=(15, 0, 0))
        pose_bone(arm_obj, "UpperArm_L", rot_deg=(-145, 0, -18))
        pose_bone(arm_obj, "Forearm_L", rot_deg=(-25, 0, 0))
        pose_bone(arm_obj, "UpperArm_R", rot_deg=(-145, 0, 18))
        pose_bone(arm_obj, "Forearm_R", rot_deg=(-25, 0, 0))
        if hop > 0.05:
            pose_bone(arm_obj, "Thigh_L", rot_deg=(-18, 0, 0))
            pose_bone(arm_obj, "Shin_L", rot_deg=(32, 0, 0))
            pose_bone(arm_obj, "Thigh_R", rot_deg=(-18, 0, 0))
            pose_bone(arm_obj, "Shin_R", rot_deg=(32, 0, 0))
        keyframe_all_bones(arm_obj, f)


def main():
    clear_scene()
    arm_obj = build_armature()
    build_meshes(arm_obj)

    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")

    create_nla_clip(arm_obj, "Idle", anim_idle, 48)
    create_nla_clip(arm_obj, "Start", anim_start, 14)
    create_nla_clip(arm_obj, "Run", anim_run, 25)
    create_nla_clip(arm_obj, "Turn", anim_turn, 20)
    create_nla_clip(arm_obj, "Stop", anim_stop, 16)
    create_nla_clip(arm_obj, "Celebrate", anim_celebrate, 36)

    reset_pose(arm_obj)
    bpy.ops.object.mode_set(mode="OBJECT")

    bpy.ops.export_scene.gltf(
        filepath=OUT_PATH,
        export_format="GLB",
        export_apply=False,
        export_animations=True,
        export_nla_strips=True,
        export_materials="EXPORT",
    )
    print("EXPORTED_HUMAN_RUNNER:", OUT_PATH)


if __name__ == "__main__":
    main()
