"""
Sculpts & exports 4 detailed, lightweight hero interior prop .glb files
for "Our Future Home" using Blender 5.3.1 headless Python:

  1. public/models/akari_pendant.glb   (Ribbed Noguchi Akari rice-paper saucer pendant)
  2. public/models/bedroom_pendant.glb (Pleated linen drum pendant with bronze diffuser ring)
  3. public/models/turntable.glb       (Walnut & brushed-bronze Hi-Fi vinyl turntable)
  4. public/models/toaster.glb         (Vintage matte-cream & bronze 2-slice toaster)

Run with:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python scripts/blender_build_props.py
"""

import math
import os
import bpy
import bmesh
import numpy as np
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT_DIR = os.path.join(ROOT, "public", "models")
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for img in list(bpy.data.images):
        bpy.data.images.remove(img)


def set_smooth(obj):
    m = obj.data
    n = len(m.polygons)
    if n:
        m.polygons.foreach_set("use_smooth", [True] * n)
    m.update()


def add_uv_box(obj, scale=2.5):
    m = obj.data
    if not m.uv_layers:
        m.uv_layers.new(name="UVMap")
    uv_l = m.uv_layers.active.data
    verts = m.vertices
    for poly in m.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            v = verts[m.loops[li].vertex_index].co
            if az >= ax and az >= ay:
                uv_l[li].uv = (v.x * scale, v.y * scale)
            elif ax >= ay:
                uv_l[li].uv = (v.y * scale, v.z * scale)
            else:
                uv_l[li].uv = (v.x * scale, v.z * scale)


def link(obj, mat=None, uv_scale=2.5):
    bpy.context.collection.objects.link(obj)
    add_uv_box(obj, uv_scale)
    set_smooth(obj)
    if mat:
        obj.data.materials.append(mat)
    return obj


