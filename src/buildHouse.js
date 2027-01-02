import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HOUSE } from './config.js';
import { rBox, roundedBoxGeo, pillowGeo, cushionGeo, addContactShadow, addPictureLightWash } from './geometry.js';
import { buildLushGarden } from './buildGarden.js';
import { BuoyancyParticle, RotationalFlywheel } from './physics.js';

function box(w, h, d, mat, x, y, z, cast = true, receive = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

// Reusable architectural black-steel floor-to-ceiling window / sliding door assembly
function makeSteelWindow(width, height, panesX, panesY, mats, orientation = 'z', showHandle = true) {
  const g = new THREE.Group();
  const frameT = 0.062;
  const depth = 0.095;

  g.add(rBox(width, frameT, depth, 0.008, mats.blackSteel, 0, height / 2 - frameT / 2, 0, true, false, 1));
  g.add(rBox(width, frameT, depth, 0.008, mats.blackSteel, 0, -height / 2 + frameT / 2, 0, true, false, 1));
  g.add(rBox(frameT, height, depth, 0.008, mats.blackSteel, -width / 2 + frameT / 2, 0, 0, true, false, 1));
  g.add(rBox(frameT, height, depth, 0.008, mats.blackSteel, width / 2 - frameT / 2, 0, 0, true, false, 1));

  for (let i = 1; i < panesX; i++) {
    const x = -width / 2 + (width / panesX) * i;
    g.add(box(0.04, height, depth * 0.88, mats.blackSteel, x, 0, 0, true, false));
  }
  // Subtle minimalist vertical sliding-door pull handle
  if (showHandle) {
    const handle = rBox(0.022, 0.34, 0.045, 0.006, mats.blackSteel, -width * 0.16, -0.35, 0.065, false, false, 1);
    g.add(handle);
  }

  for (let j = 1; j < panesY; j++) {
    const y = -height / 2 + (height / panesY) * j;
    g.add(box(width, 0.028, depth * 0.7, mats.blackSteel, 0, y, 0, false, false));
  }
  // Real physical low-iron architectural glass slab with faint thickness & edge sheen
  const pane = new THREE.Mesh(new THREE.BoxGeometry(width - 0.06, height - 0.06, 0.016), mats.glass);
  g.add(pane);

  if (orientation === 'x') g.rotation.y = Math.PI / 2;
  return g;
}

// Smooth flowing pleated sheer curtain panel (higher segment wave)
function makeCurtain(width, height, mat, folds = 10) {
  const geo = new THREE.PlaneGeometry(width, height, folds * 6, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = (x + width / 2) / width;
    const v = (height / 2 - y) / height; // 0 top -> 1 bottom
    const wave = Math.sin(u * folds * Math.PI * 2) * (0.045 + v * 0.02);
    const gentleBreeze = Math.sin(v * Math.PI) * 0.035;
    pos.setZ(i, wave + gentleBreeze);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

// Organic Mediterranean olive tree with gnarled curved branches & airy alpha-masked olive sprigs!
function makeOliveTree(mats, scale = 1.0, seed = 1) {
  const g = new THREE.Group();
  const rnd = (n) => {
    const s = Math.sin(seed * 91.7 + n * 17.3) * 43758.5453;
    return s - Math.floor(s);
  };

  // Gnarled curved trunk
  const tPts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3((rnd(1) - 0.5) * 0.14 * scale, 0.55 * scale, (rnd(2) - 0.5) * 0.12 * scale),
    new THREE.Vector3((rnd(3) - 0.5) * 0.2 * scale, 1.15 * scale, (rnd(4) - 0.5) * 0.18 * scale),
    new THREE.Vector3((rnd(5) - 0.5) * 0.12 * scale, 1.55 * scale, (rnd(6) - 0.5) * 0.12 * scale),
  ];
  const trunk = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tPts), 14, 0.068 * scale, 9, false),
    mats.treeBark
  );
  trunk.castShadow = true;
  g.add(trunk);

  // Airy foliage crown built from delicate crossed alpha-masked olive sprig cards
  const crown = new THREE.Group();
  crown.position.copy(tPts[3]);
  const sprigGeo = new THREE.PlaneGeometry(0.68 * scale, 0.72 * scale);

  const branchCount = 6;
  for (let b = 0; b < branchCount; b++) {
    const a = (b / branchCount) * Math.PI * 2 + rnd(b + 10) * 0.55;
    const len = (0.72 + rnd(b + 20) * 0.45) * scale;
    const rise = (0.55 + rnd(b + 30) * 0.42) * scale;
    const mid = new THREE.Vector3(Math.cos(a) * len * 0.48, rise * 0.48, Math.sin(a) * len * 0.48);
    const tip = new THREE.Vector3(Math.cos(a) * len, rise, Math.sin(a) * len);
    const br = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.1 * scale, 0), mid, tip]), 10, 0.022 * scale, 6, false),
      mats.treeBark
    );
    br.castShadow = true;
    crown.add(br);

    // Scatter delicate olive-leaf sprig planes naturally along each outer branch
    for (let l = 0; l < 9; l++) {
      const f = 0.42 + rnd(b * 11 + l) * 0.65;
      const sx = tip.x * f + (rnd(b * 3 + l * 7) - 0.5) * 0.48 * scale;
      const sy = tip.y * f + (rnd(b * 5 + l * 3) - 0.35) * 0.42 * scale;
      const sz = tip.z * f + (rnd(b * 7 + l * 5) - 0.5) * 0.48 * scale;

      const card = new THREE.Mesh(sprigGeo, mats.oliveSprig);
      card.position.set(sx, sy, sz);
      card.rotation.set(
        (rnd(l * 13 + b) - 0.5) * 1.15,
        rnd(l * 17 + b) * Math.PI * 2,
        (rnd(l * 19 + b) - 0.5) * 0.9
      );
      const sc = 0.72 + rnd(l * 23 + b) * 0.62;
      card.scale.setScalar(sc);
      card.castShadow = true;
      crown.add(card);
    }
  }
  g.add(crown);
  return { tree: g, crown };
}

// Sculpted woven oak lounge chair (matching living area & bedroom photos)
function makeWovenChair(mats) {
  const g = new THREE.Group();
  const legGeo = new THREE.CylinderGeometry(0.021, 0.017, 0.44, 12);
  for (const [lx, lz, rx, rz] of [
    [-0.27, 0.25, 0.08, -0.04],
    [0.27, 0.25, 0.08, 0.04],
    [-0.27, -0.24, -0.14, -0.04],
    [0.27, -0.24, -0.14, 0.04],
  ]) {
    const leg = new THREE.Mesh(legGeo, mats.oakWood);
    leg.position.set(lx, 0.22, lz);
    leg.rotation.set(rx, 0, rz);
    leg.castShadow = true;
    g.add(leg);
  }
  // Curved woven seat frame & backrest
  const seat = rBox(0.58, 0.055, 0.54, 0.018, mats.rattan, 0, 0.4, 0.0, true, true, 2);
  seat.rotation.x = -0.08;
  g.add(seat);
  const back = rBox(0.56, 0.34, 0.048, 0.016, mats.rattan, 0, 0.63, -0.25, true, true, 2);
  back.rotation.x = -0.24;
  g.add(back);
  // Tapered armrests
  g.add(rBox(0.052, 0.032, 0.58, 0.014, mats.oakWood, -0.275, 0.565, 0.01, true, true, 2));
  g.add(rBox(0.052, 0.032, 0.58, 0.014, mats.oakWood, 0.275, 0.565, 0.01, true, true, 2));
  addContactShadow(g, 0, 0.014, 0, 0.9, 0.9, 0.55);
  return g;
}

// Refined rounded woven oak counter bar stool (kitchen.png)
function makeBarStool(mats) {
  const g = new THREE.Group();
  const h = 0.65;
  const fLegGeo = new THREE.CylinderGeometry(0.017, 0.014, h, 10);
  const bLegGeo = new THREE.CylinderGeometry(0.017, 0.014, h + 0.24, 10);
  for (const lx of [-0.175, 0.175]) {
    const fl = new THREE.Mesh(fLegGeo, mats.oakWood);
    fl.position.set(lx, h / 2, -0.16);
    fl.castShadow = true;
    g.add(fl);
    const bl = new THREE.Mesh(bLegGeo, mats.oakWood);
    bl.position.set(lx, (h + 0.24) / 2, 0.16);
    bl.castShadow = true;
    g.add(bl);
  }
  g.add(rBox(0.35, 0.022, 0.022, 0.006, mats.oakWood, 0, 0.23, -0.16, false, false, 1));
  g.add(rBox(0.35, 0.022, 0.022, 0.006, mats.oakWood, 0, 0.23, 0.16, false, false, 1));
  g.add(rBox(0.022, 0.022, 0.32, 0.006, mats.oakWood, -0.175, 0.23, 0, false, false, 1));
  g.add(rBox(0.022, 0.022, 0.32, 0.006, mats.oakWood, 0.175, 0.23, 0, false, false, 1));
  g.add(rBox(0.42, 0.048, 0.4, 0.018, mats.rattan, 0, h, 0, true, true, 2));
  g.add(rBox(0.42, 0.088, 0.032, 0.012, mats.oakWood, 0, h + 0.2, 0.16, true, true, 2));
  addContactShadow(g, 0, 0.006, 0, 0.65, 0.65, 0.48);
  return g;
}

// High-segment sculptural ceramic vessel / planter
function makeVessel(rBottom, rBelly, rTop, h, mat) {
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(rBottom, 0),
    new THREE.Vector2(rBelly, h * 0.42),
    new THREE.Vector2(rBelly * 0.92, h * 0.72),
    new THREE.Vector2(rTop, h * 0.94),
    new THREE.Vector2(rTop * 0.88, h),
    new THREE.Vector2(rTop * 0.84, h * 0.9),
  ];
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 36), mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// Subtle recessed ceiling downlight fixture trim
function makeDownlight(x, y, z, mats) {
  const g = new THREE.Group();
  const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.016, 20), mats.blackSteel);
  trim.position.set(x, y - 0.005, z);
  g.add(trim);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.042, 16), mats.ledWarm);
  lens.rotation.x = Math.PI / 2;
  lens.position.set(x, y - 0.014, z);
  g.add(lens);
  return g;
}

