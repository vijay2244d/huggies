"""
Sculpts & exports three lightweight, photo-ready hero .glb furniture assets
for "Our Future Home" using Blender 5.3.1 headless Python + numpy PBR textures:

  1. public/models/custom/sofa.glb     (3.32m oatmeal boucle sofa, facing +Y in Blender -> -Z in glTF -> -X West toward TV)
  2. public/models/custom/bed.glb      (2.16m oak platform bed + wrinkled linen duvet + Euro shams, head at +X East)
  3. public/models/custom/espresso.glb (0.36m charcoal/bronze La Marzocco-style espresso machine, front -Y -> +Z glTF -> -X West)

Run with:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python scripts/blender_build_hero_assets.py
"""

import math
import os
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT_DIR = os.path.join(ROOT, "public", "models", "custom")
os.makedirs(OUT_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Scene & Mesh helpers (Blender 5.x compatible)
# ---------------------------------------------------------------------------

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    # Remove any leftover images
    for img in list(bpy.data.images):
        bpy.data.images.remove(img)


def set_smooth(obj):
    mesh = obj.data
    n = len(mesh.polygons)
    if n:
        mesh.polygons.foreach_set("use_smooth", [True] * n)
    mesh.update()


def add_uv_box_projection(obj, scale_per_meter=1.0):
    """Triplanar/box UV projection in object-space meters (fast, seam-free, no Edit mode flicker)."""
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uv_layer = mesh.uv_layers.active.data
    sx, sy, sz = obj.scale
    verts = mesh.vertices
    for poly in mesh.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            v = verts[mesh.loops[li].vertex_index].co
            vx, vy, vz = v.x * sx, v.y * sy, v.z * sz
            if az >= ax and az >= ay:
                uv_layer[li].uv = (vx * scale_per_meter, vy * scale_per_meter)
            elif ax >= ay:
                uv_layer[li].uv = (vy * scale_per_meter, vz * scale_per_meter)
            else:
                uv_layer[li].uv = (vx * scale_per_meter, vz * scale_per_meter)


def link_obj(obj, parent=None):
    bpy.context.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def make_empty(name, loc=(0, 0, 0)):
    em = bpy.data.objects.new(name, None)
    em.location = loc
    bpy.context.collection.objects.link(em)
    return em


def assign_mat(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def add_subdiv(obj, levels=2):
    mod = obj.modifiers.new("Subdiv", type="SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    return mod


def add_bevel(obj, width=0.012, segments=2):
    mod = obj.modifiers.new("Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(32)
    return mod


def apply_transform(obj):
    mb = obj.matrix_basis.copy()
    obj.data.transform(mb)
    obj.matrix_basis = Matrix.Identity(4)
    obj.data.update()


def create_rounded_block(name, size, loc=(0, 0, 0), rot=(0, 0, 0), bevel_w=0.025,
                         bevel_seg=3, subdiv=1, mat=None, uv_scale=1.6,
                         deform_fn=None, cuts=(4, 4, 2)):
    """Creates a clean quad-topology block with subdivision cuts, optional sculpting deform_fn."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)

    # Edge cuts along each axis for clean organic sculpting
    nx, ny, nz = cuts
    if nx > 1 or ny > 1 or nz > 1:
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=max(nx, ny, nz), use_grid_fill=True)

    if bevel_w > 0:
        # Lightly bevel original corners if not heavily subdivided
        pass

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    link_obj(obj)

    if deform_fn is not None:
        for v in mesh.vertices:
            v.co = Vector(deform_fn(v.co.x, v.co.y, v.co.z, size))
        mesh.update()

    if bevel_w > 0 and max(cuts) <= 1:
        add_bevel(obj, width=bevel_w, segments=bevel_seg)
    if subdiv > 0:
        add_subdiv(obj, levels=subdiv)

    add_uv_box_projection(obj, scale_per_meter=uv_scale)
    set_smooth(obj)
    if mat:
        assign_mat(obj, mat)
    return obj


def create_cushion(name, size, loc=(0, 0, 0), rot=(0, 0, 0), crown=0.032,
                   pinch=0.84, wrinkle_amp=0.005, wrinkle_seed=0.0,
                   mat=None, uv_scale=1.8, cuts=5, subdiv=1):
    """Creates a plump, crowned upholstery cushion with gently pinched seam edges."""
    sx, sy, sz = size
    hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5

    def deform(x, y, z, _sz):
        nx = np.clip(x / max(hx, 1e-5), -1.0, 1.0)
        ny = np.clip(y / max(hy, 1e-5), -1.0, 1.0)
        nz = np.clip(z / max(hz, 1e-5), -1.0, 1.0)

        # Smooth pillow dome across top/bottom faces
        dome_x = max(0.0, 1.0 - nx * nx * 0.88)
        dome_y = max(0.0, 1.0 - ny * ny * 0.88)
        dome = math.sqrt(dome_x * dome_y)

        # Subtle outward puff at sides, pinched top/bottom seam edge
        edge_r = math.sqrt(max(0.0, 1.0 - nz * nz * 0.65))
        side_puff = 1.0 + 0.045 * edge_r * (1.0 - abs(nx * ny) * 0.45)
        seam_pull = pinch + (1.0 - pinch) * (1.0 - abs(nz) ** 2.2)

        px = x * side_puff * (0.985 + 0.015 * seam_pull)
        py = y * side_puff * (0.985 + 0.015 * seam_pull)
        pz = z * (0.86 + 0.24 * dome) + math.copysign(crown * dome * (abs(nz) ** 0.7), z)

        # Natural subtle upholstery ripples on top face
        if wrinkle_amp > 0 and z > -hz * 0.2:
            w = (
                math.sin(x * 11.5 + y * 5.2 + wrinkle_seed) * 0.55
                + math.cos(y * 13.0 - x * 6.8 + wrinkle_seed * 1.7) * 0.45
            )
            pz += w * wrinkle_amp * dome
        return (px, py, pz)

    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    link_obj(obj)

    for v in mesh.vertices:
        v.co = Vector(deform(v.co.x, v.co.y, v.co.z, size))
    mesh.update()

    if subdiv > 0:
        add_subdiv(obj, levels=subdiv)
    add_uv_box_projection(obj, scale_per_meter=uv_scale)
    set_smooth(obj)
    if mat:
        assign_mat(obj, mat)
    return obj


def create_pillow(name, width, height, depth, loc=(0, 0, 0), rot=(0, 0, 0),
                  seed=0.0, mat=None, uv_scale=2.2):
    """Creates a realistic pinched-seam throw or sleeping pillow."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((width, depth, height)), verts=bm.verts)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=5, use_grid_fill=True)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    hw, hd, hh = width * 0.5, depth * 0.5, height * 0.5
    for v in mesh.vertices:
        nx = v.co.x / max(hw, 1e-5)
        nz = v.co.z / max(hh, 1e-5)
        ny = v.co.y / max(hd, 1e-5)
        # Soft corner ears + pinched perimeter seam
        rx = max(0.0, 1.0 - nx * nx)
        rz = max(0.0, 1.0 - nz * nz)
        puff = math.pow(rx * rz, 0.52)
        ear = 1.0 + 0.055 * (abs(nx) * abs(nz)) ** 1.4
        crease = (
            math.sin(nx * 5.2 + nz * 2.8 + seed) * 0.008
            + math.cos(nz * 4.5 - nx * 3.1 + seed * 1.3) * 0.006
        )
        v.co.x *= ear
        v.co.z *= ear
        v.co.y = math.copysign(hd * (0.09 + 0.96 * puff), ny) + crease * puff

    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    link_obj(obj)
    add_subdiv(obj, levels=1)
    add_uv_box_projection(obj, scale_per_meter=uv_scale)
    set_smooth(obj)
    if mat:
        assign_mat(obj, mat)
    return obj


def create_piping_loop(name, size, loc=(0, 0, 0), rot=(0, 0, 0), z_offset=0.0,
                       radius=0.007, corner_r=0.06, mat=None):
    """Creates a neat tailored upholstery piping cord loop around a cushion perimeter."""
    sx, sy, _ = size
    hx, hy = sx * 0.5 - 0.012, sy * 0.5 - 0.012
    cr = min(corner_r, hx * 0.45, hy * 0.45)

    pts = []
    segs = 5
    corners = [
        (hx - cr, hy - cr, 0.0),
        (-hx + cr, hy - cr, math.pi * 0.5),
        (-hx + cr, -hy + cr, math.pi),
        (hx - cr, -hy + cr, math.pi * 1.5),
    ]
    for cx, cy, a0 in corners:
        for i in range(segs):
            a = a0 + (i / segs) * math.pi * 0.5
            pts.append((cx + math.cos(a) * cr, cy + math.sin(a) * cr, z_offset))

    curve = bpy.data.curves.new(name, type="CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = 2
    spline = curve.splines.new("POLY")
    spline.points.add(len(pts) - 1)
    for i, (px, py, pz) in enumerate(pts):
        spline.points[i].co = (px, py, pz, 1.0)
    spline.use_cyclic_u = True

    cobj = bpy.data.objects.new(name, curve)
    cobj.location = loc
    cobj.rotation_euler = rot
    bpy.context.collection.objects.link(cobj)

    # Convert curve to mesh so glTF exports it cleanly
    deps = bpy.context.evaluated_depsgraph_get()
    eval_obj = cobj.evaluated_get(deps)
    mesh = bpy.data.meshes.new_from_object(eval_obj)
    mesh.name = name + "_Mesh"
    bpy.data.objects.remove(cobj, do_unlink=True)
    bpy.data.curves.remove(curve, do_unlink=True)

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    link_obj(obj)
    set_smooth(obj)
    if mat:
        assign_mat(obj, mat)
    return obj


def create_cylinder(name, radius, depth, verts=28, loc=(0, 0, 0), rot=(0, 0, 0),
                    mat=None, uv_scale=2.0, bevel_w=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=verts,
        radius1=radius, radius2=radius, depth=depth
    )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    link_obj(obj)
    if bevel_w > 0:
        add_bevel(obj, width=bevel_w, segments=2)
    add_uv_box_projection(obj, scale_per_meter=uv_scale)
    set_smooth(obj)
    if mat:
        assign_mat(obj, mat)
    return obj


def create_lathe(name, profile_rz, segments=28, loc=(0, 0, 0), rot=(0, 0, 0),
                 mat=None, uv_scale=3.0):
    """Spins a (radius, z) profile around the local Z axis (great for espresso cups, saucers, handles)."""
    bm = bmesh.new()
    rings = []
    for r, z in profile_rz:
        ring = []
        for s in range(segments):
            a = (s / segments) * math.tau
            ring.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)))
        rings.append(ring)

    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(segments):
            sn = (s + 1) % segments
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

    # Cap bottom if open radius > 0
    if profile_rz[0][0] > 1e-4:
        bm.faces.new(list(reversed(rings[0])))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    link_obj(obj)
    add_uv_box_projection(obj, scale_per_meter=uv_scale)
    set_smooth(obj)
    if mat:
        assign_mat(obj, mat)
    return obj


def create_tube(name, points, radius=0.008, bevel_res=3, loc=(0, 0, 0), mat=None):
    """Creates a smooth bent stainless/oak tube (for steam wand, espresso rail, cup handles)."""
    curve = bpy.data.curves.new(name, type="CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = bevel_res
    spline = curve.splines.new("NURBS")
    spline.points.add(len(points) - 1)
    for i, (px, py, pz) in enumerate(points):
        spline.points[i].co = (px, py, pz, 1.0)
    spline.use_endpoint_u = True

    cobj = bpy.data.objects.new(name, curve)
    cobj.location = loc
    bpy.context.collection.objects.link(cobj)

    deps = bpy.context.evaluated_depsgraph_get()
    eval_obj = cobj.evaluated_get(deps)
    mesh = bpy.data.meshes.new_from_object(eval_obj)
    mesh.name = name + "_Mesh"
    bpy.data.objects.remove(cobj, do_unlink=True)
    bpy.data.curves.remove(curve, do_unlink=True)

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    link_obj(obj)
    set_smooth(obj)
    if mat:
        assign_mat(obj, mat)
    return obj


# ---------------------------------------------------------------------------
# Procedural Seamless PBR Texture Generators (numpy -> packed bpy Image)
# ---------------------------------------------------------------------------

def tileable_fbm(res, octaves=4, seed=42, base_freq=4):
    rng = np.random.default_rng(seed)
    y = np.linspace(0, 1, res, endpoint=False)[:, None]
    x = np.linspace(0, 1, res, endpoint=False)[None, :]
    acc = np.zeros((res, res), dtype=np.float32)
    amp = 0.5
    norm = 0.0
    for o in range(octaves):
        f = base_freq * (2 ** o)
        grid = rng.random((f, f), dtype=np.float32)
        gx = (x * f)
        gy = (y * f)
        ix = np.floor(gx).astype(np.int32) % f
        iy = np.floor(gy).astype(np.int32) % f
        fx = gx - np.floor(gx)
        fy = gy - np.floor(gy)
        sx = fx * fx * (3 - 2 * fx)
        sy = fy * fy * (3 - 2 * fy)
        ix1 = (ix + 1) % f
        iy1 = (iy + 1) % f
        v00 = grid[iy, ix]
        v10 = grid[iy, ix1]
        v01 = grid[iy1, ix]
        v11 = grid[iy1, ix1]
        val = (v00 * (1 - sx) + v10 * sx) * (1 - sy) + (v01 * (1 - sx) + v11 * sx) * sy
        acc += val * amp
        norm += amp
        amp *= 0.5
    return acc / max(norm, 1e-6)


def height_to_normal(h, strength=2.4):
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * strength
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * strength
    nx = -dx
    ny = -dy
    nz = np.ones_like(h)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-8
    rgb = np.stack([(nx / ln) * 0.5 + 0.5, (ny / ln) * 0.5 + 0.5, (nz / ln) * 0.5 + 0.5], axis=-1)
    return np.clip(rgb, 0.0, 1.0)


def make_bpy_image(name, rgb_or_gray, is_srgb=True):
    """Creates a packed Blender image from a HxWx3 or HxW float32 array in [0, 1]."""
    arr = np.asarray(rgb_or_gray, dtype=np.float32)
    if arr.ndim == 2:
        arr = np.stack([arr, arr, arr], axis=-1)
    h, w, _ = arr.shape
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., :3] = np.clip(arr, 0.0, 1.0)

    img = bpy.data.images.new(name=name, width=w, height=h, alpha=False)
    img.colorspace_settings.name = "sRGB" if is_srgb else "Non-Color"
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    return img


def make_pbr_mat(name, base_rgb, roughness_val=0.8, metallic=0.0,
                 color_img=None, normal_img=None, rough_img=None,
                 normal_strength=0.65, sheen=0.0, coat=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    bsdf.inputs["Base Color"].default_value = (*base_rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness_val
    bsdf.inputs["Metallic"].default_value = metallic
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = sheen
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat

    if color_img is not None:
        tex_c = nt.nodes.new("ShaderNodeTexImage")
        tex_c.image = color_img
        nt.links.new(tex_c.outputs["Color"], bsdf.inputs["Base Color"])

    if rough_img is not None:
        tex_r = nt.nodes.new("ShaderNodeTexImage")
        tex_r.image = rough_img
        nt.links.new(tex_r.outputs["Color"], bsdf.inputs["Roughness"])

    if normal_img is not None:
        tex_n = nt.nodes.new("ShaderNodeTexImage")
        tex_n.image = normal_img
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = normal_strength
        nt.links.new(tex_n.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def make_boucle_material(name, base_rgb=(0.82, 0.78, 0.72), contrast=0.11,
                         rough_base=0.88, seed=11, normal_strength=0.85):
    res = 256
    coarse = tileable_fbm(res, octaves=4, seed=seed, base_freq=8)
    loops = tileable_fbm(res, octaves=3, seed=seed + 7, base_freq=32)
    y = np.arange(res)[:, None]
    x = np.arange(res)[None, :]
    weave = 0.5 + 0.5 * np.sin(x * 0.62) * np.sin(y * 0.62)
    height = np.clip(0.36 * coarse + 0.44 * loops + 0.20 * weave, 0.0, 1.0)

    c_mod = 1.0 - contrast * 0.5 + contrast * height
    rgb = np.stack([
        base_rgb[0] * c_mod,
        base_rgb[1] * c_mod,
        base_rgb[2] * (c_mod * 0.995 + 0.005),
    ], axis=-1)
    # Warm subtle fiber speckle
    rgb += (loops[..., None] - 0.5) * 0.04
    rgb = np.clip(rgb, 0.0, 1.0)

    rough = np.clip(rough_base + (0.5 - height) * 0.14, 0.68, 0.98)
    normal = height_to_normal(height, strength=3.4)

    return make_pbr_mat(
        name,
        base_rgb,
        roughness_val=rough_base,
        color_img=make_bpy_image(name + "_col", rgb, True),
        rough_img=make_bpy_image(name + "_rgh", rough, False),
        normal_img=make_bpy_image(name + "_nrm", normal, False),
        normal_strength=normal_strength,
        sheen=0.35,
    )


def make_linen_material(name, base_rgb=(0.90, 0.87, 0.82), seed=23, normal_strength=0.6):
    res = 256
    macro = tileable_fbm(res, octaves=4, seed=seed, base_freq=4)
    y = np.linspace(0, 1, res, endpoint=False)[:, None]
    x = np.linspace(0, 1, res, endpoint=False)[None, :]
    warp = 0.5 + 0.5 * np.sin(x * math.tau * 64 + macro * 0.8)
    weft = 0.5 + 0.5 * np.sin(y * math.tau * 64 + macro * 0.6)
    weave = 0.5 * warp + 0.5 * weft
    height = 0.45 * macro + 0.55 * weave

    mod = 0.93 + 0.13 * height
    rgb = np.clip(np.array(base_rgb)[None, None, :] * mod[..., None], 0.0, 1.0)
    rough = np.clip(0.84 + (0.5 - height) * 0.16, 0.68, 0.98)
    normal = height_to_normal(height, strength=2.6)

    return make_pbr_mat(
        name,
        base_rgb,
        roughness_val=0.86,
        color_img=make_bpy_image(name + "_col", rgb, True),
        rough_img=make_bpy_image(name + "_rgh", rough, False),
        normal_img=make_bpy_image(name + "_nrm", normal, False),
        normal_strength=normal_strength,
        sheen=0.4,
    )


def make_oak_material(name, base_rgb=(0.66, 0.52, 0.38), seed=31):
    res = 256
    n = tileable_fbm(res, octaves=4, seed=seed, base_freq=4)
    y = np.linspace(0, 1, res, endpoint=False)[:, None]
    x = np.linspace(0, 1, res, endpoint=False)[None, :]
    # Horizontal wood grain flow (longitudinal along board U)
    rings = 0.5 + 0.5 * np.sin((y * 14.0 + n * 4.2 + np.sin(x * math.tau * 2) * 0.25) * math.tau * 0.5)
    fine = 0.5 + 0.5 * np.sin((y * 88.0 + n * 9.0))
    grain = 0.58 * rings + 0.24 * fine + 0.18 * n

    c_dark = np.array(base_rgb) * 0.78
    c_light = np.clip(np.array(base_rgb) * 1.10, 0.0, 1.0)
    rgb = c_dark[None, None, :] * (1.0 - grain[..., None]) + c_light[None, None, :] * grain[..., None]
    rough = np.clip(0.42 + (1.0 - grain) * 0.22, 0.32, 0.70)
    normal = height_to_normal(grain, strength=1.5)

    return make_pbr_mat(
        name,
        base_rgb,
        roughness_val=0.48,
        color_img=make_bpy_image(name + "_col", rgb, True),
        rough_img=make_bpy_image(name + "_rgh", rough, False),
        normal_img=make_bpy_image(name + "_nrm", normal, False),
        normal_strength=0.45,
        coat=0.12,
    )


def make_gauge_dial_material():
    res = 256
    yy, xx = np.mgrid[0:res, 0:res]
    cx, cy = res * 0.5, res * 0.5
    dx = (xx - cx) / (res * 0.5)
    dy = (yy - cy) / (res * 0.5)
    r = np.sqrt(dx * dx + dy * dy)
    ang = np.arctan2(dy, dx)

    rgb = np.ones((res, res, 3), dtype=np.float32) * np.array([0.94, 0.91, 0.85], dtype=np.float32)
    # Outer brass-dark bezel edge
    rgb[r > 0.88] = [0.12, 0.11, 0.10]
    # Green brew-pressure arc around 8-10 bar
    arc = (r > 0.64) & (r < 0.76) & (ang > -1.2) & (ang < 0.4)
    rgb[arc] = [0.22, 0.52, 0.34]
    # Red zone
    rarc = (r > 0.64) & (r < 0.76) & (ang >= 0.4) & (ang < 1.1)
    rgb[rarc] = [0.76, 0.22, 0.18]
    # Tick marks
    for deg in range(-135, 136, 27):
        a = math.radians(deg - 90)
        tx, ty = math.cos(a), math.sin(a)
        proj = dx * tx + dy * ty
        perp = np.abs(-dx * ty + dy * tx)
        tick = (proj > 0.58) & (proj < 0.82) & (perp < 0.025)
        rgb[tick] = [0.10, 0.09, 0.09]
    # Needle resting around 9 bar (straight up-right)
    na = math.radians(-20)
    ntx, nty = math.cos(na), math.sin(na)
    proj = dx * ntx + dy * nty
    perp = np.abs(-dx * nty + dy * ntx)
    needle = (proj > -0.15) & (proj < 0.66) & (perp < 0.028)
    rgb[needle] = [0.75, 0.18, 0.14]
    rgb[r < 0.1] = [0.16, 0.15, 0.14]

    return make_pbr_mat(
        "GaugeDial",
        (0.94, 0.91, 0.85),
        roughness_val=0.18,
        color_img=make_bpy_image("gauge_dial_col", rgb, True),
        coat=0.65,
    )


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
    for obj in bpy.data.objects:
        if obj.type == "MESH":
            deps = bpy.context.evaluated_depsgraph_get()
            ev = obj.evaluated_get(deps)
            m = ev.to_mesh()
            tris += sum(max(0, len(p.vertices) - 2) for p in m.polygons)
            ev.to_mesh_clear()
    sz_kb = os.path.getsize(path) / 1024.0
    print(f"[EXPORT] {filename}: {sz_kb:.1f} KB, ~{tris:,} tris")


# ---------------------------------------------------------------------------
# 1. HERO SOFA (sofa.glb)
#    Width X = 3.32m, Depth Y = 1.04m, Height Z = 0.85m
#    Seat front faces Blender +Y -> glTF -Z -> Three.js -X (West toward TV!)
# ---------------------------------------------------------------------------

def build_sofa():
    clear_scene()
    m_boucle = make_boucle_material("BoucleOatmeal", (0.83, 0.79, 0.73), contrast=0.12, seed=11)
    m_boucle_lt = make_boucle_material("BoucleCream", (0.88, 0.84, 0.79), contrast=0.09, seed=17)
    m_piping = make_boucle_material("BouclePiping", (0.76, 0.71, 0.65), contrast=0.08, seed=19)
    m_accent = make_linen_material("LinenOliveTaupe", (0.58, 0.57, 0.49), seed=41)
    m_throw = make_boucle_material("KnitWarmSand", (0.73, 0.67, 0.59), contrast=0.18, seed=53, normal_strength=1.1)
    m_oak = make_oak_material("WarmOakPlinth", (0.64, 0.50, 0.36), seed=31)

    # Recessed white oak plinth base + tucked tapered solid oak legs
    create_rounded_block("Plinth", (3.12, 0.88, 0.055), loc=(0, 0.0, 0.068),
                         bevel_w=0.008, subdiv=0, cuts=(1, 1, 1), mat=m_oak)
    for lx in (-1.42, -0.48, 0.48, 1.42):
        for ly in (-0.34, 0.34):
            create_cylinder(f"Leg_{lx}_{ly}", 0.026, 0.045, verts=16,
                            loc=(lx, ly, 0.0225), mat=m_oak)

    # Lower upholstered apron deck frame
    create_cushion("LowerDeck", (3.30, 1.00, 0.165), loc=(0, 0.0, 0.165),
                   crown=0.012, pinch=0.92, wrinkle_amp=0.002, mat=m_boucle, cuts=4, subdiv=1)

    # 3 deep, plump, crowned seat cushions + tailored piping cord loops
    for i, sx in enumerate((-0.97, 0.0, 0.97)):
        c_size = (0.955, 0.86, 0.185)
        c_loc = (sx, 0.055, 0.338)
        create_cushion(f"SeatCushion_{i}", c_size, loc=c_loc,
                       crown=0.036, pinch=0.84, wrinkle_amp=0.006, wrinkle_seed=i * 2.1,
                       mat=m_boucle_lt, cuts=5, subdiv=1)
        create_piping_loop(f"SeatPipeTop_{i}", c_size, loc=c_loc, z_offset=0.072,
                           radius=0.0065, corner_r=0.065, mat=m_piping)
        create_piping_loop(f"SeatPipeBot_{i}", c_size, loc=c_loc, z_offset=-0.068,
                           radius=0.006, corner_r=0.065, mat=m_piping)

    # Backrest structural shell (Blender -Y -> glTF +Z -> East wall side)
    create_cushion("BackShell", (3.32, 0.22, 0.62), loc=(0, -0.40, 0.51),
                   crown=0.018, pinch=0.88, wrinkle_amp=0.002, mat=m_boucle, cuts=4, subdiv=1)

    # 3 plush softly reclined back cushions
    for i, sx in enumerate((-0.96, 0.0, 0.96)):
        b_size = (0.945, 0.20, 0.48)
        b_loc = (sx, -0.24, 0.62)
        b_rot = (math.radians(-11), 0, math.radians((i - 1) * -0.8))
        create_cushion(f"BackCushion_{i}", b_size, loc=b_loc, rot=b_rot,
                       crown=0.038, pinch=0.78, wrinkle_amp=0.007, wrinkle_seed=i * 3.4,
                       mat=m_boucle_lt, cuts=5, subdiv=1)

    # 2 sculpted wide sloped track armrests
    for side, sx in (("L", -1.55), ("R", 1.55)):
        create_cushion(f"Arm_{side}", (0.24, 1.00, 0.46), loc=(sx, 0.0, 0.43),
                       crown=0.024, pinch=0.84, wrinkle_amp=0.004,
                       wrinkle_seed=5.0 if side == "L" else 9.2,
                       mat=m_boucle, cuts=4, subdiv=1)
        create_piping_loop(f"ArmPipe_{side}", (0.24, 1.00, 0.46), loc=(sx, 0.0, 0.43),
                           z_offset=0.195, radius=0.0055, corner_r=0.055, mat=m_piping)

    # 5 curated scatter throw pillows (4 cream/oatmeal + 1 soft olive-taupe accent)
    pillow_specs = [
        ("Pillow_1", 0.48, 0.46, 0.19, (-1.16, -0.05, 0.60), (0.24, 0.10, -0.22), m_boucle_lt, 1.1),
        ("Pillow_2", 0.43, 0.42, 0.17, (-0.78, 0.01, 0.56), (0.28, -0.08, 0.16), m_accent, 2.3),
        ("Pillow_3", 0.46, 0.44, 0.18, (-0.18, -0.06, 0.58), (0.22, 0.05, -0.11), m_boucle, 3.7),
        ("Pillow_4", 0.48, 0.45, 0.19, (0.86, -0.04, 0.59), (0.25, -0.11, 0.24), m_boucle_lt, 4.9),
        ("Pillow_5", 0.44, 0.34, 0.16, (1.17, 0.05, 0.54), (0.31, 0.09, -0.19), m_accent, 6.2),
    ]
    for pname, pw, ph, pd, ploc, prot, pmat, pseed in pillow_specs:
        create_pillow(pname, pw, ph, pd, loc=ploc, rot=prot, seed=pseed, mat=pmat)

    # Casual folded chunky knit throw draped cleanly OVER the +X (south) armrest (zero clipping!)
    bm = bmesh.new()
    segs_v = 12
    width_y = 0.52
    path_pts = [
        (1.24, 0.455), (1.34, 0.49), (1.40, 0.60), (1.435, 0.678),
        (1.55, 0.706), (1.665, 0.678), (1.718, 0.58), (1.735, 0.41),
        (1.732, 0.23),
    ]
    verts_grid = []
    for iu, (px, pz) in enumerate(path_pts):
        row = []
        u = iu / (len(path_pts) - 1)
        for iv in range(segs_v):
            v = iv / (segs_v - 1)
            py = 0.08 + (v - 0.5) * width_y + math.sin(u * 3.8 + v * 2.4) * 0.012
            fold = math.sin(v * math.pi * 4.0 + u * 2.0) * 0.008
            row.append(bm.verts.new((px + max(0.0, fold) * 0.7, py, pz + max(0.0, fold))))
        verts_grid.append(row)
    for iu in range(len(verts_grid) - 1):
        for iv in range(segs_v - 1):
            bm.faces.new((
                verts_grid[iu][iv], verts_grid[iu + 1][iv],
                verts_grid[iu + 1][iv + 1], verts_grid[iu][iv + 1],
            ))
    mesh = bpy.data.meshes.new("ThrowBlanket")
    bm.to_mesh(mesh)
    bm.free()
    throw_obj = bpy.data.objects.new("ThrowBlanket", mesh)
    link_obj(throw_obj)
    sol = throw_obj.modifiers.new("Solidify", type="SOLIDIFY")
    sol.thickness = 0.018
    sol.offset = 1.0
    add_subdiv(throw_obj, levels=1)
    add_uv_box_projection(throw_obj, scale_per_meter=2.4)
    set_smooth(throw_obj)
    assign_mat(throw_obj, m_throw)

    export_glb("sofa.glb")


# ---------------------------------------------------------------------------
# 2. HERO PLATFORM BED (bed.glb)
#    Length X = 2.16m (head at +X East against architectural oak wall panel),
#    Width  Y = 1.92m (maps to Z in glTF/Three.js),
#    Top of duvet ~0.55m above rug -> matches couple sleeping height!
# ---------------------------------------------------------------------------

def build_bed():
    clear_scene()
    m_oak = make_oak_material("BedOak", (0.64, 0.50, 0.36), seed=37)
    m_cream = make_linen_material("DuvetCreamLinen", (0.91, 0.88, 0.83), seed=23, normal_strength=0.68)
    m_taupe = make_linen_material("ThrowOatTaupe", (0.76, 0.71, 0.64), seed=29, normal_strength=0.75)
    m_sham = make_boucle_material("ShamOatmeal", (0.85, 0.81, 0.76), contrast=0.09, seed=61)
    m_accent = make_linen_material("LumbarSage", (0.60, 0.60, 0.53), seed=67)

    # Floating recessed oak shadow-gap sub-base (gives crisp architectural floating feel)
    create_rounded_block("SubBase", (1.92, 1.66, 0.08), loc=(-0.02, 0.0, 0.04),
                         bevel_w=0.008, subdiv=0, cuts=(1, 1, 1), mat=m_oak)

    # Wide chamfered solid white-oak platform frame (2.16 x 1.92m)
    create_rounded_block("PlatformFrame", (2.16, 1.92, 0.21), loc=(0.0, 0.0, 0.185),
                         bevel_w=0.018, bevel_seg=3, subdiv=0, cuts=(1, 1, 1), mat=m_oak, uv_scale=1.2)

    # Soft upholstered linen headboard bolster pad mounted on East (+X) edge of frame
    create_cushion("HeadboardPad", (0.11, 1.86, 0.72), loc=(1.02, 0.0, 0.64),
                   crown=0.022, pinch=0.84, wrinkle_amp=0.004, wrinkle_seed=2.2,
                   mat=m_sham, cuts=4, subdiv=1)

    # Inner mattress base tucked cleanly inside duvet perimeter
    create_cushion("Mattress", (1.92, 1.72, 0.20), loc=(0.04, 0.0, 0.34),
                   crown=0.010, pinch=0.92, wrinkle_amp=0.002, mat=m_cream, cuts=4, subdiv=1)

    # Plush, lived-in wrinkled cream linen duvet wrapping generously over mattress & corners
    def duvet_deform(x, y, z, sz):
        sx, sy, szh = sz
        hx, hy, hz = sx * 0.5, sy * 0.5, szh * 0.5
        nx = x / hx
        ny = y / hy
        nz = z / hz
        edge_drop = max(0.0, (abs(ny) - 0.72) / 0.28) ** 2.0
        foot_drop = max(0.0, (-nx - 0.70) / 0.30) ** 2.0
        pz = z - (edge_drop * 0.075 + foot_drop * 0.055) * (1.0 if z > -0.05 else 0.25)

        if z > -hz * 0.25:
            loft = max(0.0, 1.0 - (nx * 0.85) ** 4) * max(0.0, 1.0 - (ny * 0.88) ** 4)
            fold = (
                math.sin(x * 5.8 + y * 2.4) * 0.014
                + math.cos(y * 7.2 - x * 3.1) * 0.010
                + math.sin(x * 13.5 - y * 8.2) * 0.004
            )
            pz += (0.022 * loft + fold) * (0.4 + 0.6 * max(0.0, nz))
        px = x * (1.0 + 0.012 * math.sin(y * 4.5))
        py = y * (1.0 + 0.014 * math.cos(x * 3.8))
        return (px, py, pz)

    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((1.96, 1.94, 0.26)), verts=bm.verts)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=6, use_grid_fill=True)
    dmesh = bpy.data.meshes.new("Duvet")
    bm.to_mesh(dmesh)
    bm.free()
    duvet = bpy.data.objects.new("Duvet", dmesh)
    duvet.location = (-0.06, 0.0, 0.405)
    link_obj(duvet)
    for v in dmesh.vertices:
        v.co = Vector(duvet_deform(v.co.x, v.co.y, v.co.z, (1.96, 1.94, 0.26)))
    dmesh.update()
    add_subdiv(duvet, levels=1)
    add_uv_box_projection(duvet, scale_per_meter=1.5)
    set_smooth(duvet)
    assign_mat(duvet, m_cream)

    # Folded oatmeal-taupe throw blanket sitting cleanly ON TOP of the cream duvet (zero z-fighting!)
    def throw_deform(x, y, z, sz):
        sx, sy, szh = sz
        nx = x / (sx * 0.5)
        ny = y / (sy * 0.5)
        edge_drop = max(0.0, (abs(ny) - 0.78) / 0.22) ** 1.8
        foot_drop = max(0.0, (-nx - 0.78) / 0.22) ** 1.8
        pz = z - (edge_drop * 0.14 + foot_drop * 0.075)
        if z > -0.02:
            pz += (
                math.sin(x * 8.5 + y * 3.2) * 0.011
                + math.cos(y * 7.8 - x * 4.0) * 0.008
            )
        return (x + math.sin(y * 3.0) * 0.012, y, pz)

    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((0.86, 2.04, 0.14)), verts=bm.verts)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=6, use_grid_fill=True)
    tmesh = bpy.data.meshes.new("BedThrow")
    bm.to_mesh(tmesh)
    bm.free()
    bed_throw = bpy.data.objects.new("BedThrow", tmesh)
    bed_throw.location = (-0.58, 0.0, 0.525)
    link_obj(bed_throw)
    for v in tmesh.vertices:
        v.co = Vector(throw_deform(v.co.x, v.co.y, v.co.z, (0.86, 2.04, 0.14)))
    tmesh.update()
    add_subdiv(bed_throw, levels=1)
    add_uv_box_projection(bed_throw, scale_per_meter=2.0)
    set_smooth(bed_throw)
    assign_mat(bed_throw, m_taupe)

    # Folded crisp linen turn-down cuff positioned neatly across upper torso zone
    create_cushion("TurnDownSheet", (0.28, 1.88, 0.070), loc=(0.46, 0.0, 0.535),
                   crown=0.012, pinch=0.84, wrinkle_amp=0.007, wrinkle_seed=1.7,
                   mat=m_taupe, cuts=4, subdiv=1)

    # 2 tall back Euro shams leaning neatly against the padded headboard
    for i, py in enumerate((-0.46, 0.46)):
        create_pillow(f"EuroSham_{i}", 0.66, 0.52, 0.16,
                      loc=(0.91, py, 0.72),
                      rot=(math.radians(-12), 0, math.pi * 0.5 + (0.02 if i == 0 else -0.02)),
                      seed=i * 2.5, mat=m_sham)

    # 2 plush sleeping pillows lying FLAT on the mattress so heads rest ON TOP with zero clipping!
    for i, py in enumerate((-0.43, 0.43)):
        create_pillow(f"SleepPillow_{i}", 0.64, 0.42, 0.13,
                      loc=(0.64, py, 0.585),
                      rot=(math.radians(-82), 0, math.pi * 0.5 + (-0.03 if i == 0 else 0.03)),
                      seed=4.0 + i * 1.9, mat=m_cream)

    # Accent sage lumbar tucked cleanly back against center Euro shams (clear of sleeping heads!)
    create_pillow("LumbarPillow", 0.50, 0.24, 0.13,
                  loc=(0.81, 0.0, 0.67),
                  rot=(math.radians(-16), 0, math.pi * 0.5),
                  seed=7.7, mat=m_accent)

    export_glb("bed.glb")


# ---------------------------------------------------------------------------
# 3. HERO ESPRESSO MACHINE (espresso.glb)
#    Width X = 0.28m, Depth Y = 0.31m, Height Z = 0.36m
#    Front faces Blender -Y -> glTF +Z -> rotY(-pi/2) -> Three.js -X (West!)
# ---------------------------------------------------------------------------

def build_espresso():
    clear_scene()
    m_body = make_pbr_mat("MatteCharcoal", (0.048, 0.046, 0.045), roughness_val=0.38, metallic=0.22, coat=0.22)
    m_bronze = make_pbr_mat("BrushedBronze", (0.64, 0.49, 0.33), roughness_val=0.28, metallic=0.88)
    m_chrome = make_pbr_mat("PolishedSteel", (0.86, 0.86, 0.88), roughness_val=0.14, metallic=0.96)
    m_dark_steel = make_pbr_mat("DarkSteel", (0.18, 0.18, 0.19), roughness_val=0.35, metallic=0.82)
    m_rubber = make_pbr_mat("BlackRubber", (0.05, 0.05, 0.05), roughness_val=0.82, metallic=0.0)
    m_oak = make_oak_material("HandleOak", (0.58, 0.43, 0.30), seed=55)
    m_ceramic = make_pbr_mat("CupCeramic", (0.92, 0.89, 0.84), roughness_val=0.22, metallic=0.0, coat=0.45)
    m_crema = make_pbr_mat("EspressoCrema", (0.16, 0.08, 0.04), roughness_val=0.12, metallic=0.0, coat=0.6)
    m_led = make_pbr_mat("WarmAmberLED", (1.0, 0.68, 0.25), roughness_val=0.2, metallic=0.0)
    m_led.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (1.0, 0.62, 0.22, 1.0)
    m_led.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 3.5
    m_gauge = make_gauge_dial_material()

    # 4 rubberized chrome-rimmed feet
    for fx in (-0.11, 0.11):
        for fy in (-0.10, 0.11):
            create_cylinder(f"Foot_{fx}_{fy}", 0.014, 0.016, verts=16, loc=(fx, fy, 0.008), mat=m_rubber)

    # Drip tray basin + slotted brushed stainless grate (protrudes forward toward -Y)
    create_rounded_block("DripBasin", (0.268, 0.135, 0.036), loc=(0.0, -0.092, 0.034),
                         bevel_w=0.005, subdiv=0, cuts=(1, 1, 1), mat=m_dark_steel)
    create_rounded_block("DripGrate", (0.256, 0.122, 0.007), loc=(0.0, -0.092, 0.054),
                         bevel_w=0.002, subdiv=0, cuts=(1, 1, 1), mat=m_chrome)
    for sy in (-0.132, -0.112, -0.092, -0.072, -0.052):
        create_rounded_block(f"GrateSlot_{sy:.3f}", (0.215, 0.007, 0.004), loc=(0.0, sy, 0.0575),
                             bevel_w=0.0, subdiv=0, cuts=(1, 1, 1), mat=m_rubber)

    # Main architectural matte-charcoal body chassis (rear tower)
    create_rounded_block("MainBody", (0.278, 0.215, 0.305), loc=(0.0, 0.048, 0.168),
                         bevel_w=0.014, bevel_seg=3, subdiv=0, cuts=(1, 1, 1), mat=m_body)

    # Upper overhanging brew head housing
    create_rounded_block("UpperHead", (0.274, 0.105, 0.132), loc=(0.0, -0.095, 0.254),
                         bevel_w=0.012, bevel_seg=3, subdiv=0, cuts=(1, 1, 1), mat=m_body)

    # Brushed bronze architectural front faceplate & side accent ribs
    create_rounded_block("FrontPlate", (0.236, 0.010, 0.092), loc=(0.0, -0.146, 0.255),
                         bevel_w=0.003, subdiv=0, cuts=(1, 1, 1), mat=m_bronze)
    for sx in (-0.139, 0.139):
        create_rounded_block(f"SideAccent_{sx:.3f}", (0.006, 0.19, 0.018), loc=(sx, 0.048, 0.295),
                             bevel_w=0.002, subdiv=0, cuts=(1, 1, 1), mat=m_bronze)

    # Splashback stainless mirror panel behind cups
    create_rounded_block("SplashBack", (0.228, 0.008, 0.138), loc=(0.0, -0.058, 0.128),
                         bevel_w=0.002, subdiv=0, cuts=(1, 1, 1), mat=m_chrome)

    # Grouphead chrome collar + dual-spout portafilter + turned white-oak handle
    create_cylinder("GroupCollar", 0.044, 0.028, verts=28, loc=(0.0, -0.112, 0.184), mat=m_chrome, bevel_w=0.003)
    create_cylinder("FilterBasket", 0.036, 0.032, verts=28, loc=(0.0, -0.112, 0.160), mat=m_chrome, bevel_w=0.003)
    # Dual spouts
    for spx in (-0.016, 0.016):
        create_cylinder(f"Spout_{spx:.3f}", 0.0045, 0.024, verts=12,
                        loc=(spx, -0.112, 0.138), rot=(0, math.radians(-14 if spx < 0 else 14), 0), mat=m_chrome)
    # Portafilter neck & ergonomic turned oak handle angled forward toward -Y
    create_cylinder("PFNeck", 0.009, 0.045, verts=16, loc=(0.0, -0.162, 0.158),
                    rot=(math.pi * 0.5, 0, 0), mat=m_chrome)
    pf_handle_prof = [
        (0.010, 0.0), (0.012, 0.012), (0.015, 0.045),
        (0.017, 0.088), (0.016, 0.105), (0.011, 0.114), (0.002, 0.116),
    ]
    create_lathe("PFHandle", pf_handle_prof, segments=20,
                 loc=(0.0, -0.180, 0.158), rot=(math.radians(94), 0, 0), mat=m_oak)

    # Analog brew pressure gauge dial centered on bronze faceplate
    create_cylinder("GaugeBezel", 0.027, 0.012, verts=28, loc=(0.0, -0.150, 0.258),
                    rot=(math.pi * 0.5, 0, 0), mat=m_bronze, bevel_w=0.002)
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=True, radius=0.0225, segments=28)
    gmesh = bpy.data.meshes.new("GaugeFace")
    bm.to_mesh(gmesh)
    bm.free()
    # Direct circular UV map so the dial graphic centers cleanly
    uv_l = gmesh.uv_layers.new(name="UVMap").data
    for poly in gmesh.polygons:
        for li in poly.loop_indices:
            v = gmesh.vertices[gmesh.loops[li].vertex_index].co
            uv_l[li].uv = (v.x / 0.045 + 0.5, v.y / 0.045 + 0.5)
    gobj = bpy.data.objects.new("GaugeFace", gmesh)
    gobj.location = (0.0, -0.1568, 0.258)
    gobj.rotation_euler = (math.pi * 0.5, 0, 0)
    link_obj(gobj)
    assign_mat(gobj, m_gauge)

    # Twin tactile switches & glowing amber power indicator on bronze faceplate
    for sx in (-0.072, 0.072):
        create_cylinder(f"SwitchBase_{sx:.3f}", 0.009, 0.010, verts=16,
                        loc=(sx, -0.151, 0.255), rot=(math.pi * 0.5, 0, 0), mat=m_chrome)
        create_cylinder(f"SwitchToggle_{sx:.3f}", 0.004, 0.018, verts=12,
                        loc=(sx, -0.159, 0.255), rot=(math.radians(72), 0, 0), mat=m_chrome)
    create_cylinder("PowerLED", 0.0042, 0.006, verts=12,
                    loc=(-0.044, -0.151, 0.232), rot=(math.pi * 0.5, 0, 0), mat=m_led)

    # Articulated stainless steam wand (left side -X) + black rubber cool-touch grip
    create_tube("SteamWand", [
        (-0.082, -0.105, 0.198),
        (-0.095, -0.125, 0.165),
        (-0.105, -0.135, 0.115),
        (-0.098, -0.128, 0.078),
    ], radius=0.0045, mat=m_chrome)
    create_cylinder("SteamGrip", 0.0072, 0.032, verts=14, loc=(-0.101, -0.131, 0.138),
                    rot=(math.radians(-10), math.radians(-10), 0), mat=m_rubber)
    create_cylinder("SteamTip", 0.006, 0.012, verts=14, loc=(-0.097, -0.127, 0.075), mat=m_bronze)
    # Brushed oak steam knob on left side
    create_cylinder("SteamKnob", 0.019, 0.024, verts=20, loc=(-0.145, -0.095, 0.254),
                    rot=(0, math.pi * 0.5, 0), mat=m_oak, bevel_w=0.003)

    # Hot-water tap (right side +X)
    create_tube("WaterTap", [
        (0.082, -0.105, 0.198),
        (0.090, -0.118, 0.168),
        (0.090, -0.118, 0.118),
    ], radius=0.0042, mat=m_chrome)
    create_cylinder("WaterKnob", 0.016, 0.022, verts=20, loc=(0.145, -0.095, 0.254),
                    rot=(0, math.pi * 0.5, 0), mat=m_oak, bevel_w=0.003)

    # Top brushed-bronze cup-warmer rail enclosing top deck cleanly across all 4 posts
    create_cylinder("RailLeft", 0.0042, 0.262, verts=12, loc=(-0.124, 0.005, 0.342),
                    rot=(math.pi * 0.5, 0, 0), mat=m_bronze)
    create_cylinder("RailRight", 0.0042, 0.262, verts=12, loc=(0.124, 0.005, 0.342),
                    rot=(math.pi * 0.5, 0, 0), mat=m_bronze)
    create_cylinder("RailBack", 0.0042, 0.248, verts=12, loc=(0.0, 0.136, 0.342),
                    rot=(0, math.pi * 0.5, 0), mat=m_bronze)
    for rx, ry in ((-0.124, -0.126), (-0.124, 0.136), (0.124, 0.136), (0.124, -0.126)):
        create_cylinder(f"RailPost_{rx:.2f}_{ry:.2f}", 0.004, 0.026, verts=12,
                        loc=(rx, ry, 0.329), mat=m_bronze)

    # Helper to spawn a sculpted ceramic espresso cup + saucer + crema
    def add_cup(cname, cx, cy, cz, with_crema=True, scale=1.0):
        cup_prof = [
            (0.019 * scale, 0.0),
            (0.023 * scale, 0.012 * scale),
            (0.027 * scale, 0.036 * scale),
            (0.028 * scale, 0.056 * scale),
            (0.025 * scale, 0.056 * scale),
            (0.022 * scale, 0.014 * scale),
            (0.004 * scale, 0.010 * scale),
        ]
        create_lathe(f"{cname}_Cup", cup_prof, segments=20, loc=(cx, cy, cz), mat=m_ceramic)
        # Small looped cup handle
        create_tube(f"{cname}_Handle", [
            (cx + 0.024 * scale, cy, cz + 0.044 * scale),
            (cx + 0.041 * scale, cy, cz + 0.040 * scale),
            (cx + 0.040 * scale, cy, cz + 0.022 * scale),
            (cx + 0.022 * scale, cy, cz + 0.018 * scale),
        ], radius=0.0032 * scale, mat=m_ceramic)
        if with_crema:
            create_cylinder(f"{cname}_Crema", 0.023 * scale, 0.003 * scale, verts=18,
                            loc=(cx, cy, cz + 0.044 * scale), mat=m_crema)

    def add_saucer(sname, sx, sy, sz):
        prof = [(0.026, 0.0), (0.044, 0.007), (0.048, 0.012), (0.045, 0.013), (0.024, 0.004)]
        create_lathe(sname, prof, segments=22, loc=(sx, sy, sz), mat=m_ceramic)

    # 2 cups seated directly on drip tray grate under dual spouts (with espresso crema!)
    add_cup("TrayCup_L", -0.024, -0.112, 0.058, with_crema=True, scale=0.92)
    add_cup("TrayCup_R", 0.026, -0.112, 0.058, with_crema=True, scale=0.92)

    # 2 warming cups + saucers on top deck
    add_saucer("TopSaucer_L", -0.055, 0.045, 0.320)
    add_cup("TopCup_L", -0.055, 0.045, 0.325, with_crema=False, scale=0.95)
    add_saucer("TopSaucer_R", 0.058, 0.028, 0.320)
    add_cup("TopCup_R", 0.058, 0.028, 0.325, with_crema=False, scale=0.95)

    export_glb("espresso.glb")


if __name__ == "__main__":
    print("=== Building Hero GLB Assets with Blender", bpy.app.version_string, "===")
    build_sofa()
    build_bed()
    build_espresso()
    print("=== All 3 hero assets exported to", OUT_DIR, "===")
