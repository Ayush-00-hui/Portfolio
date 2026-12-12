"""
Procedural Minecraft-inspired Creeper GLB generator for Blender 5.3+.
Generates pixel-art mottled green textures, recognizable Creeper-inspired face,
and a cleanly rigged hierarchy (CreeperRoot, BodyPivot, TorsoPivot, HeadPivot,
LegFLPivot, LegFRPivot, LegBLPivot, LegBRPivot) exported to public/models/creeper.glb.
"""

import math
import os
import random
import bmesh
import bpy

OUT_PATH = r"c:\Users\AYUSH\Desktop\Portfolio\public\models\creeper.glb"
os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_to_linear(c):
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear_rgba(hex_str, alpha=1.0):
    hex_str = hex_str.lstrip("#")
    r = srgb_to_linear(int(hex_str[0:2], 16) / 255.0)
    g = srgb_to_linear(int(hex_str[2:4], 16) / 255.0)
    b = srgb_to_linear(int(hex_str[4:6], 16) / 255.0)
    return (r, g, b, alpha)


CREEPER_PALETTE = [
    "#3E9131",
    "#4CA83D",
    "#5CC44B",
    "#6AD358",
    "#357D29",
    "#7BE068",
    "#439A36",
    "#2E6B23",
    "#8AE877",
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


def make_pixel_material(name, image, roughness=0.78):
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

    # 1. Mottled Creeper body skin (16x16 crisp pixel grid)
    skin_grid = [[rng.choice(CREEPER_PALETTE) for _ in range(16)] for _ in range(16)]
    # Add a few brighter/darker clusters for organic voxel texture
    for _ in range(18):
        cx, cy = rng.randint(0, 14), rng.randint(0, 14)
        col = rng.choice(["#7BE068", "#2E6B23", "#5CC44B"])
        skin_grid[cy][cx] = col
        if rng.random() > 0.4:
            skin_grid[cy][cx + 1] = col

    skin_img = create_pixel_image(
        "CreeperSkin",
        16,
        16,
        lambda x, y, w, h: hex_to_linear_rgba(skin_grid[y][x]),
    )

    # 2. Classic Creeper-inspired 8x8 face (scaled to 16x16 for crispness, or 8x8)
    # Note: Blender image y=0 is bottom, y=7 is top!
    face_pattern = [
        # y=0 (bottom)
        "GGGGGGGG",
        # y=1 (mouth bottom legs)
        "GGDGGDGG",
        # y=2 (mouth sides + center)
        "GGDDDDGG",
        # y=3 (nose/mouth bridge)
        "GGGDDGGG",
        # y=4 (cheek)
        "GGGGGGGG",
        # y=5 (eyes lower row)
        "GDDGGDDG",
        # y=6 (eyes upper row)
        "GDDGGDDG",
        # y=7 (forehead)
        "GGGGGGGG",
    ]
    dark_col = "#101610"
    dark_eye = "#0B100B"

    def face_pixel(x, y, w, h):
        # 16x16 where each 2x2 is 1 creeper pixel, with subtle shade variation
        px = x // 2
        py = y // 2
        ch = face_pattern[py][px]
        if ch == "D":
            return hex_to_linear_rgba(dark_eye if (py >= 5 and (x + y) % 2 == 0) else dark_col)
        return hex_to_linear_rgba(skin_grid[y][x])

    face_img = create_pixel_image("CreeperFace", 16, 16, face_pixel)

    # 3. Foot texture with darker mossy claw pixels at bottom (y < 4)
    def foot_pixel(x, y, w, h):
        if y < 3 and (x // 2) % 2 == 0:
            return hex_to_linear_rgba("#1A2619")
        if y < 4 and rng.random() < 0.35:
            return hex_to_linear_rgba("#233821")
        return hex_to_linear_rgba(skin_grid[y][x])

    foot_img = create_pixel_image("CreeperFoot", 16, 16, foot_pixel)

    return (
        make_pixel_material("CreeperSkinMat", skin_img, roughness=0.76),
        make_pixel_material("CreeperFaceMat", face_img, roughness=0.72),
        make_pixel_material("CreeperFootMat", foot_img, roughness=0.82),
    )


def create_uv_box(name, size, loc, mat_skin, mat_front=None, parent=None):
    """Create a box with clean per-face 0..1 UVs. Front face (-Y in Blender -> +Z in glTF) gets mat_front if provided."""
    sx, sy, sz = size
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)

    for v in bm.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz

    uv_layer = bm.loops.layers.uv.new("UVMap")
    bm.normal_update()
    bm.faces.ensure_lookup_table()

    for face in bm.faces:
        # Assign material index: 1 for front (-Y in Blender, which becomes +Z forward in Three.js)
        is_front = face.normal.y < -0.9
        face.material_index = 1 if (mat_front is not None and is_front) else 0
        # Map each quad's 4 loops to full 0..1 UV square
        uv_coords = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
        # Align UVs consistently upright
        # Find local right and up axes for this face
        n = face.normal
        if abs(n.z) > 0.9:
            u_axis = (1, 0, 0)
            v_axis = (0, 1, 0)
        elif abs(n.y) > 0.9:
            u_axis = (1, 0, 0) if n.y < 0 else (-1, 0, 0)
            v_axis = (0, 0, 1)
        else:
            u_axis = (0, 1, 0) if n.x > 0 else (0, -1, 0)
            v_axis = (0, 0, 1)

        us = [l.vert.co.x * u_axis[0] + l.vert.co.y * u_axis[1] + l.vert.co.z * u_axis[2] for l in face.loops]
        vs = [l.vert.co.x * v_axis[0] + l.vert.co.y * v_axis[1] + l.vert.co.z * v_axis[2] for l in face.loops]
        min_u, max_u = min(us), max(us)
        min_v, max_v = min(vs), max(vs)
        du = max(max_u - min_u, 1e-5)
        dv = max(max_v - min_v, 1e-5)
        for idx, loop in enumerate(face.loops):
            loop[uv_layer].uv = ((us[idx] - min_u) / du, (vs[idx] - min_v) / dv)

    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.data.materials.append(mat_skin)
    if mat_front is not None:
        obj.data.materials.append(mat_front)
    bpy.context.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def build_creeper():
    clear_scene()
    mat_skin, mat_face, mat_foot = build_textures()

    # Minecraft Creeper proportions (1 pixel = 0.0625m -> 1.625m total height)
    # Legs: 4x6x4 px = 0.25 x 0.375 x 0.25
    # Torso: 8x12x4 px = 0.50 x 0.75 x 0.25
    # Head: 8x8x8 px = 0.50 x 0.50 x 0.50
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

    create_uv_box(
        "Torso",
        (0.50, 0.25, torso_h),
        (0, 0, torso_h * 0.5),
        mat_skin,
        parent=torso_pivot,
    )

    head_pivot = bpy.data.objects.new("HeadPivot", None)
    head_pivot.location = (0, 0, torso_h)
    head_pivot.parent = torso_pivot
    bpy.context.collection.objects.link(head_pivot)

    create_uv_box(
        "Head",
        (head_s, head_s, head_s),
        (0, 0, head_s * 0.5),
        mat_skin,
        mat_front=mat_face,
        parent=head_pivot,
    )

    # 4 legs: Front-Left, Front-Right, Back-Left, Back-Right
    # In Blender: -Y is forward (+Z in glTF), +Y is back (-Z in glTF)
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

        create_uv_box(
            piv_name.replace("Pivot", ""),
            (0.25, 0.25, leg_h),
            (0, 0, -leg_h * 0.5),
            mat_foot,
            parent=leg_piv,
        )

    bpy.ops.export_scene.gltf(
        filepath=OUT_PATH,
        export_format="GLB",
        export_apply=True,
        export_materials="EXPORT",
    )
    print("EXPORTED CREEPER:", OUT_PATH)


if __name__ == "__main__":
    build_creeper()
