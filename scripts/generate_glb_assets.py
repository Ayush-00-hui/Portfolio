import bpy
import bmesh
import math
import os

OUT_DIR = r"c:\Users\AYUSH\Desktop\Portfolio\public\models"
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, base_color, metallic=0.0, roughness=0.5, emission=None, transmission=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if alpha < 1.0:
        mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "HASHED"
        bsdf.inputs["Alpha"].default_value = alpha
    if emission:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
            bsdf.inputs["Emission Strength"].default_value = 1.2
    if transmission > 0 and "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    return mat


def add_bevel(obj, width=0.03, segments=3):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="Bevel")


def add_subsurf(obj, levels=2):
    mod = obj.modifiers.new(name="Subsurf", type="SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="Subsurf")
    bpy.ops.object.shade_smooth()


def export_glb(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_apply=True,
        export_materials="EXPORT",
    )
    print("EXPORTED:", path)


# 1. HERO AA MONOGRAM (Polished Liquid Chrome + Brushed Titanium)
def build_hero_monogram():
    clear_scene()
    chrome = make_mat("LiquidChrome", (0.88, 0.91, 0.96), metallic=1.0, roughness=0.08)
    titanium = make_mat("BrushedTitanium", (0.24, 0.26, 0.30), metallic=0.92, roughness=0.26)
    amber_accent = make_mat("WarmAmber", (0.85, 0.54, 0.24), metallic=0.85, roughness=0.2)

    def make_chevron(name, ox, oz):
        curve_data = bpy.data.curves.new(name, type="CURVE")
        curve_data.dimensions = "2D"
        curve_data.extrude = 0.14
        curve_data.bevel_depth = 0.028
        curve_data.bevel_resolution = 4
        curve_data.fill_mode = "BOTH"

        pts = [
            (-0.48, -0.68), (-0.26, -0.68), (0.0, 0.22),
            (0.26, -0.68), (0.48, -0.68), (0.08, 0.72),
            (-0.08, 0.72)
        ]
        spline = curve_data.splines.new("POLY")
        spline.points.add(len(pts) - 1)
        for i, (x, y) in enumerate(pts):
            spline.points[i].co = (x, y, 0, 1)
        spline.use_cyclic_u = True

        obj = bpy.data.objects.new(name, curve_data)
        bpy.context.collection.objects.link(obj)
        obj.location = (ox, 0, oz)
        obj.rotation_euler = (math.pi / 2, 0, 0)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.convert(target="MESH")
        obj.data.materials.append(chrome)
        return obj

    make_chevron("AA_Left", -0.26, 0.05)
    make_chevron("AA_Right", 0.26, -0.05)

    # Sculpted Outer Architectural Frame Ring
    bpy.ops.mesh.primitive_torus_add(
        major_radius=1.32, minor_radius=0.055,
        major_segments=64, minor_segments=18,
        location=(0, 0, 0)
    )
    frame = bpy.context.active_object
    frame.name = "SculptedFrame"
    bpy.ops.object.shade_smooth()
    frame.data.materials.append(titanium)

    bpy.ops.mesh.primitive_torus_add(
        major_radius=1.12, minor_radius=0.018,
        major_segments=64, minor_segments=12,
        location=(0, 0, 0)
    )
    inner = bpy.context.active_object
    inner.name = "InnerAccent"
    inner.rotation_euler = (0.35, 0.45, 0)
    bpy.ops.object.shade_smooth()
    inner.data.materials.append(amber_accent)

    export_glb("hero_monogram.glb")


# 2. FLAGSHIP SMARTPHONE MOCKUP
def build_smartphone():
    clear_scene()
    rail_mat = make_mat("TitaniumRail", (0.42, 0.44, 0.48), metallic=0.95, roughness=0.2)
    bezel_mat = make_mat("GlossyBlack", (0.03, 0.03, 0.04), metallic=0.2, roughness=0.08)
    screen_mat = make_mat("PhoneScreen", (1.0, 1.0, 1.0), metallic=0.0, roughness=0.12)

    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0))
    body = bpy.context.active_object
    body.name = "PhoneBody"
    body.scale = (0.82, 1.72, 0.08)
    bpy.ops.object.transform_apply(scale=True)
    add_bevel(body, width=0.045, segments=4)
    bpy.ops.object.shade_smooth()
    body.data.materials.append(rail_mat)

    # Front glass bezel
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.038))
    bezel = bpy.context.active_object
    bezel.name = "FrontBezel"
    bezel.scale = (0.76, 1.66, 0.012)
    bpy.ops.object.transform_apply(scale=True)
    add_bevel(bezel, width=0.025, segments=3)
    bezel.data.materials.append(bezel_mat)

    # Screen plane
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0.046))
    scr = bpy.context.active_object
    scr.name = "PhoneScreenMesh"
    scr.scale = (0.72, 1.58, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    scr.data.materials.append(screen_mat)

    # Dynamic Island pill
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.72, 0.048))
    pill = bpy.context.active_object
    pill.name = "CameraIsland"
    pill.scale = (0.18, 0.045, 0.008)
    bpy.ops.object.transform_apply(scale=True)
    add_bevel(pill, width=0.015, segments=2)
    pill.data.materials.append(bezel_mat)

    export_glb("smartphone.glb")


