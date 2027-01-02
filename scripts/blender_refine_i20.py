"""
Refine the real 2022 Hyundai i20 Asta GLB (`car model/2022_hyundai_i20_asta.glb`)
for fast, showroom-quality WebGL rendering in `public/models/hyundai_i20.glb`.

Optimizations performed (Blender 5.3 headless):
  - Centers car at X=0, Y=0 and seats tire bottoms flush on Z=0.0 (Blender Z-up -> Three.js Y-up).
  - Keeps front facing -Y in Blender (+Z in Three.js) to match `buildMuseumAndGarage.js` (`rotation.y = 0`).
  - Consolidates 621 meshes & 58 materials -> ~16 draw calls via clean PBR material merging.
  - Eliminates `KHR_materials_transmission` (replaces with glossy clearcoated alpha glass)
    so Three.js never triggers a costly full-scene transmission render pass.
  - Strips redundant 2048x2048 baked AO/MR atlases (~9.7 MB) in favor of clean scalar PBR values.
  - Keeps and downscales essential visible textures (plate, grille net, tire, screens) to max 512 px.
  - Applies targeted Collapse decimation so exterior paint, alloys, glass & lights stay crisp
    while ultra-dense hidden/interior trim shrinks dramatically (686K tris -> ~85K tris, 44 MB -> ~2.5-3.5 MB).
"""

import os
import sys
import bpy
from mathutils import Vector

ROOT = r"c:\Users\ELCOT\huggies"
SRC_GLB = os.path.join(ROOT, "car model", "2022_hyundai_i20_asta.glb")
OUT_GLB = os.path.join(ROOT, "public", "models", "hyundai_i20.glb")
PREVIEW_DIR = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv and len(sys.argv) > sys.argv.index("--") + 1 else None

os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)


# (target_group, decimate_ratio)
MAT_RULES = {
    # Exterior hero body & paint (keep high fidelity for crisp panel reflections!)
    "CarPaint_MainBody_Mix":       ("PaintRed", 0.48),
    "CarPaint_UpperBody_Mix":      ("PaintRoofBlack", 0.36),

    # Wheels & brakes
    "Alloy_Dark":                  ("AlloyDark", 0.30),
    "Black_Rubber":                ("TireRubber", 0.24),
    "EXT_disc_brake2":             ("BrakeDisc", 1.00),

    # Chrome, mirrors & reflectors
    "EXT_Chrome":                  ("Chrome", 0.14),
    "Ex_LightsChrome":             ("Chrome", 0.12),
    "REF_HeadLight_Reflector":     ("Chrome", 1.00),
    "Mirror":                      ("Chrome", 1.00),

    # Exterior gloss & matte trim
    "EXT_Black_Shiny":             ("GlossBlack", 0.20),
    "EXT_Black_Plastic_Mix":       ("MatteBlack", 0.12),
    "EXT_Metal_Ex":                ("MatteBlack", 0.11),
    "Black_Plastic_R":             ("MatteBlack", 0.08),
    "Black_Dull":                  ("MatteBlack", 0.10),
    "Chassis":                     ("MatteBlack", 0.18),
    "Black_Base.001":              ("MatteBlack", 0.15),
    "Black_Lights":                ("MatteBlack", 0.45),

    # Grille mesh (alpha-cutout texture)
    "Net1":                        ("GrilleNet", 1.00),

    # Glazing (NO transmission — fast glossy alpha blend!)
    "GlassWindsA":                 ("GlassTint", 0.40),
    "RoofGlass":                   ("GlassTint", 0.45),
    "ClearGlass_Lights":           ("GlassClear", 0.22),
    "Dark_Glass_Light":            ("GlassDark", 0.25),

    # Lamps & bulbs
    "GlassRed":                    ("TailLED", 0.25),
    "GlassGlow2":                  ("TailLED", 0.50),
    "HeadLight_Bulb":              ("HeadlightLED", 0.16),
    "WhiteColor":                  ("HeadlightLED", 0.08),
    "Orange_Bulb":                 ("AmberBulb", 0.08),

    # License plate & screens
    "number_plate2":               ("Plate", 1.00),
    "Screen1_Mix":                 ("ScreenInfotainment", 1.00),
    "Screen2":                     ("ScreenCluster", 1.00),

    # Interior (heavily decimated but preserves full silhouette seen through windows!)
    "DASH_Fabric":                 ("InteriorDark", 0.04),
    "DASH_Main_Glossy_Plastic_Con":("InteriorDark", 0.04),
    "ROOF_Main_Glossy_Plastic_In": ("InteriorDark", 0.04),
    "ROOF_Black_Plastic_Leather":  ("InteriorDark", 0.04),
    "DASH__Leather_Dashboard":     ("InteriorDark", 0.05),
    "DASH_SeatFabric_Sides":       ("InteriorDark", 0.05),
    "DASH_Steering":               ("InteriorDark", 0.09),
    "Dashboard_Partten":           ("InteriorDark", 0.06),
    "ROOF_Pillar_Pattern":         ("InteriorDark", 0.06),
    "Roof":                        ("InteriorDark", 0.06),
    "Main_Glossy_Plastic_In":      ("InteriorDark", 0.08),
    "PlasticBlk_Gloss":            ("InteriorDark", 0.08),
    "ROOF_BlackFabric":            ("InteriorDark", 0.06),
    "ROOF_Shiny_Plastic":          ("InteriorDark", 0.08),
    "ROOF_Carpet_Border_Mix":      ("InteriorDark", 0.08),
    "White_Plastic":               ("InteriorDark", 0.03),
    "Gray":                        ("InteriorDark", 0.20),
    "ROOF_belt1":                  ("InteriorDark", 0.20),
    "Dash_Belt2":                  ("InteriorDark", 0.20),
    "Sticker":                     ("InteriorDark", 1.00),
    "intPlasticBlue":              ("InteriorDark", 1.00),

    "DASH_Metal_Con":              ("InteriorMetal", 0.06),
    "DASH_Chrome":                 ("InteriorMetal", 0.06),
    "ROOF_Metal_In":               ("InteriorMetal", 0.05),
    "ROOF_Chrome_Mix":             ("InteriorMetal", 0.14),
    "Metal":                       ("InteriorMetal", 0.12),

    "DASH_Red_Mix":                ("InteriorRed", 0.20),
    "intPlasticRed":               ("InteriorRed", 0.10),
}


