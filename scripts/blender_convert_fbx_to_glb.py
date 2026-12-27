"""
One-command Mixamo/Sketchfab FBX -> optimized GLB converter using Blender 5.3.1!
Drop partner_a.fbx / partner_b.fbx (or any .fbx) into public/models/custom/ and run:

  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python scripts/blender_convert_fbx_to_glb.py

Converts every .fbx in public/models/custom/ to an optimized Y-up .glb with embedded textures & animations.
"""

import os
import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
CUSTOM_DIR = os.path.join(ROOT, "public", "models", "custom")


def convert_all():
    if not os.path.isdir(CUSTOM_DIR):
        print("No custom folder found:", CUSTOM_DIR)
        return
    fbx_files = [f for f in os.listdir(CUSTOM_DIR) if f.lower().endswith(".fbx")]
    if not fbx_files:
        print("No .fbx files found in", CUSTOM_DIR)
        return
    for name in fbx_files:
        src = os.path.join(CUSTOM_DIR, name)
        dst = os.path.join(CUSTOM_DIR, os.path.splitext(name)[0] + ".glb")
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.fbx(filepath=src, use_anim=True)
        bpy.ops.export_scene.gltf(
            filepath=dst,
            export_format="GLB",
            export_yup=True,
            export_apply=False,
            export_skins=True,
            export_animations=True,
            export_texcoords=True,
            export_normals=True,
            export_materials="EXPORT",
            export_image_format="AUTO",
        )
        print(f"[CONVERTED] {name} -> {os.path.basename(dst)} ({os.path.getsize(dst)/1024:.1f} KB)")


if __name__ == "__main__":
    convert_all()