# 3. 3D ULPIN ARCHITECTURAL BUILDING
def build_ulpin_building():
    clear_scene()
    concrete = make_mat("ArchConcrete", (0.74, 0.72, 0.68), metallic=0.05, roughness=0.72)
    dark_steel = make_mat("MullionSteel", (0.16, 0.18, 0.22), metallic=0.85, roughness=0.3)
    glass = make_mat("ArchGlass", (0.45, 0.72, 0.92), metallic=0.1, roughness=0.06, alpha=0.36)

    for f in range(4):
        z_base = f * 0.95
        # Floor slab
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, z_base))
        slab = bpy.context.active_object
        slab.name = f"FloorSlab_{f}"
        slab.scale = (3.8, 2.8, 0.14)
        bpy.ops.object.transform_apply(scale=True)
        add_bevel(slab, width=0.018, segments=2)
        slab.data.materials.append(concrete)

        # 6 Perimeter Structural Columns
        for cx in (-1.75, 0.0, 1.75):
            for cy in (-1.25, 1.25):
                bpy.ops.mesh.primitive_cube_add(size=1, location=(cx, cy, z_base + 0.45))
                col = bpy.context.active_object
                col.name = f"Col_{f}_{cx}_{cy}"
                col.scale = (0.14, 0.14, 0.78)
                bpy.ops.object.transform_apply(scale=True)
                col.data.materials.append(dark_steel)

        # Glass Curtain Enclosure
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, z_base + 0.45))
        gl = bpy.context.active_object
        gl.name = f"GlassWall_{f}"
        gl.scale = (3.55, 2.55, 0.72)
        bpy.ops.object.transform_apply(scale=True)
        gl.data.materials.append(glass)

    # Rooftop Slab + Architectural Pergola
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 3.8))
    roof = bpy.context.active_object
    roof.name = "RoofSlab"
    roof.scale = (3.9, 2.9, 0.16)
    bpy.ops.object.transform_apply(scale=True)
    add_bevel(roof, width=0.02, segments=2)
    roof.data.materials.append(concrete)

    for bx in (-1.2, -0.4, 0.4, 1.2):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(bx, 0, 4.18))
        beam = bpy.context.active_object
        beam.name = f"Pergola_{bx}"
        beam.scale = (0.1, 2.4, 0.1)
        bpy.ops.object.transform_apply(scale=True)
        beam.data.materials.append(dark_steel)

    export_glb("ulpin_building.glb")