def find_image_from_mat(mat, slot="Base Color"):
    if not mat or not mat.use_nodes:
        return None
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if not bsdf:
        for n in mat.node_tree.nodes:
            if n.type == "BSDF_PRINCIPLED":
                bsdf = n
                break
    if not bsdf or slot not in bsdf.inputs:
        return None
    inp = bsdf.inputs[slot]
    if not inp.is_linked:
        return None
    # Walk backwards to find first TEX_IMAGE
    stack = [inp.links[0].from_node]
    visited = set()
    while stack:
        n = stack.pop()
        if n in visited:
            continue
        visited.add(n)
        if n.type == "TEX_IMAGE" and n.image:
            return n.image
        for i in n.inputs:
            if i.is_linked:
                stack.append(i.links[0].from_node)
    return None


def resize_image_inplace(img, max_dim=512, jpeg_copy=False):
    if img is None:
        return None
    w, h = img.size[0], img.size[1]
    if w <= 0 or h <= 0:
        return img
    if max(w, h) > max_dim:
        scale = max_dim / float(max(w, h))
        nw = max(16, int(round(w * scale)))
        nh = max(16, int(round(h * scale)))
        img.scale(nw, nh)
    if jpeg_copy:
        # Force Blender glTF exporter to store as compact JPEG instead of raw PNG where alpha unused
        img.file_format = "JPEG"
    img.pack()
    return img


