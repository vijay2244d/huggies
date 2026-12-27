import * as THREE from 'three';

// Paint realistic tropical/Mediterranean alpha-masked foliage & flower textures on canvas

// 1. Feathery arched palm frond alpha map
export function getPalmFrondTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);

  // Central arching rachis spine
  ctx.strokeStyle = '#6c7c48';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(256, 498);
  ctx.quadraticCurveTo(252, 260, 256, 22);
  ctx.stroke();

  // Pairs of narrow lance-shaped leaflets radiating outward with tone variation
  const pairs = 22;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1);
    const y = 468 - t * 428;
    const span = Math.sin(Math.pow(t, 0.72) * Math.PI) * 218 + 20;
    for (const side of [-1, 1]) {
      const shade = i % 3 === 0 ? '#4e6c3a' : i % 3 === 1 ? '#5f7e44' : '#739152';
      ctx.save();
      ctx.translate(256, y);
      const ang = side * (1.18 - t * 0.62);
      ctx.rotate(ang);
      const g = ctx.createLinearGradient(0, 0, 0, -span);
      g.addColorStop(0, shade);
      g.addColorStop(0.75, '#7e9b59');
      g.addColorStop(1, '#98b26e');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-7.5, -span * 0.45, 0, -span);
      ctx.quadraticCurveTo(7.5, -span * 0.45, 0, 0);
      ctx.fill();
      ctx.restore();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// 2. Lacy garden fern frond alpha map
export function getFernFrondTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 512);

  ctx.strokeStyle = '#486036';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(128, 496);
  ctx.lineTo(128, 18);
  ctx.stroke();

  const pairs = 18;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1);
    const y = 468 - t * 428;
    const len = Math.sin(Math.pow(t, 0.78) * Math.PI) * 102 + 12;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(128, y);
      ctx.rotate(side * (1.32 - t * 0.4));
      ctx.fillStyle = i % 2 === 0 ? '#4e6f3a' : '#65884a';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-11, -len * 0.45, 0, -len);
      ctx.quadraticCurveTo(11, -len * 0.45, 0, 0);
      ctx.fill();
      ctx.restore();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// 3. Frangipani / Plumeria glossy leaf cluster + creamy golden-center blossoms!
