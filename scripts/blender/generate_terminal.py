"""
generate_terminal.py

Generates public/models/transmission_terminal.glb and public/assets/transmission_terminal.webp
using Blender 5.3 + RTX 5070 Cycles OptiX.

Interactive sub-objects preserved for FinalTransmissionScene.ts:
  - Term_RotaryDial       (rotates cleanly to active mode angle)
  - Term_Switch_0/1/2     (3 mechanical mode toggle levers)
  - Term_Btn_Mail/Copy/VCard/Return (4 tactile console keys)
  - Term_ScreenPlate      (facing planar UV quad for dynamic OLED CanvasTexture)
  - Term_EnvelopeBase / Term_EnvelopeFlap / Term_EnvelopeSeal (mechanical capsule)
  - Term_StatusLED        (restrained emerald status indicator)
"""

import math
import os
import subprocess
import bpy
import bmesh
from mathutils import Vector

ROOT = r"c:\Users\AYUSH\Desktop\Portfolio"
TEX_DIR = r"C:\Users\AYUSH\.gemini\antigravity\brain\d65f2f86-557a-4f8a-a9e5-22686bc855fa\scratch\term_tex"
WALNUT_DIR = r"C:\Users\AYUSH\.gemini\antigravity\brain\d65f2f86-557a-4f8a-a9e5-22686bc855fa\scratch\vault_tex"
SCRATCH_DIR = r"C:\Users\AYUSH\.gemini\antigravity\brain\d65f2f86-557a-4f8a-a9e5-22686bc855fa\scratch"

GLB_OUT = os.path.join(ROOT, "public", "models", "transmission_terminal.glb")
WEBP_OUT = os.path.join(ROOT, "public", "assets", "transmission_terminal.webp")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def shade_smooth(obj):
    if obj.type == "MESH":
        for p in obj.data.polygons:
            p.use_smooth = True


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


def apply_bevel(obj, width=0.014, segments=2):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="Bevel")


