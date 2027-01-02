import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HOUSE, evaluateWalkable, isBlocked } from './config.js';
import { addContactShadow } from './geometry.js';

// High-DPI floating translucent warm architectural speech bubble sprite (readable from any angle!)
function makeSpeechBubble() {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    opacity: 0,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.22, 0.30, 1);
  sprite.renderOrder = 20;

  let currentText = '';
  let currentSpeaker = '';
  let currentHighlight = false;

  function setText(text, speaker = '', highlight = false) {
    if (text === currentText && speaker === currentSpeaker && highlight === currentHighlight) return;
    currentText = text;
    currentSpeaker = speaker;
    currentHighlight = !!highlight;
    ctx.clearRect(0, 0, 768, 192);
    if (!text) {
      tex.needsUpdate = true;
      return;
    }

    // Soft glass pill card (glowing warm gold when highlighted for dog bark book alert!)
    const bx = 26;
    const by = 18;
    const bw = 716;
    const bh = 132;
    const rad = 34;

    ctx.save();
    ctx.shadowColor = currentHighlight ? 'rgba(242, 198, 110, 0.85)' : 'rgba(18, 12, 8, 0.34)';
    ctx.shadowBlur = currentHighlight ? 28 : 18;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = currentHighlight ? 'rgba(42, 28, 15, 0.96)' : 'rgba(249, 243, 233, 0.94)';
    ctx.beginPath();
    ctx.moveTo(bx + rad, by);
    ctx.lineTo(bx + bw - rad, by);
    ctx.quadraticCurveTo(bx + bw, by, bx + bw, by + rad);
    ctx.lineTo(bx + bw, by + bh - rad);
    ctx.quadraticCurveTo(bx + bw, by + bh, bx + bw - rad, by + bh);
    // Pointer tail center
    ctx.lineTo(404, by + bh);
    ctx.lineTo(384, by + bh + 28);
    ctx.lineTo(364, by + bh);
    ctx.lineTo(bx + rad, by + bh);
    ctx.quadraticCurveTo(bx, by + bh, bx, by + bh - rad);
    ctx.lineTo(bx, by + rad);
    ctx.quadraticCurveTo(bx, by, bx + rad, by);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = currentHighlight ? '#f4cf84' : 'rgba(168, 134, 92, 0.55)';
    ctx.lineWidth = currentHighlight ? 6 : 3;
    ctx.stroke();

    if (speaker) {
      ctx.fillStyle = currentHighlight ? '#f7d894' : '#9a7446';
      ctx.font = '700 22px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(speaker.toUpperCase(), 384, 58);
    }

    ctx.fillStyle = currentHighlight ? '#fff7e6' : '#2c2219';
    ctx.font = currentHighlight ? '600 28px Georgia, serif' : '500 32px Georgia, serif';
    ctx.textAlign = 'center';
    const textY = speaker ? 108 : 96;
    ctx.fillText(text, 384, textY, bw - 56);
    tex.needsUpdate = true;
  }

  return { sprite, mat, setText };
}

// Sculpted articulated human with hip + knee + elbow + torso + head pivots for true natural sitting & conversation!
function makePerson({ skinHex, hairHex, topHex, bottomHex, isDress = false }) {
  const root = new THREE.Group();

  const skinMat = new THREE.MeshPhysicalMaterial({ color: skinHex, roughness: 0.62, sheen: 0.25 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.72 });
  const topMat = new THREE.MeshPhysicalMaterial({ color: topHex, roughness: 0.9, sheen: 0.55 });
  const botMat = new THREE.MeshPhysicalMaterial({ color: bottomHex, roughness: 0.92, sheen: 0.45 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x3b3128, roughness: 0.78 });

  // Track fallback primitive meshes so Blender-sculpted GLB parts swap in cleanly
  const fallbackMeshes = [];

  // Pelvis / body group drops smoothly when sitting on the sofa!
  const body = new THREE.Group();
  root.add(body);

  // Articulated leg builder (hip pivot -> thigh -> knee pivot -> shin -> shoe)
  const makeLeg = (hipX) => {
    const hip = new THREE.Group();
    hip.position.set(hipX, 0.84, 0);

    const thigh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.064, 0.28, 6, 12),
      isDress ? topMat : botMat
    );
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    hip.add(thigh);
    fallbackMeshes.push(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.4, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.052, 0.3, 6, 12),
      isDress ? skinMat : botMat
    );
    shin.position.y = -0.2;
    shin.castShadow = true;
    knee.add(shin);
    fallbackMeshes.push(shin);

    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.1, 4, 10), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, -0.41, 0.05);
    knee.add(shoe);
    fallbackMeshes.push(shoe);

    body.add(hip);
    return { hip, knee };
  };

  const legL = makeLeg(-0.095);
  const legR = makeLeg(0.095);

  // Upper torso pivot (allows warm side-leaning & breathing during couch conversations!)
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 0.88, 0);
  body.add(upperBody);

  const torso = new THREE.Mesh(
    isDress
      ? new THREE.CylinderGeometry(0.135, 0.168, 0.56, 20)
      : new THREE.CapsuleGeometry(0.145, 0.34, 8, 16),
    topMat
  );
  torso.scale.set(1.08, 1.0, 0.78);
  torso.position.y = 0.27;
  torso.castShadow = true;
  upperBody.add(torso);
  fallbackMeshes.push(torso);

  // Soft linen dress skirt (hidden/shortened naturally when seated so thighs drape cleanly)
  let skirt = null;
  if (isDress) {
    const skirtPts = [
      new THREE.Vector2(0.145, 0.24),
      new THREE.Vector2(0.19, 0.06),
      new THREE.Vector2(0.24, -0.2),
      new THREE.Vector2(0.27, -0.42),
    ];
    skirt = new THREE.Mesh(new THREE.LatheGeometry(skirtPts, 24), topMat.clone());
    skirt.material.side = THREE.DoubleSide;
    skirt.position.y = 0.02;
    skirt.castShadow = true;
    upperBody.add(skirt);
    fallbackMeshes.push(skirt);
  }

  // Articulated arm builder (shoulder -> upper arm -> elbow -> forearm -> hand)
  const makeArm = (shX) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(shX, 0.5, 0);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.2, 6, 10), topMat);
    upperArm.position.y = -0.14;
    upperArm.castShadow = true;
    shoulder.add(upperArm);
    fallbackMeshes.push(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.27, 0);
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.2, 6, 10), skinMat);
    forearm.position.y = -0.12;
    forearm.castShadow = true;
    elbow.add(forearm);
    fallbackMeshes.push(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), skinMat);
    hand.position.y = -0.26;
    elbow.add(hand);
    fallbackMeshes.push(hand);

    upperBody.add(shoulder);
    return { shoulder, elbow, hand };
  };

  const armL = makeArm(-0.19);
  const armR = makeArm(0.19);

  // Neck + head pivot (expressive listening nods, smiles & turns!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.6, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.1, 12), skinMat);
  neck.position.y = 0.04;
  headGroup.add(neck);
  fallbackMeshes.push(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.108, 22, 18), skinMat);
  head.scale.set(0.92, 1.06, 0.96);
  head.position.y = 0.17;
  head.castShadow = true;
  headGroup.add(head);
  fallbackMeshes.push(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.114, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  );
  hair.scale.set(0.94, 1.06, 1.0);
  hair.position.set(0, 0.175, -0.012);
  headGroup.add(hair);
  fallbackMeshes.push(hair);
  if (isDress) {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 12), hairMat);
    bun.position.set(0, 0.18, -0.115);
    headGroup.add(bun);
    fallbackMeshes.push(bun);
  }
  upperBody.add(headGroup);

  const shadow = addContactShadow(root, 0, 0.012, 0, 0.68, 0.68, 0.45);
  const bubble = makeSpeechBubble();
  bubble.sprite.position.set(0, 2.08, 0);
  root.add(bubble.sprite);

  return { root, body, upperBody, skirt, legL, legR, armL, armR, headGroup, shadow, bubble, fallbackMeshes };
}

// Couple colours (styled after the user's reference photo)
const LOOK = {
  HimSkin: 0x8d5a3e, HimHair: 0x0b0908, HimBrow: 0x0b0908, HimLip: 0x85504a,
  SageLinenShirt: 0x1d2746, TaupeChino: 0x23252b,
  HerSkin: 0xb27c58, HerHair: 0x100b09, HerBrow: 0x100b09,
  CreamLinenDress: 0x14606a, DressSash: 0xc9a24b,
};

// Curly hair, round metal glasses and a short beard, placed in head-local metres (optimized for integrated GPUs)
function addHisDetails(head) {
  const hair = new THREE.MeshStandardMaterial({ color: LOOK.HimHair, roughness: 0.55 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x3a302a, metalness: 0.9, roughness: 0.3 });
  const m4 = new THREE.Matrix4();
  const scatter = (radius, points, castShadow) => {
    const geo = new THREE.IcosahedronGeometry(radius, 0);
    const mesh = new THREE.InstancedMesh(geo, hair, points.length);
    points.forEach((p, i) => mesh.setMatrixAt(i, m4.makeTranslation(p[0], p[1], p[2])));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    head.add(mesh);
  };
  const curls = [];
  for (let i = 0; i < 160; i++) {
    const a = i * 2.39996, t = (i + 0.5) / 160, rad = Math.sqrt(t);
    curls.push([
      Math.cos(a) * rad * 0.108,
      0.232 + (1 - t) * 0.072 + Math.sin(i * 7.3) * 0.009,
      Math.sin(a) * rad * 0.1 - 0.004,
    ]);
  }
  scatter(0.022, curls, true);

  const beard = [];
  for (let y = 0.026; y <= 0.072; y += 0.007) {
    const inner = Math.max(0, 1 - ((y - 0.14) / 0.125) ** 2);
    const k = Math.sqrt(inner);
    for (let a = -1.15; a <= 1.15; a += 0.085) {
      beard.push([Math.sin(a) * 0.1 * k, y + Math.sin(a * 37) * 0.002, Math.cos(a) * 0.114 * k]);
    }
  }
  for (let x = -0.026; x <= 0.027; x += 0.005) {
    beard.push([x, 0.096 - Math.abs(x) * 0.15, 0.106]);
  }
  scatter(0.0044, beard, false); // skip shadow-map cost on tiny stubble dots

  const add = (geo, x, y, z) => {
    const mesh = new THREE.Mesh(geo, metal);
    mesh.position.set(x, y, z);
    head.add(mesh);
  };
  for (const side of [-1, 1]) {
    add(new THREE.TorusGeometry(0.027, 0.0016, 8, 28), side * 0.036, 0.151, 0.121);
    add(new THREE.BoxGeometry(0.04, 0.0025, 0.0025), side * 0.081, 0.158, 0.119);
    add(new THREE.BoxGeometry(0.0025, 0.0025, 0.12), side * 0.101, 0.158, 0.06);
  }
  add(new THREE.BoxGeometry(0.02, 0.0025, 0.0025), 0, 0.162, 0.121);
}

