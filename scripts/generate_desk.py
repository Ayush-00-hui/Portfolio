"""
Generates public/models/builders_desk.glb using Blender 5.3 + Cycles OptiX verification.
Transforms Builder's Desk into the Midnight Studio high-craft miniature workspace:
- Smoked walnut tabletop with packed wood-grain albedo + roughness variation, beveled steel frame & brass leveling feet
- Dark charcoal wool-weave desk mat & cable grommet + braided cables
- 21:9 Ultrawide thin-bezel studio display with tapered brushed aluminum V-stand & unobstructed UV planar screen
- Compact 60% anodized charcoal mechanical keyboard (Redragon K617-inspired layout) with UV keycap legend atlas & 10 individually animated typing keys
- Sculpted ergonomic mouse with split L/R paddles & knurled bronze wheel
- Contoured over-ear studio headphones with Y-yokes & padded headband on brushed stand
- Spun-metal articulated architect lamp with rotary switch knob & internal brass reflector
- Lathed dark stoneware coffee mug with sculpted C-handle & espresso crema surface
- Stitched black engineering notebook, brass pen, and compact matte SFF workstation tower
"""

import math
import os
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

OUT_DIR = r"c:\Users\AYUSH\Desktop\Portfolio\public\models"
TEX_DIR = r"C:\Users\AYUSH\.gemini\antigravity\brain\d65f2f86-557a-4f8a-a9e5-22686bc855fa\scratch\desk_tex"
PREVIEW_PATH = r"C:\Users\AYUSH\.gemini\antigravity\brain\d65f2f86-557a-4f8a-a9e5-22686bc855fa\scratch\desk_cycles_optix.png"


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load_packed_image(filename, colorspace="sRGB"):
    path = os.path.join(TEX_DIR, filename)
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = colorspace
    img.pack()
    return img


def make_mat(
    name,
    base_color,
    roughness=0.5,
    metallic=0.0,
    emission=None,
    emission_strength=0.0,
    albedo_img=None,
    rough_img=None,
    uv_scale=(1.0, 1.0),
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic

    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    mapping = None
    if albedo_img is not None or rough_img is not None:
        tex_coord = nt.nodes.new("ShaderNodeTexCoord")
        mapping = nt.nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = (uv_scale[0], uv_scale[1], 1.0)
        nt.links.new(tex_coord.outputs["UV"], mapping.inputs["Vector"])

    if albedo_img is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = albedo_img
        nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])

    if rough_img is not None:
        rtex = nt.nodes.new("ShaderNodeTexImage")
        rtex.image = rough_img
        nt.links.new(mapping.outputs["Vector"], rtex.inputs["Vector"])
        nt.links.new(rtex.outputs["Color"], bsdf.inputs["Roughness"])

    return mat


def add_beveled_box(name, size_xyz, loc_xyz, mat, bevel_width=0.01, segments=2, rot_xyz=(0, 0, 0), smooth=True):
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
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    return obj


