"""
generate_robot.py

Generates public/models/companion_robot.glb using Blender 5.3 + Cycles OptiX verification.
Upgrades the Expressive Companion Robot Concept with:
- High-craft beveled ceramic shell, anodized brushed wheel chassis, rubber tread rings,
  chamfered ear rotary couplings, recessed visor bezel, and brass charging pogo contacts
- Illustrative Internal Engineering Concept Sub-Assembly (visible only when Exploded Assembly
  mode is toggled in CompanionRobot.ts): controller PCB + aluminum heatsink, OLED display board,
  acoustic speaker driver, shielded Li-Ion cell block, and brushless dual drive motor housings.
- Offline RTX 5070 Cycles OptiX beauty renders (assembled & exploded concept views).

Run via Blender 5.3:
  "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" --background --python scripts/generate_robot.py
"""

import math
import os
import bpy
from mathutils import Euler, Vector

OUT_DIR = r"c:\Users\AYUSH\Desktop\Portfolio\public\models"
SCRATCH_DIR = r"C:\Users\AYUSH\.gemini\antigravity\brain\d65f2f86-557a-4f8a-a9e5-22686bc855fa\scratch"
PREVIEW_ASSEMBLED = os.path.join(SCRATCH_DIR, "robot_assembled_optix.png")
PREVIEW_EXPLODED = os.path.join(SCRATCH_DIR, "robot_exploded_optix.png")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, base_color, metallic=0.0, roughness=0.5, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_bevel(obj, width=0.02, segments=2):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="Bevel")


def add_subsurf(obj, levels=1):
    mod = obj.modifiers.new(name="Subsurf", type="SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="Subsurf")
    bpy.ops.object.shade_smooth()


def make_box(name, size, loc, mat, parent=None, bevel=0.0, segments=2, smooth=True, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=segments)
    obj.data.materials.append(mat)
    if smooth:
        bpy.ops.object.shade_smooth()
    if parent:
        obj.parent = parent
    return obj


def make_cyl(name, radius, depth, loc, mat, parent=None, rot=(0, 0, 0), verts=28, bevel=0.015):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=2)
    obj.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    if parent:
        obj.parent = parent
    return obj


