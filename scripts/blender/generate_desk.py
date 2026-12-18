"""
Generates public/models/builders_desk.glb using Blender 5.3 + Cycles OptiX verification.
Midnight Studio Futuristic Developer Workstation:
- Forged obsidian carbon composite waterfall desktop with brushed titanium perimeter trim & warm bronze/RGB under-lip accent
- Stealth cantilevered gunmetal A-frame steel legs, rear modesty channel & bronze leveling pads
- Floating anodized gunmetal monitor riser with warm diffuser strip, slim soundbar & Class-A Tube DAC + NVMe RAID bay
- Curved 21:9 Studio Ultrawide Monitor on CNC monitor arm + architectural light bar & 4K webcam
- Open Futuristic Studio Laptop on angled titanium cooling stand (backlit RGB deck + LaptopScreenPanel)
- Custom 60% RGB mechanical keyboard (10 animated KeyType_* switches + under-key glowplate + coiled aviator cable)
- Sculpted Stealth RGB Wireless Mouse (glowing RGB under-skirt, palm chevron seam, wheel halo, thumb buttons + RGB dock)
- Physical CNC "ARCADE // PLAY MODE" Toggle Switch module (clickable lever triggering Robot Gaming Mode!)
- Articulated architect lamp (full 0% cutoff toggle), espresso mug, blueprint notebook, succulent, Creeper & headphones, gyroscope, and SFF mesh workstation PC
"""

import math
import os
import bpy
import bmesh
from mathutils import Euler, Vector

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
    alpha=1.0,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if alpha < 0.999 and "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = "BLEND"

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


def add_uv_box(name, size_xyz, loc_xyz, mat, bevel_width=0.008, segments=2, rot_xyz=(0, 0, 0), uv_cube=1.0):
    obj = add_beveled_box(name, size_xyz, loc_xyz, mat, bevel_width, segments, rot_xyz)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.cube_project(cube_size=uv_cube)
    bpy.ops.object.mode_set(mode="OBJECT")
    return obj


def add_curve_tube(name, points, mat, radius=0.01, res=8, bevel_res=3):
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


def add_cylinder_between(name, p_a, p_b, r_a, r_b, mat, verts=20):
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


def make_uv_quad(name, width, height, loc_xyz, rot_xyz, mat):
    bm = bmesh.new()
    hw, hh = width * 0.5, height * 0.5
    rot_m = Euler(rot_xyz, "XYZ").to_matrix()
    center = Vector(loc_xyz)
    corners = [
        Vector((-hw, 0.0, -hh)),
        Vector(( hw, 0.0, -hh)),
        Vector(( hw, 0.0,  hh)),
        Vector((-hw, 0.0,  hh)),
    ]
    verts = [bm.verts.new(center + rot_m @ c) for c in corners]
    face = bm.faces.new(verts)
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for lp, uv in zip(face.loops, [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]):
        lp[uv_layer].uv = uv
    mesh = bpy.data.meshes.new(name + "Mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def build_futuristic_frame(link, m_steel, m_titanium, m_bronze, m_desk_glow):
    # Stealth angled industrial steel cantilever A-frame / Y-legs + continuous stabilizer sleds
    leg_x_positions = [-1.76, 1.76]
    z_top = -0.105
    z_bot = -0.48

    for lx in leg_x_positions:
        side = "L" if lx < 0 else "R"
        link(add_beveled_box(f"DeskTopRail_{side}", (0.095, 1.78, 0.048), (lx, 0.02, z_top), m_steel, 0.008, 2))
        link(add_beveled_box(f"DeskSled_{side}", (0.098, 1.82, 0.042), (lx, 0.02, z_bot), m_steel, 0.008, 2))
        for fy in (-0.78, 0.82):
            bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.048, depth=0.018, location=(lx, fy, z_bot - 0.026))
            pad = bpy.context.active_object
            pad.name = f"DeskLevelPad_{side}_{'F' if fy < 0 else 'B'}"
            pad.data.materials.append(m_bronze)
            for p in pad.data.polygons:
                p.use_smooth = True
            link(pad)

        link(add_cylinder_between(f"DeskStrutFront_{side}", Vector((lx, -0.70, z_bot + 0.02)), Vector((lx, -0.46, z_top - 0.02)), 0.036, 0.044, m_steel, verts=8))
        link(add_cylinder_between(f"DeskStrutRear_{side}", Vector((lx, 0.78, z_bot + 0.02)), Vector((lx, 0.62, z_top - 0.02)), 0.038, 0.046, m_steel, verts=8))
        link(add_cylinder_between(f"DeskStrutDiag_{side}", Vector((lx, -0.62, z_bot + 0.04)), Vector((lx, 0.66, z_top - 0.06)), 0.018, 0.018, m_titanium, verts=14))
        link(add_cylinder_between(f"DeskStrutCounter_{side}", Vector((lx, 0.66, z_bot + 0.04)), Vector((lx, -0.46, z_top - 0.05)), 0.014, 0.014, m_bronze, verts=14))

    link(add_beveled_box("DeskCrossBraceLower", (3.48, 0.055, 0.042), (0.0, 0.66, z_bot + 0.08), m_steel, 0.006, 2))
    link(add_beveled_box("DeskRearApron", (3.50, 0.045, 0.145), (0.0, 0.60, -0.20), m_steel, 0.007, 2))
    link(add_beveled_box("DeskCableHammock", (2.56, 0.24, 0.055), (0.0, 0.74, -0.155), m_titanium, 0.006, 1))
    # Subtle recessed futuristic perimeter ambient diffuser bars (back & front under-lip)
    link(add_beveled_box("DeskAmbientGlowBack", (3.46, 0.024, 0.014), (0.0, 1.07, -0.092), m_desk_glow, 0.004, 1))
    link(add_beveled_box("DeskAmbientGlowFront", (2.86, 0.014, 0.010), (0.0, -1.075, -0.090), m_desk_glow, 0.003, 1))