def add_curve_tube(name, points, mat, radius=0.01, res=6, bevel_res=3):
    curve_data = bpy.data.curves.new(name + "_Curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.resolution_u = res
    curve_data.bevel_depth = radius
    curve_data.bevel_resolution = bevel_res
    curve_data.use_fill_caps = True
    spline = curve_data.splines.new("NURBS")
    spline.points.add(len(points) - 1)
    for i, pt in enumerate(points):
        spline.points[i].co = (pt[0], pt[1], pt[2], 1.0)
    spline.use_endpoint_u = True
    obj = bpy.data.objects.new(name, curve_data)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    mesh_obj = bpy.context.active_object
    for p in mesh_obj.data.polygons:
        p.use_smooth = True
    return mesh_obj


def add_cylinder_between(name, p_a, p_b, r_a, r_b, mat, verts=18):
    seg = p_b - p_a
    mid = (p_a + p_b) * 0.5
    rot = seg.to_track_quat("Z", "Y").to_euler()
    bpy.ops.mesh.primitive_cone_add(
        vertices=verts,
        radius1=r_a,
        radius2=r_b,
        depth=seg.length,
        location=tuple(mid),
        rotation=tuple(rot),
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def build_sculpted_mouse(root, m_body, m_trim, m_wheel):
    # Lofted ergonomic wireless mouse with palm hump & low split front paddles
    bm = bmesh.new()
    rings_u = 10  # along Y from back (-0.115) to front (+0.115)
    rings_v = 12  # across profile arc
    mx, my, mz = 0.58, -0.22, 0.012
    yaw = math.radians(-7.0)
    cos_y, sin_y = math.cos(yaw), math.sin(yaw)

    def to_world(lx, ly, lz):
        wx = mx + lx * cos_y - ly * sin_y
        wy = my + lx * sin_y + ly * cos_y
        return Vector((wx, wy, mz + lz))

    grid = []
    for iu in range(rings_u):
        u = iu / (rings_u - 1)  # 0=back, 1=front
        ly = -0.112 + u * 0.224
        half_w = 0.068 * math.sin(math.pow(u, 0.65) * math.pi * 0.88 + 0.18)
        # Palm peak at u~0.40, tapering cleanly down at nose (u=1)
        h_profile = 0.048 * math.sin(math.pow(u, 0.72) * math.pi * 0.82 + 0.22) * (1.12 - 0.34 * u)
        row = []
        for iv in range(rings_v):
            ang = math.pi * (iv / (rings_v - 1))  # 0..pi right->left arch
            lx = math.cos(ang) * half_w
            lz = max(0.002, math.sin(ang) * h_profile)
            # Subtle thumb groove on left side (lx < 0)
            if lx < -0.025 and 0.25 < u < 0.72:
                lx += 0.004 * math.sin(((u - 0.25) / 0.47) * math.pi)
            row.append(bm.verts.new(to_world(lx, ly, lz)))
        grid.append(row)

    for iu in range(rings_u - 1):
        for iv in range(rings_v - 1):
            bm.faces.new((grid[iu][iv], grid[iu + 1][iv], grid[iu + 1][iv + 1], grid[iu][iv + 1]))

    # Close base loop smoothly
    base_center = bm.verts.new(to_world(0.0, 0.0, 0.002))
    for iu in range(rings_u - 1):
        bm.faces.new((grid[iu + 1][0], grid[iu][0], base_center))
        bm.faces.new((grid[iu][-1], grid[iu + 1][-1], base_center))
    for iv in range(rings_v - 1):
        bm.faces.new((grid[0][iv], grid[0][iv + 1], base_center))
        bm.faces.new((grid[-1][iv + 1], grid[-1][iv], base_center))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("MouseBodyMesh")
    bm.to_mesh(mesh)
    bm.free()
    mouse_obj = bpy.data.objects.new("MouseBody", mesh)
    mouse_obj.data.materials.append(m_body)
    for p in mouse_obj.data.polygons:
        p.use_smooth = True
    bpy.context.collection.objects.link(mouse_obj)
    mouse_obj.parent = root

    # Center split seam + recessed bronze scroll wheel
    wheel_pos = to_world(0.0, 0.055, 0.029)
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=20,
        radius=0.012,
        depth=0.010,
        location=tuple(wheel_pos),
        rotation=(0.0, math.pi / 2, yaw),
    )
    wheel = bpy.context.active_object
    wheel.name = "MouseWheel"
    wheel.data.materials.append(m_wheel)
    for p in wheel.data.polygons:
        p.use_smooth = True
    wheel.parent = root

    seam = add_beveled_box(
        "MouseSplitSeam",
        (0.003, 0.095, 0.004),
        tuple(to_world(0.0, 0.055, 0.034)),
        m_trim,
        bevel_width=0.001,
        segments=1,
        rot_xyz=(math.radians(-14.0), 0.0, yaw),
    )
    seam.parent = root


def build_studio_headphones(root, m_steel, m_pad, m_cup, m_bronze):
    st_x, st_y = 1.24, 0.04
    # Weighted circular stand base + tapered anodized stem + curved rubberized cradle
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.115, depth=0.018, location=(st_x, st_y, 0.009))
    base = bpy.context.active_object
    base.name = "HeadphoneStandBase"
    base.data.materials.append(m_steel)
    for p in base.data.polygons:
        p.use_smooth = True
    base.parent = root

    pole = add_cylinder_between(
        "HeadphoneStandPole",
        Vector((st_x, st_y + 0.03, 0.018)),
        Vector((st_x, st_y + 0.015, 0.43)),
        0.014,
        0.011,
        m_bronze,
        verts=16,
    )
    pole.parent = root

    cradle = add_beveled_box("HeadphoneStandCradle", (0.075, 0.068, 0.018), (st_x, st_y + 0.01, 0.436), m_steel, 0.007, 2)
    cradle.parent = root

    hp_group = bpy.data.objects.new("HeadphonesGroup", None)
    hp_group.location = (st_x, st_y + 0.01, 0.272)
    hp_group.rotation_euler = (0.0, 0.0, math.radians(-26.0))
    bpy.context.collection.objects.link(hp_group)
    hp_group.parent = root

    for side, sx in [("L", -0.118), ("R", 0.118)]:
        sign = 1.0 if sx > 0 else -1.0
        # Oval plush earpad ring (tilted naturally inward)
        bpy.ops.mesh.primitive_torus_add(
            major_segments=28,
            minor_segments=12,
            major_radius=0.056,
            minor_radius=0.019,
            location=(sx - sign * 0.010, 0.0, -0.025),
            rotation=(0.0, math.pi / 2 + sign * 0.09, 0.0),
        )
        pad = bpy.context.active_object
        pad.name = f"HeadphonePad_{side}"
        pad.scale = (1.0, 0.82, 1.18)
        bpy.ops.object.transform_apply(scale=True)
        pad.data.materials.append(m_pad)
        for p in pad.data.polygons:
            p.use_smooth = True
        pad.parent = hp_group

        # Sculpted oval outer acoustic shell dome
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=24,
            ring_count=14,
            radius=0.066,
            location=(sx + sign * 0.009, 0.0, -0.025),
        )
        shell = bpy.context.active_object
        shell.name = f"HeadphoneCup_{side}"
        shell.scale = (0.42, 0.80, 1.14)
        bpy.ops.object.transform_apply(scale=True)
        shell.data.materials.append(m_cup)
        for p in shell.data.polygons:
            p.use_smooth = True
        shell.parent = hp_group

        # Bronze trim ring on earcup back
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=24,
            radius=0.036,
            depth=0.008,
            location=(sx + sign * 0.034, 0.0, -0.025),
            rotation=(0.0, math.pi / 2, 0.0),
        )
        badge = bpy.context.active_object
        badge.name = f"HeadphoneTrim_{side}"
        badge.scale = (1.0, 0.82, 1.12)
        bpy.ops.object.transform_apply(scale=True)
        badge.data.materials.append(m_bronze)
        for p in badge.data.polygons:
            p.use_smooth = True
        badge.parent = hp_group

        # Curved Y-fork yoke joining cup center to headband hinge
        yoke = add_curve_tube(
            f"HeadphoneYoke_{side}",
            [
                (sx + sign * 0.018, -0.036, -0.025),
                (sx + sign * 0.026, 0.0, 0.045),
                (sx + sign * 0.018, 0.036, -0.025),
            ],
            m_bronze,
            radius=0.0055,
            res=8,
        )
        yoke.parent = hp_group

    # Contoured cushioned leather/aluminum headband arch connecting L to R yokes
    band_pts = []
    steps = 18
    for i in range(steps + 1):
        ang = math.pi * (i / steps)
        band_pts.append((math.cos(ang) * 0.136, 0.0, 0.025 + math.sin(ang) * 0.155))
    band = add_curve_tube("HeadphoneBand", band_pts, m_pad, radius=0.014, res=10, bevel_res=4)
    band.parent = hp_group


