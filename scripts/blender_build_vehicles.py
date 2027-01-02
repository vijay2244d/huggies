"""
Showroom-Quality Reference-Accurate Vehicle Builder (Blender 5.3.1 headless):
  1. public/models/hyundai_i20.glb   (2024-2025 Facelift: 3.995m L x 1.775m W x 1.505m H)
  2. public/models/pulsar_ns200.glb  (2024-2025 USD-Fork: 2.017m L x 0.804m W x 1.075m H)

Fixes from visual render inspection:
  - Hyundai i20: recessed narrow wheel-arch liners so R16 diamond-cut twin-spoke alloys & red calipers
    are 100% visible! Crisp chamfered wedge hatchback greenhouse (NOT puffed jellybean), flush recessed
    grille/headlamps/DRLs, flush connected Z-taillights, grounded spoiler & shark fin.
  - Bajaj Pulsar NS200: sculpted tapered boomerang tank shrouds with vivid Electric Blue graphics,
    slanted sharp wolf-eye LED mask, curved front mudguard hugging the tire, sleeker streetfighter profile,
    both wheels seated squarely at z = 0.0.
  - Joins meshes by material so each GLB stays ~12-14 draw calls for fast FPS on 0.5 GB VRAM GPUs.
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix

ROOT = r"c:\Users\ELCOT\huggies"
OUT_DIR = os.path.join(ROOT, "public", "models")
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, base_color, metallic=0.0, roughness=0.5, clearcoat=0.0, emission=None, emission_strength=0.0):
    m = bpy.data.materials.new(name=name)
    if not m.node_tree:
        m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = clearcoat
        bsdf.inputs["Coat Roughness"].default_value = 0.05
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return m


def shade_smooth(obj):
    if obj.type != "MESH":
        return
    for poly in obj.data.polygons:
        poly.use_smooth = True


def add_obj(name, mesh, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = rot
    obj.scale = scale
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    shade_smooth(obj)
    return obj


def make_box(name, size, loc, mat, parent=None, bevel=0.0, rot=(0, 0, 0), segs=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((size[0], size[1], size[2], 1.0)))
    if bevel > 0.0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=segs, affect="EDGES", clamp_overlap=True)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return add_obj(name, mesh, mat, parent=parent, loc=loc, rot=rot)


def make_cyl(name, r1, r2, depth, segs, loc, rot, mat, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return add_obj(name, mesh, mat, parent=parent, loc=loc, rot=rot)


def make_torus(name, major_r, minor_r, seg_maj, seg_min, loc, rot, mat, parent=None, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(
        major_segments=seg_maj,
        minor_segments=seg_min,
        major_radius=major_r,
        minor_radius=minor_r,
        location=loc,
        rotation=rot,
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    shade_smooth(obj)
    return obj


def build_lofted(name, stations, mat, parent=None, bevel_offset=0.0, subsurf=0):
    """Build crisp automotive lofted volume using bevel (keeps edges sharp & sculpted, NOT puffy!)."""
    bm = bmesh.new()
    rings = []
    for (y, wb, zb, wm, zm, wt, zt) in stations:
        pts = [
            Vector((0.0, y, zb)),
            Vector((wb, y, zb + 0.01)),
            Vector((wm, y, zm)),
            Vector((wt, y, zt - 0.015)),
            Vector((0.0, y, zt)),
            Vector((-wt, y, zt - 0.015)),
            Vector((-wm, y, zm)),
            Vector((-wb, y, zb + 0.01)),
        ]
        rings.append([bm.verts.new(p) for p in pts])
    n = len(rings[0])
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(n):
            jn = (j + 1) % n
            bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel_offset > 0.0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel_offset, segments=2, affect="EDGES", clamp_overlap=True)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = add_obj(name, mesh, mat, parent=parent)
    if subsurf > 0:
        mod = obj.modifiers.new("Subsurf", "SUBSURF")
        mod.levels = subsurf
        mod.render_levels = subsurf
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
    shade_smooth(obj)
    return obj


def make_extruded_poly(name, pts_2d, thickness, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.008):
    """Extrude a sharp custom side-profile polygon in local (Y, Z) along X by `thickness`."""
    bm = bmesh.new()
    hx = thickness * 0.5
    front = [bm.verts.new(Vector((hx, y, z))) for (y, z) in pts_2d]
    back = [bm.verts.new(Vector((-hx, y, z))) for (y, z) in pts_2d]
    bm.faces.new(front)
    bm.faces.new(back[::-1])
    n = len(pts_2d)
    for i in range(n):
        ni = (i + 1) % n
        bm.faces.new((front[i], back[i], back[ni], front[ni]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel > 0.0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect="EDGES", clamp_overlap=True)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return add_obj(name, mesh, mat, parent=parent, loc=loc, rot=rot)


def join_by_material(root_name):
    bpy.context.view_layer.update()
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    if meshes:
        bpy.context.view_layer.objects.active = meshes[0]
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    for o in list(bpy.context.scene.objects):
        if o.type == "EMPTY":
            bpy.data.objects.remove(o, do_unlink=True)
    groups = {}
    for o in meshes:
        mname = o.data.materials[0].name if o.data.materials else "default"
        groups.setdefault(mname, []).append(o)
    root = bpy.data.objects.new(root_name, None)
    bpy.context.collection.objects.link(root)
    for mname, objs in groups.items():
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        merged = bpy.context.view_layer.objects.active
        merged.name = f"{root_name}_{mname}"
        merged.parent = root
        shade_smooth(merged)


# ====================================================================
# 1. HYUNDAI i20 (2024-2025 Facelift — Crisp Wedge Hatchback!)
#    3.995m L x 1.775m W x 1.505m H | WB = 2.580m
# ====================================================================
def build_hyundai_i20():
    clear_scene()
    root = bpy.data.objects.new("Hyundai_i20", None)
    bpy.context.collection.objects.link(root)

    paint_red = make_mat("PaintRed", (0.64, 0.042, 0.052), metallic=0.60, roughness=0.19, clearcoat=1.0)
    gloss_black = make_mat("GlossBlack", (0.024, 0.026, 0.030), metallic=0.20, roughness=0.12, clearcoat=1.0)
    matte_trim = make_mat("MatteTrim", (0.05, 0.052, 0.058), metallic=0.04, roughness=0.72)
    chrome = make_mat("Chrome", (0.88, 0.90, 0.92), metallic=1.0, roughness=0.10)
    glass_tint = make_mat("GlassTint", (0.04, 0.06, 0.085), metallic=0.42, roughness=0.04, clearcoat=1.0)
    tire_rubber = make_mat("Tire", (0.036, 0.038, 0.042), metallic=0.0, roughness=0.84)
    alloy = make_mat("Alloy", (0.80, 0.82, 0.85), metallic=0.96, roughness=0.18)
    disc = make_mat("Disc", (0.58, 0.60, 0.63), metallic=0.92, roughness=0.30)
    caliper = make_mat("Caliper", (0.82, 0.05, 0.04), metallic=0.3, roughness=0.28, clearcoat=0.85)
    drl = make_mat("DRL", (0.98, 0.99, 1.0), roughness=0.12, emission=(0.95, 0.98, 1.0), emission_strength=3.6)
    tail_led = make_mat("TailLED", (0.95, 0.045, 0.038), roughness=0.14, emission=(1.0, 0.06, 0.04), emission_strength=3.2)
    plate = make_mat("Plate", (0.93, 0.93, 0.91), roughness=0.32)

    # Crisp sculpted hatchback lower body (beveled automotive creases, NOT balloon!)
    body_stations = [
        (-1.98, 0.72, 0.24, 0.79, 0.48, 0.74, 0.66),  # sharp vertical front nose
        (-1.86, 0.80, 0.21, 0.85, 0.52, 0.79, 0.73),  # front bumper corner
        (-1.55, 0.81, 0.21, 0.875, 0.57, 0.81, 0.83), # front fender
        (-1.02, 0.81, 0.21, 0.875, 0.61, 0.81, 0.91), # cowl / A-pillar base
        (-0.30, 0.81, 0.21, 0.875, 0.63, 0.81, 0.94), # front door
        (0.52,  0.81, 0.22, 0.875, 0.65, 0.81, 0.96), # rear door
        (1.25,  0.80, 0.23, 0.875, 0.66, 0.80, 0.98), # rear haunch
        (1.72,  0.78, 0.25, 0.84, 0.64, 0.77, 0.96),  # rear quarter
        (1.94,  0.71, 0.29, 0.78, 0.61, 0.72, 0.91),  # tailgate flat face
    ]
    build_lofted("BodyShell", body_stations, paint_red, parent=root, bevel_offset=0.042, subsurf=0)

    # Crisp flat-shouldered wedge hatchback greenhouse (NO jellybean bulge!)
    cabin_stations = [
        (-0.98, 0.77, 0.89, 0.75, 0.93, 0.71, 0.96),  # windshield bottom
        (-0.38, 0.76, 0.91, 0.69, 1.24, 0.61, 1.445), # sleek raked windshield
        (0.28,  0.76, 0.93, 0.69, 1.27, 0.60, 1.48),  # flat coupe roof
        (1.06,  0.75, 0.95, 0.67, 1.25, 0.59, 1.45),  # rear header
        (1.48,  0.73, 0.95, 0.65, 1.20, 0.58, 1.38),  # rear spoiler lip
        (1.86,  0.70, 0.90, 0.64, 0.99, 0.58, 1.04),  # raked rear glass
    ]
    build_lofted("Greenhouse", cabin_stations, glass_tint, parent=root, bevel_offset=0.032, subsurf=0)

    # Two-tone Phantom Black floating roof cap sitting tightly on top of greenhouse
    roof_stations = [
        (-0.42, 0.62, 1.42, 0.61, 1.455, 0.57, 1.472),
        (0.28,  0.61, 1.455, 0.60, 1.485, 0.56, 1.502),
        (1.08,  0.60, 1.425, 0.59, 1.458, 0.55, 1.474),
        (1.50,  0.59, 1.365, 0.58, 1.398, 0.55, 1.412),
    ]
    build_lofted("RoofBlack", roof_stations, gloss_black, parent=root, bevel_offset=0.02, subsurf=0)

    # Flush integrated roof spoiler + grounded shark-fin antenna
    make_box("SpoilerTop", (1.16, 0.24, 0.038), (0, 1.46, 1.405), gloss_black, parent=root, bevel=0.012, rot=(0.14, 0, 0))
    for sx in (-0.56, 0.56):
        make_box(f"SpoilerWing_{sx:.2f}", (0.04, 0.25, 0.14), (sx, 1.50, 1.345), gloss_black, parent=root, bevel=0.008, rot=(0.30, 0, 0))
    make_box("SharkFin", (0.036, 0.14, 0.075), (0, 1.08, 1.488), gloss_black, parent=root, bevel=0.01, rot=(-0.22, 0, 0))

    # Crisp flush A/B/C pillars + chrome beltline + flyback quarter-glass trim + side sills + mirrors
    for sx in (-1, 1):
        # Black lower rocker skirt between wheel arches
        make_box(f"SideSill_{sx}", (0.06, 1.88, 0.065), (sx * 0.815, 0.0, 0.225), gloss_black, parent=root, bevel=0.012)
        # Flush chrome beltline
        make_box(f"ChromeBelt_{sx}", (0.02, 2.02, 0.022), (sx * 0.785, 0.25, 0.945), chrome, parent=root, bevel=0.004, rot=(0.028, 0, 0))
        # Flyback C-pillar chrome kick-up
        make_box(f"Flyback_{sx}", (0.022, 0.36, 0.024), (sx * 0.72, 1.36, 1.05), chrome, parent=root, bevel=0.004, rot=(0.56, -sx * 0.14, 0))
        # B-pillar flush trim
        make_box(f"BPillar_{sx}", (0.028, 0.10, 0.44), (sx * 0.69, 0.20, 1.19), gloss_black, parent=root, bevel=0.006, rot=(0, -sx * 0.22, 0))
        # Wing mirrors (dual-tone black with integrated blink strip)
        make_box(f"MirrorStem_{sx}", (0.12, 0.055, 0.038), (sx * 0.81, -0.58, 0.96), gloss_black, parent=root, bevel=0.008)
        make_box(f"MirrorCap_{sx}", (0.175, 0.115, 0.095), (sx * 0.92, -0.58, 0.995), gloss_black, parent=root, bevel=0.024)
        make_box(f"MirrorBlink_{sx}", (0.11, 0.02, 0.012), (sx * 0.94, -0.635, 0.995), drl, parent=root, bevel=0.003)
        # Flush body-color door handles
        for hy in (-0.10, 0.72):
            make_box(f"Handle_{sx}_{hy:.1f}", (0.025, 0.16, 0.032), (sx * 0.868, hy, 0.84), paint_red, parent=root, bevel=0.008)
        # Recessed black wheel-arch flare rings (thin trim framing tire arches — NEVER blocks rims!)
        for wy in (-1.29, 1.29):
            make_torus(f"ArchTrim_{sx}_{wy:.1f}", 0.34, 0.022, 22, 8, (sx * 0.835, wy, 0.32), (0, math.pi / 2, 0), matte_trim, parent=root, scale=(1.0, 1.0, 1.05))

    # Recessed sleek 2024 Parametric Jewel Grille + Lower Splitter + Corner Vents
    make_box("GrilleFrame", (1.20, 0.06, 0.27), (0, -1.965, 0.43), gloss_black, parent=root, bevel=0.018)
    for gx in (-0.38, -0.19, 0.0, 0.19, 0.38):
        for gz in (0.36, 0.43, 0.50):
            make_box(f"Jewel_{gx:.2f}_{gz:.2f}", (0.11, 0.02, 0.024), (gx, -1.992, gz), chrome, parent=root, bevel=0.004, rot=(0, 0.32 if gx >= 0 else -0.32, 0))
    make_box("FrontSplitter", (1.58, 0.16, 0.045), (0, -1.92, 0.215), matte_trim, parent=root, bevel=0.012)
    make_box("SplitterLip", (1.46, 0.03, 0.02), (0, -1.99, 0.22), caliper, parent=root, bevel=0.005)
    make_box("BadgeFront", (0.14, 0.02, 0.06), (0, -1.985, 0.62), chrome, parent=root, bevel=0.01)
    make_box("FrontPlate", (0.48, 0.018, 0.11), (0, -1.998, 0.39), plate, parent=root, bevel=0.004)
    make_box("RearPlate", (0.48, 0.018, 0.11), (0, 1.955, 0.55), plate, parent=root, bevel=0.004)

    # Flush Swept Multi-Projector LED Headlamps + Sharp LED DRL Eyebrows (recessed cleanly!)
    for side in (-1, 1):
        make_box(f"Headlamp_{side}", (0.34, 0.12, 0.082), (side * 0.60, -1.915, 0.655), gloss_black, parent=root, bevel=0.016, rot=(0.08, 0, side * 0.22))
        make_box(f"DRLTop_{side}", (0.29, 0.035, 0.018), (side * 0.60, -1.968, 0.678), drl, parent=root, bevel=0.004, rot=(0, 0, side * 0.22))
        make_box(f"DRLBot_{side}", (0.26, 0.035, 0.018), (side * 0.59, -1.972, 0.630), drl, parent=root, bevel=0.004, rot=(0, 0, side * 0.22))
        make_box(f"FrontVent_{side}", (0.16, 0.06, 0.16), (side * 0.68, -1.93, 0.365), gloss_black, parent=root, bevel=0.012, rot=(0, 0, side * 0.22))

    # Flush Connected Z-Shaped Rear LED Tail Lamps + Chrome Bridge + Diffuser + Dual Exhaust
    make_box("TailChromeBridge", (1.38, 0.025, 0.02), (0, 1.948, 0.855), chrome, parent=root, bevel=0.004)
    make_box("TailBarLED", (1.36, 0.032, 0.024), (0, 1.944, 0.822), tail_led, parent=root, bevel=0.006)
    for side in (-1, 1):
        make_box(f"TailHousing_{side}", (0.30, 0.06, 0.13), (side * 0.62, 1.922, 0.83), gloss_black, parent=root, bevel=0.012, rot=(0, 0, -side * 0.16))
        make_box(f"TailZTop_{side}", (0.26, 0.04, 0.026), (side * 0.62, 1.948, 0.875), tail_led, parent=root, bevel=0.005, rot=(0, 0, -side * 0.16))
        make_box(f"TailZDiag_{side}", (0.18, 0.04, 0.024), (side * 0.63, 1.948, 0.83), tail_led, parent=root, bevel=0.005, rot=(0, -side * 0.55, -side * 0.16))
        make_box(f"TailZBot_{side}", (0.26, 0.04, 0.026), (side * 0.61, 1.950, 0.785), tail_led, parent=root, bevel=0.005, rot=(0, 0, -side * 0.16))
        make_cyl(f"Exhaust_{side}", 0.036, 0.036, 0.12, 14, (0.48 + side * 0.048, 1.94, 0.255), (math.pi / 2, 0, 0), chrome, parent=root)
    make_box("RearDiffuser", (1.46, 0.12, 0.13), (0, 1.91, 0.285), matte_trim, parent=root, bevel=0.018)
    make_box("RearSkid", (1.08, 0.04, 0.038), (0, 1.96, 0.25), chrome, parent=root, bevel=0.008)

    # 4 FULLY VISIBLE R16 Diamond-Cut Dual-Tone Alloy Wheels (NO blocking cylinder over the spokes!)
    wheel_r = 0.228
    tire_tube = 0.088
    for idx, (wx, wy) in enumerate([(-0.80, -1.29), (0.80, -1.29), (-0.80, 1.29), (0.80, 1.29)]):
        side = -1 if wx < 0 else 1
        wg = bpy.data.objects.new(f"Wheel_{idx}", None)
        bpy.context.collection.objects.link(wg)
        wg.location = (wx, wy, wheel_r + tire_tube) # rests exactly at z = 0.0!
        wg.parent = root
        # Rubber tire ring
        make_torus(f"Tire_{idx}", wheel_r, tire_tube, 32, 16, (0, 0, 0), (0, math.pi / 2, 0), tire_rubber, parent=wg, scale=(1.0, 1.0, 1.18))
        # Narrow recessed inner dark barrel (leaves entire outer face open to show spokes & brake caliper!)
        make_cyl(f"Barrel_{idx}", wheel_r - 0.012, wheel_r - 0.012, 0.14, 24, (-side * 0.035, 0, 0), (0, math.pi / 2, 0), gloss_black, parent=wg)
        # Bright diamond-cut outer rim lip
        make_torus(f"RimLip_{idx}", wheel_r - 0.008, 0.014, 30, 10, (side * 0.088, 0, 0), (0, math.pi / 2, 0), alloy, parent=wg)
        # Center hub cap + chrome lugs
        make_cyl(f"Hub_{idx}", 0.056, 0.056, 0.036, 16, (side * 0.072, 0, 0), (0, math.pi / 2, 0), alloy, parent=wg)
        # 5 directional turbine twin-spokes sitting cleanly OUTSIDE the barrel!
        for s_i in range(5):
            ang = (s_i / 5.0) * math.pi * 2.0
            for off, tilt in [(-0.10, 0.16), (0.10, -0.06)]:
                a = ang + off
                cy = math.cos(a) * (wheel_r * 0.54)
                cz = math.sin(a) * (wheel_r * 0.54)
                make_box(f"Spoke_{idx}_{s_i}_{off:.2f}", (0.022, wheel_r * 0.88, 0.025), (side * 0.084, cy, cz), alloy, parent=wg, bevel=0.004, rot=(a + tilt, 0, 0))
        # Rotor brake disc + fiery-red performance caliper cleanly visible behind the spokes!
        make_cyl(f"Disc_{idx}", 0.148, 0.148, 0.018, 22, (side * 0.042, 0, 0), (0, math.pi / 2, 0), disc, parent=wg)
        make_box(f"Caliper_{idx}", (0.042, 0.068, 0.11), (side * 0.052, -0.102 if wy < 0 else 0.102, 0.045), caliper, parent=wg, bevel=0.01)

    join_by_material("Hyundai_i20")
    out_path = os.path.join(OUT_DIR, "hyundai_i20.glb")
    bpy.ops.export_scene.gltf(filepath=out_path, export_format="GLB", use_selection=False, export_yup=True, export_apply=True)
    print(f"EXPORTED {out_path} ({os.path.getsize(out_path) / 1024:.1f} KB)")


# ====================================================================
# 2. BAJAJ PULSAR NS200 (2024-2025 USD-Fork — Crisp Streetfighter!)
#    2.017m L x 0.804m W x 1.075m H | WB = 1.363m
# ====================================================================
def build_pulsar_ns200():
    clear_scene()
    root = bpy.data.objects.new("Pulsar_NS200", None)
    bpy.context.collection.objects.link(root)

    body_pewter = make_mat("PewterGrey", (0.19, 0.205, 0.23), metallic=0.72, roughness=0.22, clearcoat=1.0)
    pearl_white = make_mat("PearlWhite", (0.91, 0.92, 0.93), metallic=0.24, roughness=0.18, clearcoat=1.0)
    accent_blue = make_mat("ElectricBlue", (0.03, 0.42, 0.90), metallic=0.58, roughness=0.20, clearcoat=1.0)
    frame_steel = make_mat("PerimeterFrame", (0.09, 0.095, 0.105), metallic=0.70, roughness=0.34)
    engine_gunmetal = make_mat("Engine", (0.21, 0.22, 0.24), metallic=0.84, roughness=0.32)
    clutch_bronze = make_mat("ClutchBronze", (0.50, 0.40, 0.26), metallic=0.88, roughness=0.28)
    seat_leather = make_mat("Seat", (0.048, 0.048, 0.052), metallic=0.0, roughness=0.84)
    fork_gold = make_mat("ForkGold", (0.78, 0.57, 0.19), metallic=0.95, roughness=0.20)
    chrome = make_mat("Chrome", (0.88, 0.90, 0.92), metallic=1.0, roughness=0.10)
    tire_rubber = make_mat("Tire", (0.036, 0.038, 0.042), metallic=0.0, roughness=0.85)
    disc_steel = make_mat("Disc", (0.64, 0.66, 0.68), metallic=0.94, roughness=0.28)
    head_led = make_mat("HeadLED", (0.96, 0.98, 1.0), roughness=0.10, emission=(0.94, 0.98, 1.0), emission_strength=4.0)
    tail_red = make_mat("TailLED", (0.95, 0.05, 0.04), roughness=0.12, emission=(1.0, 0.06, 0.04), emission_strength=3.6)
    mono_red = make_mat("MonoRed", (0.84, 0.06, 0.05), metallic=0.45, roughness=0.26)

    # 17" Multi-spoke alloy wheels + radial tubeless tires (exact ground contact z = 0.0!)
    wheel_r, tire_t = 0.232, 0.068 # outer R = 0.300m exactly!
    for idx, (wy, tire_w) in enumerate([(-0.681, 0.095), (0.681, 0.135)]):
        wg = bpy.data.objects.new(f"Wheel_{idx}", None)
        bpy.context.collection.objects.link(wg)
        wg.location = (0, wy, wheel_r + tire_t)
        wg.parent = root
        make_torus(f"Tire_{idx}", wheel_r, tire_t, 34, 14, (0, 0, 0), (0, math.pi / 2, 0), tire_rubber, parent=wg, scale=(tire_w / 0.115, 1.0, 1.0))
        make_torus(f"Rim_{idx}", wheel_r - 0.012, 0.014, 30, 10, (0, 0, 0), (0, math.pi / 2, 0), frame_steel, parent=wg)
        for sx in (-tire_w * 0.44, tire_w * 0.44):
            make_torus(f"Stripe_{idx}_{sx:.2f}", wheel_r - 0.012, 0.0055, 30, 8, (sx, 0, 0), (0, math.pi / 2, 0), accent_blue, parent=wg)
        make_cyl(f"Hub_{idx}", 0.045, 0.045, tire_w * 0.9, 14, (0, 0, 0), (0, math.pi / 2, 0), frame_steel, parent=wg)
        for s_i in range(10):
            a = (s_i / 10.0) * math.pi * 2.0
            make_box(f"Spoke_{idx}_{s_i}", (0.017, 0.195, 0.014), (0, math.cos(a) * 0.12, math.sin(a) * 0.12), frame_steel, parent=wg, bevel=0.003, rot=(a, 0, 0))
        disc_r = 0.15 if idx == 0 else 0.115
        dx = -tire_w * 0.56 if idx == 0 else tire_w * 0.56
        make_cyl(f"Disc_{idx}", disc_r, disc_r, 0.012, 20, (dx, 0, 0), (0, math.pi / 2, 0), disc_steel, parent=wg)
        make_box(f"Caliper_{idx}", (0.036, 0.055, 0.075), (dx * 1.15, 0.115 if idx == 0 else -0.09, 0.04), fork_gold, parent=wg, bevel=0.008)

    # Beefy Gold USD Front Forks + Arched Hugging Front Fender
    for sx in (-0.115, 0.115):
        make_cyl(f"ForkLower_{sx:.2f}", 0.022, 0.022, 0.39, 14, (sx, -0.59, 0.45), (-0.42, 0, 0), chrome, parent=root)
        make_cyl(f"ForkUpper_{sx:.2f}", 0.031, 0.029, 0.35, 14, (sx, -0.46, 0.72), (-0.42, 0, 0), fork_gold, parent=root)
    fender_pts = [(-0.90, 0.545), (-0.77, 0.625), (-0.58, 0.61), (-0.50, 0.51), (-0.56, 0.48), (-0.64, 0.575), (-0.82, 0.565)]
    make_extruded_poly("FrontFender", fender_pts, 0.135, body_pewter, parent=root, bevel=0.008)
    make_box("TripleClamp", (0.28, 0.10, 0.042), (0, -0.41, 0.85), frame_steel, parent=root, bevel=0.01)

    # Sharp Predator Wolf-Eye LED Headlight Mask + Twin Chevron DRLs + Visor
    cowl_pts = [(-0.72, 0.72), (-0.64, 0.90), (-0.48, 0.93), (-0.46, 0.74), (-0.60, 0.66)]
    make_extruded_poly("HeadCowl", cowl_pts, 0.21, body_pewter, parent=root, bevel=0.016)
    make_box("HeadMask", (0.18, 0.05, 0.17), (0, -0.665, 0.77), frame_steel, parent=root, bevel=0.016, rot=(0.38, 0, 0))
    make_cyl("Projector", 0.034, 0.034, 0.042, 14, (0, -0.692, 0.765), (math.pi / 2 - 0.32, 0, 0), head_led, parent=root)
    for sx in (-1, 1):
        make_box(f"DRL_{sx}", (0.092, 0.032, 0.018), (sx * 0.068, -0.688, 0.818), head_led, parent=root, bevel=0.004, rot=(0.24, 0, -sx * 0.46))
        make_box(f"Indicator_{sx}", (0.062, 0.02, 0.018), (sx * 0.155, -0.56, 0.85), frame_steel, parent=root, bevel=0.004)
    make_box("Visor", (0.175, 0.15, 0.028), (0, -0.54, 0.94), frame_steel, parent=root, bevel=0.01, rot=(0.76, 0, 0))
    make_box("DigitalDash", (0.14, 0.08, 0.036), (0, -0.45, 0.915), frame_steel, parent=root, bevel=0.008, rot=(-0.55, 0, 0))

    # Clip-on handlebars + grips + mirrors
    for side in (-1, 1):
        make_cyl(f"Bar_{side}", 0.013, 0.013, 0.23, 10, (side * 0.22, -0.37, 0.87), (0, math.pi / 2, -side * 0.18), frame_steel, parent=root)
        make_cyl(f"Grip_{side}", 0.019, 0.019, 0.12, 10, (side * 0.33, -0.35, 0.87), (0, math.pi / 2, -side * 0.18), seat_leather, parent=root)
        make_cyl(f"MirrorStem_{side}", 0.0055, 0.0055, 0.18, 8, (side * 0.28, -0.38, 0.96), (-0.15, side * 0.35, 0), frame_steel, parent=root)
        make_box(f"Mirror_{side}", (0.12, 0.026, 0.062), (side * 0.345, -0.39, 1.05), frame_steel, parent=root, bevel=0.009, rot=(0, 0, side * 0.16))

    # Pressed-Steel Twin-Spar Perimeter Frame + Liquid-Cooled 200cc Engine + Swept Belly Pan
    for sx in (-0.14, 0.14):
        make_box(f"PerimeterSpar_{sx:.2f}", (0.044, 0.72, 0.078), (sx, -0.02, 0.67), frame_steel, parent=root, bevel=0.012, rot=(-0.32, 0, 0))
        make_box(f"Subframe_{sx:.2f}", (0.032, 0.42, 0.042), (sx * 0.86, 0.44, 0.66), frame_steel, parent=root, bevel=0.008, rot=(0.28, 0, 0))
        make_box(f"Swingarm_{sx:.2f}", (0.040, 0.56, 0.066), (sx * 0.96, 0.42, 0.32), frame_steel, parent=root, bevel=0.01, rot=(-0.09, 0, 0))
    make_box("EngineBlock", (0.27, 0.37, 0.31), (0, -0.05, 0.42), engine_gunmetal, parent=root, bevel=0.03)
    make_cyl("ClutchCover", 0.09, 0.09, 0.042, 18, (0.142, -0.02, 0.365), (0, math.pi / 2, 0), clutch_bronze, parent=root)
    make_cyl("Cylinder", 0.085, 0.085, 0.20, 14, (0, -0.17, 0.52), (-0.28, 0, 0), engine_gunmetal, parent=root)
    make_box("Radiator", (0.26, 0.05, 0.24), (0, -0.34, 0.50), frame_steel, parent=root, bevel=0.01, rot=(-0.18, 0, 0))
    belly_pts = [(-0.37, 0.27), (-0.22, 0.34), (0.06, 0.30), (0.14, 0.21), (-0.26, 0.19)]
    make_extruded_poly("BellyPan", belly_pts, 0.25, pearl_white, parent=root, bevel=0.012)
    make_cyl("MonoShock", 0.035, 0.035, 0.26, 12, (0, 0.26, 0.49), (0.48, 0, 0), mono_red, parent=root)
    make_cyl("Exhaust", 0.036, 0.048, 0.26, 14, (0.14, 0.20, 0.24), (math.pi / 2 - 0.14, 0, 0.12), chrome, parent=root)

    # Muscular Sculpted Fuel Tank + SLEEK SWEPT TRIANGULAR SHROUDS (Pearl White + Vivid Electric Blue!)
    tank_stations = [
        (-0.36, 0.11, 0.70, 0.19, 0.80, 0.12, 0.87),
        (-0.18, 0.14, 0.71, 0.238, 0.84, 0.16, 0.96),
        (0.02,  0.14, 0.72, 0.215, 0.83, 0.15, 0.95),
        (0.19,  0.11, 0.71, 0.14, 0.78, 0.095, 0.82),
    ]
    build_lofted("Tank", tank_stations, body_pewter, parent=root, bevel_offset=0.022, subsurf=1)
    make_cyl("FuelCap", 0.048, 0.048, 0.02, 16, (0, -0.12, 0.968), (0.12, 0, 0), chrome, parent=root)
    shroud_pts = [(-0.46, 0.68), (-0.18, 0.89), (0.04, 0.82), (-0.08, 0.66), (-0.34, 0.58)]
    stripe_pts = [(-0.40, 0.71), (-0.17, 0.865), (-0.04, 0.82), (-0.19, 0.72)]
    for sx in (-1, 1):
        make_extruded_poly(f"Shroud_{sx}", shroud_pts, 0.032, pearl_white, parent=root, loc=(sx * 0.205, 0.0, 0.0), rot=(0, 0, -sx * 0.16), bevel=0.008)
        make_extruded_poly(f"ShroudBlue_{sx}", stripe_pts, 0.036, accent_blue, parent=root, loc=(sx * 0.220, 0.0, 0.0), rot=(0, 0, -sx * 0.16), bevel=0.005)

    # Split Stepped Streetfighter Seats + Sharp Tapered Tail + Split Grab Rails + Twin LED Strips + Hugger
    tail_pts = [(0.22, 0.74), (0.52, 0.82), (0.86, 0.91), (0.84, 0.82), (0.42, 0.71)]
    make_extruded_poly("TailFairing", tail_pts, 0.21, body_pewter, parent=root, bevel=0.012)
    make_box("RiderSeat", (0.24, 0.30, 0.082), (0, 0.31, 0.775), seat_leather, parent=root, bevel=0.028, rot=(0.08, 0, 0))
    make_box("PillionSeat", (0.20, 0.26, 0.078), (0, 0.62, 0.868), seat_leather, parent=root, bevel=0.024, rot=(0.18, 0, 0))
    for sx in (-0.055, 0.055):
        make_box(f"TailLED_{sx:.2f}", (0.022, 0.036, 0.11), (sx, 0.86, 0.875), tail_red, parent=root, bevel=0.006, rot=(-0.24, 0, -sx * 2.2))
        make_box(f"GrabRail_{sx:.2f}", (0.028, 0.22, 0.028), (sx * 1.9, 0.69, 0.93), frame_steel, parent=root, bevel=0.008, rot=(0.24, 0, 0))
    make_box("RearHuggerArm", (0.028, 0.30, 0.034), (0.105, 0.62, 0.34), frame_steel, parent=root, bevel=0.008, rot=(0.28, 0, 0))
    make_box("RearHugger", (0.155, 0.22, 0.032), (0, 0.84, 0.46), frame_steel, parent=root, bevel=0.01, rot=(-0.82, 0, 0))
    make_box("RearFender", (0.13, 0.24, 0.024), (0, 0.86, 0.74), frame_steel, parent=root, bevel=0.008, rot=(-0.62, 0, 0))
    make_cyl("Kickstand", 0.011, 0.011, 0.28, 8, (-0.18, 0.05, 0.12), (0.12, -0.58, 0), frame_steel, parent=root)

    join_by_material("Pulsar_NS200")
    out_path = os.path.join(OUT_DIR, "pulsar_ns200.glb")
    bpy.ops.export_scene.gltf(filepath=out_path, export_format="GLB", use_selection=False, export_yup=True, export_apply=True)
    print(f"EXPORTED {out_path} ({os.path.getsize(out_path) / 1024:.1f} KB)")


if __name__ == "__main__":
    build_hyundai_i20()
    build_pulsar_ns200()