def build_curved_ultrawide_monitor(link, m_bezel, m_titanium, m_steel, m_bronze, m_screen, m_desk_glow):
    # Centered left-of-middle (x = -0.18) so the open Studio Laptop sits cleanly balanced on right!
    arm_x, clamp_y = -0.18, 0.94
    link(add_beveled_box("MonitorArmClamp", (0.14, 0.12, 0.085), (arm_x, clamp_y, 0.015), m_steel, 0.008, 2))
    link(add_beveled_box("MonitorArmPost", (0.065, 0.065, 0.42), (arm_x, clamp_y, 0.23), m_titanium, 0.008, 2))
    link(add_cylinder_between("MonitorArmLink", Vector((arm_x, clamp_y - 0.01, 0.42)), Vector((arm_x, 0.64, 0.68)), 0.026, 0.022, m_titanium, verts=20))
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.034, depth=0.065, location=(arm_x, clamp_y - 0.01, 0.42))
    joint = bpy.context.active_object
    joint.name = "MonitorArmJoint"
    joint.data.materials.append(m_bronze)
    for p in joint.data.polygons:
        p.use_smooth = True
    link(joint)
    link(add_beveled_box("MonitorRearMount", (0.34, 0.032, 0.24), (arm_x, 0.61, 0.69), m_titanium, 0.006, 2))

    mon_x, mon_y, mon_z = -0.18, 0.56, 0.72
    mon_tilt = math.radians(-4.0)
    tilt_m = Euler((mon_tilt, 0.0, 0.0), "XYZ").to_matrix()
    center_v = Vector((mon_x, mon_y, mon_z))

    width = 1.84
    height = 0.78
    curve_r = 3.65
    segs_x = 18

    bm_b = bmesh.new()
    thick = 0.026
    pad_w = 0.020
    pad_h = 0.022
    front_grid, back_grid = [], []
    hw = width * 0.5 + pad_w
    hh = height * 0.5 + pad_h
    for ix in range(segs_x + 1):
        u = ix / segs_x
        lx = -hw + u * (hw * 2.0)
        sag = curve_r - math.sqrt(max(0.01, curve_r * curve_r - lx * lx))
        f_col, b_col = [], []
        for lz in (-hh - 0.010, hh):
            f_col.append(bm_b.verts.new(center_v + tilt_m @ Vector((lx, -sag, lz))))
            b_col.append(bm_b.verts.new(center_v + tilt_m @ Vector((lx, -sag + thick, lz))))
        front_grid.append(f_col)
        back_grid.append(b_col)

    for ix in range(segs_x):
        bm_b.faces.new((front_grid[ix][0], front_grid[ix + 1][0], front_grid[ix + 1][1], front_grid[ix][1]))
        bm_b.faces.new((back_grid[ix + 1][0], back_grid[ix][0], back_grid[ix][1], back_grid[ix + 1][1]))
        bm_b.faces.new((front_grid[ix][1], front_grid[ix + 1][1], back_grid[ix + 1][1], back_grid[ix][1]))
        bm_b.faces.new((back_grid[ix][0], back_grid[ix + 1][0], front_grid[ix + 1][0], front_grid[ix][0]))
    bm_b.faces.new((back_grid[0][0], front_grid[0][0], front_grid[0][1], back_grid[0][1]))
    bm_b.faces.new((front_grid[-1][0], back_grid[-1][0], back_grid[-1][1], front_grid[-1][1]))
    bmesh.ops.recalc_face_normals(bm_b, faces=bm_b.faces)
    m_ch = bpy.data.meshes.new("MonitorChassisMesh")
    bm_b.to_mesh(m_ch)
    bm_b.free()
    chassis = bpy.data.objects.new("MonitorChassis", m_ch)
    chassis.data.materials.append(m_bezel)
    for p in chassis.data.polygons:
        p.use_smooth = True
    bpy.context.collection.objects.link(chassis)
    link(chassis)

    bm_s = bmesh.new()
    uv_l = bm_s.loops.layers.uv.new("UVMap")
    s_grid = []
    shw = width * 0.5
    shh = height * 0.5
    for ix in range(segs_x + 1):
        u = ix / segs_x
        lx = -shw + u * width
        sag = curve_r - math.sqrt(max(0.01, curve_r * curve_r - lx * lx))
        v_bot = bm_s.verts.new(center_v + tilt_m @ Vector((lx, -sag - 0.004, -shh + 0.002)))
        v_top = bm_s.verts.new(center_v + tilt_m @ Vector((lx, -sag - 0.004, shh - 0.002)))
        s_grid.append((v_bot, v_top, u))
    for ix in range(segs_x):
        vb0, vt0, u0 = s_grid[ix]
        vb1, vt1, u1 = s_grid[ix + 1]
        f = bm_s.faces.new((vb0, vb1, vt1, vt0))
        for lp, uv in zip(f.loops, [(u0, 0.0), (u1, 0.0), (u1, 1.0), (u0, 1.0)]):
            lp[uv_l].uv = uv
    m_sc = bpy.data.meshes.new("MonitorScreenMesh")
    bm_s.to_mesh(m_sc)
    bm_s.free()
    scr_obj = bpy.data.objects.new("MonitorScreen", m_sc)
    scr_obj.data.materials.append(m_screen)
    bpy.context.collection.objects.link(scr_obj)
    link(scr_obj)

    link(add_beveled_box("MonitorChinLogo", (0.075, 0.004, 0.008), (mon_x, mon_y - 0.004, mon_z - hh - 0.005), m_bronze, 0.001, 1, rot_xyz=(mon_tilt, 0, 0)))

    bar_z = mon_z + hh + 0.022
    link(add_beveled_box("MonitorLightBarBody", (0.86, 0.036, 0.028), (mon_x, mon_y - 0.014, bar_z), m_steel, 0.007, 2, rot_xyz=(mon_tilt, 0, 0)))
    link(add_beveled_box("MonitorLightBarEmitter", (0.78, 0.018, 0.008), (mon_x, mon_y - 0.020, bar_z - 0.012), m_desk_glow, 0.002, 1, rot_xyz=(mon_tilt, 0, 0)))
    link(add_beveled_box("StudioWebcamBody", (0.088, 0.038, 0.030), (mon_x, mon_y - 0.016, bar_z + 0.024), m_bezel, 0.007, 2, rot_xyz=(mon_tilt, 0, 0)))
    bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.009, depth=0.006, location=(mon_x, mon_y - 0.036, bar_z + 0.024), rotation=(math.pi / 2 + mon_tilt, 0, 0))
    lens = bpy.context.active_object
    lens.name = "StudioWebcamLens"
    lens.data.materials.append(m_bronze)
    for p in lens.data.polygons:
        p.use_smooth = True
    link(lens)


def build_studio_laptop(link, m_steel, m_titanium, m_bezel, m_bronze, m_rgb_kb, m_laptop_screen):
    # Open Futuristic Dev/Gaming Laptop on CNC Riser Stand to right of Ultrawide, clearly visible behind mat & clear of headphones!
    lx, ly, lz = 1.05, 0.44, 0.145
    yaw = math.radians(-25.0)
    deck_tilt = math.radians(-14.0)  # slopes down toward user
    c_y, s_y = math.cos(yaw), math.sin(yaw)

    # Brushed Titanium Ergonomic Laptop Stand
    link(add_beveled_box("LaptopStandBase", (0.44, 0.34, 0.016), (lx, ly, 0.008), m_titanium, 0.005, 2, rot_xyz=(0, 0, yaw)))
    for sx in (-0.16, 0.16):
        px = lx + sx * c_y
        py = ly + sx * s_y
        link(add_beveled_box(f"LaptopStandLeg_{'L' if sx < 0 else 'R'}", (0.028, 0.24, 0.135), (px, py + 0.03, 0.072), m_titanium, 0.005, 2, rot_xyz=(0, 0, yaw)))
    link(add_beveled_box("LaptopStandCradle", (0.46, 0.36, 0.018), (lx, ly, lz - 0.016), m_steel, 0.005, 2, rot_xyz=(deck_tilt, 0, yaw)))

    # Unibody Stealth Laptop Deck Chassis
    deck_rot = Euler((deck_tilt, 0.0, yaw), "XYZ")
    deck_m = deck_rot.to_matrix()
    origin = Vector((lx, ly, lz))

    def dpos(ox, oy, oz):
        return tuple(origin + deck_m @ Vector((ox, oy, oz)))

    link(add_beveled_box("LaptopChassis", (0.60, 0.40, 0.022), dpos(0, 0, 0.011), m_steel, 0.006, 2, rot_xyz=(deck_tilt, 0, yaw)))
    # Frosted RGB Backlit Keyboard Deck + Metallic Key Block + Glass Trackpad
    link(add_beveled_box("LaptopKeyboardGlow", (0.48, 0.19, 0.008), dpos(0, 0.06, 0.021), m_rgb_kb, 0.002, 1, rot_xyz=(deck_tilt, 0, yaw)))
    link(add_beveled_box("LaptopKeyBlock", (0.46, 0.17, 0.008), dpos(0, 0.06, 0.024), m_bezel, 0.002, 1, rot_xyz=(deck_tilt, 0, yaw)))
    link(add_beveled_box("LaptopTrackpad", (0.18, 0.11, 0.004), dpos(0, -0.10, 0.022), m_titanium, 0.002, 1, rot_xyz=(deck_tilt, 0, yaw)))
    # Brushed Bronze hinge bar
    link(add_beveled_box("LaptopHinge", (0.48, 0.022, 0.024), dpos(0, 0.195, 0.022), m_bronze, 0.004, 1, rot_xyz=(deck_tilt, 0, yaw)))

    # Open Laptop Screen Lid hinged seamlessly along rear of deck (+0.195) tilted back ~106 degrees total
    lid_tilt = math.radians(-18.0)  # leans gently back from vertical
    hinge_world = origin + deck_m @ Vector((0, 0.198, 0.026))
    lid_m = Euler((lid_tilt, 0.0, yaw), "XYZ").to_matrix()
    lid_center = hinge_world + lid_m @ Vector((0, 0, 0.198))
    link(add_beveled_box("LaptopLid", (0.60, 0.016, 0.39), tuple(lid_center), m_steel, 0.005, 2, rot_xyz=(lid_tilt, 0, yaw)))

    scr_center = hinge_world + lid_m @ Vector((0, -0.010, 0.198))
    scr = make_uv_quad("LaptopScreenPanel", 0.568, 0.354, tuple(scr_center), (lid_tilt, 0, yaw), m_laptop_screen)
    link(scr)