def build_architect_lamp(root, m_steel, m_bronze, m_shade, m_bulb):
    p0 = Vector((-1.32, 0.56, 0.0))
    p1 = Vector((-1.46, 0.62, 0.44))
    p2 = Vector((-1.02, 0.40, 0.74))

    # Weighted stepped circular cast steel base + rotary dimmer knob
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.135, depth=0.024, location=(p0.x, p0.y, 0.012))
    base = bpy.context.active_object
    base.name = "LampBase"
    base.data.materials.append(m_steel)
    for p in base.data.polygons:
        p.use_smooth = True
    base.parent = root

    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.020, depth=0.022, location=(p0.x + 0.068, p0.y - 0.052, 0.030))
    knob = bpy.context.active_object
    knob.name = "LampSwitch"
    knob.data.materials.append(m_bronze)
    for p in knob.data.polygons:
        p.use_smooth = True
    knob.parent = root

    # Double parallel lower swing arms + brass elbow bolt + single upper boom
    for offset_x in (-0.012, 0.012):
        arm_l = add_cylinder_between(
            f"LampArmLower_{offset_x:+.3f}",
            p0 + Vector((offset_x, 0.0, 0.02)),
            p1 + Vector((offset_x, 0.0, 0.0)),
            0.0085,
            0.0085,
            m_steel,
        )
        arm_l.parent = root

    bpy.ops.mesh.primitive_cylinder_add(
        vertices=20,
        radius=0.020,
        depth=0.044,
        location=tuple(p1),
        rotation=(0.0, math.pi / 2, 0.0),
    )
    elbow = bpy.context.active_object
    elbow.name = "LampElbow"
    elbow.data.materials.append(m_bronze)
    for p in elbow.data.polygons:
        p.use_smooth = True
    elbow.parent = root

    arm_u = add_cylinder_between("LampArmUpper", p1, p2, 0.009, 0.008, m_steel)
    arm_u.parent = root

    # Spun matte conical lamp hood aimed warmly down-right over the desk mat
    target = Vector((-0.45, -0.05, 0.0))
    aim_rot = (target - p2).to_track_quat("-Z", "Y").to_euler()
    head_pivot = bpy.data.objects.new("LampHeadPivot", None)
    head_pivot.location = tuple(p2)
    head_pivot.rotation_euler = aim_rot
    bpy.context.collection.objects.link(head_pivot)
    head_pivot.parent = root

    # Frustum dome shade + warm diffuser + inner brass collar
    bpy.ops.mesh.primitive_cone_add(
        vertices=32,
        radius1=0.115,
        radius2=0.038,
        depth=0.13,
        location=(0.0, 0.0, -0.045),
    )
    shade = bpy.context.active_object
    shade.name = "LampShade"
    shade.data.materials.append(m_shade)
    for p in shade.data.polygons:
        p.use_smooth = True
    shade.parent = head_pivot

    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.036, depth=0.042, location=(0.0, 0.0, 0.025))
    cap = bpy.context.active_object
    cap.name = "LampNeck"
    cap.data.materials.append(m_bronze)
    for p in cap.data.polygons:
        p.use_smooth = True
    cap.parent = head_pivot

    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.095, depth=0.012, location=(0.0, 0.0, -0.104))
    bulb = bpy.context.active_object
    bulb.name = "LampDiffuser"
    bulb.data.materials.append(m_bulb)
    bulb.parent = head_pivot