def make_pbr_mat(name, color, metallic=0.0, roughness=0.5, alpha=1.0,
                 clearcoat=0.0, clearcoat_rough=0.05,
                 emission=None, emission_strength=0.0,
                 base_image=None, emissive_image=None,
                 alpha_mode="OPAQUE", double_sided=True):
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (400, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (0, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Alpha"].default_value = alpha
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = 0.0
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = clearcoat
        bsdf.inputs["Coat Roughness"].default_value = clearcoat_rough
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    if base_image is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = base_image
        tex.location = (-360, 120)
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        if alpha_mode == "CLIP":
            nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])

    if emissive_image is not None and "Emission Color" in bsdf.inputs:
        etex = nt.nodes.new("ShaderNodeTexImage")
        etex.image = emissive_image
        etex.location = (-360, -180)
        nt.links.new(etex.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    m.use_backface_culling = not double_sided
    if hasattr(m, "blend_method"):
        if alpha_mode == "BLEND":
            m.blend_method = "BLEND"
        elif alpha_mode == "CLIP":
            m.blend_method = "CLIP"
            if hasattr(m, "alpha_threshold"):
                m.alpha_threshold = 0.35
        else:
            m.blend_method = "OPAQUE"
    return m


def apply_transform_and_center(meshes):
    # First unparent keeping world transforms so joining/decimating works cleanly
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    # Delete non-mesh empties
    for o in list(bpy.context.scene.objects):
        if o.type != "MESH":
            bpy.data.objects.remove(o, do_unlink=True)

    # Compute overall bounds
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    for o in meshes:
        mw = o.matrix_world
        for corner in o.bound_box:
            wc = mw @ Vector(corner)
            min_v.x = min(min_v.x, wc.x); max_v.x = max(max_v.x, wc.x)
            min_v.y = min(min_v.y, wc.y); max_v.y = max(max_v.y, wc.y)
            min_v.z = min(min_v.z, wc.z); max_v.z = max(max_v.z, wc.z)

    shift = Vector((
        -(min_v.x + max_v.x) / 2.0,
        -(min_v.y + max_v.y) / 2.0,
        -min_v.z,
    ))
    print(f"Centering shift: {tuple(round(x, 4) for x in shift)}")
    for o in meshes:
        o.location += shift
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    print(f"Importing {SRC_GLB}...")
    bpy.ops.import_scene.gltf(filepath=SRC_GLB)

    meshes = [o for o in list(bpy.context.scene.objects) if o.type == "MESH"]
    print(f"Imported {len(meshes)} mesh objects.")

    # Capture useful embedded textures before rebuilding materials
    saved_imgs = {}
    for src_name, key, max_dim, as_jpg in [
        ("Black_Rubber", "tire", 512, True),
        ("Net1", "grille", 512, False),
        ("number_plate2", "plate", 512, True),
        ("Screen1_Mix", "screen1", 512, True),
        ("Screen2", "screen2", 512, True),
    ]:
        mat = bpy.data.materials.get(src_name)
        img = find_image_from_mat(mat, "Base Color")
        if img:
            # Make an independent copy with clean name so purging orphans keeps it
            cp = img.copy()
            cp.name = f"i20_{key}"
            resize_image_inplace(cp, max_dim=max_dim, jpeg_copy=as_jpg)
            saved_imgs[key] = cp
            print(f"Kept texture '{key}': {cp.size[0]}x{cp.size[1]}")

    # Build clean consolidated PBR materials
    # Notice: rich Fiery Red linear PBR body + Gloss Black dual-tone roof & mirrors (matching Asta dual-tone!)
    new_mats = {
        "PaintRed": make_pbr_mat(
            "PaintRed", (0.48, 0.006, 0.006),
            metallic=0.52, roughness=0.14, clearcoat=1.0, clearcoat_rough=0.03, double_sided=True,
        ),
        "PaintRoofBlack": make_pbr_mat(
            "PaintRoofBlack", (0.010, 0.011, 0.014),
            metallic=0.38, roughness=0.09, clearcoat=1.0, clearcoat_rough=0.03, double_sided=True,
        ),
        "AlloyDark": make_pbr_mat(
            "AlloyDark", (0.28, 0.30, 0.34),
            metallic=0.95, roughness=0.17, clearcoat=0.70, clearcoat_rough=0.06, double_sided=True,
        ),
        "TireRubber": make_pbr_mat(
            "TireRubber", (0.035, 0.037, 0.041),
            metallic=0.0, roughness=0.84, base_image=saved_imgs.get("tire"), double_sided=True,
        ),
        "BrakeDisc": make_pbr_mat(
            "BrakeDisc", (0.58, 0.60, 0.63),
            metallic=0.92, roughness=0.28, double_sided=True,
        ),
        "Chrome": make_pbr_mat(
            "Chrome", (0.90, 0.91, 0.93),
            metallic=1.0, roughness=0.06, clearcoat=0.5, clearcoat_rough=0.03, double_sided=True,
        ),
        "GlossBlack": make_pbr_mat(
            "GlossBlack", (0.015, 0.016, 0.020),
            metallic=0.24, roughness=0.10, clearcoat=0.9, clearcoat_rough=0.04, double_sided=True,
        ),
        "MatteBlack": make_pbr_mat(
            "MatteBlack", (0.040, 0.042, 0.047),
            metallic=0.05, roughness=0.70, double_sided=True,
        ),
        "GrilleNet": make_pbr_mat(
            "GrilleNet", (0.06, 0.06, 0.065),
            metallic=0.30, roughness=0.38,
            base_image=saved_imgs.get("grille"), alpha_mode="CLIP", double_sided=True,
        ),
        "GlassTint": make_pbr_mat(
            "GlassTint", (0.015, 0.024, 0.036),
            metallic=0.26, roughness=0.03, alpha=0.52, clearcoat=1.0, clearcoat_rough=0.02,
            alpha_mode="BLEND", double_sided=True,
        ),
        "GlassClear": make_pbr_mat(
            "GlassClear", (0.95, 0.97, 1.0),
            metallic=0.10, roughness=0.02, alpha=0.13, clearcoat=1.0, clearcoat_rough=0.02,
            alpha_mode="BLEND", double_sided=True,
        ),
        "GlassDark": make_pbr_mat(
            "GlassDark", (0.03, 0.035, 0.042),
            metallic=0.18, roughness=0.05, alpha=0.64, clearcoat=0.9, clearcoat_rough=0.04,
            alpha_mode="BLEND", double_sided=True,
        ),
        "TailLED": make_pbr_mat(
            "TailLED", (0.42, 0.008, 0.008),
            metallic=0.05, roughness=0.05, alpha=0.84, clearcoat=1.0, clearcoat_rough=0.02,
            emission=(0.85, 0.012, 0.008), emission_strength=0.95,
            alpha_mode="BLEND", double_sided=True,
        ),
        "HeadlightLED": make_pbr_mat(
            "HeadlightLED", (0.94, 0.97, 1.0),
            metallic=0.0, roughness=0.10,
            emission=(0.94, 0.97, 1.0), emission_strength=2.1,
            double_sided=True,
        ),
        "AmberBulb": make_pbr_mat(
            "AmberBulb", (0.85, 0.24, 0.01),
            metallic=0.05, roughness=0.12, alpha=0.86, clearcoat=0.8,
            alpha_mode="BLEND", double_sided=True,
        ),
        "Plate": make_pbr_mat(
            "Plate", (0.95, 0.95, 0.93),
            metallic=0.0, roughness=0.32, base_image=saved_imgs.get("plate"), double_sided=True,
        ),
        "ScreenInfotainment": make_pbr_mat(
            "ScreenInfotainment", (0.05, 0.08, 0.14),
            metallic=0.0, roughness=0.12,
            base_image=saved_imgs.get("screen1"),
            emissive_image=saved_imgs.get("screen1"), emission_strength=1.8, double_sided=True,
        ),
        "ScreenCluster": make_pbr_mat(
            "ScreenCluster", (0.03, 0.06, 0.12),
            metallic=0.0, roughness=0.12,
            base_image=saved_imgs.get("screen2"),
            emissive_image=saved_imgs.get("screen2"), emission_strength=2.0, double_sided=True,
        ),
        "InteriorDark": make_pbr_mat(
            "InteriorDark", (0.045, 0.047, 0.052),
            metallic=0.05, roughness=0.74, double_sided=True,
        ),
        "InteriorMetal": make_pbr_mat(
            "InteriorMetal", (0.55, 0.57, 0.61),
            metallic=0.88, roughness=0.25, double_sided=True,
        ),
        "InteriorRed": make_pbr_mat(
            "InteriorRed", (0.52, 0.012, 0.010),
            metallic=0.18, roughness=0.36, double_sided=True,
        ),
    }

    # Center & flatten transforms
    apply_transform_and_center(meshes)

    # Group objects by (target_mat, ratio) so we decimate each group cleanly as ONE mesh
    # and then join everything sharing the same target material into ONE draw call!
    groups = {}
    for o in meshes:
        src_mat = o.data.materials[0].name if o.data.materials and o.data.materials[0] else ""
        target_name, ratio = MAT_RULES.get(src_mat, ("InteriorDark", 0.08))
        # Keep tiny meshes (under 300 tris) untouched so badges/logos/plates don't collapse
        tris = sum(max(0, len(p.vertices) - 2) for p in o.data.polygons)
        eff_ratio = 1.0 if tris < 280 else ratio
        key = (target_name, eff_ratio)
        groups.setdefault(key, []).append(o)

    decimated_by_target = {}
    for (target_name, ratio), objs in groups.items():
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            # Make sure mesh data is single-user and strip extra material slots
            if o.data.users > 1:
                o.data = o.data.copy()
            o.data.materials.clear()
            o.data.materials.append(new_mats[target_name])
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        joined = bpy.context.view_layer.objects.active
        joined.name = f"tmp_{target_name}_{int(ratio * 100)}"

        if ratio < 0.999:
            mod = joined.modifiers.new(name="Dec", type="DECIMATE")
            mod.decimate_type = "COLLAPSE"
            mod.ratio = ratio
            mod.use_collapse_triangulate = True
            bpy.ops.object.modifier_apply(modifier=mod.name)

        # Ensure smooth shading across curved body panels
        for poly in joined.data.polygons:
            poly.use_smooth = True

        decimated_by_target.setdefault(target_name, []).append(joined)

    # Final join: exactly 1 mesh object per target material -> ultra-low draw calls!
    root = bpy.data.objects.new("Hyundai_i20", None)
    bpy.context.collection.objects.link(root)

    # Strip unused UV layers from untextured materials to eliminate UV-seam vertex splits & shrink GLB massively!
    TEXTURED_TARGETS = {"TireRubber", "GrilleNet", "Plate", "ScreenInfotainment", "ScreenCluster"}
    total_tris = 0
    final_objs = []
    for target_name, objs in sorted(decimated_by_target.items()):
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        final = bpy.context.view_layer.objects.active
        final.name = target_name
        final.parent = root
        if target_name not in TEXTURED_TARGETS:
            while len(final.data.uv_layers) > 0:
                final.data.uv_layers.remove(final.data.uv_layers[0])
        tris = sum(max(0, len(p.vertices) - 2) for p in final.data.polygons)
        total_tris += tris
        final_objs.append(final)
        print(f"  {target_name:20s}: {tris:6d} tris")

    # Purge unused old materials, textures, and meshes so GLB stays ultra-clean
    bpy.ops.outliner.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)

    # Final dimension verification
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    for o in final_objs:
        mw = o.matrix_world
        for corner in o.bound_box:
            wc = mw @ Vector(corner)
            min_v.x = min(min_v.x, wc.x); max_v.x = max(max_v.x, wc.x)
            min_v.y = min(min_v.y, wc.y); max_v.y = max(max_v.y, wc.y)
            min_v.z = min(min_v.z, wc.z); max_v.z = max(max_v.z, wc.z)
    print(f"FINAL MESHES: {len(final_objs)}, TOTAL TRIS: {total_tris}")
    print(f"FINAL MIN: {tuple(round(x, 4) for x in min_v)}, MAX: {tuple(round(x, 4) for x in max_v)}")
    print(f"FINAL SIZE: {tuple(round(max_v[i] - min_v[i], 4) for i in range(3))}")

    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        use_selection=False,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_jpeg_quality=82,
    )
    print(f"EXPORTED {OUT_GLB} ({os.path.getsize(OUT_GLB) / (1024 * 1024):.2f} MB)")

    if PREVIEW_DIR:
        render_previews(PREVIEW_DIR)


