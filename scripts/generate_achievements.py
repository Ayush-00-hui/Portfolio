"""
generate_achievements.py

Generates the 6 museum-grade 3D achievement GLB sculptures for THE ACHIEVEMENT VAULT
using Blender 5.3 + RTX 5070 Cycles OptiX verification and studio portrait renders.

Outputs:
  - public/models/achievements/ach_pixel_forge.glb
  - public/models/achievements/ach_sih_medallion.glb
  - public/models/achievements/ach_oracle_plaque.glb
  - public/models/achievements/ach_ml_workstation.glb
  - public/models/achievements/ach_genai_security.glb
  - public/models/achievements/ach_genai_data.glb
  - public/assets/vault/*.webp (RTX OptiX museum portraits for mobile/fallback cards)
  - scratch/vault_gallery_optix.png (beauty overview check)

Run:
  "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" --background --python scripts/generate_achievements.py
"""

import math
import os
import subprocess
import sys
import bpy
import bmesh
from mathutils import Vector, Euler

ROOT = r"c:\Users\AYUSH\Desktop\Portfolio"
TEX_DIR = r"C:\Users\AYUSH\.gemini\antigravity\brain\d65f2f86-557a-4f8a-a9e5-22686bc855fa\scratch\vault_tex"
SCRATCH_DIR = r"C:\Users\AYUSH\.gemini\antigravity\brain\d65f2f86-557a-4f8a-a9e5-22686bc855fa\scratch"
MODEL_OUT = os.path.join(ROOT, "public", "models", "achievements")
IMG_OUT = os.path.join(ROOT, "public", "assets", "vault")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load_tex(filename, colorspace="sRGB"):
    path = os.path.join(TEX_DIR, filename)
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = colorspace
    return img


