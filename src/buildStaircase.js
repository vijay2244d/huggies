import * as THREE from 'three';
import { HOUSE } from './config.js';
import { rBox, roundedBoxGeo, addContactShadow, addPictureLightWash } from './geometry.js';

// Rounded / Curved Floating White Oak Staircase Rotunda
// Honors BOTH the user's rounded staircase + portrait wall vision
// AND staircase.png (floating oak treads, warm recessed LED under-tread glow, vertical oak slats, skylight oculus)
export function buildStaircase(scene, mats, warmLights) {
  const s = HOUSE.stair;
  const g = new THREE.Group();

  // 1. Curved limewash plaster outer wall enclosing the helical staircase (smooth 64-segment curve!)
  const wallSegs = 64;
  const wallH = HOUSE.firstCeilY + 0.15;
  const arcLen = Math.PI; // 180° curve from West (π) through South (π/2) to East (0)
  for (let i = 0; i < wallSegs; i++) {
    const a0 = (i / wallSegs) * arcLen;
    const a1 = ((i + 1) / wallSegs) * arcLen;
    const am = (a0 + a1) / 2;
    const chord = 2 * s.rWall * Math.sin((a1 - a0) / 2) + 0.03;
    const seg = new THREE.Mesh(
      new THREE.BoxGeometry(chord, wallH, 0.22),
      mats.limewashDouble
    );
    seg.position.set(
      s.cx + Math.cos(am) * (s.rWall + 0.1),
      wallH / 2,
      s.cz + Math.sin(am) * (s.rWall + 0.1)
    );
    seg.rotation.y = -am + Math.PI / 2;
    seg.receiveShadow = true;
    seg.castShadow = true;
    g.add(seg);
  }

  // 2. Floating white oak cantilevered treads + warm LED under-tread strips!
  const riser = s.riser;
  const treadW = s.rOut - s.rIn + 0.14; // extends cleanly into curved wall
  const treadThick = 0.068;
  const stepLights = [];

  for (let i = 0; i < s.steps; i++) {
    const t = (i + 0.5) / s.steps;
    const angle = Math.PI * (1 - t); // starts at π (West, ground) -> ends at 0 (East, landing)
    const y = (i + 1) * riser;
    const rMid = (s.rIn + s.rOut + 0.12) / 2;
    const arcDepth = (Math.PI / s.steps) * s.rOut * 0.94;

    const tread = new THREE.Mesh(
      roundedBoxGeo(treadW, treadThick, arcDepth, 0.011, 2),
      mats.oakWood
    );
    tread.position.set(
      s.cx + Math.cos(angle) * rMid,
      y - treadThick / 2,
      s.cz + Math.sin(angle) * rMid
    );
    tread.rotation.y = -angle;
    tread.castShadow = true;
    tread.receiveShadow = true;
    g.add(tread);

    // Signature recessed warm LED glow strip under each floating oak tread
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(treadW * 0.86, 0.015, 0.032),
      mats.ledWarm
    );
    led.position.set(
      s.cx + Math.cos(angle) * rMid,
      y - treadThick - 0.008,
      s.cz + Math.sin(angle) * rMid
    );
    led.rotation.y = -angle;
    g.add(led);

    // Place real soft point lights on every 4th step to keep GPU super fast & warm
    if (i % 4 === 1) {
      const sl = new THREE.PointLight(0xffb566, 0.55, 3.6, 2);
      sl.position.set(
        s.cx + Math.cos(angle) * (s.rIn + 0.55),
        y - 0.12,
        s.cz + Math.sin(angle) * (s.rIn + 0.55)
      );
      g.add(sl);
      stepLights.push(sl);
      warmLights.push({ light: sl, baseDay: 0.25, baseNight: 1.9 });
    }
  }

  // 3. Floor-to-ceiling vertical white oak slat screen lining the curved inner core (staircase.png homage!)
  const slatCount = 30;
  const slatH = HOUSE.firstCeilY + 0.05;
  for (let i = 0; i <= slatCount; i++) {
    const t = i / slatCount;
    const angle = Math.PI * (1 - t);
    const slat = new THREE.Mesh(
      new THREE.BoxGeometry(0.042, slatH, 0.055),
      mats.oakWood
    );
    slat.position.set(
      s.cx + Math.cos(angle) * (s.rIn - 0.02),
      slatH / 2,
      s.cz + Math.sin(angle) * (s.rIn - 0.02)
    );
    slat.rotation.y = -angle;
    slat.castShadow = true;
    slat.receiveShadow = true;
    g.add(slat);
  }

  // 4. Curved horizontal oak/bronze tie-bar bracing the vertical slat screen near ceiling height (staircase 2.png detail)
  const tiePts = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const angle = Math.PI * (1 - t);
    tiePts.push(new THREE.Vector3(
      s.cx + Math.cos(angle) * (s.rIn - 0.02),
      HOUSE.firstCeilY - 0.48,
      s.cz + Math.sin(angle) * (s.rIn - 0.02)
    ));
  }
  const tieBar = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tiePts), 40, 0.016, 8, false),
    mats.brushedBronze
  );
  g.add(tieBar);

  // 5. Curved oak handrail mounted along the inner curved plaster wall
  const railPts = [];
  for (let i = 0; i <= 36; i++) {
    const t = i / 36;
    const angle = Math.PI * (1 - t);
    const r = s.rWall - 0.09;
    railPts.push(new THREE.Vector3(
      s.cx + Math.cos(angle) * r,
      t * HOUSE.firstFloorY + 0.92,
      s.cz + Math.sin(angle) * r
    ));
  }
  const railCurve = new THREE.CatmullRomCurve3(railPts);
  const handrail = new THREE.Mesh(
    new THREE.TubeGeometry(railCurve, 64, 0.028, 10, false),
    mats.oakWood
  );
  handrail.castShadow = true;
  g.add(handrail);

  // 6. Sleek microcement foyer floor inlay meeting wide-plank oak right under Step 1 (offset avoids z-fighting)
  const foyerPad = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.8), mats.microcement);
  foyerPad.rotation.x = -Math.PI / 2;
  foyerPad.position.set(-4.1, 0.008, 4.1);
  foyerPad.receiveShadow = true;
  g.add(foyerPad);

  // Tall built-in oak double-door closet beside staircase entry (staircase 2.png left flank)
  const closet = new THREE.Group();
  closet.position.set(-6.06, 0, 4.5);
  const clBody = new THREE.Mesh(new THREE.BoxGeometry(0.66, HOUSE.groundCeilY - 0.02, 1.55), mats.oakWood);
  clBody.position.y = (HOUSE.groundCeilY - 0.02) / 2;
  clBody.castShadow = true;
  clBody.receiveShadow = true;
  closet.add(clBody);
  // Subtle vertical door seam & recessed bronze pull groove
  const clSeam = new THREE.Mesh(new THREE.BoxGeometry(0.012, HOUSE.groundCeilY - 0.08, 0.018), mats.ceramicDark);
  clSeam.position.set(0.334, (HOUSE.groundCeilY - 0.02) / 2, 0);
  closet.add(clSeam);
  const clPull = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.34, 0.028), mats.brushedBronze);
  clPull.position.set(0.335, 1.12, -0.05);
  closet.add(clPull);
  g.add(closet);

  // Large minimalist gallery frame on the upper landing wall (visible from downstairs like staircase 2.png!)
  const upperArt = new THREE.Group();
  upperArt.position.set(0.52, HOUSE.firstFloorY + 1.65, -0.85);
  upperArt.rotation.y = Math.PI / 2;
  const uaFrame = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.18, 0.05), mats.oakWood);
  uaFrame.castShadow = true;
  upperArt.add(uaFrame);
  const uaCanvas = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 1.02), mats.linenCream);
  uaCanvas.position.z = 0.028;
  upperArt.add(uaCanvas);
  g.add(upperArt);

  // 5. Overhead circular skylight oculus framing the rotunda
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(s.rWall + 0.05, 0.11, 10, 48, Math.PI),
    mats.blackSteel
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.set(s.cx, HOUSE.firstCeilY + 0.02, s.cz);
  g.add(ring);

