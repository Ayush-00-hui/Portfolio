import bpy
import math
import os

OUT_DIR = r"c:\Users\AYUSH\Desktop\Portfolio\public\models"
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, base_color, metallic=0.0, roughness=0.6, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if alpha < 1.0:
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
        bsdf.inputs["Alpha"].default_value = alpha
    return mat


def add_bevel(obj, width=0.025, segments=3):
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


def make_box(name, size, loc, mat, parent=None, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=2)
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def export_glb(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_apply=True,
        export_materials="EXPORT",
    )
    print("EXPORTED:", path)


# 1. ORIGINAL BLOCK-STYLE BUILDER CHARACTER ("Steve"-inspired, non-proprietary)
def build_steve_character():
    clear_scene()
    skin = make_mat("Skin", (0.76, 0.56, 0.42), roughness=0.75)
    hair = make_mat("Hair", (0.22, 0.14, 0.08), roughness=0.85)
    shirt = make_mat("TealShirt", (0.08, 0.52, 0.56), roughness=0.7)
    pants = make_mat("DenimPants", (0.16, 0.24, 0.48), roughness=0.8)
    shoes = make_mat("Shoes", (0.14, 0.14, 0.16), roughness=0.8)
    wood = make_mat("PickWood", (0.42, 0.26, 0.14), roughness=0.8)
    iron = make_mat("PickIron", (0.55, 0.62, 0.68), metallic=0.8, roughness=0.25)

    root = bpy.data.objects.new("SteveRoot", None)
    bpy.context.collection.objects.link(root)

    # Torso pivot at hip (z=0.75)
    torso_pivot = bpy.data.objects.new("TorsoPivot", None)
    torso_pivot.location = (0, 0, 0.75)
    torso_pivot.parent = root
    bpy.context.collection.objects.link(torso_pivot)
    make_box("Torso", (0.5, 0.26, 0.72), (0, 0, 0.36), shirt, parent=torso_pivot, bevel=0.015)

    # Head pivot at neck (z=0.72 relative to torso)
    head_pivot = bpy.data.objects.new("HeadPivot", None)
    head_pivot.location = (0, 0, 0.72)
    head_pivot.parent = torso_pivot
    bpy.context.collection.objects.link(head_pivot)
    make_box("Head", (0.48, 0.48, 0.48), (0, 0, 0.24), skin, parent=head_pivot, bevel=0.02)
    make_box("HairCap", (0.50, 0.50, 0.14), (0, 0.01, 0.44), hair, parent=head_pivot, bevel=0.01)

    # Arms pivoted at shoulders
    for side, sx in (("ArmL", -0.38), ("ArmR", 0.38)):
        arm_piv = bpy.data.objects.new(f"{side}Pivot", None)
        arm_piv.location = (sx, 0, 0.66)
        arm_piv.parent = torso_pivot
        bpy.context.collection.objects.link(arm_piv)
        make_box(f"{side}_Sleeve", (0.22, 0.24, 0.26), (0, 0, -0.13), shirt, parent=arm_piv, bevel=0.01)
        make_box(f"{side}_Forearm", (0.21, 0.22, 0.44), (0, 0, -0.45), skin, parent=arm_piv, bevel=0.01)

        if side == "ArmR":
            pick = bpy.data.objects.new("Pickaxe", None)
            pick.location = (0, -0.15, -0.62)
            pick.parent = arm_piv
            bpy.context.collection.objects.link(pick)
            make_box("PickHandle", (0.06, 0.58, 0.06), (0, -0.22, 0), wood, parent=pick)
            make_box("PickHead", (0.38, 0.08, 0.08), (0, -0.48, 0), iron, parent=pick, bevel=0.01)

    # Legs pivoted at hips
    for side, lx in (("LegL", -0.13), ("LegR", 0.13)):
        leg_piv = bpy.data.objects.new(f"{side}Pivot", None)
        leg_piv.location = (lx, 0, 0.75)
        leg_piv.parent = root
        bpy.context.collection.objects.link(leg_piv)
        make_box(f"{side}_Pants", (0.23, 0.25, 0.60), (0, 0, -0.30), pants, parent=leg_piv, bevel=0.01)
        make_box(f"{side}_Shoe", (0.24, 0.28, 0.15), (0, -0.02, -0.67), shoes, parent=leg_piv, bevel=0.01)

    export_glb("steve_builder.glb")