def make_mat(name, base_color=(0.5, 0.5, 0.5), metallic=0.0, roughness=0.45, tex_path=None, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if tex_path and os.path.exists(tex_path):
        img = bpy.data.images.load(tex_path, check_existing=True)
        img.colorspace_settings.name = "sRGB"
        t_node = nt.nodes.new("ShaderNodeTexImage")
        t_node.image = img
        nt.links.new(t_node.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def make_box(name, size, loc, mat, parent=None, rot=(0, 0, 0), bevel=0.012, segments=2):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        apply_bevel(obj, width=bevel, segments=segments)
    obj.data.materials.append(mat)
    box_uv(obj, 1.0)
    shade_smooth(obj)
    if parent:
        obj.parent = parent
    return obj


def make_cyl(name, radius, depth, loc, mat, parent=None, rot=(0, 0, 0), verts=36, bevel=0.008):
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


def make_uv_quad(name, w, h, loc, rot, mat, parent=None):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    hw, hh = w * 0.5, h * 0.5
    v0 = bm.verts.new((-hw, 0, -hh))
    v1 = bm.verts.new((hw, 0, -hh))
    v2 = bm.verts.new((hw, 0, hh))
    v3 = bm.verts.new((-hw, 0, hh))
    f = bm.faces.new((v0, v1, v2, v3))
    uv = bm.loops.layers.uv.new("UVMap")
    for lp, uv_co in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        lp[uv].uv = uv_co
    bm.to_mesh(mesh)
    bm.free()

    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def build_terminal():
    clear_scene()
    os.makedirs(os.path.dirname(GLB_OUT), exist_ok=True)
    os.makedirs(SCRATCH_DIR, exist_ok=True)

    basalt = make_mat("TermBasalt", (0.055, 0.06, 0.072), metallic=0.08, roughness=0.72)
    chassis = make_mat("TermChassis", (0.10, 0.11, 0.13), metallic=0.68, roughness=0.38, tex_path=os.path.join(TEX_DIR, "chassis_albedo.jpg"))
    gunmetal = make_mat("TermGunmetal", (0.16, 0.175, 0.205), metallic=0.86, roughness=0.30)
    silver = make_mat("TermSilver", (0.82, 0.84, 0.88), metallic=0.92, roughness=0.22)
    bronze = make_mat("TermBronze", (0.70, 0.54, 0.34), metallic=0.90, roughness=0.26)
    walnut = make_mat("TermWalnut", (0.14, 0.085, 0.055), metallic=0.0, roughness=0.46, tex_path=os.path.join(TEX_DIR, "walnut_fine.jpg"))
    screen_mat = make_mat("TermScreenMat", (0.02, 0.03, 0.028), metallic=0.05, roughness=0.14)
    deck_mat = make_mat("TermDeckFaceMat", (0.09, 0.10, 0.12), metallic=0.25, roughness=0.46, tex_path=os.path.join(TEX_DIR, "terminal_deck_albedo.png"))
    led_mat = make_mat("TermStatusLEDMat", (0.18, 0.72, 0.42), metallic=0.1, roughness=0.2, emission=(0.24, 0.82, 0.48), emission_strength=1.4)

    root = bpy.data.objects.new("FinalTransmissionTerminal", None)
    bpy.context.collection.objects.link(root)

    # 1. Architectural Exhibition Plinth & Dark Honed Basalt Deck + Crisp Brass Rim Line
    make_box("Term_PlinthBase", (2.86, 1.88, 0.08), (0.0, 0.0, 0.04), basalt, root, bevel=0.020, segments=4)
    make_box("Term_PlinthTrim", (2.80, 1.82, 0.018), (0.0, 0.0, 0.088), bronze, root, bevel=0.005, segments=2)
    make_box("Term_PlinthDeckTop", (2.74, 1.76, 0.024), (0.0, 0.0, 0.105), basalt, root, bevel=0.008, segments=3)

    # 2. Main Industrial Metal Instrument Housing
    housing = bpy.data.objects.new("Term_Housing", None)
    bpy.context.collection.objects.link(housing)
    housing.location = (-0.28, 0.06, 0.12)
    housing.parent = root

    # Main chassis + smoked walnut precision side cheeks (high-segment curved bevels)
    make_box("Term_MainBody", (1.68, 1.08, 0.92), (0, 0.12, 0.46), chassis, housing, bevel=0.042, segments=4)
    for sx in (-0.865, 0.865):
        make_box(f"Term_WalnutRail_{sx}", (0.068, 1.12, 0.94), (sx, 0.10, 0.46), walnut, housing, bevel=0.022, segments=4)

    # Top recessed ventilation louver fins (8 crisp milled ribs + beveled bezel)
    make_box("Term_TopTray", (1.38, 0.58, 0.04), (0, 0.24, 0.925), gunmetal, housing, bevel=0.010, segments=3)
    for vi in range(8):
        vy = 0.01 + vi * 0.066
        make_box(f"Term_Vent_{vi}", (1.24, 0.022, 0.032), (0, vy, 0.948), chassis, housing, bevel=0.005, segments=2)

    # Smooth 64-vert Machined Corner Antenna Port & Precision Whip Antenna
    make_cyl("Term_AntCollar", 0.068, 0.11, (-0.64, 0.50, 0.96), bronze, housing, verts=48, bevel=0.010)
    make_cyl("Term_AntMast", 0.022, 0.62, (-0.64, 0.50, 1.28), silver, housing, verts=40, bevel=0.005)
    make_cyl("Term_AntTip", 0.034, 0.058, (-0.64, 0.50, 1.59), bronze, housing, verts=40, bevel=0.010)

    # Angled Upper Display Head & Recessed Double-Bezel Instrument Frame
    make_box("Term_BezelFrame", (1.46, 0.13, 0.70), (0, -0.39, 0.60), gunmetal, housing, rot=(-0.10, 0, 0), bevel=0.026, segments=4)
    make_box("Term_InnerScreenRim", (1.30, 0.03, 0.56), (0, -0.448, 0.604), chassis, housing, rot=(-0.10, 0, 0), bevel=0.008, segments=3)
    make_uv_quad("Term_ScreenPlate", 1.24, 0.52, (0, -0.466, 0.606), (-0.10, 0, 0), screen_mat, housing)
    # Restrained emerald operational LED + silver collar bezel
    make_cyl("Term_StatusRing", 0.030, 0.018, (0.60, -0.456, 0.855), silver, housing, rot=(math.pi / 2 - 0.10, 0, 0), verts=32, bevel=0.004)
    make_cyl("Term_StatusLED", 0.020, 0.024, (0.60, -0.461, 0.855), led_mat, housing, rot=(math.pi / 2 - 0.10, 0, 0), verts=32, bevel=0.003)

    # 3. Sloped Front Mechanical Control Deck
    deck = bpy.data.objects.new("Term_ControlDeck", None)
    bpy.context.collection.objects.link(deck)
    deck.location = (0, -0.52, 0.17)
    deck.rotation_euler = (-0.98, 0, 0)
    deck.parent = housing

    # Sloped aluminum deck body + crisp 2048x1024 engraved label faceplate
    make_box("Term_DeckBody", (1.62, 0.11, 0.58), (0, 0.05, 0), gunmetal, deck, bevel=0.020, segments=4)
    make_uv_quad("Term_DeckPlate", 1.54, 0.52, (0, -0.006, 0), (0, 0, 0), deck_mat, deck)

    # Interactive: 3 High-Precision Toggle Switches (Left Bay)
    for si, sx in enumerate((-0.61, -0.45, -0.29)):
        make_cyl(f"Term_SwitchBushing_{si}", 0.032, 0.028, (sx, -0.015, -0.03), silver, deck, rot=(math.pi / 2, 0, 0), verts=32, bevel=0.006)
        sw = bpy.data.objects.new(f"Term_Switch_{si}", None)
        bpy.context.collection.objects.link(sw)
        sw.location = (sx, -0.02, -0.03)
        sw.parent = deck
        make_cyl(f"Term_SwitchStem_{si}", 0.014, 0.095, (0, -0.048, 0), silver, sw, rot=(math.pi / 2, 0, 0), verts=24, bevel=0.004)
        make_cyl(f"Term_SwitchCap_{si}", 0.026, 0.034, (0, -0.092, 0), bronze, sw, rot=(math.pi / 2, 0, 0), verts=32, bevel=0.008)

    # Interactive: Center Precision Knurled Rotary Mode Dial (64-vert + radial knurl ribs)
    dial_grp = bpy.data.objects.new("Term_RotaryDial", None)
    bpy.context.collection.objects.link(dial_grp)
    dial_grp.location = (0.02, -0.02, -0.02)
    dial_grp.parent = deck
    make_cyl("Term_DialCollar", 0.134, 0.026, (0, -0.01, 0), gunmetal, dial_grp, rot=(math.pi / 2, 0, 0), verts=64, bevel=0.006)
    make_cyl("Term_DialKnob", 0.100, 0.072, (0, -0.048, 0), bronze, dial_grp, rot=(math.pi / 2, 0, 0), verts=64, bevel=0.012)
    for ki in range(24):
        ang = (ki / 24.0) * math.tau
        make_box(
            f"Term_DialKnurl_{ki}",
            (0.009, 0.054, 0.012),
            (math.cos(ang) * 0.099, -0.048, math.sin(ang) * 0.099),
            bronze,
            dial_grp,
            rot=(0, -ang, 0),
            bevel=0.002,
            segments=1,
        )
    make_box("Term_DialPointer", (0.018, 0.022, 0.074), (0, -0.086, 0.044), silver, dial_grp, bevel=0.004, segments=2)

    # Interactive: 4 Tactile Machined Console Push-Buttons (smooth chamfered keys)
    btn_specs = [
        ("Term_Btn_Mail", 0.30, bronze),
        ("Term_Btn_Copy", 0.42, silver),
        ("Term_Btn_VCard", 0.54, silver),
        ("Term_Btn_Return", 0.66, gunmetal),
    ]
    for bname, bx, bmat in btn_specs:
        make_box(f"{bname}_Socket", (0.096, 0.022, 0.096), (bx, -0.010, -0.02), chassis, deck, bevel=0.006, segments=2)
        make_box(bname, (0.078, 0.050, 0.078), (bx, -0.032, -0.02), bmat, deck, bevel=0.014, segments=3)

    # 4. Signature Mechanical Message Capsule Cradle
    cradle = bpy.data.objects.new("Term_CapsuleCradle", None)
    bpy.context.collection.objects.link(cradle)
    cradle.location = (0.98, -0.10, 0.12)
    cradle.rotation_euler = (0, 0, -0.18)
    cradle.parent = root

    make_box("Term_CradleBase", (0.58, 0.68, 0.09), (0, 0, 0.045), gunmetal, cradle, bevel=0.016, segments=3)
    for cx in (-0.23, 0.23):
        make_box(f"Term_CradleRail_{cx}", (0.044, 0.56, 0.145), (cx, 0, 0.12), bronze, cradle, bevel=0.010, segments=3)

    cap = bpy.data.objects.new("Term_Capsule", None)
    bpy.context.collection.objects.link(cap)
    cap.location = (0, 0, 0.15)
    cap.parent = cradle

    make_box("Term_EnvelopeBase", (0.38, 0.26, 0.056), (0, 0, 0.028), silver, cap, bevel=0.012, segments=3)
    flap = bpy.data.objects.new("Term_EnvelopeFlap", None)
    bpy.context.collection.objects.link(flap)
    flap.location = (0, 0.115, 0.058)
    flap.parent = cap
    make_box("Term_EnvelopeFlapLeaf", (0.36, 0.16, 0.018), (0, -0.078, 0.01), bronze, flap, bevel=0.006, segments=2)
    make_cyl("Term_EnvelopeSeal", 0.040, 0.024, (0, -0.02, 0.068), bronze, cap, verts=36, bevel=0.006)

    return root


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


def setup_lights():
    world = bpy.data.worlds.new("TerminalWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.022, 0.024, 0.030, 1.0)
    bg.inputs["Strength"].default_value = 0.72

    def area(name, loc, target, energy, color, size):
        bpy.ops.object.light_add(type="AREA", location=loc)
        l = bpy.context.active_object
        l.name = name
        l.data.energy = energy
        l.data.color = color
        l.data.size = size
        d = Vector(target) - Vector(loc)
        l.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()

    area("WarmKey", (2.4, -3.2, 3.0), (0, 0, 0.55), 185.0, (1.0, 0.90, 0.76), 2.4)
    area("CoolFill", (-3.2, -2.2, 2.2), (0, 0, 0.55), 95.0, (0.76, 0.85, 0.98), 3.0)
    area("RimStrip", (0.2, 3.4, 2.4), (0, 0, 0.55), 135.0, (0.96, 0.82, 0.64), 2.2)


def export_glb(root_obj):
    bpy.ops.object.select_all(action="DESELECT")
    stack = [root_obj]
    while stack:
        o = stack.pop()
        o.select_set(True)
        stack.extend(o.children)

    bpy.ops.export_scene.gltf(
        filepath=GLB_OUT,
        export_format="GLB",
        use_selection=True,
        export_apply=False,  # preserve clean local pivot transforms on Dial/Switches/Buttons/Flap!
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_draco_mesh_compression_enable=False,
    )


def render_optix_preview():
    scene = bpy.context.scene
    bpy.ops.object.camera_add(location=(1.15, -4.15, 1.95))
    cam = bpy.context.active_object
    d = Vector((0.02, 0.0, 0.62)) - Vector(cam.location)
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = 42
    scene.camera = cam
    scene.render.resolution_x = 920
    scene.render.resolution_y = 660
    scene.render.film_transparent = True
    tmp_png = os.path.join(SCRATCH_DIR, "terminal_optix.png")
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = tmp_png
    bpy.ops.render.render(write_still=True)

    subprocess.run(
        [
            "python",
            "-c",
            (
                "from PIL import Image; "
                f"im = Image.open(r'{tmp_png}'); "
                f"im.save(r'{WEBP_OUT}', 'WEBP', quality=88, method=6)"
            ),
        ],
        check=True,
    )


def main():
    root = build_terminal()
    setup_cycles_optix(bpy.context.scene)
    setup_lights()
    export_glb(root)
    render_optix_preview()
    print(
        f"Terminal GLB: {os.path.getsize(GLB_OUT)//1024} KB | Portrait WebP: {os.path.getsize(WEBP_OUT)//1024} KB"
    )


if __name__ == "__main__":
    main()
