"""
Sculpts & exports two detailed, anatomically proportioned, articulated human characters
for "Our Future Home" using Blender 5.3.1 headless Python + numpy PBR textures:

  1. public/models/couple_her.glb  (Her: warm cream linen wrap dress, soft waves & low bun, delicate features)
  2. public/models/couple_him.glb  (Him: muted sage-olive linen shirt, rolled cuffs, taupe chinos, belt, loafers)

Each body-part Empty sits at its EXACT local kinematic joint pivot (0, 0, 0),
facing Blender -Y (which exports as glTF/Three.js +Z forward!), matching src/buildLife.js:
  HEAD      -> attached to headGroup  (y=0.60 in upperBody)
  TORSO     -> attached to upperBody  (y=0.88 in body)
  SKIRT     -> attached to upperBody  (Her only; hides cleanly when seated/sleeping)
  THIGH_L/R -> attached to legL/R.hip (x=±0.095, y=0.84 in body) -> spans 0 down to -0.40
  SHIN_L/R  -> attached to legL/R.knee (y=-0.40 in hip)          -> spans 0 down to -0.44 (floor at 0!)
  UARM_L/R  -> attached to armL/R.shoulder (x=±0.19, y=0.50)     -> spans 0 down to -0.27
  FARM_L/R  -> attached to armL/R.elbow (y=-0.27 in shoulder)    -> hand centered near -0.26

Run with:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python scripts/blender_build_couple.py
"""

import math
import os
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT_DIR = os.path.join(ROOT, "public", "models")
os.makedirs(OUT_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Helpers (Blender 5.x clean)
# ---------------------------------------------------------------------------

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for img in list(bpy.data.images):
        bpy.data.images.remove(img)


def set_smooth(obj):
    mesh = obj.data
    n = len(mesh.polygons)
    if n:
        mesh.polygons.foreach_set("use_smooth", [True] * n)
    mesh.update()


def add_uv_box(obj, scale=3.0):
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uv_l = mesh.uv_layers.active.data
    verts = mesh.vertices
    for poly in mesh.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            v = verts[mesh.loops[li].vertex_index].co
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


def link(obj, parent=None, mat=None, smooth=True, uv_scale=3.0):
    bpy.context.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    add_uv_box(obj, uv_scale)
    if smooth:
        set_smooth(obj)
    if mat is not None:
        obj.data.materials.append(mat)
    return obj


def make_loft(name, sections, segments=20, parent=None, mat=None,
              cap_top=True, cap_bot=True, uv_scale=3.5, loc=(0, 0, 0), rot=(0, 0, 0)):
    """
    Lofts a smooth anatomical tube through a list of cross-sections:
      (z, rx, ry, ox, oy)  -- optional 6th element 'pinch_fn(angle)' for sculpting!
    """
    bm = bmesh.new()
    rings = []
    for sec in sections:
        z, rx, ry = sec[0], sec[1], sec[2]
        ox = sec[3] if len(sec) > 3 else 0.0
        oy = sec[4] if len(sec) > 4 else 0.0
        shaper = sec[5] if len(sec) > 5 else None
        ring = []
        for s in range(segments):
            a = (s / segments) * math.tau
            x_u = math.cos(a)
            y_u = math.sin(a)
            dx, dy = 0.0, 0.0
            if shaper is not None:
                mul_x, mul_y, dz = shaper(a)
            else:
                mul_x, mul_y, dz = 1.0, 1.0, 0.0
            ring.append(bm.verts.new((ox + x_u * rx * mul_x, oy + y_u * ry * mul_y, z + dz)))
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
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    return link(obj, parent=parent, mat=mat, uv_scale=uv_scale)


def make_sphere(name, radius, scale=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0),
                segs=20, rings=14, parent=None, mat=None, deform_fn=None, uv_scale=4.0):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    for v in bm.verts:
        vx, vy, vz = v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]
        if deform_fn is not None:
            vx, vy, vz = deform_fn(vx, vy, vz)
        v.co = Vector((vx, vy, vz))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    return link(obj, parent=parent, mat=mat, uv_scale=uv_scale)


def make_box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), bevel_w=0.008,
             parent=None, mat=None, uv_scale=4.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if bevel_w > 0:
        m = obj.modifiers.new("Bevel", type="BEVEL")
        m.width = bevel_w
        m.segments = 2
    return link(obj, parent=parent, mat=mat, uv_scale=uv_scale)