def build_riser_and_gear_bay(link, m_carbon, m_steel, m_titanium, m_bronze, m_desk_glow):
    rx, ry, rz = -0.18, 0.58, 0.128
    link(add_uv_box("DeskRiserTop", (1.76, 0.38, 0.026), (rx, ry, rz), m_carbon, 0.007, 2, uv_cube=1.76))
    link(add_beveled_box("DeskRiserTrim", (1.77, 0.39, 0.006), (rx, ry, rz), m_titanium, 0.001, 1))
    for lx in (rx - 0.82, rx + 0.82):
        link(add_beveled_box(f"DeskRiserLeg_{'L' if lx < 0 else 'R'}", (0.036, 0.34, 0.118), (lx, ry, 0.059), m_steel, 0.005, 2))
    link(add_beveled_box("DeskRiserLightStrip", (1.54, 0.018, 0.008), (rx, ry - 0.15, rz - 0.014), m_desk_glow, 0.002, 1))

    # Left Bay: Class-A Tube Audio DAC
    dac_x, dac_y = -0.68, 0.56
    link(add_beveled_box("AudioDACChassis", (0.26, 0.20, 0.060), (dac_x, dac_y, 0.030), m_steel, 0.006, 2))
    link(add_beveled_box("AudioDACFace", (0.25, 0.010, 0.054), (dac_x, dac_y - 0.101, 0.030), m_titanium, 0.003, 1))
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.018, depth=0.022, location=(dac_x + 0.07, dac_y - 0.11, 0.030), rotation=(math.pi / 2, 0, 0))
    knob = bpy.context.active_object
    knob.name = "AudioDACKnob"
    knob.data.materials.append(m_bronze)
    for p in knob.data.polygons:
        p.use_smooth = True
    link(knob)
    bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.015, depth=0.024, location=(dac_x - 0.04, dac_y - 0.02, 0.070))
    tube = bpy.context.active_object
    tube.name = "AudioDACTube"
    tube.data.materials.append(m_desk_glow)
    for p in tube.data.polygons:
        p.use_smooth = True
    link(tube)

    # Center-Right Bay: Sleek Minimalist Futuristic Soundbar + NVMe Compute Module
    link(add_beveled_box("DeskSoundbar", (0.72, 0.095, 0.068), (0.04, 0.54, 0.034), m_steel, 0.012, 2))
    link(add_beveled_box("DeskSoundbarGrille", (0.68, 0.010, 0.048), (0.04, 0.490, 0.034), m_titanium, 0.003, 1))


def build_game_mode_switch_console(link, m_steel, m_titanium, m_bronze, m_switch_plate, m_switch_led):
    # Prominent CNC Physical "ARCADE // PLAY MODE" Switch Console on the bottom-right corner of the desk!
    gx, gy = 1.62, -0.76
    yaw = math.radians(-18.0)
    c_y, s_y = math.cos(yaw), math.sin(yaw)

    def sloc(lx, ly, lz):
        return (gx + lx * c_y - ly * s_y, gy + lx * s_y + ly * c_y, lz)

    # Heavy angled gunmetal deck + brushed titanium chamfer trim
    link(add_beveled_box("GameSwitchBase", (0.28, 0.28, 0.052), (gx, gy, 0.026), m_steel, 0.008, 2, rot_xyz=(math.radians(-6.0), 0, yaw)))
    link(add_beveled_box("GameSwitchBezel", (0.264, 0.264, 0.008), (gx, gy, 0.051), m_titanium, 0.003, 1, rot_xyz=(math.radians(-6.0), 0, yaw)))

    # UV Engraved Plate on top front reading ARCADE // PLAY MODE
    plate = make_uv_quad("GameSwitchFace", 0.23, 0.115, sloc(0, -0.056, 0.052), (math.radians(-84.0), 0, yaw), m_switch_plate)
    link(plate)

    # Illuminated Switch Status Light Bar along front bevel edge
    link(add_beveled_box("GameSwitchLED", (0.22, 0.016, 0.014), sloc(0, -0.138, 0.025), m_switch_led, 0.003, 1, rot_xyz=(math.radians(-6.0), 0, yaw)))

    # Sculpted Mechanical Lever Pivot + Brushed Bronze Rocker Bat Handle (rotated live via code!)
    pivot = bpy.data.objects.new("GameSwitchLeverPivot", None)
    pivot.location = sloc(0, 0.052, 0.058)
    pivot.rotation_euler = (math.radians(-26.0), 0.0, yaw)
    bpy.context.collection.objects.link(pivot)
    link(pivot)

    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.030, depth=0.018, location=(0, 0, 0))
    collar = bpy.context.active_object
    collar.name = "GameSwitchCollar"
    collar.data.materials.append(m_bronze)
    for p in collar.data.polygons:
        p.use_smooth = True
    collar.parent = pivot

    stick = add_cylinder_between("GameSwitchLever", Vector((0, 0, 0.004)), Vector((0, 0, 0.082)), 0.010, 0.016, m_bronze, verts=18)
    stick.parent = pivot
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.022, location=(0, 0, 0.086))
    tip = bpy.context.active_object
    tip.name = "GameSwitchTip"
    tip.data.materials.append(m_switch_led)
    for p in tip.data.polygons:
        p.use_smooth = True
    tip.parent = pivot