def build_coffee_mug(root, m_mug, m_coffee):
    mug_x, mug_y = -1.24, -0.34
    # Lathed dark ceramic stoneware mug with genuine hollow interior rim (Spin/Revolve via bmesh)
    bm = bmesh.new()
    segs = 32
    profile = [
        (0.0, 0.0),
        (0.068, 0.0),
        (0.078, 0.015),
        (0.082, 0.148),
        (0.080, 0.162),
        (0.074, 0.165),
        (0.068, 0.160),
        (0.067, 0.130),
        (0.064, 0.020),
        (0.0, 0.020),
    ]
    rings = []
    for r, z in profile:
        if r == 0.0:
            v = bm.verts.new((mug_x, mug_y, z))
            rings.append([v])
        else:
            ring = [
                bm.verts.new((
                    mug_x + math.cos(i / segs * math.tau) * r,
                    mug_y + math.sin(i / segs * math.tau) * r,
                    z,
                ))
                for i in range(segs)
            ]
            rings.append(ring)

    for idx in range(len(rings) - 1):
        r0, r1 = rings[idx], rings[idx + 1]
        if len(r0) == 1:
            for i in range(segs):
                bm.faces.new((r0[0], r1[(i + 1) % segs], r1[i]))
        elif len(r1) == 1:
            for i in range(segs):
                bm.faces.new((r0[i], r0[(i + 1) % segs], r1[0]))
        else:
            for i in range(segs):
                ni = (i + 1) % segs
                bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mug_mesh = bpy.data.meshes.new("CoffeeMugMesh")
    bm.to_mesh(mug_mesh)
    bm.free()
    mug_obj = bpy.data.objects.new("CoffeeMug", mug_mesh)
    mug_obj.data.materials.append(m_mug)
    for p in mug_obj.data.polygons:
        p.use_smooth = True
    bpy.context.collection.objects.link(mug_obj)
    mug_obj.parent = root

    # Sculpted curved C-handle cleanly joined from mug wall (curved toward front-right)
    ha = math.radians(-25.0)
    ca, sa = math.cos(ha), math.sin(ha)
    handle = add_curve_tube(
        "CoffeeHandle",
        [
            (mug_x + ca * 0.072, mug_y + sa * 0.072, 0.130),
            (mug_x + ca * 0.125, mug_y + sa * 0.125, 0.128),
            (mug_x + ca * 0.130, mug_y + sa * 0.130, 0.082),
            (mug_x + ca * 0.122, mug_y + sa * 0.122, 0.044),
            (mug_x + ca * 0.072, mug_y + sa * 0.072, 0.042),
        ],
        m_mug,
        radius=0.011,
        res=10,
    )
    handle.parent = root

    # Recessed coffee espresso crema meniscus disc with proper circular UV [0..1]
    bm_c = bmesh.new()
    verts_c = [
        bm_c.verts.new((
            mug_x + math.cos(i / 28 * math.tau) * 0.068,
            mug_y + math.sin(i / 28 * math.tau) * 0.068,
            0.144,
        ))
        for i in range(28)
    ]
    f_c = bm_c.faces.new(verts_c)
    uv_l = bm_c.loops.layers.uv.new("UVMap")
    for i, lp in enumerate(f_c.loops):
        ang = i / 28 * math.tau
        lp[uv_l].uv = (0.5 + math.cos(ang) * 0.48, 0.5 + math.sin(ang) * 0.48)
    c_mesh = bpy.data.meshes.new("CoffeeSurfaceMesh")
    bm_c.to_mesh(c_mesh)
    bm_c.free()
    coffee = bpy.data.objects.new("CoffeeSurface", c_mesh)
    coffee.data.materials.append(m_coffee)
    bpy.context.collection.objects.link(coffee)
    coffee.parent = root