# 2. ARTICULATED ATHLETIC HUMAN RUNNER (T-shirt, shorts, running shoes)
def build_human_runner():
    clear_scene()
    skin = make_mat("RunnerSkin", (0.72, 0.52, 0.39), roughness=0.65)
    shirt = make_mat("RunnerShirt", (0.06, 0.65, 0.46), roughness=0.62)  # Emerald athletic tee
    shorts = make_mat("RunnerShorts", (0.11, 0.12, 0.15), roughness=0.75)
    shoe = make_mat("RunnerShoe", (0.88, 0.88, 0.90), roughness=0.45)
    hair = make_mat("RunnerHair", (0.09, 0.08, 0.08), roughness=0.8)

    root = bpy.data.objects.new("RunnerRoot", None)
    bpy.context.collection.objects.link(root)

    pelvis = bpy.data.objects.new("Pelvis", None)
    pelvis.location = (0, 0, 0.92)
    pelvis.parent = root
    bpy.context.collection.objects.link(pelvis)

    # Athletic Torso
    bpy.ops.mesh.primitive_cylinder_add(radius=0.17, depth=0.52, location=(0, 0, 0.28))
    torso = bpy.context.active_object
    torso.name = "Torso"
    torso.scale = (1.1, 0.78, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    add_subsurf(torso, 1)
    torso.data.materials.append(shirt)
    torso.parent = pelvis

    # Head
    head_piv = bpy.data.objects.new("Head", None)
    head_piv.location = (0, 0, 0.62)
    head_piv.parent = pelvis
    bpy.context.collection.objects.link(head_piv)

    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.13, location=(0, 0, 0.12))
    hd = bpy.context.active_object
    hd.name = "HeadMesh"
    hd.scale = (0.9, 1.0, 1.12)
    bpy.ops.object.transform_apply(scale=True)
    bpy.ops.object.shade_smooth()
    hd.data.materials.append(skin)
    hd.parent = head_piv

    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.135, location=(0, 0.02, 0.16))
    hr = bpy.context.active_object
    hr.name = "HairMesh"
    hr.scale = (0.92, 0.95, 0.72)
    bpy.ops.object.transform_apply(scale=True)
    bpy.ops.object.shade_smooth()
    hr.data.materials.append(hair)
    hr.parent = head_piv

    # Articulated Arms (UpperArm -> Forearm)
    for side, sx in (("L", -0.23), ("R", 0.23)):
        sh = bpy.data.objects.new(f"Shoulder_{side}", None)
        sh.location = (sx, 0, 0.50)
        sh.parent = pelvis
        bpy.context.collection.objects.link(sh)

        bpy.ops.mesh.primitive_cylinder_add(radius=0.052, depth=0.28, location=(0, 0, -0.14))
        ua = bpy.context.active_object
        ua.name = f"UpperArm_{side}"
        bpy.ops.object.shade_smooth()
        ua.data.materials.append(shirt)
        ua.parent = sh

        el = bpy.data.objects.new(f"Elbow_{side}", None)
        el.location = (0, 0, -0.28)
        el.parent = sh
        bpy.context.collection.objects.link(el)

        bpy.ops.mesh.primitive_cylinder_add(radius=0.044, depth=0.26, location=(0, 0, -0.13))
        fa = bpy.context.active_object
        fa.name = f"Forearm_{side}"
        bpy.ops.object.shade_smooth()
        fa.data.materials.append(skin)
        fa.parent = el

    # Articulated Legs (Hip -> Knee -> Shoe)
    for side, lx in (("L", -0.10), ("R", 0.10)):
        hip = bpy.data.objects.new(f"Hip_{side}", None)
        hip.location = (lx, 0, 0)
        hip.parent = pelvis
        bpy.context.collection.objects.link(hip)

        bpy.ops.mesh.primitive_cylinder_add(radius=0.075, depth=0.40, location=(0, 0, -0.20))
        th = bpy.context.active_object
        th.name = f"Thigh_{side}"
        bpy.ops.object.shade_smooth()
        th.data.materials.append(shorts)
        th.parent = hip

        kn = bpy.data.objects.new(f"Knee_{side}", None)
        kn.location = (0, 0, -0.40)
        kn.parent = hip
        bpy.context.collection.objects.link(kn)

        bpy.ops.mesh.primitive_cylinder_add(radius=0.055, depth=0.40, location=(0, 0, -0.20))
        sn = bpy.context.active_object
        sn.name = f"Shin_{side}"
        bpy.ops.object.shade_smooth()
        sn.data.materials.append(skin)
        sn.parent = kn

        make_box(f"Shoe_{side}", (0.11, 0.22, 0.09), (0, -0.04, -0.44), shoe, parent=kn, bevel=0.025)

    export_glb("human_runner.glb")


