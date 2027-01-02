import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { HOUSE } from './config.js';

// Load real photographic CC0 Poly Haven HDRIs for true IBL reflections & soft ambient bounce
export function loadRealHdris(renderer, onLoaded) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rgbe = new RGBELoader();

  const loadOne = (url) =>
    new Promise((resolve) => {
      rgbe.load(
        url,
        (tex) => {
          const env = pmrem.fromEquirectangular(tex).texture;
          tex.dispose();
          resolve(env);
        },
        undefined,
        () => resolve(null)
      );
    });

  Promise.all([
    loadOne('./public/models/hdri/courtyard.hdr'),
    loadOne('./public/models/hdri/courtyard_night.hdr'),
  ]).then(([dayEnv, nightEnv]) => {
    pmrem.dispose();
    if (dayEnv || nightEnv) onLoaded({ dayEnv, nightEnv });
  });
}

let REAL_MAX_ANISO = 8;

// Helper: normalize, scale, ground & configure textures on an already-loaded GLTF scene (avoids double-downloading!)
function prepareLoadedGltf(obj, opts) {
  const maxAniso = opts.maxAnisotropy || REAL_MAX_ANISO;
  obj.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = opts.castShadow !== false;
      child.receiveShadow = true;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const mat of mats) {
        if (!mat) continue;
        if (mat.map) { mat.map.anisotropy = maxAniso; mat.map.colorSpace = THREE.SRGBColorSpace; }
        if (mat.normalMap) { mat.normalMap.anisotropy = maxAniso; mat.normalMap.colorSpace = THREE.NoColorSpace; }
        if (mat.roughnessMap) { mat.roughnessMap.anisotropy = maxAniso; mat.roughnessMap.colorSpace = THREE.NoColorSpace; }
        if (mat.metalnessMap) { mat.metalnessMap.anisotropy = maxAniso; mat.metalnessMap.colorSpace = THREE.NoColorSpace; }
      }
    }
  });

  const box = new THREE.Box3().setFromObject(obj);
  const size = new THREE.Vector3();
  box.getSize(size);
  let scale = 1;
  if (opts.targetWidth && size.x > 0.001) {
    scale = opts.targetWidth / size.x;
  } else if (opts.targetHeight && size.y > 0.001) {
    scale = opts.targetHeight / size.y;
  } else if (opts.scale) {
    scale = opts.scale;
  }
  obj.scale.setScalar(scale);

  if (opts.rotY) obj.rotation.y = opts.rotY;
  obj.updateMatrixWorld(true);

  const grounded = new THREE.Box3().setFromObject(obj);
  const center = new THREE.Vector3();
  grounded.getCenter(center);

  obj.position.set(
    opts.x - (center.x - obj.position.x),
    opts.y - grounded.min.y,
    opts.z - (center.z - obj.position.z)
  );
  if (opts.tint && obj.isObject3D) {
    obj.traverse((c) => {
      if (c.isMesh && c.material && c.material.color && opts.tintMul) {
        c.material = c.material.clone();
        c.material.color.lerp(new THREE.Color(opts.tint), opts.tintMul);
      }
    });
  }
  return obj;
}

// Helper: load a GLTF model, scale cleanly to targetHeight (or targetWidth), ground bottom at y = supportY
function loadPlacedGltf(loader, url, opts) {
  return new Promise((resolve) => {
    loader.load(url, (gltf) => resolve(prepareLoadedGltf(gltf.scene, opts)), undefined, () => resolve(null));
  });
}

