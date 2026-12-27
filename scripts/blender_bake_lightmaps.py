"""
Bakes lightweight Cycles Global Illumination (GI) floor lightmaps for "Our Future Home"
using Blender 5.3.1 headless Python (zero real-time FPS cost in Three.js!):

  Outputs in public/textures/gi/:
    - gi_ao_ground.png        (soft Cycles AO contact shadow & corner occlusion alpha map)
    - gi_bounce_ground.png    (warm bounced sunlight & skylight pools for additive blending)
    - gi_ao_firstfloor.png    (bedroom soft AO contact shadow alpha map)
    - gi_bounce_firstfloor.png (bedroom warm sunlight pools from north & west glass)

Run with:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python scripts/blender_bake_lightmaps.py
"""

import math
import os
import bpy
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT_DIR = os.path.join(ROOT, "public", "textures", "gi")
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for img in list(bpy.data.images):
        bpy.data.images.remove(img)


def box(name, cx, cy, cz, sx, sy, sz, mat):
    """Places box using Three.js coords mapped cleanly to Blender: bx=tx, by=-tz, bz=ty."""
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(cx, -cz, cy))
    o = bpy.context.active_object
    o.name = name
    o.scale = (sx, sz, sy)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(mat)
    return o


def make_matte_mat(name, rgb):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.88
    return m


def gaussian_blur_rgb(arr, passes=2):
    """Fast 3x3 binomial blur in pure numpy (zero external deps, eliminates Cycles fireflies!)."""
    out = arr.astype(np.float32).copy()
    k = np.array([1.0, 2.0, 1.0], dtype=np.float32) * 0.25
    for _ in range(passes):
        tmp = np.zeros_like(out)
        for dx, w in zip((-1, 0, 1), k):
            tmp += np.roll(out, dx, axis=1) * w
        out2 = np.zeros_like(out)
        for dy, w in zip((-1, 0, 1), k):
            out2 += np.roll(tmp, dy, axis=0) * w
        out = out2
    return out


