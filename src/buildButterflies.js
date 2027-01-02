import * as THREE from 'three';
import { HOUSE } from './config.js';

// Native, zero-CDN, GPU-light 3D Butterfly Swarm (inspired by threejs-toys butterfliesBackground)
// Sweeps out through the bedroom doorway straight toward the POV whenever the room opens/unlocks!
const WING_PALETTES = [
  // 0: Golden-Amber Monarch (matches the butterfly in the bedroom wall drawing)
  { outer: '#ff8a1f', mid: '#ffc84d', vein: '#3b1e0a', rim: '#ffe9a8', spot: '#fff4d4' },
  // 1: Iridescent Lavender-Pink Fairy Wing
  { outer: '#d57be8', mid: '#f3a8d8', vein: '#4a2158', rim: '#ffe0f4', spot: '#ffffff' },
  // 2: Soft Mint-Teal Radium Morpho (echoes the glowing ceiling moon & stars)
  { outer: '#43d9a2', mid: '#8cffcb', vein: '#134036', rim: '#d9ffed', spot: '#f2fff9' },
  // 3: Cream-Olive & Sky-Teal Painted Lady (echoes the fairy mural above the bed)
  { outer: '#6cb8bf', mid: '#e2df9f', vein: '#273836', rim: '#f7f5d9', spot: '#fffdf0' },
];