// Replace blocky procedural hero pieces with real artist-modeled CC0 Poly Haven 3D assets!
export async function loadRealFurniture(scene, placeholders = {}, maxAnisotropy = 8) {
  REAL_MAX_ANISO = Math.max(1, maxAnisotropy);
  const loader = new GLTFLoader();
  const realGroup = new THREE.Group();
  realGroup.name = 'RealPolyHavenAssets';
  scene.add(realGroup);

  const tasks = [
    // NOTE: Sofa_01 and modern_coffee_table_01 intentionally removed per user feedback:
    // keep the matching oatmeal linen sofa facing the TV and remove the coffee table.

    // 1. Living Room Modern Sculpted Armchair
    loadPlacedGltf(loader, './public/models/modern_arm_chair_01/modern_arm_chair_01.gltf', {
      x: -2.3, y: 0.028, z: -2.95,
      targetHeight: 0.84,
      rotY: -Math.PI * 0.78,
    }).then((m) => {
      if (m) {
        realGroup.add(m);
        if (placeholders.livingChair) placeholders.livingChair.visible = false;
      }
    }),

    // 2. Bedroom Modern Sculpted Corner Chair
    loadPlacedGltf(loader, './public/models/modern_arm_chair_01/modern_arm_chair_01.gltf', {
      x: -5.05, y: HOUSE.firstFloorY + 0.028, z: -3.05,
      targetHeight: 0.82,
      rotY: Math.PI * 0.25,
    }).then((m) => {
      if (m) {
        realGroup.add(m);
        if (placeholders.bedroomChair) placeholders.bedroomChair.visible = false;
      }
    }),

    // 3. Real Wooden Cabinet / Credenza beneath the 65" Frame OLED TV (exact height 0.82m so soundbar/turntable/lamp sit flush!)
    loadPlacedGltf(loader, './public/models/modern_wooden_cabinet/modern_wooden_cabinet.gltf', {
      x: -6.12, y: 0.0, z: 1.2,
      targetHeight: 0.82,
      rotY: Math.PI / 2,
    }).then((m) => {
      if (m) {
        realGroup.add(m);
        if (placeholders.credenza) placeholders.credenza.visible = false;
      }
    }),

    // 6. Real Photo-Scanned Potted Plants (Living room corner, doorstep & bedroom!)
    loadPlacedGltf(loader, './public/models/potted_plant_01/potted_plant_01.gltf', {
      x: -5.35, y: 0.0, z: -3.15,
      targetHeight: 1.48,
    }).then((m) => {
      if (m) {
        realGroup.add(m);
        if (placeholders.indoorTree) placeholders.indoorTree.visible = false;
      }
    }),
    loadPlacedGltf(loader, './public/models/potted_plant_02/potted_plant_02.gltf', {
      x: -5.28, y: -0.06, z: HOUSE.maxZ + 0.72,
      targetHeight: 0.92,
    }).then((m) => {
      if (m) {
        realGroup.add(m);
        if (placeholders.porchPlanters?.[0]) placeholders.porchPlanters[0].visible = false;
      }
    }),
    loadPlacedGltf(loader, './public/models/potted_plant_02/potted_plant_02.gltf', {
      x: -3.02, y: -0.06, z: HOUSE.maxZ + 0.72,
      targetHeight: 0.9,
      rotY: 1.4,
    }).then((m) => {
      if (m) {
        realGroup.add(m);
        if (placeholders.porchPlanters?.[1]) placeholders.porchPlanters[1].visible = false;
      }
    }),
    loadPlacedGltf(loader, './public/models/potted_plant_01/potted_plant_01.gltf', {
      x: -5.45, y: HOUSE.firstFloorY, z: 1.85,
      targetHeight: 1.05,
    }).then((m) => { if (m) realGroup.add(m); }),

    // 7. Real Artisan Ceramic Vases & Carved Wooden Bowl!
    loadPlacedGltf(loader, './public/models/ceramic_vase_01/ceramic_vase_01.gltf', {
      x: 3.92, y: 0.92, z: -1.35,
      targetHeight: 0.34,
    }).then((m) => {
      if (m) {
        realGroup.add(m);
        if (placeholders.kitchenVase) placeholders.kitchenVase.visible = false;
      }
    }),
    loadPlacedGltf(loader, './public/models/ceramic_vase_01/ceramic_vase_01.gltf', {
      x: 0.08, y: HOUSE.firstFloorY + 0.585, z: 0.03,
      targetHeight: 0.22,
    }).then((m) => {
      if (m) {
        realGroup.add(m);
        if (placeholders.bedVase) placeholders.bedVase.visible = false;
      }
    }),
    loadPlacedGltf(loader, './public/models/wooden_bowl_01/wooden_bowl_01.gltf', {
      x: 0.0, y: 1.108, z: -1.78, // on marble Living/Kitchen divider countertop!
      targetWidth: 0.28,
    }).then((m) => { if (m) realGroup.add(m); }),

    // 7B. Real Photo-Scanned Poly Haven Courtyard Ferns (lush natural depth outside glass doors!)
    ...[
      [-4.9, 0.02, -5.8, 0.56, 0.2],
      [-1.4, 0.02, -6.1, 0.62, 1.5],
      [2.6, 0.02, -5.9, 0.58, 2.8],
      [-7.2, 0.02, -2.0, 0.64, 0.9],
      [-7.1, 0.02, -4.4, 0.54, 3.6],
    ].map(([fx, fy, fz, fh, ry]) =>
      loadPlacedGltf(loader, './public/models/fern_02/fern_02.gltf', {
        x: fx, y: fy, z: fz,
        targetHeight: fh,
        rotY: ry,
      }).then((m) => { if (m) realGroup.add(m); })
    ),

    // 7C. PHASE 2: Real Photo-Scanned Kitchen Appliances, Cookware, Fruit, Bedroom & Decor!
    loadPlacedGltf(loader, './public/models/brass_pot_01/brass_pot_01.gltf', {
      x: 5.92, y: 0.96, z: -1.8, // right on induction burner under rising steam wisps!
      targetHeight: 0.17,
    }).then((m) => {
      if (m) {
        realGroup.add(m);
        if (placeholders.pot) placeholders.pot.visible = false;
      }
    }),
    loadPlacedGltf(loader, './public/models/brass_pan_01/brass_pan_01.gltf', {
      x: 6.1, y: 0.96, z: -1.44, // second induction burner!
      targetWidth: 0.28,
      rotY: Math.PI * 0.48,
    }).then((m) => {
      if (m) {
        realGroup.add(m);
        if (placeholders.pan) placeholders.pan.visible = false;
      }
    }),
    loadPlacedGltf(loader, './public/models/vintage_electric_kettle/vintage_electric_kettle.gltf', {
      x: 6.0, y: 0.946, z: -0.82,
      targetHeight: 0.25,
      rotY: -Math.PI * 0.55,
    }).then((m) => {
      if (m) {
        realGroup.add(m);
        if (placeholders.kettle) placeholders.kettle.visible = false;
      }
    }),
    // Real carved wooden fruit bowl + photo-scanned apples & lemons on Kitchen waterfall island!
    loadPlacedGltf(loader, './public/models/wooden_bowl_02/wooden_bowl_02.gltf', {
      x: 3.4, y: 0.92, z: -1.63,
      targetWidth: 0.34,
    }).then((m) => {
      if (m) {
        realGroup.add(m);
        if (placeholders.fruitBowl) placeholders.fruitBowl.visible = false;
      }
    }),
    loadPlacedGltf(loader, './public/models/food_apple_01/food_apple_01.gltf', {
      x: 3.35, y: 0.955, z: -1.61,
      targetWidth: 0.085,
    }).then((m) => { if (m) realGroup.add(m); }),
    loadPlacedGltf(loader, './public/models/food_apple_01/food_apple_01.gltf', {
      x: 3.45, y: 0.955, z: -1.66,
      targetWidth: 0.08,
      rotY: 1.8,
    }).then((m) => { if (m) realGroup.add(m); }),
    loadPlacedGltf(loader, './public/models/lemon/lemon.gltf', {
      x: 3.39, y: 0.955, z: -1.7,
      targetWidth: 0.075,
      rotY: 0.9,
    }).then((m) => { if (m) realGroup.add(m); }),
    // Floating kitchen shelf sculpted ceramic vase & entryway vessel
    loadPlacedGltf(loader, './public/models/ceramic_vase_02/ceramic_vase_02.gltf', {
      x: 6.3, y: 1.644, z: -1.12,
      targetHeight: 0.24,
    }).then((m) => { if (m) realGroup.add(m); }),
    loadPlacedGltf(loader, './public/models/ceramic_pot/ceramic_pot.gltf', {
      x: -5.98, y: 0.0, z: 3.25, // calm sculptural foyer accent beside oak closet!
      targetHeight: 0.42,
    }).then((m) => { if (m) realGroup.add(m); }),
    // Gleaming brass candleholders on marble Living/Kitchen divider countertop
    loadPlacedGltf(loader, './public/models/brass_candleholders/brass_candleholders.gltf', {
      x: 0.02, y: 1.108, z: -0.68,
      targetHeight: 0.24,
    }).then((m) => { if (m) realGroup.add(m); }),
    // Real bedside alarm clock on Bedroom limewash nightstand (actual top = FF + 0.585m, clear of book & vase!)
    loadPlacedGltf(loader, './public/models/alarm_clock_01/alarm_clock_01.gltf', {
      x: -0.14, y: HOUSE.firstFloorY + 0.585, z: -0.01,
      targetHeight: 0.11,
      rotY: -Math.PI * 0.45,
    }).then((m) => { if (m) realGroup.add(m); }),
    // Extra real photo-scanned potted greenery inside Upper Gallery landing!
    loadPlacedGltf(loader, './public/models/potted_plant_04/potted_plant_04.gltf', {
      x: 3.15, y: HOUSE.firstFloorY, z: 1.05,
      targetHeight: 0.65,
    }).then((m) => { if (m) realGroup.add(m); }),

    // 8. Real Round Wooden Bar Stools at the Kitchen marble island!
    ...[2.52, 3.25, 3.98].map((sx, idx) =>
      loadPlacedGltf(loader, './public/models/bar_chair_round_01/bar_chair_round_01.gltf', {
        x: sx, y: 0.0, z: -2.2,
        targetHeight: 0.72,
        rotY: Math.PI + (idx - 1) * 0.08,
      }).then((m) => {
        if (m) {
          realGroup.add(m);
          if (placeholders.stools && placeholders.stools[idx]) placeholders.stools[idx].visible = false;
        }
      })
    ),
  ];

  await Promise.all(tasks);
  return realGroup;
}

