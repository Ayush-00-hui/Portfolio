"""
Generates public/models/builders_desk.glb using Blender 5.3 (native Blender Z-up -> glTF Y-up).
Includes:
- Warm walnut beveled desk tabletop + matte steel frame
- Graphite wool desk mat
- Brushed titanium widescreen monitor with unobstructed 16:9 `MonitorScreen` planar UVs
- 65% anodized aluminum mechanical keyboard with sculpted keycaps + `KeyboardRGB` diffuser bar
- Sculpted wireless ergonomic mouse + brass scroll wheel
- Mini brushed metal headphone stand with over-ear studio headphones
- Articulated brass/matte steel architect lamp with glowing diffuser
- Ceramic coffee mug with oriented handle
"""

import math
import os
import bpy
import bmesh
from mathutils import Euler, Vector

OUT_DIR = r"c:\Users\AYUSH\Desktop\Portfolio\public\models"
PREVIEW_PATH = r"C:\Users\AYUSH\.gemini\antigravity\brain\d65f2f86-557a-4f8a-a9e5-22686bc855fa\scratch\desk_blender_preview.png"


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, base_color, roughness=0.5, metallic=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_beveled_box(name, size_xyz, loc_xyz, mat, bevel_width=0.01, segments=2, rot_xyz=(0, 0, 0)):
    """Blender Z-up coordinates: size=(w_x, d_y, h_z), loc=(x, y_depth, z_up)."""
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc_xyz, rotation=rot_xyz)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size_xyz
    bpy.ops.object.transform_apply(scale=True)
    if bevel_width > 0:
        bev = obj.modifiers.new(name="Bevel", type="BEVEL")
        bev.width = bevel_width
        bev.segments = segments
        bev.limit_method = "ANGLE"
        bpy.ops.object.modifier_apply(modifier="Bevel")
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def build_desk():
    clear_scene()

    m_walnut = make_mat("DeskWalnut", (0.26, 0.175, 0.115), roughness=0.44, metallic=0.04)
    m_steel = make_mat("DeskSteel", (0.11, 0.125, 0.155), roughness=0.32, metallic=0.82)
    m_aluminum = make_mat("BrushedAlum", (0.68, 0.70, 0.74), roughness=0.26, metallic=0.88)
    m_mat = make_mat("DeskMatCharcoal", (0.055, 0.064, 0.082), roughness=0.86, metallic=0.02)
    m_bezel = make_mat("MonitorBezel", (0.045, 0.048, 0.058), roughness=0.24, metallic=0.45)
    m_screen = make_mat(
        "MonitorScreenMat",
        (0.12, 0.16, 0.22),
        roughness=0.14,
        metallic=0.05,
        emission=(0.90, 0.94, 1.0),
        emission_strength=0.9,
    )
    m_kb_body = make_mat("KeyboardCase", (0.19, 0.21, 0.25), roughness=0.28, metallic=0.78)
    m_key_dark = make_mat("KeyDark", (0.13, 0.145, 0.18), roughness=0.48, metallic=0.05)
    m_key_light = make_mat("KeyIvory", (0.82, 0.79, 0.74), roughness=0.46, metallic=0.04)
    m_key_accent = make_mat("KeyAccent", (0.86, 0.25, 0.18), roughness=0.42, metallic=0.08)
    m_rgb_strip = make_mat(
        "KeyboardRGB",
        (0.29, 0.88, 0.62),
        roughness=0.2,
        metallic=0.0,
        emission=(0.29, 0.88, 0.62),
        emission_strength=1.5,
    )
    m_mouse = make_mat("MouseShell", (0.16, 0.175, 0.215), roughness=0.32, metallic=0.24)
    m_leather = make_mat("HeadphonePad", (0.05, 0.052, 0.062), roughness=0.64, metallic=0.05)
    m_brass = make_mat("WarmBrass", (0.80, 0.60, 0.30), roughness=0.26, metallic=0.88)
    m_ceramic = make_mat("MugCeramic", (0.88, 0.85, 0.80), roughness=0.22, metallic=0.02)
    m_coffee = make_mat("CoffeeFill", (0.10, 0.055, 0.03), roughness=0.12, metallic=0.05)
    m_lamp_glow = make_mat(
        "LampBulb",
        (1.0, 0.88, 0.66),
        roughness=0.2,
        emission=(1.0, 0.84, 0.56),
        emission_strength=2.8,
    )

    root = bpy.data.objects.new("BuildersDeskRoot", None)
    bpy.context.collection.objects.link(root)

    def link(obj):
        obj.parent = root
        return obj

    # In Blender Z-up:
    # X = left(-) / right(+)
    # Y = back(+) / front(-)  [exports to glTF -Z back / +Z front]
    # Z = down(-) / up(+)     [exports to glTF +Y up]

    # 1. Beveled Walnut Tabletop (top at Z = 0.0) & Steel Legs
    link(add_beveled_box("TableTop", (3.56, 2.00, 0.10), (0.0, 0.0, -0.05), m_walnut, 0.016, 2))
    link(add_beveled_box("DeskApron", (3.20, 1.66, 0.065), (0.0, 0.0, -0.13), m_steel, 0.008, 1))
    for i, (lx, ly) in enumerate([(-1.52, 0.74), (1.52, 0.74), (-1.52, -0.74), (1.52, -0.74)]):
        link(add_beveled_box(f"DeskLeg_{i}", (0.072, 0.072, 0.52), (lx, ly, -0.41), m_steel, 0.006, 1))

    # 2. Graphite Wool Desk Mat (top at Z = 0.012)
    link(add_beveled_box("DeskMat", (2.08, 0.92, 0.012), (-0.06, -0.18, 0.006), m_mat, 0.004, 2))

    # 3. Studio Monitor (centered slightly left x = -0.08, back y = +0.44, tilted back slightly for ergonomic viewing)
    mon_x = -0.08
    mon_y = 0.44
    mon_tilt = math.radians(-5.0)
    link(add_beveled_box("MonitorFoot", (0.56, 0.32, 0.022), (mon_x, mon_y + 0.04, 0.011), m_aluminum, 0.006, 2))
    link(add_beveled_box("MonitorSpine", (0.14, 0.052, 0.44), (mon_x, mon_y + 0.10, 0.23), m_aluminum, 0.008, 2, rot_xyz=(math.radians(8.0), 0, 0)))
    link(add_beveled_box("MonitorChassis", (1.64, 0.042, 0.94), (mon_x, mon_y + 0.02, 0.72), m_bezel, 0.010, 2, rot_xyz=(mon_tilt, 0, 0)))
    link(add_beveled_box("MonitorRearSpine", (0.44, 0.026, 0.42), (mon_x, mon_y + 0.052, 0.70), m_aluminum, 0.006, 2, rot_xyz=(mon_tilt, 0, 0)))

    # Screen Quad placed clearly ahead of MonitorChassis front (-Y side in Blender -> +Z front in glTF)
    bm = bmesh.new()
    hw, hh = 0.78, 0.435
    scr_z = 0.72
    scr_y = mon_y - 0.006  # clearly outside the 0.042 chassis (-0.021 front face from mon_y+0.02 is mon_y-0.001)
    # Use Euler rotation around center (mon_x, scr_y, scr_z)
    rot_m = Euler((mon_tilt, 0.0, 0.0), "XYZ").to_matrix()
    center = Vector((mon_x, scr_y - 0.005, scr_z))
    corners = [
        Vector((-hw, 0.0, -hh)),
        Vector(( hw, 0.0, -hh)),
        Vector(( hw, 0.0,  hh)),
        Vector((-hw, 0.0,  hh)),
    ]
    bverts = [bm.verts.new(center + rot_m @ c) for c in corners]
    face = bm.faces.new(bverts)
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for loop, uv in zip(face.loops, [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]):
        loop[uv_layer].uv = uv
    scr_mesh = bpy.data.meshes.new("MonitorScreenMesh")
    bm.to_mesh(scr_mesh)
    bm.free()
    scr_obj = bpy.data.objects.new("MonitorScreen", scr_mesh)
    scr_obj.data.materials.append(m_screen)
    bpy.context.collection.objects.link(scr_obj)
    link(scr_obj)

    # 4. 65% Mechanical Keyboard (resting on desk mat at x=-0.20, y=-0.20)
    kb_x, kb_y = -0.20, -0.20
    kb_tilt = math.radians(-5.0)
    kb_yaw = math.radians(1.5)
    link(add_beveled_box("KeyboardCase", (0.94, 0.34, 0.036), (kb_x, kb_y, 0.030), m_kb_body, 0.007, 2, rot_xyz=(kb_tilt, 0, kb_yaw)))
    link(add_beveled_box("KeyboardRGBStrip", (0.915, 0.352, 0.010), (kb_x, kb_y, 0.019), m_rgb_strip, 0.003, 1, rot_xyz=(kb_tilt, 0, kb_yaw)))

    def build_key_bucket(name, mat, pred):
        bm_b = bmesh.new()
        rows, cols = 5, 14
        cos_y, sin_y = math.cos(kb_yaw), math.sin(kb_yaw)
        for r in range(rows):
            for c in range(cols):
                if r == 4 and 4 <= c <= 8:
                    if c != 4:
                        continue
                    kw = 0.285
                    cx_l = ((4 + 8) * 0.5 - (cols - 1) * 0.5) * 0.060
                else:
                    kw = 0.048
                    cx_l = (c - (cols - 1) * 0.5) * 0.060
                if not pred(r, c):
                    continue
                # Front row r=4 at negative Y, back row r=0 at positive Y
                cy_l = ((rows - 1) * 0.5 - r) * 0.058
                wx = kb_x + cx_l * cos_y - cy_l * sin_y
                wy = kb_y + cx_l * sin_y + cy_l * cos_y
                wz = 0.052 + cy_l * math.sin(-kb_tilt)

                verts = []
                hx, hy, hz = kw * 0.5, 0.023, 0.011
                for sx in (-1, 1):
                    for sy in (-1, 1):
                        for sz in (-1, 1):
                            taper = 0.84 if sz > 0 else 1.0
                            lx, ly, lz = sx * hx * taper, sy * hy * taper, sz * hz
                            rx = lx * cos_y - ly * sin_y
                            ry = lx * sin_y + ly * cos_y
                            verts.append(bm_b.verts.new((wx + rx, wy + ry, wz + lz)))
                # Box faces (Z-up consistent outward winding)
                bm_b.faces.new((verts[0], verts[2], verts[3], verts[1]))  # bottom
                bm_b.faces.new((verts[4], verts[5], verts[7], verts[6]))  # top
                bm_b.faces.new((verts[0], verts[1], verts[5], verts[4]))  # -y
                bm_b.faces.new((verts[2], verts[6], verts[7], verts[3]))  # +y
                bm_b.faces.new((verts[0], verts[4], verts[6], verts[2]))  # -x
                bm_b.faces.new((verts[1], verts[3], verts[7], verts[5]))  # +x
        bmesh.ops.recalc_face_normals(bm_b, faces=bm_b.faces)
        mesh = bpy.data.meshes.new(name)
        bm_b.to_mesh(mesh)
        bm_b.free()
        obj = bpy.data.objects.new(name, mesh)
        obj.data.materials.append(mat)
        bpy.context.collection.objects.link(obj)
        link(obj)

    build_key_bucket("KeysAccent", m_key_accent, lambda r, c: (r == 0 and c == 0) or (r == 4 and c == 13))
    build_key_bucket("KeysLight", m_key_light, lambda r, c: not ((r == 0 and c == 0) or (r == 4 and c == 13)) and 1 <= c <= 10 and 1 <= r <= 3)
    build_key_bucket("KeysMod", m_key_dark, lambda r, c: not (((r == 0 and c == 0) or (r == 4 and c == 13)) or (1 <= c <= 10 and 1 <= r <= 3)))

    # 5. Wireless Ergonomic Mouse (on mat, right of keyboard)
    link(add_beveled_box("MouseBody", (0.155, 0.245, 0.052), (0.56, -0.22, 0.038), m_mouse, 0.020, 3, rot_xyz=(0, 0, math.radians(-8.0))))
    link(add_beveled_box("MouseWheel", (0.016, 0.044, 0.020), (0.552, -0.145, 0.064), m_brass, 0.004, 1, rot_xyz=(0, 0, math.radians(-8.0))))

    # 6. Headphone Stand + Studio Headphones (right edge of desk, cleanly resting on cradle)
    st_x, st_y = 1.24, 0.08
    link(add_beveled_box("HeadphoneStandBase", (0.24, 0.24, 0.020), (st_x, st_y, 0.010), m_steel, 0.005, 2))
    link(add_beveled_box("HeadphoneStandPole", (0.030, 0.030, 0.43), (st_x, st_y + 0.03, 0.225), m_brass, 0.004, 1))
    link(add_beveled_box("HeadphoneStandCradle", (0.09, 0.09, 0.022), (st_x, st_y + 0.01, 0.44), m_steel, 0.006, 2))

    hp_group = bpy.data.objects.new("HeadphonesGroup", None)
    hp_group.location = (st_x, st_y + 0.01, 0.27)
    hp_group.rotation_euler = (0.0, 0.0, math.radians(-28.0))
    bpy.context.collection.objects.link(hp_group)
    hp_group.parent = root

    for side, sx in [("L", -0.128), ("R", 0.128)]:
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.078, depth=0.044, location=(sx, 0.0, -0.02), rotation=(0.0, math.pi / 2, 0.0))
        cup = bpy.context.active_object
        cup.name = f"HeadphoneCup_{side}"
        cup.data.materials.append(m_leather)
        for p in cup.data.polygons:
            p.use_smooth = True
        cup.parent = hp_group

        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.060, depth=0.018, location=(sx + (0.025 if sx > 0 else -0.025), 0.0, -0.02), rotation=(0.0, math.pi / 2, 0.0))
        plate = bpy.context.active_object
        plate.name = f"HeadphonePlate_{side}"
        plate.data.materials.append(m_aluminum)
        for p in plate.data.polygons:
            p.use_smooth = True
        plate.parent = hp_group

    # Clean upper-only semicircular headband arc (curve extruded along bevel)
    curve_data = bpy.data.curves.new("HeadphoneBandCurve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = 0.014
    curve_data.bevel_resolution = 4
    spline = curve_data.splines.new("POLY")
    arc_steps = 16
    spline.points.add(arc_steps)
    for idx in range(arc_steps + 1):
        ang = math.pi * (idx / arc_steps)
        spline.points[idx].co = (math.cos(ang) * 0.132, 0.0, -0.01 + math.sin(ang) * 0.175, 1.0)
    band = bpy.data.objects.new("HeadphoneBand", curve_data)
    band.data.materials.append(m_brass)
    bpy.context.collection.objects.link(band)
    band.parent = hp_group

    # 7. Articulated Architect Lamp (left rear, exact joint-to-joint connections)
    p0 = Vector((-1.32, 0.56, 0.015))
    p1 = Vector((-1.42, 0.60, 0.44))
    p2 = Vector((-1.02, 0.40, 0.72))
    link(add_beveled_box("LampBase", (0.24, 0.24, 0.022), tuple(p0), m_steel, 0.007, 2))
    for jname, ja, jb, thick in [("LampArmLower", p0, p1, 0.028), ("LampArmUpper", p1, p2, 0.024)]:
        mid = (ja + jb) * 0.5
        seg = jb - ja
        rot_q = seg.to_track_quat("Z", "Y").to_euler()
        link(add_beveled_box(jname, (thick, thick, seg.length), tuple(mid), m_brass, 0.004, 1, rot_xyz=tuple(rot_q)))
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.024, location=tuple(p1))
    joint = bpy.context.active_object
    joint.name = "LampElbow"
    joint.data.materials.append(m_steel)
    link(joint)
    shade_dir = (Vector((-0.55, 0.15, 0.0)) - p2).to_track_quat("-Z", "Y").to_euler()
    link(add_beveled_box("LampShade", (0.22, 0.15, 0.078), tuple(p2), m_steel, 0.014, 2, rot_xyz=(math.radians(-24), math.radians(-18), math.radians(-22))))
    link(add_beveled_box("LampDiffuser", (0.16, 0.11, 0.016), (p2.x + 0.01, p2.y - 0.01, p2.z - 0.036), m_lamp_glow, 0.003, 1, rot_xyz=(math.radians(-24), math.radians(-18), math.radians(-22))))

    # 8. Ceramic Coffee Mug (front-left, handle facing front-right toward camera)
    mug_x, mug_y = -1.24, -0.34
    bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=0.082, depth=0.17, location=(mug_x, mug_y, 0.085))
    mug = bpy.context.active_object
    mug.name = "CoffeeMug"
    mug.data.materials.append(m_ceramic)
    for p in mug.data.polygons:
        p.use_smooth = True
    link(mug)

    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.070, depth=0.012, location=(mug_x, mug_y, 0.166))
    coffee = bpy.context.active_object
    coffee.name = "CoffeeSurface"
    coffee.data.materials.append(m_coffee)
    link(coffee)

    bpy.ops.mesh.primitive_torus_add(
        major_segments=20,
        minor_segments=8,
        major_radius=0.044,
        minor_radius=0.010,
        location=(mug_x + 0.076, mug_y, 0.090),
        rotation=(math.pi / 2, 0.0, 0.0),
    )
    handle = bpy.context.active_object
    handle.name = "CoffeeHandle"
    handle.data.materials.append(m_ceramic)
    for p in handle.data.polygons:
        p.use_smooth = True
    link(handle)

    os.makedirs(OUT_DIR, exist_ok=True)
    glb_path = os.path.join(OUT_DIR, "builders_desk.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        export_materials="EXPORT",
        use_selection=False,
    )
    print("EXPORTED_GLB:", glb_path, "SIZE:", os.path.getsize(glb_path))

    # Render EEVEE studio preview using native Z-up camera
    scene = bpy.context.scene
    scene.render.engine = (
        "BLENDER_EEVEE_NEXT"
        if "BLENDER_EEVEE_NEXT" in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
        else "BLENDER_EEVEE"
    )
    scene.render.resolution_x = 960
    scene.render.resolution_y = 640
    scene.render.filepath = PREVIEW_PATH

    world = bpy.data.worlds.new("PreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.042, 0.048, 0.064, 1.0)
        bg.inputs[1].default_value = 0.7

    bpy.ops.object.light_add(type="AREA", location=(-1.4, -1.8, 2.3))
    key_l = bpy.context.active_object
    key_l.data.energy = 110.0
    key_l.data.color = (1.0, 0.92, 0.80)
    key_l.rotation_euler = (Vector((-0.1, 0.0, 0.2)) - key_l.location).to_track_quat("-Z", "Y").to_euler()

    bpy.ops.object.light_add(type="AREA", location=(2.2, -1.6, 1.8))
    fill_l = bpy.context.active_object
    fill_l.data.energy = 50.0
    fill_l.data.color = (0.68, 0.84, 1.0)
    fill_l.rotation_euler = (Vector((0.0, 0.0, 0.25)) - fill_l.location).to_track_quat("-Z", "Y").to_euler()

    bpy.ops.object.camera_add(location=(2.15, -2.75, 1.92))
    cam = bpy.context.active_object
    direction = Vector((-0.02, 0.06, 0.34)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = 40
    scene.camera = cam

    os.makedirs(os.path.dirname(PREVIEW_PATH), exist_ok=True)
    bpy.ops.render.render(write_still=True)
    print("RENDERED_PREVIEW:", PREVIEW_PATH)


if __name__ == "__main__":
    build_desk()