export function getFrangipaniTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);

  // Rosette of glossy broad elliptical frangipani leaves
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.2;
    const len = 185 + (i % 2) * 32;
    ctx.save();
    ctx.translate(256, 256);
    ctx.rotate(a);
    const g = ctx.createLinearGradient(0, 0, 0, -len);
    g.addColorStop(0, '#3a5730');
    g.addColorStop(0.5, '#527340');
    g.addColorStop(1, '#6f8e54');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-38, -len * 0.55, 0, -len);
    ctx.quadraticCurveTo(38, -len * 0.55, 0, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(205,222,175,0.45)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(0, -len * 0.9);
    ctx.stroke();
    ctx.restore();
  }

  // Delicate cream-white frangipani 5-petal flowers with warm golden yellow centers!
  const blooms = [
    [256, 256, 1.0],
    [214, 212, 0.78],
    [304, 228, 0.72],
    [242, 308, 0.68],
  ];
  for (const [bx, by, sc] of blooms) {
    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(sc, sc);
    for (let p = 0; p < 5; p++) {
      ctx.save();
      ctx.rotate((p / 5) * Math.PI * 2 + 0.15);
      const pg = ctx.createRadialGradient(0, -10, 2, 0, -24, 26);
      pg.addColorStop(0, '#f4c64f');
      pg.addColorStop(0.45, '#fff6df');
      pg.addColorStop(1, '#fffdf7');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-18, -18, -4, -40);
      ctx.quadraticCurveTo(16, -38, 12, -14);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// 4. Build lush layered courtyard garden (palms, frangipani trees, ferns, boulders, stepped canopy)
export function buildLushGarden(parent, mats, addContactShadow) {
  const palmTex = getPalmFrondTexture();
  const fernTex = getFernFrondTexture();
  const franTex = getFrangipaniTexture();

  const palmMat = new THREE.MeshStandardMaterial({
    map: palmTex,
    alphaTest: 0.35,
    roughness: 0.68,
    side: THREE.DoubleSide,
  });
  const fernMat = new THREE.MeshStandardMaterial({
    map: fernTex,
    alphaTest: 0.32,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const franMat = new THREE.MeshStandardMaterial({
    map: franTex,
    alphaTest: 0.35,
    roughness: 0.52,
    side: THREE.DoubleSide,
  });
  const palmTrunkMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#7c6e5c'),
    roughness: 0.94,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#9a9386'),
    roughness: 0.88,
  });

  const swayItems = [];

  // Build arched sculpted palm tree
  const makePalm = (x, z, h, leanX, leanZ, phase) => {
    const g = new THREE.Group();
    g.position.set(x, 0.04, z);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(leanX * 0.35, h * 0.35, leanZ * 0.35),
      new THREE.Vector3(leanX * 0.75, h * 0.72, leanZ * 0.75),
      new THREE.Vector3(leanX, h, leanZ),
    ]);
    const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.095, 10, false), palmTrunkMat);
    trunk.castShadow = true;
    g.add(trunk);

    const crown = new THREE.Group();
    crown.position.set(leanX, h, leanZ);
    const frondCount = 9;
    const frondGeo = new THREE.PlaneGeometry(1.55, 2.35, 1, 6);
    // Curve frond vertices gently downward like real gravity-drooped palm leaves!
    const fp = frondGeo.attributes.position;
    for (let i = 0; i < fp.count; i++) {
      const y = fp.getY(i);
      const v = (y + 1.175) / 2.35; // 0 base -> 1 tip
      fp.setZ(i, -Math.pow(v, 1.85) * 0.95);
    }
    frondGeo.computeVertexNormals();
    frondGeo.translate(0, 1.1, 0);

    for (let f = 0; f < frondCount; f++) {
      const ang = (f / frondCount) * Math.PI * 2 + phase * 0.3;
      const tier = f % 2 === 0 ? 0.55 : 0.92;
      const mesh = new THREE.Mesh(frondGeo, palmMat);
      mesh.rotation.y = ang;
      mesh.rotation.x = tier;
      mesh.scale.setScalar(0.88 + (f % 3) * 0.14);
      mesh.castShadow = true;
      crown.add(mesh);
    }
    g.add(crown);
    parent.add(g);
    swayItems.push({ crown, phase, amp: 0.032 });
    addContactShadow(parent, x, 0.015, z, 2.2, 2.2, 0.32);
  };

  // Build flowering Frangipani / Plumeria tree
  const makeFrangipani = (x, z, scale, seed) => {
    const g = new THREE.Group();
    g.position.set(x, 0.04, z);
    const trunk = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0.08 * scale, 0.7 * scale, -0.06 * scale),
          new THREE.Vector3(-0.06 * scale, 1.45 * scale, 0.08 * scale),
        ]),
        12,
        0.078 * scale,
        9,
        false
      ),
      palmTrunkMat
    );
    trunk.castShadow = true;
    g.add(trunk);

    const crown = new THREE.Group();
    crown.position.set(-0.06 * scale, 1.4 * scale, 0.08 * scale);
    const clusterGeo = new THREE.PlaneGeometry(1.15 * scale, 1.15 * scale);
    for (let b = 0; b < 5; b++) {
      const a = (b / 5) * Math.PI * 2 + seed * 0.5;
      const len = (0.72 + (b % 2) * 0.25) * scale;
      const rise = (0.55 + (b % 3) * 0.18) * scale;
      const tip = new THREE.Vector3(Math.cos(a) * len, rise, Math.sin(a) * len);
      const br = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(tip.x * 0.5, tip.y * 0.65, tip.z * 0.5),
            tip,
          ]),
          8,
          0.032 * scale,
          7,
          false
        ),
        palmTrunkMat
      );
      br.castShadow = true;
      crown.add(br);

      for (let cIdx = 0; cIdx < 3; cIdx++) {
        const card = new THREE.Mesh(clusterGeo, franMat);
        card.position.set(
          tip.x + (cIdx - 1) * 0.22 * scale,
          tip.y + 0.14 * scale + (cIdx % 2) * 0.1 * scale,
          tip.z + (cIdx % 2 ? 0.15 : -0.15) * scale
        );
        card.rotation.set(-0.45 + cIdx * 0.35, a + cIdx * 1.1, (cIdx - 1) * 0.28);
        card.castShadow = true;
        crown.add(card);
      }
    }
    g.add(crown);
    parent.add(g);
    swayItems.push({ crown, phase: seed, amp: 0.022 });
    addContactShadow(parent, x, 0.015, z, 2.4 * scale, 2.4 * scale, 0.34);
  };

  // Build lush radiating garden fern clump
  const fernGeo = new THREE.PlaneGeometry(0.55, 1.05, 1, 4);
  const fpos = fernGeo.attributes.position;
  for (let i = 0; i < fpos.count; i++) {
    const v = (fpos.getY(i) + 0.525) / 1.05;
    fpos.setZ(i, -Math.pow(v, 1.7) * 0.36);
  }
  fernGeo.computeVertexNormals();
  fernGeo.translate(0, 0.48, 0);

  const makeFern = (x, z, sc, phase) => {
    const g = new THREE.Group();
    g.position.set(x, 0.06, z);
    const leaves = 7;
    for (let i = 0; i < leaves; i++) {
      const m = new THREE.Mesh(fernGeo, fernMat);
      m.rotation.y = (i / leaves) * Math.PI * 2 + phase;
      m.rotation.x = 0.72 + (i % 2) * 0.2;
      m.scale.setScalar(sc * (0.85 + (i % 3) * 0.12));
      m.castShadow = true;
      g.add(m);
    }
    parent.add(g);
  };

  // Lush Courtyard North Garden (visible straight through Living Room & Kitchen sliding glass doors!)
  makePalm(-5.8, -9.8, 4.4, 0.55, 0.35, 0.4);
  makePalm(5.9, -9.5, 4.8, -0.5, 0.45, 1.8);
  makePalm(0.6, -11.4, 5.2, 0.25, 0.3, 3.1);

  makeFrangipani(-2.6, -7.8, 1.15, 2.2);
  makeFrangipani(2.4, -8.3, 1.25, 4.7);
  makeFrangipani(-8.4, -2.5, 1.2, 6.1); // Outside Bedroom West garden windows!
  makeFrangipani(-8.3, -6.2, 1.15, 7.5);

  // Layered courtyard fern clusters along borders & stepping stones
  for (const [fx, fz, fs] of [
    [-5.2, -6.8, 0.9], [-4.4, -7.2, 0.75], [-1.8, -7.4, 0.85], [-0.4, -7.6, 0.72],
    [1.4, -7.2, 0.88], [3.8, -7.1, 0.92], [4.9, -7.6, 0.8], [-3.6, -10.3, 1.05],
    [1.8, -10.6, 1.1], [5.1, -10.3, 0.95], [-7.5, -1.2, 0.95], [-7.6, -3.6, 0.88],
    [-7.5, -5.8, 0.92], [-7.4, -8.0, 0.85],
  ]) {
    makeFern(fx, fz, fs, fx * 0.7 + fz * 0.3);
  }

  // Smooth river boulders nestled near garden beds
  for (const [bx, bz, br] of [[-4.8, -6.9, 0.24], [1.9, -7.5, 0.28], [4.5, -7.2, 0.22], [-7.6, -2.4, 0.25]]) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(br, 2), stoneMat);
    rock.scale.set(1.35, 0.62, 1.1);
    rock.position.set(bx, br * 0.35, bz);
    rock.castShadow = true;
    rock.receiveShadow = true;
    parent.add(rock);
  }

  // Exterior garden uplights casting gentle golden warmth through palm & frangipani leaves at dusk/night!
  const gardenLights = [];
  for (const [gx, gz] of [[-2.6, -7.8], [2.4, -8.3], [-5.8, -9.8], [5.9, -9.5], [-8.2, -2.5]]) {
    const gl = new THREE.PointLight(0xffcb84, 0.25, 8.5, 1.6);
    gl.position.set(gx, 0.55, gz);
    parent.add(gl);
    gardenLights.push({ light: gl, baseDay: 0.0, baseNight: 2.6 });
  }

  // Distant taller canopy silhouette behind privacy wall for real multi-layered outdoor depth!
  makePalm(-10.5, -14.2, 7.2, 0.4, 0.5, 5.2);
  makePalm(-3.2, -15.4, 8.1, -0.35, 0.4, 6.4);
  makePalm(4.6, -14.8, 7.6, 0.45, 0.35, 7.1);
  makePalm(10.8, -14.0, 6.8, -0.5, 0.3, 8.0);

  return { swayItems, gardenLights };
}
