import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { rBox, addContactShadow } from './geometry.js';

// ============================================================================
// East Collector Wing:
//   - Garage Hallway (Vestibule)  : x [6.5 .. 14.5], z [1.4 .. 4.0]
//   - 2-Vehicle Collector Garage  : x [6.5 .. 14.5], z [4.0 .. 10.2] (ceil 3.45m)
//     • Hyundai i20 (2024 facelift)   (West bay, x=9.0,  z=7.2, w/ hood footprints!)
//     • Bajaj Pulsar NS200 (USD fork) (East bay, x=12.6, z=7.2)
// ============================================================================

function makeWallSignTexture(title, subtitle, dark = true) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = dark ? '#1d1b18' : '#efe9df';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#b99b6b';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 492, 140);
  ctx.fillStyle = dark ? '#efe7da' : '#26221d';
  ctx.font = '600 42px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 82);
  ctx.fillStyle = '#b99b6b';
  ctx.font = '400 18px sans-serif';
  ctx.fillText(subtitle, 256, 122);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeBlueprintTexture() {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 360;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#152238';
  ctx.fillRect(0, 0, 640, 360);
  ctx.strokeStyle = 'rgba(130, 178, 225, 0.16)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 640; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 360); ctx.stroke(); }
  for (let y = 0; y <= 360; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(640, y); ctx.stroke(); }
  ctx.strokeStyle = '#d9ebff';
  ctx.lineWidth = 3;
  // Crisp hatchback silhouette wireframe
  ctx.beginPath();
  ctx.moveTo(96, 232);
  ctx.lineTo(132, 232);
  ctx.arc(178, 232, 46, Math.PI, 0);
  ctx.lineTo(426, 232);
  ctx.arc(472, 232, 46, Math.PI, 0);
  ctx.lineTo(548, 232);
  ctx.lineTo(548, 190);
  ctx.lineTo(492, 134);
  ctx.lineTo(290, 126);
  ctx.lineTo(196, 176);
  ctx.lineTo(106, 196);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = '#b9d6f2';
  ctx.font = '600 18px monospace';
  ctx.fillText('HYUNDAI i20  •  3995 × 1775 × 1505 mm', 34, 42);
  ctx.fillText('BAJAJ PULSAR NS200  •  2017 × 804 × 1075 mm', 34, 330);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// High-res transparent dusty/chalky pair of human footprints for the Hyundai i20 hood
function makeHumanFootprintsTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);

  const drawFoot = (cx, cy, flip = 1, rot = 0) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.scale(flip, 1);

    // Subtle soft dusty/chalky print color that reads clearly on glossy Fiery Red clearcoat paint
    const fillSoft = (x, y, rx, ry, a, alpha = 0.72) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      const g = ctx.createRadialGradient(0, 0, Math.min(rx, ry) * 0.15, 0, 0, Math.max(rx, ry));
      g.addColorStop(0, `rgba(244, 236, 224, ${alpha})`);
      g.addColorStop(0.7, `rgba(224, 210, 192, ${alpha * 0.78})`);
      g.addColorStop(1, 'rgba(210, 195, 175, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    // Heel
    fillSoft(0, 108, 30, 38, -0.04, 0.76);
    // Lateral midfoot bridge (curved arch on medial/right side)
    fillSoft(-12, 46, 24, 48, -0.14, 0.62);
    // Ball of foot
    fillSoft(2, -18, 42, 34, 0.08, 0.78);
    // 5 individual toes (big toe inner/right, pinky outer/left)
    fillSoft(27, -76, 15, 22, 0.12, 0.80);   // Big toe
    fillSoft(6, -84, 10.5, 16, 0.05, 0.74);  // 2nd toe
    fillSoft(-12, -79, 9.5, 14, -0.04, 0.70);// 3rd toe
    fillSoft(-27, -69, 8.5, 12.5, -0.12, 0.66);// 4th toe
    fillSoft(-39, -54, 7.5, 10.5, -0.22, 0.60);// Pinky toe

    ctx.restore();
  };

  // Natural pair of bare human footprints (slightly staggered as if someone stood on the hood!)
  drawFoot(176, 286, -1, -0.14); // Left foot
  drawFoot(332, 232, 1, 0.12);   // Right foot

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Soft radial glow sprite texture for automotive headlight flares & taillight halos
function makeGlowTexture(innerRgb, midRgb, outerRgb, rx = 1, ry = 1) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  ctx.save();
  ctx.translate(128, 128);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 118);
  g.addColorStop(0.0, `rgba(${innerRgb}, 1.0)`);
  g.addColorStop(0.22, `rgba(${midRgb}, 0.72)`);
  g.addColorStop(0.55, `rgba(${outerRgb}, 0.24)`);
  g.addColorStop(1.0, `rgba(${outerRgb}, 0.0)`);
  ctx.fillStyle = g;
  ctx.fillRect(-128, -128, 256, 256);
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Smooth feathered vertical fade texture for volumetric headlight beam cones
function makeBeamConeTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, 'rgba(240, 248, 255, 0.42)');
  g.addColorStop(0.25, 'rgba(232, 244, 255, 0.22)');
  g.addColorStop(0.75, 'rgba(220, 238, 255, 0.08)');
  g.addColorStop(1.0, 'rgba(210, 232, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// High-res Indian HSRP license plate texture ("TN 64 DV 2244")
function makeLicensePlateTexture(plateText = 'TN 64 DV 2244') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 112;
  const ctx = c.getContext('2d');

  // Crisp metallic white HSRP plate background
  ctx.fillStyle = '#f5f5f0';
  ctx.fillRect(0, 0, 512, 112);

  // Subtle dark outer border frame
  ctx.strokeStyle = '#1b1d20';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 506, 106);

  // Official blue IND strip on the left
  ctx.fillStyle = '#0e4aa3';
  ctx.fillRect(6, 6, 46, 100);
  // Subtle hologram circle
  ctx.strokeStyle = '#c8d6ea';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(29, 34, 11, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#e2ecf8';
  ctx.beginPath();
  ctx.arc(29, 34, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('IND', 29, 76);

  // Small silver snap-lock rivet dots
  ctx.fillStyle = '#b4b8bd';
  for (const [rx, ry] of [[68, 22], [492, 22]]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bold embossed registration lettering
  ctx.fillStyle = '#101214';
  ctx.font = '800 50px "Arial Narrow", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(plateText, 282, 58);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Elegant curved cursive vinyl decal ("Dhivuuu") for the rear windshield
function makeWindshieldNameTexture(name = 'Dhivuuu') {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 224;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 768, 224);

  ctx.font = 'italic 600 124px "Brush Script MT", "Segoe Script", "Lucida Handwriting", "Snell Roundhand", cursive';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Soft dark vinyl halo for crisp legibility against dark glass reflections
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.lineJoin = 'round';
  ctx.strokeText(name, 384, 102);

  // Crisp glossy pearl-white lettering
  ctx.fillStyle = '#ffffff';
  ctx.fillText(name, 384, 102);

  // Graceful tapered cursive flourish curve beneath the name
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(192, 166);
  ctx.quadraticCurveTo(384, 198, 576, 158);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function buildMuseumAndGarage(scene, mats, warmLights, maxAniso = 4) {
  const wing = new THREE.Group();

  // ---- Shared Refined Materials ----
  const hallwayWallMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#eae4da'),
    roughness: 0.9,
    metalness: 0.0,
  });
  const garageFloorMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#25282c'), // collector dark-slate epoxy concrete
    roughness: 0.28,
    metalness: 0.06,
    clearcoat: 0.42,
    clearcoatRoughness: 0.26,
  });
  const garageWallMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#34383d'), // moody architectural concrete charcoal
    roughness: 0.82,
    metalness: 0.05,
  });
  const stripeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#d2b484') });
  const toolRedMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#9c1f20'),
    roughness: 0.26,
    metalness: 0.45,
    clearcoat: 0.85,
  });
  const helmetBlueMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#0c4da2'),
    roughness: 0.16,
    metalness: 0.55,
    clearcoat: 1.0,
  });

  // =========================================================================
  // 1. GARAGE HALLWAY (VESTIBULE): x [6.5..14.5], z [1.4..4.0], ceil 3.20m
  // =========================================================================
  const vestCeil = 3.2;
  const vestFloor = rBox(8.2, 0.12, 2.7, 0.005, mats.patio, 10.5, -0.06, 2.7, false, true, 1);
  wing.add(vestFloor);
  // Subtle brass floor divider strips marking entry from House -> Garage Hallway -> Garage
  wing.add(rBox(0.04, 0.008, 2.1, 0.002, mats.brushedBronze, 6.56, 0.004, 2.85, false, false, 1));
  wing.add(rBox(4.0, 0.008, 0.04, 0.002, mats.brushedBronze, 10.5, 0.004, 3.96, false, false, 1));

  // Connector ceiling + soft linear architectural LED strip
  wing.add(rBox(8.2, 0.22, 2.8, 0.01, hallwayWallMat, 10.5, vestCeil + 0.11, 2.7, true, true, 1));
  wing.add(rBox(5.6, 0.03, 0.14, 0.005, mats.ledWarm, 10.5, vestCeil - 0.01, 2.7, false, false, 1));
  // Connector North solid wall closing off z = 1.4
  wing.add(rBox(8.2, vestCeil, 0.24, 0.01, hallwayWallMat, 10.5, vestCeil / 2, 1.4, true, true, 1));
  // Connector East solid wall closing off x = 14.5
  wing.add(rBox(0.24, vestCeil, 2.8, 0.01, hallwayWallMat, 14.62, vestCeil / 2, 2.7, true, true, 1));

  // Brass wayfinding plaque on East wall of vestibule
  const signGar = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 0.36),
    new THREE.MeshStandardMaterial({ map: makeWallSignTexture('GARAGE →', 'i20  •  PULSAR NS200'), roughness: 0.42 })
  );
  signGar.rotation.y = -Math.PI / 2;
  signGar.position.set(14.48, 1.92, 2.7);
  wing.add(signGar);

  // =========================================================================
  // 2. COLLECTOR 2-VEHICLE GARAGE: x [6.5..14.5], z [4.0..10.2], ceil 3.45m
  // =========================================================================
  const gCeil = 3.45;
  wing.add(rBox(8.2, 0.12, 6.4, 0.005, garageFloorMat, 10.5, -0.06, 7.1, false, true, 1));
  // Concrete exterior driveway apron south of garage door
  wing.add(rBox(8.4, 0.12, 3.8, 0.01, mats.patio, 10.5, -0.1, 12.1, false, true, 1));

  // Ceiling slab + collector studio linear warm LED bays
  wing.add(rBox(8.3, 0.22, 6.4, 0.01, garageWallMat, 10.5, gCeil + 0.11, 7.1, true, true, 1));
  for (const lx of [9.0, 12.55]) {
    for (const lz of [5.4, 7.15, 8.9]) {
      wing.add(rBox(1.85, 0.032, 0.09, 0.005, mats.ledWarm, lx, gCeil - 0.018, lz, false, false, 1));
    }
    wing.add(rBox(0.09, 0.032, 3.58, 0.005, mats.ledWarm, lx - 0.92, gCeil - 0.018, 7.15, false, false, 1));
    wing.add(rBox(0.09, 0.032, 3.58, 0.005, mats.ledWarm, lx + 0.92, gCeil - 0.018, 7.15, false, false, 1));
  }

  // Garage perimeter walls (North z=4.0 glass display wall + portal x[8.8..12.2], East x=14.5, West x=6.5, South z=10.2 garage door)
  wing.add(rBox(0.24, gCeil, 6.3, 0.01, garageWallMat, 14.62, gCeil / 2, 7.1, true, true, 1)); // East
  wing.add(rBox(0.12, gCeil, 6.3, 0.01, garageWallMat, 6.80, gCeil / 2, 7.1, true, true, 1));  // West liner (clear of House East wall x=6.74)
  // North glass viewing partition between Gallery Vestibule & Garage (open doorway x ∈ [9.3, 11.7])
  wing.add(rBox(2.8, 0.18, 0.14, 0.01, mats.blackSteel, 7.9, 0.09, 4.0, true, true, 1));
  wing.add(rBox(2.8, 0.18, 0.14, 0.01, mats.blackSteel, 13.1, 0.09, 4.0, true, true, 1));
  wing.add(rBox(2.8, gCeil - 0.18, 0.04, 0.005, mats.glass, 7.9, 0.18 + (gCeil - 0.18) / 2, 4.0, false, false, 1));
  wing.add(rBox(2.8, gCeil - 0.18, 0.04, 0.005, mats.glass, 13.1, 0.18 + (gCeil - 0.18) / 2, 4.0, false, false, 1));
  wing.add(rBox(0.08, gCeil, 0.14, 0.008, mats.blackSteel, 9.3, gCeil / 2, 4.0, true, true, 1));
  wing.add(rBox(0.08, gCeil, 0.14, 0.008, mats.blackSteel, 11.7, gCeil / 2, 4.0, true, true, 1));
  wing.add(rBox(8.2, 0.22, 0.16, 0.008, mats.blackSteel, 10.5, gCeil - 0.11, 4.0, true, true, 1));
  // South wall with wide sleek frosted-glass sectional collector garage door (x ∈ [7.3, 13.7], height 2.55m)
  wing.add(rBox(0.95, gCeil, 0.24, 0.01, garageWallMat, 6.9, gCeil / 2, 10.22, true, true, 1));
  wing.add(rBox(0.95, gCeil, 0.24, 0.01, garageWallMat, 14.1, gCeil / 2, 10.22, true, true, 1));
  wing.add(rBox(6.4, gCeil - 2.55, 0.24, 0.01, garageWallMat, 10.5, 2.55 + (gCeil - 2.55) / 2, 10.22, true, true, 1));
  for (let i = 0; i < 4; i++) {
    const py = 0.34 + i * 0.62;
    wing.add(rBox(6.32, 0.56, 0.06, 0.008, mats.blackSteel, 10.5, py, 10.22, true, true, 1));
    for (const gx of [8.2, 9.75, 11.25, 12.8]) {
      wing.add(rBox(1.36, 0.42, 0.02, 0.004, mats.glass, gx, py, 10.22, false, false, 1));
    }
  }

  // Acoustic vertical walnut-slat feature wall on Garage East side
  for (let z = 4.35; z <= 9.85; z += 0.16) {
    wing.add(rBox(0.032, gCeil - 0.2, 0.075, 0.006, mats.oakWoodDark, 14.48, gCeil / 2, z, false, true, 1));
  }

  // Brass bay parking outlines around Hyundai i20 (West bay) & Bajaj Pulsar NS200 (East bay)
  const addBayOutline = (cx, cz, bw, bd) => {
    wing.add(rBox(bw, 0.006, 0.035, 0.001, stripeMat, cx, 0.004, cz - bd / 2, false, false, 1));
    wing.add(rBox(bw, 0.006, 0.035, 0.001, stripeMat, cx, 0.004, cz + bd / 2, false, false, 1));
    wing.add(rBox(0.035, 0.006, bd, 0.001, stripeMat, cx - bw / 2, 0.004, cz, false, false, 1));
    wing.add(rBox(0.035, 0.006, bd, 0.001, stripeMat, cx + bw / 2, 0.004, cz, false, false, 1));
  };
  addBayOutline(9.0, 7.2, 2.5, 4.75);
  addBayOutline(12.6, 7.2, 1.85, 3.05);

  // Rolling fiery-red mechanic tool cabinet along East slat wall
  wing.add(rBox(0.56, 0.94, 1.38, 0.015, toolRedMat, 14.12, 0.47, 5.25, true, true, 1));
  for (let i = 0; i < 4; i++) {
    wing.add(rBox(0.02, 0.024, 1.18, 0.004, mats.brushedBronze, 13.83, 0.24 + i * 0.19, 5.25, false, false, 1));
  }
  wing.add(rBox(0.58, 0.04, 1.42, 0.008, mats.oakWood, 14.12, 0.96, 5.25, true, true, 1));

  // Wall-mounted helmet rack + 2 glossy racing helmets (above tool cabinet)
  wing.add(rBox(0.32, 0.035, 1.05, 0.008, mats.blackSteel, 14.3, 1.56, 5.25, true, true, 1));
  for (const [hz, hm] of [[4.95, toolRedMat], [5.55, helmetBlueMat]]) {
    const hShell = new THREE.Mesh(new THREE.SphereGeometry(0.145, 20, 16), hm);
    hShell.scale.set(1.0, 0.92, 1.14);
    hShell.position.set(14.26, 1.71, hz);
    wing.add(hShell);
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.146, 18, 12, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.28, Math.PI * 0.3), mats.blackSteel);
    visor.position.set(14.26, 1.71, hz);
    visor.rotation.y = Math.PI;
    wing.add(visor);
  }

  // Automotive engineering blueprint framed on Garage West wall (clear of liner x=6.86)
  const bpFrame = new THREE.Group();
  bpFrame.position.set(6.89, 1.76, 7.2);
  bpFrame.rotation.y = Math.PI / 2;
  bpFrame.add(rBox(1.88, 1.12, 0.045, 0.008, mats.blackSteel, 0, 0, 0, true, true, 1));
  const bpFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.74, 0.98),
    new THREE.MeshStandardMaterial({ map: makeBlueprintTexture(), roughness: 0.45 })
  );
  bpFace.position.z = 0.026;
  bpFrame.add(bpFace);
  wing.add(bpFrame);

  // Overhead vehicle bay contact shadows & showroom gallery lights (2 lights total for fast FPS!)
  addContactShadow(wing, 9.0, 0.007, 7.2, 2.25, 4.35, 0.72);
  addContactShadow(wing, 12.6, 0.007, 7.2, 1.15, 2.45, 0.62);

  // Lean showroom lighting: 1 centered high-output collector light illuminates BOTH i20 & NS200 cleanly!
  const gLight1 = new THREE.PointLight(0xfff4e6, 2.9, 17, 1.3);
  gLight1.position.set(10.65, gCeil - 0.35, 7.2);
  wing.add(gLight1);
  warmLights.push({ light: gLight1, baseDay: 2.4, baseNight: 3.8 });

  // Load Blender-sculpted Hero Vehicles: Hyundai i20 & Bajaj Pulsar NS200
  const loader = new GLTFLoader();
  loader.load('./public/models/hyundai_i20.glb', (gltf) => {
    const car = gltf.scene;
    car.position.set(9.0, 0.0, 7.2);
    car.rotation.y = 0.0; // faces South (+Z) straight toward frosted glass garage door!
    const SHADOW_MATS = new Set(['PaintRed', 'PaintRoofBlack', 'TireRubber', 'AlloyDark']);
    car.traverse((c) => {
      if (c.isMesh) {
        const m = c.material;
        const mname = m ? m.name : '';
        // Only outer body & wheels cast shadows -> drops ~75K shadow-map triangles per frame!
        c.castShadow = SHADOW_MATS.has(mname);
        c.receiveShadow = mname === 'PaintRed' || mname === 'PaintRoofBlack' || mname === 'MatteBlack' || mname === 'TireRubber';
        if (!m) return;
        // Turn ON Hyundai i20 headlights (cool-white LED projectors & DRLs) and vivid ruby-red Z-taillights!
        if (mname === 'HeadlightLED') {
          m.color = new THREE.Color('#ffffff');
          m.emissive = new THREE.Color('#eaf4ff');
          m.emissiveIntensity = 4.2;
          m.needsUpdate = true;
        } else if (mname === 'TailLED') {
          m.color = new THREE.Color('#7a0505');
          m.emissive = new THREE.Color('#ff1210');
          m.emissiveIntensity = 4.4;
          m.opacity = 0.94;
          m.roughness = 0.06;
          m.needsUpdate = true;
        } else if (mname === 'GlassClear') {
          m.opacity = 0.14;
          m.roughness = 0.03;
          m.needsUpdate = true;
        }
      }
    });
    wing.add(car);
    car.updateMatrixWorld(true);

    // ---- Active Headlight & Taillight Optical Rig (glow halos, beams, door splash & floor pools) ----
    const whiteGlowTex = makeGlowTexture('255,255,255', '224,242,255', '175,214,255');
    const redGlowTex = makeGlowTexture('255,95,82', '255,22,16', '180,0,0');
    const beamTex = makeBeamConeTexture();

    const makeHalo = (tex, x, y, z, sx, sy, opacity) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }));
      sp.position.set(x, y, z);
      sp.scale.set(sx, sy, 1);
      car.add(sp);
      return sp;
    };

    // Front projector headlights + lower fog lamps + volumetric low beams hitting garage door (local z ≈ 2.99)
    const beamLen = 1.24;
    const beamGeo = new THREE.CylinderGeometry(0.06, 0.44, beamLen, 20, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      map: beamTex,
      color: 0xe6f2ff,
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (const side of [-1, 1]) {
      // Main LED projector halo
      makeHalo(whiteGlowTex, side * 0.65, 0.64, 1.77, 0.62, 0.44, 0.78);
      // Lower bumper fog lamp halo
      makeHalo(whiteGlowTex, side * 0.72, 0.35, 1.77, 0.34, 0.24, 0.56);

      // Soft volumetric low-beam cone angled slightly downward (-9°) toward garage door
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.rotation.x = -Math.PI / 2 + 0.16;
      beam.position.set(side * 0.65, 0.54, 1.77 + beamLen / 2);
      car.add(beam);

      // Headlight beam splash on the frosted glass sectional garage door (world z ≈ 10.15)
      const doorSpot = new THREE.Mesh(
        new THREE.PlaneGeometry(1.05, 0.78),
        new THREE.MeshBasicMaterial({
          map: whiteGlowTex,
          transparent: true,
          opacity: 0.52,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      doorSpot.rotation.y = Math.PI;
      doorSpot.position.set(side * 0.66, 0.46, 2.95);
      car.add(doorSpot);
    }

    // Rear Z-taillight halos + center connected LED bar + roof spoiler high-mount stop lamp
    for (const side of [-1, 1]) {
      makeHalo(redGlowTex, side * 0.62, 0.89, -1.97, 0.68, 0.32, 0.72);
    }
    makeHalo(redGlowTex, 0.0, 0.905, -1.97, 0.96, 0.16, 0.48);
    makeHalo(redGlowTex, 0.0, 1.33, -1.60, 0.42, 0.11, 0.48);

    // Front white & rear ruby floor light pools on the dark slate garage epoxy
    const frontPool = new THREE.Mesh(
      new THREE.PlaneGeometry(2.55, 1.2),
      new THREE.MeshBasicMaterial({
        map: whiteGlowTex,
        transparent: true,
        opacity: 0.46,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    frontPool.rotation.x = -Math.PI / 2;
    frontPool.position.set(0, 0.012, 2.38);
    car.add(frontPool);

    const rearPool = new THREE.Mesh(
      new THREE.PlaneGeometry(2.35, 1.45),
      new THREE.MeshBasicMaterial({
        map: redGlowTex,
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    rearPool.rotation.x = -Math.PI / 2;
    rearPool.position.set(0, 0.012, -2.38);
    car.add(rearPool);

    // ---- Custom Number Plates ("TN 64 DV 2244") & Rear Windshield Name Decal ("Dhivuuu") ----
    const plateTex = makeLicensePlateTexture('TN 64 DV 2244');
    const plateMat = new THREE.MeshStandardMaterial({
      map: plateTex,
      roughness: 0.30,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    // Front HSRP plate (+Z) — flush on exact GLB plate face
    const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.516, 0.106), plateMat);
    frontPlate.position.set(0.0, 0.456, 2.0375);
    car.add(frontPlate);

    // Rear HSRP plate (-Z) — tilted to match measured bumper slope normal (0, 0.299, -0.954)
    const rearPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.516, 0.106), plateMat);
    const rpPos = new THREE.Vector3(0.0, 0.467, -2.012);
    const rpNorm = new THREE.Vector3(0.0, 0.299, -0.954).normalize();
    rearPlate.position.copy(rpPos).addScaledVector(rpNorm, 0.008);
    rearPlate.lookAt(rearPlate.position.clone().add(rpNorm));
    car.add(rearPlate);

    // Rear windshield cursive vinyl decal ("Dhivuuu") — aligned flush above rear wiper on sloped glass
    const nameTex = makeWindshieldNameTexture('Dhivuuu');
    const nameMat = new THREE.MeshStandardMaterial({
      map: nameTex,
      transparent: true,
      emissive: new THREE.Color('#f4f6fa'),
      emissiveMap: nameTex,
      emissiveIntensity: 0.38, // stays softly crisp & legible in Night collector garage!
      roughness: 0.22,
      metalness: 0.05,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    const rearDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.20), nameMat);
    const rdPos = new THREE.Vector3(0.0, 1.20, -1.7249);
    const rdNorm = new THREE.Vector3(0.0, 0.794, -0.608).normalize();
    rearDecal.position.copy(rdPos).addScaledVector(rdNorm, 0.010);
    rearDecal.lookAt(rearDecal.position.clone().add(rdNorm));
    car.add(rearDecal);

    // Raycast straight down onto the sculpted Hyundai i20 hood to seat the human footprint decal flush!
    const rc = new THREE.Raycaster(
      new THREE.Vector3(9.0, 2.2, 7.2 + 1.42),
      new THREE.Vector3(0, -1, 0)
    );
    const hits = rc.intersectObject(car, true);
    const hoodY = hits.length > 0 ? hits[0].point.y + 0.008 : 0.875;
    const fpGeo = new THREE.PlaneGeometry(0.58, 0.58);
    const fpMat = new THREE.MeshStandardMaterial({
      map: makeHumanFootprintsTexture(),
      transparent: true,
      roughness: 0.78,
      metalness: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const footprints = new THREE.Mesh(fpGeo, fpMat);
    footprints.position.set(9.0, hoodY, 7.2 + 1.42);
    // Align precisely to the real hood surface normal (fallback to measured 12.4° hood slope)
    if (hits.length > 0 && hits[0].face) {
      const worldN = hits[0].face.normal.clone().transformDirection(hits[0].object.matrixWorld).normalize();
      if (worldN.y < 0) worldN.negate();
      footprints.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), worldN);
    } else {
      footprints.rotation.x = -Math.PI / 2 + 0.215;
    }
    wing.add(footprints);
  }, undefined, (err) => console.warn('hyundai_i20.glb load issue:', err));

  loader.load('./public/models/pulsar_ns200.glb', (gltf) => {
    const bike = gltf.scene;
    bike.position.set(12.6, 0.0, 7.2);
    bike.rotation.y = -0.24; // slight showroom display angle toward glass gallery entry!
    bike.rotation.z = -0.06; // subtle parked lean on side kickstand
    bike.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    wing.add(bike);
  }, undefined, (err) => console.warn('pulsar_ns200.glb load issue:', err));

  scene.add(wing);
  return { wing };
}
