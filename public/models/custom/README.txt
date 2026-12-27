# Custom Photorealistic Characters & Models Drop-In Folder

Place any `.glb` or `.gltf` (or `.fbx` converted with Blender) here:

## 1. Full-Routine Couple & Dog (Biggest Visual Upgrade!)
Download free rigged characters from:
- **Mixamo** (`https://www.mixamo.com`, free account): download as **FBX**
  - Save Her as: `partner_a.fbx`
  - Save Him as: `partner_b.fbx`
- **Sketchfab** (`https://sketchfab.com`, free filter + CC license): download as **GLB**
  - Save Dog as: `dog.glb`

### Convert `.fbx` -> `.glb` with Blender (1 command):
"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python scripts/blender_convert_fbx_to_glb.py

Once `partner_a.glb`, `partner_b.glb`, or `dog.glb` are here, refresh `http://localhost:5180` — they automatically replace the built-in couple/dog and follow the **entire** living-day routine (couch chat, chores, stairs, fight & make-up, sleep, dog follow & sit) with automatic animation clip cross-fading (`idle`, `walk`, `sit`, `sleep`)!

## 2. Custom Hero Furniture (Already Active!)
- `sofa.glb` (sculpted oatmeal bouclé 3-seater sofa)
- `bed.glb` (sculpted oak platform bed with flat pillows & wrinkled linen)
- `espresso.glb` (sculpted matte-charcoal & bronze espresso machine)
