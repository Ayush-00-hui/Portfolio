r"""
Procedural high-craft Minecraft-inspired Creeper GLB generator for Blender 5.3+.
Upgrades:
- True 1:1 square voxel-pixel UV mapping across Head, Torso, and Legs (no stretched texels).
- Rich 32x32 pixel-art mossy green textures with subtle pixel-cluster variation & soft corner AO.
- 3D recessed Creeper eye sockets & iconic frown mouth geometry + subtle 4mm voxel edge chamfers
  so directional sunlight and rim lights carve crisp depth without washing out during Charge glow.
- Preserves exact hierarchy & material names required by CreeperHero.ts:
  CreeperRoot -> BodyPivot -> TorsoPivot -> HeadPivot, plus LegFLPivot/LegFRPivot/LegBLPivot/LegBRPivot;
  Materials: CreeperSkinMat, CreeperFaceMat, CreeperFootMat.

Run via Blender 5.3:
  "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python scripts/generate_creeper.py
"""

import os
import random
import bmesh
import bpy
from mathutils import Matrix

OUT_PATH = r"c:\Users\AYUSH\Desktop\Portfolio\public\models\creeper.glb"
os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_to_linear(c):
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear_rgba(hex_str, alpha=1.0, darken=1.0):
    hex_str = hex_str.lstrip("#")
    r = srgb_to_linear((int(hex_str[0:2], 16) / 255.0) * darken)
    g = srgb_to_linear((int(hex_str[2:4], 16) / 255.0) * darken)
    b = srgb_to_linear((int(hex_str[4:6], 16) / 255.0) * darken)
    return (r, g, b, alpha)


CREEPER_PALETTE = [
    "#3E9232",
    "#4BA83D",
    "#5AC24A",
    "#68D056",
    "#37802B",
    "#78DB66",
    "#449B37",
    "#2F6E24",
    "#85E372",
    "#52B743",
]


def create_pixel_image(name, width, height, pixel_fn):
    img = bpy.data.images.new(name=name, width=width, height=height, alpha=True)
    pixels = [0.0] * (width * height * 4)
    for y in range(height):
        for x in range(width):
            rgba = pixel_fn(x, y, width, height)
            idx = (y * width + x) * 4
            pixels[idx] = rgba[0]
            pixels[idx + 1] = rgba[1]
            pixels[idx + 2] = rgba[2]
            pixels[idx + 3] = rgba[3]
    img.pixels.foreach_set(pixels)
    img.pack()
    return img