def make_pbr_mat(
    name,
    base_color=(0.5, 0.5, 0.5),
    metallic=0.0,
    roughness=0.45,
    albedo_tex=None,
    rough_tex=None,
    bump_tex=None,
    bump_strength=0.12,
    alpha=1.0,
    transmission=0.0,
    emission=None,
    emission_strength=0.0,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if alpha < 1.0 and "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "OPAQUE"
    if transmission > 0.0 and "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    nt.links.new(tex_coord.outputs["UV"], mapping.inputs["Vector"])

    if albedo_tex:
        t_node = nt.nodes.new("ShaderNodeTexImage")
        t_node.image = load_tex(albedo_tex, "sRGB")
        nt.links.new(mapping.outputs["Vector"], t_node.inputs["Vector"])
        nt.links.new(t_node.outputs["Color"], bsdf.inputs["Base Color"])

    if rough_tex:
        r_node = nt.nodes.new("ShaderNodeTexImage")
        r_node.image = load_tex(rough_tex, "Non-Color")
        nt.links.new(mapping.outputs["Vector"], r_node.inputs["Vector"])
        nt.links.new(r_node.outputs["Color"], bsdf.inputs["Roughness"])

    if bump_tex:
        b_tex = nt.nodes.new("ShaderNodeTexImage")
        b_tex.image = load_tex(bump_tex, "Non-Color")
        b_node = nt.nodes.new("ShaderNodeBump")
        b_node.inputs["Strength"].default_value = bump_strength
        b_node.inputs["Distance"].default_value = 0.015
        nt.links.new(mapping.outputs["Vector"], b_tex.inputs["Vector"])
        nt.links.new(b_tex.outputs["Color"], b_node.inputs["Height"])
        nt.links.new(b_node.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def make_shared_palette():
    return {
        "basalt": make_pbr_mat(
            "MuseumBasalt",
            base_color=(0.06, 0.065, 0.075),
            metallic=0.05,
            roughness=0.72,
            albedo_tex="basalt_albedo.jpg",
            rough_tex="basalt_rough.jpg",
        ),
        "walnut": make_pbr_mat(
            "SmokedWalnut",
            base_color=(0.14, 0.09, 0.065),
            metallic=0.0,
            roughness=0.52,
            albedo_tex="walnut_albedo.jpg",
            rough_tex="walnut_rough.jpg",
        ),
        "silver": make_pbr_mat(
            "BrushedSilver",
            base_color=(0.82, 0.84, 0.87),
            metallic=0.95,
            roughness=0.22,
            rough_tex="brushed_silver_rough.jpg",
            bump_tex="brushed_bump.jpg",
            bump_strength=0.05,
        ),
        "silver_satin": make_pbr_mat(
            "SatinTitanium",
            base_color=(0.64, 0.67, 0.71),
            metallic=0.90,
            roughness=0.34,
            rough_tex="brushed_silver_rough.jpg",
            bump_tex="brushed_bump.jpg",
            bump_strength=0.04,
        ),
        "gunmetal": make_pbr_mat(
            "DarkGunmetal",
            base_color=(0.14, 0.15, 0.18),
            metallic=0.88,
            roughness=0.30,
            rough_tex="brushed_bronze_rough.jpg",
            bump_tex="brushed_bump.jpg",
            bump_strength=0.04,
        ),
        "bronze": make_pbr_mat(
            "AntiqueBronze",
            base_color=(0.68, 0.52, 0.32),
            metallic=0.90,
            roughness=0.28,
            rough_tex="brushed_bronze_rough.jpg",
            bump_tex="brushed_bump.jpg",
            bump_strength=0.06,
        ),
        "copper": make_pbr_mat(
            "BrushedCopper",
            base_color=(0.74, 0.44, 0.26),
            metallic=0.92,
            roughness=0.24,
        ),
        "smoked_glass": make_pbr_mat(
            "SmokedGlass",
            base_color=(0.06, 0.08, 0.11),
            metallic=0.05,
            roughness=0.08,
            alpha=0.22,
        ),
        "carbon": make_pbr_mat(
            "RecessedCarbon",
            base_color=(0.045, 0.05, 0.06),
            metallic=0.25,
            roughness=0.58,
        ),
    }


def apply_bevel(obj, width=0.015, segments=2):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="Bevel")


def shade_smooth(obj):
    if obj.type == "MESH":
        for poly in obj.data.polygons:
            poly.use_smooth = True


def box_uv(obj, scale=1.0):
    if obj.type != "MESH":
        return
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x, co.y
            elif ax >= ay and ax >= az:
                u, v = co.y, co.z
            else:
                u, v = co.x, co.z
            loop[uv_layer].uv = (u * scale + 0.5, v * scale + 0.5)
    bm.to_mesh(obj.data)
    bm.free()


def make_box(name, size, loc, mat, parent=None, rot=(0, 0, 0), bevel=0.012, segments=2, smooth=True):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        apply_bevel(obj, width=bevel, segments=segments)
    obj.data.materials.append(mat)
    box_uv(obj, 1.0)
    if smooth:
        shade_smooth(obj)
    if parent:
        obj.parent = parent
    return obj


def make_cyl(name, radius, depth, loc, mat, parent=None, rot=(0, 0, 0), verts=40, bevel=0.01):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if bevel > 0:
        apply_bevel(obj, width=bevel, segments=2)
    obj.data.materials.append(mat)
    box_uv(obj, 1.0)
    shade_smooth(obj)
    if parent:
        obj.parent = parent
    return obj


def make_engraved_plate_mesh(name, width, height, depth, loc, rot, albedo_file, bump_file=None, metallic=0.18, parent=None, emission_strength=0.14):
    mat = make_pbr_mat(
        f"Mat_{name}",
        metallic=metallic,
        roughness=0.34,
        albedo_tex=albedo_file,
        bump_tex=bump_file,
        bump_strength=0.0,
    )
    if emission_strength > 0:
        nt = mat.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        tex_nodes = [n for n in nt.nodes if n.type == "TEX_IMAGE"]
        if tex_nodes and "Emission Color" in bsdf.inputs:
            nt.links.new(tex_nodes[0].outputs["Color"], bsdf.inputs["Emission Color"])
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    hw, hh = width * 0.5, height * 0.5
    v0 = bm.verts.new((-hw, 0, -hh))
    v1 = bm.verts.new((hw, 0, -hh))
    v2 = bm.verts.new((hw, 0, hh))
    v3 = bm.verts.new((-hw, 0, hh))
    face = bm.faces.new((v0, v1, v2, v3))
    uv_layer = bm.loops.layers.uv.new("UVMap")
    uvs = [(0, 0), (1, 0), (1, 1), (0, 1)]
    for loop, uv in zip(face.loops, uvs):
        loop[uv_layer].uv = uv
    bm.to_mesh(mesh)
    bm.free()

    sol = obj.modifiers.new("Solidify", "SOLIDIFY")
    sol.thickness = depth
    sol.offset = 1.0
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="Solidify")

    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def make_fluted_chalice(name, profile_rz, loc, mat, parent=None, steps=72, flute_count=18):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    rings = []
    for r, z in profile_rz:
        ring = []
        # Taper integrated flutes smoothly below the upper crown band (zero intersection!)
        flute_amp = 0.022 if (1.14 <= z <= 1.56 and r >= 0.28) else 0.0
        for s in range(steps):
            ang = (s / steps) * math.tau
            r_mod = r * (1.0 + flute_amp * math.cos(flute_count * ang))
            v = bm.verts.new((math.cos(ang) * r_mod, math.sin(ang) * r_mod, z))
            ring.append(v)
        rings.append(ring)

    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(steps):
            sn = (s + 1) % steps
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj.location = loc
    obj.data.materials.append(mat)
    box_uv(obj, 1.0)
    shade_smooth(obj)
    if parent:
        obj.parent = parent
    return obj