def build_rgb_gaming_mouse(link, m_body, m_trim, m_bronze, m_titanium, m_mouse_rgb):
    # Prominent Futuristic Stealth RGB Wireless Gaming Mouse + Matching RGB Charging Dock!
    bm = bmesh.new()
    rings_u = 12
    rings_v = 14
    mx, my, mz = 0.50, -0.26, 0.012
    yaw = math.radians(-8.0)
    cos_y, sin_y = math.cos(yaw), math.sin(yaw)

    def to_world(lx, ly, lz):
        return Vector((mx + lx * cos_y - ly * sin_y, my + lx * sin_y + ly * cos_y, mz + lz))

    grid = []
    for iu in range(rings_u):
        u = iu / (rings_u - 1)
        ly = -0.128 + u * 0.256
        half_w = 0.078 * math.sin(math.pow(u, 0.62) * math.pi * 0.88 + 0.18)
        h_profile = 0.056 * math.sin(math.pow(u, 0.72) * math.pi * 0.82 + 0.22) * (1.12 - 0.34 * u)
        row = []
        for iv in range(rings_v):
            ang = math.pi * (iv / (rings_v - 1))
            lx = math.cos(ang) * half_w
            lz = max(0.005, math.sin(ang) * h_profile)
            if lx < -0.025 and 0.25 < u < 0.72:
                lx += 0.005 * math.sin(((u - 0.25) / 0.47) * math.pi)
            row.append(bm.verts.new(to_world(lx, ly, lz)))
        grid.append(row)

    for iu in range(rings_u - 1):
        for iv in range(rings_v - 1):
            bm.faces.new((grid[iu][iv], grid[iu + 1][iv], grid[iu + 1][iv + 1], grid[iu][iv + 1]))
    base_center = bm.verts.new(to_world(0.0, 0.0, 0.005))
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
    link(mouse_obj)

    # 1. Scroll wheel + Luminous RGB Scroll Wheel Halo Ring!
    bpy.ops.mesh.primitive_cylinder_add(vertices=22, radius=0.014, depth=0.011, location=tuple(to_world(0.0, 0.062, 0.035)), rotation=(0.0, math.pi / 2, yaw))
    wheel = bpy.context.active_object
    wheel.name = "MouseWheel"
    wheel.data.materials.append(m_bronze)
    for p in wheel.data.polygons:
        p.use_smooth = True
    link(wheel)

    bpy.ops.mesh.primitive_torus_add(major_segments=24, minor_segments=8, major_radius=0.0155, minor_radius=0.0028, location=tuple(to_world(0.0, 0.062, 0.035)), rotation=(0.0, math.pi / 2, yaw))
    whalo = bpy.context.active_object
    whalo.name = "MouseRGBWheelHalo"
    whalo.data.materials.append(m_mouse_rgb)
    for p in whalo.data.polygons:
        p.use_smooth = True
    link(whalo)

    # 2. Split Front Seam + Dual Illuminated RGB V-Chevron Palm Crests + Dual Side Macro Buttons
    link(add_beveled_box("MouseSplitSeam", (0.003, 0.108, 0.005), tuple(to_world(0.0, 0.062, 0.041)), m_trim, bevel_width=0.001, segments=1, rot_xyz=(math.radians(-14.0), 0.0, yaw)))
    for side, sx in (("L", -0.022), ("R", 0.022)):
        link(add_beveled_box(f"MouseRGBCrest_{side}", (0.007, 0.064, 0.007), tuple(to_world(sx, -0.056, 0.042)), m_mouse_rgb, 0.002, 1, rot_xyz=(math.radians(14.0), 0, yaw + (0.28 if sx < 0 else -0.28))))
    for bi, by in enumerate((-0.01, 0.03)):
        link(add_beveled_box(f"MouseSideBtn_{bi}", (0.008, 0.026, 0.008), tuple(to_world(-0.074, by, 0.024)), m_titanium, 0.002, 1, rot_xyz=(0, 0, yaw)))

    # 3. Full-Perimeter Bottom RGB Underglow Diffuser Skirt (crisp visible gamer halo on dark mat!)
    skirt_pts = []
    for iu in range(28):
        ang = (iu / 28.0) * math.tau
        lx = math.cos(ang) * 0.074
        ly = math.sin(ang) * 0.122
        skirt_pts.append(tuple(to_world(lx, ly, 0.0055)))
    skirt_pts.append(skirt_pts[0])
    link(add_curve_tube("MouseRGBSkirt", skirt_pts, m_mouse_rgb, radius=0.0055, res=4, bevel_res=2))

    # 4. Angled Magnetic RGB Charging Dock ahead of mouse
    dx, dy = 0.56, 0.04
    link(add_beveled_box("MouseDock", (0.088, 0.068, 0.026), (dx, dy, 0.013), m_titanium, 0.005, 2, rot_xyz=(0, 0, yaw)))
    link(add_beveled_box("MouseDockRGB", (0.092, 0.072, 0.007), (dx, dy, 0.005), m_mouse_rgb, 0.002, 1, rot_xyz=(0, 0, yaw)))


def build_coiled_aviator_cable(link, kb_x, kb_y, m_cable, m_bronze):
    coil_pts = [(kb_x - 0.30, kb_y + 0.165, 0.022), (kb_x - 0.30, kb_y + 0.24, 0.024)]
    coils = 13
    steps = coils * 8
    for s in range(steps + 1):
        t = s / steps
        ang = t * coils * math.tau
        coil_pts.append((-0.44 + t * 0.30, 0.065 + math.cos(ang) * 0.022, max(0.012, 0.026 + math.sin(ang) * 0.022)))
    coil_pts.extend([(-0.08, 0.09, 0.014), (0.06, 0.18, 0.012), (0.20, 0.28, 0.006)])
    link(add_curve_tube("KeyboardCoiledCable", coil_pts, m_cable, radius=0.0065, res=5, bevel_res=2))
    link(add_cylinder_between("KeyboardAviatorConnector", Vector((-0.07, 0.095, 0.016)), Vector((0.02, 0.155, 0.016)), 0.015, 0.015, m_bronze, verts=16))


def build_studio_headphones(link, m_steel, m_pad, m_cup, m_bronze):
    st_x, st_y = 1.56, -0.34
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.115, depth=0.018, location=(st_x, st_y, 0.009))
    base = bpy.context.active_object
    base.name = "HeadphoneStandBase"
    base.data.materials.append(m_steel)
    for p in base.data.polygons:
        p.use_smooth = True
    link(base)
    link(add_cylinder_between("HeadphoneStandPole", Vector((st_x, st_y + 0.03, 0.018)), Vector((st_x, st_y + 0.015, 0.43)), 0.014, 0.011, m_bronze, verts=16))
    link(add_beveled_box("HeadphoneStandCradle", (0.075, 0.068, 0.018), (st_x, st_y + 0.01, 0.436), m_steel, 0.007, 2))

    hp_group = bpy.data.objects.new("HeadphonesGroup", None)
    hp_group.location = (st_x, st_y + 0.01, 0.272)
    hp_group.rotation_euler = (0.0, 0.0, math.radians(-26.0))
    bpy.context.collection.objects.link(hp_group)
    link(hp_group)

    for side, sx in [("L", -0.118), ("R", 0.118)]:
        sign = 1.0 if sx > 0 else -1.0
        bpy.ops.mesh.primitive_torus_add(major_segments=28, minor_segments=12, major_radius=0.056, minor_radius=0.019, location=(sx - sign * 0.010, 0.0, -0.025), rotation=(0.0, math.pi / 2 + sign * 0.09, 0.0))
        pad = bpy.context.active_object
        pad.name = f"HeadphonePad_{side}"
        pad.scale = (1.0, 0.82, 1.18)
        bpy.ops.object.transform_apply(scale=True)
        pad.data.materials.append(m_pad)
        for p in pad.data.polygons:
            p.use_smooth = True
        pad.parent = hp_group

        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=14, radius=0.066, location=(sx + sign * 0.009, 0.0, -0.025))
        shell = bpy.context.active_object
        shell.name = f"HeadphoneCup_{side}"
        shell.scale = (0.42, 0.80, 1.14)
        bpy.ops.object.transform_apply(scale=True)
        shell.data.materials.append(m_cup)
        for p in shell.data.polygons:
            p.use_smooth = True
        shell.parent = hp_group

        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.036, depth=0.008, location=(sx + sign * 0.034, 0.0, -0.025), rotation=(0.0, math.pi / 2, 0.0))
        badge = bpy.context.active_object
        badge.name = f"HeadphoneTrim_{side}"
        badge.scale = (1.0, 0.82, 1.12)
        bpy.ops.object.transform_apply(scale=True)
        badge.data.materials.append(m_bronze)
        for p in badge.data.polygons:
            p.use_smooth = True
        badge.parent = hp_group

        yoke = add_curve_tube(f"HeadphoneYoke_{side}", [(sx + sign * 0.018, -0.036, -0.025), (sx + sign * 0.026, 0.0, 0.045), (sx + sign * 0.018, 0.036, -0.025)], m_bronze, radius=0.0055, res=8)
        yoke.parent = hp_group

    band_pts = [(math.cos(math.pi * (i / 18)) * 0.136, 0.0, 0.025 + math.sin(math.pi * (i / 18)) * 0.155) for i in range(19)]
    band = add_curve_tube("HeadphoneBand", band_pts, m_pad, radius=0.014, res=10, bevel_res=4)
    band.parent = hp_group


