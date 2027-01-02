import * as THREE from 'three';

// True smooth beveled architectural box (replaces harsh sharp Minecraft cubes!)
export function roundedBoxGeo(w, h, d, radius = 0.03, segs = 3) {
  const r = Math.min(radius, w * 0.42, h * 0.42, d * 0.42);
  const hw = w / 2 - r;
  const hh = h / 2 - r;

  const shape = new THREE.Shape();
  shape.moveTo(-hw, -h / 2);
  shape.lineTo(hw, -h / 2);
  shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -hh);
  shape.lineTo(w / 2, hh);
  shape.quadraticCurveTo(w / 2, h / 2, hw, h / 2);
  shape.lineTo(-hw, h / 2);
  shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, hh);
  shape.lineTo(-w / 2, -hh);
  shape.quadraticCurveTo(-w / 2, -h / 2, -hw, -h / 2);

  const depth = Math.max(0.001, d - r * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: segs,
    steps: 1,
    bevelSize: r,
    bevelThickness: r,
    curveSegments: segs * 2,
  });
  geo.center();
  // Normalize clean box-like UVs so wood/marble/linen textures never stretch on bevels
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (ay >= ax && ay >= az) {
      uv.setXY(i, x / Math.max(0.2, w) + 0.5, z / Math.max(0.2, d) + 0.5);
    } else if (ax >= az) {
      uv.setXY(i, z / Math.max(0.2, d) + 0.5, y / Math.max(0.2, h) + 0.5);
    } else {
      uv.setXY(i, x / Math.max(0.2, w) + 0.5, y / Math.max(0.2, h) + 0.5);
    }
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export function rBox(w, h, d, r, mat, x, y, z, cast = true, receive = true, segs = 3) {
  const m = new THREE.Mesh(roundedBoxGeo(w, h, d, r, segs), mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

// Sculpted plump sofa cushion / bedroom pillow with soft pinched edges & gentle center puff
export function pillowGeo(w, h, d, segX = 16, segY = 14) {
  const geo = new THREE.SphereGeometry(0.5, segX, segY);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    // Squircle bulge — fuller corners than a ball, far softer than a cube
    const sx = Math.sign(x) * Math.pow(Math.abs(x * 2), 0.58) * 0.5;
    const sy = Math.sign(y) * Math.pow(Math.abs(y * 2), 0.58) * 0.5;
    // Slight realistic pillow edge pinch
    const edge = Math.max(0, 1 - Math.pow(Math.max(Math.abs(x), Math.abs(y)) * 1.9, 2.2));
    const sz = z * (0.65 + 0.55 * edge);
    // Subtle natural cloth wrinkle
    const wrinkle = Math.sin(x * 11 + y * 5) * 0.008;
    pos.setXYZ(i, sx * w, sy * h, (sz + wrinkle) * d);
  }
  geo.computeVertexNormals();
  return geo;
}

// Organic curved sofa seat cushion with crowned top and soft piping look
export function cushionGeo(w, h, d) {
  const geo = roundedBoxGeo(w, h, d, Math.min(0.055, h * 0.34), 4);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);
    if (y > 0) {
      const fx = 1 - Math.pow(x / (w * 0.52), 2);
      const fz = 1 - Math.pow(z / (d * 0.52), 2);
      const crown = Math.max(0, fx) * Math.max(0, fz);
      y += crown * Math.min(0.038, h * 0.2);
      pos.setY(i, y);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

// Generate crisp alpha-masked slender olive-branch leaf sprig texture (replaces icosahedron blobs!)
let cachedOliveLeafTex = null;
export function getOliveLeafTexture() {
  if (cachedOliveLeafTex) return cachedOliveLeafTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Delicate central woody twig
  ctx.strokeStyle = '#6c624e';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(128, 246);
  ctx.quadraticCurveTo(122, 130, 130, 16);
  ctx.stroke();

  // Pairs of narrow silvery-sage Mediterranean olive leaves
  const leaves = [
    { x: 126, y: 205, a: -0.95, len: 62, w: 15, col: '#697a5b' },
    { x: 128, y: 198, a: 0.92,  len: 60, w: 14, col: '#7c8d6d' },
    { x: 125, y: 162, a: -0.82, len: 68, w: 16, col: '#849677' },
    { x: 128, y: 155, a: 0.85,  len: 65, w: 15, col: '#637356' },
    { x: 126, y: 118, a: -0.78, len: 62, w: 14, col: '#6f8161' },
    { x: 129, y: 112, a: 0.72,  len: 64, w: 15, col: '#8fa082' },
    { x: 128, y: 74,  a: -0.58, len: 54, w: 13, col: '#849576' },
    { x: 130, y: 68,  a: 0.62,  len: 52, w: 12, col: '#67785b' },
    { x: 130, y: 40,  a: -0.1,  len: 46, w: 11, col: '#90a184' },
  ];
  for (const lf of leaves) {
    ctx.save();
    ctx.translate(lf.x, lf.y);
    ctx.rotate(lf.a);
    const grad = ctx.createLinearGradient(0, 0, 0, -lf.len);
    grad.addColorStop(0, lf.col);
    grad.addColorStop(1, '#9dae92');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-lf.w, -lf.len * 0.45, 0, -lf.len);
    ctx.quadraticCurveTo(lf.w, -lf.len * 0.45, 0, 0);
    ctx.fill();
    // Subtle leaf midrib
    ctx.strokeStyle = 'rgba(218,228,208,0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -2);
    ctx.lineTo(0, -lf.len * 0.88);
    ctx.stroke();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedOliveLeafTex = tex;
  return tex;
}

// Soft contact-shadow ambient occlusion decal (eliminates flat floating Minecraft look!)
let cachedAoTex = null;
export function getSoftShadowTex() {
  if (cachedAoTex) return cachedAoTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 122);
  grad.addColorStop(0, 'rgba(30, 22, 14, 0.42)');
  grad.addColorStop(0.55, 'rgba(30, 22, 14, 0.16)');
  grad.addColorStop(1, 'rgba(30, 22, 14, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  cachedAoTex = tex;
  return tex;
}

export function addContactShadow(parent, x, y, z, w, d, opacity = 0.65) {
  const mat = new THREE.MeshBasicMaterial({
    map: getSoftShadowTex(),
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// Shared warm downward gallery picture-light wash cone (zero extra WebGL shader lights!)
let cachedWashTex = null;
export function getPictureWashTex() {
  if (cachedWashTex) return cachedWashTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  const vg = ctx.createLinearGradient(0, 0, 0, 256);
  vg.addColorStop(0.0, 'rgba(255, 224, 174, 0.56)');
  vg.addColorStop(0.18, 'rgba(255, 212, 150, 0.34)');
  vg.addColorStop(0.55, 'rgba(255, 200, 128, 0.12)');
  vg.addColorStop(1.0, 'rgba(255, 192, 118, 0.0)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, 256, 256);
  // Soft horizontal radial falloff so the wash fans out naturally from the sconce bar
  ctx.globalCompositeOperation = 'destination-in';
  const hg = ctx.createRadialGradient(128, 12, 24, 128, 86, 152);
  hg.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  hg.addColorStop(0.55, 'rgba(255, 255, 255, 0.72)');
  hg.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = hg;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedWashTex = tex;
  return tex;
}

export function addPictureLightWash(parent, imgW, imgH, topY, zPos, opacity = 0.42) {
  const w = Math.max(0.42, imgW * 1.08);
  const h = Math.max(0.42, imgH * 0.92);
  const mat = new THREE.MeshBasicMaterial({
    map: getPictureWashTex(),
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(0, topY + 0.055 - h / 2, zPos);
  parent.add(m);
  return m;
}