def build_desk():
    clear_scene()

    img_walnut_col = load_packed_image("walnut_albedo.jpg", "sRGB")
    img_walnut_rough = load_packed_image("walnut_rough.jpg", "Non-Color")
    img_wool = load_packed_image("wool_mat.jpg", "sRGB")
    img_keycaps = load_packed_image("keycap_atlas.png", "sRGB")
    img_coffee = load_packed_image("coffee_crema.jpg", "sRGB")

    m_walnut = make_mat(
        "DeskWalnut",
        (0.18, 0.11, 0.08),
        roughness=0.44,
        metallic=0.02,
        albedo_img=img_walnut_col,
        rough_img=img_walnut_rough,
        uv_scale=(0.85, 3.2),
    )
    m_steel = make_mat("DeskSteel", (0.075, 0.08, 0.095), roughness=0.38, metallic=0.82)
    m_titanium = make_mat("BrushedTitanium", (0.42, 0.44, 0.48), roughness=0.28, metallic=0.88)
    m_mat = make_mat(
        "DeskMatCharcoal",
        (0.06, 0.065, 0.075),
        roughness=0.90,
        metallic=0.0,
        albedo_img=img_wool,
        uv_scale=(4.0, 2.0),
    )
    m_bezel = make_mat("MonitorBezel", (0.04, 0.043, 0.05), roughness=0.28, metallic=0.55)
    m_screen = make_mat(
        "MonitorScreenMat",
        (0.10, 0.12, 0.16),
        roughness=0.14,
        metallic=0.04,
        emission=(0.90, 0.94, 1.0),
        emission_strength=0.9,
    )
    m_kb_body = make_mat("KeyboardCase", (0.085, 0.092, 0.108), roughness=0.30, metallic=0.80)
    m_keycap_atlas = make_mat(
        "KeycapAtlasMat",
        (0.85, 0.83, 0.78),
        roughness=0.52,
        metallic=0.02,
        albedo_img=img_keycaps,
    )
    m_rgb_strip = make_mat(
        "KeyboardRGB",
        (0.71, 0.61, 0.46),
        roughness=0.25,
        metallic=0.0,
        emission=(0.71, 0.61, 0.46),
        emission_strength=0.85,
    )
    m_mouse = make_mat("MouseShell", (0.085, 0.092, 0.105), roughness=0.42, metallic=0.14)
    m_mouse_trim = make_mat("MouseTrim", (0.025, 0.027, 0.032), roughness=0.65, metallic=0.05)
    m_pad = make_mat("HeadphonePad", (0.048, 0.050, 0.058), roughness=0.72, metallic=0.02)
    m_cup = make_mat("HeadphoneShell", (0.085, 0.090, 0.105), roughness=0.30, metallic=0.50)
    m_bronze = make_mat("StudioBronze", (0.71, 0.61, 0.46), roughness=0.28, metallic=0.88)
    m_mug = make_mat("MugCeramic", (0.105, 0.115, 0.132), roughness=0.36, metallic=0.04)
    m_coffee = make_mat("CoffeeFill", (0.14, 0.08, 0.04), roughness=0.14, metallic=0.03, albedo_img=img_coffee)
    m_lamp_shade = make_mat("LampShadeMat", (0.065, 0.070, 0.080), roughness=0.32, metallic=0.68)
    m_lamp_glow = make_mat(
        "LampBulb",
        (1.0, 0.87, 0.65),
        roughness=0.2,
        emission=(1.0, 0.82, 0.54),
        emission_strength=2.6,
    )
    m_notebook = make_mat("NotebookCover", (0.06, 0.065, 0.075), roughness=0.68, metallic=0.02)
    m_pages = make_mat("NotebookPages", (0.82, 0.79, 0.73), roughness=0.78, metallic=0.0)
    m_cable = make_mat("BraidedCable", (0.045, 0.048, 0.055), roughness=0.72, metallic=0.05)

    root = bpy.data.objects.new("BuildersDeskRoot", None)
    bpy.context.collection.objects.link(root)

    def link(obj):
        obj.parent = root
        return obj

    # 1. Smoked Walnut Beveled Tabletop (cube UV'd via smart/cube projection so grain flows cleanly along X!)
    top = link(add_beveled_box("TableTop", (3.68, 2.04, 0.095), (0.0, 0.0, -0.0475), m_walnut, 0.018, 3))
    bpy.context.view_layer.objects.active = top
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.cube_project(cube_size=3.68)
    bpy.ops.object.mode_set(mode="OBJECT")

    # Matte black recessed steel frame, apron rails & bronze leveling feet
    link(add_beveled_box("DeskApron", (3.32, 1.68, 0.058), (0.0, 0.0, -0.124), m_steel, 0.006, 1))
    link(add_beveled_box("DeskCableTray", (2.40, 0.22, 0.075), (-0.06, 0.62, -0.155), m_steel, 0.005, 1))
    for i, (lx, ly) in enumerate([(-1.58, 0.76), (1.58, 0.76), (-1.58, -0.76), (1.58, -0.76)]):
        link(add_beveled_box(f"DeskLeg_{i}", (0.066, 0.066, 0.54), (lx, ly, -0.40), m_steel, 0.007, 1))
        link(add_beveled_box(f"DeskFoot_{i}", (0.074, 0.074, 0.022), (lx, ly, -0.665), m_bronze, 0.004, 1))

    # Brushed steel recessed cable grommet behind monitor
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.055, depth=0.008, location=(0.24, 0.58, 0.002))
    grommet = bpy.context.active_object
    grommet.name = "CableGrommet"
    grommet.data.materials.append(m_steel)
    link(grommet)

    # 2. Charcoal Wool Desk Mat with clean cube UVs
    mat_obj = link(add_beveled_box("DeskMat", (2.14, 0.94, 0.011), (-0.06, -0.18, 0.0055), m_mat, 0.004, 2))
    bpy.context.view_layer.objects.active = mat_obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.cube_project(cube_size=2.14)
    bpy.ops.object.mode_set(mode="OBJECT")

    # 3. 21:9 Ultrawide Studio Monitor (x=-0.06, y=0.45)
    mon_x, mon_y = -0.06, 0.45
    mon_tilt = math.radians(-4.5)
    # Tapered anodized foot & slim brushed titanium neck
    link(add_beveled_box("MonitorFoot", (0.64, 0.30, 0.018), (mon_x, mon_y + 0.05, 0.009), m_titanium, 0.006, 2))
    link(add_beveled_box("MonitorSpine", (0.125, 0.044, 0.44), (mon_x, mon_y + 0.11, 0.23), m_titanium, 0.008, 2, rot_xyz=(math.radians(8.5), 0, 0)))
    # Ultra-slim 21:9 monitor housing (1.92 wide x 0.84 tall)
    link(add_beveled_box("MonitorChassis", (1.92, 0.034, 0.84), (mon_x, mon_y + 0.02, 0.69), m_bezel, 0.008, 2, rot_xyz=(mon_tilt, 0, 0)))
    link(add_beveled_box("MonitorRearMount", (0.48, 0.024, 0.32), (mon_x, mon_y + 0.046, 0.67), m_titanium, 0.006, 2, rot_xyz=(mon_tilt, 0, 0)))
    # Subtle rear-bottom chin bronze accent badge
    link(add_beveled_box("MonitorChinLogo", (0.065, 0.004, 0.010), (mon_x, mon_y + 0.001, 0.285), m_bronze, 0.001, 1, rot_xyz=(mon_tilt, 0, 0)))

    # 21:9 Unobstructed Planar Screen Quad ahead of MonitorChassis front
    bm_scr = bmesh.new()
    hw, hh = 0.932, 0.394  # ~2.36:1 (21:9 ultrawide!)
    rot_m = Euler((mon_tilt, 0.0, 0.0), "XYZ").to_matrix()
    center = Vector((mon_x, mon_y - 0.002, 0.696))
    corners = [
        Vector((-hw, 0.0, -hh)),
        Vector(( hw, 0.0, -hh)),
        Vector(( hw, 0.0,  hh)),
        Vector((-hw, 0.0,  hh)),
    ]
    bverts = [bm_scr.verts.new(center + rot_m @ c) for c in corners]
    face = bm_scr.faces.new(bverts)
    uv_layer = bm_scr.loops.layers.uv.new("UVMap")
    for loop, uv in zip(face.loops, [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]):
        loop[uv_layer].uv = uv
    scr_mesh = bpy.data.meshes.new("MonitorScreenMesh")
    bm_scr.to_mesh(scr_mesh)
    bm_scr.free()
    scr_obj = bpy.data.objects.new("MonitorScreen", scr_mesh)
    scr_obj.data.materials.append(m_screen)
    bpy.context.collection.objects.link(scr_obj)
    link(scr_obj)

    # 4. Compact Mechanical Keyboard (Redragon K617-inspired 60%, textured key legends + 10 individual typing keys)
    kb_x, kb_y = -0.20, -0.20
    kb_tilt = math.radians(-5.2)
    kb_yaw = math.radians(1.6)
    cos_y, sin_y = math.cos(kb_yaw), math.sin(kb_yaw)
    link(add_beveled_box("KeyboardCase", (0.93, 0.335, 0.034), (kb_x, kb_y, 0.029), m_kb_body, 0.007, 2, rot_xyz=(kb_tilt, 0, kb_yaw)))
    link(add_beveled_box("KeyboardRGBStrip", (0.905, 0.346, 0.007), (kb_x, kb_y, 0.017), m_rgb_strip, 0.002, 1, rot_xyz=(kb_tilt, 0, kb_yaw)))

    animated_coords = {
        (1, 3), (1, 4), (1, 5), (1, 8), (1, 9),
        (2, 1), (2, 2), (2, 3), (2, 7), (4, 3),
    }

    def add_keycap_to_bm(bm_target, uv_layer_t, r, c, kw, cx_l):
        cy_l = ((5 - 1) * 0.5 - r) * 0.058
        wx = kb_x + cx_l * cos_y - cy_l * sin_y
        wy = kb_y + cx_l * sin_y + cy_l * cos_y
        wz = 0.050 + cy_l * math.sin(-kb_tilt)
        hx, hy, hz = kw * 0.5, 0.023, 0.011
        verts = []
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    taper = 0.80 if sz > 0 else 1.0
                    lx, ly, lz = sx * hx * taper, sy * hy * taper, sz * hz
                    rx = lx * cos_y - ly * sin_y
                    ry = lx * sin_y + ly * cos_y
                    verts.append(bm_target.verts.new((wx + rx, wy + ry, wz + lz)))

        f_bot = bm_target.faces.new((verts[0], verts[2], verts[3], verts[1]))
        f_top = bm_target.faces.new((verts[4], verts[5], verts[7], verts[6]))
        f_s1 = bm_target.faces.new((verts[0], verts[1], verts[5], verts[4]))
        f_s2 = bm_target.faces.new((verts[2], verts[6], verts[7], verts[3]))
        f_s3 = bm_target.faces.new((verts[0], verts[4], verts[6], verts[2]))
        f_s4 = bm_target.faces.new((verts[1], verts[3], verts[7], verts[5]))

        # Atlas cell UV bounds (V flipped cleanly: r=0 is top of image -> v in [0.8, 1.0])
        u0 = (c + 0.06) / 14.0
        u1 = (c + (5.94 if (r == 4 and c == 3) else 1.94 if (r == 2 and c == 12) else 0.94)) / 14.0
        v_top = 1.0 - (r + 0.06) / 5.0
        v_bot = 1.0 - (r + 0.94) / 5.0

        # Map top cap face cleanly right-side up matching viewer facing -Y -> +Y
        # verts order for f_top: [4]:(-x,-y), [5]:(-x,+y), [7]:(+x,+y), [6]:(+x,-y)
        top_uvs = [(u0, v_bot), (u0, v_top), (u1, v_top), (u1, v_bot)]
        for lp, uv in zip(f_top.loops, top_uvs):
            lp[uv_layer_t].uv = uv

        # Side skirts sample keycap background margin cleanly (no stretched legends!)
        side_uv = (u0 + 0.004, v_bot + 0.01)
        for sf in (f_bot, f_s1, f_s2, f_s3, f_s4):
            for lp in sf.loops:
                lp[uv_layer_t].uv = side_uv

    bm_static_keys = bmesh.new()
    uv_static = bm_static_keys.loops.layers.uv.new("UVMap")
    cols = 14

    anim_idx = 0
    for r in range(5):
        for c in range(cols):
            if r == 4 and 3 <= c <= 8:
                if c != 3:
                    continue
                kw = 0.345
                cx_l = ((3 + 8) * 0.5 - (cols - 1) * 0.5) * 0.060
            elif r == 2 and c in (12, 13):
                if c != 12:
                    continue
                kw = 0.108
                cx_l = ((12 + 13) * 0.5 - (cols - 1) * 0.5) * 0.060
            else:
                kw = 0.048
                cx_l = (c - (cols - 1) * 0.5) * 0.060

            if (r, c) in animated_coords:
                bm_a = bmesh.new()
                uv_a = bm_a.loops.layers.uv.new("UVMap")
                add_keycap_to_bm(bm_a, uv_a, r, c, kw, cx_l)
                bmesh.ops.recalc_face_normals(bm_a, faces=bm_a.faces)
                m_a = bpy.data.meshes.new(f"KeyType_{anim_idx}_Mesh")
                bm_a.to_mesh(m_a)
                bm_a.free()
                o_a = bpy.data.objects.new(f"KeyType_{anim_idx}", m_a)
                o_a.data.materials.append(m_keycap_atlas)
                bpy.context.collection.objects.link(o_a)
                link(o_a)
                anim_idx += 1
            else:
                add_keycap_to_bm(bm_static_keys, uv_static, r, c, kw, cx_l)

    bmesh.ops.recalc_face_normals(bm_static_keys, faces=bm_static_keys.faces)
    m_sk = bpy.data.meshes.new("KeyboardKeysStaticMesh")
    bm_static_keys.to_mesh(m_sk)
    bm_static_keys.free()
    o_sk = bpy.data.objects.new("KeyboardKeysStatic", m_sk)
    o_sk.data.materials.append(m_keycap_atlas)
    bpy.context.collection.objects.link(o_sk)
    link(o_sk)

    # 5. Sculpted Ergonomic Mouse
    build_sculpted_mouse(root, m_mouse, m_mouse_trim, m_bronze)

    # 6. Contoured Headphones + Stand
    build_studio_headphones(root, m_steel, m_pad, m_cup, m_bronze)

    # 7. Industrial Articulated Architect Lamp
    build_architect_lamp(root, m_steel, m_bronze, m_lamp_shade, m_lamp_glow)

    # 8. Lathed Dark Ceramic Mug
    build_coffee_mug(root, m_mug, m_coffee)

    # 9. Tasteful Engineering Notebook + Brass Mechanical Pen (front-left beside keyboard)
    nb_x, nb_y = -0.92, -0.34
    nb_rot = (0.0, 0.0, math.radians(11.0))
    link(add_beveled_box("NotebookCover", (0.28, 0.37, 0.026), (nb_x, nb_y, 0.013), m_notebook, 0.005, 2, rot_xyz=nb_rot))
    link(add_beveled_box("NotebookPages", (0.262, 0.352, 0.018), (nb_x + 0.005, nb_y, 0.013), m_pages, 0.002, 1, rot_xyz=nb_rot))
    pen = add_cylinder_between(
        "MechanicalPen",
        Vector((nb_x - 0.06, nb_y - 0.14, 0.032)),
        Vector((nb_x + 0.08, nb_y + 0.12, 0.032)),
        0.0065,
        0.0065,
        m_bronze,
        verts=14,
    )
    link(pen)

    # 10. Minimalist SFF Aluminum Workstation Tower + front machined vents + braided cable
    pc_x, pc_y = 1.38, 0.56
    pc_yaw = math.radians(-16.0)
    link(add_beveled_box("WorkstationPC", (0.24, 0.42, 0.36), (pc_x, pc_y, 0.18), m_steel, 0.010, 2, rot_xyz=(0, 0, pc_yaw)))
    link(add_beveled_box("WorkstationPCFront", (0.224, 0.012, 0.34), (pc_x - 0.056, pc_y - 0.20, 0.18), m_titanium, 0.004, 1, rot_xyz=(0, 0, pc_yaw)))
    for li, lx_off in enumerate((-0.06, -0.02, 0.02, 0.06)):
        c_p, s_p = math.cos(pc_yaw), math.sin(pc_yaw)
        vx = pc_x + lx_off * c_p - (-0.208) * s_p
        vy = pc_y + lx_off * s_p + (-0.208) * c_p
        link(add_beveled_box(f"WorkstationPCLouver_{li}", (0.010, 0.006, 0.24), (vx, vy, 0.16), m_steel, 0.001, 1, rot_xyz=(0, 0, pc_yaw)))
    link(add_beveled_box("WorkstationPCPower", (0.016, 0.006, 0.016), (pc_x - 0.11, pc_y - 0.19, 0.31), m_bronze, 0.002, 1, rot_xyz=(0, 0, pc_yaw)))

    kb_cable = add_curve_tube(
        "DeskCableKeyboard",
        [
            (kb_x - 0.22, kb_y + 0.16, 0.020),
            (kb_x - 0.14, kb_y + 0.36, 0.008),
            (0.08, 0.32, 0.008),
            (0.24, 0.58, 0.006),
        ],
        m_cable,
        radius=0.006,
        res=8,
    )
    link(kb_cable)

    os.makedirs(OUT_DIR, exist_ok=True)
    glb_path = os.path.join(OUT_DIR, "builders_desk.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        export_materials="EXPORT",
        use_selection=False,
    )
    print("EXPORTED_GLB:", glb_path, "SIZE:", os.path.getsize(glb_path))

    # Offline RTX 5070 Cycles OptiX Reference Render for visual craft critique
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    scene.cycles.device = "GPU"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"

    scene.render.resolution_x = 1200
    scene.render.resolution_y = 800
    scene.render.filepath = PREVIEW_PATH

    world = bpy.data.worlds.new("MidnightStudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.018, 0.020, 0.026, 1.0)
        bg.inputs[1].default_value = 0.65

    bpy.ops.object.light_add(type="AREA", location=(-1.5, -2.0, 2.35))
    key_l = bpy.context.active_object
    key_l.data.energy = 115.0
    key_l.data.size = 1.6
    key_l.data.color = (1.0, 0.92, 0.82)
    key_l.rotation_euler = (Vector((-0.05, 0.0, 0.18)) - key_l.location).to_track_quat("-Z", "Y").to_euler()

    bpy.ops.object.light_add(type="AREA", location=(2.4, -1.6, 1.85))
    fill_l = bpy.context.active_object
    fill_l.data.energy = 42.0
    fill_l.data.size = 1.8
    fill_l.data.color = (0.76, 0.85, 0.98)
    fill_l.rotation_euler = (Vector((0.0, 0.0, 0.22)) - fill_l.location).to_track_quat("-Z", "Y").to_euler()

    bpy.ops.object.light_add(type="SPOT", location=(-0.96, 0.36, 0.62))
    lamp_s = bpy.context.active_object
    lamp_s.data.energy = 52.0
    lamp_s.data.spot_size = math.radians(78.0)
    lamp_s.data.spot_blend = 0.55
    lamp_s.data.color = (1.0, 0.80, 0.54)
    lamp_s.rotation_euler = (Vector((-0.45, -0.05, 0.0)) - lamp_s.location).to_track_quat("-Z", "Y").to_euler()

    bpy.ops.object.camera_add(location=(2.25, -2.85, 1.82))
    cam = bpy.context.active_object
    cam.rotation_euler = (Vector((-0.02, 0.04, 0.28)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = 42
    scene.camera = cam

    os.makedirs(os.path.dirname(PREVIEW_PATH), exist_ok=True)
    bpy.ops.render.render(write_still=True)
    print("RENDERED_CYCLES_OPTIX:", PREVIEW_PATH)


if __name__ == "__main__":
    build_desk()