// Clean Three.js r172 MeshPhysicalMaterial upgrade (preserves internal defines & keeps true LOOK colours)
function upgradeSurface(m, recolored = false) {
  const n = m.name || '';
  const color = recolored ? new THREE.Color(LOOK[n]) : m.color.clone();
  let extra = null;
  if (/Skin/.test(n)) {
    extra = { roughness: 0.52, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xff9a7a), specularIntensity: 0.45 };
  } else if (/Lip/.test(n)) {
    extra = { roughness: 0.38, clearcoat: 0.25, clearcoatRoughness: 0.35 };
  } else if (/Iris|Pupil|Sclera/.test(n)) {
    extra = { roughness: 0.12, clearcoat: 1.0, clearcoatRoughness: 0.05 };
  } else if (/Hair|Brow/.test(n)) {
    extra = { roughness: 0.45, sheen: 0.6, sheenRoughness: 0.3, sheenColor: color.clone().multiplyScalar(2.2) };
  } else if (/Linen|Chino|Sash/.test(n)) {
    extra = { roughness: 0.88, sheen: 0.7, sheenRoughness: 0.8, sheenColor: color.clone().lerp(new THREE.Color(0xffffff), 0.3) };
  }
  if (!extra) return m; // metal, leather and wood stay as exported

  // Drop coloured diffuse map when overriding LOOK hex so navy/teal/gold don't multiply muddy dark;
  // keep normalMap & roughnessMap for full linen weave and skin-pore micro-texture!
  return new THREE.MeshPhysicalMaterial({
    name: n,
    color,
    map: recolored ? null : m.map,
    normalMap: m.normalMap,
    normalScale: m.normalScale ? m.normalScale.clone() : new THREE.Vector2(1, 1),
    roughnessMap: m.roughnessMap,
    metalnessMap: m.metalnessMap,
    metalness: m.metalness ?? 0,
    side: m.side,
    ...extra,
  });
}

// Mount Blender-sculpted articulated GLB parts into the exact existing kinematic pivots!
function attachBlenderPerson(person, url, maxAniso = 8) {
  const loader = new GLTFLoader();
  loader.load(
    url,
    (gltf) => {
      const src = gltf.scene;
      const pivotMap = {
        HEAD: person.headGroup,
        TORSO: person.upperBody,
        SKIRT: person.upperBody,
        THIGH_L: person.legL.hip,
        THIGH_R: person.legR.hip,
        SHIN_L: person.legL.knee,
        SHIN_R: person.legR.knee,
        UARM_L: person.armL.shoulder,
        UARM_R: person.armR.shoulder,
        FARM_L: person.armL.elbow,
        FARM_R: person.armR.elbow,
      };
      const roots = [...src.children];
      const upgraded = new Map();
      let mounted = 0;
      for (const node of roots) {
        const target = pivotMap[node.name];
        if (!target) continue;
        node.traverse((c) => {
          if (c.isMesh) {
            c.castShadow = true;
            c.receiveShadow = true;
            let m = c.material;
            if (m) {
              if (!upgraded.has(m)) {
                const hasLook = LOOK[m.name] !== undefined;
                const nextMat = upgradeSurface(m, hasLook);
                if (nextMat.map) { nextMat.map.colorSpace = THREE.SRGBColorSpace; nextMat.map.anisotropy = maxAniso; }
                if (nextMat.normalMap) { nextMat.normalMap.colorSpace = THREE.NoColorSpace; nextMat.normalMap.anisotropy = maxAniso; }
                if (nextMat.roughnessMap) { nextMat.roughnessMap.colorSpace = THREE.NoColorSpace; nextMat.roughnessMap.anisotropy = maxAniso; }
                upgraded.set(m, nextMat);
              }
              m = upgraded.get(m);
              // Clone only the skirt material for DoubleSide so bodice/sleeves stay single-sided
              if (node.name === 'SKIRT') {
                const skirtMat = m.clone();
                skirtMat.side = THREE.DoubleSide;
                c.material = skirtMat;
              } else {
                c.material = m;
              }
            }
          }
        });
        node.position.set(0, 0, 0);
        target.add(node);
        if (node.name === 'SKIRT') {
          person.skirt = node; // preserves automatic skirt hide when seated/sleeping!
        }
        mounted++;
      }
      if (url.includes('couple_him') && mounted > 0) addHisDetails(person.headGroup);
      if (mounted > 0) {
        for (const fm of person.fallbackMeshes) fm.visible = false;
      }
    },
    undefined,
    () => {
      // Safe silent fallback keeps built-in primitives if GLB is absent
    }
  );
}

// Sculpted friendly Cream/Golden Retriever companion dog!
function makeCompanionDog() {
  const root = new THREE.Group();
  const coatMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9be93,
    roughness: 0.86,
    sheen: 0.8,
    sheenColor: 0xf4e4c8,
    sheenRoughness: 0.8,
  });
  const earMat = new THREE.MeshPhysicalMaterial({ color: 0xc5a474, roughness: 0.88, sheen: 0.7 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.25, metalness: 0.1 });
  const collarMat = new THREE.MeshStandardMaterial({ color: 0x6b4730, roughness: 0.6 });
  const tagMat = new THREE.MeshStandardMaterial({ color: 0xd4b06a, roughness: 0.25, metalness: 0.9 });

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.46;
  root.add(bodyGroup);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.38, 8, 16), coatMat);
  torso.rotation.x = Math.PI / 2;
  torso.scale.set(0.95, 1.0, 1.04);
  torso.castShadow = true;
  bodyGroup.add(torso);

  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 14), coatMat);
  chest.position.set(0, -0.01, 0.19);
  chest.scale.set(0.92, 1.0, 1.05);
  chest.castShadow = true;
  bodyGroup.add(chest);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.018, 8, 18), collarMat);
  collar.position.set(0, 0.08, 0.24);
  collar.rotation.x = Math.PI * 0.34;
  bodyGroup.add(collar);
  const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.006, 12), tagMat);
  tag.position.set(0, -0.02, 0.32);
  tag.rotation.x = Math.PI / 2;
  bodyGroup.add(tag);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.15, 0.29);
  bodyGroup.add(headPivot);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.12, 18, 14), coatMat);
  skull.scale.set(0.96, 0.94, 1.06);
  skull.position.set(0, 0.07, 0.06);
  skull.castShadow = true;
  headPivot.add(skull);

  const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.08, 6, 12), coatMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, 0.03, 0.18);
  snout.castShadow = true;
  headPivot.add(snout);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), darkMat);
  nose.position.set(0, 0.045, 0.25);
  headPivot.add(nose);

  for (const sx of [-0.048, 0.048]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), darkMat);
    eye.position.set(sx, 0.095, 0.155);
    headPivot.add(eye);
  }

  for (const sx of [-0.115, 0.115]) {
    const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.1, 6, 10), earMat);
    ear.position.set(sx, 0.04, 0.05);
    ear.rotation.z = sx > 0 ? -0.35 : 0.35;
    ear.rotation.x = 0.25;
    ear.scale.set(0.65, 1.0, 1.15);
    ear.castShadow = true;
    headPivot.add(ear);
  }

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.05, -0.29);
  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.28, 6, 10), coatMat);
  tail.position.set(0, 0.11, -0.1);
  tail.rotation.x = -0.82;
  tail.castShadow = true;
  tailPivot.add(tail);
  bodyGroup.add(tailPivot);

  const makeLeg = (lx, lz) => {
    const p = new THREE.Group();
    p.position.set(lx, 0.36, lz);
    const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.26, 6, 10), coatMat);
    l.position.y = -0.16;
    l.castShadow = true;
    p.add(l);
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), coatMat);
    paw.scale.set(1.0, 0.65, 1.25);
    paw.position.set(0, -0.33, 0.025);
    p.add(paw);
    root.add(p);
    return p;
  };
  const legFL = makeLeg(-0.088, 0.18);
  const legFR = makeLeg(0.088, 0.18);
  const legBL = makeLeg(-0.088, -0.19);
  const legBR = makeLeg(0.088, -0.19);

  addContactShadow(root, 0, 0.01, 0, 0.62, 0.9, 0.45);
  const bubble = makeSpeechBubble();
  bubble.sprite.position.set(0, 1.12, 0.22);
  bubble.sprite.scale.set(1.3, 0.34, 1);
  root.add(bubble.sprite);

  return {
    root,
    bodyGroup,
    headPivot,
    tailPivot,
    legFL,
    legFR,
    legBL,
    legBR,
    bubble,
    x: -1.9,
    z: -1.8,
    y: 0,
    vx: 0,
    vz: 0,
    yaw: 0,
    trotPhase: 0,
    idleTime: 0,
    sitBlend: 0,
    follow: true,
  };
}

// Mount Blender-sculpted Golden/Cream Retriever parts onto the exact existing dog pivots!
function attachBlenderDog(dog, url, maxAniso = 8) {
  const loader = new GLTFLoader();
  loader.load(
    url,
    (gltf) => {
      const pivotMap = {
        BODY: dog.bodyGroup,
        HEAD: dog.headPivot,
        TAIL: dog.tailPivot,
        LEG_FL: dog.legFL,
        LEG_FR: dog.legFR,
        LEG_BL: dog.legBL,
        LEG_BR: dog.legBR,
      };
      const roots = [...gltf.scene.children];
      // Collect existing primitive meshes so we hide them ONLY if GLB mounts cleanly
      const oldMeshes = [];
      Object.values(pivotMap).forEach((grp) => {
        grp.children.forEach((ch) => {
          if (ch.isMesh) oldMeshes.push(ch);
        });
      });

      let mounted = 0;
      for (const node of roots) {
        const target = pivotMap[node.name];
        if (!target) continue;
        node.traverse((c) => {
          if (c.isMesh) {
            c.castShadow = true;
            c.receiveShadow = true;
            const m = c.material;
            if (m) {
              if (m.map) { m.map.colorSpace = THREE.SRGBColorSpace; m.map.anisotropy = maxAniso; }
              if (m.normalMap) { m.normalMap.colorSpace = THREE.NoColorSpace; m.normalMap.anisotropy = maxAniso; }
              if (m.roughnessMap) { m.roughnessMap.colorSpace = THREE.NoColorSpace; m.roughnessMap.anisotropy = maxAniso; }
            }
          }
        });
        node.position.set(0, 0, 0);
        target.add(node);
        mounted++;
      }
      if (mounted >= 5) {
        oldMeshes.forEach((m) => { m.visible = false; });
      }
    },
    undefined,
    () => {
      // Keeps procedural retriever fallback safely if GLB is unavailable
    }
  );
}