def build_architect_lamp(link, m_steel, m_bronze, m_shade, m_bulb):
    p0 = Vector((-1.68, 0.16, 0.0))
    p1 = Vector((-1.78, 0.20, 0.44))
    p2 = Vector((-1.32, -0.04, 0.78))

    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.125, depth=0.024, location=(p0.x, p0.y, 0.012))
    base = bpy.context.active_object
    base.name = "LampBase"
    base.data.materials.append(m_steel)
    for p in base.data.polygons:
        p.use_smooth = True
    link(base)

    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.020, depth=0.022, location=(p0.x + 0.062, p0.y - 0.048, 0.030))
    knob = bpy.context.active_object
    knob.name = "LampSwitch"
    knob.data.materials.append(m_bronze)
    for p in knob.data.polygons:
        p.use_smooth = True
    link(knob)

    for offset_x in (-0.012, 0.012):
        link(add_cylinder_between(f"LampArmLower_{offset_x:+.3f}", p0 + Vector((offset_x, 0.0, 0.02)), p1 + Vector((offset_x, 0.0, 0.0)), 0.0085, 0.0085, m_steel))

    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.020, depth=0.044, location=tuple(p1), rotation=(0.0, math.pi / 2, 0.0))
    elbow = bpy.context.active_object
    elbow.name = "LampElbow"
    elbow.data.materials.append(m_bronze)
    for p in elbow.data.polygons:
        p.use_smooth = True
    link(elbow)

    link(add_cylinder_between("LampArmUpper", p1, p2, 0.009, 0.008, m_steel))

    target = Vector((-0.82, -0.26, 0.0))
    aim_rot = (target - p2).to_track_quat("-Z", "Y").to_euler()
    head_pivot = bpy.data.objects.new("LampHeadPivot", None)
    head_pivot.location = tuple(p2)
    head_pivot.rotation_euler = aim_rot
    bpy.context.collection.objects.link(head_pivot)
    link(head_pivot)

    bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=0.115, radius2=0.038, depth=0.13, location=(0.0, 0.0, -0.045))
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


def build_coffee_mug(link, m_mug, m_coffee, m_steel, m_bronze):
    mug_x, mug_y = -1.68, -0.26
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.108, depth=0.010, location=(mug_x, mug_y, 0.005))
    coaster = bpy.context.active_object
    coaster.name = "CoffeeCoaster"
    coaster.data.materials.append(m_steel)
    for p in coaster.data.polygons:
        p.use_smooth = True
    link(coaster)
    bpy.ops.mesh.primitive_torus_add(major_segments=32, minor_segments=10, major_radius=0.106, minor_radius=0.003, location=(mug_x, mug_y, 0.010))
    trim = bpy.context.active_object
    trim.name = "CoffeeCoasterTrim"
    trim.data.materials.append(m_bronze)
    for p in trim.data.polygons:
        p.use_smooth = True
    link(trim)

    bm = bmesh.new()
    segs = 32
    profile = [(0.0, 0.010), (0.068, 0.010), (0.078, 0.025), (0.082, 0.158), (0.080, 0.172), (0.074, 0.175), (0.068, 0.170), (0.067, 0.140), (0.064, 0.030), (0.0, 0.030)]
    rings = []
    for r, z in profile:
        if r == 0.0:
            rings.append([bm.verts.new((mug_x, mug_y, z))])
        else:
            rings.append([bm.verts.new((mug_x + math.cos(i / segs * math.tau) * r, mug_y + math.sin(i / segs * math.tau) * r, z)) for i in range(segs)])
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
    link(mug_obj)

    ha = math.radians(-22.0)
    ca, sa = math.cos(ha), math.sin(ha)
    link(add_curve_tube("CoffeeHandle", [(mug_x + ca * 0.072, mug_y + sa * 0.072, 0.140), (mug_x + ca * 0.125, mug_y + sa * 0.125, 0.138), (mug_x + ca * 0.130, mug_y + sa * 0.130, 0.092), (mug_x + ca * 0.122, mug_y + sa * 0.122, 0.054), (mug_x + ca * 0.072, mug_y + sa * 0.072, 0.052)], m_mug, radius=0.011, res=10))

    bm_c = bmesh.new()
    verts_c = [bm_c.verts.new((mug_x + math.cos(i / 28 * math.tau) * 0.068, mug_y + math.sin(i / 28 * math.tau) * 0.068, 0.154)) for i in range(28)]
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
    link(coffee)


def build_open_notebook(link, m_cover, m_spread, m_bronze, m_titanium):
    nb_x, nb_y = -1.28, -0.58
    nb_yaw = math.radians(12.0)
    c_n, s_n = math.cos(nb_yaw), math.sin(nb_yaw)

    link(add_beveled_box("NotebookCover", (0.44, 0.30, 0.014), (nb_x, nb_y, 0.007), m_cover, 0.004, 2, rot_xyz=(0, 0, nb_yaw)))
    bm_p = bmesh.new()
    uv_l = bm_p.loops.layers.uv.new("UVMap")
    cols = 14
    pw, pd = 0.415, 0.278
    rows_top = []
    for ix in range(cols + 1):
        u = ix / cols
        lx = (u - 0.5) * pw
        arch = abs(u - 0.5) * 2.0
        lz = 0.016 + math.sin(arch * math.pi) * 0.010 + arch * 0.003
        col_v = []
        for iy in (-pd * 0.5, pd * 0.5):
            col_v.append(bm_p.verts.new((nb_x + lx * c_n - iy * s_n, nb_y + lx * s_n + iy * c_n, lz)))
        rows_top.append((col_v[0], col_v[1], u))
    for ix in range(cols):
        v00, v01, u0 = rows_top[ix]
        v10, v11, u1 = rows_top[ix + 1]
        f = bm_p.faces.new((v00, v10, v11, v01))
        for lp, uv in zip(f.loops, [(u0, 0.0), (u1, 0.0), (u1, 1.0), (u0, 1.0)]):
            lp[uv_l].uv = uv
    bmesh.ops.recalc_face_normals(bm_p, faces=bm_p.faces)
    mp = bpy.data.meshes.new("NotebookPagesMesh")
    bm_p.to_mesh(mp)
    bm_p.free()
    pages = bpy.data.objects.new("NotebookPages", mp)
    pages.data.materials.append(m_spread)
    for p in pages.data.polygons:
        p.use_smooth = True
    bpy.context.collection.objects.link(pages)
    link(pages)
    link(add_cylinder_between("MechanicalPen", Vector((nb_x + 0.06, nb_y - 0.11, 0.032)), Vector((nb_x + 0.18, nb_y + 0.09, 0.032)), 0.007, 0.006, m_bronze, verts=6))
    link(add_beveled_box("ArchitectScale", (0.28, 0.026, 0.008), (-1.28, -0.82, 0.004), m_titanium, 0.002, 1, rot_xyz=(0, 0, math.radians(-3.0))))