function makeSlotPlaceholderTexture(slotNum) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 680;
  const ctx = c.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, 0, 680);
  bg.addColorStop(0, '#ebe2d5');
  bg.addColorStop(1, '#cfc1ac');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 680);

  // Subtle architectural arch motif
  ctx.fillStyle = slotNum === 3 ? '#9f886b' : '#b29e84';
  ctx.beginPath();
  ctx.arc(256, 265, 132, Math.PI, 0);
  ctx.lineTo(388, 505);
  ctx.lineTo(124, 505);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f3e3c6';
  ctx.beginPath();
  ctx.arc(256, 240, 52, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#5e4e3a';
  ctx.font = '500 26px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Portrait ${String(slotNum).padStart(2, '0')}`, 256, 578);
  ctx.font = '300 16px sans-serif';
  ctx.fillStyle = '#7c6b56';
  ctx.fillText('Upload in Controls or public/assets/portraits/', 256, 610);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// 6. Signature 6-PORTRAIT CURVED WALL GALLERY ascending the rounded staircase!
  // Positioned at eye height along the outer limewash wall so users pass every memory as they climb
  const slotConfigs = [
    { angle: Math.PI * 0.84, w: 0.74, h: 0.98 },
    { angle: Math.PI * 0.70, w: 0.78, h: 1.02 },
    { angle: Math.PI * 0.56, w: 0.98, h: 1.28 }, // center hero frame!
    { angle: Math.PI * 0.43, w: 0.80, h: 1.04 },
    { angle: Math.PI * 0.30, w: 0.78, h: 1.02 },
    { angle: Math.PI * 0.16, w: 0.74, h: 0.98 },
  ];
  const portraitSlots = [];

  slotConfigs.forEach((cfg, idx) => {
    const pT = (Math.PI - cfg.angle) / Math.PI;
    const pY = pT * HOUSE.firstFloorY + 1.56;
    const pR = s.rWall - 0.05;

    const pGroup = new THREE.Group();
    pGroup.position.set(
      s.cx + Math.cos(cfg.angle) * pR,
      pY,
      s.cz + Math.sin(cfg.angle) * pR
    );
    pGroup.lookAt(s.cx, pY, s.cz);

    const frameW = cfg.w + 0.22;
    const frameH = cfg.h + 0.24;
    const frameOuter = new THREE.Mesh(
      new THREE.BoxGeometry(frameW, frameH, 0.055),
      mats.oakWood
    );
    frameOuter.castShadow = true;
    pGroup.add(frameOuter);

    const matte = new THREE.Mesh(
      new THREE.BoxGeometry(frameW - 0.1, frameH - 0.1, 0.018),
      mats.linenCream
    );
    matte.position.z = 0.025;
    pGroup.add(matte);

    const defaultTex = makeSlotPlaceholderTexture(idx + 1);
    const slotMat = new THREE.MeshStandardMaterial({
      map: defaultTex,
      roughness: 0.62,
      metalness: 0.0,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(cfg.w, cfg.h), slotMat);
    mesh.position.z = 0.038;
    pGroup.add(mesh);

    const sconceBaseW = Math.min(0.54, cfg.w * 0.65);
    const sconceGlowBaseW = Math.min(0.48, cfg.w * 0.58);
    // Brass museum picture sconce lighting every portrait warmly
    const sconceArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.024, 0.16),
      mats.brushedBronze
    );
    sconceArm.position.set(0, frameH / 2 + 0.08, 0.07);
    pGroup.add(sconceArm);
    const sconceBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, sconceBaseW, 10),
      mats.brushedBronze
    );
    sconceBar.rotation.z = Math.PI / 2;
    sconceBar.position.set(0, frameH / 2 + 0.08, 0.15);
    pGroup.add(sconceBar);
    const sconceGlow = new THREE.Mesh(
      new THREE.BoxGeometry(sconceGlowBaseW, 0.011, 0.016),
      mats.ledWarm
    );
    sconceGlow.position.set(0, frameH / 2 + 0.066, 0.15);
    pGroup.add(sconceGlow);

    // Soft warm downward light wash right underneath the sconce bar (subtle so photos never wash out at Night!)
    const washBaseW = Math.max(0.42, cfg.w * 1.08);
    const washBaseH = Math.max(0.42, cfg.h * 0.92);
    const lightWash = addPictureLightWash(pGroup, cfg.w, cfg.h, frameH / 2, 0.044, 0.14);

    // Add real point lights on hero + outer frames (keeps GPU light count identical!)
    let pLight = null;
    if (idx === 0 || idx === 2 || idx === 5) {
      pLight = new THREE.PointLight(0xffcb8c, idx === 2 ? 1.15 : 0.85, 3.8, 1.7);
      pLight.position.set(0, frameH / 2 - 0.05, 0.48);
      pGroup.add(pLight);
      warmLights.push({
        light: pLight,
        baseDay: idx === 2 ? 0.65 : 0.42,
        baseNight: idx === 2 ? 1.35 : 1.05,
      });
    }

    const baseMatteW = frameW - 0.1;
    const baseMatteH = frameH - 0.1;
    const matteBorder = 0.045;
    const frameBorder = 0.045;

    // Resize photo plane, cream matte, oak frame & museum sconce tightly to ANY photo aspect ratio!
    function fitToAspect(ratio) {
      if (!ratio || !Number.isFinite(ratio) || ratio <= 0) return;
      const frameRatio = cfg.w / cfg.h;
      const imgW = ratio > frameRatio ? cfg.w : cfg.h * ratio;
      const imgH = ratio > frameRatio ? cfg.w / ratio : cfg.h;
      const mW = imgW + matteBorder * 2;
      const mH = imgH + matteBorder * 2;
      const fW = mW + frameBorder * 2;
      const fH = mH + frameBorder * 2;

      mesh.scale.set(imgW / cfg.w, imgH / cfg.h, 1);
      matte.scale.set(mW / baseMatteW, mH / baseMatteH, 1);
      frameOuter.scale.set(fW / frameW, fH / frameH, 1);

      const topY = fH / 2;
      sconceArm.position.y = topY + 0.08;
      sconceBar.position.y = topY + 0.08;
      sconceGlow.position.y = topY + 0.066;
      const targetBarW = Math.max(0.24, Math.min(0.54, imgW * 0.68));
      sconceBar.scale.set(1, targetBarW / sconceBaseW, 1); // rotated Z=90°, local Y runs horizontally!
      sconceGlow.scale.set(Math.max(0.2, Math.min(0.48, imgW * 0.6)) / sconceGlowBaseW, 1, 1);
      const targetWashW = Math.max(0.42, imgW * 1.08);
      const targetWashH = Math.max(0.42, imgH * 0.92);
      lightWash.scale.set(targetWashW / washBaseW, targetWashH / washBaseH, 1);
      lightWash.position.y = topY + 0.055 - targetWashH / 2;
      if (pLight) pLight.position.y = topY - 0.05;
    }

    g.add(pGroup);
    portraitSlots.push({
      index: idx,
      mesh,
      material: slotMat,
      defaultTex,
      maxW: cfg.w,
      maxH: cfg.h,
      group: pGroup,
      fitToAspect,
    });
  });

  // 7. Solid beveled oak bench hosting the clickable "OUR DIARY" hardcover book!
  const bench = new THREE.Group();
  bench.position.set(-2.15, 0, 1.55);
  bench.add(rBox(0.86, 0.068, 0.42, 0.016, mats.oakWood, 0, 0.44, 0, true, true, 2));
  bench.add(rBox(0.1, 0.41, 0.34, 0.012, mats.oakWood, -0.28, 0.205, 0, true, true, 2));
  bench.add(rBox(0.1, 0.41, 0.34, 0.012, mats.oakWood, 0.28, 0.205, 0, true, true, 2));
  // Lower supporting art book
  bench.add(rBox(0.34, 0.036, 0.25, 0.006, mats.ceramicDark, -0.06, 0.492, 0.0, true, true, 1));

  // Dedicated gold-embossed clickable "OUR DIARY" book texture
  const dCanvas = document.createElement('canvas');
  dCanvas.width = 512;
  dCanvas.height = 680;
  const dctx = dCanvas.getContext('2d');
  dctx.fillStyle = '#efe5d4';
  dctx.fillRect(0, 0, 512, 680);
  dctx.strokeStyle = '#b48a52';
  dctx.lineWidth = 10;
  dctx.strokeRect(32, 32, 448, 616);
  dctx.lineWidth = 3;
  dctx.strokeRect(50, 50, 412, 580);
  dctx.fillStyle = '#6f5434';
  dctx.font = '600 54px Georgia, serif';
  dctx.textAlign = 'center';
  dctx.fillText('OUR', 256, 285);
  dctx.fillText('DIARY', 256, 355);
  dctx.fillStyle = '#a47d4a';
  dctx.font = '400 22px sans-serif';
  dctx.fillText('CLICK TO OPEN ↗', 256, 465);
  const diaryTex = new THREE.CanvasTexture(dCanvas);
  diaryTex.colorSpace = THREE.SRGBColorSpace;
  diaryTex.anisotropy = 8;

  const diaryMatSide = new THREE.MeshStandardMaterial({ color: 0xe6dac6, roughness: 0.78 });
  const diaryMatTop = new THREE.MeshStandardMaterial({
    map: diaryTex,
    roughness: 0.55,
    emissive: new THREE.Color('#c89c5e'),
    emissiveIntensity: 0.12,
  });
  const diaryMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.044, 0.36),
    [diaryMatSide, diaryMatSide, diaryMatTop, diaryMatSide, diaryMatSide, diaryMatSide]
  );
  diaryMesh.position.set(0.08, 0.532, 0.01);
  diaryMesh.rotation.y = -0.22;
  diaryMesh.castShadow = true;
  diaryMesh.receiveShadow = true;
  diaryMesh.userData = { interact: 'diary' };
  bench.add(diaryMesh);

  addContactShadow(g, -2.15, 0.006, 1.55, 1.25, 0.72, 0.55);
  g.add(bench);

  scene.add(g);
  return { staircase: g, portraitSlots, stepLights, diaryMesh };
}
