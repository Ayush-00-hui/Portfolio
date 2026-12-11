import bpy
import os

OUT_PATH = r"c:\Users\AYUSH\Desktop\Portfolio\public\models\ulpin_building.glb"
os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, base_color, metallic=0.0, roughness=0.7, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = 0.0
    if alpha < 1.0:
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
        bsdf.inputs["Alpha"].default_value = alpha
    return mat


def add_bevel(obj, width=0.015, segments=2):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="Bevel")


def make_empty(name, loc=(0, 0, 0), parent=None):
    empty = bpy.data.objects.new(name, None)
    empty.location = loc
    bpy.context.collection.objects.link(empty)
    if parent:
        empty.parent = parent
    return empty


def make_box(name, size, loc, mat, parent=None, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=2)
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def build_ulpin_building():
    clear_scene()

    # Realistic matte architectural materials (zero emissive glow)
    concrete = make_mat("ArchConcrete", (0.54, 0.52, 0.49), metallic=0.02, roughness=0.90)
    core_concrete = make_mat("CoreConcrete", (0.42, 0.41, 0.39), metallic=0.02, roughness=0.92)
    column_steel = make_mat("ColumnSteel", (0.20, 0.22, 0.26), metallic=0.65, roughness=0.40)
    mullion = make_mat("MullionSteel", (0.14, 0.16, 0.20), metallic=0.72, roughness=0.36)
    glass = make_mat("ArchGlass", (0.45, 0.62, 0.74), metallic=0.05, roughness=0.06, alpha=0.22)
    timber_soffit = make_mat("TimberAccent", (0.46, 0.34, 0.22), metallic=0.0, roughness=0.78)

    floor_height = 0.95

    for f in range(4):
        floor_group = make_empty(f"Floor_{f}", loc=(0, 0, f * floor_height))

        # Primary concrete floor slab
        make_box(f"FloorSlab_{f}", (3.80, 2.80, 0.14), (0, 0, 0.0), concrete, parent=floor_group, bevel=0.015)

        # Cantilevered balcony deck (alternating left/right on upper floors)
        if f >= 1:
            bx = -1.10 if f % 2 == 1 else 1.10
            make_box(f"BalconySlab_{f}", (1.35, 0.48, 0.10), (bx, 1.54, -0.01), concrete, parent=floor_group, bevel=0.01)
            # Balcony handrail & posts
            make_box(f"BalconyRail_{f}", (1.32, 0.04, 0.04), (bx, 1.75, 0.34), mullion, parent=floor_group)
            for px in (-0.62, 0.0, 0.62):
                make_box(f"BalconyPost_{f}_{px:.2f}", (0.04, 0.04, 0.30), (bx + px, 1.75, 0.18), mullion, parent=floor_group)
            make_box(f"BalconyGlass_{f}", (1.30, 0.02, 0.26), (bx, 1.74, 0.18), glass, parent=floor_group)

        # Structural core / elevator & stair shaft
        make_box(f"CoreWall_{f}", (0.86, 0.72, 0.80), (0, -0.35, 0.47), core_concrete, parent=floor_group, bevel=0.008)

        # 6 Primary structural columns (clearly visible)
        for cx in (-1.74, 0.0, 1.74):
            for cy in (-1.24, 1.24):
                make_box(f"Column_{f}_{cx:.2f}_{cy:.2f}", (0.16, 0.16, 0.80), (cx, cy, 0.47), column_steel, parent=floor_group, bevel=0.008)

        # Curtain-wall mullions (front/back & sides)
        for mx in (-0.87, 0.87):
            for my in (-1.24, 1.24):
                make_box(f"MullionV_{f}_{mx:.2f}_{my:.2f}", (0.05, 0.06, 0.78), (mx, my, 0.46), mullion, parent=floor_group)
        for sx in (-1.74, 1.74):
            make_box(f"MullionSide_{f}_{sx:.2f}", (0.06, 0.05, 0.78), (sx, 0.0, 0.46), mullion, parent=floor_group)

        # Horizontal transom bars (front & back)
        for ty in (-1.24, 1.24):
            make_box(f"Transom_{f}_{ty:.2f}", (3.48, 0.04, 0.04), (0, ty, 0.68), mullion, parent=floor_group)

        # Clear architectural curtain-wall glass (slightly inset from columns/mullions)
        make_box(f"GlassWall_{f}", (3.44, 2.44, 0.76), (0, 0, 0.45), glass, parent=floor_group)

    # Roof assembly
    roof_group = make_empty("RoofGroup", loc=(0, 0, 4 * floor_height))
    make_box("RoofSlab", (3.92, 2.92, 0.16), (0, 0, 0.0), concrete, parent=roof_group, bevel=0.02)

    # Roof parapet walls
    make_box("ParapetNorth", (3.92, 0.12, 0.22), (0, -1.40, 0.18), concrete, parent=roof_group, bevel=0.01)
    make_box("ParapetSouth", (3.92, 0.12, 0.22), (0, 1.40, 0.18), concrete, parent=roof_group, bevel=0.01)
    make_box("ParapetWest", (0.12, 2.68, 0.22), (-1.90, 0, 0.18), concrete, parent=roof_group, bevel=0.01)
    make_box("ParapetEast", (0.12, 2.68, 0.22), (1.90, 0, 0.18), concrete, parent=roof_group, bevel=0.01)

    # Rooftop stair/mechanical bulkhead
    make_box("RoofBulkhead", (0.96, 0.80, 0.42), (0, -0.35, 0.29), core_concrete, parent=roof_group, bevel=0.015)

    # Architectural pergola over south terrace
    for px in (-1.25, 1.25):
        make_box(f"PergolaPost_{px:.2f}", (0.08, 0.08, 0.48), (px, 0.85, 0.30), mullion, parent=roof_group)
        make_box(f"PergolaPostRear_{px:.2f}", (0.08, 0.08, 0.48), (px, 0.15, 0.30), mullion, parent=roof_group)
        make_box(f"PergolaBeam_{px:.2f}", (0.08, 0.90, 0.08), (px, 0.50, 0.54), mullion, parent=roof_group)

    for lx in (-1.10, -0.55, 0.0, 0.55, 1.10):
        make_box(f"PergolaLouver_{lx:.2f}", (0.06, 0.86, 0.06), (lx, 0.50, 0.58), timber_soffit, parent=roof_group)

    bpy.ops.export_scene.gltf(
        filepath=OUT_PATH,
        export_format="GLB",
        export_apply=True,
        export_materials="EXPORT",
    )
    print("EXPORTED:", OUT_PATH)


if __name__ == "__main__":
    build_ulpin_building()