def render_previews(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 960
    scene.render.resolution_y = 600
    scene.render.image_settings.file_format = "PNG"

    # Studio backdrop floor
    bpy.ops.mesh.primitive_plane_add(size=18, location=(0, 0, -0.002))
    floor = bpy.context.active_object
    fmat = make_pbr_mat("StudioFloor", (0.14, 0.15, 0.17), metallic=0.05, roughness=0.35, double_sided=False)
    floor.data.materials.append(fmat)

    # Bright neutral studio world + 3 lights
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.38, 0.40, 0.44, 1.0)
        bg.inputs[1].default_value = 0.85

    def add_area(loc, target, energy, size, color=(1, 1, 1)):
        ldata = bpy.data.lights.new("Area", type="AREA")
        ldata.energy = energy
        ldata.size = size
        ldata.color = color
        lobj = bpy.data.objects.new("Area", ldata)
        scene.collection.objects.link(lobj)
        lobj.location = loc
        direction = Vector(target) - Vector(loc)
        lobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    add_area((3.8, -4.2, 3.6), (0, 0, 0.7), 650, 3.5, (1.0, 0.97, 0.92))
    add_area((-4.0, 3.8, 3.2), (0, 0, 0.7), 500, 3.5, (0.90, 0.95, 1.0))
    add_area((0.0, 0.0, 4.5), (0, 0, 0.7), 420, 4.0, (1.0, 1.0, 1.0))

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 42
    cam = bpy.data.objects.new("Cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam

    views = [
        ("i20_front_34.png", (3.25, -4.25, 1.55), (0.0, -0.15, 0.68)),
        ("i20_rear_34.png",  (-3.15, 4.35, 1.60), (0.0, 0.15, 0.72)),
        ("i20_side.png",     (5.1, 0.0, 1.05),    (0.0, 0.0, 0.72)),
    ]
    for fname, pos, target in views:
        cam.location = pos
        cam.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(out_dir, fname)
        bpy.ops.render.render(write_still=True)
        print(f"RENDERED {scene.render.filepath}")


if __name__ == "__main__":
    main()