# 3. FIXED 3D ULPIN ARCHITECTURAL BUILDING (Matte Concrete, No Overexposure!)
def build_ulpin_building():
    clear_scene()
    concrete = make_mat("ArchConcrete", (0.52, 0.50, 0.47), metallic=0.04, roughness=0.88)
    mullion = make_mat("MullionSteel", (0.16, 0.18, 0.22), metallic=0.75, roughness=0.38)
    glass = make_mat("ArchGlass", (0.28, 0.46, 0.62), metallic=0.1, roughness=0.1, alpha=0.30)

    for f in range(4):
        z_base = f * 0.95
        slab = make_box(f"FloorSlab_{f}", (3.8, 2.8, 0.14), (0, 0, z_base), concrete, bevel=0.015)

        for cx in (-1.75, 0.0, 1.75):
            for cy in (-1.25, 1.25):
                make_box(f"Col_{f}_{cx}_{cy}", (0.14, 0.14, 0.78), (cx, cy, z_base + 0.45), mullion)

        make_box(f"GlassWall_{f}", (3.55, 2.55, 0.72), (0, 0, z_base + 0.45), glass)

    make_box("RoofSlab", (3.9, 2.9, 0.16), (0, 0, 3.8), concrete, bevel=0.02)
    for bx in (-1.2, -0.4, 0.4, 1.2):
        make_box(f"Pergola_{bx}", (0.1, 2.4, 0.1), (bx, 0, 4.18), mullion)

    export_glb("ulpin_building.glb")


# 4. FIXED COMPANION ROBOT (Matte Ceramic, No White Blow-Out!)
def build_companion_robot():
    clear_scene()
    ceramic = make_mat("CeramicShell", (0.72, 0.71, 0.68), metallic=0.08, roughness=0.36)
    dark_metal = make_mat("BrushedBase", (0.16, 0.18, 0.22), metallic=0.85, roughness=0.32)
    visor_mat = make_mat("OLEDVisor", (0.02, 0.02, 0.03), metallic=0.1, roughness=0.08)
    amber_trim = make_mat("AmberTrim", (0.78, 0.48, 0.22), metallic=0.75, roughness=0.28)

    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.78))
    body = bpy.context.active_object
    body.name = "CeramicBody"
    body.scale = (1.15, 0.92, 1.05)
    bpy.ops.object.transform_apply(scale=True)
    add_bevel(body, width=0.24, segments=4)
    add_subsurf(body, levels=1)
    body.data.materials.append(ceramic)

    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -0.44, 0.82))
    visor = bpy.context.active_object
    visor.name = "FaceScreen"
    visor.scale = (0.86, 0.12, 0.56)
    bpy.ops.object.transform_apply(scale=True)
    add_bevel(visor, width=0.04, segments=3)
    bpy.ops.object.shade_smooth()
    visor.data.materials.append(visor_mat)

    for side, sx in (("LeftEar", -0.64), ("RightEar", 0.64)):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.14, depth=0.16, location=(sx, 0, 0.82), rotation=(0, math.pi / 2, 0))
        ear = bpy.context.active_object
        ear.name = side
        add_bevel(ear, width=0.02, segments=2)
        bpy.ops.object.shade_smooth()
        ear.data.materials.append(amber_trim)

    bpy.ops.mesh.primitive_cylinder_add(radius=0.52, depth=0.22, location=(0, 0, 0.22))
    base = bpy.context.active_object
    base.name = "WheelBase"
    add_bevel(base, width=0.03, segments=2)
    bpy.ops.object.shade_smooth()
    base.data.materials.append(dark_metal)

    for wx in (-0.54, 0.54):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.18, depth=0.14, location=(wx, 0, 0.18), rotation=(0, math.pi / 2, 0))
        wheel = bpy.context.active_object
        wheel.name = f"Wheel_{wx}"
        add_bevel(wheel, width=0.02, segments=2)
        bpy.ops.object.shade_smooth()
        wheel.data.materials.append(dark_metal)

    export_glb("companion_robot.glb")


if __name__ == "__main__":
    build_steve_character()
    build_human_runner()
    build_ulpin_building()
    build_companion_robot()
    print("CHARACTER_AND_FIXED_GLBS_DONE")
