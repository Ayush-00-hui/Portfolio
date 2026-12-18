"""
Bakes a studio 1024x1024 Cycles Ambient Occlusion contact-shadow map
from public/models/builders_desk.glb onto public/assets/desk_contact_ao.png.
"""
import os
import bpy

import mathutils

GLB_PATH = r"c:\Users\AYUSH\Desktop\Portfolio\public\models\builders_desk.glb"
OUT_PNG = r"c:\Users\AYUSH\Desktop\Portfolio\public\assets\desk_contact_ao.png"

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=GLB_PATH)

# Remove flat tabletop planes/mats/legs themselves so AO only captures props resting atop z=0
remove_substrings = ("tabletop", "tablebronzetrim", "deskmat", "deskambient", "deskleg", "deskstrut", "deskrail", "desksled", "deskcross", "deskrear", "deskcable", "desklevel")
for obj in list(bpy.data.objects):
    n = obj.name.lower()
    if any(sub in n for sub in remove_substrings):
        bpy.data.objects.remove(obj, do_unlink=True)
    elif obj.type == "MESH" and obj.bound_box:
        zs = [(obj.matrix_world @ mathutils.Vector(c)).z for c in obj.bound_box]
        if max(zs) < -0.02:
            bpy.data.objects.remove(obj, do_unlink=True)

# Create AO bake receiver plane matching TableTop surface (4.12 x 2.18 at Z = 0.0005)
bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0.0, 0.0, 0.0005))
plane = bpy.context.active_object
plane.name = "AO_BakePlane"
plane.scale = (4.12, 2.18, 1.0)
bpy.ops.object.transform_apply(scale=True)

mat = bpy.data.materials.new("AO_BakeMat")
mat.use_nodes = True
nt = mat.node_tree
img = bpy.data.images.new("DeskContactAO", width=1024, height=1024, alpha=False)
tex_node = nt.nodes.new("ShaderNodeTexImage")
tex_node.image = img
nt.nodes.active = tex_node
plane.data.materials.append(mat)

scene = bpy.context.scene
if scene.world is None:
    scene.world = bpy.data.worlds.new("AOWorld")
scene.render.engine = "CYCLES"
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    scene.cycles.device = "GPU"
except Exception:
    scene.cycles.device = "CPU"

scene.cycles.samples = 48
scene.cycles.use_denoising = True
scene.world.light_settings.distance = 0.55

bpy.ops.object.select_all(action="DESELECT")
plane.select_set(True)
bpy.context.view_layer.objects.active = plane

bpy.ops.object.bake(type="AO", margin=4, use_selected_to_active=False)

img.filepath_raw = OUT_PNG
img.file_format = "PNG"
img.save()
print(f"Saved real Cycles Contact AO to {OUT_PNG}")
