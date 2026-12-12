r"""
generate_park_env.py

Generates the rich urban neighborhood & park block environment GLB
(public/models/territory_park.glb) for Territory Runner.

Coordinate mapping (Blender -> glTF/Three.js):
  Three.js (X, Y, Z) = Blender (X, Z, -Y)
  - Running track matches DEFAULT_PARK_LOOP_WAYPOINTS in TerritorySimulation.ts exactly.
  - NW courtyard aligns with RIVAL_TERRITORY_COORDS.
  - SE avenue space around Three.js (4.2, 1.45, 0.6) stays clear for upright smartphone.

Run via Blender 5.3:
  "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python scripts/generate_park_env.py
"""

import math
import os
import random
import bmesh
import bpy
from mathutils import Matrix, Vector

OUT_PATH = r"c:\Users\AYUSH\Desktop\Portfolio\public\models\territory_park.glb"
os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)

# Exact copy of DEFAULT_PARK_LOOP_WAYPOINTS from src/webgl/scenes/TerritorySimulation.ts
# Stored as (ThreeX, ThreeZ) -> converted to Blender (x, -z)
THREE_LOOP_WAYPOINTS = [
    (0.35, 0.25),
    (1.55, 0.05),
    (2.75, 0.35),
    (3.35, 1.35),
    (3.15, 2.45),
    (2.05, 3.25),
    (0.85, 3.05),
    (0.15, 2.15),
    (0.05, 1.05),
]


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_to_linear(c):
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(hex_str, alpha=1.0):
    h = hex_str.lstrip("#")
    r = srgb_to_linear(int(h[0:2], 16) / 255.0)
    g = srgb_to_linear(int(h[2:4], 16) / 255.0)
    b = srgb_to_linear(int(h[4:6], 16) / 255.0)
    return (r, g, b, alpha)


