r"""
generate_runner.py

Generates a sculpted, rigged, vertex-weighted stylized athletic human runner
(public/models/human_runner.glb) with 6 smooth NLA animation clips:
  Idle, Start, Run, Turn, Stop, Celebrate

Design upgrades:
- Smooth organic lofted bmesh anatomy (sculpted shoulders, chest, waist, calves,
  forearms, stylized hands, contoured head/jaw/hair/headband, layered sneakers).
- True Armature modifier + blended vertex weights (zero disconnected cone joints,
  zero skin-through-clothing clipping, active Toe_L/R push-off rig).
- 8-keyframe gait cycle for Run with FK-computed pelvis height so the stance
  shoe plants cleanly on z = 0 without floating or sinking.
- Turn clip keys only Spine/Chest/Head lateral bank & yaw so layered blending
  never damps leg/arm sprint amplitude.

Run via Blender 5.3:
  "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python scripts/generate_runner.py
"""

import math
import os
import bmesh
import bpy
from mathutils import Euler, Vector

OUT_PATH = r"c:\Users\AYUSH\Desktop\Portfolio\public\models\human_runner.glb"
os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_to_linear(c):
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(hex_str, alpha=1.0):
    h = hex_str.lstrip("#")
    return (
        srgb_to_linear(int(h[0:2], 16) / 255.0),
        srgb_to_linear(int(h[2:4], 16) / 255.0),
        srgb_to_linear(int(h[4:6], 16) / 255.0),
        alpha,
    )