function makeSingleWingTexture(pal, isRight) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  ctx.save();
  if (!isRight) {
    ctx.translate(256, 0);
    ctx.scale(-1, 1);
  }

  // Soft outer luminous aura so wings shimmer softly in the pitch-black bedroom
  const drawWingShape = () => {
    // Upper forewing
    ctx.beginPath();
    ctx.moveTo(6, 126);
    ctx.bezierCurveTo(28, 36, 152, 8, 224, 42);
    ctx.bezierCurveTo(246, 54, 240, 108, 198, 132);
    ctx.bezierCurveTo(148, 146, 58, 140, 6, 126);
    ctx.closePath();

    // Lower hindwing
    ctx.moveTo(8, 134);
    ctx.bezierCurveTo(56, 138, 152, 144, 184, 178);
    ctx.bezierCurveTo(202, 200, 174, 238, 132, 240);
    ctx.bezierCurveTo(78, 242, 28, 198, 8, 134);
  };

  // Gradient wing membrane
  const grad = ctx.createRadialGradient(34, 130, 8, 128, 128, 215);
  grad.addColorStop(0.0, pal.spot);
  grad.addColorStop(0.32, pal.mid);
  grad.addColorStop(0.76, pal.outer);
  grad.addColorStop(1.0, pal.vein);

  drawWingShape();
  ctx.fillStyle = grad;
  ctx.fill();

  // Translucent delicate rim stroke
  ctx.lineWidth = 5;
  ctx.strokeStyle = pal.vein;
  ctx.globalAlpha = 0.72;
  ctx.stroke();

  // Fine inner wing venation
  ctx.strokeStyle = pal.vein;
  ctx.globalAlpha = 0.52;
  ctx.lineWidth = 2.6;
  const veins = [
    [[14, 124], [110, 80], [218, 52]],
    [[16, 126], [122, 102], [224, 88]],
    [[16, 128], [114, 122], [198, 124]],
    [[18, 138], [102, 166], [178, 192]],
    [[16, 142], [78, 194], [134, 232]],
    [[14, 144], [52, 196], [84, 224]],
  ];
  for (const [a, b, d] of veins) {
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.quadraticCurveTo(b[0], b[1], d[0], d[1]);
    ctx.stroke();
  }

  // Soft sparkling rim dots
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = pal.rim;
  for (const [dx, dy, dr] of [
    [212, 56, 5], [220, 74, 4.2], [214, 94, 3.8], [198, 112, 3.4],
    [168, 186, 4.2], [164, 206, 3.8], [146, 222, 3.5], [122, 228, 3.2],
  ]) {
    ctx.beginPath();
    ctx.arc(dx, dy, dr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function buildButterflies(scene) {
  const COUNT = 48;
  const LIFE_MIN = 5.6;
  const LIFE_MAX = 8.4;

  const group = new THREE.Group();
  group.name = 'BedroomButterflies';
  group.visible = false;
  scene.add(group);

  // Pre-build 4 left/right wing material pairs (shared across all 48 butterflies -> ultra-fast!)
  const wingMats = WING_PALETTES.map((pal) => {
    const lt = makeSingleWingTexture(pal, false);
    const rt = makeSingleWingTexture(pal, true);
    const left = new THREE.MeshBasicMaterial({
      map: lt,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false, // glows gracefully even in the pitch-black bedroom!
    });
    const right = new THREE.MeshBasicMaterial({
      map: rt,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    return { left, right };
  });

  // Slightly arched wing planes hinged along the butterfly body centerline
  const leftGeo = new THREE.PlaneGeometry(1, 1, 2, 1);
  leftGeo.translate(-0.5, 0, 0);
  leftGeo.rotateX(-Math.PI / 2);
  const rightGeo = new THREE.PlaneGeometry(1, 1, 2, 1);
  rightGeo.translate(0.5, 0, 0);
  rightGeo.rotateX(-Math.PI / 2);

  // Subtle dark slender body
  const bodyGeo = new THREE.CylinderGeometry(0.032, 0.022, 0.62, 6);
  bodyGeo.rotateX(Math.PI / 2);
  const bodyMat = new THREE.MeshBasicMaterial({ color: 0x1a1518 });

  const butterflies = [];
  for (let i = 0; i < COUNT; i++) {
    const palIdx = i % wingMats.length;
    const mats = wingMats[palIdx];
    const root = new THREE.Group();
    const lw = new THREE.Mesh(leftGeo, mats.left);
    const rw = new THREE.Mesh(rightGeo, mats.right);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    lw.renderOrder = 22;
    rw.renderOrder = 22;
    root.add(lw, rw, body);
    group.add(root);

    butterflies.push({
      root,
      lw,
      rw,
      active: false,
      age: 0,
      life: 6.5,
      delay: 0,
      size: 0.095,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      phase: Math.random() * Math.PI * 2,
      flapFreq: 7.5 + Math.random() * 4.2,
      seed: Math.random() * 100,
      rise: 0.14 + Math.random() * 0.24,
      spread: 0.7 + Math.random() * 1.1,
      palIdx,
    });
  }

  let activeCount = 0;
  let lastTriggerTime = -999;

  // Trigger a swirling burst from inside the bedroom doorway sweeping right toward the POV!
  function triggerBurst(targetPos, elapsed = 0, force = false) {
    if (!force && elapsed - lastTriggerTime < 2.2) return;
    lastTriggerTime = elapsed;
    group.visible = true;
    activeCount = COUNT;

    const origin = new THREE.Vector3(0.18, HOUSE.firstFloorY + 1.32, 1.72);
    const toPov = new THREE.Vector3().subVectors(targetPos, origin);
    // Bias forward direction horizontally toward the camera (falling back to +X out of bedroom)
    toPov.y = Math.max(-0.15, Math.min(0.32, toPov.y));
    if (toPov.lengthSq() < 0.04) toPov.set(1, 0.08, 0);
    toPov.normalize();

    const side = new THREE.Vector3(-toPov.z, 0, toPov.x).normalize();

    for (let i = 0; i < COUNT; i++) {
      const b = butterflies[i];
      b.active = true;
      b.age = 0;
      b.delay = (i / COUNT) * 0.65 + Math.random() * 0.25; // staggered lush ribbon wave!
      b.life = LIFE_MIN + Math.random() * (LIFE_MAX - LIFE_MIN);
      b.size = 0.078 + Math.random() * 0.095;
      b.flapFreq = 7.2 + Math.random() * 4.8;
      b.phase = Math.random() * Math.PI * 2;
      b.root.visible = false;

      // Spawn clustered right behind the opening door panel
      b.pos.set(
        origin.x - 0.12 - Math.random() * 0.45,
        origin.y + (Math.random() - 0.52) * 1.15,
        origin.z + (Math.random() - 0.5) * 1.05
      );

      // Burst forward right toward & gracefully past the POV!
      const speed = 1.65 + Math.random() * 1.45;
      const fan = (Math.random() - 0.5) * 1.45;
      const lift = (Math.random() - 0.22) * 0.85;
      b.vel.copy(toPov).multiplyScalar(speed)
        .addScaledVector(side, fan)
        .add(new THREE.Vector3(0, lift, 0));
    }
  }

  function update(dt, elapsed) {
    if (activeCount <= 0) return;

    let stillAlive = 0;
    const targetQuat = new THREE.Quaternion();
    const lookDir = new THREE.Vector3();
    const tmpTgt = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const mat = new THREE.Matrix4();

    for (let i = 0; i < COUNT; i++) {
      const b = butterflies[i];
      if (!b.active) continue;

      b.age += dt;
      if (b.age < b.delay) {
        stillAlive++;
        continue;
      }
      const t = b.age - b.delay;
      if (t >= b.life) {
        b.active = false;
        b.root.visible = false;
        continue;
      }
      stillAlive++;
      b.root.visible = true;

      // Smooth fade-in scale burst and graceful fade-out shrinkage at the end of flight
      const fadeIn = Math.min(1, t / 0.28);
      const fadeOut = Math.min(1, (b.life - t) / 1.35);
      const sc = b.size * fadeIn * fadeOut;
      b.root.scale.setScalar(Math.max(0.001, sc));

      // Gentle swirling curl-noise turbulence mimicking threejs-toys butterfliesBackground
      const s = b.seed;
      const nx = Math.sin(elapsed * 2.2 + s + b.pos.y * 2.1) * 0.95;
      const ny = Math.cos(elapsed * 2.7 + s * 1.3 + b.pos.x * 1.8) * 0.72 + b.rise;
      const nz = Math.sin(elapsed * 1.9 + s * 0.7 + b.pos.z * 2.0) * 0.95;

      // Gradually ease initial doorway rush into dreamy meandering float
      const drag = Math.exp(-dt * (0.95 + (t > 1.2 ? 0.55 : 0)));
      b.vel.multiplyScalar(drag);
      b.vel.x += nx * dt * b.spread;
      b.vel.y += ny * dt;
      b.vel.z += nz * dt * b.spread;

      // Subtle vertical bob synchronized with every downstroke of the wings!
      const flapAngle = Math.sin(elapsed * b.flapFreq + b.phase);
      b.lw.rotation.z = -flapAngle * 1.08 + 0.14;
      b.rw.rotation.z = flapAngle * 1.08 - 0.14;

      b.pos.addScaledVector(b.vel, dt);
      b.pos.y += -flapAngle * 0.0016;
      b.root.position.copy(b.pos);

      // Orient butterfly body cleanly along its velocity direction with slight playful pitch
      lookDir.copy(b.vel);
      if (lookDir.lengthSq() > 0.0005) {
        lookDir.normalize();
        tmpTgt.copy(b.pos).add(lookDir);
        mat.lookAt(b.pos, tmpTgt, up);
        targetQuat.setFromRotationMatrix(mat);
        b.root.quaternion.slerp(targetQuat, Math.min(1, dt * 8));
      }
    }

    activeCount = stillAlive;
    if (activeCount === 0) group.visible = false;
  }

  return { group, triggerBurst, update };
}