def build_companion_robot():
    clear_scene()
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(SCRATCH_DIR, exist_ok=True)

    # Midnight Studio material palette (preserving Ceramic / BrushedBase / AmberTrim / OLEDVisor hooks)
    ceramic = make_mat("CeramicShell", (0.82, 0.80, 0.76), metallic=0.04, roughness=0.40)
    dark_metal = make_mat("BrushedBase", (0.13, 0.145, 0.18), metallic=0.84, roughness=0.32)
    rubber_tread = make_mat("WheelRubber", (0.045, 0.048, 0.055), metallic=0.02, roughness=0.88)
    visor_mat = make_mat("OLEDVisor", (0.02, 0.024, 0.03), metallic=0.12, roughness=0.08)
    amber_trim = make_mat("AmberTrim", (0.72, 0.56, 0.36), metallic=0.78, roughness=0.28)
    pcb_mat = make_mat("InternalPCBMat", (0.07, 0.19, 0.13), metallic=0.12, roughness=0.45)
    chip_mat = make_mat("InternalChipMat", (0.05, 0.055, 0.065), metallic=0.22, roughness=0.35)
    copper_mat = make_mat("InternalCopperMat", (0.76, 0.44, 0.24), metallic=0.88, roughness=0.26)
    cell_mat = make_mat("InternalBatteryMat", (0.16, 0.22, 0.28), metallic=0.45, roughness=0.36)

    # Exterior Shell & Chassis
    body = make_box("CeramicBody", (1.16, 0.94, 1.06), (0, 0, 0.78), ceramic, bevel=0.24, segments=4)
    add_subsurf(body, levels=1)

    # Recessed dark anodized visor surround + glossy OLED display plate
    make_box("VisorBezel", (0.94, 0.10, 0.62), (0, -0.42, 0.82), dark_metal, bevel=0.035, segments=2)
    make_box("FaceScreen", (0.86, 0.12, 0.56), (0, -0.44, 0.82), visor_mat, bevel=0.03, segments=3)

    # Machined neck collar & rear bronze cooling grille louver
    make_cyl("NeckCollar", 0.34, 0.10, (0, 0, 0.31), dark_metal, verts=28, bevel=0.012)
    shell_details = []
    for gi, gz in enumerate((0.62, 0.72, 0.82)):
        shell_details.append(make_box(f"Shell_RearVent_{gi}", (0.46, 0.04, 0.035), (0, 0.46, gz), dark_metal, bevel=0.006, segments=1))
    shell_details.append(make_cyl("Shell_RearContactL", 0.032, 0.03, (-0.12, 0.47, 0.48), amber_trim, rot=(math.pi / 2, 0, 0), verts=16, bevel=0.005))
    shell_details.append(make_cyl("Shell_RearContactR", 0.032, 0.03, (0.12, 0.47, 0.48), amber_trim, rot=(math.pi / 2, 0, 0), verts=16, bevel=0.005))

    # Articulated Ear Rotary Joints & Bronze Caps (preserving LeftEar / RightEar names)
    for side, sx, sign in (("Left", -0.64, -1.0), ("Right", 0.64, 1.0)):
        make_cyl(f"{side}Joint", 0.16, 0.09, (sx - sign * 0.06, 0, 0.82), dark_metal, rot=(0, math.pi / 2, 0), verts=24, bevel=0.01)
        make_cyl(f"{side}Ear", 0.135, 0.14, (sx, 0, 0.82), amber_trim, rot=(0, math.pi / 2, 0), verts=24, bevel=0.018)

    # Brushed chassis base + rubber-rimmed differential drive wheels
    make_cyl("WheelBase", 0.52, 0.22, (0, 0, 0.22), dark_metal, verts=32, bevel=0.025)
    for wx in (-0.54, 0.54):
        make_cyl(f"Wheel_{wx}", 0.18, 0.14, (wx, 0, 0.18), rubber_tread, rot=(0, math.pi / 2, 0), verts=28, bevel=0.018)
        make_cyl(f"WheelHub_{wx}", 0.085, 0.155, (wx, 0, 0.18), amber_trim, rot=(0, math.pi / 2, 0), verts=20, bevel=0.008)

    # Illustrative Internal Conceptual Engineering Sub-Assembly (compact interior footprint)
    internal_objs = []

    spine = make_box("Internal_ChassisMast", (0.26, 0.14, 0.54), (0, 0.10, 0.60), dark_metal, bevel=0.008, segments=1)
    internal_objs.append((spine, Vector((0.0, 0.0, 0.0))))

    pcb = make_box("Internal_ControllerPCB", (0.58, 0.46, 0.032), (0, 0.02, 0.78), pcb_mat, bevel=0.006, segments=1)
    soc = make_box("Internal_ComputeSoC", (0.18, 0.18, 0.045), (0, 0.02, 0.818), chip_mat, bevel=0.006, segments=1)
    heatsink = make_box("Internal_HeatsinkFin", (0.20, 0.20, 0.026), (0, 0.02, 0.854), dark_metal, bevel=0.004, segments=1)
    gpio = make_box("Internal_GPIOBank", (0.34, 0.05, 0.036), (0, 0.18, 0.812), copper_mat, bevel=0.003, segments=1)
    internal_objs.extend([
        (pcb, Vector((0.0, 0.0, 0.0))),
        (soc, Vector((0.0, 0.0, 0.0))),
        (heatsink, Vector((0.0, 0.0, 0.0))),
        (gpio, Vector((0.0, 0.0, 0.0))),
    ])

    disp_drv = make_box("Internal_DisplayModule", (0.64, 0.04, 0.40), (0, -0.27, 0.82), chip_mat, bevel=0.008, segments=1)
    disp_coil = make_box("Internal_DisplayRibbon", (0.22, 0.025, 0.12), (0, -0.23, 0.76), copper_mat, bevel=0.003, segments=1)
    internal_objs.extend([(disp_drv, Vector((0.0, -0.34, 0.0))), (disp_coil, Vector((0.0, -0.34, 0.0)))])

    spk_ring = make_cyl("Internal_AcousticDriver", 0.14, 0.07, (0, 0.20, 0.96), dark_metal, rot=(math.pi / 2, 0, 0), verts=22, bevel=0.008)
    spk_coil = make_cyl("Internal_AcousticCoil", 0.065, 0.085, (0, 0.21, 0.96), copper_mat, rot=(math.pi / 2, 0, 0), verts=18, bevel=0.005)
    internal_objs.extend([(spk_ring, Vector((0.0, 0.34, 0.18))), (spk_coil, Vector((0.0, 0.34, 0.18)))])

    battery = make_box("Internal_BatteryPack", (0.46, 0.28, 0.14), (0, 0.04, 0.56), cell_mat, bevel=0.015, segments=2)
    bat_tab = make_box("Internal_BatteryBus", (0.32, 0.06, 0.025), (0, -0.04, 0.64), copper_mat, bevel=0.004, segments=1)
    internal_objs.extend([(battery, Vector((0.0, 0.0, -0.20))), (bat_tab, Vector((0.0, 0.0, -0.20)))])

    motor_l = make_cyl("Internal_MotorL", 0.10, 0.22, (-0.28, 0.0, 0.42), dark_metal, rot=(0, math.pi / 2, 0), verts=20, bevel=0.01)
    motor_r = make_cyl("Internal_MotorR", 0.10, 0.22, (0.28, 0.0, 0.42), dark_metal, rot=(0, math.pi / 2, 0), verts=20, bevel=0.01)
    internal_objs.extend([(motor_l, Vector((-0.24, 0.0, -0.10))), (motor_r, Vector((0.24, 0.0, -0.10)))])

    glb_path = os.path.join(OUT_DIR, "companion_robot.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        export_apply=True,
        export_materials="EXPORT",
    )
    print("EXPORTED_ROBOT_GLB:", glb_path, "SIZE:", os.path.getsize(glb_path))

    # Offline RTX 5070 Cycles OptiX Beauty Renders (Assembled + Exploded Engineering Concept)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    scene.cycles.device = "GPU"
    scene.cycles.samples = 40
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.resolution_x = 1000
    scene.render.resolution_y = 840

    world = bpy.data.worlds.new("RobotStudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.016, 0.018, 0.022, 1.0)
        bg.inputs[1].default_value = 0.7

    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=1.55, depth=0.14, location=(0, 0, -0.07))
    ped = bpy.context.active_object
    ped.data.materials.append(make_mat("PedestalMat", (0.09, 0.10, 0.13), metallic=0.5, roughness=0.45))

    bpy.ops.object.light_add(type="AREA", location=(-1.8, -2.4, 2.5))
    k = bpy.context.active_object
    k.data.energy = 110.0
    k.data.size = 1.6
    k.data.color = (1.0, 0.94, 0.86)
    k.rotation_euler = (Vector((0, 0, 0.72)) - k.location).to_track_quat("-Z", "Y").to_euler()

    bpy.ops.object.light_add(type="AREA", location=(2.2, -1.6, 1.8))
    f = bpy.context.active_object
    f.data.energy = 44.0
    f.data.size = 1.8
    f.data.color = (0.76, 0.86, 1.0)
    f.rotation_euler = (Vector((0, 0, 0.65)) - f.location).to_track_quat("-Z", "Y").to_euler()

    bpy.ops.object.light_add(type="AREA", location=(0.2, 2.3, 1.9))
    r = bpy.context.active_object
    r.data.energy = 68.0
    r.data.size = 1.4
    r.data.color = (0.96, 0.76, 0.48)
    r.rotation_euler = (Vector((0, 0, 0.78)) - r.location).to_track_quat("-Z", "Y").to_euler()

    bpy.ops.object.camera_add(location=(1.65, -2.55, 1.38))
    cam = bpy.context.active_object
    cam.rotation_euler = (Vector((0.0, 0.0, 0.72)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = 45
    scene.camera = cam

    # Beauty render 1: Assembled exterior product render
    for obj, _ in internal_objs:
        obj.hide_render = True
    scene.render.filepath = PREVIEW_ASSEMBLED
    bpy.ops.render.render(write_still=True)
    print("RENDERED_ASSEMBLED:", PREVIEW_ASSEMBLED)

    # Beauty render 2: Exploded Engineering Concept render
    for obj, delta in internal_objs:
        obj.hide_render = False
        if delta.length > 0.001:
            obj.location = Vector(obj.location) + delta
    body.location = Vector(body.location) + Vector((0.0, 0.44, 0.78))
    for sd in shell_details:
        sd.location = Vector(sd.location) + Vector((0.0, 0.44, 0.78))
    for name, d in (
        ("FaceScreen", Vector((0.0, -0.58, 0.0))),
        ("VisorBezel", Vector((0.0, -0.46, 0.0))),
        ("LeftEar", Vector((-0.34, 0.14, 0.36))),
        ("LeftJoint", Vector((-0.24, 0.14, 0.36))),
        ("RightEar", Vector((0.34, 0.14, 0.36))),
        ("RightJoint", Vector((0.24, 0.14, 0.36))),
    ):
        o = bpy.data.objects.get(name)
        if o:
            o.location = Vector(o.location) + d

    cam.location = Vector((2.05, -3.15, 1.72))
    cam.rotation_euler = (Vector((0.0, 0.0, 0.84)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = PREVIEW_EXPLODED
    bpy.ops.render.render(write_still=True)
    print("RENDERED_EXPLODED:", PREVIEW_EXPLODED)


if __name__ == "__main__":
    build_companion_robot()