def make_pixel_material(name, image, roughness=0.76):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.0

    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image
    tex.interpolation = "Closest"

    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def build_textures():
    rng = random.Random(4207)

    # 32x32 seamless mottled skin texture (each 2x2 is a primary voxel, with subtle 1px micro-texture)
    base_16 = [[rng.choice(CREEPER_PALETTE) for _ in range(16)] for _ in range(16)]
    for _ in range(22):
        cx, cy = rng.randint(0, 14), rng.randint(0, 14)
        col = rng.choice(["#78DB66", "#2F6E24", "#5AC24A", "#85E372"])
        base_16[cy][cx] = col
        if rng.random() > 0.35:
            base_16[cy][(cx + 1) % 16] = col
        if rng.random() > 0.55:
            base_16[(cy + 1) % 16][cx] = col

    def skin_pixel(x, y, w, h):
        col = base_16[(y // 2) % 16][(x // 2) % 16]
        # Subtle micro-pixel shading inside each voxel for crisp tactile pixel craft
        sub = 0.95 if ((x % 2 == 0) ^ (y % 2 == 0)) else 1.02
        return hex_to_linear_rgba(col, darken=min(1.0, sub))

    skin_img = create_pixel_image("CreeperSkin", 32, 32, skin_pixel)

    # Classic 8x8 Creeper face (Blender y=0 bottom, y=7 top) mapped onto 32x32 (4x4 per voxel)
    face_pattern = [
        "GGGGGGGG",  # y=0 chin
        "GGDGGDGG",  # y=1 mouth bottom legs
        "GGDDDDGG",  # y=2 mouth middle
        "GGGDDGGG",  # y=3 nose bridge
        "GGGGGGGG",  # y=4 cheek
        "GDDGGDDG",  # y=5 eyes lower
        "GDDGGDDG",  # y=6 eyes upper
        "GGGGGGGG",  # y=7 forehead
    ]

    def face_pixel(x, y, w, h):
        px = x // 4
        py = y // 4
        ch = face_pattern[py][px]
        if ch == "D":
            # Rich layered charcoal-emerald depth inside eyes/mouth
            is_inner = (x % 4 in (1, 2)) and (y % 4 in (1, 2))
            return hex_to_linear_rgba("#090E09" if is_inner else "#121B11")
        # Subtle 1-pixel AO border adjacent to recessed eyes/mouth
        adj_dark = False
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nx, ny = px + dx, py + dy
            if 0 <= nx < 8 and 0 <= ny < 8 and face_pattern[ny][nx] == "D":
                adj_dark = True
        col = base_16[(y // 2) % 16][(x // 2) % 16]
        darken = 0.80 if adj_dark else (0.95 if ((x % 2 == 0) ^ (y % 2 == 0)) else 1.0)
        return hex_to_linear_rgba(col, darken=darken)

    face_img = create_pixel_image("CreeperFace", 32, 32, face_pixel)

    # Foot texture (32x32): authentic Creeper dark-mossy alternating toe pads at very bottom
    def foot_pixel(x, y, w, h):
        px = x // 4
        py = y // 4
        if py == 0 and (px % 2 == 0):
            return hex_to_linear_rgba("#1A2719")
        if py == 1 and (px % 2 == 1):
            return hex_to_linear_rgba("#233621")
        col = base_16[(y // 2) % 16][(x // 2) % 16]
        darken = 0.88 if py <= 1 else (0.95 if ((x % 2 == 0) ^ (y % 2 == 0)) else 1.0)
        return hex_to_linear_rgba(col, darken=darken)

    foot_img = create_pixel_image("CreeperFoot", 32, 32, foot_pixel)

    return (
        make_pixel_material("CreeperSkinMat", skin_img, roughness=0.76),
        make_pixel_material("CreeperFaceMat", face_img, roughness=0.72),
        make_pixel_material("CreeperFootMat", foot_img, roughness=0.80),
    )


def assign_box_uvs_proportional(bm, uv_layer, tile_unit=0.50):
    """Maps every face cleanly with exact 1:1 square texels (no stretched rectangles)."""
    bm.normal_update()
    for face in bm.faces:
        n = face.normal
        if abs(n.z) > 0.85:
            u_axis = (1, 0, 0)
            v_axis = (0, 1, 0)
        elif abs(n.y) > 0.85:
            u_axis = (1, 0, 0) if n.y < 0 else (-1, 0, 0)
            v_axis = (0, 0, 1)
        else:
            u_axis = (0, 1, 0) if n.x > 0 else (0, -1, 0)
            v_axis = (0, 0, 1)

        us = [l.vert.co.x * u_axis[0] + l.vert.co.y * u_axis[1] + l.vert.co.z * u_axis[2] for l in face.loops]
        vs = [l.vert.co.x * v_axis[0] + l.vert.co.y * v_axis[1] + l.vert.co.z * v_axis[2] for l in face.loops]
        min_u, min_v = min(us), min(vs)
        for idx, loop in enumerate(face.loops):
            loop[uv_layer].uv = ((us[idx] - min_u) / tile_unit, (vs[idx] - min_v) / tile_unit)


def create_voxel_box(name, size, loc, mat_skin, bevel_width=0.004, parent=None):
    sx, sy, sz = size
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((sx, sy, sz, 1.0)))

    uv_layer = bm.loops.layers.uv.new("UVMap")
    assign_box_uvs_proportional(bm, uv_layer, tile_unit=0.50)

    if bevel_width > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel_width, segments=1, affect="EDGES", clamp_overlap=True)
        # Re-project clean square UVs after chamfer
        assign_box_uvs_proportional(bm, uv_layer, tile_unit=0.50)

    for f in bm.faces:
        f.material_index = 0
        f.smooth = False

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.data.materials.append(mat_skin)
    bpy.context.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def create_creeper_head(name, size, loc, mat_skin, mat_face, parent=None):
    """
    Creates the 8x8x8 Creeper head with 3D recessed eye sockets & frown mouth
    on the -Y front face so sunlight casts genuine socket shadows.
    """
    s = size
    px = s / 8.0  # 0.0625m per pixel
    recess = 0.018

    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    # Main head cube
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((s, s, s, 1.0)))
    bm.normal_update()

    # Replace front (-Y) face with recessed 8x8 voxel grid for eyes & mouth
    front_faces = [f for f in bm.faces if f.normal.y < -0.9]
    bmesh.ops.delete(bm, geom=front_faces, context="FACES")

    face_pattern = [
        "GGGGGGGG",  # row 0 bottom
        "GGDGGDGG",  # row 1
        "GGDDDDGG",  # row 2
        "GGGDDGGG",  # row 3
        "GGGGGGGG",  # row 4
        "GDDGGDDG",  # row 5 eyes
        "GDDGGDDG",  # row 6 eyes
        "GGGGGGGG",  # row 7 top
    ]

    half = s * 0.5
    front_y = -half
    in_y = -half + recess

    def make_front_quad(x0, z0, x1, z1, y_pos, mat_idx, u0, v0, u1, v1):
        v_bl = bm.verts.new((x0, y_pos, z0))
        v_br = bm.verts.new((x1, y_pos, z0))
        v_tr = bm.verts.new((x1, y_pos, z1))
        v_tl = bm.verts.new((x0, y_pos, z1))
        f = bm.faces.new((v_bl, v_br, v_tr, v_tl))
        f.material_index = mat_idx
        f.smooth = False
        uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
        for idx, loop in enumerate(f.loops):
            loop[uv_layer].uv = uvs[idx]
        return f

    def make_wall_quad(p0, p1, p2, p3, u_val, v_val):
        f = bm.faces.new((bm.verts.new(p0), bm.verts.new(p1), bm.verts.new(p2), bm.verts.new(p3)))
        f.material_index = 1  # CreeperFaceMat dark socket pixel
        f.smooth = False
        for loop in f.loops:
            loop[uv_layer].uv = (u_val, v_val)

    for py in range(8):
        for px_i in range(8):
            ch = face_pattern[py][px_i]
            x0 = -half + px_i * px
            x1 = x0 + px
            z0 = -half + py * px
            z1 = z0 + px
            u0, u1 = px_i / 8.0, (px_i + 1) / 8.0
            v0, v1 = py / 8.0, (py + 1) / 8.0

            if ch == "G":
                make_front_quad(x0, z0, x1, z1, front_y, 1, u0, v0, u1, v1)
            else:
                # Recessed dark eye/mouth floor
                make_front_quad(x0, z0, x1, z1, in_y, 1, u0, v0, u1, v1)
                uc = (u0 + u1) * 0.5
                vc = (v0 + v1) * 0.5
                # Add inner socket walls only where adjacent cell is Green ('G')
                if px_i == 0 or face_pattern[py][px_i - 1] == "G":
                    make_wall_quad((x0, front_y, z0), (x0, in_y, z0), (x0, in_y, z1), (x0, front_y, z1), uc, vc)
                if px_i == 7 or face_pattern[py][px_i + 1] == "G":
                    make_wall_quad((x1, in_y, z0), (x1, front_y, z0), (x1, front_y, z1), (x1, in_y, z1), uc, vc)
                if py == 0 or face_pattern[py - 1][px_i] == "G":
                    make_wall_quad((x0, front_y, z0), (x1, front_y, z0), (x1, in_y, z0), (x0, in_y, z0), uc, vc)
                if py == 7 or face_pattern[py + 1][px_i] == "G":
                    make_wall_quad((x0, in_y, z1), (x1, in_y, z1), (x1, front_y, z1), (x0, front_y, z1), uc, vc)

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.normal_update()

    # Map clean 0..1 square UVs onto non-front faces (sides/top/back/bottom)
    for f in bm.faces:
        if f.material_index == 0:
            n = f.normal
            if abs(n.z) > 0.85:
                ua, va = (1, 0, 0), (0, 1, 0)
            elif abs(n.y) > 0.85:
                ua, va = (-1, 0, 0), (0, 0, 1)
            else:
                ua, va = ((0, 1, 0) if n.x > 0 else (0, -1, 0)), (0, 0, 1)
            us = [l.vert.co.x * ua[0] + l.vert.co.y * ua[1] + l.vert.co.z * ua[2] for l in f.loops]
            vs = [l.vert.co.x * va[0] + l.vert.co.y * va[1] + l.vert.co.z * va[2] for l in f.loops]
            mu, mv = min(us), min(vs)
            for idx, loop in enumerate(f.loops):
                loop[uv_layer].uv = ((us[idx] - mu) / s, (vs[idx] - mv) / s)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.data.materials.append(mat_skin)
    obj.data.materials.append(mat_face)
    bpy.context.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def build_creeper():
    clear_scene()
    mat_skin, mat_face, mat_foot = build_textures()

    leg_h = 0.375
    torso_h = 0.75
    head_s = 0.50

    root = bpy.data.objects.new("CreeperRoot", None)
    bpy.context.collection.objects.link(root)

    body_pivot = bpy.data.objects.new("BodyPivot", None)
    body_pivot.location = (0, 0, leg_h)
    body_pivot.parent = root
    bpy.context.collection.objects.link(body_pivot)

    torso_pivot = bpy.data.objects.new("TorsoPivot", None)
    torso_pivot.location = (0, 0, 0)
    torso_pivot.parent = body_pivot
    bpy.context.collection.objects.link(torso_pivot)

    create_voxel_box(
        "Torso",
        (0.50, 0.25, torso_h),
        (0, 0, torso_h * 0.5),
        mat_skin,
        bevel_width=0.005,
        parent=torso_pivot,
    )

    head_pivot = bpy.data.objects.new("HeadPivot", None)
    head_pivot.location = (0, 0, torso_h)
    head_pivot.parent = torso_pivot
    bpy.context.collection.objects.link(head_pivot)

    create_creeper_head(
        "Head",
        head_s,
        (0, 0, head_s * 0.5),
        mat_skin,
        mat_face,
        parent=head_pivot,
    )

    leg_specs = [
        ("LegFLPivot", (-0.125, -0.25, leg_h)),
        ("LegFRPivot", (0.125, -0.25, leg_h)),
        ("LegBLPivot", (-0.125, 0.25, leg_h)),
        ("LegBRPivot", (0.125, 0.25, leg_h)),
    ]

    for piv_name, loc in leg_specs:
        leg_piv = bpy.data.objects.new(piv_name, None)
        leg_piv.location = loc
        leg_piv.parent = root
        bpy.context.collection.objects.link(leg_piv)

        create_voxel_box(
            piv_name.replace("Pivot", ""),
            (0.25, 0.25, leg_h),
            (0, 0, -leg_h * 0.5),
            mat_foot,
            bevel_width=0.005,
            parent=leg_piv,
        )

    bpy.ops.export_scene.gltf(
        filepath=OUT_PATH,
        export_format="GLB",
        export_apply=True,
        export_materials="EXPORT",
    )
    size_kb = os.path.getsize(OUT_PATH) / 1024.0
    print(f"EXPORTED CREEPER: {OUT_PATH} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    build_creeper()