def save_png(path, rgba_float):
    h, w, c = rgba_float.shape
    img = bpy.data.images.new(name="tmp_out", width=w, height=h, alpha=(c == 4))
    img.colorspace_settings.name = "sRGB"
    flat = rgba_float if c == 4 else np.concatenate([rgba_float, np.ones((h, w, 1), dtype=np.float32)], axis=-1)
    # Blender stores rows bottom-to-top, matching PNG save directly!
    img.pixels.foreach_set(np.clip(flat, 0.0, 1.0).ravel())
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def bake_plane(plane_obj, mat_bake, bake_type, res=256, samples=24):
    img = bpy.data.images.new(name="bake_img", width=res, height=res, alpha=False, float_buffer=True)
    nt = mat_bake.node_tree
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    for n in nt.nodes:
        n.select = False
    tex.select = True
    nt.nodes.active = tex

    bpy.ops.object.select_all(action="DESELECT")
    plane_obj.select_set(True)
    bpy.context.view_layer.objects.active = plane_obj

    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.cycles.max_bounces = 3
    sc.cycles.diffuse_bounces = 2
    sc.render.bake.margin = 4

    if bake_type == "AO":
        sc.world.light_settings.distance = 1.6 if hasattr(sc.world, "light_settings") else 1.6
        bpy.ops.object.bake(type="AO")
    else:
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"})

    px = np.empty(res * res * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    rgb = px.reshape((res, res, 4))[..., :3]
    nt.nodes.remove(tex)
    bpy.data.images.remove(img)
    return rgb


def make_bake_floor(name, min_x, max_x, min_z, max_z, y, mat):
    sx = max_x - min_x
    sz = max_z - min_z
    cx = (min_x + max_x) * 0.5
    cz = (min_z + max_z) * 0.5
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(cx, -cz, y))
    p = bpy.context.active_object
    p.name = name
    p.scale = (sx, sz, 1.0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    p.data.materials.append(mat)
    return p


def setup_morning_sun_and_sky():
    world = bpy.data.worlds.new("Sky")
    bpy.context.scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes["Background"]
    bg.inputs["Color"].default_value = (0.78, 0.86, 1.0, 1.0)
    bg.inputs["Strength"].default_value = 1.15

    bpy.ops.object.light_add(type="SUN", location=(6.0, 12.0, 10.0))
    sun = bpy.context.active_object
    sun.data.energy = 4.2
    sun.data.color = (1.0, 0.90, 0.74)
    sun.data.angle = math.radians(2.8)
    # Streaming from North-East into South-West rooms
    sun.rotation_euler = (math.radians(-52), math.radians(16), math.radians(18))


def bake_ground_floor():
    clear_scene()
    setup_morning_sun_and_sky()
    m_wall = make_matte_mat("Wall", (0.86, 0.82, 0.76))
    m_floor = make_matte_mat("Floor", (0.72, 0.62, 0.50))
    m_furn = make_matte_mat("Furn", (0.68, 0.64, 0.58))

    floor = make_bake_floor("GFloor", -6.5, 6.5, -4.2, 6.2, 0.0, m_floor)
    # Perimeter walls (North left wide open for glass streaming sunlight!)
    box("WallW", -6.62, 1.6, 1.0, 0.24, 3.2, 10.6, m_wall)
    box("WallE",  6.62, 1.6, 1.0, 0.24, 3.2, 10.6, m_wall)
    box("WallS",  0.0,  1.6, 6.32, 13.4, 3.2, 0.24, m_wall)
    # Ceiling with skylight holes over kitchen & staircase
    box("CeilW", -3.4, 3.16, 1.0, 6.4, 0.2, 10.4, m_wall)
    box("CeilE",  3.3, 3.16, 4.2, 6.6, 0.2, 4.2, m_wall)
    # Key interior blockers so baked contact shadows anchor real furniture!
    box("Sofa",    -3.25, 0.42,  1.2,  1.04, 0.84, 3.32, m_furn)
    box("Cred",    -6.12, 0.41,  1.2,  0.55, 0.82, 3.0, m_furn)
    box("Divider",  0.0,  0.55, -1.25, 0.34, 1.10, 3.2, m_wall)
    box("Island",   3.25, 0.46, -1.45, 2.56, 0.92, 1.14, m_furn)
    box("KCab",     6.12, 0.48, -1.25, 0.72, 0.96, 3.0, m_furn)
    box("Closet",  -6.06, 1.2,   4.5,  0.65, 2.4,  1.6, m_furn)
    box("Bench",   -2.15, 0.24,  1.55, 0.86, 0.48, 0.42, m_furn)

    ao = gaussian_blur_rgb(bake_plane(floor, m_floor, "AO", res=256, samples=20), passes=2)
    ao_gray = np.clip(ao.mean(axis=-1), 0.0, 1.0)
    # Soft warm-dark contact shadow alpha (max 0.38 so floors stay bright & inviting!)
    ao_alpha = np.clip((1.0 - ao_gray) * 0.62, 0.0, 0.38)
    ao_rgba = np.zeros((256, 256, 4), dtype=np.float32)
    ao_rgba[..., 0] = 0.16
    ao_rgba[..., 1] = 0.11
    ao_rgba[..., 2] = 0.07
    ao_rgba[..., 3] = ao_alpha
    save_png(os.path.join(OUT_DIR, "gi_ao_ground.png"), ao_rgba)

    diff = gaussian_blur_rgb(bake_plane(floor, m_floor, "DIFFUSE", res=256, samples=24), passes=3)
    mx = float(np.percentile(diff, 96)) + 1e-4
    b_rgb = np.clip(diff / mx, 0.0, 1.0)
    # Warm golden sunlight bounce bias
    b_rgb[..., 0] = np.clip(b_rgb[..., 0] * 1.08, 0, 1)
    b_rgb[..., 1] = np.clip(b_rgb[..., 1] * 0.94, 0, 1)
    b_rgb[..., 2] = np.clip(b_rgb[..., 2] * 0.72, 0, 1)
    save_png(os.path.join(OUT_DIR, "gi_bounce_ground.png"), b_rgb)
    print("[GI] Baked ground floor lightmaps!")


def bake_first_floor():
    clear_scene()
    setup_morning_sun_and_sky()
    m_wall = make_matte_mat("Wall", (0.88, 0.84, 0.78))
    m_floor = make_matte_mat("Floor", (0.72, 0.62, 0.50))
    m_furn = make_matte_mat("Furn", (0.68, 0.64, 0.58))

    FF = 3.42
    floor = make_bake_floor("BFloor", -6.5, 0.28, -4.2, 2.8, FF, m_floor)
    # Solid East headboard wall & South bedroom wall (North & West open glass!)
    box("WallE",  0.34, FF + 1.5, -0.7, 0.24, 3.0, 7.2, m_wall)
    box("WallS", -3.1,  FF + 1.5,  2.92, 7.0, 3.0, 0.24, m_wall)
    box("Ceil",  -3.1,  FF + 3.0, -0.7, 7.0, 0.2, 7.2, m_wall)
    # Key bedroom blockers
    box("Bed",      -0.92, FF + 0.30, -1.15, 2.16, 0.60, 1.92, m_furn)
    box("Wardrobe", -0.78, FF + 1.25, -3.72, 2.0,  2.5,  0.65, m_furn)
    box("Vanity",   -4.8,  FF + 0.42,  2.42, 1.4,  0.84, 0.48, m_furn)
    box("Bench",    -2.68, FF + 0.24, -1.15, 0.44, 0.48, 1.38, m_furn)

    ao = gaussian_blur_rgb(bake_plane(floor, m_floor, "AO", res=256, samples=20), passes=2)
    ao_gray = np.clip(ao.mean(axis=-1), 0.0, 1.0)
    ao_alpha = np.clip((1.0 - ao_gray) * 0.60, 0.0, 0.36)
    ao_rgba = np.zeros((256, 256, 4), dtype=np.float32)
    ao_rgba[..., 0] = 0.16
    ao_rgba[..., 1] = 0.11
    ao_rgba[..., 2] = 0.07
    ao_rgba[..., 3] = ao_alpha
    save_png(os.path.join(OUT_DIR, "gi_ao_firstfloor.png"), ao_rgba)

    diff = gaussian_blur_rgb(bake_plane(floor, m_floor, "DIFFUSE", res=256, samples=24), passes=3)
    mx = float(np.percentile(diff, 96)) + 1e-4
    b_rgb = np.clip(diff / mx, 0.0, 1.0)
    b_rgb[..., 0] = np.clip(b_rgb[..., 0] * 1.08, 0, 1)
    b_rgb[..., 1] = np.clip(b_rgb[..., 1] * 0.94, 0, 1)
    b_rgb[..., 2] = np.clip(b_rgb[..., 2] * 0.72, 0, 1)
    save_png(os.path.join(OUT_DIR, "gi_bounce_firstfloor.png"), b_rgb)
    print("[GI] Baked first floor lightmaps!")


if __name__ == "__main__":
    print("=== Baking Cycles GI Lightmaps with Blender", bpy.app.version_string, "===")
    bake_ground_floor()
    bake_first_floor()
    print("=== Done ===")