// PHASE 3 READY: Automatically discovers & loads any user-dropped .glb / .gltf files in public/models/custom/
// Supports sofa.glb, bed.glb, espresso.glb, AND rigged animated partner_a.glb, partner_b.glb, dog.glb via AnimationMixer!
export async function loadCustomModels(scene, placeholders = {}, onAnimatedMixer = null) {
  let list = [];
  try {
    const res = await fetch('./api/models');
    if (res.ok) {
      const data = await res.json();
      list = Array.isArray(data.custom) ? data.custom : [];
    }
  } catch {}
  // Static fallback for GitHub Pages (no Node /api/models server) so sofa, bed, espresso & Rocketbox couple load identically!
  if (!list.length) {
    list = ['bed.glb', 'espresso.glb', 'partner_a.glb', 'partner_b.glb', 'sofa.glb'];
  }

  const loader = new GLTFLoader();
  const group = new THREE.Group();
  group.name = 'CustomDroppedModels';
  scene.add(group);
  const loaded = [];

  for (const filename of list) {
    const base = filename.toLowerCase().replace(/\.(glb|gltf)$/, '');
    const url = `./public/models/custom/${encodeURIComponent(filename)}`;

    const gltf = await new Promise((resolve) => loader.load(url, resolve, undefined, () => resolve(null)));
    if (!gltf) continue;
    const obj = gltf.scene;
    if (base === 'sofa') {
      prepareLoadedGltf(obj, { x: -3.25, y: 0.028, z: 1.2, targetWidth: 3.32, rotY: Math.PI / 2 });
      group.add(obj);
      if (placeholders.sofa) placeholders.sofa.visible = false;
    } else if (base === 'bed') {
      prepareLoadedGltf(obj, { x: -0.92, y: HOUSE.firstFloorY + 0.028, z: -1.15, targetWidth: 2.16, rotY: 0 });
      group.add(obj);
      if (placeholders.bed) placeholders.bed.visible = false;
    } else if (base === 'espresso') {
      prepareLoadedGltf(obj, { x: 6.04, y: 0.946, z: -0.34, targetHeight: 0.36, rotY: -Math.PI / 2 });
      group.add(obj);
      if (placeholders.espresso) placeholders.espresso.visible = false;
    } else if (base === 'partner_a' || base === 'partner_b' || base === 'dog') {
      const cfg =
        base === 'partner_a'
          ? { x: -3.34, y: 0.028, z: 0.84, targetHeight: 1.66, rotY: -Math.PI * 0.41 }
          : base === 'partner_b'
          ? { x: -3.34, y: 0.028, z: 1.56, targetHeight: 1.76, rotY: -Math.PI * 0.61 }
          : { x: -3.6, y: 0.0, z: 6.6, targetHeight: 0.58, rotY: 0 };
      prepareLoadedGltf(obj, cfg);
      group.add(obj);
      if (gltf.animations && gltf.animations.length > 0 && onAnimatedMixer) {
        const mixer = new THREE.AnimationMixer(obj);
        const idleClip =
          gltf.animations.find((c) => /idle|sit|breath|stand/i.test(c.name)) ||
          gltf.animations[0];
        mixer.clipAction(idleClip).play();
        onAnimatedMixer(base, obj, mixer, gltf.animations);
      }
    } else if (gltf.animations && gltf.animations.length > 0 && onAnimatedMixer) {
      obj.traverse((c) => {
        if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; }
      });
      const mixer = new THREE.AnimationMixer(obj);
      const clip = gltf.animations[0];
      mixer.clipAction(clip).play();
      group.add(obj);
      onAnimatedMixer(base, obj, mixer, gltf.animations);
    }
    loaded.push(filename);
  }
  return loaded;
}