def make_mat(name, color_hex, roughness=0.62, metallic=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_rgba(color_hex, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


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

    # +Z Up, -Y Forward, +X Left
    add_bone("Root", (0, 0, 0.0), (0, -0.15, 0.0))
    add_bone("Pelvis", (0, 0, 0.92), (0, 0, 1.04), "Root")
    add_bone("Spine", (0, 0, 1.04), (0, 0, 1.23), "Pelvis")
    add_bone("Chest", (0, 0, 1.23), (0, 0, 1.46), "Spine")
    add_bone("Neck", (0, 0, 1.46), (0, 0, 1.56), "Chest")
    add_bone("Head", (0, 0, 1.56), (0, 0, 1.77), "Neck")

    for side, sx in (("L", 1.0), ("R", -1.0)):
        add_bone(f"UpperArm_{side}", (sx * 0.185, 0.01, 1.41), (sx * 0.215, 0.02, 1.14), "Chest")
        add_bone(f"Forearm_{side}", (sx * 0.215, 0.02, 1.14), (sx * 0.225, -0.02, 0.89), f"UpperArm_{side}")
        add_bone(f"Hand_{side}", (sx * 0.225, -0.02, 0.89), (sx * 0.225, -0.03, 0.77), f"Forearm_{side}")

        add_bone(f"Thigh_{side}", (sx * 0.095, 0.0, 0.92), (sx * 0.095, -0.01, 0.50), "Pelvis")
        add_bone(f"Shin_{side}", (sx * 0.095, -0.01, 0.50), (sx * 0.095, 0.015, 0.09), f"Thigh_{side}")
        add_bone(f"Foot_{side}", (sx * 0.095, 0.015, 0.09), (sx * 0.095, -0.105, 0.025), f"Shin_{side}")
        add_bone(f"Toe_{side}", (sx * 0.095, -0.105, 0.025), (sx * 0.095, -0.185, 0.015), f"Foot_{side}")

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def add_lofted_tube(bm, sections, weight_records, closed_caps=(True, True), mat_idx=0):
    """
    Creates an organic lofted mesh from a list of cross-sections:
      sections: [(center_xyz, rx, ry, rot_x, asym_y_front, asym_y_back, weights_dict), ...]
    All sections share the same radial segment count (12).
    """
    segs = 12
    rings = []
    for cx, cy, cz, rx, ry, tilt_x, front_scale, back_scale, wdict in sections:
        ring = []
        cos_t = math.cos(tilt_x)
        sin_t = math.sin(tilt_x)
        for i in range(segs):
            ang = (i / segs) * math.tau
            lx = math.cos(ang) * rx
            ly_raw = math.sin(ang) * ry
            # Allow asymmetric chest/calf/jaw shaping along Y (-Y is forward)
            ly = ly_raw * (front_scale if ly_raw < 0 else back_scale)
            # Tilt ring in YZ plane if needed
            vy = cy + ly * cos_t
            vz = cz + ly * sin_t
            v = bm.verts.new((cx + lx, vy, vz))
            ring.append(v)
            weight_records.append((v, wdict))
        rings.append(ring)

    for r in range(len(rings) - 1):
        r0 = rings[r]
        r1 = rings[r + 1]
        for i in range(segs):
            j = (i + 1) % segs
            f = bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
            f.material_index = mat_idx
            f.smooth = True

    if closed_caps[0] and len(rings) > 0:
        c0 = sum((v.co for v in rings[0]), Vector()) / segs
        vc = bm.verts.new(c0)
        weight_records.append((vc, sections[0][8]))
        for i in range(segs):
            j = (i + 1) % segs
            f = bm.faces.new((vc, rings[0][j], rings[0][i]))
            f.material_index = mat_idx
            f.smooth = True

    if closed_caps[1] and len(rings) > 0:
        c1 = sum((v.co for v in rings[-1]), Vector()) / segs
        vc = bm.verts.new(c1)
        weight_records.append((vc, sections[-1][8]))
        for i in range(segs):
            j = (i + 1) % segs
            f = bm.faces.new((vc, rings[-1][i], rings[-1][j]))
            f.material_index = mat_idx
            f.smooth = True


def add_sculpted_box(bm, center, size, mat_idx, weight_records, wdict, bevel_amt=0.0):
    from mathutils import Matrix

    sx, sy, sz = size
    mat = Matrix.Translation(center) @ Matrix.Diagonal((sx, sy, sz, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    verts = ret["verts"]
    faces = set()
    for v in verts:
        for f in v.link_faces:
            faces.add(f)
    for f in faces:
        f.material_index = mat_idx
        f.smooth = True
    if bevel_amt > 0:
        edges = list({e for f in faces for e in f.edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel_amt, segments=1, affect="EDGES")
    # Collect all resulting verts near center
    for f in faces:
        if f.is_valid:
            f.material_index = mat_idx
            f.smooth = True
    # Record weights on all newly added verts via caller passing snapshot or separate bm


def build_skinned_object(name, bm, weight_records, materials, arm_obj, smooth=True):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    # Map vertex indices before freeing bm
    bm.verts.ensure_lookup_table()
    idx_weights = [(v.index, wdict) for (v, wdict) in weight_records if v.is_valid]
    bm.free()

    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True

    obj = bpy.data.objects.new(name, mesh)
    for m in materials:
        obj.data.materials.append(m)
    bpy.context.collection.objects.link(obj)

    # Create vertex groups for all bones referenced
    bone_names = sorted({bn for _, wd in idx_weights for bn in wd.keys()})
    vgroups = {bn: obj.vertex_groups.new(name=bn) for bn in bone_names}
    for vidx, wd in idx_weights:
        for bn, w in wd.items():
            if w > 0.0:
                vgroups[bn].add([vidx], w, "REPLACE")

    obj.parent = arm_obj
    mod = obj.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm_obj
    return obj


def build_athlete_meshes(arm_obj):
    mats = {
        "skin": make_mat("RunnerSkin", "#c99272", roughness=0.60),
        "shirt": make_mat("RunnerShirt", "#109b6c", roughness=0.56),
        "shirt_dark": make_mat("RunnerShirtPanel", "#0b6e4d", roughness=0.60),
        "trim": make_mat("RunnerTrim", "#f1f4f2", roughness=0.44),
        "shorts": make_mat("RunnerShorts", "#181c23", roughness=0.70),
        "sock": make_mat("RunnerSock", "#ecefe9", roughness=0.72),
        "shoe_upper": make_mat("RunnerShoeUpper", "#f2f4f7", roughness=0.42),
        "shoe_accent": make_mat("RunnerShoeAccent", "#10b981", roughness=0.45),
        "shoe_sole": make_mat("RunnerShoeSole", "#1b1f27", roughness=0.76),
        "hair": make_mat("RunnerHair", "#181414", roughness=0.74),
        "headband": make_mat("RunnerHeadband", "#f3f1eb", roughness=0.52),
        "eye": make_mat("RunnerEye", "#14161a", roughness=0.30),
    }

    # 1. ATHLETE APPAREL & TORSO (Shirt + Shorts + Smooth Draped Hem)
    bm_app = bmesh.new()
    w_app = []

    # Sculpted athletic jersey (mat 0=shirt, 1=shirt_dark, 2=trim, 3=shorts)
    # Shirt hem drapes naturally over shorts waistband (z = 0.895) with slim athletic waist taper
    shirt_sections = [
        (0.0, -0.002, 0.895, 0.154, 0.110, 0.0, 1.05, 0.96, {"Pelvis": 0.90, "Spine": 0.10}),
        (0.0, -0.004, 1.010, 0.140, 0.098, 0.0, 1.04, 0.95, {"Pelvis": 0.30, "Spine": 0.70}),
        (0.0, -0.008, 1.140, 0.152, 0.105, 0.0, 1.08, 0.94, {"Spine": 0.80, "Chest": 0.20}),
        (0.0, -0.010, 1.275, 0.174, 0.114, 0.0, 1.14, 0.94, {"Spine": 0.22, "Chest": 0.78}),
        (0.0, -0.005, 1.390, 0.182, 0.108, 0.0, 1.12, 0.96, {"Chest": 0.95, "Neck": 0.05}),
        (0.0, 0.0, 1.458, 0.105, 0.080, 0.0, 1.00, 1.00, {"Chest": 0.80, "Neck": 0.20}),
    ]
    add_lofted_tube(bm_app, shirt_sections, w_app, closed_caps=(True, True), mat_idx=0)

    # Crew neck white athletic collar ring
    collar_sections = [
        (0.0, -0.002, 1.445, 0.072, 0.068, 0.08, 1.0, 1.0, {"Chest": 0.65, "Neck": 0.35}),
        (0.0, -0.002, 1.472, 0.066, 0.062, 0.08, 1.0, 1.0, {"Chest": 0.40, "Neck": 0.60}),
    ]
    add_lofted_tube(bm_app, collar_sections, w_app, closed_caps=(False, True), mat_idx=2)

    # Clean athletic torso side-panel accents (flush along left/right ribcage, no blocky chest blob)
    for sx in (-1.0, 1.0):
        panel = [
            (sx * 0.146, -0.002, 0.905, 0.014, 0.036, 0.0, 1.0, 1.0, {"Pelvis": 0.85, "Spine": 0.15}),
            (sx * 0.135, -0.004, 1.020, 0.014, 0.034, 0.0, 1.0, 1.0, {"Pelvis": 0.30, "Spine": 0.70}),
            (sx * 0.147, -0.007, 1.145, 0.014, 0.035, 0.0, 1.0, 1.0, {"Spine": 0.80, "Chest": 0.20}),
            (sx * 0.168, -0.008, 1.280, 0.014, 0.036, 0.0, 1.0, 1.0, {"Spine": 0.22, "Chest": 0.78}),
        ]
        add_lofted_tube(bm_app, panel, w_app, closed_caps=(True, True), mat_idx=1)

    # Smoothly blended raglan sleeves (seated inside shoulder contour, tapering gracefully down bicep)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        slv = [
            (sx * 0.138, 0.002, 1.400, 0.056, 0.064, 0.0, 1.0, 1.0, {"Chest": 0.82, f"UpperArm_{side}": 0.18}),
            (sx * 0.175, 0.006, 1.378, 0.062, 0.064, 0.0, 1.0, 1.0, {"Chest": 0.45, f"UpperArm_{side}": 0.55}),
            (sx * 0.198, 0.011, 1.340, 0.058, 0.059, 0.0, 1.0, 1.0, {"Chest": 0.12, f"UpperArm_{side}": 0.88}),
            (sx * 0.206, 0.014, 1.292, 0.053, 0.053, 0.0, 1.0, 1.0, {f"UpperArm_{side}": 1.0}),
        ]
        add_lofted_tube(bm_app, slv, w_app, closed_caps=(True, True), mat_idx=1)
        cuff = [
            (sx * 0.205, 0.014, 1.295, 0.055, 0.055, 0.0, 1.0, 1.0, {f"UpperArm_{side}": 1.0}),
            (sx * 0.207, 0.015, 1.281, 0.054, 0.054, 0.0, 1.0, 1.0, {f"UpperArm_{side}": 1.0}),
        ]
        add_lofted_tube(bm_app, cuff, w_app, closed_caps=(True, True), mat_idx=2)

    # Contoured Athletic Shorts (smooth rounded hip curve tucked cleanly beneath shirt hem)
    waist_sections = [
        (0.0, 0.0, 0.855, 0.146, 0.106, 0.0, 1.0, 1.06, {"Pelvis": 1.0}),
        (0.0, 0.0, 0.905, 0.144, 0.104, 0.0, 1.0, 1.04, {"Pelvis": 1.0}),
        (0.0, 0.0, 0.945, 0.140, 0.100, 0.0, 1.0, 1.00, {"Pelvis": 0.92, "Spine": 0.08}),
    ]
    add_lofted_tube(bm_app, waist_sections, w_app, closed_caps=(True, True), mat_idx=3)

    for side, sx in (("L", 1.0), ("R", -1.0)):
        sleg = [
            (sx * 0.072, 0.0, 0.910, 0.078, 0.095, 0.0, 1.0, 1.05, {"Pelvis": 0.85, f"Thigh_{side}": 0.15}),
            (sx * 0.090, -0.002, 0.820, 0.085, 0.092, 0.0, 1.03, 1.02, {"Pelvis": 0.20, f"Thigh_{side}": 0.80}),
            (sx * 0.094, -0.003, 0.755, 0.083, 0.086, 0.0, 1.02, 1.02, {f"Thigh_{side}": 1.0}),
            (sx * 0.095, -0.004, 0.695, 0.080, 0.082, 0.0, 1.0, 1.0, {f"Thigh_{side}": 1.0}),
        ]
        add_lofted_tube(bm_app, sleg, w_app, closed_caps=(True, True), mat_idx=3)
        # Side trim stripe hugging shorts contour
        piping = [
            (sx * 0.158, 0.0, 0.875, 0.012, 0.020, 0.0, 1.0, 1.0, {"Pelvis": 0.45, f"Thigh_{side}": 0.55}),
            (sx * 0.170, -0.002, 0.790, 0.011, 0.019, 0.0, 1.0, 1.0, {f"Thigh_{side}": 1.0}),
            (sx * 0.171, -0.004, 0.702, 0.010, 0.018, 0.0, 1.0, 1.0, {f"Thigh_{side}": 1.0}),
        ]
        add_lofted_tube(bm_app, piping, w_app, closed_caps=(True, True), mat_idx=0)

    build_skinned_object(
        "AthleteApparel",
        bm_app,
        w_app,
        [mats["shirt"], mats["shirt_dark"], mats["trim"], mats["shorts"]],
        arm_obj,
        smooth=True,
    )

    # 2. SCULPTED BODY SKIN (Neck, Arms + Hands, Legs + Socks)
    bm_body = bmesh.new()
    w_body = []

    # Neck (balanced athletic proportion)
    neck_sections = [
        (0.0, 0.0, 1.44, 0.058, 0.058, 0.0, 1.0, 1.0, {"Chest": 0.4, "Neck": 0.6}),
        (0.0, -0.002, 1.52, 0.053, 0.054, 0.0, 1.0, 1.0, {"Neck": 0.8, "Head": 0.2}),
        (0.0, -0.005, 1.59, 0.054, 0.056, 0.0, 1.0, 1.0, {"Neck": 0.2, "Head": 0.8}),
    ]
    add_lofted_tube(bm_body, neck_sections, w_body, closed_caps=(True, True), mat_idx=0)

    # Continuous Sculpted Arms (tucked inside sleeve at 1.32 -> smooth multi-ring elbow -> wrist -> hand)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        arm_sections = [
            (sx * 0.205, 0.014, 1.32, 0.044, 0.045, 0.0, 1.0, 1.0, {f"UpperArm_{side}": 1.0}),
            (sx * 0.211, 0.018, 1.22, 0.042, 0.044, 0.0, 1.0, 1.0, {f"UpperArm_{side}": 0.96, f"Forearm_{side}": 0.04}),
            (sx * 0.214, 0.020, 1.17, 0.040, 0.041, 0.0, 1.0, 1.0, {f"UpperArm_{side}": 0.78, f"Forearm_{side}": 0.22}),
            (sx * 0.215, 0.020, 1.14, 0.039, 0.040, 0.0, 1.0, 1.0, {f"UpperArm_{side}": 0.50, f"Forearm_{side}": 0.50}),
            (sx * 0.217, 0.015, 1.11, 0.039, 0.041, 0.0, 1.0, 1.0, {f"UpperArm_{side}": 0.22, f"Forearm_{side}": 0.78}),
            (sx * 0.220, 0.004, 1.03, 0.038, 0.040, 0.0, 1.0, 1.0, {f"UpperArm_{side}": 0.04, f"Forearm_{side}": 0.96}),
            (sx * 0.224, -0.016, 0.91, 0.028, 0.025, 0.0, 1.0, 1.0, {f"Forearm_{side}": 0.80, f"Hand_{side}": 0.20}),
            (sx * 0.225, -0.022, 0.87, 0.026, 0.033, 0.0, 1.0, 1.0, {f"Forearm_{side}": 0.15, f"Hand_{side}": 0.85}),
            (sx * 0.225, -0.028, 0.81, 0.024, 0.036, 0.0, 1.05, 0.95, {f"Hand_{side}": 1.0}),
            (sx * 0.224, -0.034, 0.76, 0.016, 0.022, 0.0, 1.0, 1.0, {f"Hand_{side}": 1.0}),
        ]
        add_lofted_tube(bm_body, arm_sections, w_body, closed_caps=(True, True), mat_idx=0)
        # Sculpted thumb silhouette on inner palm
        thumb = [
            (sx * 0.206, -0.042, 0.86, 0.012, 0.013, 0.0, 1.0, 1.0, {f"Hand_{side}": 1.0}),
            (sx * 0.198, -0.056, 0.82, 0.010, 0.011, 0.0, 1.0, 1.0, {f"Hand_{side}": 1.0}),
        ]
        add_lofted_tube(bm_body, thumb, w_body, closed_caps=(True, True), mat_idx=0)

    # Continuous Sculpted Legs (tucked safely inside shorts at 0.71 -> zero clipping!)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        leg_sections = [
            (sx * 0.095, -0.004, 0.715, 0.066, 0.068, 0.0, 1.05, 0.95, {f"Thigh_{side}": 1.0}),
            (sx * 0.095, -0.008, 0.600, 0.060, 0.063, 0.0, 1.05, 0.95, {f"Thigh_{side}": 0.94, f"Shin_{side}": 0.06}),
            (sx * 0.095, -0.010, 0.500, 0.053, 0.056, 0.0, 1.05, 0.95, {f"Thigh_{side}": 0.50, f"Shin_{side}": 0.50}),
            (sx * 0.095, 0.002, 0.370, 0.054, 0.062, 0.0, 0.85, 1.25, {f"Thigh_{side}": 0.08, f"Shin_{side}": 0.92}),
            (sx * 0.095, 0.010, 0.220, 0.041, 0.045, 0.0, 0.90, 1.10, {f"Shin_{side}": 1.0}),
            (sx * 0.095, 0.014, 0.135, 0.036, 0.039, 0.0, 1.0, 1.0, {f"Shin_{side}": 0.95, f"Foot_{side}": 0.05}),
        ]
        add_lofted_tube(bm_body, leg_sections, w_body, closed_caps=(True, True), mat_idx=0)

        # Athletic Crew Sock (from 0.145 down into shoe collar at 0.065)
        sock_sections = [
            (sx * 0.095, 0.013, 0.145, 0.039, 0.041, 0.0, 1.0, 1.0, {f"Shin_{side}": 0.90, f"Foot_{side}": 0.10}),
            (sx * 0.095, 0.015, 0.095, 0.038, 0.042, 0.0, 1.0, 1.0, {f"Shin_{side}": 0.45, f"Foot_{side}": 0.55}),
            (sx * 0.095, 0.010, 0.060, 0.038, 0.045, 0.0, 1.0, 1.0, {f"Foot_{side}": 1.0}),
        ]
        add_lofted_tube(bm_body, sock_sections, w_body, closed_caps=(True, True), mat_idx=1)

    build_skinned_object(
        "AthleteBody",
        bm_body,
        w_body,
        [mats["skin"], mats["sock"]],
        arm_obj,
        smooth=True,
    )

    # 3. SCULPTED HEAD, FACE, HEADBAND & DYNAMIC HAIR (bound to Head bone)
    bm_head = bmesh.new()
    w_head = []

    # Sculpted stylized head (chin -> jawline -> cheekbones -> forehead -> crown)
    head_sections = [
        (0.0, -0.032, 1.565, 0.042, 0.054, 0.0, 1.15, 0.80, {"Head": 1.0}),
        (0.0, -0.020, 1.605, 0.072, 0.088, 0.0, 1.12, 0.88, {"Head": 1.0}),
        (0.0, -0.012, 1.655, 0.088, 0.102, 0.0, 1.05, 0.98, {"Head": 1.0}),
        (0.0, -0.005, 1.710, 0.090, 0.105, 0.0, 1.00, 1.02, {"Head": 1.0}),
        (0.0, 0.004, 1.755, 0.074, 0.088, 0.0, 0.95, 1.05, {"Head": 1.0}),
        (0.0, 0.008, 1.780, 0.042, 0.052, 0.0, 1.0, 1.0, {"Head": 1.0}),
    ]
    add_lofted_tube(bm_head, head_sections, w_head, closed_caps=(True, True), mat_idx=0)

    # Subtle sculpted nose bridge & ears
    nose = [
        (0.0, -0.106, 1.675, 0.011, 0.014, 0.0, 1.2, 0.5, {"Head": 1.0}),
        (0.0, -0.114, 1.648, 0.014, 0.016, 0.0, 1.3, 0.5, {"Head": 1.0}),
        (0.0, -0.104, 1.635, 0.011, 0.010, 0.0, 1.0, 0.5, {"Head": 1.0}),
    ]
    add_lofted_tube(bm_head, nose, w_head, closed_caps=(True, True), mat_idx=0)
    for sx in (-1.0, 1.0):
        ear = [
            (sx * 0.088, 0.004, 1.640, 0.013, 0.016, 0.0, 1.0, 1.0, {"Head": 1.0}),
            (sx * 0.095, 0.008, 1.662, 0.015, 0.020, 0.0, 1.0, 1.0, {"Head": 1.0}),
            (sx * 0.088, 0.006, 1.685, 0.012, 0.014, 0.0, 1.0, 1.0, {"Head": 1.0}),
        ]
        add_lofted_tube(bm_head, ear, w_head, closed_caps=(True, True), mat_idx=0)

    # Stylized minimalist eyes & brow accents (readable at mid-distance)
    for sx in (-1.0, 1.0):
        eye = [
            (sx * 0.036, -0.098, 1.664, 0.011, 0.008, 0.0, 1.0, 1.0, {"Head": 1.0}),
            (sx * 0.036, -0.098, 1.676, 0.011, 0.008, 0.0, 1.0, 1.0, {"Head": 1.0}),
        ]
        add_lofted_tube(bm_head, eye, w_head, closed_caps=(True, True), mat_idx=3)

    # Snug Athletic Headband wrapping high forehead above brows & back of skull
    band_sections = [
        (0.0, 0.002, 1.706, 0.090, 0.105, -0.10, 1.00, 1.03, {"Head": 1.0}),
        (0.0, 0.004, 1.732, 0.089, 0.103, -0.10, 1.00, 1.03, {"Head": 1.0}),
    ]
    add_lofted_tube(bm_head, band_sections, w_head, closed_caps=(True, True), mat_idx=2)

    # Dynamic swept athletic hair crown + sculpted front/back tufts
    hair_crown = [
        (0.0, 0.016, 1.712, 0.092, 0.104, 0.12, 0.90, 1.12, {"Head": 1.0}),
        (0.0, 0.014, 1.752, 0.094, 0.106, 0.12, 0.94, 1.10, {"Head": 1.0}),
        (0.0, 0.012, 1.786, 0.072, 0.088, 0.08, 0.95, 1.05, {"Head": 1.0}),
        (0.0, 0.018, 1.805, 0.038, 0.052, 0.0, 0.90, 1.05, {"Head": 1.0}),
    ]
    add_lofted_tube(bm_head, hair_crown, w_head, closed_caps=(True, True), mat_idx=1)
    # Swept dynamic side/top hair crests
    for ox, oy, oz, rad in ((0.0, -0.032, 1.775, 0.046), (-0.035, 0.025, 1.770, 0.042), (0.035, 0.025, 1.770, 0.042)):
        tuft = [
            (ox, oy - 0.03, oz - 0.01, rad * 0.95, rad * 1.1, 0.0, 1.0, 1.0, {"Head": 1.0}),
            (ox, oy + 0.03, oz + 0.025, rad * 0.72, rad * 0.9, 0.0, 1.0, 1.0, {"Head": 1.0}),
            (ox, oy + 0.07, oz + 0.020, rad * 0.35, rad * 0.4, 0.0, 1.0, 1.0, {"Head": 1.0}),
        ]
        add_lofted_tube(bm_head, tuft, w_head, closed_caps=(True, True), mat_idx=1)

    build_skinned_object(
        "AthleteHead",
        bm_head,
        w_head,
        [mats["skin"], mats["hair"], mats["headband"], mats["eye"]],
        arm_obj,
        smooth=True,
    )

    # 4. LAYERED SCULPTED RUNNING SNEAKERS (Outsole + Midsole + Upper + Emerald Heel Accent)
    bm_shoe = bmesh.new()
    w_shoe = []

    for side, sx in (("L", 1.0), ("R", -1.0)):
        cx = sx * 0.095
        # Outsole (bottom z = 0.000..0.014), contoured along Y from heel (+0.045) to toe (-0.195)
        # Use vertical cross-sections lofted front-to-back along Y so rocker & toe curve look like a real sneaker!
        sole_slices = [
            # (y, z_center, half_w, half_h, mat, weights)
            (0.046, 0.010, 0.034, 0.009, {f"Foot_{side}": 1.0}),
            (0.010, 0.008, 0.044, 0.008, {f"Foot_{side}": 1.0}),
            (-0.045, 0.007, 0.039, 0.007, {f"Foot_{side}": 1.0}),
            (-0.095, 0.007, 0.048, 0.007, {f"Foot_{side}": 0.65, f"Toe_{side}": 0.35}),
            (-0.145, 0.009, 0.046, 0.007, {f"Foot_{side}": 0.15, f"Toe_{side}": 0.85}),
            (-0.190, 0.015, 0.030, 0.006, {f"Toe_{side}": 1.0}),
        ]
        # Convert Y-axis slices into tube rings along Y
        def add_shoe_loft(slices, m_idx, y_tilt=0.0):
            segs = 12
            rings = []
            for sy_pos, sz_pos, hw, hh, wd in slices:
                ring = []
                for i in range(segs):
                    ang = (i / segs) * math.tau
                    vx = cx + math.cos(ang) * hw
                    vz = sz_pos + math.sin(ang) * hh
                    v = bm_shoe.verts.new((vx, sy_pos, vz))
                    ring.append(v)
                    w_shoe.append((v, wd))
                rings.append(ring)
            for r in range(len(rings) - 1):
                r0, r1 = rings[r], rings[r + 1]
                for i in range(segs):
                    j = (i + 1) % segs
                    f = bm_shoe.faces.new((r0[i], r1[i], r1[j], r0[j]))
                    f.material_index = m_idx
                    f.smooth = True
            for cap_ring, rev in ((rings[0], False), (rings[-1], True)):
                cc = sum((v.co for v in cap_ring), Vector()) / segs
                vc = bm_shoe.verts.new(cc)
                w_shoe.append((vc, slices[0][4] if not rev else slices[-1][4]))
                for i in range(segs):
                    j = (i + 1) % segs
                    f = bm_shoe.faces.new((vc, cap_ring[j], cap_ring[i]) if rev else (vc, cap_ring[i], cap_ring[j]))
                    f.material_index = m_idx
                    f.smooth = True

        # Dark tread outsole (touches z = 0.000!)
        add_shoe_loft(sole_slices, m_idx=2)

        # Cushioned off-white midsole
        mid_slices = [
            (0.048, 0.024, 0.038, 0.013, {f"Foot_{side}": 1.0}),
            (0.010, 0.022, 0.046, 0.013, {f"Foot_{side}": 1.0}),
            (-0.045, 0.020, 0.042, 0.011, {f"Foot_{side}": 1.0}),
            (-0.095, 0.019, 0.049, 0.010, {f"Foot_{side}": 0.65, f"Toe_{side}": 0.35}),
            (-0.145, 0.020, 0.046, 0.009, {f"Foot_{side}": 0.15, f"Toe_{side}": 0.85}),
            (-0.192, 0.024, 0.030, 0.007, {f"Toe_{side}": 1.0}),
        ]
        add_shoe_loft(mid_slices, m_idx=0)

        # Breathable sculpted sneaker upper + tongue
        upper_slices = [
            (0.044, 0.056, 0.035, 0.024, {f"Foot_{side}": 1.0}),
            (0.008, 0.062, 0.043, 0.028, {f"Foot_{side}": 1.0}),
            (-0.045, 0.055, 0.042, 0.026, {f"Foot_{side}": 1.0}),
            (-0.095, 0.043, 0.046, 0.019, {f"Foot_{side}": 0.65, f"Toe_{side}": 0.35}),
            (-0.148, 0.036, 0.043, 0.014, {f"Foot_{side}": 0.15, f"Toe_{side}": 0.85}),
            (-0.190, 0.030, 0.027, 0.008, {f"Toe_{side}": 1.0}),
        ]
        add_shoe_loft(upper_slices, m_idx=0)

        # Emerald heel counter stabilizer & side racing stripe
        heel_slices = [
            (0.050, 0.054, 0.038, 0.021, {f"Foot_{side}": 1.0}),
            (0.012, 0.052, 0.046, 0.018, {f"Foot_{side}": 1.0}),
            (-0.035, 0.040, 0.045, 0.010, {f"Foot_{side}": 1.0}),
        ]
        add_shoe_loft(heel_slices, m_idx=1)

    build_skinned_object(
        "AthleteShoes",
        bm_shoe,
        w_shoe,
        [mats["shoe_upper"], mats["shoe_accent"], mats["shoe_sole"]],
        arm_obj,
        smooth=True,
    )


def pose_bone(arm_obj, bone_name, rot_deg=(0, 0, 0), loc=(0, 0, 0)):
    pb = arm_obj.pose.bones[bone_name]
    pb.rotation_mode = "XYZ"
    pb.rotation_euler = Euler(
        (math.radians(rot_deg[0]), math.radians(rot_deg[1]), math.radians(rot_deg[2])),
        "XYZ",
    )
    pb.location = loc


def keyframe_bones(arm_obj, frame, bone_names=None):
    pbs = [arm_obj.pose.bones[n] for n in bone_names] if bone_names else arm_obj.pose.bones
    for pb in pbs:
        pb.keyframe_insert(data_path="rotation_euler", frame=frame)
        pb.keyframe_insert(data_path="location", frame=frame)


def reset_pose(arm_obj):
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = (0, 0, 0)
        pb.location = (0, 0, 0)


def smooth_action_curves(action):
    """Sets clean Bezier Auto-Clamped handles across all action fcurves (Blender 5 compatible)."""
    fcurves = []
    if hasattr(action, "fcurves"):
        fcurves = action.fcurves
    elif hasattr(action, "layers"):
        for layer in action.layers:
            for strip in getattr(layer, "strips", []):
                for cb in getattr(strip, "channelbags", []):
                    fcurves.extend(cb.fcurves)
    for fc in fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
            kp.handle_left_type = "AUTO_CLAMPED"
            kp.handle_right_type = "AUTO_CLAMPED"


def create_nla_clip(arm_obj, name, keyframes_fn, frame_end):
    action = bpy.data.actions.new(name=name)
    if arm_obj.animation_data is None:
        arm_obj.animation_data_create()
    arm_obj.animation_data.action = action

    keyframes_fn(arm_obj)
    smooth_action_curves(action)

    track = arm_obj.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 1, action)
    strip.frame_end = frame_end
    arm_obj.animation_data.action = None


def stance_pelvis_dz(thigh_deg, shin_deg):
    """Exact FK vertical drop so stance sneaker sole stays on z = 0 without floating or sinking."""
    l_thigh = 0.42
    l_shin = 0.41
    t_rad = math.radians(thigh_deg)
    s_rad = math.radians(thigh_deg + shin_deg)
    drop = l_thigh * math.cos(t_rad) + l_shin * math.cos(s_rad)
    # Rest leg hip-to-ankle drop is 0.83m (ankle at 0.09, hip at 0.92)
    return max(-0.10, min(0.04, drop - 0.83))


def anim_idle(arm_obj):
    # Athletic ready breathing & subtle weight shift (48-frame seamless loop)
    # Note on bone local axes:
    # - Upward bones (Pelvis, Spine, Chest, Head): +X = lean FORWARD, +Z = bank RIGHT, +Y = yaw LEFT
    # - Downward bones (UpperArm, Forearm, Thigh, Shin): -X = swing FORWARD, +X = swing BACK, -Z(L)/+Z(R) = abduct OUTWARD
    frames = [
        (1, 0.0, 2.0, 3.0, 0.0, 0.0),
        (13, 0.008, 3.2, 4.5, 4.0, 1.5),
        (25, 0.002, 2.0, 3.0, -3.0, -1.0),
        (37, 0.010, 3.5, 4.5, 2.0, 1.0),
        (49, 0.0, 2.0, 3.0, 0.0, 0.0),
    ]
    for f, dz, chest_x, arm_s, head_y, spine_yaw in frames:
        reset_pose(arm_obj)
        pose_bone(arm_obj, "Pelvis", rot_deg=(2, 0, spine_yaw * 0.4), loc=(0, 0, dz - 0.006))
        pose_bone(arm_obj, "Spine", rot_deg=(chest_x, 0, -spine_yaw * 0.4))
        pose_bone(arm_obj, "Chest", rot_deg=(-chest_x * 0.3, 0, 0))
        pose_bone(arm_obj, "Head", rot_deg=(-2.0, head_y, 0))
        pose_bone(arm_obj, "Thigh_L", rot_deg=(-4, 0, -1.5))
        pose_bone(arm_obj, "Shin_L", rot_deg=(8, 0, 0))
        pose_bone(arm_obj, "Foot_L", rot_deg=(-4, 0, 0))
        pose_bone(arm_obj, "Thigh_R", rot_deg=(4, 0, 1.5))
        pose_bone(arm_obj, "Shin_R", rot_deg=(6, 0, 0))
        pose_bone(arm_obj, "Foot_R", rot_deg=(-10, 0, 0))
        pose_bone(arm_obj, "UpperArm_L", rot_deg=(4, 0, -5 - arm_s * 0.4))
        pose_bone(arm_obj, "Forearm_L", rot_deg=(-18, 0, 0))
        pose_bone(arm_obj, "UpperArm_R", rot_deg=(-4, 0, 5 + arm_s * 0.4))
        pose_bone(arm_obj, "Forearm_R", rot_deg=(-18, 0, 0))
        keyframe_bones(arm_obj, f)


def anim_start(arm_obj):
    # Athletic launch from ready stance into forward drive (16 frames)
    reset_pose(arm_obj)
    pose_bone(arm_obj, "Pelvis", loc=(0, 0, -0.006))
    pose_bone(arm_obj, "UpperArm_L", rot_deg=(0, 0, -5))
    pose_bone(arm_obj, "Forearm_L", rot_deg=(-16, 0, 0))
    pose_bone(arm_obj, "UpperArm_R", rot_deg=(0, 0, 5))
    pose_bone(arm_obj, "Forearm_R", rot_deg=(-16, 0, 0))
    keyframe_bones(arm_obj, 1)

    # Frame 7: coiled forward load (+X leans Pelvis/Spine/Chest forward!)
    reset_pose(arm_obj)
    pose_bone(arm_obj, "Pelvis", rot_deg=(12, 6, 0), loc=(0, 0, -0.055))
    pose_bone(arm_obj, "Spine", rot_deg=(10, -4, 0))
    pose_bone(arm_obj, "Chest", rot_deg=(6, -4, 0))
    pose_bone(arm_obj, "Head", rot_deg=(-22, 0, 0))
    pose_bone(arm_obj, "Thigh_L", rot_deg=(-46, 0, 0))
    pose_bone(arm_obj, "Shin_L", rot_deg=(58, 0, 0))
    pose_bone(arm_obj, "Foot_L", rot_deg=(-12, 0, 0))
    pose_bone(arm_obj, "Thigh_R", rot_deg=(26, 0, 0))
    pose_bone(arm_obj, "Shin_R", rot_deg=(22, 0, 0))
    pose_bone(arm_obj, "Foot_R", rot_deg=(28, 0, 0))
    pose_bone(arm_obj, "Toe_R", rot_deg=(-36, 0, 0))
    pose_bone(arm_obj, "UpperArm_L", rot_deg=(42, 0, -6))
    pose_bone(arm_obj, "Forearm_L", rot_deg=(-88, 0, 0))
    pose_bone(arm_obj, "UpperArm_R", rot_deg=(-52, 0, 6))
    pose_bone(arm_obj, "Forearm_R", rot_deg=(-95, 0, 0))
    keyframe_bones(arm_obj, 7)

    # Frame 16: matches Run frame 1 for seamless transition!
    reset_pose(arm_obj)
    dz = stance_pelvis_dz(-40, 20)
    pose_bone(arm_obj, "Pelvis", rot_deg=(8, 7, 2.5), loc=(0, 0, dz + 0.005))
    pose_bone(arm_obj, "Spine", rot_deg=(6, -5, -1.2))
    pose_bone(arm_obj, "Chest", rot_deg=(4, -6, -1.0))
    pose_bone(arm_obj, "Head", rot_deg=(-15, 3, 0))
    pose_bone(arm_obj, "Thigh_L", rot_deg=(-40, 0, 0))
    pose_bone(arm_obj, "Shin_L", rot_deg=(20, 0, 0))
    pose_bone(arm_obj, "Foot_L", rot_deg=(-10, 0, 0))
    pose_bone(arm_obj, "Thigh_R", rot_deg=(38, 0, 0))
    pose_bone(arm_obj, "Shin_R", rot_deg=(40, 0, 0))
    pose_bone(arm_obj, "Foot_R", rot_deg=(32, 0, 0))
    pose_bone(arm_obj, "Toe_R", rot_deg=(-28, 0, 0))
    pose_bone(arm_obj, "UpperArm_L", rot_deg=(46, 0, -7))
    pose_bone(arm_obj, "Forearm_L", rot_deg=(-86, 0, -5))
    pose_bone(arm_obj, "UpperArm_R", rot_deg=(-54, 0, 7))
    pose_bone(arm_obj, "Forearm_R", rot_deg=(-96, 0, 5))
    keyframe_bones(arm_obj, 16)


def anim_run(arm_obj):
    # 8-keyframe full sprint cycle (frames 1..25, seamless loop)
    # Upward torso bones: +X = lean FORWARD, +Y = yaw LEFT, +Z = bank RIGHT
    # Downward limb bones: -X = swing FORWARD, +X = swing BACKWARD, -Z(L)/+Z(R) = abduct OUTWARD
    half_cycle = [
        # L foot strike, R push-off finishing
        (1, 0.005, 2.5, 7, -40, 20, -10, 0, 38, 40, 32, -28, 46, -86, -54, -96),
        # L loading absorption (lowest CoM), R knee beginning forward recovery
        (4, -0.015, 3.5, 4, -22, 34, 4, -6, 18, 86, 18, 0, 26, -90, -28, -94),
        # L mid-stance, R high knee drive
        (7, 0.002, 1.5, 0, -4, 16, 0, 0, -34, 96, -12, 0, 2, -92, -2, -92),
        # L explosive toe-off into flight, R driving forward
        (10, 0.042, -2.0, -5, 28, 22, 36, -34, -56, 62, -16, 0, -38, -94, 32, -88),
    ]

    full_poses = []
    for row in half_cycle:
        full_poses.append(row)
    for row in half_cycle:
        f, fz, proll, pyaw, lt, ls, lf, ltoe, rt, rs, rf, rtoe, la, lfa, ra, rfa = row
        full_poses.append((f + 12, fz, -proll, -pyaw, rt, rs, rf, rtoe, lt, ls, lf, ltoe, ra, rfa, la, lfa))
    f1 = half_cycle[0]
    full_poses.append((25, *f1[1:]))

    for f, fz, proll, pyaw, lt, ls, lf, ltoe, rt, rs, rf, rtoe, la, lfa, ra, rfa in full_poses:
        reset_pose(arm_obj)
        if f in (1, 4, 7):
            pz = stance_pelvis_dz(lt, ls) + fz
        elif f in (13, 16, 19):
            pz = stance_pelvis_dz(rt, rs) + fz
        else:
            pz = 0.028

        # Forward athletic lean (+X on Pelvis/Spine/Chest, -X on Head to keep eyes level!)
        pose_bone(arm_obj, "Pelvis", rot_deg=(8, pyaw, proll), loc=(0, 0, pz))
        pose_bone(arm_obj, "Spine", rot_deg=(6, -pyaw * 0.7, -proll * 0.5))
        pose_bone(arm_obj, "Chest", rot_deg=(4, -pyaw * 0.8, -proll * 0.4))
        pose_bone(arm_obj, "Head", rot_deg=(-15, pyaw * 0.4, 0))

        pose_bone(arm_obj, "Thigh_L", rot_deg=(lt, 0, 0))
        pose_bone(arm_obj, "Shin_L", rot_deg=(ls, 0, 0))
        pose_bone(arm_obj, "Foot_L", rot_deg=(lf, 0, 0))
        pose_bone(arm_obj, "Toe_L", rot_deg=(ltoe, 0, 0))

        pose_bone(arm_obj, "Thigh_R", rot_deg=(rt, 0, 0))
        pose_bone(arm_obj, "Shin_R", rot_deg=(rs, 0, 0))
        pose_bone(arm_obj, "Foot_R", rot_deg=(rf, 0, 0))
        pose_bone(arm_obj, "Toe_R", rot_deg=(rtoe, 0, 0))

        pose_bone(arm_obj, "UpperArm_L", rot_deg=(la, 0, -7))
        pose_bone(arm_obj, "Forearm_L", rot_deg=(lfa, 0, -5))
        pose_bone(arm_obj, "UpperArm_R", rot_deg=(ra, 0, 7))
        pose_bone(arm_obj, "Forearm_R", rot_deg=(rfa, 0, 5))
        keyframe_bones(arm_obj, f)


def anim_turn(arm_obj):
    # Layered banking clip: ONLY keys upper-body bank & head turn so Run legs/arms keep full stride!
    bank_bones = ["Spine", "Chest", "Head"]
    for f, bank in ((1, 0.0), (10, 12.0), (20, 0.0)):
        reset_pose(arm_obj)
        pose_bone(arm_obj, "Spine", rot_deg=(5, bank * 0.3, bank * 0.6))
        pose_bone(arm_obj, "Chest", rot_deg=(4, bank * 0.4, bank * 0.7))
        pose_bone(arm_obj, "Head", rot_deg=(-8, -bank * 0.9, -bank * 0.3))
        keyframe_bones(arm_obj, f, bank_bones)


def anim_stop(arm_obj):
    # Deceleration brake stride settling smoothly into upright balance (18 frames)
    reset_pose(arm_obj)
    dz = stance_pelvis_dz(-28, 28)
    pose_bone(arm_obj, "Pelvis", rot_deg=(6, 4, 0), loc=(0, 0, dz))
    pose_bone(arm_obj, "Spine", rot_deg=(4, -3, 0))
    pose_bone(arm_obj, "Head", rot_deg=(-8, 0, 0))
    pose_bone(arm_obj, "Thigh_L", rot_deg=(-28, 0, 0))
    pose_bone(arm_obj, "Shin_L", rot_deg=(28, 0, 0))
    pose_bone(arm_obj, "Foot_L", rot_deg=(-6, 0, 0))
    pose_bone(arm_obj, "Thigh_R", rot_deg=(20, 0, 0))
    pose_bone(arm_obj, "Shin_R", rot_deg=(22, 0, 0))
    pose_bone(arm_obj, "Foot_R", rot_deg=(12, 0, 0))
    pose_bone(arm_obj, "UpperArm_L", rot_deg=(22, 0, -8))
    pose_bone(arm_obj, "Forearm_L", rot_deg=(-58, 0, 0))
    pose_bone(arm_obj, "UpperArm_R", rot_deg=(-24, 0, 8))
    pose_bone(arm_obj, "Forearm_R", rot_deg=(-60, 0, 0))
    keyframe_bones(arm_obj, 1)

    reset_pose(arm_obj)
    pose_bone(arm_obj, "Pelvis", loc=(0, 0, -0.006))
    pose_bone(arm_obj, "UpperArm_L", rot_deg=(0, 0, -5))
    pose_bone(arm_obj, "Forearm_L", rot_deg=(-16, 0, 0))
    pose_bone(arm_obj, "UpperArm_R", rot_deg=(0, 0, 5))
    pose_bone(arm_obj, "Forearm_R", rot_deg=(-16, 0, 0))
    keyframe_bones(arm_obj, 18)


def anim_celebrate(arm_obj):
    # Energetic victory V-raise + double joyful hop (40 frames)
    # Note: when UpperArm is raised -145deg around X (pointing UP), +Z abducts L outward (+X) and -Z abducts R outward (-X)!
    poses = [
        (1, 0.0, 0, 0, -16, 0),
        (10, 0.14, -8, -14, -142, 26),
        (20, -0.02, -2, -4, -128, 22),
        (30, 0.11, -6, -12, -146, 24),
        (40, 0.0, 0, 0, -16, 0),
    ]
    for f, hop, chest_x, head_x, arm_x, arm_z in poses:
        reset_pose(arm_obj)
        pose_bone(arm_obj, "Pelvis", loc=(0, 0, hop - 0.006))
        pose_bone(arm_obj, "Chest", rot_deg=(chest_x, 0, 0))
        pose_bone(arm_obj, "Head", rot_deg=(head_x, 0, 0))
        if arm_x < -90:
            # Open overhead V-pose (positive Z on raised L arm pushes outward to +X!)
            pose_bone(arm_obj, "UpperArm_L", rot_deg=(arm_x, 0, arm_z))
            pose_bone(arm_obj, "Forearm_L", rot_deg=(-18, 0, -6))
            pose_bone(arm_obj, "UpperArm_R", rot_deg=(arm_x, 0, -arm_z))
            pose_bone(arm_obj, "Forearm_R", rot_deg=(-18, 0, 6))
        else:
            pose_bone(arm_obj, "UpperArm_L", rot_deg=(0, 0, -6))
            pose_bone(arm_obj, "Forearm_L", rot_deg=(arm_x, 0, 0))
            pose_bone(arm_obj, "UpperArm_R", rot_deg=(0, 0, 6))
            pose_bone(arm_obj, "Forearm_R", rot_deg=(arm_x, 0, 0))

        if hop > 0.05:
            pose_bone(arm_obj, "Thigh_L", rot_deg=(-22, 0, -2))
            pose_bone(arm_obj, "Shin_L", rot_deg=(38, 0, 0))
            pose_bone(arm_obj, "Foot_L", rot_deg=(18, 0, 0))
            pose_bone(arm_obj, "Thigh_R", rot_deg=(-22, 0, 2))
            pose_bone(arm_obj, "Shin_R", rot_deg=(38, 0, 0))
            pose_bone(arm_obj, "Foot_R", rot_deg=(18, 0, 0))
        elif hop < -0.01:
            pose_bone(arm_obj, "Thigh_L", rot_deg=(-14, 0, -2))
            pose_bone(arm_obj, "Shin_L", rot_deg=(28, 0, 0))
            pose_bone(arm_obj, "Foot_L", rot_deg=(-14, 0, 0))
            pose_bone(arm_obj, "Thigh_R", rot_deg=(-14, 0, 2))
            pose_bone(arm_obj, "Shin_R", rot_deg=(28, 0, 0))
            pose_bone(arm_obj, "Foot_R", rot_deg=(-14, 0, 0))
        keyframe_bones(arm_obj, f)


def main():
    clear_scene()
    arm_obj = build_armature()
    build_athlete_meshes(arm_obj)

    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")

    create_nla_clip(arm_obj, "Idle", anim_idle, 49)
    create_nla_clip(arm_obj, "Start", anim_start, 16)
    create_nla_clip(arm_obj, "Run", anim_run, 25)
    create_nla_clip(arm_obj, "Turn", anim_turn, 20)
    create_nla_clip(arm_obj, "Stop", anim_stop, 18)
    create_nla_clip(arm_obj, "Celebrate", anim_celebrate, 40)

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
    size_kb = os.path.getsize(OUT_PATH) / 1024.0
    print(f"EXPORTED_HUMAN_RUNNER: {OUT_PATH} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