def build_gyroscope_sculpture(link, m_steel, m_bronze, m_titanium):
    gx, gy = 0.98, -0.60
    bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=0.095, depth=0.022, location=(gx, gy, 0.011))
    base = bpy.context.active_object
    base.name = "GyroBase"
    base.data.materials.append(m_steel)
    for p in base.data.polygons:
        p.use_smooth = True
    link(base)
    link(add_cylinder_between("GyroStem", Vector((gx, gy, 0.020)), Vector((gx, gy, 0.062)), 0.010, 0.008, m_bronze, verts=16))

    gyro_pivot = bpy.data.objects.new("GyroGimbalRoot", None)
    gyro_pivot.location = (gx, gy, 0.145)
    bpy.context.collection.objects.link(gyro_pivot)
    link(gyro_pivot)

    bpy.ops.mesh.primitive_torus_add(major_segments=32, minor_segments=10, major_radius=0.082, minor_radius=0.0055, location=(0, 0, 0), rotation=(math.radians(22), 0, 0))
    ring_outer = bpy.context.active_object
    ring_outer.name = "GyroRingOuter"
    ring_outer.data.materials.append(m_bronze)
    for p in ring_outer.data.polygons:
        p.use_smooth = True
    ring_outer.parent = gyro_pivot

    bpy.ops.mesh.primitive_torus_add(major_segments=28, minor_segments=10, major_radius=0.060, minor_radius=0.0045, location=(0, 0, 0), rotation=(math.radians(22), math.radians(65), 0))
    ring_inner = bpy.context.active_object
    ring_inner.name = "GyroRingInner"
    ring_inner.data.materials.append(m_titanium)
    for p in ring_inner.data.polygons:
        p.use_smooth = True
    ring_inner.parent = gyro_pivot

    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.036, depth=0.012, location=(0, 0, 0), rotation=(math.radians(60), math.radians(18), 0))
    rotor = bpy.context.active_object
    rotor.name = "GyroRotor"
    rotor.data.materials.append(m_bronze)
    for p in rotor.data.polygons:
        p.use_smooth = True
    rotor.parent = gyro_pivot


def build_botanical_planter(link, m_ceramic, m_soil, m_leaf):
    px, py = -1.70, -0.68
    bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=0.088, depth=0.118, location=(px, py, 0.059))
    pot = bpy.context.active_object
    pot.name = "DeskPlanter"
    pot.data.materials.append(m_ceramic)
    for p in pot.data.polygons:
        p.use_smooth = True
    link(pot)
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.078, depth=0.012, location=(px, py, 0.112))
    soil = bpy.context.active_object
    soil.name = "DeskPlanterSoil"
    soil.data.materials.append(m_soil)
    link(soil)

    for layer, count, rad, z_off, pitch in [(0, 9, 0.054, 0.125, 0.92), (1, 7, 0.036, 0.142, 0.58), (2, 5, 0.019, 0.156, 0.25)]:
        for i in range(count):
            ang = (i / count) * math.tau + layer * 0.42
            bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.026, location=(px + math.cos(ang) * rad, py + math.sin(ang) * rad, z_off))
            leaf = bpy.context.active_object
            leaf.name = f"DeskSucculent_{layer}_{i}"
            leaf.scale = (1.35, 0.62, 0.34)
            leaf.rotation_euler = (0.0, pitch, ang)
            bpy.ops.object.transform_apply(scale=True)
            leaf.data.materials.append(m_leaf)
            for p in leaf.data.polygons:
                p.use_smooth = True
            link(leaf)


def build_showcase_sff_pc(link, m_steel, m_titanium, m_bronze, m_grille, m_glass, m_pc_rgb):
    pc_x, pc_y = 1.72, 0.46
    pc_yaw = math.radians(-16.0)
    c_p, s_p = math.cos(pc_yaw), math.sin(pc_yaw)

    def loc(lx, ly, lz):
        return (pc_x + lx * c_p - ly * s_p, pc_y + lx * s_p + ly * c_p, lz)

    link(add_beveled_box("WorkstationPCBody", (0.24, 0.44, 0.37), loc(0, 0, 0.185), m_steel, 0.010, 2, rot_xyz=(0, 0, pc_yaw)))
    link(add_beveled_box("WorkstationPCStrip", (0.068, 0.018, 0.352), loc(-0.072, -0.220, 0.185), m_titanium, 0.004, 1, rot_xyz=(0, 0, pc_yaw)))
    link(make_uv_quad("WorkstationPCGrille", 0.140, 0.340, loc(0.038, -0.224, 0.185), (0, 0, pc_yaw), m_grille))
    link(add_beveled_box("WorkstationPCWindow", (0.008, 0.34, 0.28), loc(-0.120, 0.0, 0.185), m_glass, 0.002, 1, rot_xyz=(0, 0, pc_yaw)))
    for fi in range(6):
        link(add_beveled_box(f"WorkstationPCHeatsink_{fi}", (0.055, 0.14, 0.008), loc(-0.065, 0.04, 0.11 + fi * 0.028), m_bronze, 0.001, 1, rot_xyz=(0, 0, pc_yaw)))
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.055, depth=0.014, location=loc(-0.065, -0.10, 0.185), rotation=(0, math.pi / 2, pc_yaw))
    fan = bpy.context.active_object
    fan.name = "WorkstationPCFan"
    fan.data.materials.append(m_titanium)
    for p in fan.data.polygons:
        p.use_smooth = True
    link(fan)
    bpy.ops.mesh.primitive_torus_add(major_segments=24, minor_segments=8, major_radius=0.062, minor_radius=0.0045, location=loc(-0.105, -0.06, 0.185), rotation=(0, math.pi / 2, pc_yaw))
    fan_ring = bpy.context.active_object
    fan_ring.name = "WorkstationPCFanRing"
    fan_ring.data.materials.append(m_pc_rgb)
    for p in fan_ring.data.polygons:
        p.use_smooth = True
    link(fan_ring)
    link(add_beveled_box("WorkstationPCPower", (0.016, 0.006, 0.016), loc(0.08, -0.224, 0.32), m_pc_rgb, 0.002, 1, rot_xyz=(0, 0, pc_yaw)))