export function buildHouse(scene, mats) {
  const house = new THREE.Group();
  const warmLights = [];
  const swayingCrowns = [];
  const sunShaftMats = [];
  const curtains = [];
  const GC = HOUSE.groundCeilY;
  const FF = HOUSE.firstFloorY;
  const FC = HOUSE.firstCeilY;

  // ------------------------------------------------------------------
  // 1. COURTYARD GARDEN & EXTERIOR (North side, -Z)
  // ------------------------------------------------------------------
  const patio = new THREE.Mesh(new THREE.PlaneGeometry(24, 11), mats.patio);
  patio.rotation.x = -Math.PI / 2;
  patio.position.set(0, -0.02, -9.4);
  patio.receiveShadow = true;
  house.add(patio);

  house.add(rBox(18, 0.16, 1.9, 0.03, mats.grassSoil, 0, 0.06, -11.8, false, true, 1));
  house.add(rBox(3.2, 0.14, 8.2, 0.03, mats.grassSoil, -7.9, 0.05, -7.6, false, true, 1));
  house.add(box(20.6, 3.8, 0.3, mats.limewash, 0, 1.9, -12.9, true, true));
  house.add(box(0.3, 3.8, 9.5, mats.limewash, -9.8, 1.9, -8.4, true, true));
  house.add(box(0.3, 3.8, 9.5, mats.limewash, 9.8, 1.9, -8.4, true, true));

  for (const [tx, tz, sc, sd] of [
    [-3.9, -7.3, 1.25, 11],
    [-1.2, -9.3, 1.48, 22],
    [3.5, -7.7, 1.32, 33],
    [-8.1, -5.1, 1.18, 44],
    [-8.2, -1.9, 1.22, 55],
  ]) {
    const { tree, crown } = makeOliveTree(mats, sc, sd);
    tree.position.set(tx, 0.06, tz);
    house.add(tree);
    swayingCrowns.push({ crown, phase: sd * 0.7 });
    addContactShadow(house, tx, 0.02, tz, 2.2 * sc, 2.2 * sc, 0.35);
  }

  // Lush layered dimensional courtyard & bedroom garden (palms, flowering frangipani, ferns, distant canopy, uplights!)
  const { swayItems: gardenSway, gardenLights } = buildLushGarden(house, mats, addContactShadow);
  for (const item of gardenSway) swayingCrowns.push(item);
  for (const gl of gardenLights) warmLights.push(gl);

  // Subtle low courtyard Mediterranean herb/olive sprig planters along back wall
  const shrubGeo = new THREE.PlaneGeometry(0.95, 0.65);
  for (let i = 0; i < 20; i++) {
    const card = new THREE.Mesh(shrubGeo, mats.oliveSprig);
    card.position.set(-7.0 + i * 0.72, 0.35 + (i % 2) * 0.08, -11.05 + (i % 3) * 0.25);
    card.rotation.y = (i * 1.1) % Math.PI;
    card.scale.setScalar(0.85 + (i % 3) * 0.22);
    house.add(card);
  }

  // ------------------------------------------------------------------
  // 2. GROUND FLOOR SHELL & ARCHITECTURAL REVEALS
  // ------------------------------------------------------------------
  const gfFloor = new THREE.Mesh(new THREE.PlaneGeometry(13.2, 10.6), mats.oakFloor);
  gfFloor.rotation.x = -Math.PI / 2;
  gfFloor.position.set(0, HOUSE.groundY, 1.0);
  gfFloor.receiveShadow = true;
  house.add(gfFloor);

  // Exterior limewash walls — full height up to sealed roofline so NO open sky leaks inside!
  const fullWallH = FC + 0.28;
  house.add(box(0.24, fullWallH, 10.6, mats.limewash, HOUSE.minX - 0.12, fullWallH / 2, 1.0));
  // East wall split cleanly around the 2.1m × 2.55m black-steel portal into the Garage Wing (z ∈ [1.8, 3.9])
  house.add(box(0.24, fullWallH, 6.1, mats.limewash, HOUSE.maxX + 0.12, fullWallH / 2, -1.25)); // z: -4.3 .. 1.8
  house.add(box(0.24, fullWallH, 2.4, mats.limewash, HOUSE.maxX + 0.12, fullWallH / 2, 5.1));   // z: 3.9 .. 6.3
  house.add(box(0.24, fullWallH - 2.55, 2.1, mats.limewash, HOUSE.maxX + 0.12, 2.55 + (fullWallH - 2.55) / 2, 2.85));
  house.add(rBox(0.28, 2.55, 0.08, 0.008, mats.blackSteel, HOUSE.maxX + 0.12, 1.275, 1.8, true, true, 1));
  house.add(rBox(0.28, 2.55, 0.08, 0.008, mats.blackSteel, HOUSE.maxX + 0.12, 1.275, 3.9, true, true, 1));
  house.add(rBox(0.28, 0.08, 2.18, 0.008, mats.blackSteel, HOUSE.maxX + 0.12, 2.55, 2.85, true, true, 1));
  // Upper North wall closure above Kitchen window (z = -4.2, x: 0.4 .. 6.6)
  house.add(box(6.2, fullWallH - GC, 0.24, mats.limewash, 3.5, GC + (fullWallH - GC) / 2, HOUSE.minZ));
  // South wall split around real Front Pivot Door opening (x: -4.75 .. -3.55, height: 2.55m)
  const dp = HOUSE.porch;
  const wallH = FC + 0.2;
  const doorH = 2.55;
  house.add(box(dp.doorMinX - (HOUSE.minX - 0.2), wallH, 0.24, mats.limewash, (HOUSE.minX - 0.2 + dp.doorMinX) / 2, wallH / 2, HOUSE.maxZ + 0.12));
  house.add(box((HOUSE.maxX + 0.2) - dp.doorMaxX, wallH, 0.24, mats.limewash, (dp.doorMaxX + HOUSE.maxX + 0.2) / 2, wallH / 2, HOUSE.maxZ + 0.12));
  house.add(box(dp.doorMaxX - dp.doorMinX, wallH - doorH, 0.24, mats.limewash, (dp.doorMinX + dp.doorMaxX) / 2, doorH + (wallH - doorH) / 2, HOUSE.maxZ + 0.12));

  // Modern Two-Tone Brass & Bronze 3D Mortise Lever Lock Assembly (exact match to attached photo!)
  // Reusable for BOTH Entrance Door (+X leaf) and Bedroom Door (+Z leaf via rotation.y = -Math.PI/2)
  const makeMortiseLeverPlateTex = () => {
    const c = document.createElement('canvas');
    c.width = 192;
    c.height = 640;
    const ctx = c.getContext('2d');
    // Dark antique bronze base
    const bz = ctx.createLinearGradient(0, 0, 192, 640);
    bz.addColorStop(0, '#7c5d3a');
    bz.addColorStop(0.35, '#4b3620');
    bz.addColorStop(0.7, '#382716');
    bz.addColorStop(1, '#7a5c3b');
    ctx.fillStyle = bz;
    ctx.fillRect(0, 0, 192, 640);
    // Sweeping satin champagne-gold S-curve inlay
    const sg = ctx.createLinearGradient(0, 0, 192, 540);
    sg.addColorStop(0, '#cbb07e');
    sg.addColorStop(0.38, '#f3dfba');
    sg.addColorStop(0.72, '#d5b37c');
    sg.addColorStop(1, '#b38e57');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(36, 0);
    ctx.bezierCurveTo(155, 110, 200, 230, 196, 330);
    ctx.bezierCurveTo(192, 445, 128, 560, 0, 628);
    ctx.closePath();
    ctx.fill();
    // Subtle 3 horizontal grip grooves below spindle
    ctx.fillStyle = 'rgba(68, 48, 27, 0.62)';
    for (let i = 0; i < 3; i++) ctx.fillRect(0, 316 + i * 18, 28, 6);
    // Dark keyhole silhouette in lower center
    ctx.fillStyle = '#140f0a';
    ctx.beginPath();
    ctx.arc(96, 442, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(86, 450);
    ctx.lineTo(84, 504);
    ctx.quadraticCurveTo(96, 512, 108, 504);
    ctx.lineTo(106, 450);
    ctx.closePath();
    ctx.fill();
    // 4 silver corner Phillips screws
    for (const [sx, sy] of [[34, 34], [158, 34], [34, 606], [158, 606]]) {
      ctx.fillStyle = '#d7dde2';
      ctx.beginPath();
      ctx.arc(sx, sy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#555c62';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sx - 5, sy); ctx.lineTo(sx + 5, sy);
      ctx.moveTo(sx, sy - 5); ctx.lineTo(sx, sy + 5);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  };
  const mortisePlateTex = makeMortiseLeverPlateTex();
  const mortisePlateFaceMat = new THREE.MeshStandardMaterial({
    map: mortisePlateTex,
    roughness: 0.34,
    metalness: 0.72,
  });
  const satinGoldMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#dfc089'),
    roughness: 0.28,
    metalness: 0.84,
  });
  const antiqueBronzeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5a4027'),
    roughness: 0.42,
    metalness: 0.7,
  });
  const silverBoltMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d2d7dc'),
    roughness: 0.26,
    metalness: 0.88,
  });
  const makeMortiseLeverLock = (doorThick, edgeOffsetX, interactType) => {
    const grp = new THREE.Group();
    const leverPivots = [];
    const hitMeshes = [];
    // Backplate & animated curved gold lever on BOTH sides (+Z and -Z)
    for (const side of [1, -1]) {
      const faceZ = side * (doorThick / 2 + 0.005);
      const plate = rBox(0.068, 0.26, 0.010, 0.004, antiqueBronzeMat, 0, 0, faceZ, true, true, 1);
      grp.add(plate);
      const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.064, 0.252), mortisePlateFaceMat);
      facePlane.position.set(0, 0, faceZ + side * 0.0058);
      if (side < 0) facePlane.rotation.y = Math.PI;
      grp.add(facePlane);
      // Curved spindle hub & animated lever pivoting around (0.008, 0.024)
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.022, 16), antiqueBronzeMat);
      hub.rotation.x = Math.PI / 2;
      hub.position.set(0.008, 0.024, faceZ + side * 0.012);
      grp.add(hub);
      const lPivot = new THREE.Group();
      lPivot.position.set(0.008, 0.024, faceZ + side * 0.024);
      // Neck + gracefully tapered arched gold lever handle pointing -X
      const neck = rBox(0.056, 0.022, 0.016, 0.006, satinGoldMat, -0.026, 0.002, 0, true, false, 1);
      const blade = rBox(0.095, 0.017, 0.012, 0.005, satinGoldMat, -0.088, -0.008, 0, true, false, 1);
      blade.rotation.z = 0.22; // gentle graceful downward arch toward tip!
      const tip = rBox(0.032, 0.012, 0.009, 0.004, satinGoldMat, -0.136, -0.021, 0, false, false, 1);
      tip.rotation.z = 0.36;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.018, 12), satinGoldMat);
      cap.rotation.x = Math.PI / 2;
      lPivot.add(neck, blade, tip, cap);
      grp.add(lPivot);
      leverPivots.push({ pivot: lPivot, side });
      // Generous invisible lever hitbox for crisp clicks
      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.28, 0.10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.set(-0.04, 0.01, faceZ + side * 0.03);
      hit.userData = { interact: interactType };
      grp.add(hit);
      hitMeshes.push(hit);
    }
    // Brushed silver mortise edge faceplate + retracting upper latch bolt & lower deadbolt
    const edgePlate = rBox(0.008, 0.20, 0.022, 0.002, silverBoltMat, edgeOffsetX, 0.0, 0, false, false, 1);
    const latchBolt = rBox(0.024, 0.026, 0.014, 0.002, silverBoltMat, edgeOffsetX + 0.012, 0.022, 0, false, false, 1);
    const deadBolt = rBox(0.030, 0.042, 0.014, 0.002, silverBoltMat, edgeOffsetX + 0.015, -0.048, 0, false, false, 1);
    grp.add(edgePlate, latchBolt, deadBolt);
    let leverPress = 0; // 0 = rest, 1 = fully pressed downward
    let leverHold = 0;
    function triggerPress() { leverHold = 0.34; }
    function updateLock(dt, isOpen) {
      if (leverHold > 0) leverHold = Math.max(0, leverHold - dt);
      const targetPress = leverHold > 0 ? 1 : 0;
      leverPress += (targetPress - leverPress) * Math.min(1, dt * 18);
      const angle = leverPress * 0.58; // ~33° downward press!
      for (const lp of leverPivots) {
        lp.pivot.rotation.z = angle; // rotates left-pointing handle downward cleanly on both faces!
      }
      const retract = Math.max(leverPress, isOpen ? 0.85 : 0);
      latchBolt.position.x = edgeOffsetX + 0.012 - retract * 0.019;
      deadBolt.position.x = edgeOffsetX + 0.015 - retract * 0.025;
    }
    return { group: grp, hitMeshes, triggerPress, updateLock };
  };

  // Interactive Hinged White Oak Front Entrance Door (modeled like Bedroom Door + real 3D Mortise Lever Lock!)
  const fDoorW = dp.doorMaxX - dp.doorMinX;
  const fDoorLeafW = fDoorW - 0.08;
  house.add(rBox(0.08, doorH, 0.28, 0.008, mats.blackSteel, dp.doorMinX, doorH / 2, HOUSE.maxZ + 0.12, true, true, 1));
  house.add(rBox(0.08, doorH, 0.28, 0.008, mats.blackSteel, dp.doorMaxX, doorH / 2, HOUSE.maxZ + 0.12, true, true, 1));
  house.add(rBox(fDoorW + 0.08, 0.08, 0.28, 0.008, mats.blackSteel, (dp.doorMinX + dp.doorMaxX) / 2, doorH - 0.04, HOUSE.maxZ + 0.12, true, true, 1));
  const frontDoorPivot = new THREE.Group();
  frontDoorPivot.position.set(dp.doorMinX + 0.04, 0, HOUSE.maxZ + 0.02);
  const fDoorPanel = rBox(fDoorLeafW, doorH - 0.08, 0.068, 0.012, mats.oakWood, fDoorLeafW / 2, (doorH - 0.08) / 2, 0, true, true, 2);
  fDoorPanel.userData = { interact: 'frontDoor' };
  frontDoorPivot.add(fDoorPanel);
  // Subtle recessed architectural trim panels on BOTH faces of the oak entrance door
  for (const pz of [0.036, -0.036]) {
    frontDoorPivot.add(rBox(fDoorLeafW - 0.34, doorH - 0.48, 0.008, 0.003, mats.oakWoodDark, fDoorLeafW / 2 - 0.06, (doorH - 0.08) / 2, pz, false, true, 1));
  }
  const frontLock = makeMortiseLeverLock(0.068, 0.082, 'frontDoor');
  frontLock.group.position.set(fDoorLeafW - 0.082, 1.04, 0);
  frontDoorPivot.add(frontLock.group);
  house.add(frontDoorPivot);
  let frontDoorOpen = false;
  let frontDoorAngle = 0; // starts closed so user sees & operates the modern 3D mortise lever lock!
  let frontDoorVel = 0;
  let frontDoorTimer = 0;
  function toggleFrontDoor() {
    frontLock.triggerPress();
    if (!frontDoorOpen) {
      frontDoorTimer = 0.14; // brief authentic lever-press + bolt-retract beat before door swings!
    } else {
      frontDoorOpen = false;
      frontDoorVel -= 1.4;
      if (onDoorLatch) onDoorLatch(false);
    }
    return !frontDoorOpen;
  }
  function updateFrontDoor(dt) {
    if (frontDoorTimer > 0) {
      frontDoorTimer -= dt;
      if (frontDoorTimer <= 0) {
        frontDoorOpen = true;
        frontDoorVel += 1.5;
        if (onDoorLatch) onDoorLatch(true);
      }
    }
    const target = frontDoorOpen ? Math.PI * 0.48 : 0; // swings warmly inward (-Z) into the entry foyer!
    const acc = (target - frontDoorAngle) * 18.0 - frontDoorVel * 6.2;
    frontDoorVel += acc * dt;
    frontDoorAngle += frontDoorVel * dt;
    if (frontDoorAngle < 0) {
      frontDoorAngle = 0;
      frontDoorVel *= -0.18;
    } else if (frontDoorAngle > Math.PI * 0.51) {
      frontDoorAngle = Math.PI * 0.51;
      frontDoorVel *= -0.15;
    }
    frontDoorPivot.rotation.y = frontDoorAngle;
    frontLock.updateLock(dt, frontDoorOpen);
  }

  // Exterior Front Doorstep Porch (travertine deck, walkway, welcome mat, oak soffit canopy, sconces, planters)
  const porchDeck = rBox(4.2, 0.14, 3.0, 0.02, mats.patio, -4.15, -0.13, HOUSE.maxZ + 1.65, false, true, 1);
  house.add(porchDeck);
  house.add(rBox(0.95, 0.018, 0.58, 0.008, mats.rug, -4.15, -0.05, HOUSE.maxZ + 0.72, false, true, 1)); // welcome mat
  // Stone garden walkway extending south from porch
  const walkGround = new THREE.Mesh(new THREE.PlaneGeometry(24, 12), mats.grassSoil);
  walkGround.rotation.x = -Math.PI / 2;
  walkGround.position.set(0, -0.18, HOUSE.maxZ + 6.5);
  walkGround.receiveShadow = true;
  house.add(walkGround);
  for (let i = 0; i < 4; i++) {
    house.add(rBox(1.6, 0.08, 0.72, 0.02, mats.patio, -4.15, -0.13, HOUSE.maxZ + 3.6 + i * 1.05, false, true, 1));
  }
  // Covered architectural porch canopy with warm oak slat soffit
  house.add(rBox(4.4, 0.18, 2.75, 0.02, mats.blackSteel, -4.15, 2.95, HOUSE.maxZ + 1.48, true, true, 1));
  for (let x = -6.1; x <= -2.2; x += 0.18) {
    house.add(rBox(0.05, 0.04, 2.55, 0.008, mats.oakWood, x, 2.84, HOUSE.maxZ + 1.48, false, true, 1));
  }
  // Exterior vertical bronze porch column
  house.add(rBox(0.11, 3.05, 0.11, 0.01, mats.blackSteel, -2.25, 1.4, HOUSE.maxZ + 2.68, true, true, 1));
  house.add(rBox(0.11, 3.05, 0.11, 0.01, mats.blackSteel, -6.05, 1.4, HOUSE.maxZ + 2.68, true, true, 1));
  // Flanking porch planters & warm olive shrubs (placeholder handles for real GLTF swap!)
  const porchPlanters = [];
  for (const px of [-5.28, -3.02]) {
    const ppGroup = new THREE.Group();
    const pPot = makeVessel(0.18, 0.24, 0.2, 0.48, mats.travertine);
    pPot.position.set(px, -0.06, HOUSE.maxZ + 0.72);
    ppGroup.add(pPot);
    const { tree: pt, crown: pc } = makeOliveTree(mats, 0.56, px > -4 ? 88 : 99);
    pt.position.set(px, 0.36, HOUSE.maxZ + 0.72);
    ppGroup.add(pt);
    house.add(ppGroup);
    porchPlanters.push(ppGroup);
    swayingCrowns.push({ crown: pc, phase: px });
  }
  // Twin warm exterior bronze cylinder sconces beside front door
  for (const sx of [-5.02, -3.28]) {
    const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.26, 16), mats.brushedBronze);
    sc.position.set(sx, 1.85, HOUSE.maxZ + 0.31);
    house.add(sc);
    const scTop = new THREE.Mesh(new THREE.CircleGeometry(0.036, 14), mats.ledWarm);
    scTop.rotation.x = Math.PI / 2;
    scTop.position.set(sx, 1.718, HOUSE.maxZ + 0.31);
    house.add(scTop);
    const pLight = new THREE.PointLight(0xffbe72, 0.8, 5.2, 1.8);
    pLight.position.set(sx, 1.62, HOUSE.maxZ + 0.48);
    house.add(pLight);
    warmLights.push({ light: pLight, baseDay: 0.15, baseNight: 2.5 });
  }

  // Crisp subtle recessed baseboard reveal shadow lines (pulled cleanly off wall plane to prevent z-fighting!)
  house.add(box(0.016, 0.025, 10.2, mats.blackSteel, HOUSE.minX + 0.014, 0.014, 1.0, false, false));
  house.add(box(0.016, 0.025, 5.9, mats.blackSteel, HOUSE.maxX - 0.014, 0.014, -1.15, false, false));
  house.add(box(0.016, 0.025, 2.2, mats.blackSteel, HOUSE.maxX - 0.014, 0.014, 5.0, false, false));

  // North courtyard steel-framed sliding doors
  house.add(box(0.7, GC, 0.24, mats.limewash, -6.25, GC / 2, HOUSE.minZ));
  house.add(box(1.1, GC, 0.24, mats.limewash, -0.05, GC / 2, HOUSE.minZ));
  house.add(box(5.3, 0.32, 0.24, mats.limewash, -3.25, GC - 0.16, HOUSE.minZ));
  const livWin = makeSteelWindow(5.3, GC - 0.32, 3, 3, mats, 'z');
  livWin.position.set(-3.25, (GC - 0.32) / 2, HOUSE.minZ);
  house.add(livWin);

  house.add(box(0.7, GC, 0.24, mats.limewash, 6.25, GC / 2, HOUSE.minZ));
  house.add(box(5.4, 0.32, 0.24, mats.limewash, 3.2, GC - 0.16, HOUSE.minZ));
  const kitWin = makeSteelWindow(5.4, GC - 0.32, 3, 3, mats, 'z');
  kitWin.position.set(3.2, (GC - 0.32) / 2, HOUSE.minZ);
  house.add(kitWin);

  // Flowing pleated sheer curtain in Living Room
  const livCurtain = makeCurtain(1.05, GC - 0.26, mats.curtain, 10);
  livCurtain.position.set(-0.98, (GC - 0.26) / 2, HOUSE.minZ + 0.22);
  house.add(livCurtain);
  curtains.push({ mesh: livCurtain, baseZ: HOUSE.minZ + 0.22, phase: 0 });

  // Recessed ceiling downlights for calm architectural ambiance
  for (const [lx, lz] of [[-5.1, -2.5], [-2.2, -2.5], [-5.1, 0.8], [-1.8, 0.8], [1.4, -3.3], [5.1, -3.3]]) {
    house.add(makeDownlight(lx, GC - 0.02, lz, mats));
  }

  // ------------------------------------------------------------------
  // 3. LIVING ROOM — SMOOTH SCULPTED FURNITURE (matching living area.png)
  // ------------------------------------------------------------------
  // Wide woven jute/bouclé rug (raised cleanly off oak floor to eliminate z-fighting stripes!)
  house.add(rBox(3.4, 0.026, 4.1, 0.01, mats.rug, -4.35, 0.018, 1.2, false, true, 1));
  addContactShadow(house, -3.25, 0.036, 1.2, 1.45, 3.65, 0.62);

  // Plump oatmeal linen sofa placed facing straight WEST (-X) toward the 65" OLED TV!
  const sofa = new THREE.Group();
  sofa.position.set(-3.25, 0, 1.2);
  sofa.rotation.y = Math.PI / 2; // local +Z backrest -> East (+X); front cushions -> West (-X, TV!)
  sofa.add(rBox(3.32, 0.24, 1.02, 0.04, mats.linen, 0, 0.13, 0, true, true, 3));
  for (const sx of [-1.0, 0.0, 1.0]) {
    const sc = new THREE.Mesh(cushionGeo(0.98, 0.19, 0.88), mats.linenCream);
    sc.position.set(sx, 0.34, -0.02);
    sc.castShadow = true;
    sc.receiveShadow = true;
    sofa.add(sc);
  }
  const backBar = rBox(3.32, 0.62, 0.24, 0.06, mats.linen, 0, 0.52, 0.4, true, true, 3);
  sofa.add(backBar);
  sofa.add(rBox(0.24, 0.44, 0.99, 0.055, mats.linen, -1.55, 0.43, 0.0, true, true, 3));
  sofa.add(rBox(0.24, 0.44, 0.99, 0.055, mats.linen, 1.55, 0.43, 0.0, true, true, 3));
  for (const [px, rotZ, rotY] of [[-1.12, 0.14, 0.16], [-0.42, -0.08, -0.1], [0.58, 0.07, 0.12], [1.15, -0.16, -0.18]]) {
    const p = new THREE.Mesh(pillowGeo(0.48, 0.44, 0.18), mats.linenCream);
    p.position.set(px, 0.57, 0.19);
    p.rotation.set(-0.26, rotY, rotZ);
    p.castShadow = true;
    p.receiveShadow = true;
    sofa.add(p);
  }
  house.add(sofa);

  const lChair = makeWovenChair(mats);
  lChair.position.set(-2.35, 0, -2.95);
  lChair.rotation.y = -Math.PI * 0.76;
  house.add(lChair);

  // Oak credenza against West wall (placeholder group swapped by real Poly Haven cabinet!)
  addContactShadow(house, -6.08, 0.006, 1.2, 0.85, 3.3, 0.52);
  const credenzaGroup = new THREE.Group();
  credenzaGroup.add(rBox(0.55, 0.82, 3.0, 0.016, mats.oakWood, -6.12, 0.41, 1.2, true, true, 2));
  for (const dz of [0.2, 0.7, 1.2, 1.7, 2.2]) {
    credenzaGroup.add(box(0.012, 0.78, 0.008, mats.ceramicDark, -5.843, 0.41, dz, false, false));
  }
  house.add(credenzaGroup);
  const v1 = makeVessel(0.1, 0.14, 0.065, 0.34, mats.ceramic);
  v1.position.set(-6.12, 0.82, 0.6);
  house.add(v1);
  const v2 = makeVessel(0.08, 0.11, 0.055, 0.25, mats.ceramicDark);
  v2.position.set(-6.1, 0.82, 0.94);
  house.add(v2);

  // Credenza table lamp
  const lBase = makeVessel(0.085, 0.105, 0.04, 0.21, mats.ceramic);
  lBase.position.set(-6.1, 0.82, 2.2);
  house.add(lBase);
  const lShade = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.18, 0.21, 32), mats.paperLamp);
  lShade.position.set(-6.1, 1.12, 2.2);
  house.add(lShade);
  const credenzaLamp = new THREE.PointLight(0xffc07a, 0.9, 5.5, 2);
  credenzaLamp.position.set(-5.95, 1.15, 2.2);
  house.add(credenzaLamp);
  warmLights.push({ light: credenzaLamp, baseDay: 0.12, baseNight: 2.5 });

  // ------------------------------------------------------------------
  // 3B. LIVING ROOM ELECTRONICS SUITE (Frame OLED TV, Soundbar, Turntable, Hi-Fi Speakers, Smart Panel)
  // ------------------------------------------------------------------
  // Live animated OLED canvas screen (fireplace / sunset art / off)
  const tvCanvas = document.createElement('canvas');
  tvCanvas.width = 512;
  tvCanvas.height = 288;
  const tvCtx = tvCanvas.getContext('2d');
  const tvTex = new THREE.CanvasTexture(tvCanvas);
  tvTex.colorSpace = THREE.SRGBColorSpace;
  const tvScreenMat = new THREE.MeshStandardMaterial({
    map: tvTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: tvTex,
    emissiveIntensity: 0.85,
    roughness: 0.16,
    metalness: 0.12,
  });

  // 65" Ultra-slim Frame OLED TV mounted above oak credenza on West wall
  const tvGroup = new THREE.Group();
  tvGroup.position.set(-6.44, 1.72, 1.2);
  tvGroup.rotation.y = Math.PI / 2;
  tvGroup.add(rBox(1.56, 0.92, 0.036, 0.008, mats.oakWoodDark, 0, 0, 0, true, true, 1)); // architectural oak bezel
  tvGroup.add(box(1.48, 0.84, 0.015, mats.blackSteel, 0, 0, 0.014, false, false));        // slim OLED inner border
  const tvPane = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.8), tvScreenMat);
  tvPane.position.z = 0.024;
  tvGroup.add(tvPane);
  house.add(tvGroup);
  // Subtle warm TV wall bias light
  const tvGlow = new THREE.PointLight(0xffb470, 0.5, 4.2, 2.0);
  tvGlow.position.set(-6.12, 1.72, 1.2);
  house.add(tvGlow);

  // Minimalist Architectural Soundbar centered beneath the TV on the credenza
  const soundbar = new THREE.Group();
  soundbar.position.set(-5.96, 0.86, 1.2);
  soundbar.add(rBox(0.11, 0.068, 1.02, 0.016, mats.blackSteel, 0, 0, 0, true, true, 2));
  soundbar.add(box(0.008, 0.012, 0.045, mats.brushedBronze, 0.056, 0.0, 0.36, false, false));
  house.add(soundbar);

  // Sculpted Hi-Fi Vinyl Turntable with spinning vinyl platter & bronze tonearm!
  const tt = new THREE.Group();
  tt.position.set(-6.08, 0.845, 0.12);
  tt.add(rBox(0.38, 0.048, 0.44, 0.01, mats.oakWoodDark, 0, 0, 0, true, true, 1));
  const vinyl = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.008, 32), mats.blackSteel);
  vinyl.position.set(0, 0.03, -0.02);
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.01, 20), mats.brushedBronze);
  label.position.set(0, 0.001, 0);
  vinyl.add(label);
  tt.add(vinyl);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.18, 8), mats.brushedBronze);
  arm.rotation.x = Math.PI / 2;
  arm.rotation.z = 0.32;
  arm.position.set(0.08, 0.048, 0.09);
  tt.add(arm);
  house.add(tt);

  // Pair of Floor-Standing Walnut & Matte-Black Hi-Fi Acoustic Speakers flanking the credenza
  for (const sz of [-0.55, 2.95]) {
    const sp = new THREE.Group();
    sp.position.set(-6.08, 0, sz);
    addContactShadow(house, -6.08, 0.008, sz, 0.55, 0.55, 0.5);
    sp.add(rBox(0.24, 0.04, 0.24, 0.008, mats.blackSteel, 0, 0.02, 0, true, true, 1)); // plinth
    sp.add(rBox(0.22, 0.88, 0.2, 0.016, mats.oakWoodDark, 0, 0.48, 0, true, true, 2)); // walnut cabinet
    // Acoustic drivers facing East into the Living Room
    for (const [dy, dr] of [[0.72, 0.036], [0.54, 0.068], [0.35, 0.068]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(dr, 0.006, 8, 22), mats.brushedBronze);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(0.112, dy, 0);
      sp.add(ring);
      const cone = new THREE.Mesh(new THREE.CircleGeometry(dr - 0.004, 20), mats.blackSteel);
      cone.rotation.y = Math.PI / 2;
      cone.position.set(0.111, dy, 0);
      sp.add(cone);
    }
    house.add(sp);
  }

  // Floor-Standing Speakers end here -> Museum-grade Fingerprint Tree Painting on unobstructed West Hall Wall!
  const fpCanvas = document.createElement('canvas');
  fpCanvas.width = 1024;
  fpCanvas.height = 1280;
  {
    const fctx = fpCanvas.getContext('2d');
    // Warm textured cotton-rag linen paper ground
    fctx.fillStyle = '#f3ece0';
    fctx.fillRect(0, 0, 1024, 1280);
    const bgGrad = fctx.createRadialGradient(512, 540, 60, 512, 560, 760);
    bgGrad.addColorStop(0, 'rgba(255,250,242,0.72)');
    bgGrad.addColorStop(1, 'rgba(218,204,184,0.45)');
    fctx.fillStyle = bgGrad;
    fctx.fillRect(0, 0, 1024, 1280);
    // Subtle paper grain speckles
    let rng = 4219;
    const rand = () => { rng = (rng * 16807) % 2147483647; return (rng - 1) / 2147483646; };
    fctx.fillStyle = 'rgba(120,102,82,0.04)';
    for (let i = 0; i < 2400; i++) {
      fctx.fillRect(rand() * 1024, rand() * 1280, 2, 2);
    }
    // Delicate inner archival border
    fctx.strokeStyle = 'rgba(128,108,86,0.28)';
    fctx.lineWidth = 3;
    fctx.strokeRect(48, 48, 928, 1184);

    // Organic bare painted tree trunk & branching limbs (ZERO leaves — only wood & twigs!)
    fctx.lineCap = 'round';
    fctx.lineJoin = 'round';
    const branchTips = [];
    const drawBranch = (x, y, len, angle, width, depth) => {
      const ex = x + Math.cos(angle) * len;
      const ey = y + Math.sin(angle) * len;
      const cx = (x + ex) * 0.5 + (rand() - 0.5) * len * 0.24;
      const cy = (y + ey) * 0.5 + (rand() - 0.5) * len * 0.16;

      fctx.strokeStyle = depth > 2 ? '#3d2f25' : '#534133';
      fctx.lineWidth = width;
      fctx.beginPath();
      fctx.moveTo(x, y);
      fctx.quadraticCurveTo(cx, cy, ex, ey);
      fctx.stroke();

      if (depth <= 2) {
        branchTips.push([ex, ey, angle]);
        branchTips.push([(cx + ex) * 0.5, (cy + ey) * 0.5, angle]);
      }
      if (depth === 0) return;

      const forks = depth >= 4 ? 3 : 2;
      for (let i = 0; i < forks; i++) {
        const spread = forks === 3 ? (i - 1) * 0.48 : (i === 0 ? -0.44 : 0.44);
        const jitter = (rand() - 0.5) * 0.22;
        drawBranch(
          ex,
          ey,
          len * (0.68 + rand() * 0.16),
          angle + spread + jitter,
          Math.max(2.2, width * 0.64),
          depth - 1
        );
      }
    };
    // Subtle soft ground roots
    fctx.strokeStyle = '#3d2f25';
    for (const [rx, ry, rw] of [[370, 1082, 10], [435, 1094, 12], [590, 1092, 12], [658, 1080, 9]]) {
      fctx.lineWidth = rw;
      fctx.beginPath();
      fctx.moveTo(512, 1042);
      fctx.quadraticCurveTo((512 + rx) * 0.5, 1072, rx, ry);
      fctx.stroke();
    }
    // Trunk rise & organic branching crown
    drawBranch(512, 1052, 235, -Math.PI / 2, 42, 5);
    // Subtle curved main lower arms for wide balanced heart-canopy silhouette
    drawBranch(496, 868, 152, -Math.PI * 0.78, 20, 3);
    drawBranch(528, 860, 152, -Math.PI * 0.22, 20, 3);

    // Authentic concentric papillary-ridge FINGERPRINT stamps replacing EVERY leaf!
    const fpPalette = [
      'rgba(196,112,96,0.78)',   // terracotta rose
      'rgba(218,158,142,0.80)',  // dusty blush
      'rgba(130,148,118,0.80)',  // soft sage
      'rgba(206,164,98,0.78)',   // warm honey ochre
      'rgba(154,126,142,0.76)',  // muted mauve
      'rgba(178,136,104,0.78)',  // warm sienna
      'rgba(216,184,122,0.80)',  // champagne gold
    ];
    const drawFingerprint = (fx, fy, rx, ry, rot, color) => {
      fctx.save();
      fctx.translate(fx, fy);
      fctx.rotate(rot);
      // Soft tinted ink base smudge (like real stamp-pad thumbprint!)
      fctx.fillStyle = color.replace(/0\.\d+\)$/, '0.26)');
      fctx.beginPath();
      fctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      fctx.fill();
      // Concentric whorl/loop ridges
      fctx.strokeStyle = color;
      fctx.lineWidth = 2.0;
      const rings = 5 + Math.floor(rand() * 2);
      for (let r = 1; r <= rings; r++) {
        const f = r / rings;
        fctx.beginPath();
        const gapStart = rand() * Math.PI * 2;
        fctx.ellipse(
          (rand() - 0.5) * 1.4,
          (r - 2) * 0.8,
          rx * f * 0.94,
          ry * f * 0.94,
          0,
          gapStart,
          gapStart + Math.PI * (1.58 + rand() * 0.34)
        );
        fctx.stroke();
      }
      fctx.restore();
    };

    // Place fingerprints tightly hugging branch tips & twigs (zero stray leaves!)
    for (const [bx, by] of branchTips) {
      const count = 1 + (rand() > 0.45 ? 1 : 0);
      for (let k = 0; k < count; k++) {
        const ox = (rand() - 0.5) * 44;
        const oy = (rand() - 0.5) * 38;
        const rx = 18 + rand() * 10;
        const ry = 26 + rand() * 13;
        const col = fpPalette[Math.floor(rand() * fpPalette.length)];
        drawFingerprint(bx + ox, by + oy, rx, ry, (rand() - 0.5) * 1.4, col);
      }
    }
    // Signature paired couple thumbprint heart right above the main trunk fork!
    drawFingerprint(496, 610, 26, 36, -0.45, 'rgba(196,104,88,0.88)');
    drawFingerprint(528, 610, 26, 36, 0.45, 'rgba(202,158,82,0.88)');

    // Delicate archival bottom caption
    fctx.fillStyle = '#5a4938';
    fctx.font = '500 28px Georgia, serif';
    fctx.textAlign = 'center';
    fctx.fillText('OUR FINGERPRINT TREE', 512, 1148);
    fctx.fillStyle = '#8b755d';
    fctx.font = 'italic 21px Georgia, serif';
    fctx.fillText('Every branch made with love', 512, 1184);
  }
  const fpTex = new THREE.CanvasTexture(fpCanvas);
  fpTex.colorSpace = THREE.SRGBColorSpace;
  fpTex.anisotropy = 8;

  const fpFrame = new THREE.Group();
  fpFrame.position.set(HOUSE.minX + 0.036, 1.72, -2.28);
  fpFrame.rotation.y = Math.PI / 2;
  // Solid beveled white-oak frame + cream archival mat + crisp canvas
  fpFrame.add(rBox(1.26, 1.56, 0.048, 0.01, mats.oakWood, 0, 0, 0, true, true, 1));
  fpFrame.add(box(1.16, 1.46, 0.016, mats.linenCream, 0, 0, 0.018, false, false));
  const fpCanvasMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.06, 1.33),
    new THREE.MeshStandardMaterial({ map: fpTex, roughness: 0.78 })
  );
  fpCanvasMesh.position.set(0, 0, 0.029);
  fpFrame.add(fpCanvasMesh);
  // Subtle brushed-bronze museum picture light centered above the frame + warm wash
  fpFrame.add(box(0.032, 0.045, 0.14, mats.brushedBronze, 0, 0.81, 0.08, false, false));
  fpFrame.add(rBox(0.56, 0.026, 0.032, 0.008, mats.brushedBronze, 0, 0.82, 0.14, false, false, 1));
  fpFrame.add(box(0.50, 0.008, 0.012, mats.ledWarm, 0, 0.805, 0.14, false, false));
  addPictureLightWash(fpFrame, 1.12, 1.42, 0.78, 0.036, 0.36);
  house.add(fpFrame);

  const fpLight = new THREE.PointLight(0xffcb80, 0.7, 3.8, 1.9);
  fpLight.position.set(HOUSE.minX + 0.42, 2.38, -2.28);
  house.add(fpLight);
  warmLights.push({ light: fpLight, baseDay: 0.25, baseNight: 2.2 });

  // Subtle Smart-Home Wall Control Touch Panel inside the front entryway
  const panel = new THREE.Group();
  panel.position.set(-5.05, 1.38, HOUSE.maxZ - 0.02);
  panel.rotation.y = Math.PI;
  panel.add(rBox(0.16, 0.22, 0.02, 0.006, mats.blackSteel, 0, 0, 0, false, false, 1));
  const pScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.125, 0.175),
    new THREE.MeshBasicMaterial({ color: 0x3b352d })
  );
  pScreen.position.z = 0.012;
  panel.add(pScreen);
  house.add(panel);

  const steamWisps = [];
  const vinylFlywheel = new RotationalFlywheel({
    inertia: 0.14,
    viscous: 0.18,
    coulomb: 0.032,
    motorTorque: 0.42,
    targetOmega: 1.4,
  });
  let tvMode = 'fireplace'; // 'fireplace' | 'art' | 'off'
  let tvLastDraw = -1;
  function updateElectronics(elapsed, dt) {
    // Archimedes thermal buoyancy + Stokes drag steam rising from cooktop pot & espresso machine
    for (const w of steamWisps) {
      w.phys.step(dt, elapsed);
      w.sprite.position.set(w.phys.x, w.phys.y, w.phys.z);
      w.sprite.scale.set(w.phys.scale, w.phys.scale * 1.15, 1);
      w.sprite.material.opacity = w.phys.opacity;
    }
    // Newtonian rotational inertia: DC motor spin-up / bearing friction coast-down
    vinyl.rotation.y = vinylFlywheel.step(dt, tvMode !== 'off');

    // Throttle GPU canvas texture upload to ~12 fps (big win on integrated GPUs; identical smooth flame!)
    if (tvLastDraw >= 0 && elapsed - tvLastDraw < 0.08) return;
    tvLastDraw = elapsed;

    if (tvMode === 'off') {
      tvCtx.fillStyle = '#111112';
      tvCtx.fillRect(0, 0, 512, 288);
      tvScreenMat.emissiveIntensity = 0.0;
      tvGlow.intensity = 0;
    } else if (tvMode === 'fireplace') {
      const grad = tvCtx.createLinearGradient(0, 0, 0, 288);
      grad.addColorStop(0, '#1d140f');
      grad.addColorStop(0.55, '#3b2113');
      grad.addColorStop(1, '#120c08');
      tvCtx.fillStyle = grad;
      tvCtx.fillRect(0, 0, 512, 288);
      // Warm soft crackling ambient hearth flames
      for (let i = 0; i < 7; i++) {
        const fx = 140 + i * 38 + Math.sin(elapsed * 2.8 + i * 1.4) * 8;
        const fh = 68 + Math.sin(elapsed * 4.2 + i * 2.1) * 26 + (i === 3 ? 28 : 0);
        const fg = tvCtx.createRadialGradient(fx, 215, 6, fx, 210 - fh * 0.35, fh);
        fg.addColorStop(0, 'rgba(255,232,168,0.92)');
        fg.addColorStop(0.4, 'rgba(235,126,48,0.68)');
        fg.addColorStop(1, 'rgba(180,60,18,0)');
        tvCtx.fillStyle = fg;
        tvCtx.beginPath();
        tvCtx.ellipse(fx, 210 - fh * 0.25, 36, fh * 0.72, 0, 0, Math.PI * 2);
        tvCtx.fill();
      }
      // Subtle ember logs
      tvCtx.fillStyle = '#24160e';
      tvCtx.fillRect(115, 224, 282, 22);
      tvScreenMat.emissiveIntensity = 0.85;
      tvGlow.intensity = 0.55 + Math.sin(elapsed * 5.2) * 0.08;
    } else {
      // Calm golden-hour horizon landscape frame art
      const sky = tvCtx.createLinearGradient(0, 0, 0, 288);
      sky.addColorStop(0, '#5a7392');
      sky.addColorStop(0.55, '#dfa878');
      sky.addColorStop(0.76, '#f4d9ad');
      sky.addColorStop(1, '#4c5968');
      tvCtx.fillStyle = sky;
      tvCtx.fillRect(0, 0, 512, 288);
      const sx = 256 + Math.sin(elapsed * 0.15) * 24;
      const sg = tvCtx.createRadialGradient(sx, 178, 8, sx, 178, 72);
      sg.addColorStop(0, 'rgba(255,248,225,0.95)');
      sg.addColorStop(1, 'rgba(255,212,140,0)');
      tvCtx.fillStyle = sg;
      tvCtx.beginPath();
      tvCtx.arc(sx, 178, 72, 0, Math.PI * 2);
      tvCtx.fill();
      tvCtx.fillStyle = '#384654';
      tvCtx.fillRect(0, 206, 512, 82);
      tvScreenMat.emissiveIntensity = 0.72;
      tvGlow.intensity = 0.35;
    }
    tvTex.needsUpdate = true;
  }
  updateElectronics(0, 0.016);

  // Large potted olive tree in textured travertine planter (placeholder for real Poly Haven plant!)
  addContactShadow(house, -5.35, 0.008, -3.15, 1.05, 1.05, 0.58);
  const indoorTreeGroup = new THREE.Group();
  const planter = makeVessel(0.28, 0.4, 0.34, 0.64, mats.travertine);
  planter.position.set(-5.35, 0, -3.15);
  indoorTreeGroup.add(planter);
  const { tree: indTree, crown: indCrown } = makeOliveTree(mats, 0.82, 77);
  indTree.position.set(-5.35, 0.56, -3.15);
  indoorTreeGroup.add(indTree);
  house.add(indoorTreeGroup);
  swayingCrowns.push({ crown: indCrown, phase: 2.5 });

  // Sculptural ribbed saucer Akari paper pendant lamp mounted on ceiling-anchored pendulum pivot (L = 0.85 m)
  const akariLen = 0.92;
  const akariPivot = new THREE.Group();
  akariPivot.position.set(-3.7, GC, -1.6);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, akariLen, 8), mats.blackSteel);
  cord.position.set(0, -akariLen * 0.5, 0);
  akariPivot.add(cord);
  const akari = new THREE.Mesh(new THREE.SphereGeometry(0.56, 40, 24), mats.paperLamp);
  akari.scale.set(1.0, 0.38, 1.0);
  akari.position.set(0, -akariLen, 0);
  akariPivot.add(akari);
  const akariLight = new THREE.PointLight(0xffc57e, 1.0, 9.0, 1.6);
  akariLight.position.set(0, -akariLen - 0.14, 0);
  akariPivot.add(akariLight);
  house.add(akariPivot);
  warmLights.push({ light: akariLight, baseDay: 0.18, baseNight: 3.6 });

  // Ceiling-anchored simple pendulum handles (true cord+shade+light swing under gravity & air wakes!)
  const swayPendants = [
    {
      pivot: akariPivot,
      mesh: akari,
      baseX: -3.7,
      baseY: GC - akariLen,
      baseZ: -1.6,
      length: akariLen,
      phase: 0.4,
      amp: 0.012,
    },
  ];
  addContactShadow(house, 3.25, 0.006, -1.45, 3.1, 1.65, 0.62);
  const island = new THREE.Group();
  island.position.set(3.25, 0, -1.45);
  island.add(rBox(2.56, 0.92, 1.14, 0.018, mats.marble, 0, 0.46, 0, true, true, 2));
  // Subtle recessed dark sink + curved bronze gooseneck faucet
  island.add(rBox(0.56, 0.04, 0.38, 0.01, mats.blackSteel, -0.32, 0.912, -0.08, false, false, 1));
  const fStem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.35, 16), mats.brushedBronze);
  fStem.position.set(-0.32, 1.09, 0.18);
  island.add(fStem);
  const fArch = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.015, 14, 24, Math.PI), mats.brushedBronze);
  fArch.position.set(-0.32, 1.26, 0.085);
  fArch.rotation.y = Math.PI / 2;
  island.add(fArch);
  // Sculptural vase with real slender olive sprigs on island
  const kVase = makeVessel(0.11, 0.135, 0.075, 0.29, mats.ceramic);
  kVase.position.set(0.68, 0.92, 0.1);
  island.add(kVase);
  for (let i = 0; i < 4; i++) {
    const spr = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.5), mats.oliveSprig);
    spr.position.set(0.68 + (i - 1.5) * 0.05, 1.38 + (i % 2) * 0.06, 0.1);
    spr.rotation.set(-0.15 + (i % 2) * 0.2, i * 1.3, (i - 1.5) * 0.28);
    island.add(spr);
  }
  house.add(island);

  const stools = [];
  for (const sx of [2.52, 3.25, 3.98]) {
    const stool = makeBarStool(mats);
    stool.position.set(sx, 0, -2.18);
    stool.rotation.y = Math.PI;
    house.add(stool);
    stools.push(stool);
  }

  // Handleless white oak cabinetry wall with fine door reveal lines
  const cabX = 6.12;
  house.add(rBox(0.65, GC, 1.25, 0.01, mats.oakWood, cabX, GC / 2, -3.3, true, true, 1));
  house.add(rBox(0.65, GC, 1.2, 0.01, mats.oakWood, cabX, GC / 2, 0.72, true, true, 1));
  house.add(rBox(0.65, 0.9, 2.8, 0.01, mats.oakWood, cabX, 0.45, -1.25, true, true, 1));
  house.add(rBox(0.68, 0.052, 2.82, 0.01, mats.marble, cabX - 0.01, 0.92, -1.25, true, true, 2));
  house.add(rBox(0.62, 1.15, 2.8, 0.01, mats.oakWood, cabX + 0.02, GC - 0.575, -1.25, true, true, 1));
  // Subtle horizontal drawer seams & vertical upper cabinet seams
  for (const dy of [0.3, 0.6]) {
    house.add(box(0.012, 0.012, 2.76, mats.ceramicDark, cabX - 0.326, dy, -1.25, false, false));
  }
  for (const dz of [-2.2, -1.72, -1.25, -0.78, -0.3]) {
    house.add(box(0.012, 1.12, 0.008, mats.ceramicDark, cabX - 0.292, GC - 0.575, dz, false, false));
  }
  house.add(box(0.06, 1.1, 2.8, mats.marble, 6.42, 1.48, -1.25, false, true));
  // Subtle under-shelf warm LED strip glowing down onto the counter & backsplash
  house.add(box(0.04, 0.022, 2.6, mats.ledWarm, 6.26, 1.98, -1.25, false, false));

  // ---- KITCHEN APPLIANCES & UTILITIES (Cooktop, Pot, Wall Oven, Espresso, Kettle, Toaster, Shelf Styling, Fruit Bowl) ----
  // 1. Sleek black-glass induction cooktop with subtle burner rings & cookware
  house.add(rBox(0.5, 0.014, 0.78, 0.004, mats.blackSteel, cabX - 0.04, 0.952, -1.62, false, true, 1));
  for (const [bx, bz, br] of [[-0.14, -1.8, 0.085], [0.06, -1.8, 0.068], [-0.14, -1.44, 0.072], [0.06, -1.44, 0.088]]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(br - 0.008, br, 24), mats.brushedBronze);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(cabX - 0.04 + bx, 0.962, bz);
    house.add(ring);
  }
  // Brushed stainless/bronze stockpot & sauté pan + rising warm steam wisps!
  const pot = makeVessel(0.095, 0.105, 0.1, 0.14, mats.brushedBronze);
  pot.position.set(cabX - 0.16, 0.96, -1.8);
  house.add(pot);
  const steamCanvas = document.createElement('canvas');
  steamCanvas.width = 64;
  steamCanvas.height = 64;
  {
    const sctx = steamCanvas.getContext('2d');
    const sg = sctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    sg.addColorStop(0, 'rgba(255,250,242,0.5)');
    sg.addColorStop(1, 'rgba(255,250,242,0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 64, 64);
  }
  const steamTex = new THREE.CanvasTexture(steamCanvas);
  for (let i = 0; i < 6; i++) {
    const sm = new THREE.SpriteMaterial({ map: steamTex, transparent: true, opacity: 0.25, depthWrite: false });
    const sp = new THREE.Sprite(sm);
    const baseX = i < 4 ? cabX - 0.16 : cabX - 0.23; // 4 wisps from stockpot, 2 from espresso cups!
    const baseZ = i < 4 ? -1.8 : -0.34;
    sp.position.set(baseX, 1.12 + (i % 4) * 0.12, baseZ);
    sp.scale.setScalar(0.14);
    house.add(sp);
    steamWisps.push({
      sprite: sp,
      phys: new BuoyancyParticle({
        baseX,
        baseY: 1.12,
        baseZ,
        phase: i * 1.1,
        deltaT0: i < 4 ? 46 : 36, // boiling stockpot hotter than espresso cup!
        cooling: i < 4 ? 0.68 : 0.85,
        drag: 1.9,
        lifeSpan: i < 4 ? 3.4 : 2.6,
      }),
    });
  }
  const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.105, 0.036, 22), mats.blackSteel);
  pan.position.set(cabX + 0.02, 0.978, -1.44);
  house.add(pan);
  const panHandle = rBox(0.022, 0.016, 0.17, 0.005, mats.oakWood, cabX + 0.02, 0.985, -1.29, false, false, 1);
  house.add(panHandle);

  // Recessed range hood vent beneath upper cabinets above cooktop
  house.add(rBox(0.46, 0.035, 0.84, 0.006, mats.blackSteel, cabX - 0.02, GC - 1.155, -1.62, false, false, 1));

  // 2. Integrated Double Wall Oven inside tall right oak pantry column (z = 0.72)
  for (const oy of [1.05, 1.68]) {
    house.add(rBox(0.04, 0.56, 0.76, 0.008, mats.blackSteel, cabX - 0.32, oy, 0.72, false, true, 1));
    const oGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.34), mats.glass);
    oGlass.rotation.y = -Math.PI / 2;
    oGlass.position.set(cabX - 0.342, oy - 0.03, 0.72);
    house.add(oGlass);
    // Subtle warm oven handle & slim control display bar
    house.add(rBox(0.028, 0.022, 0.58, 0.006, mats.brushedBronze, cabX - 0.36, oy + 0.18, 0.72, false, false, 1));
    house.add(box(0.01, 0.028, 0.16, mats.ledWarm, cabX - 0.342, oy + 0.235, 0.72, false, false));
  }

  // 3. Designer Espresso Machine + Twin Cups on counter (south end z = -0.32)
  const esp = new THREE.Group();
  esp.position.set(cabX - 0.08, 0.946, -0.34);
  esp.add(rBox(0.28, 0.34, 0.26, 0.018, mats.ceramicDark, 0, 0.17, 0, true, true, 2));
  esp.add(rBox(0.18, 0.045, 0.22, 0.008, mats.blackSteel, -0.14, 0.022, 0, false, true, 1));
  esp.add(rBox(0.08, 0.06, 0.08, 0.008, mats.brushedBronze, -0.14, 0.24, 0, false, false, 1));
  for (const cz of [-0.055, 0.055]) {
    const ec = makeVessel(0.024, 0.03, 0.028, 0.055, mats.ceramic);
    ec.position.set(-0.15, 0.045, cz);
    esp.add(ec);
  }
  house.add(esp);

  // 4. Matte-cream Electric Kettle & Oak/Steel Toaster (z = -0.82, -2.35)
  const kettleGroup = new THREE.Group();
  const kettle = makeVessel(0.072, 0.095, 0.058, 0.21, mats.linenCream);
  kettle.position.set(cabX - 0.12, 0.946, -0.82);
  kettleGroup.add(kettle);
  const kLid = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.018, 20), mats.brushedBronze);
  kLid.position.set(cabX - 0.12, 1.16, -0.82);
  kettleGroup.add(kLid);
  house.add(kettleGroup);
  const toasterGroup = new THREE.Group();
  toasterGroup.add(rBox(0.24, 0.18, 0.17, 0.028, mats.linenCream, cabX - 0.12, 1.036, -2.38, true, true, 2));
  toasterGroup.add(box(0.18, 0.012, 0.02, mats.blackSteel, cabX - 0.12, 1.128, -2.41, false, false));
  toasterGroup.add(box(0.18, 0.012, 0.02, mats.blackSteel, cabX - 0.12, 1.128, -2.35, false, false));
  house.add(toasterGroup);

  // 5. Architectural Two-Tier Open Oak & Black-Steel Kitchen Utility Shelf + Utilities + A5 Portrait Frame!
  const kShelfGroup = new THREE.Group();
  const kLowY = 1.40;  // clears espresso machine (0.34m -> max y=1.29) & kettle (max y=1.16) cleanly!
  const kUpY = 1.73;   // clears range hood & gives generous open display height
  // Lower utility shelf (z ∈ [-1.28, 0.08], depth 0.30m — plenty of room for utilities + A5 frame in front!)
  kShelfGroup.add(rBox(0.30, 0.036, 1.36, 0.006, mats.oakWood, 6.26, kLowY - 0.018, -0.60, true, true, 1));
  // Upper full-width utility shelf (z ∈ [-2.59, 0.09], depth 0.26m)
  kShelfGroup.add(rBox(0.26, 0.036, 2.68, 0.006, mats.oakWood, 6.28, kUpY - 0.018, -1.25, true, true, 1));
  // Slim matte black-steel side mounting brackets & subtle bronze back guard rail
  for (const bz of [-2.48, -1.24, -0.60, 0.00]) {
    const h = bz >= -1.24 ? 0.64 : 0.32;
    const cy = bz >= -1.24 ? 1.64 : 1.82;
    kShelfGroup.add(rBox(0.024, h, 0.022, 0.003, mats.blackSteel, 6.38, cy, bz, false, true, 1));
  }
  for (const bz of [-1.24, 0.00]) {
    kShelfGroup.add(rBox(0.27, 0.018, 0.018, 0.002, mats.blackSteel, 6.26, kLowY - 0.045, bz, false, false, 1));
  }
  kShelfGroup.add(rBox(0.012, 0.012, 1.32, 0.002, mats.brushedBronze, 6.13, kLowY + 0.055, -0.60, false, false, 1));
  // Clear glass storage canister material
  const canisterGlassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#eef4f2'),
    roughness: 0.12,
    metalness: 0.0,
    transmission: 0.0,
    transparent: true,
    opacity: 0.42,
  });
  // Lower shelf BACK row — Kitchen Utilities (z ∈ [-1.22, 0.02], x ≈ 6.32..6.35)
  // a) 3 glass & oak-lid canisters (coffee, sugar, tea)
  for (const [cz, ch, fillCol] of [[-1.08, 0.17, 0x4b3120], [-0.94, 0.145, 0xf2ece0], [-0.80, 0.125, 0x5c6848]]) {
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, ch, 18), canisterGlassMat);
    jar.position.set(6.33, kLowY + ch / 2, cz);
    kShelfGroup.add(jar);
    const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.039, ch * 0.68, 14),
      new THREE.MeshStandardMaterial({ color: fillCol, roughness: 0.85 }));
    fill.position.set(6.33, kLowY + (ch * 0.68) / 2 + 0.005, cz);
    kShelfGroup.add(fill);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.018, 18), mats.oakWood);
    lid.position.set(6.33, kLowY + ch + 0.008, cz);
    kShelfGroup.add(lid);
  }
  // b) Ceramic bowls stack behind center
  for (let b = 0; b < 4; b++) {
    const bowl = makeVessel(0.046, 0.072, 0.074, 0.036, mats.linenCream);
    bowl.position.set(6.32, kLowY + b * 0.024, -0.60);
    kShelfGroup.add(bowl);
  }
  // c) 3 oil / vinegar / spice bottles
  for (const [oz, oh, oc] of [[-0.42, 0.21, mats.ceramicDark], [-0.32, 0.17, mats.brushedBronze], [-0.23, 0.185, mats.ceramic]]) {
    const btl = makeVessel(0.030, 0.035, 0.014, oh, oc);
    btl.position.set(6.33, kLowY, oz);
    kShelfGroup.add(btl);
  }
  // d) Utensil crock with wooden spoons
  const crock = makeVessel(0.054, 0.060, 0.058, 0.145, mats.ceramic);
  crock.position.set(6.32, kLowY, -0.06);
  kShelfGroup.add(crock);
  for (let s = 0; s < 3; s++) {
    const spoon = rBox(0.012, 0.21, 0.011, 0.003, mats.oakWood, 6.32 + (s - 1) * 0.016, kLowY + 0.145, -0.06 + (s - 1) * 0.018, false, false, 1);
    spoon.rotation.z = (s - 1) * 0.18;
    kShelfGroup.add(spoon);
  }
  // Upper shelf utilities: stacked dinner plates, espresso mugs, canisters & ceramic pitcher
  for (let p = 0; p < 5; p++) {
    const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.095, 0.016, 22), mats.linenCream);
    pl.position.set(6.30, kUpY + 0.008 + p * 0.018, -2.22);
    kShelfGroup.add(pl);
  }
  for (const [oz, oh, oc] of [[-1.68, 0.20, mats.ceramicDark], [-1.54, 0.16, mats.brushedBronze], [-1.42, 0.18, mats.ceramic]]) {
    const btl = makeVessel(0.030, 0.036, 0.015, oh, oc);
    btl.position.set(6.31, kUpY, oz);
    kShelfGroup.add(btl);
  }
  for (let m = 0; m < 3; m++) {
    const mug = makeVessel(0.032, 0.036, 0.038, 0.088, m === 1 ? mats.ceramicDark : mats.linenCream);
    mug.position.set(6.29, kUpY, -0.96 + m * 0.11);
    kShelfGroup.add(mug);
  }
  const kPitcher = makeVessel(0.056, 0.072, 0.044, 0.20, mats.ceramic);
  kPitcher.position.set(6.30, kUpY, -0.34);
  kShelfGroup.add(kPitcher);
  const kHerbPot = makeVessel(0.045, 0.055, 0.058, 0.095, mats.brushedBronze);
  kHerbPot.position.set(6.29, kUpY, -0.08);
  kShelfGroup.add(kHerbPot);
  for (let i = 0; i < 3; i++) {
    const hSpr = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.18), mats.oliveSprig);
    hSpr.position.set(6.29, kUpY + 0.145, -0.08);
    hSpr.rotation.set(0, i * 1.1, (i - 1) * 0.25);
    kShelfGroup.add(hSpr);
  }

  // Reusable True A5-Size Solid Oak Standing Frame (ISO A5 opening: 0.148m × 0.210m, zero crop!)
  const makeA5OakFrame = (imgUrl, addWash = true, washOpacity = 0.14) => {
    const a5W = 0.148;
    const a5H = 0.210;
    const a5Border = 0.014;
    const a5Depth = 0.020;
    const a5OuterW = a5W + a5Border * 2; // 0.176m
    const a5OuterH = a5H + a5Border * 2; // 0.238m
    const grp = new THREE.Group();
    const tilt = new THREE.Group();
    tilt.position.set(0, a5OuterH / 2, 0);
    tilt.rotation.x = -0.11; // leans gracefully backward on its wooden easel stand
    tilt.add(rBox(a5OuterW, a5Border, a5Depth, 0.003, mats.oakWood, 0, a5H / 2 + a5Border / 2, 0, true, true, 1));
    tilt.add(rBox(a5OuterW, a5Border, a5Depth, 0.003, mats.oakWood, 0, -(a5H / 2 + a5Border / 2), 0, true, true, 1));
    tilt.add(rBox(a5Border, a5H, a5Depth, 0.003, mats.oakWood, -(a5W / 2 + a5Border / 2), 0, 0, true, true, 1));
    tilt.add(rBox(a5Border, a5H, a5Depth, 0.003, mats.oakWood, a5W / 2 + a5Border / 2, 0, 0, true, true, 1));
    // Cream archival backing mat inside A5 opening
    tilt.add(rBox(a5W, a5H, 0.008, 0.001, mats.linenCream, 0, 0, -0.003, false, false, 1));
    const photoMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f2ece2'),
      roughness: 0.42,
      metalness: 0.0,
    });
    const photo = new THREE.Mesh(new THREE.PlaneGeometry(a5H * 0.7, a5H - 0.004), photoMat);
    photo.position.set(0, 0, 0.0025);
    tilt.add(photo);
    const stand = rBox(0.055, 0.14, 0.008, 0.002, mats.oakWoodDark, 0, -0.045, -0.036, false, false, 1);
    stand.rotation.x = 0.42;
    tilt.add(stand);
    grp.add(tilt);
    new THREE.TextureLoader().load(imgUrl, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      if (tex.image && tex.image.width && tex.image.height) {
        const r = tex.image.width / tex.image.height;
        const ar = a5W / a5H;
        const fw = r > ar ? a5W - 0.004 : (a5H - 0.004) * r;
        const fh = r > ar ? (a5W - 0.004) / r : a5H - 0.004;
        photo.geometry.dispose();
        photo.geometry = new THREE.PlaneGeometry(fw, fh);
      }
      photoMat.map = tex;
      photoMat.needsUpdate = true;
    });
    let wash = null;
    if (addWash) {
      wash = addPictureLightWash(tilt, a5W, a5H, a5H / 2 + 0.015, 0.014, washOpacity);
    }
    return { group: grp, wash };
  };

  // True A5-Size Solid Oak Portrait Frame (kitchen.jpg) — stands IN FRONT of utilities!
  const kitchenA5 = makeA5OakFrame('./public/assets/kitchen/kitchen_portrait.jpg', true, 0.14);
  kitchenA5.group.position.set(6.175, kLowY + 0.002, -0.58);
  kitchenA5.group.rotation.y = -Math.PI / 2; // local +Z faces -X (into Kitchen & Living Room!)
  kShelfGroup.add(kitchenA5.group);
  house.add(kShelfGroup);

  // 6. Kitchen Waterfall Island Styling: Oak Cutting Board + Chef Knife + Fruit Bowl with fresh citrus!
  island.add(rBox(0.42, 0.024, 0.3, 0.008, mats.oakWood, -0.82, 0.932, 0.12, true, true, 1));
  island.add(rBox(0.18, 0.006, 0.028, 0.002, mats.blackSteel, -0.8, 0.948, 0.12, false, false, 1));
  const fruitGroup = new THREE.Group();
  const fruitBowl = makeVessel(0.09, 0.155, 0.165, 0.078, mats.oakWoodDark);
  fruitBowl.position.set(0.15, 0.92, -0.18);
  fruitGroup.add(fruitBowl);
  const citrusMat = new THREE.MeshStandardMaterial({ color: 0xd98a3f, roughness: 0.65 });
  const appleMat = new THREE.MeshStandardMaterial({ color: 0x8ea15e, roughness: 0.52 });
  for (const [fx, fy, fz, fm] of [[0.11, 0.99, -0.16, citrusMat], [0.19, 0.99, -0.2, citrusMat], [0.15, 1.03, -0.15, appleMat], [0.16, 0.99, -0.24, appleMat]]) {
    const fr = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 12), fm);
    fr.position.set(fx, fy, fz);
    fruitGroup.add(fr);
  }
  island.add(fruitGroup);
  const kitLedLight = new THREE.PointLight(0xffb866, 1.15, 5.2, 1.8);
  kitLedLight.position.set(5.92, 1.48, -1.25);
  house.add(kitLedLight);
  warmLights.push({ light: kitLedLight, baseDay: 0.45, baseNight: 3.0 });

  // Kitchen brushed-bronze linear pendant bar
  house.add(rBox(2.12, 0.032, 0.04, 0.008, mats.brushedBronze, 3.25, 2.48, -1.45, false, false, 1));
  house.add(box(2.02, 0.016, 0.024, mats.ledWarm, 3.25, 2.455, -1.45, false, false));
  const kCord1 = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 2.3, 6), mats.blackSteel);
  kCord1.position.set(2.45, 3.63, -1.45);
  house.add(kCord1);
  const kCord2 = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 2.3, 6), mats.blackSteel);
  kCord2.position.set(4.05, 3.63, -1.45);
  house.add(kCord2);
  const islandLight = new THREE.PointLight(0xffca84, 0.9, 7.5, 1.6);
  islandLight.position.set(3.25, 2.25, -1.45);
  house.add(islandLight);
  warmLights.push({ light: islandLight, baseDay: 0.25, baseNight: 3.2 });

  // ------------------------------------------------------------------
  // 4B. LIVING <-> KITCHEN ARCHITECTURAL HALF-WALL COUNTERTOP DIVIDER
  // Leaves clean open passages at courtyard north (z < -3.2) and south foyer (z > 0.38)
  // ------------------------------------------------------------------
  const div = new THREE.Group();
  div.position.set(0.0, 0, -1.42);
  addContactShadow(house, 0.0, 0.006, -1.42, 0.95, 3.85, 0.56);
  // Recessed dark plinth toe-kick
  div.add(box(0.46, 0.08, 3.44, mats.blackSteel, 0, 0.04, 0, false, true));
  // Solid limewash plaster core wall
  div.add(rBox(0.48, 0.96, 3.5, 0.015, mats.limewash, 0, 0.56, 0, true, true, 2));
  // Fluted warm white oak slats facing the Living Room (-X side)
  for (let z = -1.62; z <= 1.62; z += 0.1) {
    div.add(rBox(0.025, 0.9, 0.042, 0.006, mats.oakWood, -0.248, 0.56, z, true, true, 1));
  }
  // Thick honed Taj Mahal quartzite marble pass-through countertop (actual top = 1.074 + 0.034 + 0.018 = 1.126m!)
  div.add(rBox(0.68, 0.068, 3.64, 0.018, mats.marble, 0, 1.074, 0, true, true, 2));
  // Matching A5 Oak Portrait Frame (counter top.jpg) standing on the Living/Kitchen countertop!
  const counterA5 = makeA5OakFrame('./public/assets/kitchen/counter_top_portrait.jpg', true, 0.12);
  counterA5.group.position.set(0.04, 1.126, 0.02); // center open space between tray & candle
  counterA5.group.rotation.y = -Math.PI / 2; // faces West (-X) into Living Room & entry foyer!
  div.add(counterA5.group);
  // Styling vignette: warm ceramic tray, two coffee cups & glowing brass candle
  div.add(rBox(0.32, 0.02, 0.48, 0.008, mats.oakWoodDark, 0.0, 1.118, 0.45, true, true, 1));
  const cup1 = makeVessel(0.032, 0.042, 0.038, 0.085, mats.ceramic);
  cup1.position.set(-0.04, 1.128, 0.34);
  div.add(cup1);
  const cup2 = makeVessel(0.032, 0.042, 0.038, 0.085, mats.ceramicDark);
  cup2.position.set(0.05, 1.128, 0.52);
  div.add(cup2);
  // Subtle warm candle holder on counter
  const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.095, 18), mats.paperLamp);
  candle.position.set(0.02, 1.155, -0.65);
  div.add(candle);
  const candleGlow = new THREE.PointLight(0xffb866, 0.42, 2.8, 2);
  candleGlow.position.set(0.02, 1.24, -0.65);
  div.add(candleGlow);
  warmLights.push({ light: candleGlow, baseDay: 0.12, baseNight: 1.2 });
  // Low-glare warm linear LED strip tucked under the Living-side marble lip
  div.add(box(0.02, 0.015, 3.38, mats.ledWarm, -0.255, 1.028, 0, false, false));
  house.add(div);

  // ------------------------------------------------------------------
  // 5. FIRST-FLOOR SLAB, FULL ARCHITECTURAL ROOF & SKYLIGHT SHAFTS
  // ------------------------------------------------------------------
  // Living Room ceiling / Bedroom floor slab (clean vertical & lateral separation prevents stripe z-fighting!)
  house.add(box(6.86, HOUSE.slabThick, 6.96, mats.oakFloor, -3.05, FF - HOUSE.slabThick / 2, -0.675, true, true));
  house.add(box(6.82, 0.036, 6.92, mats.ceiling, -3.05, GC - 0.022, -0.675, false, true));

  house.add(box(3.26, HOUSE.slabThick, 2.21, mats.oakFloor, 2.05, FF - HOUSE.slabThick / 2, 1.725, true, true));
  house.add(box(3.22, 0.036, 2.18, mats.ceiling, 2.05, GC - 0.022, 1.725, false, true));

  house.add(box(6.1, 0.3, 1.65, mats.ceiling, 3.45, GC + 0.15, -3.375, true, true));
  house.add(box(6.1, 0.3, 1.05, mats.ceiling, 3.45, GC + 0.15, 0.075, true, true));
  house.add(box(1.1, 0.3, 2.1, mats.ceiling, 0.95, GC + 0.15, -1.5, true, true));
  house.add(box(1.5, 0.3, 2.1, mats.ceiling, 5.75, GC + 0.15, -1.5, true, true));

  const shaftH = 2.6;
  house.add(box(3.5, shaftH, 0.16, mats.limewashDouble, 3.25, GC + shaftH / 2 + 0.15, -2.55, true, true));
  house.add(box(3.5, shaftH, 0.16, mats.limewashDouble, 3.25, GC + shaftH / 2 + 0.15, -0.45, true, true));
  house.add(box(0.16, shaftH, 2.1, mats.limewashDouble, 1.5, GC + shaftH / 2 + 0.15, -1.5, true, true));
  house.add(box(0.16, shaftH, 2.1, mats.limewashDouble, 5.0, GC + shaftH / 2 + 0.15, -1.5, true, true));
  house.add(box(3.5, 0.08, 0.06, mats.blackSteel, 3.25, GC + shaftH + 0.1, -1.5));
  house.add(box(0.06, 0.08, 2.1, mats.blackSteel, 3.25, GC + shaftH + 0.1, -1.5));

  // Translucent angled daylight shaft pouring down from Kitchen skylight onto marble island!
  const beamMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fff1d4'),
    transparent: true,
    opacity: 0.055,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  sunShaftMats.push(beamMat);
  const beamGeo = new THREE.ConeGeometry(2.15, 5.8, 24, 1, true);
  const kBeam = new THREE.Mesh(beamGeo, beamMat);
  kBeam.position.set(3.25, 3.2, -1.45);
  kBeam.rotation.z = 0.12;
  house.add(kBeam);

  // ------------------------------------------------------------------
  // 5B. FULL HERMETICALLY SEALED ARCHITECTURAL ROOF (zero sky gaps anywhere!)
  // ------------------------------------------------------------------
  const roofY = FC + 0.24;
  // Continuous sealed roof deck enclosing entire villa + subtle framed skylight glass panels
  house.add(rBox(7.8, 0.28, 7.9, 0.02, mats.limewash, -3.2, roofY, -0.85, true, true, 1));  // Bedroom / Living
  house.add(rBox(7.2, 0.28, 2.55, 0.02, mats.limewash, 3.7, roofY, -3.72, true, true, 1));  // North of Kitchen skylight
  house.add(rBox(2.4, 0.28, 2.4, 0.02, mats.limewash, 6.1, roofY, -1.5, true, true, 1));    // East of Kitchen skylight
  house.add(rBox(1.3, 0.28, 2.4, 0.02, mats.limewash, 0.95, roofY, -1.5, true, true, 1));   // Bridge West of Kitchen skylight
  house.add(rBox(7.1, 0.28, 3.4, 0.02, mats.limewash, 3.8, roofY, 1.15, true, true, 1));    // Upper Gallery + South Kitchen
  house.add(rBox(4.5, 0.28, 4.2, 0.02, mats.limewash, -4.95, roofY, 4.65, true, true, 1));  // South-West foyer/porch wing
  house.add(rBox(4.7, 0.28, 4.2, 0.02, mats.limewash, 4.95, roofY, 4.65, true, true, 1));   // South-East stair wing
  house.add(rBox(5.9, 0.28, 1.4, 0.02, mats.limewash, 0.0, roofY, 6.08, true, true, 1));    // South curved apron behind oculus
  // Overhead finished ceiling closures framing the skylight shaft & rotunda oculus neatly
  house.add(box(14.5, 0.06, 11.7, mats.ceiling, 0.05, roofY + 0.14, 0.92, true, true));     // Solid outer villa roof cap!
  // Black-steel glass skylight frame over Kitchen shaft
  const kitGlass = new THREE.Mesh(new THREE.PlaneGeometry(3.52, 2.12), mats.glass);
  kitGlass.rotation.x = -Math.PI / 2;
  kitGlass.position.set(3.25, roofY - 0.12, -1.5);
  house.add(kitGlass);
  // Black-steel glass skylight pane over rounded Staircase oculus
  const stairGlass = new THREE.Mesh(new THREE.CircleGeometry(HOUSE.stair.rWall + 0.12, 48, 0, Math.PI), mats.glass);
  stairGlass.rotation.x = -Math.PI / 2;
  stairGlass.rotation.z = Math.PI;
  stairGlass.position.set(HOUSE.stair.cx, roofY - 0.12, HOUSE.stair.cz);
  house.add(stairGlass);
  // Sleek black-steel perimeter roof fascia trim around the entire villa roofline
  house.add(box(14.6, 0.24, 0.14, mats.blackSteel, 0.05, roofY + 0.06, -4.9, true, false));
  house.add(box(14.6, 0.24, 0.14, mats.blackSteel, 0.05, roofY + 0.06, 6.75, true, false));
  house.add(box(0.14, 0.24, 11.78, mats.blackSteel, -7.2, roofY + 0.06, 0.92, true, false));
  house.add(box(0.14, 0.24, 11.78, mats.blackSteel, 7.3, roofY + 0.06, 0.92, true, false));

  // Upper Gallery vertical oak slat balustrade
  for (let x = 0.55; x <= 3.55; x += 0.13) {
    house.add(rBox(0.038, 1.05, 0.048, 0.008, mats.oakWood, x, FF + 0.525, 0.65, true, true, 1));
  }
  house.add(rBox(3.15, 0.05, 0.078, 0.012, mats.oakWood, 2.05, FF + 1.06, 0.65, true, true, 1));
  for (let z = 0.72; z <= 2.75; z += 0.13) {
    house.add(rBox(0.048, 1.05, 0.038, 0.008, mats.oakWood, 3.62, FF + 0.525, z, true, true, 1));
  }
  house.add(rBox(0.078, 0.05, 2.18, 0.012, mats.oakWood, 3.62, FF + 1.06, 1.72, true, true, 1));

  // ------------------------------------------------------------------
  // 6. FIRST-FLOOR BEDROOM (matching bedroom.png)
  // ------------------------------------------------------------------
  house.add(box(7.1, 0.2, 7.25, mats.ceiling, -3.0, FC + 0.1, -0.7, true, true));
  house.add(box(6.95, FC - FF, 0.22, mats.limewash, -3.05, (FC + FF) / 2, 2.85));

  house.add(box(0.24, FC - FF, 2.1, mats.limewash, HOUSE.minX - 0.12, (FC + FF) / 2, 1.85));
  house.add(box(0.24, 0.35, 5.0, mats.limewash, HOUSE.minX - 0.12, FC - 0.175, -1.7));
  // Split West wall: solid limewash feature wall across the center drawing bay (no glass door!)
  // flanked by clean fixed black-steel daylight windows on both sides
  house.add(box(0.24, FC - FF, 1.70, mats.limewash, HOUSE.minX - 0.12, (FC + FF) / 2, -1.7));
  const bedWestWinNorth = makeSteelWindow(1.65, FC - FF - 0.35, 1, 3, mats, 'x', false);
  bedWestWinNorth.position.set(HOUSE.minX, FF + (FC - FF - 0.35) / 2, -3.375);
  house.add(bedWestWinNorth);
  const bedWestWinSouth = makeSteelWindow(1.65, FC - FF - 0.35, 1, 3, mats, 'x', false);
  bedWestWinSouth.position.set(HOUSE.minX, FF + (FC - FF - 0.35) / 2, -0.025);
  house.add(bedWestWinSouth);

  house.add(box(2.7, FC - FF, 0.24, mats.limewash, -5.15, (FC + FF) / 2, HOUSE.minZ));
  house.add(box(2.3, FC - FF, 0.24, mats.limewash, -0.7, (FC + FF) / 2, HOUSE.minZ));
  house.add(box(2.0, 0.35, 0.24, mats.limewash, -2.85, FC - 0.175, HOUSE.minZ));
  const bedNorthWin = makeSteelWindow(2.0, FC - FF - 0.35, 2, 3, mats, 'z');
  bedNorthWin.position.set(-2.85, FF + (FC - FF - 0.35) / 2, HOUSE.minZ);
  house.add(bedNorthWin);

  // Blackout window shades (lowered automatically when bedroom switch is OFF for true pitch-black darkness!)
  const bedBlackoutMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const bedBlackoutMeshes = [];
  for (const [bx, bz, bw, rotY] of [
    [HOUSE.minX + 0.06, -3.375, 1.66, Math.PI / 2],
    [HOUSE.minX + 0.06, -0.025, 1.66, Math.PI / 2],
    [-2.85, HOUSE.minZ + 0.06, 2.02, 0],
    [0.37, 1.73, 1.48, Math.PI / 2], // Doorway blackout: open door looks into pure pitch-black!
  ]) {
    const h = bz === 1.73 ? 2.40 : FC - FF - 0.34;
    const y = bz === 1.73 ? FF + 1.20 : FF + h / 2;
    const shade = new THREE.Mesh(
      new THREE.PlaneGeometry(bw, h),
      new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide })
    );
    shade.position.set(bx, y, bz);
    shade.rotation.y = rotY;
    shade.visible = true;
    house.add(shade);
    bedBlackoutMeshes.push(shade);
  }
  // Full interior pitch-black shell (seals all walls/floor/ceiling seams to pure #000000 when lights are OFF!)
  const bedPitchShell = new THREE.Mesh(
    new THREE.BoxGeometry(6.84, FC - FF - 0.02, 6.96),
    new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide })
  );
  bedPitchShell.position.set(-3.04, FF + (FC - FF) / 2, -0.68);
  bedPitchShell.visible = true;
  house.add(bedPitchShell);
  bedBlackoutMeshes.push(bedPitchShell);

  // Dedicated bedroom-only LED strip material & picture-light wash tracker (neutral soft-white, turns OFF when pitch-black!)
  const bedLedWarmMat = mats.ledWarm.clone();
  bedLedWarmMat.color.set('#fff9f2');
  bedLedWarmMat.emissive.set('#fff3e4');
  const bedWashMeshes = [];

  // Glow-in-the-dark RADIUM STARS & CRESCENT MOON ceiling stickers (2048x2048 crisp phosphor texture!)
  const radiumCanvas = document.createElement('canvas');
  radiumCanvas.width = 1024;
  radiumCanvas.height = 1024;
  {
    const rc = radiumCanvas.getContext('2d');
    rc.clearRect(0, 0, 1024, 1024);

    // Deterministic seeded PRNG so stars stay consistent every load
    let seed = 20270102;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const drawStar = (cx, cy, outerR, innerR, pts, rot, glowAlpha) => {
      rc.save();
      rc.translate(cx, cy);
      rc.rotate(rot);
      // Soft radium phosphor aura
      const hg = rc.createRadialGradient(0, 0, innerR * 0.2, 0, 0, outerR * 2.5);
      hg.addColorStop(0.0, `rgba(110, 255, 148, ${0.55 * glowAlpha})`);
      hg.addColorStop(0.35, `rgba(52, 232, 108, ${0.24 * glowAlpha})`);
      hg.addColorStop(1.0, 'rgba(30, 180, 80, 0.0)');
      rc.fillStyle = hg;
      rc.beginPath();
      rc.arc(0, 0, outerR * 2.5, 0, Math.PI * 2);
      rc.fill();
      // Crisp plastic glow-in-the-dark star body
      rc.beginPath();
      for (let i = 0; i < pts * 2; i++) {
        const a = (i * Math.PI) / pts - Math.PI / 2;
        const r = i % 2 === 0 ? outerR : innerR;
        if (i === 0) rc.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else rc.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      rc.closePath();
      rc.fillStyle = `rgba(162, 255, 180, ${0.95 * glowAlpha})`;
      rc.fill();
      rc.lineWidth = 1.2;
      rc.strokeStyle = `rgba(225, 255, 232, ${0.9 * glowAlpha})`;
      rc.stroke();
      rc.restore();
    };

    // Subtle, delicate crescent moon positioned above the bed area
    const mx = 670, my = 470, mr = 38;
    const mg = rc.createRadialGradient(mx, my, mr * 0.2, mx, my, mr * 2.4);
    mg.addColorStop(0.0, 'rgba(130, 240, 160, 0.34)');
    mg.addColorStop(0.38, 'rgba(60, 200, 105, 0.12)');
    mg.addColorStop(1.0, 'rgba(20, 140, 65, 0.0)');
    rc.fillStyle = mg;
    rc.beginPath();
    rc.arc(mx, my, mr * 2.4, 0, Math.PI * 2);
    rc.fill();

    // Paint crescent moon on offscreen layer so cutout never erases background halo
    const moonC = document.createElement('canvas');
    moonC.width = 160;
    moonC.height = 160;
    const mc = moonC.getContext('2d');
    mc.fillStyle = 'rgba(165, 242, 184, 0.78)';
    mc.beginPath();
    mc.arc(80, 80, mr, 0, Math.PI * 2);
    mc.fill();
    mc.globalCompositeOperation = 'destination-out';
    mc.beginPath();
    mc.arc(95, 71, mr * 0.84, 0, Math.PI * 2);
    mc.fill();
    rc.drawImage(moonC, mx - 80, my - 80);

    // Sparse, delicate radium star stickers (~54 total, nicely spaced across the ceiling!)
    const placed = [];
    for (let i = 0; i < 160 && placed.length < 54; i++) {
      const sx = 64 + rand() * 896;
      const sy = 64 + rand() * 896;
      if (Math.hypot(sx - mx, sy - my) < 95) continue;
      if (placed.some(([px, py]) => Math.hypot(px - sx, py - sy) < 62)) continue; // keep airy spacing!
      placed.push([sx, sy]);
      const roll = rand();
      if (roll < 0.16) {
        drawStar(sx, sy, 8 + rand() * 4, 3.3 + rand() * 1.6, 5, rand() * Math.PI * 2, 0.58); // gentle hero 5-pt star
      } else if (roll < 0.52) {
        drawStar(sx, sy, 4.8 + rand() * 2.6, 2.0 + rand() * 1.0, 5, rand() * Math.PI * 2, 0.48); // small 5-pt star
      } else {
        // Tiny faint stardust dot
        const dr = 1.2 + rand() * 1.4;
        const dg = rc.createRadialGradient(sx, sy, 0.2, sx, sy, dr * 2.6);
        dg.addColorStop(0.0, 'rgba(180, 245, 196, 0.56)');
        dg.addColorStop(0.45, 'rgba(85, 210, 122, 0.22)');
        dg.addColorStop(1.0, 'rgba(30, 160, 70, 0.0)');
        rc.fillStyle = dg;
        rc.beginPath();
        rc.arc(sx, sy, dr * 2.6, 0, Math.PI * 2);
        rc.fill();
      }
    }
  }
  const radiumCeilingTex = new THREE.CanvasTexture(radiumCanvas);
  radiumCeilingTex.colorSpace = THREE.SRGBColorSpace;
  radiumCeilingTex.anisotropy = 4;
  const radiumCeilingMat = new THREE.MeshBasicMaterial({
    map: radiumCeilingTex,
    transparent: true,
    opacity: 0.42, // subtle, soft, soothing radium glow (never overpowering!)
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const radiumCeiling = new THREE.Mesh(new THREE.PlaneGeometry(6.75, 6.85), radiumCeilingMat);
  radiumCeiling.rotation.x = Math.PI / 2;
  radiumCeiling.position.set(-3.04, FC - 0.032, -0.68); // strictly inside bedPitchShell so stars glow cleanly on pure #000000 ceiling!
  radiumCeiling.renderOrder = 10;
  house.add(radiumCeiling);

  const bCurt1 = makeCurtain(1.1, FC - FF - 0.2, mats.curtain, 10);
  bCurt1.position.set(-4.35, FF + (FC - FF - 0.2) / 2, HOUSE.minZ + 0.22);
  house.add(bCurt1);
  curtains.push({ mesh: bCurt1, baseZ: HOUSE.minZ + 0.22, phase: 1.4 });
  const bCurt2 = makeCurtain(1.1, FC - FF - 0.2, mats.curtain, 10);
  bCurt2.rotation.y = Math.PI / 2;
  bCurt2.position.set(HOUSE.minX + 0.22, FF + (FC - FF - 0.2) / 2, -3.55);
  house.add(bCurt2);
  curtains.push({ mesh: bCurt2, baseX: HOUSE.minX + 0.22, phase: 2.2 });

  house.add(box(0.22, FC - FF, 5.2, mats.limewash, 0.4, (FC + FF) / 2, -1.6));
  house.add(box(0.22, FC - FF, 0.45, mats.limewash, 0.4, (FC + FF) / 2, 2.65));
  house.add(box(0.22, 0.65, 1.45, mats.limewash, 0.4, FC - 0.325, 1.725));

  // ------------------------------------------------------------------
  // Physical Bedroom Wall Light Switch (Inside Bedroom Doorway ONLY — outside switch removed!)
  //   Glows softly in pitch-black darkness (toneMapped:false) so you can always find & flip it!
  // ------------------------------------------------------------------
  const switchRockers = [];
  const switchHitBoxes = [];
  const switchGlowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#c8ffe0'),
    emissive: new THREE.Color('#7affad'),
    emissiveIntensity: 1.65,
    roughness: 0.25,
    toneMapped: false, // stays visibly glowing even at 6% pitch-black exposure!
  });
  const switchPlateMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#efe9df'),
    emissive: new THREE.Color('#6effa2'),
    emissiveIntensity: 0.22,
    roughness: 0.44,
    metalness: 0.04,
    toneMapped: false,
  });
  const switchInnerMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1d1a17'),
    roughness: 0.68,
    metalness: 0.08,
  });

  const makeWallSwitch = (x, y, z, rotY) => {
    const sg = new THREE.Group();
    sg.position.set(x, y, z);
    sg.rotation.y = rotY;
    // Slim brushed-bronze architectural faceplate flush against interior East wall
    sg.add(rBox(0.115, 0.165, 0.012, 0.004, mats.brushedBronze, 0, 0, 0.006, false, true, 1));
    // Soft glowing perimeter frame so the switch is easy to spot in pitch darkness
    const glowRim = rBox(0.080, 0.124, 0.007, 0.003, switchGlowMat, 0, 0, 0.011, false, false, 1);
    glowRim.renderOrder = 12;
    sg.add(glowRim);
    // Dark recessed inner switch bezel
    sg.add(rBox(0.068, 0.11, 0.008, 0.003, switchInnerMat, 0, 0, 0.013, false, false, 1));
    // Pivoting matte-ivory rocker paddle (tilts UP when ON, DOWN when OFF)
    const rockerPivot = new THREE.Group();
    rockerPivot.position.set(0, 0, 0.017);
    const paddle = rBox(0.052, 0.09, 0.014, 0.003, switchPlateMat, 0, 0, 0.006, true, true, 1);
    paddle.renderOrder = 12;
    rockerPivot.add(paddle);
    // Crisp glowing indicator strip on the rocker face
    const ledStrip = rBox(0.028, 0.009, 0.004, 0.001, switchGlowMat, 0, 0.026, 0.014, false, false, 1);
    ledStrip.renderOrder = 13;
    rockerPivot.add(ledStrip);
    sg.add(rockerPivot);
    switchRockers.push(rockerPivot);

    // Generous invisible raycast collider so POV click / E press catches cleanly from inside or doorway
    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.38, 0.16),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hit.position.set(0, 0, 0.05);
    hit.userData = { interact: 'bedroomLightSwitch' };
    sg.add(hit);
    switchHitBoxes.push(hit);
    house.add(sg);
  };

  // Mounted inside the Bedroom ONLY at 1.24m height on the latch/handle side of doorway (z = 2.60)
  makeWallSwitch(0.288, FF + 1.24, 2.60, -Math.PI / 2);

  let bedroomSwitchOn = false;
  let bedroomSwitchAngle = 0.20;
  function setBedroomSwitchState(isOn) {
    bedroomSwitchOn = !!isOn;
    if (bedroomSwitchOn) {
      // Lights ON: warm lit bedroom, faint pale stickers on the ceiling, subtle switch glow
      switchGlowMat.emissiveIntensity = 0.18;
      switchPlateMat.emissiveIntensity = 0.0;
      radiumCeilingMat.opacity = 0.06;
      bedLedWarmMat.emissiveIntensity = 1.6;
      for (const s of bedBlackoutMeshes) s.visible = false;
      for (const w of bedWashMeshes) w.visible = true;
    } else {
      // Lights OFF: pitch-black bedroom — glowing switch + subtle dimmed radium moon & sparse stars!
      switchGlowMat.emissiveIntensity = 1.65;
      switchPlateMat.emissiveIntensity = 0.22;
      radiumCeilingMat.opacity = 0.42;
      bedLedWarmMat.emissiveIntensity = 0.0;
      for (const s of bedBlackoutMeshes) s.visible = true;
      for (const w of bedWashMeshes) w.visible = false;
    }
  }
  function setBedroomFlicker(mul) {
    if (!bedroomSwitchOn) return;
    bedLedWarmMat.emissiveIntensity = 1.6 * mul;
    const lit = mul > 0.35;
    for (const w of bedWashMeshes) w.visible = lit;
    // Brief inverse radium flash on the ceiling stickers as the room flickers dark <-> bright!
    radiumCeilingMat.opacity = THREE.MathUtils.lerp(0.38, 0.06, Math.min(1, mul));
  }
  function updateBedroomSwitch(dt) {
    const target = bedroomSwitchOn ? -0.20 : 0.20;
    bedroomSwitchAngle += (target - bedroomSwitchAngle) * Math.min(1, dt * 16);
    for (const r of switchRockers) r.rotation.x = bedroomSwitchAngle;
  }

  // Interactive Hinged White Oak Bedroom Door with Black-Steel Frame & Brushed-Bronze Lever Handles!
  const bDoorW = 1.42;
  const bDoorH = 2.34;
  house.add(rBox(0.25, bDoorH, 0.06, 0.006, mats.blackSteel, 0.4, FF + bDoorH / 2, 1.0, false, false, 1));
  house.add(rBox(0.25, bDoorH, 0.06, 0.006, mats.blackSteel, 0.4, FF + bDoorH / 2, 2.45, false, false, 1));
  house.add(rBox(0.25, 0.06, bDoorW + 0.08, 0.006, mats.blackSteel, 0.4, FF + bDoorH, 1.725, false, false, 1));

  const bedroomDoorPivot = new THREE.Group();
  bedroomDoorPivot.position.set(0.4, FF, 1.02); // hinges cleanly on North jamb
  const bDoorPanel = rBox(0.058, bDoorH - 0.04, bDoorW - 0.04, 0.01, mats.oakWood, 0, (bDoorH - 0.04) / 2, (bDoorW - 0.04) / 2, true, true, 2);
  bDoorPanel.userData = { interact: 'bedroomDoor' };
  bedroomDoorPivot.add(bDoorPanel);
  // Modern Two-Tone Brass & Bronze Mortise Lever Lock on BOTH sides of Bedroom Door!
  const bedroomLock = makeMortiseLeverLock(0.058, 0.082, 'bedroomDoor');
  bedroomLock.group.rotation.y = -Math.PI / 2;
  bedroomLock.group.position.set(0, 1.02, bDoorW - 0.122);
  bedroomDoorPivot.add(bedroomLock.group);
  house.add(bedroomDoorPivot);
  let bedroomDoorOpen = false;
  let bedroomDoorAngle = 0; // starts closed so user sees a real bedroom door and can click/press E to open!
  let bedroomDoorVel = 0;   // spring-damper angular velocity (rad/s)
  let bedroomDoorTimer = 0;
  let onDoorLatch = null;   // subtle latch click / soft close callback
  function toggleBedroomDoor() {
    bedroomLock.triggerPress();
    if (!bedroomDoorOpen) {
      bedroomDoorTimer = 0.14;
    } else {
      bedroomDoorOpen = false;
      bedroomDoorVel += 1.4;
      if (onDoorLatch) onDoorLatch(false);
    }
    return !bedroomDoorOpen;
  }
  function updateBedroomDoor(dt) {
    if (bedroomDoorTimer > 0) {
      bedroomDoorTimer -= dt;
      if (bedroomDoorTimer <= 0) {
        bedroomDoorOpen = true;
        bedroomDoorVel -= 1.4;
        if (onDoorLatch) onDoorLatch(true);
      }
    }
    const target = bedroomDoorOpen ? -Math.PI * 0.46 : 0; // swings warmly inward into Bedroom
    const stiffness = 18.0;
    const damping = 6.2;
    const acc = (target - bedroomDoorAngle) * stiffness - bedroomDoorVel * damping;
    bedroomDoorVel += acc * dt;
    bedroomDoorAngle += bedroomDoorVel * dt;
    // Soft rubber doorstop clamp at closed jamb (0) and wall stop (-0.48π)
    if (bedroomDoorAngle > 0) {
      bedroomDoorAngle = 0;
      bedroomDoorVel *= -0.18; // subtle realistic jamb bounce
    } else if (bedroomDoorAngle < -Math.PI * 0.49) {
      bedroomDoorAngle = -Math.PI * 0.49;
      bedroomDoorVel *= -0.15;
    }
    bedroomDoorPivot.rotation.y = bedroomDoorAngle;
    bedroomLock.updateLock(dt, bedroomDoorOpen);
  }

  // Floor-to-ceiling fluted oak wardrobe
  house.add(rBox(2.1, FC - FF - 0.08, 0.68, 0.012, mats.oakWood, -0.78, FF + (FC - FF - 0.08) / 2, -3.82, true, true, 1));
  for (let i = 0; i < 14; i++) {
    house.add(rBox(0.024, FC - FF - 0.14, 0.022, 0.005, mats.oakWoodDark, -1.72 + i * 0.145, FF + (FC - FF - 0.14) / 2, -3.47, false, false, 1));
  }

  // Bedroom wide woven rug + sculpted bed AO shadow
  house.add(rBox(3.9, 0.028, 3.7, 0.012, mats.rug, -2.0, FF + 0.014, -1.1, false, true, 1));
  addContactShadow(house, -0.92, FF + 0.029, -1.15, 2.55, 2.3, 0.66);

  // Sculpted oak platform bed + soft cream linen duvet + draped throw + plump pillows
  // Keep full-width architectural headboard wall panel outside bedGroup so cove LED stays matched
  house.add(rBox(0.08, 1.16, 4.45, 0.018, mats.oakWood, 0.24, FF + 0.58, -1.15, true, true, 2));
  const bedGroup = new THREE.Group();
  bedGroup.name = 'ProceduralBed';
  bedGroup.add(rBox(2.16, 0.28, 1.92, 0.032, mats.oakWood, -0.92, FF + 0.14, -1.15, true, true, 2));
  // Soft natural cloth folds & relaxed lived-in wrinkles sculpted into duvet & throw blanket!
  const wrinkleGeo = (geo, amp, freq) => {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (y > -0.05) {
        const fold =
          Math.sin(x * freq + z * 2.1) * amp +
          Math.cos(z * (freq * 1.15) - x * 1.7) * (amp * 0.65);
        pos.setY(i, y + fold);
      }
    }
    geo.computeVertexNormals();
    return geo;
  };
  const duvet = new THREE.Mesh(wrinkleGeo(cushionGeo(2.08, 0.31, 1.86), 0.024, 5.2), mats.linenCream);
  duvet.position.set(-0.92, FF + 0.41, -1.15);
  duvet.castShadow = true;
  duvet.receiveShadow = true;
  bedGroup.add(duvet);
  const blanket = new THREE.Mesh(wrinkleGeo(cushionGeo(1.18, 0.33, 1.92), 0.028, 6.4), mats.linen);
  blanket.position.set(-1.38, FF + 0.43, -1.15);
  blanket.castShadow = true;
  blanket.receiveShadow = true;
  bedGroup.add(blanket);

  for (const pz of [-1.58, -0.72]) {
    const pil = new THREE.Mesh(pillowGeo(0.68, 0.46, 0.22), mats.linenCream);
    pil.position.set(-0.1, FF + 0.66, pz);
    pil.rotation.set(0, Math.PI / 2, -0.24);
    pil.castShadow = true;
    bedGroup.add(pil);
  }
  const frontPil = new THREE.Mesh(pillowGeo(0.52, 0.34, 0.18), mats.linen);
  frontPil.position.set(-0.34, FF + 0.63, -1.15);
  frontPil.rotation.set(0, Math.PI / 2, -0.2);
  frontPil.castShadow = true;
  bedGroup.add(frontPil);
  house.add(bedGroup);

  // Sculpted limewash bedside table (rBox h=0.54 + 2*bevel 0.045 -> actual top surface is FF + 0.585m!)
  addContactShadow(house, -0.04, FF + 0.029, 0.15, 0.72, 0.72, 0.52);
  house.add(rBox(0.48, 0.54, 0.52, 0.045, mats.limewash, -0.04, FF + 0.27, 0.15, true, true, 3));
  const bedVase = makeVessel(0.070, 0.088, 0.038, 0.175, mats.ceramic);
  bedVase.position.set(0.08, FF + 0.585, 0.03);
  house.add(bedVase);
  for (let i = 0; i < 3; i++) {
    const spr = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.30), mats.oliveSprig);
    spr.position.set(0.08, FF + 0.835, 0.03);
    spr.rotation.set(0, i * 1.1, (i - 1) * 0.24);
    house.add(spr);
  }

  // Interactive Clothbound Hardcover Book beside the cot (click -> opens & reveals Tamil love line!)
  const makeBedBookCoverTex = () => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 680;
    const ctx = c.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, 512, 680);
    bg.addColorStop(0, '#5a282c');
    bg.addColorStop(0.55, '#471e22');
    bg.addColorStop(1, '#311316');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 680);
    ctx.strokeStyle = 'rgba(232, 200, 138, 0.78)';
    ctx.lineWidth = 6;
    ctx.strokeRect(30, 30, 452, 620);
    ctx.strokeStyle = 'rgba(232, 200, 138, 0.38)';
    ctx.lineWidth = 2;
    ctx.strokeRect(46, 46, 420, 588);
    ctx.fillStyle = '#f2d49a';
    ctx.textAlign = 'center';
    ctx.font = 'italic 54px Georgia, serif';
    ctx.fillText('For You', 256, 290);
    ctx.fillStyle = 'rgba(242, 212, 154, 0.85)';
    ctx.font = '600 28px "Nirmala UI", sans-serif';
    ctx.fillText('♥', 256, 355);
    ctx.font = '400 22px Georgia, serif';
    ctx.fillText('Click to read', 256, 428);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  };
  const makeBedBookPageTex = () => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 680;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f8f2e6';
    ctx.fillRect(0, 0, 512, 680);
    ctx.strokeStyle = 'rgba(182, 146, 92, 0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(32, 32, 448, 616);
    ctx.fillStyle = '#3b241d';
    ctx.textAlign = 'center';
    ctx.font = '600 38px "Nirmala UI", "Latha", sans-serif';
    ctx.fillText('நான் தினமும்', 256, 296);
    ctx.fillText('படிக்கின்ற', 256, 362);
    ctx.fillText('புத்தகம் நீ', 256, 428);
    ctx.fillStyle = '#b4874e';
    ctx.font = '400 26px Georgia, serif';
    ctx.fillText('♥', 256, 498);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  };
  const bedBookGroup = new THREE.Group();
  bedBookGroup.position.set(-0.07, FF + 0.585, 0.22); // flush on actual nightstand top (FF + 0.585m)!
  bedBookGroup.rotation.y = -0.25; // angled warmly toward bedroom doorway & cot
  const bkW = 0.19;
  const bkD = 0.24;
  const bkH = 0.032;
  const bkCoverMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#4b2024'), roughness: 0.72, metalness: 0.05 });
  const bkCoverTopMat = new THREE.MeshStandardMaterial({ map: makeBedBookCoverTex(), roughness: 0.65, metalness: 0.08 });
  const bkPageMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#f7f0e2'), roughness: 0.9 });
  const bkRightPageMat = new THREE.MeshStandardMaterial({ map: makeBedBookPageTex(), roughness: 0.88 });
  // Back hard cover + cream inner page block + Tamil text page
  bedBookGroup.add(rBox(bkW, 0.006, bkD, 0.002, bkCoverMat, 0, 0.003, 0, true, true, 1));
  bedBookGroup.add(rBox(bkW - 0.012, bkH - 0.006, bkD - 0.014, 0.002, bkPageMat, 0.004, 0.006 + (bkH - 0.006) / 2, 0, true, true, 1));
  const bkTextPage = new THREE.Mesh(new THREE.PlaneGeometry(bkW - 0.018, bkD - 0.020), bkRightPageMat);
  bkTextPage.rotation.x = -Math.PI / 2;
  bkTextPage.position.set(0.004, bkH + 0.001, 0);
  bedBookGroup.add(bkTextPage);
  // Subtle gold satin bookmark ribbon peeking out bottom edge
  const bkRibbon = rBox(0.014, 0.003, 0.045, 0.001, mats.brushedBronze, 0.03, 0.007, bkD / 2 + 0.016, false, false, 1);
  bedBookGroup.add(bkRibbon);
  // Hinged front cover pivoted on left spine (-bkW/2)
  const bedBookCoverPivot = new THREE.Group();
  bedBookCoverPivot.position.set(-bkW / 2, bkH + 0.002, 0);
  const frontCover = rBox(bkW, 0.006, bkD, 0.002, bkCoverMat, bkW / 2, 0.003, 0, true, true, 1);
  const frontCoverArt = new THREE.Mesh(new THREE.PlaneGeometry(bkW - 0.008, bkD - 0.008), bkCoverTopMat);
  frontCoverArt.rotation.x = -Math.PI / 2;
  frontCoverArt.position.set(bkW / 2, 0.0065, 0);
  bedBookCoverPivot.add(frontCover, frontCoverArt);
  bedBookGroup.add(bedBookCoverPivot);
  // Generous clickable raycast hitbox
  const bedBookHit = new THREE.Mesh(
    new THREE.BoxGeometry(bkW + 0.08, 0.14, bkD + 0.08),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  bedBookHit.position.set(0, 0.05, 0);
  bedBookHit.userData = { interact: 'bedBook' };
  bedBookGroup.add(bedBookHit);
  house.add(bedBookGroup);

  let bedBookOpen = false;
  let bedBookAngle = 0;
  function setBedBookOpen(open) {
    bedBookOpen = !!open;
  }
  function updateBedBook(dt) {
    const target = bedBookOpen ? 2.55 : 0; // flips wide open around spine when clicked!
    bedBookAngle += (target - bedBookAngle) * Math.min(1, dt * 8);
    bedBookCoverPivot.rotation.z = bedBookAngle;
  }

  // Twin delicate ceramic bedside pendant lamps + Romantic multi-layer Bedroom Lighting Rig!
  const bedroomLights = [];
  for (const pz of [-2.35, 0.15]) {
    const pCord = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 1.55, 8), mats.brushedBronze);
    pCord.position.set(-0.18, FC - 0.775, pz);
    house.add(pCord);
    const shadePts = [new THREE.Vector2(0.02, 0.05), new THREE.Vector2(0.09, 0.025), new THREE.Vector2(0.155, 0)];
    const shade = new THREE.Mesh(new THREE.LatheGeometry(shadePts, 28), mats.ceramic);
    shade.material = mats.ceramic.clone();
    shade.material.side = THREE.DoubleSide;
    shade.position.set(-0.18, FC - 1.58, pz);
    house.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 12), mats.paperLamp);
    bulb.position.set(-0.18, FC - 1.59, pz);
    house.add(bulb);
    const bLight = new THREE.PointLight(0xfff1e2, 0.75, 6.0, 1.8);
    bLight.position.set(-0.22, FC - 1.68, pz);
    house.add(bLight);
    const entry = { light: bLight, baseDay: 0.18, baseNight: 3.1 };
    warmLights.push(entry);
    bedroomLights.push(entry);
  }

  // Indirect warm LED cove light tucked behind the full-width oak headboard!
  house.add(box(0.025, 0.018, 4.28, bedLedWarmMat, 0.25, FF + 1.18, -1.15, false, false));
  const coveLight = new THREE.PointLight(0xfff0e0, 0.95, 6.5, 1.7);
  coveLight.position.set(-0.1, FF + 1.55, -1.15);
  house.add(coveLight);
  const coveEntry = { light: coveLight, baseDay: 0.22, baseNight: 2.8 };
  warmLights.push(coveEntry);
  bedroomLights.push(coveEntry);

  // Romantic Warm Serial / Fairy Bulbs draped across the ENTIRE upside portion of the cot & headboard wall!
  const fairyWireMat = new THREE.MeshStandardMaterial({ color: 0x3b2d22, roughness: 0.7, metalness: 0.35 });
  const fairySocketMat = new THREE.MeshStandardMaterial({ color: 0x6b4e34, roughness: 0.45, metalness: 0.7 });
  const fairyBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfffaf2,
    emissive: 0xfff1de,
    emissiveIntensity: 3.0,
    roughness: 0.18,
  });
  const bulbGeo = new THREE.SphereGeometry(0.022, 10, 8);
  const sockGeo = new THREE.CylinderGeometry(0.01, 0.013, 0.018, 8);

  const addFairyStrand = (pts, bulbCount) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.004, 6, false), fairyWireMat);
    house.add(wire);
    for (let i = 1; i < bulbCount; i++) {
      const p = curve.getPoint(i / bulbCount);
      const sock = new THREE.Mesh(sockGeo, fairySocketMat);
      sock.position.set(p.x, p.y - 0.012, p.z);
      house.add(sock);
      const bulb = new THREE.Mesh(bulbGeo, fairyBulbMat);
      bulb.position.set(p.x, p.y - 0.032, p.z);
      bulb.scale.set(0.9, 1.15, 0.9);
      house.add(bulb);
    }
  };

  // 3 graceful swooping catenary fairy garlands across the upper headboard wall behind the cot
  const fx = 0.21;
  addFairyStrand([
    new THREE.Vector3(fx, FF + 2.52, -3.28),
    new THREE.Vector3(fx - 0.03, FF + 2.14, -2.20),
    new THREE.Vector3(fx - 0.02, FF + 2.46, -1.15),
    new THREE.Vector3(fx - 0.03, FF + 2.14, -0.10),
    new THREE.Vector3(fx, FF + 2.52, 0.96),
  ], 18);
  addFairyStrand([
    new THREE.Vector3(fx + 0.01, FF + 2.12, -3.22),
    new THREE.Vector3(fx - 0.02, FF + 1.72, -2.18),
    new THREE.Vector3(fx - 0.01, FF + 2.02, -1.15),
    new THREE.Vector3(fx - 0.02, FF + 1.72, -0.12),
    new THREE.Vector3(fx + 0.01, FF + 2.12, 0.90),
  ], 16);
  addFairyStrand([
    new THREE.Vector3(fx + 0.01, FF + 1.66, -2.42),
    new THREE.Vector3(fx - 0.02, FF + 1.38, -1.15),
    new THREE.Vector3(fx + 0.01, FF + 1.66, 0.12),
  ], 12);

  // 4 delicate vertical curtain-drop serial strands framing left & right flanks of the cot
  for (const dz of [-3.12, -2.62, 0.34, 0.84]) {
    addFairyStrand([
      new THREE.Vector3(fx, FF + 2.54, dz),
      new THREE.Vector3(fx - 0.015, FF + 1.98, dz + 0.02),
      new THREE.Vector3(fx - 0.01, FF + 1.34, dz),
    ], 5);
  }

  // Two soft wide warm fairy-glow point lights illuminating the upper cot, pillows & sleeping couple!
  for (const fz of [-2.15, -0.15]) {
    const fLight = new THREE.PointLight(0xfff2e4, 0.78, 5.2, 1.8);
    fLight.position.set(-0.26, FF + 1.95, fz);
    house.add(fLight);
    const fEntry = { light: fLight, baseDay: 0.35, baseNight: 2.35 };
    warmLights.push(fEntry);
    bedroomLights.push(fEntry);
  }

  // ---- FOUR-PILLAR OAK CANOPY POSTS AROUND THE COT + CORNER GLOBE BULBS & PERIMETER FAIRY GARLANDS ----
  const postMinX = -2.02;
  const postMaxX = 0.18;
  const postMinZ = -2.14;
  const postMaxZ = -0.16;
  const postH = 2.34;
  const postTopY = FF + 0.028 + postH;
  const postCorners = [
    [postMinX, postMinZ],
    [postMaxX, postMinZ],
    [postMinX, postMaxZ],
    [postMaxX, postMaxZ],
  ];
  const globeBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfffcf6,
    emissive: 0xfff3e2,
    emissiveIntensity: 2.8,
    roughness: 0.16,
  });
  for (const [px, pz] of postCorners) {
    // Slender beveled white-oak pillar rising cleanly from floor corners beside the cot
    house.add(rBox(0.078, postH, 0.078, 0.012, mats.oakWood, px, FF + 0.028 + postH * 0.5, pz, true, true, 2));
    // Brushed-bronze plinth collar at base & sleek accent ring near top
    house.add(rBox(0.094, 0.09, 0.094, 0.008, mats.brushedBronze, px, FF + 0.073, pz, false, true, 1));
    house.add(rBox(0.088, 0.028, 0.088, 0.005, mats.brushedBronze, px, postTopY - 0.16, pz, false, false, 1));
    // Glowing warm corner pillar globe lantern bulb sitting cleanly atop each post!
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.044, 16), mats.brushedBronze);
    cup.position.set(px, postTopY + 0.022, pz);
    house.add(cup);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.064, 16, 14), globeBulbMat);
    globe.position.set(px, postTopY + 0.088, pz);
    house.add(globe);
  }
  // Slender horizontal white-oak canopy top rails joining all 4 pillars cleanly
  const railY = postTopY - 0.05;
  house.add(rBox(postMaxX - postMinX + 0.08, 0.056, 0.056, 0.008, mats.oakWood, (postMinX + postMaxX) / 2, railY, postMinZ, true, true, 1));
  house.add(rBox(postMaxX - postMinX + 0.08, 0.056, 0.056, 0.008, mats.oakWood, (postMinX + postMaxX) / 2, railY, postMaxZ, true, true, 1));
  house.add(rBox(0.056, 0.056, postMaxZ - postMinZ + 0.08, 0.008, mats.oakWood, postMinX, railY, (postMinZ + postMaxZ) / 2, true, true, 1));
  house.add(rBox(0.056, 0.056, postMaxZ - postMinZ + 0.08, 0.008, mats.oakWood, postMaxX, railY, (postMinZ + postMaxZ) / 2, true, true, 1));

  // Swooping serial fairy-bulb garlands draped softly between the 4 canopy pillars!
  addFairyStrand([
    new THREE.Vector3(postMinX, railY, postMinZ),
    new THREE.Vector3((postMinX + postMaxX) / 2, railY - 0.22, postMinZ),
    new THREE.Vector3(postMaxX, railY, postMinZ),
  ], 10);
  addFairyStrand([
    new THREE.Vector3(postMinX, railY, postMaxZ),
    new THREE.Vector3((postMinX + postMaxX) / 2, railY - 0.22, postMaxZ),
    new THREE.Vector3(postMaxX, railY, postMaxZ),
  ], 10);
  addFairyStrand([
    new THREE.Vector3(postMinX, railY, postMinZ),
    new THREE.Vector3(postMinX, railY - 0.20, (postMinZ + postMaxZ) / 2),
    new THREE.Vector3(postMinX, railY, postMaxZ),
  ], 9);
  addFairyStrand([
    new THREE.Vector3(postMaxX, railY, postMinZ),
    new THREE.Vector3(postMaxX, railY - 0.20, (postMinZ + postMaxZ) / 2),
    new THREE.Vector3(postMaxX, railY, postMaxZ),
  ], 9);

  // Soft warm canopy ambient glow over the sleeping couple & pillows
  const canopyGlow = new THREE.PointLight(0xfff3e5, 0.85, 5.5, 1.7);
  canopyGlow.position.set((postMinX + postMaxX) / 2, railY - 0.25, (postMinZ + postMaxZ) / 2);
  house.add(canopyGlow);
  const cpEntry = { light: canopyGlow, baseDay: 0.32, baseNight: 2.65 };
  warmLights.push(cpEntry);
  bedroomLights.push(cpEntry);

  // Soft romantic under-bed floating LED glow
  house.add(box(0.025, 0.018, 1.78, bedLedWarmMat, -1.98, FF + 0.04, -1.15, false, false));
  const underBedLight = new THREE.PointLight(0xfff0de, 0.38, 3.8, 2.0);
  underBedLight.position.set(-2.22, FF + 0.16, -1.15);
  house.add(underBedLight);
  const ubEntry = { light: underBedLight, baseDay: 0.08, baseNight: 1.5 };
  warmLights.push(ubEntry);
  bedroomLights.push(ubEntry);

  // Bedroom recessed architectural ceiling downlights + soft central ceiling wash
  for (const [bx, bz] of [[-4.8, -2.5], [-4.8, 0.9], [-1.8, 1.2], [-1.2, -2.8]]) {
    house.add(makeDownlight(bx, FC - 0.01, bz, mats));
  }
  const bedRoomFill = new THREE.PointLight(0xfff7ee, 0.65, 10.5, 1.5);
  bedRoomFill.position.set(-2.9, FC - 0.45, -1.1);
  house.add(bedRoomFill);
  const bfEntry = { light: bedRoomFill, baseDay: 0.2, baseNight: 2.2 };
  warmLights.push(bfEntry);
  bedroomLights.push(bfEntry);

  // Wardrobe subtle top accent strip
  house.add(box(1.96, 0.018, 0.022, bedLedWarmMat, -0.78, FC - 0.09, -3.45, false, false));

  // ------------------------------------------------------------------
  // 6B. RICH BEDROOM WALL ART, VANITY, MIRRORS, NIGHTSTAND #2, BOOKS, BASKET & CEILING PENDANT
  // ------------------------------------------------------------------
  // Helper: minimalist textured plaster/linen gallery art frame with painted abstract arch motif
  const makeBedroomArt = (w, h, style = 0) => {
    const c = document.createElement('canvas');
    c.width = 384;
    c.height = 480;
    const ctx = c.getContext('2d');
    ctx.fillStyle = style === 2 ? '#e5dcd0' : '#eee6d9';
    ctx.fillRect(0, 0, 384, 480);
    if (style === 0) {
      ctx.fillStyle = '#c4ae92';
      ctx.beginPath(); ctx.arc(192, 230, 118, Math.PI, 0); ctx.lineTo(310, 410); ctx.lineTo(74, 410); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f2e6d0';
      ctx.beginPath(); ctx.arc(192, 210, 48, 0, Math.PI * 2); ctx.fill();
    } else if (style === 1) {
      ctx.fillStyle = '#a9957c';
      ctx.beginPath(); ctx.ellipse(192, 240, 112, 145, 0.25, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#efe6d8'; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(90, 330); ctx.quadraticCurveTo(210, 210, 290, 120); ctx.stroke();
    } else {
      ctx.strokeStyle = '#6d7a5e'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(192, 410); ctx.quadraticCurveTo(175, 250, 210, 90); ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const y = 340 - i * 42;
        const side = i % 2 === 0 ? -1 : 1;
        ctx.fillStyle = i % 2 === 0 ? '#7c8b6d' : '#909e80';
        ctx.beginPath(); ctx.ellipse(192 + side * 48, y, 52, 18, side * -0.45, 0, Math.PI * 2); ctx.fill();
      }
    }
    const artTex = new THREE.CanvasTexture(c);
    artTex.colorSpace = THREE.SRGBColorSpace;
    const fg = new THREE.Group();
    fg.add(rBox(w + 0.14, h + 0.14, 0.045, 0.008, mats.oakWood, 0, 0, 0, true, true, 1));
    fg.add(rBox(w + 0.06, h + 0.06, 0.014, 0.004, mats.linenCream, 0, 0, 0.02, false, false, 1));
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.72 })
    );
    face.position.z = 0.029;
    fg.add(face);
    // Matching brushed-bronze staircase-style picture sconce + warm light wash
    const topY = (h + 0.14) / 2;
    const barW = Math.max(0.28, Math.min(0.52, w * 0.65));
    const glowW = Math.max(0.24, Math.min(0.46, w * 0.58));
    fg.add(rBox(0.052, 0.024, 0.16, 0.004, mats.brushedBronze, 0, topY + 0.08, 0.07, false, false, 1));
    const sBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, barW, 10), mats.brushedBronze);
    sBar.rotation.z = Math.PI / 2;
    sBar.position.set(0, topY + 0.08, 0.15);
    fg.add(sBar);
    fg.add(rBox(glowW, 0.011, 0.016, 0.002, bedLedWarmMat, 0, topY + 0.066, 0.15, false, false, 1));
    bedWashMeshes.push(addPictureLightWash(fg, w, h, topY, 0.036, 0.38));
    return fg;
  };

  // Helper: transparent curvy cursive quote overlay decal (auto-fits width so NO letter ever clips!)
  const makeCurvyQuoteTexture = (lines, cw = 1024, ch = 576, fontPx = 68, centerY = 0.50, lineStep = 74, fill = '#fffaf2', stroke = 'rgba(0, 0, 0, 0.50)', strokeW = 6, maxWidthRatio = 0.82) => {
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, cw, ch);

    const fontStack = '"Brush Script MT", "Segoe Script", "Lucida Handwriting", "Snell Roundhand", cursive';
    let fitPx = fontPx;
    const maxW = cw * maxWidthRatio;
    while (fitPx > 24) {
      ctx.font = `italic 700 ${fitPx}px ${fontStack}`;
      const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
      if (widest <= maxW) break;
      fitPx -= 2;
    }
    const effStep = lineStep * (fitPx / fontPx);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    const startY = ch * centerY - ((lines.length - 1) * effStep) / 2;
    lines.forEach((line, i) => {
      const ly = startY + i * effStep;
      if (stroke && strokeW > 0) {
        ctx.lineWidth = strokeW;
        ctx.strokeStyle = stroke;
        ctx.strokeText(line, cw / 2, ly);
      }
      ctx.fillStyle = fill;
      ctx.fillText(line, cw / 2, ly);
    });

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  };

  // 1. East Headboard Wall — Dark Matte Quote-Only Gallery Frame (high contrast, zero glare!)
  const muralGroup = new THREE.Group();
  muralGroup.position.set(0.28, FF + 1.96, -1.15);
  muralGroup.rotation.y = -Math.PI / 2;
  const muralW = 1.76;
  const muralH = 0.99;
  const mBar = 0.036;
  const mDepth = 0.044;
  const muralQuoteTex = makeCurvyQuoteTexture(
    ['what will i have when i lose you', 'what will i lose when i have you'],
    1280, 720, 62, 0.50, 108, '#fff0d4', 'rgba(0, 0, 0, 0.65)', 4, 0.78
  );
  // Deep matte charcoal-espresso gallery background so the bright curvy quote pops razor-sharp!
  const mBgCanvas = document.createElement('canvas');
  mBgCanvas.width = 1280;
  mBgCanvas.height = 720;
  {
    const bctx = mBgCanvas.getContext('2d');
    const bg = bctx.createRadialGradient(640, 360, 60, 640, 360, 840);
    bg.addColorStop(0.0, '#1e1916');
    bg.addColorStop(1.0, '#0e0c0b');
    bctx.fillStyle = bg;
    bctx.fillRect(0, 0, 1280, 720);
    // Subtle brushed-gold double hairline border inside the dark frame
    bctx.strokeStyle = 'rgba(204, 168, 114, 0.58)';
    bctx.lineWidth = 4;
    bctx.strokeRect(38, 38, 1204, 644);
    bctx.strokeStyle = 'rgba(204, 168, 114, 0.25)';
    bctx.lineWidth = 2;
    bctx.strokeRect(52, 52, 1176, 616);
    bctx.drawImage(muralQuoteTex.image, 0, 0);
  }
  const mPrintTex = new THREE.CanvasTexture(mBgCanvas);
  mPrintTex.colorSpace = THREE.SRGBColorSpace;
  mPrintTex.anisotropy = 8;
  const mFaceMat = new THREE.MeshStandardMaterial({
    map: mPrintTex,
    emissive: new THREE.Color('#fff1d6'),
    emissiveMap: muralQuoteTex,
    emissiveIntensity: 0.45, // razor-sharp legible curvy lettering even under soft bedroom light!
    roughness: 0.90,
    metalness: 0.0,
  });
  muralGroup.add(rBox(muralW + mBar * 0.6, muralH + mBar * 0.6, 0.016, 0.003, mats.oakWood, 0, 0, 0.008, true, true, 1));
  const mFZ = mDepth / 2;
  muralGroup.add(rBox(mBar, muralH + mBar * 2, mDepth, 0.005, mats.oakWood, -(muralW + mBar) / 2, 0, mFZ, true, true, 1));
  muralGroup.add(rBox(mBar, muralH + mBar * 2, mDepth, 0.005, mats.oakWood, (muralW + mBar) / 2, 0, mFZ, true, true, 1));
  muralGroup.add(rBox(muralW + 0.002, mBar, mDepth, 0.005, mats.oakWood, 0, (muralH + mBar) / 2, mFZ, true, true, 1));
  muralGroup.add(rBox(muralW + 0.002, mBar, mDepth, 0.005, mats.oakWood, 0, -(muralH + mBar) / 2, mFZ, true, true, 1));
  const muralFace = new THREE.Mesh(new THREE.PlaneGeometry(muralW, muralH), mFaceMat);
  muralFace.position.z = 0.022;
  muralGroup.add(muralFace);

  // Matching wide brushed-bronze staircase-style picture sconce + warm light wash
  const mTopY = muralH / 2 + mBar;
  muralGroup.add(rBox(0.055, 0.024, 0.16, 0.004, mats.brushedBronze, -0.34, mTopY + 0.08, 0.07, false, false, 1));
  muralGroup.add(rBox(0.055, 0.024, 0.16, 0.004, mats.brushedBronze, 0.34, mTopY + 0.08, 0.07, false, false, 1));
  const mBarMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.92, 12), mats.brushedBronze);
  mBarMesh.rotation.z = Math.PI / 2;
  mBarMesh.position.set(0, mTopY + 0.08, 0.15);
  muralGroup.add(mBarMesh);
  muralGroup.add(rBox(0.84, 0.012, 0.018, 0.002, bedLedWarmMat, 0, mTopY + 0.066, 0.15, false, false, 1));
  bedWashMeshes.push(addPictureLightWash(muralGroup, muralW, muralH, mTopY, 0.032, 0.12));
  house.add(muralGroup);

  // 2. Matching North Limewash Nightstand (actual top surface = FF + 0.585m!) + Books + Candle + Bedroom Cot A5 Frame
  addContactShadow(house, -0.04, FF + 0.029, -2.42, 0.72, 0.72, 0.5);
  house.add(rBox(0.48, 0.54, 0.52, 0.045, mats.limewash, -0.04, FF + 0.27, -2.42, true, true, 3));
  house.add(rBox(0.24, 0.032, 0.18, 0.006, mats.ceramicDark, 0.05, FF + 0.601, -2.50, true, true, 1));
  house.add(rBox(0.20, 0.026, 0.15, 0.006, mats.linenCream, 0.05, FF + 0.630, -2.50, true, true, 1));
  const bedCandle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.088, 16), mats.paperLamp);
  bedCandle.position.set(0.06, FF + 0.629, -2.28);
  house.add(bedCandle);
  // Matching A5 Oak Portrait Frame (bedroom cot.heic) standing right beside the cot!
  const cotA5 = makeA5OakFrame('./public/assets/bedroom/bedroom_cot_portrait.jpg', true, 0.12);
  cotA5.group.position.set(-0.11, FF + 0.585, -2.38);
  cotA5.group.rotation.y = -Math.PI / 2 + 0.14; // angled softly toward the doorway & room center!
  house.add(cotA5.group);
  if (cotA5.wash) bedWashMeshes.push(cotA5.wash);

  // 3. South Wall — Arched Full-Length Oak Leaning Floor Mirror (x=-1.55, z=2.62)
  const mirrorMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#eae8e4'),
    roughness: 0.04,
    metalness: 0.96,
    envMapIntensity: 1.5,
  });
  const floorMirror = new THREE.Group();
  floorMirror.position.set(-1.55, FF, 2.58);
  floorMirror.rotation.y = Math.PI;
  floorMirror.rotation.x = -0.08; // gently leaned against South limewash wall
  floorMirror.add(rBox(0.84, 1.88, 0.048, 0.02, mats.oakWood, 0, 0.94, 0, true, true, 2));
  const mGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 1.76), mirrorMat);
  mGlass.position.set(0, 0.94, 0.028);
  floorMirror.add(mGlass);
  house.add(floorMirror);

  // 4. South Wall — Floating Oak Vanity / Dresser Console + Backlit Round Mirror + Bouclé Pouf + Styling!
  house.add(rBox(1.56, 0.24, 0.38, 0.014, mats.oakWood, -3.75, FF + 0.68, 2.54, true, true, 2));
  for (const dx of [-4.12, -3.38]) {
    house.add(box(0.008, 0.21, 0.01, mats.ceramicDark, dx, FF + 0.68, 2.345, false, false));
  }
  // Backlit round vanity mirror above console
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.39, 0.44, 40), bedLedWarmMat);
  halo.rotation.y = Math.PI;
  halo.position.set(-3.75, FF + 1.48, 2.725);
  house.add(halo);
  const vMirrorFrame = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.022, 10, 40), mats.brushedBronze);
  vMirrorFrame.position.set(-3.75, FF + 1.48, 2.7);
  house.add(vMirrorFrame);
  const vMirrorFace = new THREE.Mesh(new THREE.CircleGeometry(0.39, 36), mirrorMat);
  vMirrorFace.rotation.y = Math.PI;
  vMirrorFace.position.set(-3.75, FF + 1.48, 2.704);
  house.add(vMirrorFace);
  // Subtle warm vanity light wash
  const vanityLight = new THREE.PointLight(0xfff3e6, 0.45, 4.2, 1.8);
  vanityLight.position.set(-3.75, FF + 1.45, 2.35);
  house.add(vanityLight);
  const vanEntry = { light: vanityLight, baseDay: 0.16, baseNight: 1.4 };
  warmLights.push(vanEntry);
  bedroomLights.push(vanEntry);

  // Vanity tabletop styling (tray, perfume bottles, tiny vase, small framed print)
  house.add(rBox(0.32, 0.018, 0.2, 0.006, mats.travertine, -4.18, FF + 0.81, 2.52, false, true, 1));
  const pf1 = makeVessel(0.024, 0.032, 0.014, 0.11, mats.ceramic);
  pf1.position.set(-4.24, FF + 0.82, 2.52);
  house.add(pf1);
  const pf2 = makeVessel(0.022, 0.028, 0.014, 0.085, mats.brushedBronze);
  pf2.position.set(-4.12, FF + 0.82, 2.5);
  house.add(pf2);
  const deskLampBase = makeVessel(0.055, 0.072, 0.028, 0.15, mats.ceramicDark);
  deskLampBase.position.set(-3.26, FF + 0.8, 2.54);
  house.add(deskLampBase);
  const deskShade = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.13, 0.14, 24), mats.paperLamp);
  deskShade.position.set(-3.26, FF + 1.0, 2.54);
  house.add(deskShade);
  // Tucked round oak & bouclé vanity stool/pouf
  const pouf = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.42, 24), mats.linenCream);
  pouf.position.set(-3.75, FF + 0.21, 2.02);
  pouf.castShadow = true;
  pouf.receiveShadow = true;
  house.add(pouf);
  addContactShadow(house, -3.75, FF + 0.012, 2.02, 0.6, 0.6, 0.48);

  // 5. South-West Wall (right side of dressing mirror) — Framed Minimalist Love Quote Print
  const swQuoteCanvas = document.createElement('canvas');
  swQuoteCanvas.width = 760;
  swQuoteCanvas.height = 980;
  {
    const qctx = swQuoteCanvas.getContext('2d');
    const bg = qctx.createRadialGradient(380, 490, 40, 380, 490, 620);
    bg.addColorStop(0.0, '#f1ebe2');
    bg.addColorStop(1.0, '#e3dbd0');
    qctx.fillStyle = bg;
    qctx.fillRect(0, 0, 760, 980);
    // Subtle minimalist double hairline border
    qctx.strokeStyle = 'rgba(120, 102, 82, 0.30)';
    qctx.lineWidth = 3;
    qctx.strokeRect(42, 42, 676, 896);

    const qLines = [
      "If I do things for you it's not for",
      "you to love me, it's so you know",
      "I love you.",
    ];
    let qPx = 44;
    const maxLineW = 610;
    while (qPx > 22) {
      qctx.font = `400 ${qPx}px "Century Gothic", "Avenir Next", "Segoe UI", sans-serif`;
      const widest = Math.max(...qLines.map((l) => qctx.measureText(l).width));
      if (widest <= maxLineW) break;
      qPx -= 1;
    }
    qctx.fillStyle = '#171412';
    qctx.textAlign = 'center';
    qctx.textBaseline = 'middle';
    const lh = qPx * 1.52;
    const sy = 490 - ((qLines.length - 1) * lh) / 2;
    qLines.forEach((line, i) => qctx.fillText(line, 380, sy + i * lh));
  }
  const swQuoteTex = new THREE.CanvasTexture(swQuoteCanvas);
  swQuoteTex.colorSpace = THREE.SRGBColorSpace;
  swQuoteTex.anisotropy = 8;

  const swArt = new THREE.Group();
  {
    const w = 0.68, h = 0.88;
    swArt.add(rBox(w + 0.14, h + 0.14, 0.045, 0.008, mats.oakWood, 0, 0, 0, true, true, 1));
    swArt.add(rBox(w + 0.06, h + 0.06, 0.014, 0.004, mats.linenCream, 0, 0, 0.02, false, false, 1));
    const qFace = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: swQuoteTex, roughness: 0.90, metalness: 0.0 })
    );
    qFace.position.z = 0.029;
    swArt.add(qFace);
    const topY = (h + 0.14) / 2;
    swArt.add(rBox(0.052, 0.024, 0.16, 0.004, mats.brushedBronze, 0, topY + 0.08, 0.07, false, false, 1));
    const sBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.44, 10), mats.brushedBronze);
    sBar.rotation.z = Math.PI / 2;
    sBar.position.set(0, topY + 0.08, 0.15);
    swArt.add(sBar);
    swArt.add(rBox(0.39, 0.011, 0.016, 0.002, bedLedWarmMat, 0, topY + 0.066, 0.15, false, false, 1));
    bedWashMeshes.push(addPictureLightWash(swArt, w, h, topY, 0.036, 0.14));
  }
  swArt.position.set(-5.45, FF + 1.72, 2.71);
  swArt.rotation.y = Math.PI;
  house.add(swArt);
  house.add(rBox(0.95, 0.036, 0.22, 0.008, mats.oakWood, -5.45, FF + 1.02, 2.61, true, true, 1));
  for (let i = 0; i < 6; i++) {
    const bh = 0.18 + (i % 3) * 0.04;
    const bm = i % 2 === 0 ? mats.linenCream : mats.ceramicDark;
    house.add(rBox(0.036, bh, 0.16, 0.005, bm, -5.78 + i * 0.045, FF + 1.04 + bh / 2, 2.6, false, true, 1));
  }
  const sPot = makeVessel(0.045, 0.056, 0.05, 0.1, mats.ceramic);
  sPot.position.set(-5.18, FF + 1.04, 2.6);
  house.add(sPot);
  const sLeaf = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), mats.oliveSprig);
  sLeaf.position.set(-5.18, FF + 1.24, 2.6);
  sLeaf.rotation.y = Math.PI;
  house.add(sLeaf);

  // 6. West Solid Wall beside Window — Full-bleed exact-ratio oak gallery frame for bedroom portrait
  //    (zero crop, zero stretch, zero matte gap — 4-bar solid oak frame hugs the portrait's exact aspect ratio!)
  const wArtGroup = new THREE.Group();
  wArtGroup.position.set(HOUSE.minX + 0.002, FF + 1.60, 1.82);
  wArtGroup.rotation.y = Math.PI / 2;
  const wMaxW = 0.78;
  const wMaxH = 1.22;
  const wFrameBar = 0.032;
  const wFrameDepth = 0.044;
  const wFaceMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#eae1d4'),
    roughness: 0.56,
    metalness: 0.0,
  });

  let wArtWash = null;
  const buildExactBedroomFrame = (imgW, imgH) => {
    if (wArtWash) {
      const idx = bedWashMeshes.indexOf(wArtWash);
      if (idx !== -1) bedWashMeshes.splice(idx, 1);
      wArtWash = null;
    }
    while (wArtGroup.children.length > 0) {
      const child = wArtGroup.children[0];
      wArtGroup.remove(child);
      if (child.geometry) child.geometry.dispose();
    }
    // Thin solid oak backing board behind the portrait
    wArtGroup.add(rBox(imgW + wFrameBar * 0.6, imgH + wFrameBar * 0.6, 0.016, 0.003, mats.oakWood, 0, 0, 0.008, true, true, 1));
    // 4-bar solid oak perimeter frame hugging the exact portrait dimensions (no non-uniform scaling!)
    const fZ = wFrameDepth / 2;
    wArtGroup.add(rBox(wFrameBar, imgH + wFrameBar * 2, wFrameDepth, 0.005, mats.oakWood, -(imgW + wFrameBar) / 2, 0, fZ, true, true, 1));
    wArtGroup.add(rBox(wFrameBar, imgH + wFrameBar * 2, wFrameDepth, 0.005, mats.oakWood, (imgW + wFrameBar) / 2, 0, fZ, true, true, 1));
    wArtGroup.add(rBox(imgW + 0.002, wFrameBar, wFrameDepth, 0.005, mats.oakWood, 0, (imgH + wFrameBar) / 2, fZ, true, true, 1));
    wArtGroup.add(rBox(imgW + 0.002, wFrameBar, wFrameDepth, 0.005, mats.oakWood, 0, -(imgH + wFrameBar) / 2, fZ, true, true, 1));
    // Full-bleed portrait plane edge-to-edge inside the oak frame (zero crop, zero stretch)
    const face = new THREE.Mesh(new THREE.PlaneGeometry(imgW, imgH), wFaceMat);
    face.position.z = 0.022;
    wArtGroup.add(face);
    // Matching brushed-bronze staircase-style picture sconce + warm light wash (zero shader-light cost!)
    const topY = imgH / 2 + wFrameBar;
    const barW = Math.max(0.26, Math.min(0.54, imgW * 0.68));
    const glowW = Math.max(0.22, Math.min(0.48, imgW * 0.6));
    wArtGroup.add(rBox(0.055, 0.024, 0.16, 0.004, mats.brushedBronze, 0, topY + 0.08, 0.07, false, false, 1));
    const sBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, barW, 10), mats.brushedBronze);
    sBar.rotation.z = Math.PI / 2;
    sBar.position.set(0, topY + 0.08, 0.15);
    wArtGroup.add(sBar);
    wArtGroup.add(rBox(glowW, 0.011, 0.016, 0.002, bedLedWarmMat, 0, topY + 0.066, 0.15, false, false, 1));
    wArtWash = addPictureLightWash(wArtGroup, imgW, imgH, topY, 0.028, 0.48);
    wArtWash.visible = bedroomSwitchOn;
    bedWashMeshes.push(wArtWash);
  };

  // Default frame proportions match the 9:16 portrait cleanly even before texture finishes loading
  buildExactBedroomFrame(wMaxH * (1920 / 3417), wMaxH);
  house.add(wArtGroup);

  new THREE.TextureLoader().load('./public/assets/bedroom/feature_portrait.jpg', (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const img = tex.image;
    if (img && img.width && img.height) {
      const ratio = img.width / img.height;
      const boxRatio = wMaxW / wMaxH;
      const imgW = ratio > boxRatio ? wMaxW : wMaxH * ratio;
      const imgH = ratio > boxRatio ? wMaxW / ratio : wMaxH;
      buildExactBedroomFrame(imgW, imgH);
    }
    wFaceMat.color.set('#ffffff');
    wFaceMat.map = tex;
    wFaceMat.needsUpdate = true;
  }, undefined, () => { });
  // 6B. West Center Solid Limewash Wall — Frameless wall drawing + quote painted BELOW it on the wall
  //     (zero frame, zero backing, exact 9:16 ratio, matching bronze picture sconce + warm light!)
  const winArtGroup = new THREE.Group();
  winArtGroup.position.set(HOUSE.minX + 0.004, FF + 1.56, -1.7);
  winArtGroup.rotation.y = Math.PI / 2;
  const waMaxW = 1.38;
  const waMaxH = 2.02; // leaves clean limewash plaster space below the drawing for the quote!
  const waFaceMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#232528'),
    roughness: 0.80,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  // Bold dark-espresso curvy quote painted directly on the white limewash wall BELOW the drawing
  const wallDrawingQuoteTex = makeCurvyQuoteTexture(
    ['Love to be Loved by you'],
    1024, 220, 62, 0.50, 80, '#14100d', 'rgba(20, 16, 13, 0.30)', 2, 0.84
  );
  const wallDrawingQuoteMat = new THREE.MeshBasicMaterial({
    map: wallDrawingQuoteTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

  let winArtWash = null;
  const buildWindowDrawingFrame = (imgW, imgH) => {
    if (winArtWash) {
      const idx = bedWashMeshes.indexOf(winArtWash);
      if (idx !== -1) bedWashMeshes.splice(idx, 1);
      winArtWash = null;
    }
    while (winArtGroup.children.length > 0) {
      const child = winArtGroup.children[0];
      winArtGroup.remove(child);
      if (child.geometry) child.geometry.dispose();
    }
    // Frameless wall drawing flat directly against the solid limewash plaster wall
    const face = new THREE.Mesh(new THREE.PlaneGeometry(imgW, imgH), waFaceMat);
    face.position.z = 0.0;
    winArtGroup.add(face);
    // Quote on the clean limewash wall BELOW the drawing (outside the drawing!)
    const quoteH = 0.28;
    const quoteW = Math.min(1.56, Math.max(1.22, imgW * 1.18));
    const quoteY = -imgH / 2 - 0.20;
    const quoteMesh = new THREE.Mesh(new THREE.PlaneGeometry(quoteW, quoteH), wallDrawingQuoteMat);
    quoteMesh.position.set(0, quoteY, 0.002);
    winArtGroup.add(quoteMesh);
    // Matching brushed-bronze staircase-style picture sconce mounted neatly above the drawing
    const topY = imgH / 2 + 0.04;
    const barW = Math.max(0.42, Math.min(0.76, imgW * 0.62));
    const glowW = Math.max(0.36, Math.min(0.68, imgW * 0.56));
    winArtGroup.add(rBox(0.055, 0.024, 0.16, 0.004, mats.brushedBronze, -barW * 0.28, topY + 0.08, 0.07, false, false, 1));
    winArtGroup.add(rBox(0.055, 0.024, 0.16, 0.004, mats.brushedBronze, barW * 0.28, topY + 0.08, 0.07, false, false, 1));
    const sBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, barW, 12), mats.brushedBronze);
    sBar.rotation.z = Math.PI / 2;
    sBar.position.set(0, topY + 0.08, 0.15);
    winArtGroup.add(sBar);
    winArtGroup.add(rBox(glowW, 0.011, 0.016, 0.002, bedLedWarmMat, 0, topY + 0.066, 0.15, false, false, 1));
    winArtWash = addPictureLightWash(winArtGroup, imgW, imgH, topY, 0.008, 0.10);
    winArtWash.visible = bedroomSwitchOn;
    bedWashMeshes.push(winArtWash);
  };

  buildWindowDrawingFrame(waMaxH * (1530 / 2720), waMaxH);
  house.add(winArtGroup);

  new THREE.TextureLoader().load('./public/assets/bedroom/window_drawing.jpg', (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const img = tex.image;
    if (img && img.width && img.height) {
      const ratio = img.width / img.height;
      const boxRatio = waMaxW / waMaxH;
      const imgW = ratio > boxRatio ? waMaxW : waMaxH * ratio;
      const imgH = ratio > boxRatio ? waMaxW / ratio : waMaxH;
      buildWindowDrawingFrame(imgW, imgH);
    }
    waFaceMat.color.set('#ffffff');
    waFaceMat.map = tex;
    waFaceMat.needsUpdate = true;
  }, undefined, () => { });

  const basket = makeVessel(0.18, 0.22, 0.2, 0.36, mats.rattan);
  basket.position.set(-5.88, FF, 2.24);
  house.add(basket);
  for (const [rx, rz, rr] of [[-5.93, 2.22, 0.22], [-5.83, 2.26, -0.18]]) {
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.38, 16), mats.linenCream);
    roll.position.set(rx, FF + 0.34, rz);
    roll.rotation.z = rr;
    house.add(roll);
  }

  // 7. North Wall beside Wardrobe — Minimalist Brass Pegs + Draped Cream Linen Robe
  for (let i = 0; i < 3; i++) {
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.075, 10), mats.brushedBronze);
    peg.rotation.x = Math.PI / 2;
    peg.position.set(-2.35 + i * 0.2, FF + 1.56, HOUSE.minZ + 0.16);
    house.add(peg);
  }
  const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.15, 0.72, 16), mats.linen);
  robe.position.set(-2.15, FF + 1.2, HOUSE.minZ + 0.21);
  robe.scale.set(1.0, 1.0, 0.45);
  house.add(robe);

  // 8. Round Travertine Side Table next to Woven Corner Chair
  const stCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.48, 28), mats.travertine);
  stCyl.position.set(-4.35, FF + 0.24, -3.45);
  stCyl.castShadow = true;
  stCyl.receiveShadow = true;
  house.add(stCyl);
  const teaCup = makeVessel(0.032, 0.04, 0.038, 0.075, mats.ceramic);
  teaCup.position.set(-4.38, FF + 0.48, -3.42);
  house.add(teaCup);
  house.add(rBox(0.2, 0.024, 0.15, 0.005, mats.linenCream, -4.27, FF + 0.492, -3.48, false, true, 1));

  // 9. Sculptural Fabric Drum Ceiling Pendant on ceiling-anchored pendulum pivot (L = 0.62 m)
  const bedPendLen = 0.62;
  const bedPendPivot = new THREE.Group();
  bedPendPivot.position.set(-2.85, FC, -1.15);
  const bedCord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, bedPendLen, 8), mats.brushedBronze);
  bedCord.position.set(0, -bedPendLen * 0.5, 0);
  bedPendPivot.add(bedCord);
  const bedDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.26, 36), mats.paperLamp);
  bedDrum.position.set(0, -bedPendLen, 0);
  bedPendPivot.add(bedDrum);
  house.add(bedPendPivot);
  swayPendants.push({
    pivot: bedPendPivot,
    mesh: bedDrum,
    baseX: -2.85,
    baseY: FC - bedPendLen,
    baseZ: -1.15,
    length: bedPendLen,
    phase: 1.9,
    amp: 0.008,
  });

  // Beveled oak bedroom bench with plush cream cushion + woven corner chair
  addContactShadow(house, -2.68, FF + 0.029, -1.15, 0.72, 1.55, 0.5);
  house.add(rBox(0.44, 0.068, 1.38, 0.016, mats.oakWood, -2.68, FF + 0.42, -1.15, true, true, 2));
  house.add(rBox(0.4, 0.055, 1.24, 0.02, mats.linenCream, -2.68, FF + 0.478, -1.15, true, true, 2));
  house.add(rBox(0.36, 0.39, 0.085, 0.012, mats.oakWood, -2.68, FF + 0.195, -1.62, true, true, 2));
  house.add(rBox(0.36, 0.39, 0.085, 0.012, mats.oakWood, -2.68, FF + 0.195, -0.68, true, true, 2));
  const bChair = makeWovenChair(mats);
  bChair.position.set(-5.05, FF, -3.05);
  bChair.rotation.y = Math.PI * 0.25;
  house.add(bChair);

  // ------------------------------------------------------------------
  // 7. SIMULATED GLOBAL ILLUMINATION (Diffused Sunlight Bounce & Cool Sky Fill!)
  // Gives real-world warm wood-floor bounce onto limewash ceilings + cool window shadow contrast
  // ------------------------------------------------------------------
  const giBounceLights = [
    // Warm oak-floor upward GI bounces
    { pos: [-3.4, 0.48, -2.5], color: 0xffd7a8, dist: 9.0, day: 1.55, night: 0.06, isBed: false },
    { pos: [3.2, 0.55, -2.2], color: 0xffdfba, dist: 8.5, day: 1.35, night: 0.05, isBed: false },
    { pos: [-3.2, FF + 0.55, -1.8], color: 0xfff5ea, dist: 8.5, day: 1.4, night: 0.05, isBed: true },
    // Cool diffused sky daylight fills right inside glass doors
    { pos: [-3.2, 2.2, -3.65], color: 0xd9e8f8, dist: 9.5, day: 1.25, night: 0.25, isBed: false },
    { pos: [3.2, 2.2, -3.65], color: 0xd9e8f8, dist: 9.0, day: 1.15, night: 0.22, isBed: false },
    { pos: [-5.8, FF + 2.1, -1.6], color: 0xd6e6f6, dist: 9.0, day: 1.2, night: 0.26, isBed: true },
  ];
  for (const gb of giBounceLights) {
    const l = new THREE.PointLight(gb.color, gb.day, gb.dist, 1.35);
    l.position.set(...gb.pos);
    house.add(l);
    const entry = { light: l, baseDay: gb.day, baseNight: gb.night };
    warmLights.push(entry);
    if (gb.isBed) bedroomLights.push(entry);
  }

  // Step 7: Soft feathered-alpha volumetric morning light fog / shafts near big windows (no harsh plane edges!)
  const shaftCanvas = document.createElement('canvas');
  shaftCanvas.width = 256;
  shaftCanvas.height = 512;
  {
    const sctx = shaftCanvas.getContext('2d');
    const g = sctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0.0, 'rgba(255,244,218,0.0)');
    g.addColorStop(0.18, 'rgba(255,244,218,0.75)');
    g.addColorStop(0.65, 'rgba(255,238,200,0.3)');
    g.addColorStop(1.0, 'rgba(255,238,200,0.0)');
    sctx.fillStyle = g;
    sctx.fillRect(0, 0, 256, 512);
    // Feather left & right sides softly so beams dissolve naturally into room air
    sctx.globalCompositeOperation = 'destination-in';
    const hx = sctx.createLinearGradient(0, 0, 256, 0);
    hx.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    hx.addColorStop(0.28, 'rgba(255,255,255,1.0)');
    hx.addColorStop(0.72, 'rgba(255,255,255,1.0)');
    hx.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    sctx.fillStyle = hx;
    sctx.fillRect(0, 0, 256, 512);
  }
  const shaftTex = new THREE.CanvasTexture(shaftCanvas);
  shaftTex.colorSpace = THREE.SRGBColorSpace;
  const winBeamMat = new THREE.MeshBasicMaterial({
    map: shaftTex,
    color: new THREE.Color('#fff2d4'),
    transparent: true,
    opacity: 0.085,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  sunShaftMats.push(winBeamMat);
  for (const sx of [-4.4, -2.35]) {
    const livShaft = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 5.4), winBeamMat);
    livShaft.position.set(sx, 1.65, -2.25);
    livShaft.rotation.x = -0.68;
    house.add(livShaft);
  }
  const kitShaft = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 5.2), winBeamMat);
  kitShaft.position.set(3.25, 1.75, -2.3);
  kitShaft.rotation.x = -0.66;
  house.add(kitShaft);
  const bedShaft = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 4.8), winBeamMat);
  bedShaft.position.set(-4.35, FF + 1.55, -1.65);
  bedShaft.rotation.y = Math.PI / 2;
  bedShaft.rotation.x = -0.62;
  house.add(bedShaft);

  // Subtle architectural corner ambient occlusion (AO) strips where walls meet ceilings & floors!
  const makeCornerAo = (w, h, d, x, y, z, opacity = 0.24) => {
    const aoMat = new THREE.MeshBasicMaterial({
      color: 0x1a140e,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), aoMat);
    m.position.set(x, y, z);
    house.add(m);
  };
  // Ceiling-wall seam shadows (inset cleanly 10mm off wall/ceiling faces — zero coplanar z-fighting!)
  makeCornerAo(0.06, 0.06, 10.1, HOUSE.minX + 0.045, GC - 0.075, 1.0, 0.14);
  makeCornerAo(0.06, 0.06, 10.1, HOUSE.maxX - 0.045, GC - 0.075, 1.0, 0.14);
  makeCornerAo(6.6, 0.06, 0.06, -3.1, FC - 0.048, HOUSE.minZ + 0.16, 0.14);
  makeCornerAo(6.6, 0.06, 0.06, -3.1, FC - 0.048, 2.68, 0.14);
  makeCornerAo(0.06, 0.06, 6.7, HOUSE.minX + 0.045, FC - 0.048, -0.7, 0.13);
  makeCornerAo(0.06, 0.06, 6.7, 0.25, FC - 0.048, -0.7, 0.13);
  // Subtle wall-floor contact grounding shadows
  makeCornerAo(0.1, 0.03, 10.1, HOUSE.maxX - 0.065, 0.022, 1.0, 0.13);
  makeCornerAo(0.1, 0.03, 6.7, 0.23, FF + 0.022, -0.7, 0.13);

  // ---- STAGE 2: BLENDER CYCLES BAKED GI & SOFT AO FLOOR LIGHTMAPS (zero real-time FPS cost!) ----
  const texLoader = new THREE.TextureLoader();
  const giBounceMats = [];
  const addGiFloor = (aoUrl, bounceUrl, cx, cz, y, w, d) => {
    const aoTex = texLoader.load(aoUrl);
    aoTex.colorSpace = THREE.SRGBColorSpace;
    const aoMat = new THREE.MeshBasicMaterial({
      map: aoTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const aoPlane = new THREE.Mesh(new THREE.PlaneGeometry(w, d), aoMat);
    aoPlane.rotation.x = -Math.PI / 2;
    aoPlane.position.set(cx, y + 0.005, cz);
    aoPlane.renderOrder = 2;
    house.add(aoPlane);

    const bTex = texLoader.load(bounceUrl);
    bTex.colorSpace = THREE.SRGBColorSpace;
    const bMat = new THREE.MeshBasicMaterial({
      map: bTex,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const bPlane = new THREE.Mesh(new THREE.PlaneGeometry(w, d), bMat);
    bPlane.rotation.x = -Math.PI / 2;
    bPlane.position.set(cx, y + 0.007, cz);
    bPlane.renderOrder = 3;
    house.add(bPlane);
    giBounceMats.push(bMat);
  };
  addGiFloor('./public/textures/gi/gi_ao_ground.png', './public/textures/gi/gi_bounce_ground.png', 0.0, 1.0, 0.0, 13.0, 10.4);
  addGiFloor('./public/textures/gi/gi_ao_firstfloor.png', './public/textures/gi/gi_bounce_firstfloor.png', -3.11, -0.7, FF, 6.78, 7.0);

  // Interactive companion dog's stitched terracotta-leather fetch ball on Living Room rug
  const ballCanvas = document.createElement('canvas');
  ballCanvas.width = 256;
  ballCanvas.height = 128;
  {
    const bctx = ballCanvas.getContext('2d');
    bctx.fillStyle = '#b9694b'; // warm terracotta leather
    bctx.fillRect(0, 0, 256, 128);
    // Subtle stitched cream athletic seam bands so rolling rotation is unmistakably clear!
    bctx.strokeStyle = '#efe6d5';
    bctx.lineWidth = 6;
    bctx.beginPath();
    bctx.moveTo(0, 64);
    bctx.lineTo(256, 64);
    bctx.stroke();
    bctx.lineWidth = 4;
    bctx.setLineDash([8, 6]);
    bctx.beginPath();
    bctx.arc(64, 64, 34, 0, Math.PI * 2);
    bctx.stroke();
    bctx.beginPath();
    bctx.arc(192, 64, 34, 0, Math.PI * 2);
    bctx.stroke();
  }
  const ballTex = new THREE.CanvasTexture(ballCanvas);
  ballTex.colorSpace = THREE.SRGBColorSpace;
  const ballMat = new THREE.MeshPhysicalMaterial({
    map: ballTex,
    roughness: 0.52,
    metalness: 0.02,
    clearcoat: 0.14,
    clearcoatRoughness: 0.42,
  });
  const dogBall = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 18), ballMat);
  dogBall.position.set(-4.85, 0.031 + 0.075, 1.05);
  dogBall.castShadow = true;
  dogBall.receiveShadow = true;
  dogBall.userData = { interact: 'ball' };
  house.add(dogBall);

  // ---- STAGE 3: AUTO-SWAP 4 BLENDER-SCULPTED HERO INTERIOR PROPS ----
  const propLoader = new GLTFLoader();
  const swapProp = (url, targetPos, rotY, hideObj, targetScale = 1, swayEntry = null) => {
    propLoader.load(url, (gltf) => {
      const m = gltf.scene;
      m.traverse((c) => {
        if (c.isMesh) {
          c.castShadow = !swayEntry;
          c.receiveShadow = true;
        }
      });
      m.scale.setScalar(targetScale);
      m.rotation.y = rotY;
      if (swayEntry && swayEntry.pivot) {
        // Mount inside ceiling-anchored pendulum pivot so cord + Blender shade swing together!
        m.position.set(0, -swayEntry.length, 0);
        swayEntry.pivot.add(m);
      } else {
        m.position.set(targetPos[0], targetPos[1], targetPos[2]);
        house.add(m);
      }
      if (hideObj) hideObj.visible = false;
      if (swayEntry) swayEntry.mesh = m;
    }, undefined, () => { });
  };
  swapProp('./public/models/akari_pendant.glb', [-3.7, GC - 0.92, -1.6], 0, akari, 1.0, swayPendants[0]);
  swapProp('./public/models/bedroom_pendant.glb', [-2.85, FC - 0.62, -1.15], 0, bedDrum, 1.0, swayPendants[1]);
  swapProp('./public/models/turntable.glb', [-6.08, 0.82, 0.12], Math.PI / 2, tt, 1.0);
  swapProp('./public/models/toaster.glb', [cabX - 0.12, 0.946, -2.38], -Math.PI / 2, toasterGroup, 1.0);

  // Ensure bedroom starts pitch-black with glowing radium switch, crescent moon & stars!
  setBedroomSwitchState(false);

  scene.add(house);
  return {
    house,
    warmLights,
    bedroomLights,
    bedroomBulbMats: [fairyBulbMat, globeBulbMat],
    swayingCrowns,
    sunShaftMats,
    giBounceMats,
    curtains,
    swayPendants,
    dogBall,
    placeholders: {
      sofa,
      bed: bedGroup,
      livingChair: lChair,
      bedroomChair: bChair,
      credenza: credenzaGroup,
      indoorTree: indoorTreeGroup,
      porchPlanters,
      stools,
      kitchenVase: kVase,
      bedVase,
      pot,
      pan,
      kettle: kettleGroup,
      espresso: esp,
      fruitBowl: fruitGroup,
    },
    interactables: [fDoorPanel, ...frontLock.hitMeshes, bDoorPanel, ...bedroomLock.hitMeshes, dogBall, bedBookHit, ...switchHitBoxes],
    updateElectronics,
    updateFrontDoor,
    toggleFrontDoor,
    isFrontDoorOpen: () => frontDoorOpen,
    setFrontDoorOpen(open) {
      if (frontDoorOpen !== !!open && onDoorLatch) onDoorLatch(!!open);
      frontDoorOpen = !!open;
    },
    updateBedroomDoor,
    updateBedroomSwitch,
    updateBedBook,
    setBedBookOpen,
    setBedroomSwitchState,
    setBedroomFlicker,
    toggleBedroomDoor,
    nudgeBedroomDoor(dv) {
      if (bedroomDoorOpen) bedroomDoorVel += dv;
    },
    setBedroomDoorOpen(open) {
      if (bedroomDoorOpen !== !!open && onDoorLatch) onDoorLatch(!!open);
      bedroomDoorOpen = !!open;
    },
    setOnDoorLatch(fn) {
      onDoorLatch = fn;
    },
    isBedroomDoorOpen: () => bedroomDoorOpen,
    setTvMode(mode) {
      tvMode = mode;
      tvLastDraw = -1; // redraw immediately on mode switch!
    },
    getTvMode: () => tvMode,
  };
}
