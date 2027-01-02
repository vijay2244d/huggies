import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { rBox, addContactShadow, addPictureLightWash } from './geometry.js';

// ============================================================================
// East Collector Wing (Expanded Grand Gallery!):
//   - Gallery Connector Vestibule : x [6.5 .. 14.5], z [1.4 .. 4.0]
//   - Grand Fine-Art Image Museum : x [6.5 .. 18.5], z [-6.2 .. 1.4] (ceil 4.40m, 14 exhibits, ~980 sq ft!)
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

function makeCuratedExhibitTexture(styleIdx) {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 800;
  const ctx = c.getContext('2d');

  if (styleIdx === 0) {
    // Golden Horizon Study
    const g = ctx.createLinearGradient(0, 0, 0, 800);
    g.addColorStop(0, '#304258');
    g.addColorStop(0.52, '#c88d60');
    g.addColorStop(0.68, '#f0d6ad');
    g.addColorStop(1, '#262b33');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 640, 800);
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.arc(320, 460, 74, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1d2229';
    ctx.fillRect(0, 535, 640, 265);
  } else if (styleIdx === 1) {
    // Brutalist Travertine Arches
    ctx.fillStyle = '#e7dfd3';
    ctx.fillRect(0, 0, 640, 800);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i === 1 ? '#504237' : i === 0 ? '#a48f77' : '#85705a';
      const w = 135;
      const x = 78 + i * 175;
      ctx.beginPath();
      ctx.arc(x + w / 2, 340, w / 2, Math.PI, 0);
      ctx.lineTo(x + w, 720);
      ctx.lineTo(x, 720);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#d4c8b5';
    ctx.fillRect(0, 700, 640, 100);
  } else if (styleIdx === 2) {
    // Terracotta Sun & Shadow
    ctx.fillStyle = '#f2e9dc';
    ctx.fillRect(0, 0, 640, 800);
    ctx.fillStyle = '#b85c3e';
    ctx.beginPath();
    ctx.arc(285, 320, 165, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#252220';
    ctx.fillRect(190, 420, 320, 260);
    ctx.fillStyle = '#d9b589';
    ctx.fillRect(120, 560, 220, 140);
  } else if (styleIdx === 3) {
    // Twilight Colonnade
    const g = ctx.createLinearGradient(0, 0, 640, 800);
    g.addColorStop(0, '#1f2b3a');
    g.addColorStop(0.6, '#485a6f');
    g.addColorStop(1, '#c9a684');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 640, 800);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = `rgba(22, 26, 32, ${0.42 + i * 0.08})`;
      ctx.fillRect(55 + i * 96, 120, 42, 620);
    }
  } else if (styleIdx === 4) {
    // Sage Botanical Form
    ctx.fillStyle = '#ece6dc';
    ctx.fillRect(0, 0, 640, 800);
    ctx.strokeStyle = '#3e4f39';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(310, 720);
    ctx.quadraticCurveTo(260, 420, 365, 110);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const y = 630 - i * 64;
      const side = i % 2 === 0 ? -1 : 1;
      ctx.fillStyle = i % 2 === 0 ? '#556c4b' : '#7a8f6b';
      ctx.beginPath();
      ctx.ellipse(320 + side * 78, y, 88, 28, side * -0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (styleIdx === 5) {
    // Midnight Indigo Monolith
    ctx.fillStyle = '#182130';
    ctx.fillRect(0, 0, 640, 800);
    ctx.fillStyle = '#d8c3a5';
    ctx.beginPath();
    ctx.arc(320, 220, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2d3b52';
    ctx.fillRect(140, 340, 360, 380);
    ctx.fillStyle = '#c4a676';
    ctx.fillRect(140, 520, 360, 8);
  } else if (styleIdx === 6) {
    // Coastal Mist Horizon
    const g = ctx.createLinearGradient(0, 0, 0, 800);
    g.addColorStop(0, '#c8d2d8');
    g.addColorStop(0.48, '#e8e4dc');
    g.addColorStop(0.55, '#8c9aa3');
    g.addColorStop(1, '#394650');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 640, 800);
    ctx.fillStyle = 'rgba(255,250,242,0.55)';
    ctx.fillRect(0, 380, 640, 48);
  } else {
    // Warm Chiaroscuro Vessel
    const g = ctx.createRadialGradient(340, 300, 40, 320, 400, 480);
    g.addColorStop(0, '#46372d');
    g.addColorStop(1, '#120f0d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 640, 800);
    ctx.fillStyle = '#d8c6ae';
    ctx.beginPath();
    ctx.ellipse(320, 460, 128, 175, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c0a98e';
    ctx.fillRect(275, 225, 90, 82);
  }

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

export function buildMuseumAndGarage(scene, mats, warmLights, maxAniso = 4) {
  const wing = new THREE.Group();

  // ---- Shared Refined Materials ----
  const museumWallMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#eae4da'),
    roughness: 0.9,
    metalness: 0.0,
  });
  const museumFloorMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#2c2824'), // honed dark terrazzo-espresso museum stone
    roughness: 0.34,
    metalness: 0.04,
    clearcoat: 0.25,
    clearcoatRoughness: 0.32,
  });
  const museumSkylightMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fffaf0'),
    emissive: new THREE.Color('#fff3dc'),
    emissiveIntensity: 0.92,
    roughness: 0.2,
  });
  const museumFrameMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1f1c19'), // gallery ebony frame
    roughness: 0.42,
    metalness: 0.08,
  });
  const velvetRopeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#6f1d24'), // museum burgundy velvet
    roughness: 0.85,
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
  // 1. GALLERY CONNECTOR VESTIBULE: x [6.5..14.5], z [1.4..4.0], ceil 3.20m
  // =========================================================================
  const vestCeil = 3.2;
  const vestFloor = rBox(8.2, 0.12, 2.7, 0.005, mats.patio, 10.5, -0.06, 2.7, false, true, 1);
  wing.add(vestFloor);
  // Subtle brass floor divider strips marking entry from House -> Museum -> Garage
  wing.add(rBox(0.04, 0.008, 2.1, 0.002, mats.brushedBronze, 6.56, 0.004, 2.85, false, false, 1));
  wing.add(rBox(4.0, 0.008, 0.04, 0.002, mats.brushedBronze, 10.5, 0.004, 1.44, false, false, 1));
  wing.add(rBox(4.0, 0.008, 0.04, 0.002, mats.brushedBronze, 10.5, 0.004, 3.96, false, false, 1));

  // Connector ceiling + soft linear architectural LED strip
  wing.add(rBox(8.2, 0.22, 2.8, 0.01, museumWallMat, 10.5, vestCeil + 0.11, 2.7, true, true, 1));
  wing.add(rBox(5.6, 0.03, 0.14, 0.005, mats.ledWarm, 10.5, vestCeil - 0.01, 2.7, false, false, 1));
  // Connector East solid wall closing off x = 14.5
  wing.add(rBox(0.24, vestCeil, 2.8, 0.01, museumWallMat, 14.62, vestCeil / 2, 2.7, true, true, 1));

  // Brass wayfinding plaques on East wall of vestibule
  const signMus = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 0.36),
    new THREE.MeshStandardMaterial({ map: makeWallSignTexture('← GALLERY', 'FINE ART EXHIBITION'), roughness: 0.42 })
  );
  signMus.rotation.y = -Math.PI / 2;
  signMus.position.set(14.48, 1.92, 2.05);
  wing.add(signMus);
  const signGar = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 0.36),
    new THREE.MeshStandardMaterial({ map: makeWallSignTexture('GARAGE →', 'i20  •  PULSAR NS200'), roughness: 0.42 })
  );
  signGar.rotation.y = -Math.PI / 2;
  signGar.position.set(14.48, 1.92, 3.35);
  wing.add(signGar);

  // =========================================================================
  // 2. GRAND EXPANDED FINE-ART IMAGE MUSEUM: x [6.5..18.5], z [-6.2..1.4], ceil 4.40m (~980 sq ft!)
  // =========================================================================
  const mCeil = 4.4;
  wing.add(rBox(12.2, 0.12, 7.8, 0.005, museumFloorMat, 12.5, -0.06, -2.4, false, true, 1));
  // Tall coffered gallery ceiling with DOUBLE glowing frosted skylight lightwells
  wing.add(rBox(12.4, 0.24, 8.0, 0.01, museumWallMat, 12.5, mCeil + 0.12, -2.4, true, true, 1));
  for (const sx of [10.0, 15.0]) {
    wing.add(rBox(4.1, 0.09, 3.6, 0.01, mats.blackSteel, sx, mCeil - 0.045, -2.4, false, false, 1));
    wing.add(rBox(3.82, 0.04, 3.32, 0.005, museumSkylightMat, sx, mCeil - 0.06, -2.4, false, false, 1));
  }

  // Museum perimeter walls (North z=-6.2, East x=18.5, West x=6.80 liner, South z=1.4 w/ 3.4m grand portal x[8.8..12.2])
  wing.add(rBox(12.3, mCeil, 0.24, 0.01, museumWallMat, 12.5, mCeil / 2, -6.22, true, true, 1)); // North
  wing.add(rBox(0.24, mCeil, 7.8, 0.01, museumWallMat, 18.52, mCeil / 2, -2.4, true, true, 1));  // East
  wing.add(rBox(0.12, mCeil, 7.8, 0.01, museumWallMat, 6.80, mCeil / 2, -2.4, true, true, 1));   // West liner (clear of House East wall x=6.74)
  // South divider wall with grand centered museum portal x ∈ [8.8, 12.2] (3.4m wide!)
  wing.add(rBox(2.2, mCeil, 0.24, 0.01, museumWallMat, 7.7, mCeil / 2, 1.4, true, true, 1));
  wing.add(rBox(6.4, mCeil, 0.24, 0.01, museumWallMat, 15.4, mCeil / 2, 1.4, true, true, 1));
  wing.add(rBox(3.4, mCeil - 3.1, 0.24, 0.01, museumWallMat, 10.5, 3.1 + (mCeil - 3.1) / 2, 1.4, true, true, 1));
  wing.add(rBox(0.08, 3.1, 0.28, 0.008, mats.blackSteel, 8.8, 1.55, 1.4, true, true, 1));
  wing.add(rBox(0.08, 3.1, 0.28, 0.008, mats.blackSteel, 12.2, 1.55, 1.4, true, true, 1));
  wing.add(rBox(3.48, 0.08, 0.28, 0.008, mats.blackSteel, 10.5, 3.1, 1.4, true, true, 1));

  // Museum overhead black track-lighting rails + angled cylindrical track spotlights
  for (const [rx, rz, rw, rd] of [
    [12.5, -5.0, 10.4, 0.05],
    [12.5, 0.2, 10.4, 0.05],
    [7.85, -2.4, 0.05, 6.2],
    [17.15, -2.4, 0.05, 6.2],
  ]) {
    wing.add(rBox(rw, 0.04, rd, 0.005, mats.blackSteel, rx, mCeil - 0.14, rz, false, false, 1));
  }
  const addTrackSpot = (sx, sz, aimX, aimZ) => {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.16, 12), mats.blackSteel);
    can.position.set(sx, mCeil - 0.22, sz);
    can.lookAt(aimX, 1.95, aimZ);
    can.rotateX(Math.PI / 2);
    wing.add(can);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.036, 12), mats.ledWarm);
    lens.position.set(sx, mCeil - 0.27, sz);
    lens.lookAt(aimX, 1.95, aimZ);
    wing.add(lens);
  };

  // TWO sculptural travertine museum viewing benches along the central gallery axis
  for (const bx of [10.4, 14.6]) {
    addContactShadow(wing, bx, 0.006, -2.4, 3.0, 1.25, 0.56);
    wing.add(rBox(2.45, 0.11, 0.72, 0.015, mats.travertine, bx, 0.44, -2.4, true, true, 2));
    wing.add(rBox(2.28, 0.055, 0.62, 0.02, mats.oakWoodDark, bx, 0.52, -2.4, true, true, 2));
    wing.add(rBox(0.24, 0.42, 0.6, 0.012, mats.travertine, bx - 0.92, 0.21, -2.4, true, true, 1));
    wing.add(rBox(0.24, 0.42, 0.6, 0.012, mats.travertine, bx + 0.92, 0.21, -2.4, true, true, 1));
  }

  // Two corner travertine sculpture pedestals (ceramic amphora + minimalist stone monolith)
  wing.add(rBox(0.56, 1.05, 0.56, 0.01, mats.travertine, 17.65, 0.525, -5.35, true, true, 1));
  const amphora = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0.08, 0),
    new THREE.Vector2(0.18, 0.16),
    new THREE.Vector2(0.20, 0.34),
    new THREE.Vector2(0.09, 0.52),
    new THREE.Vector2(0.11, 0.62),
  ], 24), mats.ceramic);
  amphora.position.set(17.65, 1.05, -5.35);
  amphora.castShadow = true;
  wing.add(amphora);

  wing.add(rBox(0.56, 1.0, 0.56, 0.01, mats.travertine, 17.65, 0.5, 0.65, true, true, 1));
  const bust = new THREE.Mesh(new THREE.TorusKnotGeometry(0.14, 0.048, 40, 10), mats.brushedBronze);
  bust.position.set(17.65, 1.32, 0.65);
  bust.castShadow = true;
  wing.add(bust);

  // Extended brass stanchions & burgundy velvet barrier rope along the 5-frame North hero wall
  const stanXs = [7.6, 10.05, 12.5, 14.95, 17.4];
  for (const sx of stanXs) {
    wing.add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.025, 18), mats.brushedBronze)
      .translateX(sx).translateY(0.012).translateZ(-5.15));
    wing.add(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.86, 12), mats.brushedBronze)
      .translateX(sx).translateY(0.44).translateZ(-5.15));
    wing.add(new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), mats.brushedBronze)
      .translateX(sx).translateY(0.88).translateZ(-5.15));
  }
  for (let i = 0; i < stanXs.length - 1; i++) {
    const x0 = stanXs[i], x1 = stanXs[i + 1];
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(x0, 0.81, -5.15),
      new THREE.Vector3((x0 + x1) / 2, 0.64, -5.15),
      new THREE.Vector3(x1, 0.81, -5.15)
    );
    wing.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.018, 8, false), velvetRopeMat));
  }

  // 14 Museum-Framed Exhibit Works (auto-loads optional files from public/assets/museum/!)
  const museumExhibitSlots = [
    // North hero wall (5 monumental exhibits)
    { x: 8.15,  y: 2.08, z: -6.04, rotY: 0, w: 1.24, h: 1.56, title: 'I. GOLDEN HORIZON' },
    { x: 10.3,  y: 2.08, z: -6.04, rotY: 0, w: 1.28, h: 1.62, title: 'II. TRAVERTINE ARCHES' },
    { x: 12.5,  y: 2.14, z: -6.04, rotY: 0, w: 1.54, h: 1.92, title: 'III. CENTERPIECE MONOLITH' },
    { x: 14.7,  y: 2.08, z: -6.04, rotY: 0, w: 1.28, h: 1.62, title: 'IV. TERRACOTTA STUDY' },
    { x: 16.85, y: 2.08, z: -6.04, rotY: 0, w: 1.24, h: 1.56, title: 'V. TWILIGHT COLONNADE' },
    // East wall (3 tall exhibits)
    { x: 18.34, y: 2.04, z: -4.5, rotY: -Math.PI / 2, w: 1.18, h: 1.5, title: 'VI. SAGE BOTANICAL' },
    { x: 18.34, y: 2.04, z: -2.4, rotY: -Math.PI / 2, w: 1.24, h: 1.56, title: 'VII. INDIGO STUDY' },
    { x: 18.34, y: 2.04, z: -0.3, rotY: -Math.PI / 2, w: 1.18, h: 1.5, title: 'VIII. COASTAL MIST' },
    // West wall (3 exhibits — flush on liner x=6.86)
    { x: 6.89, y: 2.04, z: -4.5, rotY: Math.PI / 2, w: 1.18, h: 1.5, title: 'IX. CHIAROSCURO' },
    { x: 6.89, y: 2.04, z: -2.4, rotY: Math.PI / 2, w: 1.24, h: 1.56, title: 'X. SILENT PAVILION' },
    { x: 6.89, y: 2.04, z: -0.3, rotY: Math.PI / 2, w: 1.18, h: 1.5, title: 'XI. WARM LIMESTONE' },
    // South flank walls (3 feature exhibits)
    { x: 7.75,  y: 1.98, z: 1.24, rotY: Math.PI, w: 1.04, h: 1.3, title: 'XII. DUSK REFLECTION' },
    { x: 13.75, y: 1.98, z: 1.24, rotY: Math.PI, w: 1.18, h: 1.48, title: 'XIII. COURTYARD LIGHT' },
    { x: 16.45, y: 1.98, z: 1.24, rotY: Math.PI, w: 1.18, h: 1.48, title: 'XIV. SERENE ARCHIVE' },
  ];

  const exhibitHolders = [];
  museumExhibitSlots.forEach((slot, idx) => {
    const g = new THREE.Group();
    g.position.set(slot.x, slot.y, slot.z);
    g.rotation.y = slot.rotY;

    const baseFrameW = slot.w + 0.22;
    const baseFrameH = slot.h + 0.22;
    const frame = rBox(baseFrameW, baseFrameH, 0.055, 0.008, museumFrameMat, 0, 0, 0, true, true, 1);
    const matte = rBox(slot.w + 0.1, slot.h + 0.1, 0.018, 0.004, mats.linenCream, 0, 0, 0.024, false, false, 1);
    const faceMat = new THREE.MeshStandardMaterial({
      map: makeCuratedExhibitTexture(idx % 8),
      roughness: 0.62,
      metalness: 0.0,
    });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(slot.w, slot.h), faceMat);
    face.position.z = 0.036;

    const sconceArm = rBox(0.05, 0.022, 0.16, 0.004, mats.brushedBronze, 0, baseFrameH / 2 + 0.08, 0.06, false, false, 1);
    const sconceBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, Math.min(0.66, slot.w * 0.56), 10), mats.brushedBronze);
    sconceBar.rotation.z = Math.PI / 2;
    sconceBar.position.set(0, baseFrameH / 2 + 0.08, 0.14);
    const sconceGlow = rBox(Math.min(0.6, slot.w * 0.5), 0.012, 0.016, 0.002, mats.ledWarm, 0, baseFrameH / 2 + 0.066, 0.14, false, false, 1);
    const washBaseW = Math.max(0.42, slot.w * 1.08);
    const washBaseH = Math.max(0.42, slot.h * 0.92);
    const lightWash = addPictureLightWash(g, slot.w, slot.h, baseFrameH / 2, 0.042, 0.36);
    const plaque = rBox(0.18, 0.09, 0.01, 0.002, mats.brushedBronze, baseFrameW / 2 + 0.16, -baseFrameH / 2 + 0.25, 0.008, false, false, 1);

    g.add(frame, matte, face, sconceArm, sconceBar, sconceGlow, plaque);
    wing.add(g);

    const spotOffX = slot.rotY === 0 ? slot.x : (slot.rotY < 0 ? 17.15 : slot.rotY > 3 ? slot.x : 7.85);
    const spotOffZ = slot.rotY === 0 ? -5.0 : (slot.rotY > 3 ? 0.2 : slot.z);
    addTrackSpot(spotOffX, spotOffZ, slot.x, slot.z);

    exhibitHolders.push({ slot, face, matte, frame, faceMat, sconceArm, sconceBar, sconceGlow, lightWash, washBaseW, washBaseH, plaque, baseFrameW, baseFrameH });
  });

  // Auto-load optional images from /api/museum (public/assets/museum/) — ZERO crop, exact frame fit!
  const texLoader = new THREE.TextureLoader();
  fetch('/api/museum').then((r) => (r.ok ? r.json() : { images: [] })).then(({ images }) => {
    if (!Array.isArray(images) || images.length === 0) return;
    images.slice(0, exhibitHolders.length).forEach((url, i) => {
      texLoader.load(url, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, maxAniso);
        const h = exhibitHolders[i];
        const img = tex.image;
        if (img && img.width && img.height) {
          const ratio = img.width / img.height;
          const slotRatio = h.slot.w / h.slot.h;
          const iw = ratio > slotRatio ? h.slot.w : h.slot.h * ratio;
          const ih = ratio > slotRatio ? h.slot.w / ratio : h.slot.h;
          const mW = iw + 0.1;
          const mH = ih + 0.1;
          const fW = iw + 0.22;
          const fH = ih + 0.22;
          h.face.scale.set(iw / h.slot.w, ih / h.slot.h, 1);
          h.matte.scale.set(mW / (h.slot.w + 0.1), mH / (h.slot.h + 0.1), 1);
          h.frame.scale.set(fW / h.baseFrameW, fH / h.baseFrameH, 1);
          h.sconceArm.position.y = fH / 2 + 0.08;
          h.sconceBar.position.y = fH / 2 + 0.08;
          h.sconceGlow.position.y = fH / 2 + 0.066;
          const tWashW = Math.max(0.42, iw * 1.08);
          const tWashH = Math.max(0.42, ih * 0.92);
          h.lightWash.scale.set(tWashW / h.washBaseW, tWashH / h.washBaseH, 1);
          h.lightWash.position.y = fH / 2 + 0.055 - tWashH / 2;
          h.plaque.position.set(fW / 2 + 0.16, -fH / 2 + 0.25, 0.008);
        }
        h.faceMat.map = tex;
        h.faceMat.needsUpdate = true;
      });
    });
  }).catch(() => { });

  // Lean shader-friendly lighting: 1 bright warm gallery light covers the expanded museum (keeps laptop GPU fast!)
  const musLight1 = new THREE.PointLight(0xfff1dc, 2.4, 20, 1.35);
  musLight1.position.set(12.5, mCeil - 0.55, -2.5);
  wing.add(musLight1);
  warmLights.push({ light: musLight1, baseDay: 2.0, baseNight: 3.4 });

  // =========================================================================
  // 3. COLLECTOR 2-VEHICLE GARAGE: x [6.5..14.5], z [4.0..10.2], ceil 3.45m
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
  loader.load('/models/hyundai_i20.glb', (gltf) => {
    const car = gltf.scene;
    car.position.set(9.0, 0.0, 7.2);
    car.rotation.y = 0.0; // faces South (+Z) straight toward frosted glass garage door!
    car.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
        const m = c.material;
        if (!m) return;
        // Turn ON Hyundai i20 headlights (cool-white LED projectors & DRLs) and vivid ruby-red Z-taillights!
        if (m.name === 'HeadlightLED') {
          m.color = new THREE.Color('#ffffff');
          m.emissive = new THREE.Color('#eaf4ff');
          m.emissiveIntensity = 4.2;
          m.needsUpdate = true;
        } else if (m.name === 'TailLED') {
          m.color = new THREE.Color('#7a0505');
          m.emissive = new THREE.Color('#ff1210');
          m.emissiveIntensity = 4.4;
          m.opacity = 0.94;
          m.roughness = 0.06;
          m.needsUpdate = true;
        } else if (m.name === 'GlassClear') {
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
        opacity: 0.44,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    rearPool.rotation.x = -Math.PI / 2;
    rearPool.position.set(0, 0.012, -2.38);
    car.add(rearPool);

    // Real dynamic bounce illumination (no shadows -> zero GPU stall!)
    const frontBeamLight = new THREE.PointLight(0xeef6ff, 2.4, 5.5, 1.5);
    frontBeamLight.position.set(0, 0.62, 2.38);
    car.add(frontBeamLight);
    warmLights.push({ light: frontBeamLight, baseDay: 1.9, baseNight: 3.4 });

    const rearTailLight = new THREE.PointLight(0xff1e16, 1.55, 4.0, 1.6);
    rearTailLight.position.set(0, 0.85, -2.35);
    car.add(rearTailLight);
    warmLights.push({ light: rearTailLight, baseDay: 1.25, baseNight: 2.35 });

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

  loader.load('/models/pulsar_ns200.glb', (gltf) => {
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