export function buildLife(scene, mats, maxAniso = 8) {
  const group = new THREE.Group();

  const partnerA = makePerson({
    skinHex: 0xd6ad8d,
    hairHex: 0x3b2a20,
    topHex: 0xf0e8dc,   // warm cream linen dress
    bottomHex: 0xf0e8dc,
    isDress: true,
  });
  const partnerB = makePerson({
    skinHex: 0xc99c7a,
    hairHex: 0x2a1f18,
    topHex: 0x8d9584,   // muted olive-sage linen shirt
    bottomHex: 0x564b3f, // warm taupe tailored trousers
    isDress: false,
  });

  // Household props
  const mugA = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.082, 14), mats.ceramic);
  mugA.position.set(0, -0.26, 0.045);
  partnerA.armR.elbow.add(mugA);

  const mugB = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.082, 14), mats.ceramicDark);
  mugB.position.set(0, -0.26, 0.045);
  partnerB.armL.elbow.add(mugB);

  const spoonB = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.34, 10), mats.oakWood);
  spoonB.position.set(0, -0.25, 0.09);
  spoonB.rotation.x = 1.25;
  partnerB.armR.elbow.add(spoonB);

  const wateringCan = new THREE.Group();
  wateringCan.add(new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.16, 16), mats.brushedBronze));
  const wcSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.018, 0.22, 10), mats.brushedBronze);
  wcSpout.position.set(0, 0.04, 0.12);
  wcSpout.rotation.x = 0.95;
  wateringCan.add(wcSpout);
  wateringCan.position.set(0, -0.27, 0.07);
  wateringCan.visible = false;
  partnerA.armR.elbow.add(wateringCan);

  // Swap primitive capsules for our Blender-sculpted articulated GLB characters (keeps ALL animations!)
  attachBlenderPerson(partnerA, './public/models/couple_her.glb', maxAniso);
  attachBlenderPerson(partnerB, './public/models/couple_him.glb', maxAniso);

  group.add(partnerA.root);
  group.add(partnerB.root);

  let coupleMode = 'routine'; // 'routine' (full day incl. fight+music+sleep!) | 'couch' | 'fight' | 'sleep' | 'hide'
  let showBubbles = true;
  let onAutoOpenBedroomDoor = null;
  let onMoodRequest = null;
  let fightClock = 0;

  // Dynamic non-repeating context-aware conversation engine (reacts to Morning/Dusk/Night, TV, dog & location!)
  const CONVERSATIONS = {
    morning: [
      [
        { who: 'a', text: 'I love how quiet the mornings feel here.' },
        { who: 'b', text: 'That sunlight through the garden glass is magic.' },
        { who: 'a', text: 'I could listen to those birds all day.' },
      ],
      [
        { who: 'b', text: 'Want me to brew a second espresso in a minute?' },
        { who: 'a', text: 'Only if you promise we stay on this couch longer.' },
        { who: 'b', text: 'Deal. Nowhere else we need to be today.' },
      ],
      [
        { who: 'a', text: 'The new frangipani by the window finally bloomed.' },
        { who: 'b', text: 'And the whole house smells fresh and calm.' },
        { who: 'a', text: 'Feels like waking up inside a postcard.' },
      ],
      [
        { who: 'b', text: 'Remember how long we dreamed about a place like this?' },
        { who: 'a', text: 'Look at the stairs... every photo brought us here.' },
        { who: 'b', text: 'Best chapter of our lives, starting right now.' },
      ],
    ],
    dusk: [
      [
        { who: 'a', text: 'That golden light on the limewash walls is so soft.' },
        { who: 'b', text: 'Golden hour makes this room feel like home.' },
        { who: 'a', text: 'Should we put a slow record on the turntable?' },
      ],
      [
        { who: 'b', text: 'What are we thinking for dinner tonight?' },
        { who: 'a', text: 'Something warm on the cooktop, candlelight on the counter.' },
        { who: 'b', text: 'Perfect. I will handle the chopping.' },
      ],
      [
        { who: 'a', text: 'Every step up those oak stairs feels so peaceful.' },
        { who: 'b', text: 'Especially when the little amber LEDs kick on.' },
      ],
    ],
    night: [
      [
        { who: 'b', text: 'The lamps look so warm against the quiet night.' },
        { who: 'a', text: 'Just stay right here beside me for a little while.' },
        { who: 'b', text: 'Always. This is my favorite part of the day.' },
      ],
      [
        { who: 'a', text: 'Did you notice how cozy the bedroom cove lights look?' },
        { who: 'b', text: 'We can head upstairs whenever you feel sleepy.' },
        { who: 'a', text: 'Five more minutes right here first.' },
      ],
      [
        { who: 'b', text: 'Listen how peaceful the courtyard gets after dark.' },
        { who: 'a', text: 'Nothing beats ending the day together like this.' },
      ],
    ],
    fireplace: [
      [
        { who: 'a', text: 'That warm fireplace glow hits just right.' },
        { who: 'b', text: 'Makes me want to grab a blanket and never move.' },
      ],
    ],
    tvArt: [
      [
        { who: 'b', text: 'That sunset frame art blends right into the plaster.' },
        { who: 'a', text: 'Feels calm — like a living painting.' },
      ],
    ],
    dogNear: [
      [
        { who: 'a', text: 'Look at our pup — wagging away waiting on us.' },
        { who: 'b', text: 'He definitely wants another lap up the curved stairs.' },
      ],
      [
        { who: 'b', text: 'I think he loves this bouclé rug more than we do.' },
        { who: 'a', text: 'Good boy, always staying right beside us.' },
      ],
    ],
  };

  const CHORE_LINES = {
    water: [
      'Fresh water for our courtyard plants.',
      'The olive tree is sprouting new leaves.',
      'Keeping our green sanctuary happy.',
    ],
    coffee: [
      'Brewing two warm espressos...',
      'Almost ready — extra crema today.',
      'Fresh roast smells incredible.',
    ],
    cook: [
      'Dinner is smelling amazing tonight.',
      'Just a little pinch of herbs left.',
      'Simmering nice and slow.',
    ],
    prep: [
      'Saved the sweetest fruit for you.',
      'Chopping fresh citrus for morning water.',
      'Everything tastes fresher right here.',
    ],
  };

  const DOG_LINES = [
    'Woof! Lead the way',
    'Walk upstairs with me?',
    'Cozy house, right?',
    'I am right beside you!',
    'Ooh, garden time?',
  ];

  // Stateful shuffle-bag dialogue scheduler so conversations never loop identically!
  const usedConvos = new Map();
  let activeConvo = null;
  let activeLineIdx = 0;
  let lineTimer = 0;
  let quietPause = 0.8; // natural quiet pause between conversations!
  let lastBucketKey = '';
  let lastDogLine = '';
  let dogLineTimer = 0;
  let dogCooldown = 4;
  let dogBookBarkTimer = 0;
  let dogBookBarkMsg = '';
  let chorePickA = { mode: '', text: '' };
  let chorePickB = { mode: '', text: '' };

  function pickNonRepeating(key, pool) {
    if (!pool || !pool.length) return null;
    let seen = usedConvos.get(key) || [];
    if (seen.length >= pool.length) seen = [];
    const candidates = pool.map((_, i) => i).filter((i) => !seen.includes(i));
    const idx = candidates[Math.floor(Math.random() * candidates.length)];
    seen.push(idx);
    usedConvos.set(key, seen);
    return pool[idx];
  }

  function evalDialogue(dt, elapsed, stA, stB, timeOfDay, tvMode, dogNearCouple) {
    if (!showBubbles || coupleMode === 'hide') return { a: null, b: null };

    if (stA.mode === 'sitChat' && stB.mode === 'sitChat') {
      const timeBucket = timeOfDay < 0.32 ? 'morning' : timeOfDay < 0.72 ? 'dusk' : 'night';
      // Switch gracefully into a fresh mood-appropriate topic if the user changes Day / Dusk / Night!
      if (lastBucketKey && lastBucketKey !== timeBucket && quietPause <= 0.2) {
        activeConvo = null;
        quietPause = 0.5;
      }
      lastBucketKey = timeBucket;

      if (!activeConvo) {
        quietPause -= dt;
        if (quietPause <= 0) {
          // Mix in contextual reactions (dog nearby, fireplace/art TV) organically!
          const roll = Math.random();
          let key = timeBucket;
          if (dogNearCouple && roll < 0.26) key = 'dogNear';
          else if (tvMode === 'fireplace' && roll >= 0.26 && roll < 0.42) key = 'fireplace';
          else if (tvMode === 'art' && roll >= 0.26 && roll < 0.42) key = 'tvArt';
          activeConvo = pickNonRepeating(key, CONVERSATIONS[key] || CONVERSATIONS[timeBucket]);
          activeLineIdx = 0;
          const line = activeConvo[0];
          lineTimer = Math.max(3.2, line.text.length * 0.085);
        }
        return { a: null, b: null };
      }

      lineTimer -= dt;
      if (lineTimer <= 0) {
        activeLineIdx++;
        if (activeLineIdx >= activeConvo.length) {
          activeConvo = null;
          quietPause = 2.6 + Math.random() * 2.4; // authentic relaxed silence between chats!
          return { a: null, b: null };
        }
        const nextLine = activeConvo[activeLineIdx];
        lineTimer = Math.max(3.2, nextLine.text.length * 0.085);
      }

      const cur = activeConvo[activeLineIdx];
      return cur.who === 'a'
        ? { a: { speaker: 'Her', text: cur.text }, b: null }
        : { a: null, b: { speaker: 'Him', text: cur.text } };
    }

    // Emotional Fight -> Hurt Silence -> Turntable ("Marakkavillaye") -> Reconcile bubbles!
    if (stA.emotionLine || stB.emotionLine) {
      return {
        a: stA.emotionLine ? { speaker: 'Her', text: stA.emotionLine } : null,
        b: stB.emotionLine ? { speaker: 'Him', text: stB.emotionLine } : null,
      };
    }

    // Alternate goodnight sleep bubble one speaker at a time synced to scene clock!
    const sleepPhase = Math.floor(elapsed / 5) % 2;
    const lineA =
      stA.mode === 'water' ? { speaker: 'Her', text: pickNonRepeating('choreA_water', CHORE_LINES.water) } :
        stA.mode === 'coffee' ? { speaker: 'Her', text: pickNonRepeating('choreA_coffee', CHORE_LINES.coffee) } :
          stA.mode === 'stair' ? { speaker: 'Her', text: 'Still love every portrait on this wall.' } :
            stA.mode === 'sleep' ? (sleepPhase === 0 ? { speaker: 'Her', text: 'Goodnight... sweet dreams.' } : null) : null;
    const lineB =
      stB.mode === 'cook' ? { speaker: 'Him', text: pickNonRepeating('choreB_cook', CHORE_LINES.cook) } :
        stB.mode === 'prep' ? { speaker: 'Him', text: pickNonRepeating('choreB_prep', CHORE_LINES.prep) } :
          stB.mode === 'stair' ? { speaker: 'Him', text: 'Heading up to rest — what a lovely day.' } :
            stB.mode === 'sleep' ? (sleepPhase === 1 ? { speaker: 'Him', text: 'Goodnight, my love.' } : null) : null;
    if (lineA && chorePickA.mode === stA.mode) lineA.text = chorePickA.text;
    else if (lineA) chorePickA = { mode: stA.mode, text: lineA.text };
    else chorePickA.mode = '';

    if (lineB && chorePickB.mode === stB.mode) lineB.text = chorePickB.text;
    else if (lineB) chorePickB = { mode: stB.mode, text: lineB.text };
    else chorePickB.mode = '';
    return { a: lineA, b: lineB };
  }

  // Couch seat coordinates & exact Bed lying coordinates (verified against platform bed in buildHouse.js!)
  const SEAT_A = { pos: [-3.34, 0.84], yaw: -Math.PI * 0.41 }; // facing TV & turned warmly south toward him!
  const SEAT_B = { pos: [-3.34, 1.56], yaw: -Math.PI * 0.61 }; // facing TV & turned warmly north toward her!
  const FF = HOUSE.firstFloorY;
  // Feet sit cleanly inside bed footboard (-1.92); heads rest squarely ON TOP of flat sleeping pillows (-0.31)!
  const BED_A = { pos: [-1.92, FF, -1.58], yaw: -Math.PI / 2 };
  const BED_B = { pos: [-1.92, FF, -0.72], yaw: -Math.PI / 2 };

  // Cozy draped cream-linen sleep blanket that covers waist, legs & shoes ONLY while sleeping (zero clipping/knee seams!)
  const sleepBlanketGeo = new THREE.BoxGeometry(1.22, 0.24, 1.98, 12, 4, 16);
  {
    const pos = sleepBlanketGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const edgeZ = Math.max(0, (Math.abs(z) - 0.72) / 0.27);
      const hump = Math.cos(Math.min(1, Math.abs(z + 0.43) / 0.42) * Math.PI * 0.5) * 0.085
        + Math.cos(Math.min(1, Math.abs(z - 0.43) / 0.42) * Math.PI * 0.5) * 0.085;
      const wrinkle = Math.sin(x * 7.2 + z * 3.1) * 0.014 + Math.cos(z * 8.4 - x * 4.5) * 0.01;
      if (y > -0.05) {
        pos.setY(i, y + hump - edgeZ * edgeZ * 0.16 + wrinkle);
      } else {
        pos.setY(i, y - edgeZ * edgeZ * 0.10);
      }
    }
    sleepBlanketGeo.computeVertexNormals();
  }
  const sleepBlanket = new THREE.Mesh(sleepBlanketGeo, mats.linenCream);
  sleepBlanket.position.set(-1.38, FF + 0.68, -1.15);
  sleepBlanket.castShadow = true;
  sleepBlanket.receiveShadow = true;
  sleepBlanket.visible = false;
  group.add(sleepBlanket);

  // Compute exact (x, y, z) position along the 18-step curved floating oak staircase (t: 0 bottom -> 1 top)
  function stairPoint(t, radius = 1.85) {
    const s = HOUSE.stair;
    const clamped = Math.max(0, Math.min(1, t));
    const angle = Math.PI * (1 - clamped);
    return [
      s.cx + Math.cos(angle) * radius,
      clamped * FF,
      s.cz + Math.sin(angle) * radius,
    ];
  }

  // Smooth linear segment interpolation across [x, y, z] waypoints
  function samplePath(u, pts) {
    const segs = pts.length - 1;
    const f = Math.max(0, Math.min(0.9999, u)) * segs;
    const i = Math.floor(f);
    const k = f - i;
    const a = pts[i];
    const b = pts[i + 1];
    return [
      THREE.MathUtils.lerp(a[0], b[0], k),
      THREE.MathUtils.lerp(a[1], b[1], k),
      THREE.MathUtils.lerp(a[2], b[2], k),
    ];
  }

  // Emotional Fight -> She turns away hurt -> HE plays "Marakkavillaye" on the turntable & convinces her back!
  function evalFightScene(t) {
    const c = t % 58;
    if (c < 12) {
      let lineA = null;
      let lineB = null;
      if (c < 4.2) lineA = "You always say we'll talk later... I waited all evening.";
      else if (c < 8.4) lineB = "I know I messed up. I didn't mean to ignore you.";
      else lineA = "I'm tired of excuses right now.";
      return {
        a: { pos: [-4.25, 0.72], y: 0, face: [-4.25, 1.72], mode: 'argue', emotionLine: lineA },
        b: { pos: [-4.25, 1.72], y: 0, face: [-4.25, 0.72], mode: 'argue', emotionLine: lineB },
        mood: null,
      };
    }
    if (c < 18) {
      // She turns away upset toward the garden window; he realizes he has to win her back!
      const u = Math.min(1, (c - 12) / 3.5);
      const pa = samplePath(u, [[-4.25, 0, 0.72], [-4.35, 0, -0.85]]);
      return {
        a: { pos: [pa[0], pa[2]], y: 0, face: [-4.5, -3.5], mode: u < 0.85 ? 'walk' : 'hurt', emotionLine: c < 15.2 ? 'Please just leave me alone for a bit.' : null },
        b: { pos: [-4.25, 1.65], y: 0, face: [-4.35, -0.85], mode: 'hurt', emotionLine: c >= 15.2 ? "I can't let you stay upset with me..." : null },
        mood: null,
      };
    }
    if (c < 25) {
      // HE walks straight to the Living Room vinyl turntable and plays Marakkavillaye for her!
      const u = Math.min(1, (c - 18) / 4.2);
      const pb = samplePath(u, [[-4.25, 0, 1.65], [-5.45, 0, 0.85], [-5.55, 0, 0.12]]);
      const atTable = u > 0.85;
      return {
        a: { pos: [-4.35, -0.85], y: 0, face: [-4.5, -3.5], mode: 'hurt', emotionLine: null },
        b: {
          pos: [pb[0], pb[2]],
          y: 0,
          face: [-6.1, 0.12],
          mode: atTable ? 'playMusic' : 'walk',
          emotionLine: atTable ? '♪ Playing Marakkavillaye for you...' : 'Wait... I know the one song you love.',
        },
        mood: atTable ? 'reconcile' : null,
      };
    }
    if (c < 43) {
      // HE walks up beside her and sincerely convinces her through the song until she softens & smiles!
      const u = Math.min(1, (c - 25) / 3.8);
      const pb = samplePath(u, [[-5.55, 0, 0.12], [-4.35, 0, 0.08]]);
      let lineA = null;
      let lineB = null;
      let modeA = 'hurt';
      if (c < 29.5) {
        lineB = 'Listen to our song for just one minute, please?';
        modeA = 'hurt';
      } else if (c < 34.0) {
        lineB = 'I never forget a promise to you — Marakkavillaye.';
        lineA = "Don't use my favorite song to cheat...";
        modeA = 'reconcile';
      } else if (c < 38.5) {
        lineB = "I'm truly sorry. No more 'later' — I'm right here.";
        lineA = '...That song gets me every single time.';
        modeA = 'reconcile';
      } else {
        lineB = 'So... can we start our evening over?';
        lineA = "Come here. You're forgiven.";
        modeA = 'reconcile';
      }
      const turnTowardHim = c >= 29.5;
      return {
        a: { pos: [-4.35, -0.85], y: 0, face: turnTowardHim ? [-4.35, 0.08] : [-4.5, -3.5], mode: modeA, emotionLine: lineA },
        b: { pos: [pb[0], pb[2]], y: 0, face: [-4.35, -0.85], mode: u < 0.88 ? 'walk' : 'reconcile', emotionLine: lineB },
        mood: 'reconcile',
      };
    }
    // Finally sitting peacefully close together on the couch while Marakkavillaye carries on!
    const endLineA = c < 50 ? null : 'Just never stop playing our song.';
    const endLineB = c < 50 ? 'Thank you for forgiving me.' : null;
    return {
      a: { pos: SEAT_A.pos, y: 0, yaw: SEAT_A.yaw, mode: 'sitChat', emotionLine: endLineA },
      b: { pos: SEAT_B.pos, y: 0, yaw: SEAT_B.yaw, mode: 'sitChat', emotionLine: endLineB },
      mood: 'reconcile',
    };
  }

  // Seamless Automatic Life Flow (192s loop — zero manual mode switching needed!):
  // 0–22s:    Sit & chat warmly on the couch
  // 22–56s:   Independent household chores (water olive tree, espresso, cook, island prep)
  // 56–64s:   Walk back smoothly into Living Room
  // 64–122s:  Emotional disagreement -> hurt silence -> HE plays "Marakkavillaye" -> reconciles on couch
  // 122–134s: Walk cleanly around diary bench to curved staircase
  // 134–147s: Climb 18-step curved staircase past portraits & enter Bedroom (auto-opens door)
  // 147–171s: Sleep peacefully together in canopy bed
  // 171–192s: Wake up, descend curved staircase, return cleanly to couch for the next day!
  const DAY_CYCLE = 192;
  let sleepForceTime = 0;
  let currentActivityLabel = 'Couch Chat';

  function evalRoutineA(t) {
    const c = t % DAY_CYCLE;
    if (c < 22) return { pos: SEAT_A.pos, y: 0, yaw: SEAT_A.yaw, mode: 'sitChat' };
    if (c < 29) {
      const p = samplePath((c - 22) / 7, [[-3.34, 0, 0.84], [-4.1, 0, -1.3], [-4.45, 0, -2.95]]);
      return { pos: [p[0], p[2]], y: p[1], face: [-5.35, -3.15], mode: 'walk' };
    }
    if (c < 40) return { pos: [-4.45, -2.95], y: 0, face: [-5.35, -3.15], mode: 'water' };
    if (c < 47) {
      const p = samplePath((c - 40) / 7, [[-4.45, 0, -2.95], [-1.3, 0, -3.6], [1.4, 0, -3.6], [5.25, 0, -0.34]]);
      return { pos: [p[0], p[2]], y: p[1], face: [6.2, -0.34], mode: 'walk' };
    }
    if (c < 56) return { pos: [5.25, -0.34], y: 0, face: [6.2, -0.34], mode: 'coffee' };
    if (c < 64) {
      // Walk cleanly south of island/divider, north of diary bench & around north end of sofa to meet him
      const p = samplePath((c - 56) / 8, [
        [5.25, 0, -0.34],
        [5.05, 0, 0.78],
        [0.85, 0, 0.92],
        [-2.15, 0, 0.65],
        [-2.55, 0, -0.78],
        [-4.25, 0, -0.78],
        [-4.25, 0, 0.72],
      ]);
      return { pos: [p[0], p[2]], y: p[1], mode: 'walk' };
    }
    if (c < 122) return evalFightScene(c - 64).a;
    if (c < 134) {
      // Walk cleanly north of diary bench toward bottom of curved staircase
      const p = samplePath((c - 122) / 12, [
        [-3.34, 0, 0.84],
        [-2.25, 0, 0.82],
        [-1.35, 0, 0.95],
        [-1.35, 0, 2.15],
        [-1.65, 0, 2.8],
      ]);
      return { pos: [p[0], p[2]], y: p[1], mode: 'walk' };
    }
    if (c < 142) {
      const p = stairPoint((c - 134) / 8, 1.65); // inner lane up the curved staircase!
      return { pos: [p[0], p[2]], y: p[1], mode: 'stair' };
    }
    if (c < 147) {
      const p = samplePath((c - 142) / 5, [[1.65, FF, 2.8], [1.65, FF, 1.72], [-0.45, FF, 1.72], [-1.95, FF, -1.58], [-1.78, FF, -1.58]]);
      return { pos: [p[0], p[2]], y: p[1], mode: 'walk' };
    }
    if (c < 171) return { pos: [BED_A.pos[0], BED_A.pos[2]], y: FF, yaw: BED_A.yaw, mode: 'sleep' };
    if (c < 176) {
      const p = samplePath((c - 171) / 5, [[-1.78, FF, -1.58], [-0.45, FF, 1.72], [1.65, FF, 1.72], [1.65, FF, 2.8]]);
      return { pos: [p[0], p[2]], y: p[1], mode: 'walk' };
    }
    if (c < 184) {
      const p = stairPoint(1 - (c - 176) / 8, 1.65); // walk smoothly back down!
      return { pos: [p[0], p[2]], y: p[1], mode: 'stair' };
    }
    const p = samplePath((c - 184) / 8, [
      [-1.65, 0, 2.8],
      [-1.35, 0, 2.15],
      [-1.35, 0, 0.95],
      [-2.25, 0, 0.82],
      [-3.34, 0, 0.84],
    ]);
    return { pos: [p[0], p[2]], y: p[1], mode: 'walk' };
  }

  function evalRoutineB(t) {
    const c = t % DAY_CYCLE;
    if (c < 22) return { pos: SEAT_B.pos, y: 0, yaw: SEAT_B.yaw, mode: 'sitChat' };
    if (c < 30) {
      const p = samplePath((c - 22) / 8, [[-3.34, 0, 1.56], [-1.2, 0, 0.98], [1.3, 0, 0.98], [5.18, 0, -1.62]]);
      return { pos: [p[0], p[2]], y: p[1], face: [6.25, -1.62], mode: 'walk' };
    }
    if (c < 44) return { pos: [5.18, -1.62], y: 0, face: [6.25, -1.62], mode: 'cook' };
    if (c < 49) {
      const p = samplePath((c - 44) / 5, [[5.18, 0, -1.62], [2.55, 0, -0.32]]);
      return { pos: [p[0], p[2]], y: p[1], face: [3.25, -1.45], mode: 'walk' };
    }
    if (c < 56) return { pos: [2.55, -0.32], y: 0, face: [3.25, -1.45], mode: 'prep' };
    if (c < 64) {
      const p = samplePath((c - 56) / 8, [
        [2.55, 0, -0.32],
        [1.45, 0, 0.88],
        [-0.95, 0, 0.92],
        [-2.15, 0, 0.92],
        [-2.25, 0, -0.95],
        [-4.25, 0, -0.95],
        [-4.85, 0, 1.25],
        [-4.25, 0, 1.72],
      ]);
      return { pos: [p[0], p[2]], y: p[1], mode: 'walk' };
    }
    if (c < 122) return evalFightScene(c - 64).b;
    if (c < 134) {
      // Walk cleanly south of diary bench toward bottom of curved staircase
      const p = samplePath((c - 122) / 12, [
        [-3.34, 0, 1.56],
        [-2.95, 0, 2.25],
        [-2.35, 0, 2.25],
        [-2.02, 0, 2.8],
      ]);
      return { pos: [p[0], p[2]], y: p[1], mode: 'walk' };
    }
    if (c < 142) {
      const p = stairPoint((c - 134) / 8, 2.02); // staggered outer lane behind Partner A!
      return { pos: [p[0], p[2]], y: p[1], mode: 'stair' };
    }
    if (c < 147) {
      const p = samplePath((c - 142) / 5, [[2.02, FF, 2.8], [2.02, FF, 1.72], [-0.45, FF, 1.72], [-2.1, FF, -0.72], [-1.78, FF, -0.72]]);
      return { pos: [p[0], p[2]], y: p[1], mode: 'walk' };
    }
    if (c < 171) return { pos: [BED_B.pos[0], BED_B.pos[2]], y: FF, yaw: BED_B.yaw, mode: 'sleep' };
    if (c < 176) {
      const p = samplePath((c - 171) / 5, [[-1.78, FF, -0.72], [-0.45, FF, 1.72], [2.02, FF, 1.72], [2.02, FF, 2.8]]);
      return { pos: [p[0], p[2]], y: p[1], mode: 'walk' };
    }
    if (c < 184) {
      const p = stairPoint(1 - (c - 176) / 8, 2.02);
      return { pos: [p[0], p[2]], y: p[1], mode: 'stair' };
    }
    const p = samplePath((c - 184) / 8, [
      [-2.02, 0, 2.8],
      [-2.35, 0, 2.25],
      [-2.95, 0, 2.25],
      [-3.34, 0, 1.56],
    ]);
    return { pos: [p[0], p[2]], y: p[1], mode: 'walk' };
  }

  // Peaceful horizontal sleeping pose resting cleanly ON TOP of the flat sleeping pillows (zero clipping / no floating arms!)
  function animateSleeping(p, dt, elapsed, isPartnerA) {
    if (p.skirt) p.skirt.visible = false;
    p.shadow.visible = false;

    p.body.position.y = THREE.MathUtils.lerp(p.body.position.y, 0.70 + Math.sin(elapsed * 1.15 + (isPartnerA ? 0 : 1.1)) * 0.008, Math.min(1, dt * 4));
    p.body.rotation.x = THREE.MathUtils.lerp(p.body.rotation.x, -Math.PI / 2, Math.min(1, dt * 4.5)); // lie flat face-up!
    p.upperBody.rotation.set(0, 0, isPartnerA ? 0.05 : -0.05);
    p.legL.hip.rotation.set(0.03, 0, -0.05);
    p.legR.hip.rotation.set(0.03, 0, 0.05);
    p.legL.knee.rotation.x = 0.06;
    p.legR.knee.rotation.x = 0.06;
    // Positive shoulder.x rests arms naturally DOWN flat beside hips/bed (negative lifts them toward ceiling!)
    p.armL.shoulder.rotation.set(0.10, 0, -0.14);
    p.armR.shoulder.rotation.set(0.10, 0, 0.14);
    p.armL.elbow.rotation.x = -0.12;
    p.armR.elbow.rotation.x = -0.12;
    p.headGroup.rotation.set(-0.08, isPartnerA ? 0.28 : -0.28, 0); // relaxed resting chin, turned fondly toward each other!
  }

  // Real turn-taking couple conversation choreography on the sofa!
  function animateSittingChat(p, dt, elapsed, isPartnerA) {
    // 28s natural conversation loop
    const beat = elapsed % 28;
    const aSpeaking = beat < 7.5 || (beat >= 21.0 && beat < 25.0);
    const bSpeaking = beat >= 7.5 && beat < 15.0;
    const watchTvTogether = beat >= 15.0 && beat < 21.0;
    const sharedLaugh = beat >= 25.0;

    const speaking = isPartnerA ? aSpeaking : bSpeaking;
    const listening = isPartnerA ? bSpeaking : aSpeaking;

    // Seat drop so hips sit naturally on the crowned sofa cushion (-0.40m) with feet flat on the jute rug!
    p.body.rotation.x = THREE.MathUtils.lerp(p.body.rotation.x, 0, Math.min(1, dt * 6));
    p.body.position.y = THREE.MathUtils.lerp(p.body.position.y, -0.40 + Math.sin(elapsed * 1.4 + (isPartnerA ? 0 : 1.5)) * 0.005, Math.min(1, dt * 5));
    if (p.skirt) {
      p.skirt.visible = false; // hide standing flare skirt while seated so thighs rest cleanly
    }
    p.shadow.visible = false;

    // True sitting hip + knee bend
    p.legL.hip.rotation.x = THREE.MathUtils.lerp(p.legL.hip.rotation.x, -1.52, Math.min(1, dt * 6));
    p.legR.hip.rotation.x = THREE.MathUtils.lerp(p.legR.hip.rotation.x, -1.52, Math.min(1, dt * 6));
    p.legL.knee.rotation.x = THREE.MathUtils.lerp(p.legL.knee.rotation.x, 1.52, Math.min(1, dt * 6));
    p.legR.knee.rotation.x = THREE.MathUtils.lerp(p.legR.knee.rotation.x, 1.52, Math.min(1, dt * 6));
    // Relaxed natural knee splay (slight organic difference)
    p.legL.hip.rotation.z = -0.06;
    p.legR.hip.rotation.z = 0.06;

    // Upper body warm lean toward each other (closer during cozy quiet moments & laughs!)
    const leanSign = isPartnerA ? 1 : -1;
    const targetLeanZ = watchTvTogether
      ? leanSign * 0.14   // cozy shoulder-lean closer while watching fireplace TV together!
      : sharedLaugh
        ? leanSign * 0.09
        : speaking
          ? leanSign * 0.07
          : leanSign * 0.04;
    const targetTwistY = watchTvTogether
      ? leanSign * -0.18  // turn gently toward the TV together
      : leanSign * 0.42;  // face warmly toward partner while conversing!
    const laughBob = sharedLaugh ? Math.sin(elapsed * 9.5 + (isPartnerA ? 0 : 0.7)) * 0.025 : 0;

    p.upperBody.rotation.z = THREE.MathUtils.lerp(p.upperBody.rotation.z, targetLeanZ, Math.min(1, dt * 2.5));
    p.upperBody.rotation.y = THREE.MathUtils.lerp(p.upperBody.rotation.y, targetTwistY, Math.min(1, dt * 2.5));
    p.upperBody.rotation.x = THREE.MathUtils.lerp(p.upperBody.rotation.x, -0.12 + laughBob, Math.min(1, dt * 4)); // relaxed back into sofa cushions!

    // Head expressions: speaking nods, attentive listening tilts, warm smiles, shared TV glances
    let headYaw = 0;
    let headPitch = 0;
    let headTilt = 0;
    if (watchTvTogether) {
      headYaw = leanSign * -0.25;
      headPitch = -0.04;
    } else if (sharedLaugh) {
      headYaw = leanSign * 0.25;
      headPitch = -0.08 + Math.sin(elapsed * 8.5) * 0.04;
      headTilt = leanSign * 0.12;
    } else if (speaking) {
      headYaw = leanSign * 0.2 + Math.sin(elapsed * 1.4) * 0.08;
      headPitch = Math.sin(elapsed * 2.2) * 0.07;
      headTilt = Math.sin(elapsed * 0.9) * 0.08;
    } else if (listening) {
      headYaw = leanSign * 0.24;
      headPitch = Math.pow(Math.max(0, Math.sin(elapsed * 1.2)), 3) * 0.14; // warm agreement nod!
      headTilt = leanSign * -0.1; // affectionate listening head tilt
    }
    p.headGroup.rotation.y = THREE.MathUtils.lerp(p.headGroup.rotation.y, headYaw, Math.min(1, dt * 4));
    p.headGroup.rotation.x = THREE.MathUtils.lerp(p.headGroup.rotation.x, headPitch, Math.min(1, dt * 4));
    p.headGroup.rotation.z = THREE.MathUtils.lerp(p.headGroup.rotation.z, headTilt, Math.min(1, dt * 4));

    // Expressive natural arm & hand gestures (resting comfortably on lap / gesturing while talking!)
    if (speaking) {
      const g1 = Math.sin(elapsed * 3.1 + (isPartnerA ? 0 : 1.1));
      const g2 = Math.cos(elapsed * 2.4 + (isPartnerA ? 0.4 : 0));
      p.armR.shoulder.rotation.x = THREE.MathUtils.lerp(p.armR.shoulder.rotation.x, -0.58 + g1 * 0.16, Math.min(1, dt * 5));
      p.armR.shoulder.rotation.z = THREE.MathUtils.lerp(p.armR.shoulder.rotation.z, -0.18 + g2 * 0.08, Math.min(1, dt * 5));
      p.armR.elbow.rotation.x = THREE.MathUtils.lerp(p.armR.elbow.rotation.x, -1.05 + g2 * 0.22, Math.min(1, dt * 5));

      p.armL.shoulder.rotation.x = THREE.MathUtils.lerp(p.armL.shoulder.rotation.x, -0.45 + g2 * 0.12, Math.min(1, dt * 5));
      p.armL.elbow.rotation.x = THREE.MathUtils.lerp(p.armL.elbow.rotation.x, -0.95 - g1 * 0.18, Math.min(1, dt * 5));
    } else if (listening && isPartnerA) {
      // Gentle relaxed mug sip while listening warmly!
      const sip = Math.pow(Math.max(0, Math.sin(elapsed * 0.55)), 6);
      p.armR.shoulder.rotation.x = THREE.MathUtils.lerp(p.armR.shoulder.rotation.x, -0.52 - sip * 0.45, Math.min(1, dt * 4));
      p.armR.elbow.rotation.x = THREE.MathUtils.lerp(p.armR.elbow.rotation.x, -1.12 - sip * 0.42, Math.min(1, dt * 4));
      p.armL.shoulder.rotation.x = THREE.MathUtils.lerp(p.armL.shoulder.rotation.x, -0.35, Math.min(1, dt * 4));
      p.armL.elbow.rotation.x = THREE.MathUtils.lerp(p.armL.elbow.rotation.x, -0.82, Math.min(1, dt * 4));
    } else {
      // Cozy hands resting naturally on lap / sofa cushion
      p.armR.shoulder.rotation.x = THREE.MathUtils.lerp(p.armR.shoulder.rotation.x, -0.38, Math.min(1, dt * 4));
      p.armR.shoulder.rotation.z = THREE.MathUtils.lerp(p.armR.shoulder.rotation.z, -0.06, Math.min(1, dt * 4));
      p.armR.elbow.rotation.x = THREE.MathUtils.lerp(p.armR.elbow.rotation.x, -0.92, Math.min(1, dt * 4));
      p.armL.shoulder.rotation.x = THREE.MathUtils.lerp(p.armL.shoulder.rotation.x, -0.38, Math.min(1, dt * 4));
      p.armL.elbow.rotation.x = THREE.MathUtils.lerp(p.armL.elbow.rotation.x, -0.92, Math.min(1, dt * 4));
    }
  }

  function animateStanding(p, dt, elapsed, st, phaseOff, isPartnerA, groundSpeed = 0) {
    if (p.skirt) p.skirt.visible = true;
    p.shadow.visible = true;
    p.body.rotation.x = THREE.MathUtils.lerp(p.body.rotation.x, 0, Math.min(1, dt * 6));

    const moving = groundSpeed > 0.08;
    // Speed-synced stride phase prevents sliding/moonwalking on floors & curved stairs!
    if (moving) {
      p._walkPhase = (p._walkPhase || 0) + dt * THREE.MathUtils.clamp(groundSpeed * 4.4, 2.2, 7.2);
    }
    const wp = (p._walkPhase || 0) + phaseOff;
    const strideAmp = moving ? THREE.MathUtils.clamp(groundSpeed * 0.34, 0.14, 0.38) : 0;

    const targetBob = moving ? Math.abs(Math.cos(wp)) * 0.022 : Math.sin(elapsed * 1.45 + phaseOff) * 0.008;
    p.body.position.y = THREE.MathUtils.lerp(p.body.position.y, targetBob, Math.min(1, dt * 7));
    p.upperBody.rotation.x = THREE.MathUtils.lerp(p.upperBody.rotation.x, moving ? 0.045 : 0, Math.min(1, dt * 5));
    p.upperBody.rotation.y = THREE.MathUtils.lerp(p.upperBody.rotation.y, 0, Math.min(1, dt * 5));
    p.upperBody.rotation.z = THREE.MathUtils.lerp(p.upperBody.rotation.z, moving ? Math.sin(wp) * 0.025 : 0, Math.min(1, dt * 5));
    p.legL.hip.rotation.z = 0;
    p.legR.hip.rotation.z = 0;
    p.legL.knee.rotation.x = THREE.MathUtils.lerp(p.legL.knee.rotation.x, moving ? Math.max(0, Math.sin(wp)) * 0.42 : 0, Math.min(1, dt * 8));
    p.legR.knee.rotation.x = THREE.MathUtils.lerp(p.legR.knee.rotation.x, moving ? Math.max(0, -Math.sin(wp)) * 0.42 : 0, Math.min(1, dt * 8));

    if (moving) {
      const stride = Math.sin(wp) * strideAmp;
      p.legL.hip.rotation.x = stride;
      p.legR.hip.rotation.x = -stride;
      p.armL.shoulder.rotation.x = -stride * 0.65;
      p.armR.shoulder.rotation.x = stride * 0.65;
      p.armL.elbow.rotation.x = THREE.MathUtils.lerp(p.armL.elbow.rotation.x, -0.22 - Math.max(0, stride) * 0.25, Math.min(1, dt * 6));
      p.armR.elbow.rotation.x = THREE.MathUtils.lerp(p.armR.elbow.rotation.x, -0.22 - Math.max(0, -stride) * 0.25, Math.min(1, dt * 6));
    } else {
      p.legL.hip.rotation.x = THREE.MathUtils.lerp(p.legL.hip.rotation.x, 0, dt * 5);
      p.legR.hip.rotation.x = THREE.MathUtils.lerp(p.legR.hip.rotation.x, 0, dt * 5);
      if (st.mode === 'argue') {
        const gest = Math.sin(elapsed * 4.8 + phaseOff);
        p.armR.shoulder.rotation.x = -0.78 + gest * 0.22;
        p.armR.elbow.rotation.x = -0.88 - gest * 0.2;
        p.armL.shoulder.rotation.x = -0.58 - gest * 0.14;
        p.armL.elbow.rotation.x = -0.95;
        p.headGroup.rotation.y = gest * 0.16;
        p.headGroup.rotation.x = -0.04;
      } else if (st.mode === 'hurt') {
        p.armL.shoulder.rotation.x = -0.35;
        p.armL.elbow.rotation.x = -1.25;
        p.armR.shoulder.rotation.x = -0.35;
        p.armR.elbow.rotation.x = -1.25;
        p.headGroup.rotation.x = 0.22;
        p.headGroup.rotation.y = isPartnerA ? -0.35 : 0.35;
      } else if (st.mode === 'playMusic') {
        p.armR.shoulder.rotation.x = -0.72 + Math.sin(elapsed * 2.2) * 0.08;
        p.armR.elbow.rotation.x = -0.42;
        p.headGroup.rotation.x = 0.26;
      } else if (st.mode === 'reconcile') {
        p.armR.shoulder.rotation.x = -0.42 + Math.sin(elapsed * 1.4) * 0.06;
        p.armR.elbow.rotation.x = -0.72;
        p.armL.shoulder.rotation.x = -0.36;
        p.armL.elbow.rotation.x = -0.62;
        p.headGroup.rotation.x = 0.06;
        p.headGroup.rotation.z = isPartnerA ? 0.1 : -0.1;
      } else if (st.mode === 'water' && isPartnerA) {
        p.armR.shoulder.rotation.x = -0.68 + Math.sin(elapsed * 1.8) * 0.08;
        p.armR.elbow.rotation.x = -0.45;
        p.headGroup.rotation.x = 0.14;
      } else if (st.mode === 'cook' && !isPartnerA) {
        p.armR.shoulder.rotation.x = -0.72 + Math.sin(elapsed * 2.6) * 0.12;
        p.armR.elbow.rotation.x = -0.65;
        p.headGroup.rotation.x = 0.18;
      } else if (st.mode === 'coffee' || st.mode === 'prep') {
        p.armR.shoulder.rotation.x = -0.58 + Math.sin(elapsed * 1.9 + phaseOff) * 0.1;
        p.armR.elbow.rotation.x = -0.75;
        p.headGroup.rotation.x = 0.12;
      } else {
        p.armR.shoulder.rotation.x = 0;
        p.armR.elbow.rotation.x = -0.12;
      }
    }
  }

  function updatePerson(p, dt, elapsed, st, phaseOff, isPartnerA, camPos = null) {
    const prevX = p.root.position.x;
    const prevZ = p.root.position.z;
    const dx = st.pos[0] - prevX;
    const dz = st.pos[1] - prevZ;
    const dist = Math.hypot(dx, dz);

    // Real velocity-damped horizontal movement (smooth accel/decel, zero robotic snaps!)
    const maxSpeed = st.mode === 'sitChat' || st.mode === 'sleep' ? 1.15 : 1.38;
    const desiredVx = dist > 0.02 ? (dx / dist) * Math.min(maxSpeed, dist * 3.4) : 0;
    const desiredVz = dist > 0.02 ? (dz / dist) * Math.min(maxSpeed, dist * 3.4) : 0;
    p._vx = THREE.MathUtils.lerp(p._vx || 0, desiredVx, Math.min(1, dt * 6.5));
    p._vz = THREE.MathUtils.lerp(p._vz || 0, desiredVz, Math.min(1, dt * 6.5));

    p.root.position.x += p._vx * dt;
    p.root.position.z += p._vz * dt;
    const groundSpeed = Math.hypot(p._vx, p._vz);

    // Ground cleanly on actual floor/stair tread height when walking, targetY on bed/couch
    const sample = evaluateWalkable(p.root.position.x, p.root.position.z, p.root.position.y);
    const targetY = st.mode === 'sleep' || !sample.valid ? (st.y ?? 0) : sample.floorY;
    p.root.position.y = THREE.MathUtils.lerp(p.root.position.y, targetY, Math.min(1, dt * 6.0));

    const targetYaw = (st.mode === 'sitChat' || st.mode === 'sleep') && dist < 0.25
      ? st.yaw
      : dist > 0.08
        ? Math.atan2(dx, dz)
        : st.face
          ? Math.atan2(st.face[0] - p.root.position.x, st.face[1] - p.root.position.z)
          : st.yaw || 0;

    let diff = targetYaw - p.root.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    p.root.rotation.y += diff * Math.min(1, dt * 4.2);

    // Courtesy: auto-open the hinged oak Bedroom Door as soon as either partner approaches upstairs!
    if (p.root.position.y > 2.8 && p.root.position.x > -0.2 && p.root.position.x < 2.3 && p.root.position.z > 0.8 && p.root.position.z < 2.6 && onAutoOpenBedroomDoor) {
      onAutoOpenBedroomDoor();
    }

    if (st.mode === 'sleep' && dist < 0.25) {
      animateSleeping(p, dt, elapsed, isPartnerA);
      if (p.extMounted) setExtAnim(isPartnerA ? 'partner_a' : 'partner_b', 'sleep');
    } else if (st.mode === 'sitChat' && dist < 0.24) {
      animateSittingChat(p, dt, elapsed, isPartnerA);
      if (p.extMounted) setExtAnim(isPartnerA ? 'partner_a' : 'partner_b', 'sit');
    } else {
      animateStanding(p, dt, elapsed, st, phaseOff, isPartnerA, groundSpeed);
      if (p.extMounted) setExtAnim(isPartnerA ? 'partner_a' : 'partner_b', groundSpeed > 0.08 ? 'walk' : 'idle');
      // Warm living awareness: briefly glance toward the user when walking close by!
      if (camPos && st.mode !== 'argue' && st.mode !== 'hurt' && st.mode !== 'playMusic') {
        const pDist = Math.hypot(camPos.x - p.root.position.x, camPos.z - p.root.position.z);
        const sameFl = Math.abs(camPos.y - (p.root.position.y + 1.5)) < 1.8;
        if (sameFl && pDist < 3.1 && pDist > 0.5) {
          let lookRel = Math.atan2(camPos.x - p.root.position.x, camPos.z - p.root.position.z) - p.root.rotation.y;
          while (lookRel > Math.PI) lookRel -= Math.PI * 2;
          while (lookRel < -Math.PI) lookRel += Math.PI * 2;
          lookRel = THREE.MathUtils.clamp(lookRel, -0.75, 0.75);
          p.headGroup.rotation.y = THREE.MathUtils.lerp(p.headGroup.rotation.y, lookRel * 0.75, Math.min(1, dt * 3.5));
        }
      }
    }
  }

  // Initialize BOTH seated warmly on the oatmeal linen couch right when the user opens the front door!
  partnerA.root.position.set(SEAT_A.pos[0], 0, SEAT_A.pos[1]);
  partnerA.root.rotation.y = SEAT_A.yaw;
  partnerB.root.position.set(SEAT_B.pos[0], 0, SEAT_B.pos[1]);
  partnerB.root.rotation.y = SEAT_B.yaw;

  const dog = makeCompanionDog();
  dog.root.position.set(dog.x, 0, dog.z);
  attachBlenderDog(dog, './public/models/companion_dog.glb', maxAniso);
  group.add(dog.root);
  scene.add(group);

  function update(dt, elapsed, camPos, camYaw, _playerFloorY, bedroomDoorOpen = true, timeOfDay = 0.08, tvMode = 'fireplace', ball = null) {
    // 1. Update couple (default: warm sitting sofa conversation right in view!)
    if (coupleMode !== 'hide') {
      let stA, stB;
      if (coupleMode === 'couch') {
        stA = { pos: SEAT_A.pos, y: 0, yaw: SEAT_A.yaw, mode: 'sitChat' };
        stB = { pos: SEAT_B.pos, y: 0, yaw: SEAT_B.yaw, mode: 'sitChat' };
        if (onMoodRequest) onMoodRequest(timeOfDay < 0.32 ? 'morning' : timeOfDay < 0.72 ? 'romantic' : 'sleep');
      } else if (coupleMode === 'fight') {
        fightClock += dt;
        const fs = evalFightScene(fightClock);
        stA = fs.a;
        stB = fs.b;
        if (fs.mood === 'reconcile' && onMoodRequest) {
          onMoodRequest('reconcile');
        }
      } else if (coupleMode === 'sleep') {
        sleepForceTime += dt;
        // Walk up curved stairs straight to bed immediately & stay sleeping peacefully!
        const tClimb = Math.min(160, 134 + sleepForceTime);
        stA = evalRoutineA(tClimb);
        stB = evalRoutineB(tClimb);
        currentActivityLabel = stA.mode === 'sleep' ? 'Sleeping Upstairs' : 'Heading to Bedroom';
        if (stA.mode === 'sleep' && onMoodRequest) onMoodRequest('sleep');
      } else {
        const c = elapsed % DAY_CYCLE;
        stA = evalRoutineA(elapsed);
        stB = evalRoutineB(elapsed);
        if (c < 22) currentActivityLabel = 'Couch Chat';
        else if (c < 56) currentActivityLabel = 'Household Chores';
        else if (c < 64) currentActivityLabel = 'Meeting in Living Room';
        else if (c < 82) currentActivityLabel = 'Argument';
        else if (c < 107) currentActivityLabel = 'Making Up (Marakkavillaye)';
        else if (c < 122) currentActivityLabel = 'Reconciled on Couch';
        else if (c < 147) currentActivityLabel = 'Heading Upstairs';
        else if (c < 171) currentActivityLabel = 'Sleeping Upstairs';
        else currentActivityLabel = 'New Morning';

        // Auto-select fitting house music mood for every moment in the seamless flow!
        if (onMoodRequest) {
          if (c >= 82 && c < 134) onMoodRequest('reconcile');
          else if (c >= 134 && c < 176) onMoodRequest('sleep');
          else if (c >= 64 && c < 82) onMoodRequest('romantic');
          else if (timeOfDay >= 0.35 && timeOfDay < 0.72) onMoodRequest('romantic');
          else onMoodRequest('morning');
        }
      }

      mugA.visible = stA.mode === 'sitChat' || stA.mode === 'coffee';
      wateringCan.visible = stA.mode === 'water';
      spoonB.visible = stB.mode === 'cook';
      mugB.visible = stB.mode === 'sitChat';
      sleepBlanket.visible = stA.mode === 'sleep' || stB.mode === 'sleep';

      updatePerson(partnerA, dt, elapsed, stA, 0.0, true, camPos);
      updatePerson(partnerB, dt, elapsed, stB, 1.7, false, camPos);

      // Soft personal-space repulsion between standing/walking partners so they never merge inside each other!
      if (stA.mode !== 'sitChat' && stB.mode !== 'sitChat' && stA.mode !== 'sleep' && stB.mode !== 'sleep') {
        const abX = partnerB.root.position.x - partnerA.root.position.x;
        const abZ = partnerB.root.position.z - partnerA.root.position.z;
        const abY = Math.abs(partnerB.root.position.y - partnerA.root.position.y);
        const abDist = Math.hypot(abX, abZ);
        if (abY < 0.8 && abDist > 0.001 && abDist < 0.54) {
          const push = (0.54 - abDist) * 0.5 * Math.min(1, dt * 6);
          const nx = abX / abDist;
          const nz = abZ / abDist;
          partnerA.root.position.x -= nx * push;
          partnerA.root.position.z -= nz * push;
          partnerB.root.position.x += nx * push;
          partnerB.root.position.z += nz * push;
        }
      }

      // Update floating speech bubbles cleanly above whoever is speaking (distance-attenuated!)
      const dogNearCouple = Math.hypot(dog.x - -3.34, dog.z - 1.2) < 3.4;
      const dlg = evalDialogue(dt, elapsed, stA, stB, timeOfDay, tvMode, dogNearCouple);
      const updateBubble = (person, entry, mode) => {
        const dist = Math.hypot(camPos.x - person.root.position.x, camPos.z - person.root.position.z);
        const targetY = (mode === 'sleep' ? 1.18 : mode === 'sitChat' ? 1.66 : 2.08) + Math.sin(elapsed * 2.2) * 0.025;
        person.bubble.sprite.position.y = THREE.MathUtils.lerp(person.bubble.sprite.position.y, targetY, Math.min(1, dt * 6));
        const inEarshot = dist < 9.5;
        if (entry && inEarshot) {
          person.bubble.setText(entry.text, entry.speaker);
          person.bubble.mat.opacity = THREE.MathUtils.lerp(person.bubble.mat.opacity, 0.96, Math.min(1, dt * 6));
        } else {
          person.bubble.mat.opacity = THREE.MathUtils.lerp(person.bubble.mat.opacity, 0, Math.min(1, dt * 6));
        }
      };
      updateBubble(partnerA, dlg.a, stA.mode);
      updateBubble(partnerB, dlg.b, stB.mode);
    } else {
      partnerA.bubble.mat.opacity = 0;
      partnerB.bubble.mat.opacity = 0;
    }

    // 2. Update companion dog with momentum, multi-ray feeler steering, stair grounding, fetch-ball play & sitting pose!
    const sideAngle = camYaw - Math.PI * 0.34;
    let goalX = camPos.x - Math.sin(sideAngle) * 1.28;
    let goalZ = camPos.z - Math.cos(sideAngle) * 1.28;
    let chasingBall = false;
    if (ball && dog.follow && Math.abs(ball.y - dog.y) < 0.85) {
      const ballDistToDog = Math.hypot(ball.x - dog.x, ball.z - dog.z);
      const ballSpeed = Math.hypot(ball.vx, ball.vz);
      if ((ballSpeed > 0.18 && ballDistToDog < 5.5) || (ballDistToDog < 1.6 && ballSpeed > 0.06)) {
        goalX = ball.x;
        goalZ = ball.z;
        chasingBall = true;
      }
      // Gentle playful nose-nudge when the dog reaches a rolling fetch ball!
      if (chasingBall && ballDistToDog < 0.44 && ball.nudge) {
        const backX = camPos.x - ball.x;
        const backZ = camPos.z - ball.z;
        ball.nudge(backX, backZ);
      }
    }

    const canDogStep = (nx, nz) => {
      const walkInfo = evaluateWalkable(nx, nz, dog.y);
      if (!walkInfo.valid) return null;
      if (isBlocked(nx, nz, dog.x, dog.z, walkInfo.floorY, bedroomDoorOpen)) return null;
      if (coupleMode !== 'hide') {
        for (const person of [partnerA, partnerB]) {
          const pd = Math.hypot(nx - person.root.position.x, nz - person.root.position.z);
          if (Math.abs(walkInfo.floorY - person.root.position.y) < 1.2 && pd < 0.62) return null;
        }
      }
      return walkInfo;
    };

    let desiredVx = 0;
    let desiredVz = 0;
    let onStairNow = false;
    const dx = goalX - dog.x;
    const dz = goalZ - dog.z;
    const dist = Math.hypot(dx, dz);

    if (dog.follow && dist > (chasingBall ? 0.28 : 0.42)) {
      const baseAngle = Math.atan2(dx, dz);
      const speed = chasingBall
        ? Math.min(2.1, Math.max(0.75, dist * 1.15))
        : Math.min(1.68, Math.max(0.42, (dist - 0.25) * 0.92));
      const lookAhead = Math.min(0.45, Math.max(0.18, speed * 0.28));
      // Multi-ray feeler steering smoothly routes around sofa, island, divider & doorway!
      const offsets = [0, 0.48, -0.48, 0.96, -0.96, 1.4, -1.4];
      for (const off of offsets) {
        const ang = baseAngle + off;
        const probeX = dog.x + Math.sin(ang) * lookAhead;
        const probeZ = dog.z + Math.cos(ang) * lookAhead;
        const info = canDogStep(probeX, probeZ);
        if (info) {
          desiredVx = Math.sin(ang) * speed;
          desiredVz = Math.cos(ang) * speed;
          break;
        }
      }
    }

    // Momentum & soft friction damping for natural lifelike weight
    const accelRate = Math.hypot(desiredVx, desiredVz) > 0.05 ? 6.2 : 8.5;
    dog.vx = THREE.MathUtils.lerp(dog.vx, desiredVx, Math.min(1, dt * accelRate));
    dog.vz = THREE.MathUtils.lerp(dog.vz, desiredVz, Math.min(1, dt * accelRate));

    const prevY = dog.y;
    const nx = dog.x + dog.vx * dt;
    const nz = dog.z + dog.vz * dt;
    let nextX = dog.x;
    let nextZ = dog.z;
    let stepInfo = canDogStep(nx, nz);
    if (stepInfo) {
      nextX = nx;
      nextZ = nz;
    } else if ((stepInfo = canDogStep(nx, dog.z))) {
      nextX = nx;
    } else if ((stepInfo = canDogStep(dog.x, nz))) {
      nextZ = nz;
    }
    let dogSpeed = 0;
    if (stepInfo && Math.hypot(dog.vx, dog.vz) > 0.04) {
      const stepDist = Math.hypot(nextX - dog.x, nextZ - dog.z);
      dog.x = nextX;
      dog.z = nextZ;
      dogSpeed = stepDist / Math.max(0.001, dt);
      onStairNow = !!stepInfo.onStair;
      dog.y = THREE.MathUtils.lerp(dog.y, stepInfo.floorY, Math.min(1, dt * 7.5));
      const slopePitch = onStairNow
        ? THREE.MathUtils.clamp(-Math.atan2(stepInfo.floorY - prevY, Math.max(0.001, stepDist) * 2.2), -0.46, 0.46)
        : 0;
      dog.bodyGroup.rotation.x = THREE.MathUtils.lerp(dog.bodyGroup.rotation.x, slopePitch, Math.min(1, dt * 6));
    } else {
      // Never snap dog to playerFloorY when dog is on stairs — always sample dog's own floor height!
      const selfFloor = evaluateWalkable(dog.x, dog.z, dog.y);
      if (selfFloor.valid) {
        dog.y = THREE.MathUtils.lerp(dog.y, selfFloor.floorY, Math.min(1, dt * 6.5));
        onStairNow = !!selfFloor.onStair;
      }
      dog.vx *= 0.6;
      dog.vz *= 0.6;
      dog.bodyGroup.rotation.x = THREE.MathUtils.lerp(dog.bodyGroup.rotation.x, 0, Math.min(1, dt * 5));
    }

    const moving = dogSpeed > 0.08;
    if (moving) {
      dog.idleTime = 0;
      const moveYaw = Math.atan2(dog.vx, dog.vz);
      let dYaw = moveYaw - dog.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      dog.yaw += dYaw * Math.min(1, dt * 5.2);
      // Subtle turn bank into corners
      dog.bodyGroup.rotation.z = THREE.MathUtils.lerp(dog.bodyGroup.rotation.z, THREE.MathUtils.clamp(-dYaw * 0.25, -0.14, 0.14), Math.min(1, dt * 6));
    } else {
      dog.idleTime += dt;
      dog.bodyGroup.rotation.z = THREE.MathUtils.lerp(dog.bodyGroup.rotation.z, 0, Math.min(1, dt * 5));
      const lookToPlayer = Math.atan2(camPos.x - dog.x, camPos.z - dog.z);
      let dYaw = lookToPlayer - dog.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      dog.yaw += dYaw * Math.min(1, dt * 2.1);
    }

    // Smooth real sitting pose when paused nearby on flat floor (not stairs!)
    const wantSit = !moving && !onStairNow && dog.idleTime > 1.8 && Math.hypot(camPos.x - dog.x, camPos.z - dog.z) < 3.6;
    dog.sitBlend = THREE.MathUtils.lerp(dog.sitBlend, wantSit ? 1 : 0, Math.min(1, dt * 3.2));

    // Highlighted dog bark bubble takes priority when near a book!
    const distToDog = Math.hypot(camPos.x - dog.x, camPos.z - dog.z);
    if (dogBookBarkTimer > 0) {
      dogBookBarkTimer -= dt;
      dog.bubble.setText(dogBookBarkMsg, '🐾 WOOF! WOOF!', true);
      dog.bubble.mat.opacity = THREE.MathUtils.lerp(dog.bubble.mat.opacity, 1.0, Math.min(1, dt * 8));
    } else if (showBubbles && !moving && distToDog < 2.2) {
      if (dogLineTimer > 0) {
        dogLineTimer -= dt;
        dog.bubble.setText(lastDogLine, '', false);
        dog.bubble.mat.opacity = THREE.MathUtils.lerp(dog.bubble.mat.opacity, 0.9, Math.min(1, dt * 5));
      } else {
        dogCooldown -= dt;
        if (dogCooldown <= 0) {
          lastDogLine = pickNonRepeating('dog', DOG_LINES);
          dogLineTimer = 3.2;
          dogCooldown = 7 + Math.random() * 5;
        }
        dog.bubble.mat.opacity = THREE.MathUtils.lerp(dog.bubble.mat.opacity, 0, Math.min(1, dt * 5));
      }
    } else {
      dogLineTimer = Math.max(0, dogLineTimer - dt * 2);
      dog.bubble.mat.opacity = THREE.MathUtils.lerp(dog.bubble.mat.opacity, 0, Math.min(1, dt * 5));
    }

    dog.root.position.set(dog.x, dog.y, dog.z);
    dog.root.rotation.y = dog.yaw;

    const distToPlayer = Math.hypot(camPos.x - dog.x, camPos.z - dog.z);
    dog.tailPivot.rotation.y = Math.sin(elapsed * (distToPlayer < 2.2 ? 9.5 : 4.5)) * (distToPlayer < 2.2 ? 0.42 : 0.22);

    const lookBall = ball && chasingBall;
    const toCamX = (lookBall ? ball.x : camPos.x) - dog.x;
    const toCamZ = (lookBall ? ball.z : camPos.z) - dog.z;
    const toCamY = (lookBall ? ball.y : camPos.y) - (dog.y + 0.62);
    const worldAngle = Math.atan2(toCamX, toCamZ);
    let relHeadYaw = worldAngle - dog.yaw;
    while (relHeadYaw > Math.PI) relHeadYaw -= Math.PI * 2;
    while (relHeadYaw < -Math.PI) relHeadYaw += Math.PI * 2;
    relHeadYaw = THREE.MathUtils.clamp(relHeadYaw, -0.95, 0.95);
    const headPitch = THREE.MathUtils.clamp(-Math.atan2(toCamY, Math.max(0.4, Math.hypot(toCamX, toCamZ))), -0.58, 0.28);

    dog.headPivot.rotation.y = THREE.MathUtils.lerp(dog.headPivot.rotation.y, relHeadYaw, Math.min(1, dt * 5));
    dog.headPivot.rotation.x = THREE.MathUtils.lerp(dog.headPivot.rotation.x, headPitch, Math.min(1, dt * 5));
    // Cute curious golden-retriever head tilt when sitting & looking up at you!
    const curiousTilt = dog.sitBlend > 0.3 && distToPlayer < 2.6 ? Math.sin(elapsed * 0.7) * 0.16 : 0;
    dog.headPivot.rotation.z = THREE.MathUtils.lerp(dog.headPivot.rotation.z, curiousTilt, Math.min(1, dt * 3.5));

    if (moving) {
      if (dog.extMounted) setExtAnim('dog', 'walk');
      dog.trotPhase += dt * THREE.MathUtils.clamp(dogSpeed * 7.8, 5.2, 13.5);
      const amp = THREE.MathUtils.clamp(dogSpeed * 0.32, 0.18, 0.48);
      const s = Math.sin(dog.trotPhase) * amp;
      dog.legFL.rotation.x = s;
      dog.legBR.rotation.x = s;
      dog.legFR.rotation.x = -s;
      dog.legBL.rotation.x = -s;
      dog.bodyGroup.position.y = 0.46 + Math.abs(Math.cos(dog.trotPhase)) * 0.024;
    } else if (dog.sitBlend > 0.02) {
      if (dog.extMounted) setExtAnim('dog', 'sit');
      // Lower haunches, pitch spine warmly upward, tuck rear legs forward, keep front paws planted!
      const sb = dog.sitBlend;
      dog.legFL.rotation.x = THREE.MathUtils.lerp(dog.legFL.rotation.x, -0.06 * sb, Math.min(1, dt * 6));
      dog.legFR.rotation.x = THREE.MathUtils.lerp(dog.legFR.rotation.x, -0.06 * sb, Math.min(1, dt * 6));
      dog.legBL.rotation.x = THREE.MathUtils.lerp(dog.legBL.rotation.x, -1.25 * sb, Math.min(1, dt * 6));
      dog.legBR.rotation.x = THREE.MathUtils.lerp(dog.legBR.rotation.x, -1.25 * sb, Math.min(1, dt * 6));
      dog.bodyGroup.position.y = 0.46 - 0.11 * sb + Math.sin(elapsed * 2.4) * 0.006;
      dog.bodyGroup.rotation.x = THREE.MathUtils.lerp(dog.bodyGroup.rotation.x, -0.44 * sb, Math.min(1, dt * 5));
      // Keep feathered tail angled cleanly above oak floor while wagging during sit!
      dog.tailPivot.rotation.x = THREE.MathUtils.lerp(dog.tailPivot.rotation.x, 0.34 * sb, Math.min(1, dt * 5));
    } else {
      if (dog.extMounted) setExtAnim('dog', 'idle');
      dog.tailPivot.rotation.x = THREE.MathUtils.lerp(dog.tailPivot.rotation.x, 0, Math.min(1, dt * 5));
      dog.legFL.rotation.x *= 0.85;
      dog.legFR.rotation.x *= 0.85;
      dog.legBL.rotation.x *= 0.85;
      dog.legBR.rotation.x *= 0.85;
      dog.bodyGroup.position.y = 0.46 + Math.sin(elapsed * 2.1) * 0.009;
    }
  }

  const extClips = { partner_a: null, partner_b: null, dog: null };
  function setExtAnim(role, key) {
    const info = extClips[role];
    if (!info || info.current === key || !info.actions[key]) return;
    const prev = info.actions[info.current];
    const next = info.actions[key];
    next.reset().fadeIn(0.32).play();
    if (prev) prev.fadeOut(0.32);
    info.current = key;
  }

  function attachCustomCharacter(role, obj, mixer, clips = []) {
    const targetRoot = role === 'partner_a' ? partnerA.root : role === 'partner_b' ? partnerB.root : role === 'dog' ? dog.root : null;
    if (!targetRoot) return false;

    // Detach from static scene placement and mount directly inside moving routine root!
    if (obj.parent) obj.parent.remove(obj);
    obj.position.set(0, 0, 0);
    obj.rotation.set(0, 0, 0);

    // Hide built-in sculpted/fallback body groups while keeping floating speech bubble & contact shadow!
    if (role === 'partner_a') {
      partnerA.body.visible = false;
      partnerA.extMounted = true;
    } else if (role === 'partner_b') {
      partnerB.body.visible = false;
      partnerB.extMounted = true;
    } else if (role === 'dog') {
      dog.bodyGroup.visible = false;
      dog.legFL.visible = false;
      dog.legFR.visible = false;
      dog.legBL.visible = false;
      dog.legBR.visible = false;
      dog.extMounted = true;
    }
    targetRoot.add(obj);
    // Keep skinned animated meshes visible & cut alpha-tested hair/lash cards out cleanly (handles multi-material safely)
    obj.traverse((c) => {
      if (!c.isMesh) return;
      c.frustumCulled = false;
      const mats = Array.isArray(c.material) ? c.material : [c.material];
      for (const mat of mats) {
        if (mat && /opacity/i.test(mat.name || '')) {
          mat.transparent = false;
          mat.depthWrite = true;
          mat.alphaTest = 0.15;
          mat.side = THREE.DoubleSide;
          mat.needsUpdate = true;
        }
      }
    });

    // Map embedded animation clips to routine states (idle / walk / sit / sleep)
    const actions = {};
    const find = (re) => clips.find((c) => re.test(c.name));
    const idleC = find(/idle|breath|stand/i) || clips[0];
    const walkC = find(/walk|run|trot|locomotion/i) || idleC;
    const sitC = find(/sit|couch|chair/i) || idleC;
    const sleepC = find(/sleep|lay|lie|rest/i) || sitC;
    if (mixer) {
      if (idleC) actions.idle = mixer.clipAction(idleC);
      if (walkC) actions.walk = mixer.clipAction(walkC);
      if (sitC) actions.sit = mixer.clipAction(sitC);
      if (sleepC) actions.sleep = mixer.clipAction(sleepC);
      if (actions.idle) actions.idle.play();
    }
    extClips[role] = { mixer, actions, current: 'idle' };
    return true;
  }

  return {
    dog,
    attachCustomCharacter,
    setDogFollow(follow) {
      dog.follow = follow;
    },
    teleportDogNear(x, floorY, z, yaw) {
      const sideAngle = yaw - Math.PI * 0.34;
      dog.x = x - Math.sin(sideAngle) * 1.15;
      dog.z = z - Math.cos(sideAngle) * 1.15;
      dog.y = floorY;
      dog.vx = 0;
      dog.vz = 0;
      dog.idleTime = 0;
      dog.sitBlend = 0;
      dog.tailPivot.rotation.x = 0;
      dog.yaw = Math.atan2(x - dog.x, z - dog.z);
    },
    setCoupleMode(mode) {
      coupleMode = mode;
      if (mode === 'sleep') sleepForceTime = 0;
      if (mode === 'fight') { fightClock = 0; }
      const vis = mode !== 'hide';
      partnerA.root.visible = vis;
      partnerB.root.visible = vis;
    },
    setOnAutoOpenBedroomDoor(fn) {
      onAutoOpenBedroomDoor = fn;
    },
    setOnMoodRequest(fn) {
      onMoodRequest = fn;
    },
    setCoupleVisible(vis) {
      this.setCoupleMode(vis ? 'routine' : 'hide');
    },
    getActivityLabel() {
      return coupleMode === 'hide' ? 'Hidden' : currentActivityLabel;
    },
    setShowBubbles(val) {
      showBubbles = !!val;
    },
    triggerBookBark(msg, dur = 4.8) {
      dogBookBarkMsg = msg;
      dogBookBarkTimer = dur;
    },
    update,
  };
}