def make_mat(name, color_hex, roughness=0.82, metallic=0.0, emission_hex=None, emission_strength=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_rgba(color_hex, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission_hex and emission_strength > 0.0 and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = hex_rgba(emission_hex, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0:
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
        bsdf.inputs["Alpha"].default_value = alpha
    return mat


def make_feathered_skirt_mat():
    """Creates a radial/square feathered alpha material so the perimeter blends seamlessly into dark void."""
    size = 128
    img = bpy.data.images.new(name="SkirtFeatherTex", width=size, height=size, alpha=True)
    pixels = [0.0] * (size * size * 4)
    inner_col = hex_rgba("#181e26", 1.0)
    outer_col = hex_rgba("#0b0d12", 1.0)
    for y in range(size):
        ny = (y / (size - 1)) * 2.0 - 1.0
        for x in range(size):
            nx = (x / (size - 1)) * 2.0 - 1.0
            d_box = max(abs(nx), abs(ny))
            d_rad = math.hypot(nx, ny) / 1.15
            d = 0.45 * d_box + 0.55 * d_rad
            # Smooth transition starting right at the asphalt block rim (0.48) to full transparent at 0.96
            t = max(0.0, min(1.0, (d - 0.48) / 0.48))
            st = t * t * (3.0 - 2.0 * t)
            alpha = 1.0 - st
            idx = (y * size + x) * 4
            pixels[idx] = inner_col[0] * (1.0 - st) + outer_col[0] * st
            pixels[idx + 1] = inner_col[1] * (1.0 - st) + outer_col[1] * st
            pixels[idx + 2] = inner_col[2] * (1.0 - st) + outer_col[2] * st
            pixels[idx + 3] = alpha
    img.pixels.foreach_set(pixels)
    img.pack()

    mat = bpy.data.materials.new(name="SkirtFeatherMat")
    mat.use_nodes = True
    if hasattr(mat, "blend_method"):
        mat.blend_method = "BLEND"
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.96
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.05
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_empty(name, loc=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    obj.location = loc
    bpy.context.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def bm_add_box(bm, center, size, mat_idx=0, rot_z=0.0):
    sx, sy, sz = size
    mat = Matrix.Translation(center) @ Matrix.Rotation(rot_z, 4, "Z") @ Matrix.Diagonal((sx, sy, sz, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    verts = ret["verts"]
    faces = set()
    for v in verts:
        for f in v.link_faces:
            faces.add(f)
    for f in faces:
        f.material_index = mat_idx
    return verts


def bm_add_cyl(bm, center, r_bot, r_top, depth, segs=16, mat_idx=0, rot_euler=(0, 0, 0)):
    mat = Matrix.Translation(center) @ Matrix.Rotation(rot_euler[2], 4, "Z") @ Matrix.Rotation(rot_euler[1], 4, "Y") @ Matrix.Rotation(rot_euler[0], 4, "X")
    ret = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=r_bot,
        radius2=r_top,
        depth=depth,
        matrix=mat,
    )
    verts = ret["verts"]
    faces = set()
    for v in verts:
        for f in v.link_faces:
            faces.add(f)
    for f in faces:
        f.material_index = mat_idx
    return verts


def bm_add_perturbed_canopy(bm, center, radius_xyz, seed=1, subdiv=2, mat_idx=0):
    """Creates an organic multi-lobe sculpted botanical canopy (NOT a sphere)."""
    rng = random.Random(seed)
    rx, ry, rz = radius_xyz
    mat = Matrix.Translation(center)
    ret = bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0, matrix=mat)
    verts = ret["verts"]
    c = Vector(center)
    # Multi-harmonic directional perturbation for organic leaf-cluster silhouette
    ph1 = rng.uniform(0, math.tau)
    ph2 = rng.uniform(0, math.tau)
    ph3 = rng.uniform(0, math.tau)
    for v in verts:
        d = v.co - c
        ang = math.atan2(d.y, d.x)
        elev = d.z
        lobe = (
            1.0
            + 0.22 * math.sin(ang * 3.0 + ph1) * (1.0 - 0.35 * abs(elev))
            + 0.14 * math.cos(ang * 5.0 + ph2)
            + 0.12 * math.sin(elev * 4.0 + ph3)
            + rng.uniform(-0.08, 0.08)
        )
        # Flatten bottom slightly so canopies layer naturally like real tree crowns
        z_scale = rz * (0.72 if d.z < 0 else 1.05)
        v.co.x = c.x + d.x * rx * lobe
        v.co.y = c.y + d.y * ry * lobe
        v.co.z = c.z + d.z * z_scale * lobe
    faces = set()
    for v in verts:
        for f in v.link_faces:
            f.material_index = mat_idx
            f.smooth = False  # Crisp faceted stylized architectural foliage
    return verts


def finalize_bmesh_object(name, bm, materials, parent=None, loc=(0, 0, 0), smooth=False):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    for m in materials:
        obj.data.materials.append(m)
    bpy.context.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def sample_catmull_rom_loop(waypoints_blender, subdivisions=10):
    pts = []
    n = len(waypoints_blender)
    for i in range(n):
        p0 = waypoints_blender[(i - 1) % n]
        p1 = waypoints_blender[i]
        p2 = waypoints_blender[(i + 1) % n]
        p3 = waypoints_blender[(i + 2) % n]
        for s in range(subdivisions):
            t = s / subdivisions
            t2 = t * t
            t3 = t2 * t
            x = 0.5 * (
                2 * p1[0]
                + (-p0[0] + p2[0]) * t
                + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
                + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3
            )
            y = 0.5 * (
                2 * p1[1]
                + (-p0[1] + p2[1]) * t
                + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
                + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3
            )
            pts.append((x, y))
    return pts


def build_ribbon_loop(bm, pts, half_w_inner, half_w_outer, z_bot, z_top, mat_idx=0):
    """Builds a closed 3D ribbon loop with top, outer/inner curbs."""
    n = len(pts)
    in_top = []
    out_top = []
    in_bot = []
    out_bot = []
    for i in range(n):
        prev_p = pts[(i - 1) % n]
        curr_p = pts[i]
        next_p = pts[(i + 1) % n]
        tx = next_p[0] - prev_p[0]
        ty = next_p[1] - prev_p[1]
        length = max(1e-6, math.hypot(tx, ty))
        nx, ny = -ty / length, tx / length
        in_top.append(bm.verts.new((curr_p[0] + nx * half_w_inner, curr_p[1] + ny * half_w_inner, z_top)))
        out_top.append(bm.verts.new((curr_p[0] + nx * half_w_outer, curr_p[1] + ny * half_w_outer, z_top)))
        if z_bot is not None:
            in_bot.append(bm.verts.new((curr_p[0] + nx * half_w_inner, curr_p[1] + ny * half_w_inner, z_bot)))
            out_bot.append(bm.verts.new((curr_p[0] + nx * half_w_outer, curr_p[1] + ny * half_w_outer, z_bot)))

    for i in range(n):
        j = (i + 1) % n
        f = bm.faces.new((in_top[i], out_top[i], out_top[j], in_top[j]))
        f.material_index = mat_idx
        if z_bot is not None:
            f_out = bm.faces.new((out_bot[i], out_bot[j], out_top[j], out_top[i]))
            f_out.material_index = mat_idx
            f_in = bm.faces.new((in_top[i], in_top[j], in_bot[j], in_bot[i]))
            f_in.material_index = mat_idx


def build_ground_and_skirt(root, mats):
    ground_grp = make_empty("ParkGround", parent=root)

    bm = bmesh.new()
    # Core dark slate urban asphalt slab (10.6 x 10.6) so perimeter streets frame the blocks seamlessly
    bm_add_box(bm, (0, 0, -0.055), (10.6, 10.6, 0.11), mat_idx=0)
    # Inset urban sidewalk quadrants (stopped at +/-4.85 so outer dark asphalt road frames the block cleanly!)
    # Quadrant NW (Rival courtyard block): X [-4.85..-1.06], Y [1.01..4.85]
    bm_add_box(bm, (-2.955, 2.93, 0.004), (3.79, 3.84, 0.012), mat_idx=1)
    # Rival courtyard inner paving pad (clean dark-stone courtyard around Three.js RIVAL_TERRITORY_COORDS)
    bm_add_box(bm, (-2.48, 2.38, 0.009), (2.95, 2.75, 0.012), mat_idx=2)
    # Quadrant NE: X [-0.34..4.85], Y [1.01..4.85]
    bm_add_box(bm, (2.255, 2.93, 0.004), (5.19, 3.84, 0.012), mat_idx=1)
    # Quadrant SW: X [-4.85..-1.06], Y [-4.85..0.29]
    bm_add_box(bm, (-2.955, -2.28, 0.004), (3.79, 5.14, 0.012), mat_idx=1)
    # Quadrant SE (Main Park Block): X [-0.34..4.85], Y [-4.85..0.29]
    bm_add_box(bm, (2.255, -2.28, 0.004), (5.19, 5.14, 0.012), mat_idx=1)

    # Lush layered park lawn terrace in Quadrant SE (subtle organic rounded lawn island)
    bm_add_cyl(bm, (1.72, -1.72, 0.009), 2.58, 2.52, 0.014, segs=32, mat_idx=3)
    # Landscaped pocket park terrace in Quadrant NE (with stone curb border & walkway)
    bm_add_cyl(bm, (3.35, 2.15, 0.008), 1.18, 1.14, 0.012, segs=20, mat_idx=2)
    bm_add_cyl(bm, (3.35, 2.15, 0.011), 1.02, 1.00, 0.012, segs=20, mat_idx=3)
    bm_add_box(bm, (2.65, 2.15, 0.012), (1.45, 0.28, 0.012), mat_idx=2)

    # Park radial paved walkways connecting track to avenues and plaza
    bm_add_box(bm, (0.08, -1.72, 0.011), (1.45, 0.34, 0.010), mat_idx=2)
    bm_add_box(bm, (1.72, -0.15, 0.011), (0.34, 1.45, 0.010), mat_idx=2)
    bm_add_box(bm, (1.72, -3.55, 0.011), (0.34, 1.65, 0.010), mat_idx=2)
    bm_add_box(bm, (3.48, -1.72, 0.011), (1.55, 0.34, 0.010), mat_idx=2)

    finalize_bmesh_object(
        "ParkTerrainMesh",
        bm,
        [mats["asphalt"], mats["sidewalk"], mats["plaza_stone"], mats["lawn"]],
        parent=ground_grp,
    )

    # Feathered dark perimeter skirt starting seamlessly at outer asphalt perimeter (+/-5.25 -> +/-10.2)
    skirt_grp = make_empty("PerimeterSkirt", parent=root)
    bm_sk = bmesh.new()
    v00 = bm_sk.verts.new((-10.2, -10.2, -0.25))
    v10 = bm_sk.verts.new((10.2, -10.2, -0.25))
    v11 = bm_sk.verts.new((10.2, 10.2, -0.25))
    v01 = bm_sk.verts.new((-10.2, 10.2, -0.25))
    i00 = bm_sk.verts.new((-5.20, -5.20, -0.002))
    i10 = bm_sk.verts.new((5.20, -5.20, -0.002))
    i11 = bm_sk.verts.new((5.20, 5.20, -0.002))
    i01 = bm_sk.verts.new((-5.20, 5.20, -0.002))

    uv_layer = bm_sk.loops.layers.uv.new("UVMap")

    def uv_for(vx, vy):
        return ((vx + 10.2) / 20.4, (vy + 10.2) / 20.4)

    ring_quads = [
        (v00, v10, i10, i00),
        (v10, v11, i11, i10),
        (v11, v01, i01, i11),
        (v01, v00, i00, i01),
    ]
    for q in ring_quads:
        f = bm_sk.faces.new(q)
        f.material_index = 0
        for loop in f.loops:
            loop[uv_layer].uv = uv_for(loop.vert.co.x, loop.vert.co.y)

    finalize_bmesh_object("FeatheredPerimeterSkirt", bm_sk, [mats["skirt"]], parent=skirt_grp)


def build_street_grid(root, mats):
    street_grp = make_empty("StreetGrid", parent=root)
    bm = bmesh.new()

    # NS Avenue center X=-0.70 (width 0.72), EW Boulevard center Y=0.65 (width 0.72)
    # Dashed lane dividers
    for y in [i * 0.95 - 4.5 for i in range(11)]:
        if abs(y - 0.65) > 0.65:
            bm_add_box(bm, (-0.70, y, 0.002), (0.035, 0.36, 0.003), mat_idx=0)
    for x in [i * 0.95 - 4.5 for i in range(11)]:
        if abs(x + 0.70) > 0.65:
            bm_add_box(bm, (x, 0.65, 0.002), (0.36, 0.035, 0.003), mat_idx=0)

    # Zebra crosswalks around intersection (-0.70, 0.65)
    for k in range(-2, 3):
        offset = k * 0.12
        bm_add_box(bm, (-0.70 + offset, 1.15, 0.002), (0.055, 0.24, 0.003), mat_idx=0)
        bm_add_box(bm, (-0.70 + offset, 0.15, 0.002), (0.055, 0.24, 0.003), mat_idx=0)
        bm_add_box(bm, (-1.20, 0.65 + offset, 0.002), (0.24, 0.055, 0.003), mat_idx=0)
        bm_add_box(bm, (-0.20, 0.65 + offset, 0.002), (0.24, 0.055, 0.003), mat_idx=0)

    # Intersection corner stop bars
    bm_add_box(bm, (-0.70, 1.32, 0.002), (0.64, 0.03, 0.003), mat_idx=1)

    finalize_bmesh_object("StreetMarkingsMesh", bm, [mats["lane_paint"], mats["curb"]], parent=street_grp)


def build_running_track(root, mats):
    track_grp = make_empty("RunningTrack", parent=root)
    waypoints_bl = [(x, -z) for (x, z) in THREE_LOOP_WAYPOINTS]
    pts = sample_catmull_rom_loop(waypoints_bl, subdivisions=10)

    bm = bmesh.new()
    # Tartan track bed (halfW = 0.23)
    build_ribbon_loop(bm, pts, -0.23, 0.23, 0.005, 0.017, mat_idx=0)
    # Concrete inner & outer raised track curbing
    build_ribbon_loop(bm, pts, -0.265, -0.23, 0.005, 0.021, mat_idx=1)
    build_ribbon_loop(bm, pts, 0.23, 0.265, 0.005, 0.021, mat_idx=1)
    # Crisp center lane divider stripe
    build_ribbon_loop(bm, pts, -0.014, 0.014, None, 0.019, mat_idx=2)

    finalize_bmesh_object("TartanRunningTrack", bm, [mats["tartan"], mats["curb"], mats["lane_paint"]], parent=track_grp)


def build_fountain_plaza(root, mats):
    """Architectural plaza & multi-tier fountain centerpiece inside the running loop."""
    plaza_grp = make_empty("PlazaCenterpiece", parent=root)
    cx, cy = 1.72, -1.72
    bm = bmesh.new()

    # Two-stepped octagonal/circular stone plaza terrace
    bm_add_cyl(bm, (cx, cy, 0.014), 0.96, 0.94, 0.020, segs=16, mat_idx=0)
    bm_add_cyl(bm, (cx, cy, 0.026), 0.72, 0.70, 0.018, segs=16, mat_idx=1)
    # Fountain outer stone coping rim
    bm_add_cyl(bm, (cx, cy, 0.055), 0.56, 0.54, 0.065, segs=16, mat_idx=0)
    # Dark basin floor + translucent blue water surface
    bm_add_cyl(bm, (cx, cy, 0.068), 0.46, 0.46, 0.02, segs=16, mat_idx=2)
    bm_add_cyl(bm, (cx, cy, 0.082), 0.46, 0.46, 0.01, segs=16, mat_idx=3)
    # Central sculptural pedestal & double fountain bowls
    bm_add_cyl(bm, (cx, cy, 0.16), 0.11, 0.075, 0.17, segs=10, mat_idx=0)
    bm_add_cyl(bm, (cx, cy, 0.24), 0.22, 0.18, 0.04, segs=12, mat_idx=0)
    bm_add_cyl(bm, (cx, cy, 0.265), 0.18, 0.18, 0.01, segs=12, mat_idx=3)
    bm_add_cyl(bm, (cx, cy, 0.34), 0.055, 0.035, 0.15, segs=8, mat_idx=0)
    bm_add_cyl(bm, (cx, cy, 0.42), 0.08, 0.02, 0.04, segs=10, mat_idx=3)

    # Low planter curbs framing the outer plaza quadrants
    for ang_deg in (45, 135, 225, 315):
        a = math.radians(ang_deg)
        px = cx + math.cos(a) * 0.88
        py = cy + math.sin(a) * 0.88
        bm_add_box(bm, (px, py, 0.045), (0.34, 0.14, 0.055), mat_idx=0, rot_z=a + math.pi * 0.5)
        bm_add_box(bm, (px, py, 0.075), (0.28, 0.09, 0.03), mat_idx=4, rot_z=a + math.pi * 0.5)

    finalize_bmesh_object(
        "FountainPlazaMesh",
        bm,
        [mats["curb"], mats["plaza_stone"], mats["asphalt"], mats["water"], mats["shrub_a"]],
        parent=plaza_grp,
    )


def build_building_archetype(name, w, d, floors, floor_h, wall_mat, mats, has_balconies=True, seed=1):
    """Builds a high-detail mid-rise building with recessed window bays, mullions, warm panes, and rooftop parapets."""
    bm = bmesh.new()
    # Material slots: 0=wall, 1=podium_dark, 2=mullion, 3=warm_glass, 4=cool_glass, 5=roof_deck, 6=timber
    rng = random.Random(seed)
    podium_h = floor_h * 1.15
    total_h = podium_h + (floors - 1) * floor_h

    # Ground podium core (recessed behind perimeter colonnade piers)
    bm_add_box(bm, (0, 0, podium_h * 0.5), (w * 0.88, d * 0.88, podium_h), mat_idx=1)
    # Warm ground lobby storefront glass
    bm_add_box(bm, (0, 0, podium_h * 0.46), (w * 0.90, d * 0.90, podium_h * 0.74), mat_idx=3)
    # Ground colonnade structural piers & cornice band
    pier_xs = [-w * 0.45, -w * 0.15, w * 0.15, w * 0.45]
    pier_ys = [-d * 0.45, d * 0.45]
    for px in pier_xs:
        for py in pier_ys:
            bm_add_box(bm, (px, py, podium_h * 0.5), (0.09, 0.09, podium_h), mat_idx=1)
    bm_add_box(bm, (0, 0, podium_h - 0.03), (w * 1.01, d * 1.01, 0.06), mat_idx=2)

    # Continuous full-height vertical corner & facade mullion fins (dramatically lower polycount & sharper silhouette)
    upper_h = (floors - 1) * floor_h
    upper_mid_z = podium_h + upper_h * 0.5

    # Corner masonry piers spanning full upper height
    for sx in (-1, 1):
        for sy in (-1, 1):
            bm_add_box(
                bm,
                (sx * (w * 0.455), sy * (d * 0.455), upper_mid_z),
                (w * 0.095, d * 0.095, upper_h),
                mat_idx=0,
            )

    # Continuous vertical facade mullions along X and Y facades
    cols_x = max(2, int(round(w / 0.32)))
    for ci in range(cols_x + 1):
        mx = -w * 0.38 + (w * 0.76) * (ci / cols_x)
        for sy in (-1, 1):
            bm_add_box(bm, (mx, sy * (d * 0.468), upper_mid_z), (0.028, 0.036, upper_h), mat_idx=2)
    cols_y = max(2, int(round(d / 0.32)))
    for ci in range(cols_y + 1):
        my = -d * 0.38 + (d * 0.76) * (ci / cols_y)
        for sx in (-1, 1):
            bm_add_box(bm, (sx * (w * 0.468), my, upper_mid_z), (0.036, 0.028, upper_h), mat_idx=2)

    # Upper floors: recessed glazing core + spandrel bands + horizontal transoms + balconies
    for f in range(1, floors):
        z_base = podium_h + (f - 1) * floor_h
        z_mid = z_base + floor_h * 0.5

        # Spandrel band & horizontal mullion transom
        bm_add_box(bm, (0, 0, z_base + 0.045), (w * 0.99, d * 0.99, 0.09), mat_idx=0)
        bm_add_box(bm, (0, 0, z_mid + floor_h * 0.16), (w * 0.95, d * 0.95, 0.024), mat_idx=2)

        # Recessed glass facade (inset 0.04m inside outer piers)
        glass_mat_idx = 3 if rng.random() > 0.35 else 4
        bm_add_box(bm, (0, 0, z_mid), (w * 0.90, d * 0.90, floor_h * 0.80), mat_idx=glass_mat_idx)

        # Cantilevered balcony accents on alternating floors
        if has_balconies and f % 2 == 1:
            bx = (w * 0.20) * (1 if (f // 2) % 2 == 0 else -1)
            by = -d * 0.54
            bm_add_box(bm, (bx, by, z_base + 0.03), (w * 0.36, 0.14, 0.035), mat_idx=6)
            bm_add_box(bm, (bx, by - 0.06, z_base + 0.115), (w * 0.35, 0.015, 0.02), mat_idx=2)
            for px in (bx - w * 0.16, bx + w * 0.16):
                bm_add_box(bm, (px, by - 0.06, z_base + 0.075), (0.018, 0.018, 0.08), mat_idx=2)

    # Rooftop assembly: deck, raised parapet walls with metal coping cap, mechanical penthouse & HVAC louvers
    bm_add_box(bm, (0, 0, total_h + 0.025), (w * 1.01, d * 1.01, 0.05), mat_idx=5)
    par_h = 0.085
    bm_add_box(bm, (0, -d * 0.485, total_h + 0.05 + par_h * 0.5), (w * 1.01, 0.045, par_h), mat_idx=0)
    bm_add_box(bm, (0, d * 0.485, total_h + 0.05 + par_h * 0.5), (w * 1.01, 0.045, par_h), mat_idx=0)
    bm_add_box(bm, (-w * 0.485, 0, total_h + 0.05 + par_h * 0.5), (0.045, d * 0.93, par_h), mat_idx=0)
    bm_add_box(bm, (w * 0.485, 0, total_h + 0.05 + par_h * 0.5), (0.045, d * 0.93, par_h), mat_idx=0)
    # Dark coping cap rim
    bm_add_box(bm, (0, -d * 0.485, total_h + 0.05 + par_h + 0.01), (w * 1.02, 0.055, 0.02), mat_idx=2)
    bm_add_box(bm, (0, d * 0.485, total_h + 0.05 + par_h + 0.01), (w * 1.02, 0.055, 0.02), mat_idx=2)

    # Mechanical penthouse + rooftop skylight/solar panel
    bm_add_box(bm, (-w * 0.14, d * 0.12, total_h + 0.16), (w * 0.34, d * 0.32, 0.22), mat_idx=1)
    bm_add_box(bm, (-w * 0.14, d * 0.12, total_h + 0.28), (w * 0.36, d * 0.34, 0.025), mat_idx=2)
    bm_add_box(bm, (w * 0.20, -d * 0.12, total_h + 0.09), (w * 0.26, d * 0.24, 0.05), mat_idx=4)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    for m in [wall_mat, mats["podium_dark"], mats["mullion"], mats["warm_glass"], mats["cool_glass"], mats["roof_deck"], mats["timber"]]:
        mesh.materials.append(m)
    return mesh


def build_buildings(root, mats):
    b_grp = make_empty("BuildingsGroup", parent=root)

    # 3 distinct architectural mid-rise meshes shared cleanly across urban block footprints
    arch_limestone = build_building_archetype("BldgLimestone", 1.25, 0.96, floors=5, floor_h=0.24, wall_mat=mats["bldg_limestone"], mats=mats, has_balconies=True, seed=11)
    arch_brick = build_building_archetype("BldgTerracotta", 1.15, 0.92, floors=4, floor_h=0.25, wall_mat=mats["bldg_brick"], mats=mats, has_balconies=True, seed=22)
    arch_slate = build_building_archetype("BldgSlate", 1.38, 1.02, floors=6, floor_h=0.23, wall_mat=mats["bldg_slate"], mats=mats, has_balconies=False, seed=33)

    # Placements frame NW, W, N, NE, and SW blocks while keeping SE running loop & phone zone (4.2, -0.6) completely open!
    placements = [
        ("Bldg_SW_Corner", arch_limestone, (-2.15, -1.75, 0.01), 0.0, (1.05, 1.0, 1.05)),
        ("Bldg_SW_West", arch_brick, (-4.15, -1.95, 0.01), math.pi * 0.5, (1.10, 1.0, 0.95)),
        ("Bldg_SW_South", arch_slate, (-2.65, -3.95, 0.01), 0.0, (1.08, 1.05, 0.92)),
        ("Bldg_NW_West", arch_slate, (-4.42, 2.25, 0.01), math.pi * 0.5, (1.12, 0.92, 1.02)),
        ("Bldg_NW_North", arch_brick, (-2.55, 4.42, 0.01), math.pi, (1.25, 0.95, 1.0)),
        ("Bldg_NE_West", arch_limestone, (0.55, 2.45, 0.01), math.pi * 0.5, (1.15, 1.0, 1.0)),
        ("Bldg_NE_North", arch_slate, (2.35, 4.30, 0.01), math.pi, (1.20, 0.96, 1.08)),
        ("Bldg_NE_Corner", arch_brick, (4.35, 3.85, 0.01), -math.pi * 0.5, (1.0, 1.0, 0.90)),
    ]
    for name, mesh, loc, rot_z, sc in placements:
        obj = bpy.data.objects.new(name, mesh)
        obj.location = loc
        obj.rotation_euler = (0, 0, rot_z)
        obj.scale = sc
        obj.parent = b_grp
        bpy.context.collection.objects.link(obj)


def build_tree_archetypes(mats):
    """Creates 3 non-lollipop sculpted botanical tree/shrub mesh archetypes."""
    # 1. Sculpted Multi-Tier Urban Oak (forked trunk + 7 overlapping irregular foliage lobes)
    bm_oak = bmesh.new()
    # Root flare & main trunk
    bm_add_cyl(bm_oak, (0, 0, 0.14), 0.065, 0.042, 0.28, segs=7, mat_idx=0)
    # 3 spreading structural branches
    bm_add_cyl(bm_oak, (-0.06, 0.02, 0.34), 0.032, 0.018, 0.20, segs=6, mat_idx=0, rot_euler=(0.15, -0.45, 0))
    bm_add_cyl(bm_oak, (0.07, -0.03, 0.36), 0.030, 0.016, 0.22, segs=6, mat_idx=0, rot_euler=(-0.18, 0.42, 0))
    bm_add_cyl(bm_oak, (0.0, 0.06, 0.38), 0.028, 0.015, 0.20, segs=6, mat_idx=0, rot_euler=(-0.40, 0.05, 0))

    oak_clusters = [
        ((0.0, 0.0, 0.58), (0.24, 0.22, 0.16), 101, 1, 2),
        ((-0.17, 0.06, 0.47), (0.19, 0.17, 0.14), 102, 2, 1),
        ((0.18, -0.05, 0.49), (0.20, 0.18, 0.14), 103, 1, 1),
        ((0.04, 0.16, 0.46), (0.18, 0.17, 0.13), 104, 2, 1),
        ((-0.08, -0.15, 0.44), (0.17, 0.16, 0.13), 105, 1, 1),
        ((0.06, 0.04, 0.71), (0.16, 0.15, 0.12), 106, 2, 1),
        ((-0.11, -0.04, 0.65), (0.14, 0.14, 0.11), 107, 1, 1),
    ]
    for pos, rad, sd, midx, sub in oak_clusters:
        bm_add_perturbed_canopy(bm_oak, pos, rad, seed=sd, subdiv=sub, mat_idx=midx)

    bmesh.ops.recalc_face_normals(bm_oak, faces=bm_oak.faces)
    oak_mesh = bpy.data.meshes.new("TreeOak_Mesh")
    bm_oak.to_mesh(oak_mesh)
    bm_oak.free()
    for m in [mats["bark"], mats["foliage_a"], mats["foliage_b"]]:
        oak_mesh.materials.append(m)

    # 2. Tiered Sculpted Park Pine / Evergreen (4 flared asymmetrical bough tiers, NOT spheres!)
    bm_pine = bmesh.new()
    bm_add_cyl(bm_pine, (0, 0, 0.18), 0.052, 0.025, 0.36, segs=7, mat_idx=0)
    tiers = [
        (0.32, 0.24, 0.11, 201, 1, 2),
        (0.46, 0.20, 0.10, 202, 2, 1),
        (0.59, 0.15, 0.09, 203, 1, 1),
        (0.71, 0.10, 0.08, 204, 2, 1),
    ]
    for tz, r, h, sd, midx, sub in tiers:
        bm_add_perturbed_canopy(bm_pine, (0, 0, tz), (r, r * 0.94, h), seed=sd, subdiv=sub, mat_idx=midx)

    bmesh.ops.recalc_face_normals(bm_pine, faces=bm_pine.faces)
    pine_mesh = bpy.data.meshes.new("TreePine_Mesh")
    bm_pine.to_mesh(pine_mesh)
    bm_pine.free()
    for m in [mats["bark"], mats["foliage_pine_a"], mats["foliage_pine_b"]]:
        pine_mesh.materials.append(m)

    # 3. Multi-Clump Ornamental Park Shrub (low sculpted hedge clusters)
    bm_shrub = bmesh.new()
    for offset, rad, sd, midx in [
        ((0.0, 0.0, 0.075), (0.14, 0.12, 0.09), 301, 0),
        ((0.10, 0.05, 0.06), (0.10, 0.09, 0.07), 302, 1),
        ((-0.09, -0.04, 0.065), (0.11, 0.10, 0.075), 303, 0),
    ]:
        bm_add_perturbed_canopy(bm_shrub, offset, rad, seed=sd, subdiv=1, mat_idx=midx)

    bmesh.ops.recalc_face_normals(bm_shrub, faces=bm_shrub.faces)
    shrub_mesh = bpy.data.meshes.new("ParkShrub_Mesh")
    bm_shrub.to_mesh(shrub_mesh)
    bm_shrub.free()
    for m in [mats["shrub_a"], mats["foliage_b"]]:
        shrub_mesh.materials.append(m)

    return oak_mesh, pine_mesh, shrub_mesh


def build_foliage(root, mats):
    fol_grp = make_empty("FoliageGroup", parent=root)
    oak_mesh, pine_mesh, shrub_mesh = build_tree_archetypes(mats)

    # Trees positioned carefully around park perimeter, avenues, and outside rival polygon & phone area
    tree_specs = [
        ("TreeOak_01", oak_mesh, (-0.18, -0.20, 0.01), 0.3, 1.05),
        ("TreeOak_02", oak_mesh, (2.25, -0.10, 0.01), 1.4, 0.96),
        ("TreePine_01", pine_mesh, (3.78, -2.10, 0.01), 0.6, 1.12),
        ("TreeOak_03", oak_mesh, (3.65, -3.55, 0.01), 2.1, 1.08),
        ("TreePine_02", pine_mesh, (0.45, -3.72, 0.01), 1.1, 1.05),
        ("TreeOak_04", oak_mesh, (-0.15, -3.20, 0.01), 2.8, 0.95),
        ("TreeOak_05", oak_mesh, (0.98, -0.78, 0.01), 0.9, 0.84),
        ("TreePine_03", pine_mesh, (2.48, -2.52, 0.01), 1.8, 0.88),
        ("TreeOak_06", oak_mesh, (2.35, 1.45, 0.01), 0.5, 1.02),
        ("TreePine_04", pine_mesh, (4.30, 1.65, 0.01), 2.3, 0.95),
        ("TreeOak_07", oak_mesh, (-1.15, 4.05, 0.01), 1.7, 1.02),
        ("TreePine_05", pine_mesh, (-4.15, 0.95, 0.01), 0.2, 0.98),
        ("TreeOak_08", oak_mesh, (-1.35, -3.85, 0.01), 2.4, 1.02),
        ("TreePine_06", pine_mesh, (-3.65, -0.45, 0.01), 1.3, 0.96),
    ]
    for name, mesh, loc, rot_z, sc in tree_specs:
        obj = bpy.data.objects.new(name, mesh)
        obj.location = loc
        obj.rotation_euler = (0, 0, rot_z)
        obj.scale = (sc, sc, sc)
        obj.parent = fol_grp
        bpy.context.collection.objects.link(obj)

    shrub_specs = [
        (0.65, -0.58, 0.2, 1.0),
        (1.05, -2.55, 1.1, 0.92),
        (2.48, -0.95, 2.0, 1.05),
        (2.75, -2.65, 0.7, 0.95),
        (0.28, -2.65, 1.5, 0.88),
        (1.72, -3.95, 2.4, 1.10),
        (3.85, -2.95, 0.9, 1.0),
        (2.75, 2.10, 1.6, 1.08),
        (3.85, 2.55, 0.4, 0.95),
        (-1.25, 1.15, 2.2, 0.90),
        (-3.85, 3.90, 1.2, 1.05),
        (-1.35, -0.55, 0.8, 0.95),
    ]
    for idx, (sx, sy, rot_z, sc) in enumerate(shrub_specs):
        obj = bpy.data.objects.new(f"Shrub_{idx:02d}", shrub_mesh)
        obj.location = (sx, sy, 0.01)
        obj.rotation_euler = (0, 0, rot_z)
        obj.scale = (sc, sc, sc)
        obj.parent = fol_grp
        bpy.context.collection.objects.link(obj)


def build_furniture(root, mats):
    furn_grp = make_empty("FurnitureGroup", parent=root)

    # 1. Slatted timber & cast-iron park bench mesh
    bm_b = bmesh.new()
    # Cast-iron side frames & legs
    for sx in (-0.11, 0.11):
        bm_add_box(bm_b, (sx, 0, 0.032), (0.018, 0.09, 0.064), mat_idx=0)
        bm_add_box(bm_b, (sx, 0.038, 0.088), (0.018, 0.018, 0.09), mat_idx=0)
    # Timber seat slats (2 slats) & backrest slats (2 slats)
    bm_add_box(bm_b, (0, -0.022, 0.064), (0.28, 0.034, 0.014), mat_idx=1)
    bm_add_box(bm_b, (0, 0.018, 0.064), (0.28, 0.034, 0.014), mat_idx=1)
    bm_add_box(bm_b, (0, 0.036, 0.095), (0.28, 0.014, 0.022), mat_idx=1)
    bm_add_box(bm_b, (0, 0.036, 0.122), (0.28, 0.014, 0.022), mat_idx=1)
    bmesh.ops.recalc_face_normals(bm_b, faces=bm_b.faces)
    bench_mesh = bpy.data.meshes.new("ParkBench_Mesh")
    bm_b.to_mesh(bench_mesh)
    bm_b.free()
    bench_mesh.materials.append(mats["mullion"])
    bench_mesh.materials.append(mats["timber"])

    bench_locs = [
        (1.72, -0.68, math.pi),
        (1.72, -2.76, 0.0),
        (0.68, -1.72, -math.pi * 0.5),
        (2.76, -1.72, math.pi * 0.5),
        (3.55, -0.95, math.pi * 0.72),
        (0.25, -3.15, math.pi * 0.25),
    ]
    for idx, (bx, by, rot) in enumerate(bench_locs):
        obj = bpy.data.objects.new(f"ParkBench_{idx:02d}", bench_mesh)
        obj.location = (bx, by, 0.012)
        obj.rotation_euler = (0, 0, rot)
        obj.parent = furn_grp
        bpy.context.collection.objects.link(obj)

    # 2. Sleek modern cantilevered streetlamp mesh
    bm_l = bmesh.new()
    bm_add_cyl(bm_l, (0, 0, 0.03), 0.034, 0.024, 0.06, segs=8, mat_idx=0)  # Base collar
    bm_add_cyl(bm_l, (0, 0, 0.30), 0.020, 0.013, 0.52, segs=8, mat_idx=0)  # Tapered shaft
    bm_add_box(bm_l, (0.06, 0, 0.56), (0.14, 0.024, 0.022), mat_idx=0)      # Cantilever arm
    bm_add_box(bm_l, (0.12, 0, 0.548), (0.065, 0.042, 0.012), mat_idx=1)   # Warm LED diffuser
    bmesh.ops.recalc_face_normals(bm_l, faces=bm_l.faces)
    lamp_mesh = bpy.data.meshes.new("StreetLamp_Mesh")
    bm_l.to_mesh(lamp_mesh)
    bm_l.free()
    lamp_mesh.materials.append(mats["mullion"])
    lamp_mesh.materials.append(mats["lamp_glow"])

    lamp_locs = [
        (-0.22, -0.65, 0.0),
        (-0.22, -2.55, 0.0),
        (1.15, 0.20, -math.pi * 0.5),
        (2.85, -0.15, -math.pi * 0.7),
        (3.58, -2.55, math.pi),
        (1.45, -3.52, math.pi * 0.5),
        (-1.18, 1.25, math.pi),
        (-1.18, 3.35, math.pi),
        (0.55, 1.12, -math.pi * 0.5),
        (3.15, 1.12, -math.pi * 0.5),
    ]
    for idx, (lx, ly, rot) in enumerate(lamp_locs):
        obj = bpy.data.objects.new(f"StreetLamp_{idx:02d}", lamp_mesh)
        obj.location = (lx, ly, 0.01)
        obj.rotation_euler = (0, 0, rot)
        obj.parent = furn_grp
        bpy.context.collection.objects.link(obj)


def build_territory_park():
    clear_scene()

    mats = {
        "asphalt": make_mat("ParkAsphalt", "#1a2029", roughness=0.90, metallic=0.02),
        "sidewalk": make_mat("ParkSidewalk", "#363d49", roughness=0.86, metallic=0.02),
        "plaza_stone": make_mat("PlazaStone", "#4b5260", roughness=0.82, metallic=0.04),
        "curb": make_mat("ParkCurb", "#7a828f", roughness=0.78, metallic=0.04),
        "lawn": make_mat("ParkLawn", "#2d593e", roughness=0.92, metallic=0.0),
        "tartan": make_mat("TartanTrack", "#994238", roughness=0.76, metallic=0.02),
        "lane_paint": make_mat("LanePaint", "#e2dfd7", roughness=0.65, metallic=0.0),
        "water": make_mat("FountainWater", "#3a84a1", roughness=0.08, metallic=0.12),
        "bark": make_mat("TreeBark", "#4a3629", roughness=0.92, metallic=0.0),
        "foliage_a": make_mat("FoliageOakA", "#2f6b49", roughness=0.84, metallic=0.0),
        "foliage_b": make_mat("FoliageOakB", "#3f875c", roughness=0.82, metallic=0.0),
        "foliage_pine_a": make_mat("FoliagePineA", "#214b36", roughness=0.86, metallic=0.0),
        "foliage_pine_b": make_mat("FoliagePineB", "#2b5e43", roughness=0.84, metallic=0.0),
        "shrub_a": make_mat("ParkShrub", "#38754e", roughness=0.85, metallic=0.0),
        "bldg_limestone": make_mat("BldgLimestone", "#9c9487", roughness=0.84, metallic=0.02),
        "bldg_brick": make_mat("BldgTerracotta", "#7e4d42", roughness=0.86, metallic=0.02),
        "bldg_slate": make_mat("BldgSlate", "#535b68", roughness=0.82, metallic=0.05),
        "podium_dark": make_mat("BldgPodium", "#252b34", roughness=0.78, metallic=0.08),
        "mullion": make_mat("ArchMullion", "#1d222a", roughness=0.42, metallic=0.65),
        "warm_glass": make_mat("WarmWindowGlass", "#e8b66c", roughness=0.14, metallic=0.15, emission_hex="#f2be72", emission_strength=0.45),
        "cool_glass": make_mat("CoolWindowGlass", "#6b8ba4", roughness=0.12, metallic=0.25, emission_hex="#7ea6c4", emission_strength=0.12),
        "roof_deck": make_mat("RoofDeck", "#383e47", roughness=0.88, metallic=0.02),
        "timber": make_mat("ParkTimber", "#7c573c", roughness=0.78, metallic=0.0),
        "lamp_glow": make_mat("StreetLampGlow", "#fef3c7", roughness=0.25, metallic=0.0, emission_hex="#fde68a", emission_strength=1.4),
        "skirt": make_feathered_skirt_mat(),
    }

    root = make_empty("TerritoryParkRoot")
    build_ground_and_skirt(root, mats)
    build_street_grid(root, mats)
    build_running_track(root, mats)
    build_fountain_plaza(root, mats)
    build_buildings(root, mats)
    build_foliage(root, mats)
    build_furniture(root, mats)

    bpy.ops.export_scene.gltf(
        filepath=OUT_PATH,
        export_format="GLB",
        export_apply=True,
        export_materials="EXPORT",
    )
    size_kb = os.path.getsize(OUT_PATH) / 1024.0
    print(f"EXPORTED_TERRITORY_PARK: {OUT_PATH} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    build_territory_park()