def make_tube(name, points, radius=0.012, bevel_res=3, parent=None, mat=None, taper_fn=None):
    curve = bpy.data.curves.new(name, type="CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = bevel_res
    spline = curve.splines.new("NURBS")
    spline.points.add(len(points) - 1)
    for i, pt in enumerate(points):
        px, py, pz = pt[0], pt[1], pt[2]
        spline.points[i].co = (px, py, pz, 1.0)
        if len(pt) > 3:
            spline.points[i].radius = pt[3]
    spline.use_endpoint_u = True

    cobj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(cobj)
    deps = bpy.context.evaluated_depsgraph_get()
    ev = cobj.evaluated_get(deps)
    mesh = bpy.data.meshes.new_from_object(ev)
    mesh.name = name + "_Mesh"
    bpy.data.objects.remove(cobj, do_unlink=True)
    bpy.data.curves.remove(curve, do_unlink=True)

    obj = bpy.data.objects.new(name, mesh)
    return link(obj, parent=parent, mat=mat, uv_scale=5.0)


# ---------------------------------------------------------------------------
# Lightweight numpy PBR Textures (256x256, packed into GLB)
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


def height_to_normal(h, strength=1.8):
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


def make_mat(name, base_rgb, roughness=0.75, metallic=0.0, coat=0.0, sheen=0.0,
             col_img=None, rgh_img=None, nrm_img=None, nrm_str=0.45):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    bsdf.inputs["Base Color"].default_value = (*base_rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = sheen

    if col_img:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = col_img
        nt.links.new(t.outputs["Color"], bsdf.inputs["Base Color"])
    if rgh_img:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = rgh_img
        nt.links.new(t.outputs["Color"], bsdf.inputs["Roughness"])
    if nrm_img:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = nrm_img
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = nrm_str
        nt.links.new(t.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_skin_mat(name, base_rgb, seed=3):
    res = 256
    n = tileable_fbm(res, octaves=3, seed=seed, base_freq=10)
    pores = tileable_fbm(res, octaves=2, seed=seed + 5, base_freq=32)
    mod = 0.96 + 0.07 * n + (pores - 0.5) * 0.025
    rgb = np.clip(np.array(base_rgb)[None, None, :] * mod[..., None], 0, 1)
    # Warm subtle pink-terracotta micro-variation
    rgb[..., 0] = np.clip(rgb[..., 0] + (n - 0.5) * 0.025, 0, 1)
    rgh = np.clip(0.56 + (0.5 - pores) * 0.14, 0.42, 0.72)
    nrm = height_to_normal(pores, strength=0.7)
    return make_mat(
        name, base_rgb, roughness=0.56, sheen=0.22,
        col_img=make_image(name + "_c", rgb, True),
        rgh_img=make_image(name + "_r", rgh, False),
        nrm_img=make_image(name + "_n", nrm, False),
        nrm_str=0.22,
    )


def make_fabric_mat(name, base_rgb, seed=11, weave_freq=52, rough=0.88):
    res = 256
    macro = tileable_fbm(res, octaves=3, seed=seed, base_freq=6)
    y = np.linspace(0, 1, res, endpoint=False)[:, None]
    x = np.linspace(0, 1, res, endpoint=False)[None, :]
    w = 0.5 + 0.25 * np.sin(x * math.tau * weave_freq) + 0.25 * np.sin(y * math.tau * weave_freq)
    h = 0.42 * macro + 0.58 * w
    rgb = np.clip(np.array(base_rgb)[None, None, :] * (0.91 + 0.16 * h)[..., None], 0, 1)
    rgh = np.clip(rough + (0.5 - h) * 0.12, 0.72, 0.98)
    nrm = height_to_normal(h, strength=2.2)
    return make_mat(
        name, base_rgb, roughness=rough, sheen=0.48,
        col_img=make_image(name + "_c", rgb, True),
        rgh_img=make_image(name + "_r", rgh, False),
        nrm_img=make_image(name + "_n", nrm, False),
        nrm_str=0.52,
    )


def make_hair_mat(name, base_rgb, seed=21):
    res = 256
    n = tileable_fbm(res, octaves=3, seed=seed, base_freq=8)
    x = np.linspace(0, 1, res, endpoint=False)[None, :]
    y = np.linspace(0, 1, res, endpoint=False)[:, None]
    strands = 0.5 + 0.5 * np.sin(x * math.tau * 76 + np.sin(y * math.tau * 3) * 1.4 + n * 4.0)
    rgb = np.clip(np.array(base_rgb)[None, None, :] * (0.76 + 0.46 * strands)[..., None], 0, 1)
    rgh = np.clip(0.46 + (1.0 - strands) * 0.26, 0.34, 0.78)
    nrm = height_to_normal(strands, strength=2.8)
    return make_mat(
        name, base_rgb, roughness=0.52, coat=0.22,
        col_img=make_image(name + "_c", rgb, True),
        rgh_img=make_image(name + "_r", rgh, False),
        nrm_img=make_image(name + "_n", nrm, False),
        nrm_str=0.55,
    )


# ---------------------------------------------------------------------------
# Sculpted Head (shared natural anatomy, faces Blender -Y!)
# ---------------------------------------------------------------------------

def build_head(parent, is_woman, m_skin, m_hair, m_lip, m_brow, m_sclera, m_iris, m_pupil, m_gold=None):
    # Natural shorter neck bridging collar (-0.06) smoothly up to jawline (0.075)
    neck_r = 0.045 if is_woman else 0.053
    make_loft("Neck", [
        (-0.075, neck_r * 1.48, neck_r * 1.25, 0, 0.006),
        (-0.025, neck_r * 1.06, neck_r * 1.04, 0, 0.004),
        (0.035,  neck_r * 0.96, neck_r * 0.98, 0, 0.002),
        (0.095,  neck_r * 1.06, neck_r * 1.08, 0, 0.000),
    ], segments=18, parent=parent, mat=m_skin)

    # Anatomically proportioned cranium + soft jawline + cheeks + recessed eye sockets
    h_w = 0.094 if is_woman else 0.100
    h_d = 0.104 if is_woman else 0.110
    h_h = 0.118 if is_woman else 0.124
    hc_z = 0.132 if is_woman else 0.140

    def head_deform(x, y, z):
        nx = x / h_w
        nz = z / h_h
        if nz < 0.05:
            t = max(0.0, (-nz + 0.05) / 1.05)
            jaw_narrow = 1.0 - (0.34 if is_woman else 0.24) * (t ** 1.35)
            x *= jaw_narrow
            if y < 0:
                y -= 0.008 * math.exp(-((nx * 2.1) ** 2 + ((nz + 0.78) * 3.0) ** 2))
        if y < 0:
            cheek = math.exp(-(((abs(nx) - 0.44) * 3.4) ** 2 + ((nz + 0.08) * 3.2) ** 2))
            y -= 0.007 * cheek
            brow = math.exp(-((nx * 1.5) ** 2 + ((nz - 0.24) * 5.2) ** 2))
            y -= 0.005 * brow
            eye_sock = math.exp(-(((abs(nx) - 0.34) * 4.5) ** 2 + ((nz - 0.08) * 5.5) ** 2))
            y += 0.007 * eye_sock
        if y > 0 and nz > -0.25:
            y *= 1.06
        return (x, y, z)

    make_sphere("HeadSculpt", 1.0, scale=(h_w, h_d, h_h), loc=(0, 0.0, hc_z),
                segs=28, rings=22, parent=parent, mat=m_skin, deform_fn=head_deform)

    # Ears
    for side, sx in (("L", -1), ("R", 1)):
        ear_x = sx * (h_w * 0.96)
        make_sphere(f"Ear_{side}", 1.0, scale=(0.011, 0.022, 0.032),
                    loc=(ear_x, 0.008, hc_z - 0.004),
                    rot=(0.12, 0.0, sx * -0.18), segs=12, rings=10, parent=parent, mat=m_skin)
        if is_woman and m_gold is not None:
            make_sphere(f"Earring_{side}", 0.006, loc=(ear_x + sx * 0.002, 0.004, hc_z - 0.036),
                        segs=10, rings=8, parent=parent, mat=m_gold)

    # Sculpted nose (bridge + tip + nostrils protruding cleanly forward toward -Y)
    nose_z = hc_z - 0.008
    nose_y = -h_d * 0.95
    make_loft("NoseBridge", [
        (nose_z + 0.030, 0.009, 0.010, 0, nose_y + 0.006),
        (nose_z + 0.006, 0.0105, 0.015, 0, nose_y - 0.004),
        (nose_z - 0.015, 0.013, 0.018, 0, nose_y - 0.012),
        (nose_z - 0.024, 0.0095, 0.011, 0, nose_y - 0.006),
    ], segments=12, parent=parent, mat=m_skin)
    for side, sx in (("L", -1), ("R", 1)):
        make_sphere(f"Nostril_{side}", 0.0075, scale=(1.1, 0.95, 0.78),
                    loc=(sx * 0.011, nose_y - 0.004, nose_z - 0.018),
                    segs=10, rings=8, parent=parent, mat=m_skin)

    # Natural smiling lips pushed cleanly in front of lower face contour
    mouth_z = hc_z - (0.054 if is_woman else 0.058)
    mouth_y = -h_d * 0.935
    lip_w = 0.026 if is_woman else 0.029
    make_tube("UpperLip", [
        (-lip_w, mouth_y + 0.013, mouth_z + 0.004, 0.55),
        (-lip_w * 0.4, mouth_y - 0.002, mouth_z + 0.0065, 1.0),
        (0.0, mouth_y + 0.000, mouth_z + 0.004, 0.85),
        (lip_w * 0.4, mouth_y - 0.002, mouth_z + 0.0065, 1.0),
        (lip_w, mouth_y + 0.013, mouth_z + 0.004, 0.55),
    ], radius=0.0056, parent=parent, mat=m_lip)
    make_tube("LowerLip", [
        (-lip_w * 0.86, mouth_y + 0.011, mouth_z - 0.002, 0.55),
        (0.0, mouth_y - 0.004, mouth_z - 0.0065, 1.2),
        (lip_w * 0.86, mouth_y + 0.011, mouth_z - 0.002, 0.55),
    ], radius=0.0062, parent=parent, mat=m_lip)

    # Expressive glossy eyes (clearly outside recessed socket)
    eye_z = hc_z + 0.013
    eye_x = 0.032 if is_woman else 0.035
    eye_y = -h_d * 0.855
    for side, sx in (("L", -1), ("R", 1)):
        ex = sx * eye_x
        make_sphere(f"Sclera_{side}", 0.0145, scale=(1.12, 0.78, 0.84),
                    loc=(ex, eye_y, eye_z), segs=14, rings=10, parent=parent, mat=m_sclera)
        make_sphere(f"Iris_{side}", 0.0092, scale=(1.0, 0.42, 1.0),
                    loc=(ex, eye_y - 0.0092, eye_z), segs=12, rings=8, parent=parent, mat=m_iris)
        make_sphere(f"Pupil_{side}", 0.0052, scale=(1.0, 0.35, 1.0),
                    loc=(ex, eye_y - 0.0112, eye_z), segs=10, rings=8, parent=parent, mat=m_pupil)
        make_tube(f"Eyelid_{side}", [
            (ex - 0.016, eye_y - 0.003, eye_z + 0.002, 0.7),
            (ex, eye_y - 0.012, eye_z + 0.010, 1.15),
            (ex + 0.016, eye_y - 0.003, eye_z + 0.002, 0.7),
        ], radius=0.0030 if is_woman else 0.0024, parent=parent, mat=m_brow)
        brow_z = eye_z + (0.025 if is_woman else 0.024)
        make_tube(f"Brow_{side}", [
            (ex - sx * 0.019, eye_y - 0.013, brow_z - 0.001, 0.9),
            (ex + sx * 0.003, eye_y - 0.017, brow_z + (0.0055 if is_woman else 0.0025), 1.05),
            (ex + sx * 0.021, eye_y - 0.006, brow_z - 0.002, 0.6),
        ], radius=0.0032 if is_woman else 0.0046, parent=parent, mat=m_brow)

    # Natural soft hairstyles framing temples cleanly (no earmuff/bump silhouette)
    if is_woman:
        make_sphere("HairCap", 1.0, scale=(h_w * 1.08, h_d * 1.12, h_h * 0.90),
                    loc=(0, 0.016, hc_z + 0.032), segs=26, rings=20,
                    parent=parent, mat=m_hair)
        for side, sx in (("L", -1), ("R", 1)):
            make_sphere(f"HairSide_{side}", 1.0, scale=(0.025, 0.066, 0.104),
                        loc=(sx * 0.080, 0.016, hc_z - 0.006),
                        rot=(0.12, sx * 0.10, sx * -0.14), segs=18, rings=14, parent=parent, mat=m_hair)
        make_sphere("HairBun", 1.0, scale=(0.064, 0.060, 0.058),
                    loc=(0, 0.118, hc_z - 0.022), segs=20, rings=16, parent=parent, mat=m_hair)
    else:
        make_sphere("HairCap", 1.0, scale=(h_w * 1.06, h_d * 1.12, h_h * 0.80),
                    loc=(0, 0.014, hc_z + 0.044), segs=26, rings=18, parent=parent, mat=m_hair)
        make_sphere("HairCrownSweep", 1.0, scale=(h_w * 1.01, h_d * 0.96, 0.052),
                    loc=(0, -0.004, hc_z + 0.098), rot=(0.16, 0, 0), segs=22, rings=14, parent=parent, mat=m_hair)
        for side, sx in (("L", -1), ("R", 1)):
            make_tube(f"Sideburn_{side}", [
                (sx * (h_w * 0.96), -0.014, hc_z + 0.044, 0.80),
                (sx * (h_w * 0.94), -0.008, hc_z - 0.008, 0.65),
            ], radius=0.011, parent=parent, mat=m_hair)


# ---------------------------------------------------------------------------
# Sculpted Hand (attached at elbow local origin -> palm & fingers near z = -0.25)
# ---------------------------------------------------------------------------

def build_hand(parent, side_sign, m_skin, is_woman):
    s = 0.88 if is_woman else 1.0
    # Palm centered around (0, 0, -0.245) facing inward toward body
    make_box(f"Palm_{side_sign}", (0.026 * s, 0.068 * s, 0.072 * s),
             loc=(0, 0, -0.238), bevel_w=0.009, parent=parent, mat=m_skin)
    # 4 subtly curved natural fingers
    for i, fy in enumerate((-0.024, -0.008, 0.008, 0.024)):
        flen = (0.056 if i in (1, 2) else 0.046) * s
        make_loft(f"Finger_{side_sign}_{i}", [
            (-0.268, 0.008 * s, 0.008 * s, 0, fy * s),
            (-0.268 - flen * 0.55, 0.007 * s, 0.007 * s, side_sign * -0.004, fy * s),
            (-0.268 - flen, 0.0055 * s, 0.0055 * s, side_sign * -0.010, fy * s),
        ], segments=8, parent=parent, mat=m_skin)
    # Thumb angled forward toward -Y
    make_loft(f"Thumb_{side_sign}", [
        (-0.228, 0.009 * s, 0.009 * s, side_sign * -0.005, -0.032 * s),
        (-0.255, 0.0075 * s, 0.0075 * s, side_sign * -0.009, -0.046 * s),
        (-0.275, 0.006 * s, 0.006 * s, side_sign * -0.009, -0.050 * s),
    ], segments=8, parent=parent, mat=m_skin)


# ---------------------------------------------------------------------------
# Export helper
# ---------------------------------------------------------------------------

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
    tris = 0
    for o in bpy.data.objects:
        if o.type == "MESH":
            deps = bpy.context.evaluated_depsgraph_get()
            ev = o.evaluated_get(deps)
            m = ev.to_mesh()
            tris += sum(max(0, len(p.vertices) - 2) for p in m.polygons)
            ev.to_mesh_clear()
    print(f"[EXPORT] {filename}: {os.path.getsize(path)/1024:.1f} KB, ~{tris:,} tris")


# ---------------------------------------------------------------------------
# 1. HER (couple_her.glb) -- Warm Cream Linen Wrap Midi Dress
# ---------------------------------------------------------------------------

def build_her():
    clear_scene()
    m_skin = make_skin_mat("HerSkin", (0.76, 0.56, 0.42), seed=3)
    m_hair = make_hair_mat("HerHair", (0.09, 0.052, 0.035), seed=21)
    m_dress = make_fabric_mat("CreamLinenDress", (0.90, 0.85, 0.77), seed=11, rough=0.88)
    m_sash = make_fabric_mat("DressSash", (0.78, 0.71, 0.61), seed=14, rough=0.86)
    m_sandal = make_mat("TanLeatherSandal", (0.42, 0.27, 0.17), roughness=0.52, coat=0.15)
    m_lip = make_mat("HerLip", (0.56, 0.26, 0.23), roughness=0.42, coat=0.28)
    m_brow = make_mat("HerBrow", (0.09, 0.052, 0.035), roughness=0.68)
    m_sclera = make_mat("Sclera", (0.95, 0.94, 0.92), roughness=0.16, coat=0.6)
    m_iris = make_mat("Iris", (0.14, 0.08, 0.04), roughness=0.14, coat=0.88)
    m_pupil = make_mat("Pupil", (0.02, 0.02, 0.02), roughness=0.06, coat=0.95)
    m_gold = make_mat("WarmGold", (0.82, 0.65, 0.35), roughness=0.22, metallic=0.94)

    g_head = make_group("HEAD")
    g_torso = make_group("TORSO")
    g_skirt = make_group("SKIRT")
    g_thL, g_thR = make_group("THIGH_L"), make_group("THIGH_R")
    g_shL, g_shR = make_group("SHIN_L"), make_group("SHIN_R")
    g_uaL, g_uaR = make_group("UARM_L"), make_group("UARM_R")
    g_faL, g_faR = make_group("FARM_L"), make_group("FARM_R")

    build_head(g_head, True, m_skin, m_hair, m_lip, m_brow, m_sclera, m_iris, m_pupil, m_gold)

    # Torso: tailored wrap linen bodice with gentle trapezius slope & natural V-neck
    def bodice_shaper(a):
        return (1.0, 1.0 + 0.06 * math.sin(a * 2.0), 0.0)
    make_loft("Bodice", [
        (-0.06, 0.165, 0.118, 0, 0.0),
        (0.06,  0.142, 0.105, 0, 0.0),
        (0.16,  0.126, 0.095, 0, 0.0),
        (0.28,  0.152, 0.112, 0, -0.008),
        (0.40,  0.166, 0.122, 0, -0.012, bodice_shaper),
        (0.495, 0.194, 0.098, 0, 0.0),
        (0.545, 0.132, 0.082, 0, 0.0),
        (0.575, 0.084, 0.068, 0, 0.0),
    ], segments=24, parent=g_torso, mat=m_dress)
    # Soft flush wrap neckline skin + gold pendant
    make_sphere("VNeckSkin", 1.0, scale=(0.044, 0.018, 0.050),
                loc=(0, -0.080, 0.522), rot=(0.30, 0, 0), parent=g_torso, mat=m_skin)
    make_tube("Necklace", [
        (-0.052, -0.042, 0.556, 1.0),
        (0.0, -0.088, 0.498, 1.0),
        (0.052, -0.042, 0.556, 1.0),
    ], radius=0.0022, parent=g_torso, mat=m_gold)
    # Tailored fabric waist sash belt + side bow tie
    make_loft("WaistSash", [
        (0.135, 0.134, 0.102),
        (0.165, 0.132, 0.100),
        (0.195, 0.135, 0.102),
    ], segments=22, parent=g_torso, mat=m_sash)
    for dt in (-0.015, 0.018):
        make_tube(f"SashTail_{dt:.3f}", [
            (0.095, -0.072, 0.165, 1.0),
            (0.112 + dt, -0.092, 0.095, 1.15),
            (0.125 + dt * 1.4, -0.098, 0.015, 0.9),
        ], radius=0.011, parent=g_torso, mat=m_sash)

    # Draped pleated wrap midi skirt (attached to SKIRT -> hides cleanly when seated!)
    def pleat_shaper(a):
        p = 1.0 + 0.048 * math.sin(a * 9.0)
        return (p, p, 0.0)
    make_loft("MidiSkirt", [
        (-0.46, 0.285, 0.245, 0, 0.0, pleat_shaper),
        (-0.32, 0.258, 0.215, 0, 0.0, pleat_shaper),
        (-0.14, 0.222, 0.175, 0, 0.0, pleat_shaper),
        (0.04,  0.175, 0.132, 0, 0.0),
        (0.165, 0.132, 0.100, 0, 0.0),
    ], segments=32, parent=g_skirt, mat=m_dress, cap_bot=False)

    # Thighs (wearing linen dress wrap so seated pose stays dressed!) & shins (bare ankle + sandal)
    for side, g_th, g_sh in ((-1, g_thL, g_shL), (1, g_thR, g_shR)):
        make_loft(f"Thigh_{side}", [
            (0.055,  0.074, 0.076),
            (-0.08,  0.078, 0.080),
            (-0.24,  0.068, 0.070),
            (-0.39,  0.058, 0.060),
            (-0.425, 0.052, 0.054),
        ], segments=18, parent=g_th, mat=m_dress)
        # Calf & ankle (knee at 0 -> ankle at -0.39 -> sole at -0.44)
        make_loft(f"Shin_{side}", [
            (0.025,  0.050, 0.052),
            (-0.09,  0.054, 0.057, 0, 0.008),
            (-0.22,  0.045, 0.048, 0, 0.006),
            (-0.35,  0.032, 0.035),
            (-0.415, 0.032, 0.040, 0, -0.006),
        ], segments=16, parent=g_sh, mat=m_skin)
        # Foot + warm tan leather flat sandal resting flush on y = 0 (-0.44)!
        make_sphere(f"Foot_{side}", 1.0, scale=(0.040, 0.098, 0.028),
                    loc=(0, -0.048, -0.414), segs=14, rings=10, parent=g_sh, mat=m_skin)
        make_box(f"SandalSole_{side}", (0.082, 0.210, 0.014),
                 loc=(0, -0.048, -0.433), bevel_w=0.005, parent=g_sh, mat=m_sandal)
        make_box(f"SandalStrap_{side}", (0.084, 0.042, 0.036),
                 loc=(0, -0.068, -0.412), bevel_w=0.006, parent=g_sh, mat=m_sandal)

    # Smoothly blended linen elbow sleeves (tucked into shoulders, no pad bump)
    for side, g_ua, g_fa in ((-1, g_uaL, g_faL), (1, g_uaR, g_faR)):
        make_sphere(f"ShoulderCap_{side}", 1.0, scale=(0.050, 0.052, 0.050),
                    loc=(side * -0.024, 0, -0.016), segs=16, rings=12, parent=g_ua, mat=m_dress)
        make_loft(f"UpperArm_{side}", [
            (-0.008, 0.050, 0.050, side * -0.014, 0),
            (-0.07,  0.052, 0.053),
            (-0.16,  0.048, 0.048),
            (-0.25,  0.044, 0.044),
            (-0.285, 0.038, 0.038),
        ], segments=16, parent=g_ua, mat=m_dress)
        make_loft(f"Forearm_{side}", [
            (0.02,   0.038, 0.038),
            (-0.08,  0.034, 0.035),
            (-0.17,  0.026, 0.028),
            (-0.215, 0.023, 0.025),
        ], segments=14, parent=g_fa, mat=m_skin)
        build_hand(g_fa, side, m_skin, is_woman=True)

    export_glb("couple_her.glb")


# ---------------------------------------------------------------------------
# 2. HIM (couple_him.glb) -- Sage-Olive Linen Shirt, Taupe Chinos, Loafers
# ---------------------------------------------------------------------------

def build_him():
    clear_scene()
    m_skin = make_skin_mat("HimSkin", (0.69, 0.50, 0.37), seed=9)
    m_hair = make_hair_mat("HimHair", (0.075, 0.048, 0.035), seed=27)
    m_shirt = make_fabric_mat("SageLinenShirt", (0.42, 0.48, 0.39), seed=19, rough=0.88)
    m_chino = make_fabric_mat("TaupeChino", (0.29, 0.24, 0.20), seed=31, rough=0.89)
    m_leather = make_mat("EspressoLeather", (0.18, 0.11, 0.08), roughness=0.46, coat=0.20)
    m_brass = make_mat("BeltBrass", (0.78, 0.62, 0.34), roughness=0.26, metallic=0.92)
    m_btn = make_mat("WoodButton", (0.42, 0.32, 0.22), roughness=0.55)
    m_lip = make_mat("HimLip", (0.50, 0.28, 0.24), roughness=0.50)
    m_brow = make_mat("HimBrow", (0.075, 0.048, 0.035), roughness=0.72)
    m_sclera = make_mat("Sclera", (0.94, 0.93, 0.91), roughness=0.16, coat=0.6)
    m_iris = make_mat("Iris", (0.12, 0.07, 0.04), roughness=0.14, coat=0.88)
    m_pupil = make_mat("Pupil", (0.02, 0.02, 0.02), roughness=0.06, coat=0.95)

    g_head = make_group("HEAD")
    g_torso = make_group("TORSO")
    g_thL, g_thR = make_group("THIGH_L"), make_group("THIGH_R")
    g_shL, g_shR = make_group("SHIN_L"), make_group("SHIN_R")
    g_uaL, g_uaR = make_group("UARM_L"), make_group("UARM_R")
    g_faL, g_faR = make_group("FARM_L"), make_group("FARM_R")

    build_head(g_head, False, m_skin, m_hair, m_lip, m_brow, m_sclera, m_iris, m_pupil)

    # Relaxed structured linen shirt torso + crisp collar + button placket + leather belt
    make_loft("ShirtTorso", [
        (-0.02, 0.172, 0.122),  # hip overlap above trousers
        (0.06,  0.168, 0.122),
        (0.20,  0.174, 0.124),
        (0.36,  0.194, 0.132, 0, -0.008),
        (0.49,  0.214, 0.116),  # broad natural shoulders
        (0.555, 0.118, 0.088),
    ], segments=24, parent=g_torso, mat=m_shirt)
    # Tapered trouser pelvis blending seamlessly into upper thighs
    make_loft("Pelvis", [
        (-0.075, 0.148, 0.104, 0, 0.004),
        (0.02,   0.172, 0.122),
    ], segments=20, parent=g_torso, mat=m_chino)
    make_loft("Belt", [
        (-0.005, 0.176, 0.126),
        (0.032,  0.176, 0.126),
    ], segments=22, parent=g_torso, mat=m_leather)
    make_box("BeltBuckle", (0.044, 0.014, 0.038), loc=(0, -0.127, 0.013),
             bevel_w=0.003, parent=g_torso, mat=m_brass)
    # Structured folded shirt collar + crisp continuous button placket
    make_loft("Collar", [
        (0.54,  0.096, 0.088),
        (0.585, 0.086, 0.084),
    ], segments=18, parent=g_torso, mat=m_shirt, cap_top=False, cap_bot=False)
    make_box("Placket", (0.032, 0.014, 0.42), loc=(0, -0.130, 0.30),
             bevel_w=0.004, parent=g_torso, mat=m_shirt)
    for bz in (0.14, 0.22, 0.30, 0.38, 0.46, 0.51):
        make_sphere(f"Btn_{bz:.2f}", 0.0055, loc=(0, -0.138, bz), segs=10, rings=8,
                    parent=g_torso, mat=m_btn)

    # Tailored warm-taupe chino trousers + espresso suede loafers
    for side, g_th, g_sh in ((-1, g_thL, g_shL), (1, g_thR, g_shR)):
        make_loft(f"ChinoThigh_{side}", [
            (0.055,  0.086, 0.088),
            (-0.10,  0.088, 0.090),
            (-0.26,  0.078, 0.080),
            (-0.40,  0.068, 0.070),
            (-0.435, 0.060, 0.062),
        ], segments=18, parent=g_th, mat=m_chino)
        make_loft(f"ChinoShin_{side}", [
            (0.028,  0.062, 0.064),
            (-0.10,  0.064, 0.066),
            (-0.25,  0.055, 0.058),
            (-0.37,  0.048, 0.050),
        ], segments=16, parent=g_sh, mat=m_chino)
        # Rolled cuff lip + hint of bare ankle
        make_loft(f"Cuff_{side}", [
            (-0.355, 0.053, 0.055),
            (-0.382, 0.053, 0.055),
        ], segments=16, parent=g_sh, mat=m_chino)
        make_loft(f"Ankle_{side}", [
            (-0.37, 0.036, 0.038),
            (-0.42, 0.036, 0.042, 0, -0.004),
        ], segments=14, parent=g_sh, mat=m_skin)
        # Sculpted espresso suede loafer resting flush on floor (-0.44)!
        make_sphere(f"LoaferUpper_{side}", 1.0, scale=(0.048, 0.118, 0.036),
                    loc=(0, -0.052, -0.408), segs=16, rings=10, parent=g_sh, mat=m_leather)
        make_box(f"LoaferSole_{side}", (0.092, 0.236, 0.016),
                 loc=(0, -0.052, -0.432), bevel_w=0.005, parent=g_sh, mat=m_leather)

    # Smoothly blended linen shirt sleeves & rolled cuff
    for side, g_ua, g_fa in ((-1, g_uaL, g_faL), (1, g_uaR, g_faR)):
        make_sphere(f"ShoulderCap_{side}", 1.0, scale=(0.056, 0.058, 0.054),
                    loc=(side * -0.026, 0, -0.018), segs=16, rings=12, parent=g_ua, mat=m_shirt)
        make_loft(f"ShirtSleeve_{side}", [
            (-0.008, 0.056, 0.056, side * -0.016, 0),
            (-0.07,  0.060, 0.060),
            (-0.16,  0.056, 0.056),
            (-0.26,  0.052, 0.052),
            (-0.285, 0.056, 0.056),
        ], segments=16, parent=g_ua, mat=m_shirt)
        make_loft(f"Forearm_{side}", [
            (0.02,   0.044, 0.044),
            (-0.08,  0.041, 0.042),
            (-0.17,  0.032, 0.034),
            (-0.215, 0.028, 0.030),
        ], segments=14, parent=g_fa, mat=m_skin)
        build_hand(g_fa, side, m_skin, is_woman=False)

    export_glb("couple_him.glb")


if __name__ == "__main__":
    print("=== Sculpting Articulated Couple GLBs with Blender", bpy.app.version_string, "===")
    build_her()
    build_him()
    print("=== Done ===")
