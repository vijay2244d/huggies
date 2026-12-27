"""
Sculpts & exports a detailed, anatomically proportioned, articulated Golden/Cream Retriever
for "Our Future Home" using Blender 5.3.1 headless Python + numpy fur PBR textures:

  public/models/companion_dog.glb

Each body-part Empty sits at its EXACT local kinematic joint pivot (0, 0, 0),
facing Blender -Y (which exports as glTF/Three.js +Z forward!), matching src/buildLife.js:
  BODY    -> attached to dog.bodyGroup (y=0.46)
  HEAD    -> attached to dog.headPivot (y=0.15, z=0.29 in bodyGroup)
  TAIL    -> attached to dog.tailPivot (y=0.05, z=-0.29 in bodyGroup)
  LEG_FL  -> attached to dog.legFL     (-0.088, 0.36,  0.18 in root) -> paw flush at -0.36 (floor y=0!)
  LEG_FR  -> attached to dog.legFR     ( 0.088, 0.36,  0.18 in root)
  LEG_BL  -> attached to dog.legBL     (-0.088, 0.36, -0.19 in root)
  LEG_BR  -> attached to dog.legBR     ( 0.088, 0.36, -0.19 in root)

Run with:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python scripts/blender_build_dog.py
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


def add_uv_box(obj, scale=4.0):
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


def make_group(name):
    em = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(em)
    return em


def link(obj, parent=None, mat=None, uv_scale=4.0):
    bpy.context.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    add_uv_box(obj, uv_scale)
    set_smooth(obj)
    if mat is not None:
        obj.data.materials.append(mat)
    return obj


def make_sphere(name, radius, scale=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0),
                segs=20, rings=14, parent=None, mat=None, deform_fn=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    for v in bm.verts:
        vx, vy, vz = v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]
        if deform_fn is not None:
            vx, vy, vz = deform_fn(vx, vy, vz)
        v.co = Vector((vx, vy, vz))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    m = bpy.data.meshes.new(name)
    bm.to_mesh(m)
    bm.free()
    obj = bpy.data.objects.new(name, m)
    obj.location = loc
    obj.rotation_euler = rot
    return link(obj, parent=parent, mat=mat)


def make_loft(name, sections, segments=18, parent=None, mat=None,
              axis="Y", cap_bot=True, cap_top=True, uv_scale=4.0):
    """Lofts cross-sections along 'Y' (torso/snout) or 'Z' (legs/neck)."""
    bm = bmesh.new()
    rings = []
    for sec in sections:
        pos, r1, r2 = sec[0], sec[1], sec[2]
        o1 = sec[3] if len(sec) > 3 else 0.0
        o2 = sec[4] if len(sec) > 4 else 0.0
        ring = []
        for s in range(segments):
            a = (s / segments) * math.tau
            c, sn = math.cos(a), math.sin(a)
            if axis == "Y":
                ring.append(bm.verts.new((o1 + c * r1, pos, o2 + sn * r2)))
            else:
                ring.append(bm.verts.new((o1 + c * r1, o2 + sn * r2, pos)))
        rings.append(ring)
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(segments):
            sn = (s + 1) % segments
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
    if cap_bot:
        bm.faces.new(list(reversed(rings[0])))
    if cap_top:
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    m = bpy.data.meshes.new(name)
    bm.to_mesh(m)
    bm.free()
    return link(bpy.data.objects.new(name, m), parent=parent, mat=mat, uv_scale=uv_scale)


def make_tube(name, points, radius=0.025, bevel_res=3, parent=None, mat=None):
    curve = bpy.data.curves.new(name, type="CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = bevel_res
    sp = curve.splines.new("NURBS")
    sp.points.add(len(points) - 1)
    for i, pt in enumerate(points):
        sp.points[i].co = (pt[0], pt[1], pt[2], 1.0)
        if len(pt) > 3:
            sp.points[i].radius = pt[3]
    sp.use_endpoint_u = True
    cobj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(cobj)
    ev = cobj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    m = bpy.data.meshes.new_from_object(ev)
    m.name = name + "_Mesh"
    bpy.data.objects.remove(cobj, do_unlink=True)
    bpy.data.curves.remove(curve, do_unlink=True)
    return link(bpy.data.objects.new(name, m), parent=parent, mat=mat, uv_scale=5.0)


# ---------------------------------------------------------------------------
# Golden/Cream Retriever Fur PBR Textures
# ---------------------------------------------------------------------------

def tileable_fbm(res, octaves=3, seed=7, base_freq=8):
    rng = np.random.default_rng(seed)
    y = np.linspace(0, 1, res, endpoint=False)[:, None]
    x = np.linspace(0, 1, res, endpoint=False)[None, :]
    acc = np.zeros((res, res), dtype=np.float32)
    amp, norm = 0.5, 0.0
    for o in range(octaves):
        f = base_freq * (2 ** o)
        grid = rng.random((f, f), dtype=np.float32)
        gx, gy = x * f, y * f
        ix = np.floor(gx).astype(np.int32) % f
        iy = np.floor(gy).astype(np.int32) % f
        fx, fy = gx - np.floor(gx), gy - np.floor(gy)
        sx, sy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
        ix1, iy1 = (ix + 1) % f, (iy + 1) % f
        val = (
            (grid[iy, ix] * (1 - sx) + grid[iy, ix1] * sx) * (1 - sy)
            + (grid[iy1, ix] * (1 - sx) + grid[iy1, ix1] * sx) * sy
        )
        acc += val * amp
        norm += amp
        amp *= 0.5
    return acc / max(norm, 1e-6)


def height_to_normal(h, strength=2.6):
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * strength
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * strength
    nx, ny, nz = -dx, -dy, np.ones_like(h)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-8
    return np.clip(np.stack([(nx / ln) * 0.5 + 0.5, (ny / ln) * 0.5 + 0.5, (nz / ln) * 0.5 + 0.5], axis=-1), 0, 1)


def make_image(name, arr, is_srgb=True):
    a = np.asarray(arr, dtype=np.float32)
    if a.ndim == 2:
        a = np.stack([a, a, a], axis=-1)
    h, w, _ = a.shape
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., :3] = np.clip(a, 0, 1)
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=False)
    img.colorspace_settings.name = "sRGB" if is_srgb else "Non-Color"
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    return img


def make_mat(name, rgb, rough=0.75, metal=0.0, coat=0.0, sheen=0.0,
             col_img=None, rgh_img=None, nrm_img=None, nrm_str=0.55):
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
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = sheen
    if col_img:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = col_img
        nt.links.new(t.outputs["Color"], bsdf.inputs["Base Color"])
    if rgh_img:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = rgh_img
        nt.links.new(t.outputs["Color"], bsdf.inputs["Roughness"])
    if nrm_img:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = nrm_img
        nm = nt.nodes.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = nrm_str
        nt.links.new(t.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_fur_mat(name, base_rgb, seed=11, nrm_str=0.72):
    res = 256
    macro = tileable_fbm(res, octaves=3, seed=seed, base_freq=6)
    x = np.linspace(0, 1, res, endpoint=False)[None, :]
    y = np.linspace(0, 1, res, endpoint=False)[:, None]
    # Fine soft wavy fur tuft streaks
    strands = 0.5 + 0.5 * np.sin(x * math.tau * 56 + np.sin(y * math.tau * 6) * 2.1 + macro * 5.0)
    tufts = tileable_fbm(res, octaves=2, seed=seed + 9, base_freq=24)
    h = 0.35 * macro + 0.42 * strands + 0.23 * tufts
    rgb = np.clip(np.array(base_rgb)[None, None, :] * (0.83 + 0.30 * h)[..., None], 0, 1)
    rgh = np.clip(0.76 + (0.5 - h) * 0.18, 0.58, 0.96)
    nrm = height_to_normal(h, strength=3.0)
    return make_mat(
        name, base_rgb, rough=0.82, sheen=0.78,
        col_img=make_image(name + "_c", rgb, True),
        rgh_img=make_image(name + "_r", rgh, False),
        nrm_img=make_image(name + "_n", nrm, False),
        nrm_str=nrm_str,
    )


def build_dog():
    clear_scene()
    m_coat = make_fur_mat("GoldenCoat", (0.82, 0.67, 0.46), seed=11, nrm_str=0.72)
    m_ear = make_fur_mat("GoldenEar", (0.69, 0.51, 0.32), seed=19, nrm_str=0.78)
    m_cream = make_fur_mat("CreamRuff", (0.91, 0.82, 0.67), seed=27, nrm_str=0.76)
    m_nose = make_mat("WetNose", (0.06, 0.05, 0.05), rough=0.18, coat=0.72)
    m_tongue = make_mat("HappyTongue", (0.82, 0.42, 0.44), rough=0.28, coat=0.55)
    m_sclera = make_mat("DogSclera", (0.94, 0.92, 0.88), rough=0.22, coat=0.5)
    m_iris = make_mat("DogIris", (0.20, 0.11, 0.05), rough=0.12, coat=0.92)
    m_pupil = make_mat("DogPupil", (0.02, 0.02, 0.02), rough=0.06, coat=0.98)
    m_collar = make_mat("CognacLeather", (0.34, 0.19, 0.10), rough=0.48, coat=0.22)
    m_brass = make_mat("BrassTag", (0.84, 0.66, 0.32), rough=0.22, metal=0.94)
    m_pad = make_mat("PawPad", (0.16, 0.13, 0.11), rough=0.72)

    g_body = make_group("BODY")
    g_head = make_group("HEAD")
    g_tail = make_group("TAIL")
    g_fl = make_group("LEG_FL")
    g_fr = make_group("LEG_FR")
    g_bl = make_group("LEG_BL")
    g_br = make_group("LEG_BR")

    # 1. BODY (facing Blender -Y! Deep retriever chest, tucked waist, rounded haunches)
    make_loft("Torso", [
        (-0.30, 0.118, 0.125, 0,  0.025),  # rump
        (-0.20, 0.136, 0.140, 0,  0.020),  # haunches
        (-0.06, 0.122, 0.128, 0,  0.026),  # athletic waist tuck
        (0.08,  0.146, 0.156, 0,  0.008),  # ribcage
        (0.22,  0.150, 0.158, 0,  0.014),  # deep chest
        (0.30,  0.108, 0.124, 0,  0.056),  # neck base
    ], segments=22, axis="Y", parent=g_body, mat=m_coat)
    # Wait! Flip Y sign so chest/neck is at -Y (glTF +Z forward!)
    for o in [obj for obj in bpy.data.objects if obj.name == "Torso"]:
        o.scale.y = -1.0

    # Fluffy golden-cream chest ruff cascading down front (-Y)
    make_sphere("ChestRuff", 1.0, scale=(0.132, 0.088, 0.135),
                loc=(0, -0.245, 0.005), rot=(0.24, 0, 0), parent=g_body, mat=m_cream)
    # Soft feathering along belly underside
    make_sphere("BellyFluff", 1.0, scale=(0.095, 0.22, 0.052),
                loc=(0, -0.02, -0.112), parent=g_body, mat=m_cream)

    # Cognac leather collar wrapping cleanly around neck + gleaming engraved brass ID tag
    bm = bmesh.new()
    segs_m, segs_r = 28, 12
    R_maj, r_min = 0.122, 0.019
    for i in range(segs_m):
        a = (i / segs_m) * math.tau
        for j in range(segs_r):
            b = (j / segs_r) * math.tau
            x = (R_maj + r_min * math.cos(b)) * math.cos(a)
            y = (R_maj + r_min * math.cos(b)) * math.sin(a)
            z = r_min * math.sin(b)
            bm.verts.new((x, y, z))
    bm.verts.ensure_lookup_table()
    for i in range(segs_m):
        inext = (i + 1) % segs_m
        for j in range(segs_r):
            jnext = (j + 1) % segs_r
            v0 = bm.verts[i * segs_r + j]
            v1 = bm.verts[inext * segs_r + j]
            v2 = bm.verts[inext * segs_r + jnext]
            v3 = bm.verts[i * segs_r + jnext]
            bm.faces.new((v0, v1, v2, v3))
    cmesh = bpy.data.meshes.new("Collar")
    bm.to_mesh(cmesh)
    bm.free()
    cobj = bpy.data.objects.new("Collar", cmesh)
    cobj.location = (0, -0.258, 0.072)
    cobj.rotation_euler = (-1.04, 0, 0)
    link(cobj, parent=g_body, mat=m_collar)

    # Brass round tag hanging right beneath collar front rim
    bm2 = bmesh.new()
    bmesh.ops.create_cone(bm2, cap_ends=True, segments=18, radius1=0.020, radius2=0.020, depth=0.005)
    tmesh = bpy.data.meshes.new("CollarTag")
    bm2.to_mesh(tmesh)
    bm2.free()
    tobj = bpy.data.objects.new("CollarTag", tmesh)
    tobj.location = (0, -0.336, -0.020)
    tobj.rotation_euler = (math.pi * 0.44, 0, 0)
    link(tobj, parent=g_body, mat=m_brass)

    # 2. HEAD (pivots at BODY (0, -0.29, 0.15) -> faces Blender -Y!)
    # Smooth muscular neck tucked cleanly into chest ruff & skull
    make_loft("NeckBridge", [
        (-0.045, 0.088, 0.090, 0,  0.015),
        (0.015,  0.086, 0.088, 0,  0.005),
        (0.065,  0.088, 0.090, 0, -0.020),
    ], segments=18, axis="Z", parent=g_head, mat=m_coat)

    # Sculpted Golden Retriever skull (soft broad crown + tapered cheeks)
    def skull_deform(x, y, z):
        if y < -0.02:
            x *= 0.92
        return (x, y, z)
    make_sphere("Skull", 1.0, scale=(0.112, 0.118, 0.104),
                loc=(0, -0.048, 0.078), segs=24, rings=18, parent=g_head, mat=m_coat, deform_fn=skull_deform)
    # Soft cream cheek ruffs
    for sx in (-1, 1):
        make_sphere(f"Cheek_{sx}", 1.0, scale=(0.048, 0.056, 0.058),
                    loc=(sx * 0.076, -0.042, 0.036), parent=g_head, mat=m_cream)

    # Broad tapered Golden Retriever muzzle & gentle stop
    make_loft("MuzzleUpper", [
        (-0.088, 0.064, 0.052, 0, 0.048),
        (-0.155, 0.054, 0.044, 0, 0.040),
        (-0.228, 0.043, 0.036, 0, 0.034),
    ], segments=18, axis="Y", parent=g_head, mat=m_cream)
    # Lower jaw slightly open for friendly panting smile
    make_loft("LowerJaw", [
        (-0.092, 0.046, 0.024, 0, 0.008),
        (-0.188, 0.036, 0.018, 0, -0.006),
    ], segments=14, axis="Y", parent=g_head, mat=m_coat)
    # Soft pink happy tongue resting gently on lower jaw
    make_sphere("Tongue", 1.0, scale=(0.024, 0.048, 0.008),
                loc=(0, -0.172, 0.006), rot=(0.24, 0, 0), parent=g_head, mat=m_tongue)

    # Wet sculpted dark retriever nose
    make_sphere("Nose", 1.0, scale=(0.028, 0.022, 0.021),
                loc=(0, -0.236, 0.044), segs=16, rings=12, parent=g_head, mat=m_nose)

    # Soulful warm glossy brown eyes + gentle brow tufts
    for side, sx in (("L", -1), ("R", 1)):
        ex = sx * 0.048
        make_sphere(f"EyeSclera_{side}", 0.0165, scale=(1.0, 0.85, 0.96),
                    loc=(ex, -0.132, 0.106), segs=14, rings=10, parent=g_head, mat=m_sclera)
        make_sphere(f"EyeIris_{side}", 0.0128, scale=(1.0, 0.45, 1.0),
                    loc=(ex, -0.143, 0.106), segs=12, rings=8, parent=g_head, mat=m_iris)
        make_sphere(f"EyePupil_{side}", 0.0072, scale=(1.0, 0.35, 1.0),
                    loc=(ex, -0.147, 0.106), segs=10, rings=8, parent=g_head, mat=m_pupil)
        make_sphere(f"BrowTuft_{side}", 1.0, scale=(0.022, 0.012, 0.009),
                    loc=(ex, -0.106, 0.130), rot=(0, 0, sx * -0.18), parent=g_head, mat=m_cream)

    # Soft rounded drooping Golden Retriever ears (no boxy flat top!)
    for side, sx in (("L", -1), ("R", 1)):
        make_sphere(f"Ear_{side}", 1.0, scale=(0.026, 0.062, 0.098),
                    loc=(sx * 0.108, -0.024, 0.032),
                    rot=(0.24, sx * -0.22, sx * -0.08), segs=18, rings=14, parent=g_head, mat=m_ear)

    # 3. FEATHERED TAIL (sweeps gracefully back/up along +Y!)
    make_tube("TailCore", [
        (0, 0.0,   0.0,   1.05),
        (0, 0.095, 0.065, 1.15),
        (0, 0.195, 0.145, 0.95),
        (0, 0.275, 0.220, 0.60),
    ], radius=0.032, parent=g_tail, mat=m_coat)
    # Soft cream tail feathering curtain beneath curve
    make_tube("TailFeather", [
        (0, 0.055, 0.015, 0.95),
        (0, 0.145, 0.072, 1.25),
        (0, 0.235, 0.158, 0.85),
    ], radius=0.028, parent=g_tail, mat=m_cream)

    # 4. FOUR ARTICULATED LEGS + PAWS (tucked deeply into muscular shoulder/hip -> zero gaps!)
    def build_leg(g_leg, is_back, side_sign):
        r_top = 0.064 if is_back else 0.054
        y_off = 0.022 if is_back else 0.0
        make_sphere("HipBlend", 1.0, scale=(r_top * 1.04, r_top * 1.24, 0.095),
                    loc=(0, y_off, 0.068), segs=14, rings=10, parent=g_leg, mat=m_coat)
        make_loft("LegShaft", [
            (0.105,  r_top, r_top * 1.18, 0, y_off),
            (-0.06,  r_top * 0.86, r_top * 0.98, 0, y_off * 0.55),
            (-0.20,  0.038, 0.043, 0, 0.004),
            (-0.315, 0.032, 0.036, 0, 0.0),
        ], segments=14, axis="Z", parent=g_leg, mat=m_coat)
        # Feathered fluff on back of forelegs/thighs
        make_sphere("LegFeather", 1.0, scale=(0.026, 0.038, 0.088),
                    loc=(0, 0.026 if not is_back else 0.034, -0.14), parent=g_leg, mat=m_cream)
        # Sculpted rounded paw resting cleanly on floor z = -0.36
        make_sphere("Paw", 1.0, scale=(0.043, 0.056, 0.028),
                    loc=(0, -0.026, -0.332), segs=14, rings=10, parent=g_leg, mat=m_cream)
        make_sphere("PawBase", 1.0, scale=(0.034, 0.042, 0.010),
                    loc=(0, -0.022, -0.352), segs=10, rings=8, parent=g_leg, mat=m_pad)

    build_leg(g_fl, False, -1)
    build_leg(g_fr, False,  1)
    build_leg(g_bl, True,  -1)
    build_leg(g_br, True,   1)

    path = os.path.join(OUT_DIR, "companion_dog.glb")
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
    tris = 0
    for o in bpy.data.objects:
        if o.type == "MESH":
            ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
            m = ev.to_mesh()
            tris += sum(max(0, len(p.vertices) - 2) for p in m.polygons)
            ev.to_mesh_clear()
    print(f"[EXPORT] companion_dog.glb: {os.path.getsize(path)/1024:.1f} KB, ~{tris:,} tris")


if __name__ == "__main__":
    build_dog()