# 4. EXPRESSIVE COMPANION ROBOT
def build_companion_robot():
    clear_scene()
    ceramic = make_mat("CeramicShell", (0.90, 0.89, 0.86), metallic=0.1, roughness=0.24)
    dark_metal = make_mat("BrushedBase", (0.14, 0.15, 0.18), metallic=0.88, roughness=0.28)
    visor_mat = make_mat("OLEDVisor", (0.02, 0.02, 0.03), metallic=0.1, roughness=0.06)
    amber_trim = make_mat("AmberTrim", (0.85, 0.54, 0.24), metallic=0.8, roughness=0.22)

    # Smooth rounded ovoid body
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.78))
    body = bpy.context.active_object
    body.name = "CeramicBody"
    body.scale = (1.15, 0.92, 1.05)
    bpy.ops.object.transform_apply(scale=True)
    add_bevel(body, width=0.24, segments=4)
    add_subsurf(body, levels=1)
    body.data.materials.append(ceramic)

    # Glossy black front OLED visor plate
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -0.44, 0.82))
    visor = bpy.context.active_object
    visor.name = "FaceScreen"
    visor.scale = (0.86, 0.12, 0.56)
    bpy.ops.object.transform_apply(scale=True)
    add_bevel(visor, width=0.04, segments=3)
    bpy.ops.object.shade_smooth()
    visor.data.materials.append(visor_mat)

    # Ear / Antenna Pods
    for side, sx in (("LeftEar", -0.64), ("RightEar", 0.64)):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.14, depth=0.16, location=(sx, 0, 0.82), rotation=(0, math.pi / 2, 0))
        ear = bpy.context.active_object
        ear.name = side
        add_bevel(ear, width=0.02, segments=2)
        bpy.ops.object.shade_smooth()
        ear.data.materials.append(amber_trim)

    # Compact Wheeled Base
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


# 5. TURNTABLE & STUDIO MONITOR (AFTER HOURS)
def build_turntable():
    clear_scene()
    plinth_mat = make_mat("DarkWalnut", (0.11, 0.08, 0.06), metallic=0.1, roughness=0.42)
    chrome_mat = make_mat("BrushedChrome", (0.78, 0.80, 0.84), metallic=0.95, roughness=0.16)
    vinyl_mat = make_mat("VinylBlack", (0.03, 0.03, 0.04), metallic=0.25, roughness=0.18)
    crimson_mat = make_mat("CrimsonLabel", (0.65, 0.08, 0.18), metallic=0.1, roughness=0.45)

    # Plinth
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.12))
    plinth = bpy.context.active_object
    plinth.name = "TurntablePlinth"
    plinth.scale = (2.4, 1.85, 0.24)
    bpy.ops.object.transform_apply(scale=True)
    add_bevel(plinth, width=0.025, segments=3)
    plinth.data.materials.append(plinth_mat)

    # Brushed chrome platter
    bpy.ops.mesh.primitive_cylinder_add(radius=0.82, depth=0.06, vertices=48, location=(-0.2, 0, 0.27))
    platter = bpy.context.active_object
    platter.name = "Platter"
    bpy.ops.object.shade_smooth()
    platter.data.materials.append(chrome_mat)

    # Vinyl Disc
    bpy.ops.mesh.primitive_cylinder_add(radius=0.78, depth=0.02, vertices=64, location=(-0.2, 0, 0.315))
    vinyl = bpy.context.active_object
    vinyl.name = "VinylDisc"
    bpy.ops.object.shade_smooth()
    vinyl.data.materials.append(vinyl_mat)

    # Center Crimson Label
    bpy.ops.mesh.primitive_cylinder_add(radius=0.24, depth=0.024, vertices=32, location=(-0.2, 0, 0.317))
    label = bpy.context.active_object
    label.name = "VinylLabel"
    bpy.ops.object.shade_smooth()
    label.data.materials.append(crimson_mat)

    # Tonearm Assembly
    bpy.ops.mesh.primitive_cylinder_add(radius=0.12, depth=0.14, location=(0.82, 0.56, 0.3))
    pivot = bpy.context.active_object
    pivot.name = "TonearmPivot"
    bpy.ops.object.shade_smooth()
    pivot.data.materials.append(chrome_mat)

    bpy.ops.mesh.primitive_cylinder_add(radius=0.018, depth=1.12, location=(0.68, 0.05, 0.36), rotation=(math.pi / 2, 0, -0.24))
    arm = bpy.context.active_object
    arm.name = "Tonearm"
    bpy.ops.object.shade_smooth()
    arm.data.materials.append(chrome_mat)

    export_glb("turntable.glb")


if __name__ == "__main__":
    build_hero_monogram()
    build_smartphone()
    build_ulpin_building()
    build_companion_robot()
    build_turntable()
    print("ALL_GLBS_COMPLETE")