def make_mat(name, rgb, rough=0.6, metal=0.0, coat=0.0, emit_rgb=None, emit_str=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if emit_rgb is not None and emit_str > 0:
        bsdf.inputs["Emission Color"].default_value = (*emit_rgb, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_str
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "HASHED"
    return mat


def make_cyl(name, r1, r2, h, segs=32, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, bevel_w=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r1, radius2=r2, depth=h)
    m = bpy.data.meshes.new(name)
    bm.to_mesh(m)
    bm.free()
    o = bpy.data.objects.new(name, m)
    o.location = loc
    o.rotation_euler = rot
    if bevel_w > 0:
        mod = o.modifiers.new("Bevel", type="BEVEL")
        mod.width = bevel_w
        mod.segments = 2
    return link(o, mat=mat)


def make_box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), bevel_w=0.01, segs=2, mat=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    m = bpy.data.meshes.new(name)
    bm.to_mesh(m)
    bm.free()
    o = bpy.data.objects.new(name, m)
    o.location = loc
    o.rotation_euler = rot
    if bevel_w > 0:
        mod = o.modifiers.new("Bevel", type="BEVEL")
        mod.width = bevel_w
        mod.segments = segs
    return link(o, mat=mat)


def make_torus(name, R, r, seg_m=40, seg_r=10, loc=(0, 0, 0), rot=(0, 0, 0), mat=None):
    bm = bmesh.new()
    for i in range(seg_m):
        a = (i / seg_m) * math.tau
        for j in range(seg_r):
            b = (j / seg_r) * math.tau
            x = (R + r * math.cos(b)) * math.cos(a)
            y = (R + r * math.cos(b)) * math.sin(a)
            z = r * math.sin(b)
            bm.verts.new((x, y, z))
    bm.verts.ensure_lookup_table()
    for i in range(seg_m):
        inext = (i + 1) % seg_m
        for j in range(seg_r):
            jnext = (j + 1) % seg_r
            bm.faces.new((
                bm.verts[i * seg_r + j],
                bm.verts[inext * seg_r + j],
                bm.verts[inext * seg_r + jnext],
                bm.verts[i * seg_r + jnext],
            ))
    m = bpy.data.meshes.new(name)
    bm.to_mesh(m)
    bm.free()
    o = bpy.data.objects.new(name, m)
    o.location = loc
    o.rotation_euler = rot
    return link(o, mat=mat)


def make_tube(name, pts, radius=0.005, bevel_res=3, mat=None):
    curve = bpy.data.curves.new(name, type="CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = bevel_res
    sp = curve.splines.new("NURBS")
    sp.points.add(len(pts) - 1)
    for i, (px, py, pz) in enumerate(pts):
        sp.points[i].co = (px, py, pz, 1.0)
    sp.use_endpoint_u = True
    co = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(co)
    ev = co.evaluated_get(bpy.context.evaluated_depsgraph_get())
    m = bpy.data.meshes.new_from_object(ev)
    bpy.data.objects.remove(co, do_unlink=True)
    bpy.data.curves.remove(curve, do_unlink=True)
    return link(bpy.data.objects.new(name, m), mat=mat)


def export_glb(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
    )
    print(f"[EXPORT] {filename}: {os.path.getsize(path)/1024:.1f} KB")


# 1. AKARI RIBBED SAUCER PENDANT
def build_akari():
    clear_scene()
    m_paper = make_mat("WashiPaper", (0.97, 0.92, 0.82), rough=0.88, emit_rgb=(1.0, 0.83, 0.56), emit_str=0.85)
    m_rib = make_mat("BambooRib", (0.48, 0.36, 0.24), rough=0.65)
    m_bronze = make_mat("Bronze", (0.64, 0.49, 0.32), rough=0.28, metal=0.9)

    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=44, v_segments=26, radius=1.0)
    for v in bm.verts:
        # Organic flat saucer profile + subtle horizontal bamboo rib waves
        lat = math.asin(max(-1.0, min(1.0, v.co.z)))
        rib_wave = 1.0 + 0.016 * math.cos(lat * 18.0)
        v.co.x *= 0.56 * rib_wave
        v.co.y *= 0.56 * rib_wave
        v.co.z *= 0.21
    m = bpy.data.meshes.new("AkariShade")
    bm.to_mesh(m)
    bm.free()
    link(bpy.data.objects.new("AkariShade", m), mat=m_paper)

    # Exposed fine bamboo wire ribs hugging outer saucer contour
    for deg in (-55, -35, -16, 4, 24, 44):
        lat = math.radians(deg)
        R = 0.565 * math.cos(lat)
        z = 0.212 * math.sin(lat)
        make_torus(f"Rib_{deg}", R, 0.0038, seg_m=44, seg_r=8, loc=(0, 0, z), mat=m_rib)

    # Brushed-bronze top & bottom finial rings
    make_cyl("TopCap", 0.085, 0.068, 0.028, segs=24, loc=(0, 0, 0.21), mat=m_bronze)
    make_cyl("BotCap", 0.062, 0.052, 0.018, segs=24, loc=(0, 0, -0.21), mat=m_bronze)
    export_glb("akari_pendant.glb")


# 2. BEDROOM PLEATED LINEN DRUM PENDANT
def build_bedroom_pendant():
    clear_scene()
    m_linen = make_mat("PleatedLinen", (0.95, 0.90, 0.81), rough=0.90, emit_rgb=(1.0, 0.84, 0.58), emit_str=0.72)
    m_diff = make_mat("FrostedDiffuser", (1.0, 0.94, 0.83), rough=0.35, emit_rgb=(1.0, 0.85, 0.58), emit_str=1.05)
    m_bronze = make_mat("BrushedBronze", (0.66, 0.50, 0.32), rough=0.28, metal=0.9)

    # Pleated cylindrical linen shade (28 soft vertical scallops)
    bm = bmesh.new()
    segs = 84
    r_top, r_bot, h = 0.38, 0.42, 0.26
    rings = []
    for iz, (z, r_base) in enumerate([(-h * 0.5, r_bot), (0.0, (r_top + r_bot) * 0.5), (h * 0.5, r_top)]):
        row = []
        for s in range(segs):
            a = (s / segs) * math.tau
            pleat = 1.0 + 0.024 * math.sin(a * 28.0)
            row.append(bm.verts.new((math.cos(a) * r_base * pleat, math.sin(a) * r_base * pleat, z)))
        rings.append(row)
    for i in range(2):
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((rings[i][s], rings[i][sn], rings[i + 1][sn], rings[i + 1][s]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    m = bpy.data.meshes.new("DrumPleat")
    bm.to_mesh(m)
    bm.free()
    link(bpy.data.objects.new("DrumPleat", m), mat=m_linen)

    # Bronze top/bottom trim rings + warm frosted bottom acrylic diffuser
    make_torus("TopRim", r_top, 0.009, seg_m=48, seg_r=10, loc=(0, 0, h * 0.5), mat=m_bronze)
    make_torus("BotRim", r_bot, 0.011, seg_m=48, seg_r=10, loc=(0, 0, -h * 0.5), mat=m_bronze)
    make_cyl("Diffuser", r_bot - 0.018, r_bot - 0.018, 0.012, segs=40, loc=(0, 0, -h * 0.5 + 0.02), mat=m_diff)
    make_cyl("CanopyHub", 0.055, 0.045, 0.026, segs=20, loc=(0, 0, h * 0.5 + 0.01), mat=m_bronze)
    export_glb("bedroom_pendant.glb")


# 3. WALNUT & BRONZE HI-FI VINYL TURNTABLE
def build_turntable():
    clear_scene()
    m_walnut = make_mat("DarkWalnut", (0.28, 0.18, 0.12), rough=0.42, coat=0.25)
    m_alum = make_mat("MachinedAluminum", (0.78, 0.78, 0.80), rough=0.24, metal=0.92)
    m_vinyl = make_mat("VinylBlack", (0.04, 0.04, 0.045), rough=0.22, coat=0.65)
    m_bronze = make_mat("BrushedBronze", (0.68, 0.52, 0.34), rough=0.25, metal=0.92)
    m_label = make_mat("WarmLabel", (0.82, 0.58, 0.36), rough=0.62)
    m_rubber = make_mat("RubberFoot", (0.06, 0.06, 0.06), rough=0.85)
    m_led = make_mat("WarmLED", (1.0, 0.68, 0.28), rough=0.2, emit_rgb=(1.0, 0.64, 0.24), emit_str=3.0)

    # 4 isolation rubber feet
    for fx in (-0.17, 0.17):
        for fy in (-0.135, 0.135):
            make_cyl(f"Foot_{fx}_{fy}", 0.020, 0.018, 0.014, segs=18, loc=(fx, fy, 0.007), mat=m_rubber)

    # Beveled dark walnut plinth
    make_box("WalnutPlinth", (0.42, 0.35, 0.048), loc=(0, 0, 0.038), bevel_w=0.007, segs=3, mat=m_walnut)

    # Machined aluminum platter + vinyl LP + bronze spindle & label
    px, py = -0.042, 0.004
    make_cyl("Platter", 0.148, 0.148, 0.018, segs=44, loc=(px, py, 0.071), mat=m_alum)
    make_cyl("VinylLP", 0.142, 0.142, 0.005, segs=44, loc=(px, py, 0.0825), mat=m_vinyl)
    make_cyl("RecordLabel", 0.048, 0.048, 0.002, segs=28, loc=(px, py, 0.0858), mat=m_label)
    make_cyl("Spindle", 0.0038, 0.0038, 0.022, segs=12, loc=(px, py, 0.092), mat=m_bronze)

    # S-shaped gimbal tonearm + counterweight + headshell resting on record edge
    make_cyl("ArmBase", 0.028, 0.032, 0.024, segs=22, loc=(0.142, 0.098, 0.074), mat=m_bronze)
    make_cyl("ArmGimbal", 0.016, 0.016, 0.026, segs=16, loc=(0.142, 0.098, 0.094), mat=m_alum)
    make_cyl("Counterweight", 0.015, 0.015, 0.026, segs=18, loc=(0.155, 0.132, 0.098),
             rot=(math.pi * 0.5, 0, -0.34), mat=m_bronze)
    make_tube("Tonearm", [
        (0.142, 0.098, 0.098),
        (0.128, 0.045, 0.098),
        (0.118, -0.025, 0.097),
        (0.088, -0.082, 0.095),
    ], radius=0.0035, mat=m_alum)
    make_box("Headshell", (0.018, 0.036, 0.012), loc=(0.078, -0.096, 0.091),
             rot=(0, 0, -0.52), bevel_w=0.002, mat=m_bronze)

    # Brushed-bronze rotary power/speed knob & tiny warm amber pilot LED
    make_cyl("SpeedKnob", 0.015, 0.015, 0.014, segs=20, loc=(0.158, -0.115, 0.068), mat=m_bronze)
    make_cyl("PowerLED", 0.0042, 0.0042, 0.006, segs=12, loc=(0.125, -0.135, 0.064), mat=m_led)
    make_box("PitchSliderTrack", (0.010, 0.075, 0.004), loc=(0.172, -0.015, 0.063), bevel_w=0.001, mat=m_rubber)
    make_box("PitchSliderKnob", (0.016, 0.012, 0.008), loc=(0.172, -0.015, 0.068), bevel_w=0.001, mat=m_alum)

    # Hinged back bronze clamps (keeps silhouette clean without heavy alpha glass)
    for hx in (-0.13, 0.13):
        make_box(f"Hinge_{hx}", (0.036, 0.020, 0.022), loc=(hx, 0.168, 0.056), bevel_w=0.003, mat=m_bronze)

    export_glb("turntable.glb")


# 4. RETRO CREAM & BRONZE 2-SLICE TOASTER
def build_toaster():
    clear_scene()
    m_cream = make_mat("EnamelCream", (0.93, 0.89, 0.82), rough=0.22, coat=0.55)
    m_chrome = make_mat("ChromeTrim", (0.86, 0.86, 0.88), rough=0.14, metal=0.96)
    m_bronze = make_mat("BrushedBronze", (0.68, 0.52, 0.34), rough=0.28, metal=0.90)
    m_slot = make_mat("SlotDark", (0.05, 0.045, 0.04), rough=0.88)
    m_oak = make_mat("OakAccent", (0.58, 0.44, 0.30), rough=0.52)

    for fx in (-0.095, 0.095):
        for fy in (-0.062, 0.062):
            make_cyl(f"Foot_{fx}_{fy}", 0.013, 0.012, 0.012, segs=14, loc=(fx, fy, 0.006), mat=m_slot)
    make_box("BaseTrim", (0.254, 0.174, 0.022), loc=(0, 0, 0.022), bevel_w=0.008, segs=3, mat=m_chrome)
    make_box("Body", (0.244, 0.164, 0.158), loc=(0, 0, 0.106), bevel_w=0.028, segs=4, mat=m_cream)
    for sy in (-0.032, 0.032):
        make_box(f"SlotRim_{sy:.3f}", (0.168, 0.036, 0.008), loc=(0, sy, 0.184), bevel_w=0.003, mat=m_chrome)
        make_box(f"SlotWell_{sy:.3f}", (0.152, 0.022, 0.010), loc=(0, sy, 0.185), bevel_w=0.001, mat=m_slot)
    # Brushed-bronze front dial + side toast lever with warm oak knob
    make_cyl("Dial", 0.018, 0.016, 0.016, segs=22, loc=(-0.124, 0, 0.068), rot=(0, math.pi * 0.5, 0), mat=m_bronze)
    make_box("LeverStem", (0.028, 0.012, 0.012), loc=(-0.132, 0, 0.126), bevel_w=0.002, mat=m_chrome)
    make_cyl("LeverKnob", 0.014, 0.014, 0.032, segs=18, loc=(-0.148, 0, 0.126), rot=(math.pi * 0.5, 0, 0), mat=m_oak)
    make_box("Badge", (0.006, 0.056, 0.016), loc=(0, -0.082, 0.064), bevel_w=0.002, mat=m_bronze)
    export_glb("toaster.glb")


if __name__ == "__main__":
    print("=== Building 4 Hero Interior Props ===")
    build_akari()
    build_bedroom_pendant()
    build_turntable()
    build_toaster()
    print("=== Done ===")