def build_desk():
    clear_scene()

    img_carbon_col = load_packed_image("walnut_albedo.jpg", "sRGB")
    img_carbon_rough = load_packed_image("walnut_rough.jpg", "Non-Color")
    img_mat = load_packed_image("wool_mat.jpg", "sRGB")
    img_keycaps = load_packed_image("keycap_atlas.png", "sRGB")
    img_coffee = load_packed_image("coffee_crema.jpg", "sRGB")
    img_notebook = load_packed_image("notebook_spread.png", "sRGB")
    img_grille = load_packed_image("pc_grille.png", "sRGB")
    img_switch = load_packed_image("game_switch_face.png", "sRGB")

    m_obsidian_desk = make_mat(
        "DeskObsidianCarbon",
        (0.06, 0.065, 0.08),
        roughness=0.34,
        metallic=0.32,
        albedo_img=img_carbon_col,
        rough_img=img_carbon_rough,
        uv_scale=(2.2, 1.4),
    )
    m_steel = make_mat("DeskSteel", (0.072, 0.078, 0.094), roughness=0.36, metallic=0.84)
    m_titanium = make_mat("BrushedTitanium", (0.36, 0.39, 0.44), roughness=0.26, metallic=0.90)
    m_bronze = make_mat("StudioBronze", (0.72, 0.61, 0.45), roughness=0.26, metallic=0.88)
    m_mat = make_mat("DeskMatCharcoal", (0.05, 0.055, 0.068), roughness=0.86, metallic=0.0, albedo_img=img_mat, uv_scale=(1.0, 1.0))
    m_bezel = make_mat("MonitorBezel", (0.036, 0.039, 0.046), roughness=0.28, metallic=0.55)
    m_screen = make_mat("MonitorScreenMat", (0.10, 0.12, 0.16), roughness=0.14, metallic=0.04, emission=(0.90, 0.94, 1.0), emission_strength=0.9)
    m_laptop_screen = make_mat("LaptopScreenMat", (0.08, 0.12, 0.16), roughness=0.14, metallic=0.04, emission=(0.75, 0.92, 0.85), emission_strength=0.85)
    m_kb_body = make_mat("KeyboardCase", (0.085, 0.092, 0.108), roughness=0.28, metallic=0.84)
    m_keycap_atlas = make_mat("KeycapAtlasMat", (0.85, 0.85, 0.88), roughness=0.45, metallic=0.04, albedo_img=img_keycaps)
    m_kb_rgb = make_mat("KeyboardRGB", (0.28, 0.92, 0.68), roughness=0.18, metallic=0.0, emission=(0.28, 0.92, 0.68), emission_strength=1.45)
    m_mouse_rgb = make_mat("MouseRGBMat", (0.22, 0.90, 0.72), roughness=0.16, metallic=0.0, emission=(0.22, 0.90, 0.72), emission_strength=1.85)
    m_desk_glow = make_mat("StudioWarmLED", (0.76, 0.64, 0.48), roughness=0.20, emission=(0.82, 0.68, 0.46), emission_strength=1.35)
    m_switch_plate = make_mat("GameSwitchPlateMat", (0.15, 0.17, 0.22), roughness=0.35, metallic=0.22, albedo_img=img_switch)
    m_switch_led = make_mat("GameSwitchLEDMat", (0.76, 0.64, 0.48), roughness=0.18, emission=(0.82, 0.68, 0.44), emission_strength=1.40)
    m_mouse = make_mat("MouseShell", (0.082, 0.088, 0.102), roughness=0.32, metallic=0.24)
    m_mouse_trim = make_mat("MouseTrim", (0.025, 0.027, 0.032), roughness=0.65, metallic=0.05)
    m_pad = make_mat("HeadphonePad", (0.048, 0.050, 0.058), roughness=0.72, metallic=0.02)
    m_cup = make_mat("HeadphoneShell", (0.085, 0.090, 0.105), roughness=0.30, metallic=0.50)
    m_mug = make_mat("MugCeramic", (0.095, 0.102, 0.118), roughness=0.32, metallic=0.06)
    m_coffee = make_mat("CoffeeFill", (0.14, 0.08, 0.04), roughness=0.14, metallic=0.03, albedo_img=img_coffee)
    m_lamp_shade = make_mat("LampShadeMat", (0.065, 0.070, 0.080), roughness=0.32, metallic=0.68)
    m_lamp_glow = make_mat("LampBulb", (1.0, 0.87, 0.65), roughness=0.2, emission=(1.0, 0.82, 0.54), emission_strength=2.8)
    m_notebook = make_mat("NotebookCover", (0.06, 0.065, 0.075), roughness=0.68, metallic=0.02)
    m_notebook_spread = make_mat("NotebookSpreadMat", (0.88, 0.85, 0.79), roughness=0.78, metallic=0.0, albedo_img=img_notebook)
    m_cable = make_mat("BraidedCable", (0.045, 0.048, 0.055), roughness=0.68, metallic=0.05)
    m_grille = make_mat("PCMeshGrille", (0.12, 0.13, 0.15), roughness=0.45, metallic=0.75, albedo_img=img_grille)
    m_glass = make_mat("SmokedGlass", (0.05, 0.06, 0.07), roughness=0.10, metallic=0.1, alpha=0.42)
    m_ceramic = make_mat("PlanterCeramic", (0.18, 0.19, 0.22), roughness=0.62, metallic=0.04)
    m_soil = make_mat("PlanterSoil", (0.05, 0.04, 0.03), roughness=0.92, metallic=0.0)
    m_leaf = make_mat("SucculentSage", (0.15, 0.26, 0.18), roughness=0.48, metallic=0.0)

    root = bpy.data.objects.new("BuildersDeskRoot", None)
    bpy.context.collection.objects.link(root)

    def link(obj):
        obj.parent = root
        return obj

    # 1. Forged Obsidian Carbon Composite Waterfall Desktop (4.16 x 2.22) + Brushed Titanium/Bronze Chamfer
    link(add_uv_box("TableTop", (4.16, 2.22, 0.095), (0.0, 0.0, -0.0475), m_obsidian_desk, 0.020, 3, uv_cube=4.16))
    link(add_beveled_box("TableBronzeTrim", (4.17, 2.23, 0.009), (0.0, 0.0, -0.048), m_titanium, 0.002, 1))
    build_futuristic_frame(link, m_steel, m_titanium, m_bronze, m_desk_glow)

    bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=0.052, depth=0.008, location=(0.20, 0.28, 0.003))
    grommet = bpy.context.active_object
    grommet.name = "CableGrommet"
    grommet.data.materials.append(m_bronze)
    link(grommet)

    # Robot & Creeper futuristic charging/display docks
    bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=0.165, depth=0.006, location=(-1.22, 0.02, 0.003))
    rpad = bpy.context.active_object
    rpad.name = "RobotChargingPad"
    rpad.data.materials.append(m_steel)
    link(rpad)
    link(add_beveled_box("CreeperDisplayPlinth", (0.22, 0.22, 0.007), (0.96, -0.14, 0.0035), m_steel, 0.003, 1, rot_xyz=(0, 0, math.radians(12))))

    # 2. Obsidian Stitched Desk Mat + Subtle RGB Edge Diffuser Border (x in [-0.94, +0.76])
    link(add_beveled_box("DeskMat", (1.70, 0.84, 0.011), (-0.09, -0.28, 0.0055), m_steel, 0.004, 2))
    link(add_beveled_box("DeskMatEdgeRGB", (1.712, 0.852, 0.005), (-0.09, -0.28, 0.004), m_kb_rgb, 0.002, 1))
    link(make_uv_quad("DeskMatSurface", 1.68, 0.82, (-0.09, -0.28, 0.0114), (math.radians(-90.0), 0.0, 0.0), m_mat))
    link(add_beveled_box("DeskMatBronzeTag", (0.055, 0.024, 0.003), (0.64, -0.62, 0.013), m_bronze, 0.001, 1))

    # 3. ONE Ultrawide Curved Monitor + Riser + ONE Futuristic Open Studio Laptop
    build_riser_and_gear_bay(link, m_obsidian_desk, m_steel, m_titanium, m_bronze, m_desk_glow)
    build_curved_ultrawide_monitor(link, m_bezel, m_titanium, m_steel, m_bronze, m_screen, m_desk_glow)
    build_studio_laptop(link, m_steel, m_titanium, m_bezel, m_bronze, m_kb_rgb, m_laptop_screen)

    # 4. Sexy Gasket-Mount Mechanical Keyboard with Luminous Underglow Backplate & 10 Animated Keycaps
    kb_x, kb_y = -0.18, -0.26
    kb_tilt = math.radians(-5.2)
    kb_yaw = math.radians(1.6)
    cos_y, sin_y = math.cos(kb_yaw), math.sin(kb_yaw)
    link(add_beveled_box("KeyboardCase", (0.93, 0.335, 0.034), (kb_x, kb_y, 0.029), m_kb_body, 0.007, 2, rot_xyz=(kb_tilt, 0, kb_yaw)))
    link(add_beveled_box("KeyboardBackplateRGB", (0.87, 0.285, 0.008), (kb_x, kb_y, 0.043), m_kb_rgb, 0.002, 1, rot_xyz=(kb_tilt, 0, kb_yaw)))
    link(add_beveled_box("KeyboardBronzeWeight", (0.938, 0.022, 0.024), (kb_x, kb_y + 0.165, 0.028), m_titanium, 0.004, 1, rot_xyz=(kb_tilt, 0, kb_yaw)))
    link(add_beveled_box("KeyboardRGBStrip", (0.916, 0.350, 0.009), (kb_x, kb_y, 0.017), m_kb_rgb, 0.002, 1, rot_xyz=(kb_tilt, 0, kb_yaw)))

    animated_coords = {(1, 3), (1, 4), (1, 5), (1, 8), (1, 9), (2, 1), (2, 2), (2, 3), (2, 7), (4, 3)}

    def add_keycap_to_bm(bm_target, uv_layer_t, r, c, kw, cx_l):
        cy_l = ((5 - 1) * 0.5 - r) * 0.058
        wx = kb_x + cx_l * cos_y - cy_l * sin_y
        wy = kb_y + cx_l * sin_y + cy_l * cos_y
        wz = 0.052 + cy_l * math.sin(-kb_tilt)
        hx, hy, hz = kw * 0.5, 0.023, 0.011
        verts = []
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    taper = 0.80 if sz > 0 else 1.0
                    lx, ly, lz = sx * hx * taper, sy * hy * taper, sz * hz
                    verts.append(bm_target.verts.new((wx + lx * cos_y - ly * sin_y, wy + lx * sin_y + ly * cos_y, wz + lz)))

        f_bot = bm_target.faces.new((verts[0], verts[2], verts[3], verts[1]))
        f_top = bm_target.faces.new((verts[4], verts[5], verts[7], verts[6]))
        f_s1 = bm_target.faces.new((verts[0], verts[1], verts[5], verts[4]))
        f_s2 = bm_target.faces.new((verts[2], verts[6], verts[7], verts[3]))
        f_s3 = bm_target.faces.new((verts[0], verts[4], verts[6], verts[2]))
        f_s4 = bm_target.faces.new((verts[1], verts[3], verts[7], verts[5]))

        u0 = (c + 0.06) / 14.0
        u1 = (c + (5.94 if (r == 4 and c == 3) else 1.94 if (r == 2 and c == 12) else 0.94)) / 14.0
        v_top = 1.0 - (r + 0.06) / 5.0
        v_bot = 1.0 - (r + 0.94) / 5.0
        for lp, uv in zip(f_top.loops, [(u0, v_bot), (u0, v_top), (u1, v_top), (u1, v_bot)]):
            lp[uv_layer_t].uv = uv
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

    build_coiled_aviator_cable(link, kb_x, kb_y, m_cable, m_bronze)
    build_game_mode_switch_console(link, m_steel, m_titanium, m_bronze, m_switch_plate, m_switch_led)
    build_rgb_gaming_mouse(link, m_mouse, m_mouse_trim, m_bronze, m_titanium, m_mouse_rgb)
    build_studio_headphones(link, m_steel, m_pad, m_cup, m_bronze)
    build_architect_lamp(link, m_steel, m_bronze, m_lamp_shade, m_lamp_glow)
    build_coffee_mug(link, m_mug, m_coffee, m_steel, m_bronze)
    build_open_notebook(link, m_notebook, m_notebook_spread, m_bronze, m_titanium)
    build_gyroscope_sculpture(link, m_steel, m_bronze, m_titanium)
    build_botanical_planter(link, m_ceramic, m_soil, m_leaf)
    build_showcase_sff_pc(link, m_steel, m_titanium, m_bronze, m_grille, m_glass, m_mouse_rgb)

    os.makedirs(OUT_DIR, exist_ok=True)
    glb_path = os.path.join(OUT_DIR, "builders_desk.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_draco_mesh_compression_enable=False,
        use_selection=False,
    )
    print("EXPORTED_GLB:", glb_path, "SIZE:", os.path.getsize(glb_path))

    # Offline RTX 5070 Cycles OptiX Beauty Reference Render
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
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 840
    scene.render.filepath = PREVIEW_PATH

    world = bpy.data.worlds.new("MidnightStudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.015, 0.017, 0.022, 1.0)
        bg.inputs[1].default_value = 0.65

    bpy.ops.object.light_add(type="AREA", location=(-1.6, -2.2, 2.45))
    key_l = bpy.context.active_object
    key_l.data.energy = 135.0
    key_l.data.size = 1.7
    key_l.data.color = (1.0, 0.92, 0.82)
    key_l.rotation_euler = (Vector((-0.05, 0.0, 0.18)) - key_l.location).to_track_quat("-Z", "Y").to_euler()

    bpy.ops.object.light_add(type="AREA", location=(2.6, -1.7, 1.90))
    fill_l = bpy.context.active_object
    fill_l.data.energy = 52.0
    fill_l.data.size = 1.9
    fill_l.data.color = (0.76, 0.85, 0.98)
    fill_l.rotation_euler = (Vector((0.0, 0.0, 0.22)) - fill_l.location).to_track_quat("-Z", "Y").to_euler()

    bpy.ops.object.light_add(type="SPOT", location=(-1.32, -0.04, 0.68))
    lamp_s = bpy.context.active_object
    lamp_s.data.energy = 58.0
    lamp_s.data.spot_size = math.radians(78.0)
    lamp_s.data.spot_blend = 0.55
    lamp_s.data.color = (1.0, 0.80, 0.54)
    lamp_s.rotation_euler = (Vector((-0.82, -0.26, 0.0)) - lamp_s.location).to_track_quat("-Z", "Y").to_euler()

    bpy.ops.object.camera_add(location=(2.85, -3.55, 2.15))
    cam = bpy.context.active_object
    cam.rotation_euler = (Vector((0.0, 0.02, 0.18)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = 42
    scene.camera = cam

    os.makedirs(os.path.dirname(PREVIEW_PATH), exist_ok=True)
    bpy.ops.render.render(write_still=True)
    print("RENDERED_CYCLES_OPTIX:", PREVIEW_PATH)


if __name__ == "__main__":
    build_desk()