def make_lathe_profile(name, profile_rz, loc, mat, parent=None, steps=56):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    rings = []
    for r, z in profile_rz:
        ring = []
        for s in range(steps):
            ang = (s / steps) * math.tau
            v = bm.verts.new((math.cos(ang) * r, math.sin(ang) * r, z))
            ring.append(v)
        rings.append(ring)

    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(steps):
            sn = (s + 1) % steps
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj.location = loc
    obj.data.materials.append(mat)
    box_uv(obj, 1.0)
    shade_smooth(obj)
    if parent:
        obj.parent = parent
    return obj


def make_gear(name, radius, thickness, teeth, loc, mat, parent=None, rot=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    steps = teeth * 4
    inner_r = radius * 0.42
    root_r = radius * 0.84
    tip_r = radius * 1.02
    hz = thickness * 0.5

    outer_bot, outer_top, inner_bot, inner_top = [], [], [], []
    for i in range(steps):
        ang = (i / steps) * math.tau
        phase = i % 4
        r = tip_r if phase in (1, 2) else root_r
        outer_bot.append(bm.verts.new((math.cos(ang) * r, math.sin(ang) * r, -hz)))
        outer_top.append(bm.verts.new((math.cos(ang) * r, math.sin(ang) * r, hz)))
        inner_bot.append(bm.verts.new((math.cos(ang) * inner_r, math.sin(ang) * inner_r, -hz)))
        inner_top.append(bm.verts.new((math.cos(ang) * inner_r, math.sin(ang) * inner_r, hz)))

    for i in range(steps):
        inext = (i + 1) % steps
        bm.faces.new((outer_bot[i], outer_bot[inext], outer_top[inext], outer_top[i]))
        bm.faces.new((inner_bot[inext], inner_bot[i], inner_top[i], inner_top[inext]))
        bm.faces.new((inner_top[i], inner_top[inext], outer_top[inext], outer_top[i]))
        bm.faces.new((outer_bot[i], outer_bot[inext], inner_bot[inext], inner_bot[i]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    box_uv(obj, 0.5)
    apply_bevel(obj, width=0.004, segments=1)
    shade_smooth(obj)
    if parent:
        obj.parent = parent
    return obj


# ==============================================================================
# 1. PIXEL FORGE — SILVER TROPHY (Featured Exhibition Piece)
# ==============================================================================
def build_pixel_forge(pal):
    root = bpy.data.objects.new("PixelForge_Trophy", None)
    bpy.context.collection.objects.link(root)

    # Tiered chamfered museum basalt & brushed silver plinth
    make_box("PF_Base1", (1.02, 1.02, 0.20), (0, 0, 0.10), pal["basalt"], root, bevel=0.024, segments=3)
    make_box("PF_Base2", (0.86, 0.86, 0.22), (0, 0, 0.31), pal["basalt"], root, bevel=0.020, segments=3)
    make_box("PF_NeckCollar", (0.68, 0.68, 0.055), (0, 0, 0.45), pal["silver_satin"], root, bevel=0.012, segments=2)

    # Crisp high-contrast satin-silver front award plate (no bump smear!)
    make_engraved_plate_mesh(
        "PF_Nameplate",
        width=0.72,
        height=0.22,
        depth=0.014,
        loc=(0, -0.440, 0.30),
        rot=(-0.10, 0, 0),
        albedo_file="plate_pixel_forge_albedo.png",
        metallic=0.16,
        parent=root,
        emission_strength=0.16,
    )

    # Smooth lathe-sculpted chalice with integrated radial flutes (ZERO intersecting bar artifacts!)
    profile = [
        (0.01, 0.48),
        (0.32, 0.48),
        (0.30, 0.55),
        (0.18, 0.65),
        (0.11, 0.78),
        (0.16, 0.86),  # sculptural collar knot
        (0.11, 0.94),
        (0.18, 1.08),
        (0.36, 1.26),
        (0.46, 1.54),
        (0.50, 1.84),
        (0.46, 1.89),
        (0.41, 1.84),
        (0.36, 1.54),
        (0.24, 1.26),
        (0.01, 1.15),
    ]
    make_fluted_chalice("PF_Chalice", profile, (0, 0, 0), pal["silver"], root, steps=72, flute_count=18)

    # Sculpted silver handle lugs + twin sweeping forged ribbon handles
    for sign in (-1, 1):
        make_cyl(f"PF_LugTop_{sign}", 0.048, 0.07, (sign * 0.47, 0, 1.76), pal["silver_satin"], root, rot=(0, math.pi / 2, 0), verts=18, bevel=0.006)
        make_cyl(f"PF_LugBot_{sign}", 0.044, 0.07, (sign * 0.29, 0, 1.16), pal["silver_satin"], root, rot=(0, math.pi / 2, 0), verts=18, bevel=0.006)
        pts = [
            Vector((sign * 0.28, 0, 1.16)),
            Vector((sign * 0.58, 0, 1.26)),
            Vector((sign * 0.67, 0, 1.52)),
            Vector((sign * 0.59, 0, 1.75)),
            Vector((sign * 0.45, 0, 1.76)),
        ]
        curve_data = bpy.data.curves.new(f"PF_Handle_{sign}", type="CURVE")
        curve_data.dimensions = "3D"
        curve_data.bevel_depth = 0.030
        curve_data.bevel_resolution = 4
        spline = curve_data.splines.new("NURBS")
        spline.points.add(len(pts) - 1)
        for idx, p in enumerate(pts):
            spline.points[idx].co = (*p, 1.0)
        spline.use_endpoint_u = True
        h_obj = bpy.data.objects.new(f"PF_Handle_{sign}", curve_data)
        bpy.context.collection.objects.link(h_obj)
        h_obj.data.materials.append(pal["silver"])
        bpy.ops.object.select_all(action="DESELECT")
        h_obj.select_set(True)
        bpy.context.view_layer.objects.active = h_obj
        bpy.ops.object.convert(target="MESH")
        box_uv(h_obj, 0.8)
        shade_smooth(h_obj)
        h_obj.parent = root

    # Clean beveled satin-silver waist ring + upper crown collar clear above flutes
    make_cyl("PF_CrownBand", 0.488, 0.052, (0, 0, 1.68), pal["silver_satin"], root, verts=64, bevel=0.008)
    make_cyl("PF_StemRing", 0.175, 0.036, (0, 0, 0.86), pal["silver_satin"], root, verts=48, bevel=0.006)

    return root


# ==============================================================================
# 2. INTERNAL SIH — MECHANICAL COMMEMORATIVE MEDALLION
# ==============================================================================
def build_sih_medallion(pal):
    root = bpy.data.objects.new("SIH_Medallion", None)
    bpy.context.collection.objects.link(root)

    # Honed octagonal basalt plinth & crisp readable nameplate
    make_box("SIH_Base", (0.98, 0.76, 0.24), (0, 0, 0.12), pal["basalt"], root, bevel=0.020, segments=3)
    make_engraved_plate_mesh(
        "SIH_PlinthPlate",
        width=0.68,
        height=0.17,
        depth=0.012,
        loc=(0, -0.388, 0.12),
        rot=(-0.10, 0, 0),
        albedo_file="plate_sih_albedo.png",
        metallic=0.18,
        parent=root,
        emission_strength=0.16,
    )

    # Sleek bronze & satin-silver horological gimbal columns
    make_box("SIH_ForkBottom", (0.68, 0.16, 0.075), (0, 0, 0.275), pal["bronze"], root, bevel=0.012)
    for sx in (-0.42, 0.42):
        make_box(f"SIH_Pillar_{sx}", (0.085, 0.11, 0.68), (sx, 0, 0.62), pal["bronze"], root, bevel=0.014)
        make_cyl(f"SIH_Pivot_{sx}", 0.058, 0.14, (sx * 0.90, 0, 0.92), pal["silver_satin"], root, rot=(0, math.pi / 2, 0), verts=28, bevel=0.008)

    hub = bpy.data.objects.new("SIH_MedallionHub", None)
    bpy.context.collection.objects.link(hub)
    hub.location = (0, 0, 0.92)
    hub.parent = root

    # Fine 40-tooth chamfered bronze chronograph outer gear + counter-rotating satin titanium ring
    make_gear("SIH_OuterGear", radius=0.39, thickness=0.078, teeth=40, loc=(0, 0, 0), mat=pal["bronze"], parent=hub, rot=(math.pi / 2, 0, 0))
    make_cyl("SIH_BronzeBezel", 0.34, 0.115, (0, 0, 0), pal["gunmetal"], hub, rot=(math.pi / 2, 0, 0), verts=56, bevel=0.012)
    make_cyl("SIH_CoreDisc", 0.30, 0.140, (0, 0, 0), pal["carbon"], hub, rot=(math.pi / 2, 0, 0), verts=56, bevel=0.008)

    med_mat = make_pbr_mat(
        "SIH_MedallionFaceMat",
        metallic=0.22,
        roughness=0.32,
        albedo_tex="sih_medallion_albedo.png",
    )
    nt = med_mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex_nodes = [n for n in nt.nodes if n.type == "TEX_IMAGE"]
    if tex_nodes and "Emission Color" in bsdf.inputs:
        nt.links.new(tex_nodes[0].outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = 0.22

    for sign, name in ((-1, "SIH_FaceFront"), (1, "SIH_FaceBack")):
        bpy.ops.mesh.primitive_cylinder_add(vertices=56, radius=0.29, depth=0.010, location=(0, sign * 0.075, 0), rotation=(math.pi / 2, 0, math.pi if sign > 0 else 0))
        disc = bpy.context.active_object
        disc.name = name
        disc.data.materials.append(med_mat)
        bpy.context.view_layer.objects.active = disc
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bm_d = bmesh.from_edit_mesh(disc.data)
        uv_l = bm_d.loops.layers.uv.verify()
        for f in bm_d.faces:
            for lp in f.loops:
                co = lp.vert.co
                lp[uv_l].uv = ((co.x / 0.58) + 0.5, (co.y / 0.58) + 0.5)
        bmesh.update_edit_mesh(disc.data)
        bpy.ops.object.mode_set(mode="OBJECT")
        disc.parent = hub

    return root


# ==============================================================================
# 3. ORACLE AI FOUNDATIONS — ARCHITECTURAL SMOKED-CRYSTAL & GOLD AI STELE
# ==============================================================================
def build_oracle_plaque(pal):
    root = bpy.data.objects.new("Oracle_Plaque", None)
    bpy.context.collection.objects.link(root)

    # Stepped basalt + smoked walnut architectural base & readable bronze plate
    make_box("ORA_Base", (1.04, 0.72, 0.18), (0, 0, 0.09), pal["basalt"], root, bevel=0.018, segments=3)
    make_box("ORA_WalnutInlay", (0.90, 0.56, 0.06), (0, -0.01, 0.21), pal["walnut"], root, bevel=0.010, segments=2)
    make_engraved_plate_mesh(
        "ORA_Nameplate",
        width=0.72,
        height=0.14,
        depth=0.012,
        loc=(0, -0.368, 0.09),
        rot=(-0.10, 0, 0),
        albedo_file="plate_oracle_albedo.png",
        metallic=0.18,
        parent=root,
        emission_strength=0.16,
    )

    # Sleek vertical architectural titanium & smoked crystal stele (replaces bare grey rectangle)
    tilt = bpy.data.objects.new("ORA_PlaqueAssembly", None)
    bpy.context.collection.objects.link(tilt)
    tilt.location = (0, 0.0, 0.80)
    tilt.rotation_euler = (-0.12, 0, 0)
    tilt.parent = root

    # Satin titanium chassis backplate + bronze chamfered perimeter rails
    make_box("ORA_BackChassis", (0.82, 0.065, 1.06), (0, 0.03, 0), pal["gunmetal"], tilt, bevel=0.014, segments=3)
    for sx in (-0.43, 0.43):
        make_box(f"ORA_SideRail_{sx}", (0.048, 0.115, 1.08), (sx, 0.0, 0), pal["silver_satin"], tilt, bevel=0.010, segments=2)
    make_box("ORA_BottomClamp", (0.92, 0.14, 0.09), (0, 0.0, -0.53), pal["bronze"], tilt, bevel=0.012, segments=2)
    make_box("ORA_TopCap", (0.92, 0.11, 0.055), (0, 0.0, 0.54), pal["bronze"], tilt, bevel=0.010, segments=2)

    # Crisp dark-crystal recessed artwork panel (AI neural circuit crest + OCI Foundations)
    make_engraved_plate_mesh(
        "ORA_SteleFace",
        width=0.76,
        height=0.96,
        depth=0.014,
        loc=(0, -0.012, 0.0),
        rot=(0, 0, 0),
        albedo_file="oracle_stele_art.png",
        metallic=0.16,
        parent=tilt,
        emission_strength=0.22,
    )
    # Minimal smoked glass accent overlay frame top/bottom corners
    make_box("ORA_CrystalPane", (0.78, 0.018, 0.98), (0, -0.034, 0.0), pal["smoked_glass"], tilt, bevel=0.004)

    return root


# ==============================================================================
# 4. ML & DEVOPS TRAINING — WORKSTATION & PIPELINE SCULPTURE
# ==============================================================================
def build_ml_workstation(pal):
    root = bpy.data.objects.new("ML_Workstation", None)
    bpy.context.collection.objects.link(root)

    # Dark walnut architectural slab + basalt sub-base
    make_box("ML_SubBase", (1.24, 0.84, 0.14), (0, 0, 0.07), pal["basalt"], root, bevel=0.014, segments=2)
    make_box("ML_WalnutDeck", (1.16, 0.76, 0.08), (0, 0, 0.18), pal["walnut"], root, bevel=0.012, segments=2)

    make_engraved_plate_mesh(
        "ML_Nameplate",
        width=0.80,
        height=0.16,
        depth=0.012,
        loc=(0, -0.425, 0.08),
        rot=(-0.10, 0, 0),
        albedo_file="plate_ml_devops_albedo.png",
        metallic=0.18,
        parent=root,
        emission_strength=0.16,
    )

    # Machined aluminum micro-monitor (left-back) with clear illuminated screen
    make_box("ML_MonStand", (0.12, 0.10, 0.24), (-0.28, 0.20, 0.33), pal["gunmetal"], root, bevel=0.008)
    make_box("ML_MonChassis", (0.60, 0.055, 0.38), (-0.28, 0.14, 0.56), pal["silver_satin"], root, rot=(-0.12, 0, 0.18), bevel=0.012, segments=2)
    make_engraved_plate_mesh(
        "ML_ScreenSurface",
        width=0.54,
        height=0.32,
        depth=0.008,
        loc=(-0.285, 0.102, 0.56),
        rot=(-0.12, 0, 0.18),
        albedo_file="ml_monitor_screen.jpg",
        metallic=0.04,
        parent=root,
        emission_strength=0.55,
    )

    # Compact stacked twin server blades (right side)
    for si, sz in enumerate((0.30, 0.44, 0.58)):
        make_box(f"ML_ServerBlade_{si}", (0.34, 0.42, 0.10), (0.34, 0.06, sz), pal["gunmetal"], root, bevel=0.01, segments=2)
        make_box(f"ML_ServerTrim_{si}", (0.35, 0.025, 0.028), (0.34, -0.15, sz), pal["bronze"], root, bevel=0.004)

    # Interlocking precision bronze/silver spur gears (front center-right)
    make_gear("ML_Gear_A", radius=0.15, thickness=0.04, teeth=14, loc=(0.06, -0.12, 0.28), mat=pal["bronze"], parent=root, rot=(0.35, 0, 0))
    make_gear("ML_Gear_B", radius=0.11, thickness=0.04, teeth=10, loc=(0.28, -0.18, 0.33), mat=pal["silver"], parent=root, rot=(0.35, 0, 0.2))

    # Curved copper DevOps pipeline conduit connecting server -> monitor
    pts = [
        Vector((0.20, 0.08, 0.58)),
        Vector((0.06, 0.24, 0.66)),
        Vector((-0.08, 0.24, 0.52)),
        Vector((-0.18, 0.18, 0.42)),
    ]
    curve_data = bpy.data.curves.new("ML_PipelineConduit", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = 0.018
    curve_data.bevel_resolution = 3
    sp = curve_data.splines.new("NURBS")
    sp.points.add(len(pts) - 1)
    for idx, p in enumerate(pts):
        sp.points[idx].co = (*p, 1.0)
    sp.use_endpoint_u = True
    c_obj = bpy.data.objects.new("ML_PipelineConduit", curve_data)
    bpy.context.collection.objects.link(c_obj)
    c_obj.data.materials.append(pal["copper"])
    bpy.ops.object.select_all(action="DESELECT")
    c_obj.select_set(True)
    bpy.context.view_layer.objects.active = c_obj
    bpy.ops.object.convert(target="MESH")
    box_uv(c_obj, 0.8)
    shade_smooth(c_obj)
    c_obj.parent = root

    return root


# ==============================================================================
# 5. GEN AI SECURITY TRACK — METALLIC SECURITY SHIELD
# ==============================================================================
def build_genai_security(pal):
    root = bpy.data.objects.new("GenAI_Security_Shield", None)
    bpy.context.collection.objects.link(root)

    # Stepped basalt plinth + nameplate + brushed steel pin column
    make_box("SEC_Base", (0.90, 0.68, 0.22), (0, 0, 0.11), pal["basalt"], root, bevel=0.016, segments=3)
    make_engraved_plate_mesh(
        "SEC_Nameplate",
        width=0.70,
        height=0.16,
        depth=0.012,
        loc=(0, -0.348, 0.11),
        rot=(-0.10, 0, 0),
        albedo_file="plate_genai_security_albedo.png",
        metallic=0.18,
        parent=root,
        emission_strength=0.16,
    )
    make_cyl("SEC_MountPin", 0.055, 0.42, (0, 0.08, 0.42), pal["silver_satin"], root, verts=24, bevel=0.008)

    # Sculpted 3D chevron hexagonal shield body
    shield_holder = bpy.data.objects.new("SEC_ShieldBody", None)
    bpy.context.collection.objects.link(shield_holder)
    shield_holder.location = (0, 0.0, 0.96)
    shield_holder.rotation_euler = (-0.12, 0, 0)
    shield_holder.parent = root

    # Outer Titanium Shield Perimeter
    mesh = bpy.data.meshes.new("SEC_OuterArmor")
    outer = bpy.data.objects.new("SEC_OuterArmor", mesh)
    bpy.context.collection.objects.link(outer)
    bm = bmesh.new()
    pts2d = [
        (0.0, 0.56),
        (0.44, 0.44),
        (0.42, -0.08),
        (0.26, -0.38),
        (0.0, -0.58),
        (-0.26, -0.38),
        (-0.42, -0.08),
        (-0.44, 0.44),
    ]
    front_v = [bm.verts.new((x, -0.06, z)) for x, z in pts2d]
    back_v = [bm.verts.new((x * 0.94, 0.07, z * 0.94)) for x, z in pts2d]
    bm.faces.new(front_v)
    bm.faces.new(list(reversed(back_v)))
    for i in range(len(pts2d)):
        inext = (i + 1) % len(pts2d)
        bm.faces.new((front_v[i], back_v[i], back_v[inext], front_v[inext]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    apply_bevel(outer, width=0.018, segments=3)
    outer.data.materials.append(pal["silver_satin"])
    box_uv(outer, 0.8)
    shade_smooth(outer)
    outer.parent = shield_holder

    # Inlaid Dark Security Core Plate with engraved geometric lock/circuit relief
    sec_inlay_mat = make_pbr_mat(
        "SEC_InlayMat",
        base_color=(0.08, 0.10, 0.13),
        metallic=0.72,
        roughness=0.34,
        bump_tex="security_shield_bump.jpg",
        bump_strength=0.22,
    )
    mesh_in = bpy.data.meshes.new("SEC_CoreInlay")
    inlay = bpy.data.objects.new("SEC_CoreInlay", mesh_in)
    bpy.context.collection.objects.link(inlay)
    bm2 = bmesh.new()
    pts_in = [(x * 0.78, z * 0.78) for x, z in pts2d]
    fv2 = [bm2.verts.new((x, -0.078, z)) for x, z in pts_in]
    bv2 = [bm2.verts.new((x, -0.03, z)) for x, z in pts_in]
    face_in = bm2.faces.new(fv2)
    bm2.faces.new(list(reversed(bv2)))
    for i in range(len(pts_in)):
        inext = (i + 1) % len(pts_in)
        bm2.faces.new((fv2[i], bv2[i], bv2[inext], fv2[inext]))
    uvl = bm2.loops.layers.uv.new("UVMap")
    for lp in face_in.loops:
        co = lp.vert.co
        lp[uvl].uv = ((co.x / 0.75) + 0.5, (co.z / 0.95) + 0.5)
    bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces)
    bm2.to_mesh(mesh_in)
    bm2.free()
    apply_bevel(inlay, width=0.01, segments=2)
    inlay.data.materials.append(sec_inlay_mat)
    shade_smooth(inlay)
    inlay.parent = shield_holder

    # Precision antique bronze central vertical rib & animated hexagonal cipher lock wheel
    make_box("SEC_CenterRib", (0.065, 0.045, 0.88), (0, -0.088, 0.02), pal["bronze"], shield_holder, bevel=0.008)
    make_gear("SEC_CipherWheel", radius=0.14, thickness=0.045, teeth=18, loc=(0, -0.105, 0.08), mat=pal["bronze"], parent=shield_holder, rot=(math.pi / 2, 0, 0))
    make_cyl("SEC_CoreLock", 0.078, 0.060, (0, -0.115, 0.08), pal["silver"], shield_holder, rot=(math.pi / 2, 0, 0), verts=6, bevel=0.008)

    return root


# ==============================================================================
# 6. GEN AI DATA TRACK — DATA ARCHITECTURE MONOLITH
# ==============================================================================
def build_genai_data(pal):
    root = bpy.data.objects.new("GenAI_Data_Architecture", None)
    bpy.context.collection.objects.link(root)

    # Honed basalt architectural base + engraved nameplate
    make_box("DATA_Base", (0.98, 0.98, 0.20), (0, 0, 0.10), pal["basalt"], root, bevel=0.016, segments=3)
    make_engraved_plate_mesh(
        "DATA_Nameplate",
        width=0.74,
        height=0.16,
        depth=0.012,
        loc=(0, -0.498, 0.10),
        rot=(-0.10, 0, 0),
        albedo_file="plate_genai_data_albedo.png",
        metallic=0.18,
        parent=root,
        emission_strength=0.16,
    )

    # Central bronze spine + four corner tension rods ending cleanly on Layer_3 collar
    make_cyl("DATA_CenterSpine", 0.055, 1.24, (0, 0, 0.80), pal["bronze"], root, verts=20, bevel=0.006)
    for cx in (-0.22, 0.22):
        for cy in (-0.22, 0.22):
            make_cyl(f"DATA_Rod_{cx}_{cy}", 0.018, 1.04, (cx, cy, 0.72), pal["bronze"], root, verts=16, bevel=0.003)

    # 4 suspended isometric architectural storage volumes (named Layer_0..Layer_3)
    layers = [
        ("DATA_Layer_0", 0.74, 0.14, 0.36, pal["gunmetal"]),
        ("DATA_Layer_1", 0.66, 0.14, 0.62, pal["silver_satin"]),
        ("DATA_Layer_2", 0.58, 0.14, 0.88, pal["gunmetal"]),
        ("DATA_Layer_3", 0.52, 0.15, 1.14, pal["silver"]),
    ]
    for lname, w, h, z, mat in layers:
        layer_grp = bpy.data.objects.new(lname, None)
        bpy.context.collection.objects.link(layer_grp)
        layer_grp.location = (0, 0, z)
        layer_grp.parent = root
        make_box(f"{lname}_Slab", (w, w, h), (0, 0, 0), mat, layer_grp, rot=(0, 0, math.pi / 4 * 0.0), bevel=0.014, segments=2)
        make_box(f"{lname}_Groove", (w * 0.88, w * 0.88, 0.03), (0, 0, 0), pal["carbon"], layer_grp, bevel=0.004)
        make_cyl(f"{lname}_BusCore", 0.10, 0.18, (0, 0, 0), pal["copper"], layer_grp, verts=24, bevel=0.005)

    # Apex bronze cap finial
    make_box("DATA_ApexCap", (0.20, 0.20, 0.12), (0, 0, 1.38), pal["bronze"], root, rot=(0, 0, math.pi / 4), bevel=0.01)

    return root


# ==============================================================================
# RTX 5070 CYCLES OPTIX LIGHTING, PORTRAIT RENDERS & GLB EXPORT
# ==============================================================================
def setup_cycles_optix(scene):
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for dev in prefs.devices:
        dev.use = dev.type == "OPTIX"
    scene.cycles.device = "GPU"
    scene.cycles.samples = 96
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"
    scene.view_settings.look = "Medium High Contrast" if hasattr(scene.view_settings, "look") else "None"


def setup_studio_lights():
    world = bpy.data.worlds.new("MuseumWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.025, 0.027, 0.034, 1.0)
    bg.inputs["Strength"].default_value = 0.65

    def add_area(name, loc, target, energy, color, size):
        bpy.ops.object.light_add(type="AREA", location=loc)
        l = bpy.context.active_object
        l.name = name
        l.data.energy = energy
        l.data.color = color
        l.data.size = size
        direction = Vector(target) - Vector(loc)
        l.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        return l

    add_area("KeyWarm", (2.6, -3.0, 3.2), (0, 0, 0.8), 160.0, (1.0, 0.90, 0.76), 2.2)
    add_area("FillCool", (-3.2, -2.2, 2.2), (0, 0, 0.8), 95.0, (0.76, 0.84, 0.98), 3.0)
    add_area("RimHighlight", (-1.8, 3.2, 2.8), (0, 0, 0.8), 140.0, (0.98, 0.84, 0.64), 2.0)


def export_single_model(root_obj, glb_path):
    bpy.ops.object.select_all(action="DESELECT")
    # Select hierarchy
    stack = [root_obj]
    while stack:
        o = stack.pop()
        o.select_set(True)
        stack.extend(o.children)

    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_jpeg_quality=86,
        export_draco_mesh_compression_enable=False,
    )


def render_portrait(cam_loc, cam_target, out_png, res_x=680, res_y=680):
    scene = bpy.context.scene
    bpy.ops.object.camera_add(location=cam_loc)
    cam = bpy.context.active_object
    direction = Vector(cam_target) - Vector(cam_loc)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = 52
    scene.camera = cam
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam, do_unlink=True)


def convert_png_to_webp(png_path, webp_path):
    subprocess.run(
        [
            "python",
            "-c",
            (
                "from PIL import Image; "
                f"im = Image.open(r'{png_path}'); "
                f"im.save(r'{webp_path}', 'WEBP', quality=88, method=6)"
            ),
        ],
        check=True,
    )


def main():
    os.makedirs(MODEL_OUT, exist_ok=True)
    os.makedirs(IMG_OUT, exist_ok=True)
    os.makedirs(SCRATCH_DIR, exist_ok=True)

    builders = [
        ("ach_pixel_forge", build_pixel_forge, (1.65, -2.55, 1.55), (0.0, 0.0, 0.98)),
        ("ach_sih_medallion", build_sih_medallion, (1.25, -2.15, 1.20), (0.0, 0.0, 0.72)),
        ("ach_oracle_plaque", build_oracle_plaque, (1.35, -2.25, 1.24), (0.0, 0.0, 0.78)),
        ("ach_ml_workstation", build_ml_workstation, (1.55, -2.25, 1.18), (0.0, 0.0, 0.42)),
        ("ach_genai_security", build_genai_security, (1.30, -2.15, 1.24), (0.0, 0.0, 0.80)),
        ("ach_genai_data", build_genai_data, (1.50, -2.15, 1.32), (0.0, 0.0, 0.72)),
    ]

    for slug, fn, cam_loc, cam_target in builders:
        clear_scene()
        pal = make_shared_palette()
        root = fn(pal)
        setup_cycles_optix(bpy.context.scene)
        setup_studio_lights()

        glb_file = os.path.join(MODEL_OUT, f"{slug}.glb")
        export_single_model(root, glb_file)

        tmp_png = os.path.join(SCRATCH_DIR, f"{slug}_optix.png")
        webp_file = os.path.join(IMG_OUT, f"{slug}.webp")
        render_portrait(cam_loc, cam_target, tmp_png)
        convert_png_to_webp(tmp_png, webp_file)
        print(f"Built {glb_file} ({os.path.getsize(glb_file) // 1024} KB) & {webp_file} ({os.path.getsize(webp_file) // 1024} KB)")


if __name__ == "__main__":
    main()
