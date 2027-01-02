import * as THREE from 'three';
import { getOliveLeafTexture } from './geometry.js';

// Deterministic PRNG for consistent architectural textures
function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// Convert grayscale height canvas into a true tangent-space RGB normalMap (Sobel filter)
function heightToNormalCanvas(heightCanvas, strength = 2.2) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d');
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const out = makeCanvas(w, h);
  const outCtx = out.getContext('2d');
  const img = outCtx.createImageData(w, h);
  const dst = img.data;

  const sample = (x, y) => {
    const cx = (x + w) % w;
    const cy = (y + h) % h;
    return src[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t  = sample(x,     y - 1);
      const tr = sample(x + 1, y - 1);
      const l  = sample(x - 1, y);
      const r  = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b  = sample(x,     y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1;

      const idx = (y * w + x) * 4;
      dst[idx]     = ((-dx / len) * 0.5 + 0.5) * 255;
      dst[idx + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
      dst[idx + 2] = ((dz / len) * 0.5 + 0.5) * 255;
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(img, 0, 0);
  return out;
}

let GLOBAL_MAX_ANISO = 8;

function configureTex(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = GLOBAL_MAX_ANISO;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// World-space macro tonal variation hook to eliminate obvious repeating tiling on floors, rugs & sofas
function applyMacroVariation(mat, scale = 0.45, strength = 0.1) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uMacroScale = { value: scale };
    shader.uniforms.uMacroStrength = { value: strength };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMacroPos;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvMacroPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uMacroScale;\nuniform float uMacroStrength;\nvarying vec3 vMacroPos;\nfloat mHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}\nfloat mNoise(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(mHash(i),mHash(i+vec2(1,0)),f.x),mix(mHash(i+vec2(0,1)),mHash(i+vec2(1,1)),f.x),f.y);}'
      )
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\nfloat mv = (mNoise(vMacroPos.xz * uMacroScale) - 0.5) * 0.7 + (mNoise(vMacroPos.xz * uMacroScale * 2.3 + 4.1) - 0.5) * 0.3;\ndiffuseColor.rgb *= (1.0 + mv * uMacroStrength);'
      );
  };
  mat.customProgramCacheKey = () => `macro-${scale}-${strength}`;
}

export function createMaterials(maxAnisotropy = 8) {
  GLOBAL_MAX_ANISO = Math.max(1, maxAnisotropy);
  // 1. Artisan Cream Limewash Plaster (1024px + Sobel normalMap + mineral roughness variation)
  const limeCol = makeCanvas(512, 512);
  const limeHgt = makeCanvas(512, 512);
  const limeRgh = makeCanvas(512, 512);
  {
    const ctx = limeCol.getContext('2d');
    const hctx = limeHgt.getContext('2d');
    const rctx = limeRgh.getContext('2d');
    const rnd = seededRand(101);
    ctx.fillStyle = '#ddd3c3';
    ctx.fillRect(0, 0, 512, 512);
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, 512, 512);
    rctx.fillStyle = '#dcdcdc';
    rctx.fillRect(0, 0, 512, 512);

    // Sweeping artisanal trowel arcs
    for (let i = 0; i < 320; i++) {
      const x = rnd() * 512;
      const y = rnd() * 512;
      const r = 28 + rnd() * 96;
      const shade = Math.floor(198 + rnd() * 38);
      const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
      grad.addColorStop(0, `rgba(${shade}, ${shade - 9}, ${shade - 22}, 0.16)`);
      grad.addColorStop(1, 'rgba(221, 211, 195, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      const hs = Math.floor(96 + rnd() * 64);
      const hgrad = hctx.createRadialGradient(x, y, 2, x, y, r * 0.65);
      hgrad.addColorStop(0, `rgba(${hs},${hs},${hs},0.18)`);
      hgrad.addColorStop(1, 'rgba(128,128,128,0)');
      hctx.fillStyle = hgrad;
      hctx.beginPath();
      hctx.arc(x, y, r * 0.65, 0, Math.PI * 2);
      hctx.fill();

      const rs = Math.floor(195 + rnd() * 48);
      rctx.fillStyle = `rgba(${rs},${rs},${rs},0.22)`;
      rctx.beginPath();
      rctx.arc(x, y, r * 0.45, 0, Math.PI * 2);
      rctx.fill();
    }
    // Delicate mineral micro-grain
    for (let i = 0; i < 4200; i++) {
      const x = rnd() * 512;
      const y = rnd() * 512;
      const a = 0.03 + rnd() * 0.055;
      ctx.fillStyle = rnd() > 0.5 ? `rgba(255,250,242,${a})` : `rgba(116,104,88,${a})`;
      ctx.fillRect(x, y, 1.5, 1.5);
    }
  }
  const limeMap = configureTex(limeCol, 3, 2, true);
  const limeNorm = configureTex(heightToNormalCanvas(limeHgt, 1.4), 3, 2, false);
  const limeRough = configureTex(limeRgh, 3, 2, false);

  const limewash = new THREE.MeshStandardMaterial({
    map: limeMap,
    normalMap: limeNorm,
    normalScale: new THREE.Vector2(0.55, 0.55), // grazing light catches real trowel strokes!
    roughnessMap: limeRough,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.7,
  });

  const limewashDouble = limewash.clone();
  limewashDouble.side = THREE.DoubleSide;

  const ceiling = new THREE.MeshStandardMaterial({
    map: limeMap,
    normalMap: limeNorm,
    normalScale: new THREE.Vector2(0.2, 0.2),
    color: new THREE.Color('#f1eae0'),
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.55,
  });

  // 2. Wide-Plank European White Oak Floor (rich grain, subtle knots, satin sheen + normalMap!)
  const oakFloorCol = makeCanvas(1024, 1024);
  const oakFloorHgt = makeCanvas(1024, 1024);
  const oakFloorRgh = makeCanvas(1024, 1024);
  {
    const ctx = oakFloorCol.getContext('2d');
    const hctx = oakFloorHgt.getContext('2d');
    const rctx = oakFloorRgh.getContext('2d');
    const rnd = seededRand(202);
    const planks = 7;
    const pw = 1024 / planks;

    ctx.fillStyle = '#c8ae8e';
    ctx.fillRect(0, 0, 1024, 1024);
    hctx.fillStyle = '#909090';
    hctx.fillRect(0, 0, 1024, 1024);
    rctx.fillStyle = '#848484';
    rctx.fillRect(0, 0, 1024, 1024);

    for (let p = 0; p < planks; p++) {
      const px = p * pw;
      const toneShift = (rnd() - 0.5) * 24;
      const rBase = 197 + toneShift;
      const gBase = 171 + toneShift * 0.88;
      const bBase = 139 + toneShift * 0.76;
      ctx.fillStyle = `rgb(${rBase | 0},${gBase | 0},${bBase | 0})`;
      ctx.fillRect(px, 0, pw, 1024);

      // Slight satin sheen difference plank-to-plank (huge realism boost!)
      const pRough = Math.floor(110 + rnd() * 44);
      rctx.fillStyle = `rgb(${pRough},${pRough},${pRough})`;
      rctx.fillRect(px, 0, pw, 1024);

      // Flowing cathedral wood fibers
      for (let s = 0; s < 170; s++) {
        const gx = px + rnd() * pw;
        const alpha = 0.04 + rnd() * 0.1;
        ctx.strokeStyle = rnd() > 0.34
          ? `rgba(104,76,48,${alpha})`
          : `rgba(238,220,196,${alpha * 0.75})`;
        ctx.lineWidth = 0.7 + rnd() * 2.4;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        const phase = rnd() * 6.28;
        for (let y = 0; y <= 1024; y += 96) {
          ctx.lineTo(gx + Math.sin(y * 0.008 + phase) * 5.2, y);
        }
        ctx.stroke();

        const hs = rnd() > 0.5 ? 118 : 148;
        hctx.strokeStyle = `rgba(${hs},${hs},${hs},${alpha * 1.15})`;
        hctx.lineWidth = 1.1;
        hctx.beginPath();
        hctx.moveTo(gx, 0);
        hctx.lineTo(gx + Math.sin(phase) * 3, 1024);
        hctx.stroke();
      }

      // Subtle natural oak knot
      if (rnd() > 0.45) {
        const kx = px + 26 + rnd() * (pw - 52);
        const ky = 120 + rnd() * 780;
        const kr = 4 + rnd() * 6;
        const kg = ctx.createRadialGradient(kx, ky, 1, kx, ky, kr * 2.2);
        kg.addColorStop(0, 'rgba(92,66,40,0.52)');
        kg.addColorStop(0.5, 'rgba(130,100,68,0.22)');
        kg.addColorStop(1, 'rgba(197,171,139,0)');
        ctx.fillStyle = kg;
        ctx.beginPath();
        ctx.ellipse(kx, ky, kr * 1.2, kr * 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Chamfered micro-bevel plank seams
      const seam = ctx.createLinearGradient(px - 2, 0, px + 6, 0);
      seam.addColorStop(0, 'rgba(65,48,30,0.62)');
      seam.addColorStop(0.5, 'rgba(85,64,42,0.35)');
      seam.addColorStop(1, 'rgba(220,198,170,0)');
      ctx.fillStyle = seam;
      ctx.fillRect(px, 0, 6, 1024);

      hctx.fillStyle = '#1d1d1d';
      hctx.fillRect(px, 0, 4, 1024);
      rctx.fillStyle = '#f0f0f0';
      rctx.fillRect(px, 0, 4, 1024);

      // Horizontal butt joint per plank
      const jointY = Math.floor(rnd() * 680 + 170);
      ctx.fillStyle = 'rgba(68,50,32,0.5)';
      ctx.fillRect(px, jointY, pw, 2.5);
      hctx.fillStyle = '#222222';
      hctx.fillRect(px, jointY, pw, 3.5);
    }
  }
  // 2B. Polished White & Warm-Grey Veined Marble Tile Floor (2x2 large-format slabs w/ fine grout)
  const marbleTileCol = makeCanvas(1024, 1024);
  const marbleTileHgt = makeCanvas(1024, 1024);
  const marbleTileRgh = makeCanvas(1024, 1024);
  {
    const ctx = marbleTileCol.getContext('2d');
    const hctx = marbleTileHgt.getContext('2d');
    const rctx = marbleTileRgh.getContext('2d');
    const rnd = seededRand(812);
    const tileSz = 512;
    const baseTones = ['#f3efe9', '#ece8e1', '#f0ece5', '#e9e5de'];

    hctx.fillStyle = '#d4d4d4';
    hctx.fillRect(0, 0, 1024, 1024);
    rctx.fillStyle = '#343434'; // polished marble faces (~0.20 raw * material roughness)
    rctx.fillRect(0, 0, 1024, 1024);

    for (let ty = 0; ty < 2; ty++) {
      for (let tx = 0; tx < 2; tx++) {
        const ox = tx * tileSz;
        const oy = ty * tileSz;
        ctx.save();
        ctx.beginPath();
        ctx.rect(ox, oy, tileSz, tileSz);
        ctx.clip();

        // Subtle warm-alabaster base with gentle tonal variation per tile
        ctx.fillStyle = baseTones[(ty * 2 + tx) % baseTones.length];
        ctx.fillRect(ox, oy, tileSz, tileSz);

        // Soft mineral clouding blotches
        for (let c = 0; c < 14; c++) {
          const cx = ox + rnd() * tileSz;
          const cy = oy + rnd() * tileSz;
          const cr = 70 + rnd() * 145;
          const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, cr);
          const warm = rnd() > 0.42;
          g.addColorStop(0.0, warm ? 'rgba(206, 198, 186, 0.22)' : 'rgba(182, 180, 176, 0.18)');
          g.addColorStop(1.0, 'rgba(240, 236, 230, 0.0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(cx, cy, cr, 0, Math.PI * 2);
          ctx.fill();
        }

        // Organic primary & secondary meandering warm-grey marble veins
        const angle = (tx + ty) % 2 === 0 ? 0.52 + (rnd() - 0.5) * 0.25 : -0.48 + (rnd() - 0.5) * 0.25;
        const drawVein = (startY, width, alpha, col) => {
          ctx.save();
          ctx.strokeStyle = col;
          ctx.globalAlpha = alpha;
          ctx.lineWidth = width;
          ctx.lineCap = 'round';
          ctx.beginPath();
          const ph1 = rnd() * Math.PI * 2;
          const ph2 = rnd() * Math.PI * 2;
          let py = startY;
          for (let s = -40; s <= tileSz + 60; s += 16) {
            const wave = Math.sin(s * 0.013 + ph1) * 34 + Math.cos(s * 0.031 + ph2) * 14;
            const px = ox + s;
            const yy = oy + py + (s - tileSz / 2) * Math.tan(angle) * 0.55 + wave;
            if (s === -40) ctx.moveTo(px, yy);
            else ctx.lineTo(px, yy);
          }
          ctx.stroke();
          ctx.restore();
        };

        // Bold soft mineral veins
        for (let v = 0; v < 3; v++) {
          const sy = 80 + rnd() * 350;
          drawVein(sy, 14 + rnd() * 16, 0.10 + rnd() * 0.08, '#9e978d');
          drawVein(sy + (rnd() - 0.5) * 18, 3.0 + rnd() * 3.5, 0.26 + rnd() * 0.16, '#888078');
        }
        // Fine branching hairline veins
        for (let v = 0; v < 6; v++) {
          const sy = 20 + rnd() * 470;
          drawVein(sy, 0.9 + rnd() * 1.6, 0.18 + rnd() * 0.18, '#7a736b');
        }

        // Subtle gloss variation across polished stone face
        for (let g = 0; g < 6; g++) {
          const gx = ox + rnd() * tileSz;
          const gy = oy + rnd() * tileSz;
          const gr = 60 + rnd() * 110;
          const rg = rctx.createRadialGradient(gx, gy, 8, gx, gy, gr);
          rg.addColorStop(0.0, rnd() > 0.5 ? 'rgba(34, 34, 34, 0.55)' : 'rgba(66, 66, 66, 0.45)');
          rg.addColorStop(1.0, 'rgba(52, 52, 52, 0.0)');
          rctx.fillStyle = rg;
          rctx.beginPath();
          rctx.arc(gx, gy, gr, 0, Math.PI * 2);
          rctx.fill();
        }
        ctx.restore();
      }
    }

    // Crisp razor-thin rectified warm-grey grout lines + beveled tile edges
    const drawGrout = (isHoriz, pos) => {
      const gw = 5;
      const half = Math.floor(gw / 2);
      ctx.fillStyle = '#aba59c';
      hctx.fillStyle = '#242424';
      rctx.fillStyle = '#e4e4e4'; // matte grout contrasts cleanly with glossy marble!
      if (isHoriz) {
        ctx.fillRect(0, pos - half, 1024, gw);
        hctx.fillRect(0, pos - half - 2, 1024, gw + 4);
        rctx.fillRect(0, pos - half, 1024, gw);
        // Subtle chamfer highlight beside grout
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.fillRect(0, pos + half + 1, 1024, 2);
      } else {
        ctx.fillRect(pos - half, 0, gw, 1024);
        hctx.fillRect(pos - half - 2, 0, gw + 4, 1024);
        rctx.fillRect(pos - half, 0, gw, 1024);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.fillRect(pos + half + 1, 0, 2, 1024);
      }
    };
    drawGrout(true, 0);
    drawGrout(true, 512);
    drawGrout(false, 0);
    drawGrout(false, 512);
  }
  const oakFloor = new THREE.MeshPhysicalMaterial({
    map: configureTex(marbleTileCol, 5.2, 4.2, true),
    normalMap: configureTex(heightToNormalCanvas(marbleTileHgt, 1.8), 5.2, 4.2, false),
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: configureTex(marbleTileRgh, 5.2, 4.2, false),
    roughness: 0.34,
    metalness: 0.02,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.38,
  });
  oakFloor.map.offset.set(0.0, 0.0);
  oakFloor.normalMap.offset.set(0.0, 0.0);
  oakFloor.roughnessMap.offset.set(0.0, 0.0);
  applyMacroVariation(oakFloor, 0.24, 0.06);

  // 3. Architectural White Oak Joinery (cabinets, floating stair treads, slats, headboard, doors)
  const oakJoinCol = makeCanvas(512, 512);
  const oakJoinHgt = makeCanvas(512, 512);
  {
    const ctx = oakJoinCol.getContext('2d');
    const hctx = oakJoinHgt.getContext('2d');
    const rnd = seededRand(303);
    ctx.fillStyle = '#bc9972';
    ctx.fillRect(0, 0, 512, 512);
    hctx.fillStyle = '#888888';
    hctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 260; i++) {
      const x = rnd() * 512;
      const a = 0.045 + rnd() * 0.11;
      ctx.strokeStyle = rnd() > 0.3
        ? `rgba(84,58,34,${a})`
        : `rgba(226,200,164,${a * 0.8})`;
      ctx.lineWidth = 0.9 + rnd() * 2.1;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + (rnd() - 0.5) * 18, 170, x + (rnd() - 0.5) * 18, 340, x, 512);
      ctx.stroke();

      hctx.strokeStyle = `rgba(110,110,110,${a})`;
      hctx.lineWidth = 1;
      hctx.stroke();
    }
  }
  const oakJoinNorm = configureTex(heightToNormalCanvas(oakJoinHgt, 1.3), 1, 2, false);
  const oakWood = new THREE.MeshPhysicalMaterial({
    map: configureTex(oakJoinCol, 1, 2, true),
    normalMap: oakJoinNorm,
    normalScale: new THREE.Vector2(0.38, 0.38),
    roughness: 0.44,
    metalness: 0.02,
    clearcoat: 0.18,
    clearcoatRoughness: 0.44,
    envMapIntensity: 1.05,
  });

  const oakWoodDark = new THREE.MeshPhysicalMaterial({
    map: configureTex(oakJoinCol, 1, 2, true),
    normalMap: oakJoinNorm,
    normalScale: new THREE.Vector2(0.36, 0.36),
    color: new THREE.Color('#c8b296'),
    roughness: 0.46,
    metalness: 0.03,
    clearcoat: 0.2,
    clearcoatRoughness: 0.42,
    envMapIntensity: 1.05,
  });

  // 4. Honed Taj Mahal Quartzite Marble (kitchen waterfall island + backsplash) with soft clearcoat!
  const marbleCol = makeCanvas(1024, 1024);
  const marbleHgt = makeCanvas(1024, 1024);
  const marbleRgh = makeCanvas(1024, 1024);
  {
    const ctx = marbleCol.getContext('2d');
    const hctx = marbleHgt.getContext('2d');
    const rctx = marbleRgh.getContext('2d');
    const rnd = seededRand(404);
    ctx.fillStyle = '#dbd0c2';
    ctx.fillRect(0, 0, 1024, 1024);
    hctx.fillStyle = '#909090';
    hctx.fillRect(0, 0, 1024, 1024);
    rctx.fillStyle = '#484848';
    rctx.fillRect(0, 0, 1024, 1024);

    for (let i = 0; i < 210; i++) {
      const x = rnd() * 1024;
      const y = rnd() * 1024;
      const r = 40 + rnd() * 150;
      const shade = 190 + Math.floor(rnd() * 48);
      const grad = ctx.createRadialGradient(x, y, 5, x, y, r);
      grad.addColorStop(0, `rgba(${shade}, ${shade - 10}, ${shade - 24}, 0.22)`);
      grad.addColorStop(1, 'rgba(219,208,194,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Delicate layered quartzite veins
    for (let v = 0; v < 34; v++) {
      ctx.strokeStyle = v % 3 === 0
        ? `rgba(112, 92, 74, ${0.22 + rnd() * 0.24})`
        : v % 4 === 0
        ? `rgba(182, 160, 128, ${0.18 + rnd() * 0.16})`
        : `rgba(242, 236, 226, ${0.28 + rnd() * 0.2})`;
      ctx.lineWidth = v % 5 === 0 ? 3 + rnd() * 4.5 : 0.8 + rnd() * 2.2;
      ctx.beginPath();
      let x = -40 + rnd() * 260;
      let y = rnd() * 1024;
      ctx.moveTo(x, y);
      for (let step = 0; step < 14; step++) {
        x += 75 + rnd() * 45;
        y += (rnd() - 0.6) * 80;
        ctx.lineTo(x, y);
      }
      ctx.stroke();

      hctx.strokeStyle = 'rgba(115,115,115,0.28)';
      hctx.lineWidth = 2;
      hctx.stroke();
      rctx.strokeStyle = 'rgba(110,110,110,0.4)';
      rctx.lineWidth = 3;
      rctx.stroke();
    }
  }
  const marble = new THREE.MeshPhysicalMaterial({
    map: configureTex(marbleCol, 1.3, 1.3, true),
    normalMap: configureTex(heightToNormalCanvas(marbleHgt, 1.0), 1.3, 1.3, false),
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughnessMap: configureTex(marbleRgh, 1.3, 1.3, false),
    roughness: 0.22,
    metalness: 0.03,
    clearcoat: 0.42,
    clearcoatRoughness: 0.26,
    envMapIntensity: 1.25,
  });

  // 5. Honed Travertine (coffee table, stone planter, patio pavers)
  const travCol = makeCanvas(512, 512);
  const travHgt = makeCanvas(512, 512);
  {
    const ctx = travCol.getContext('2d');
    const hctx = travHgt.getContext('2d');
    const rnd = seededRand(505);
    ctx.fillStyle = '#d4c8b6';
    ctx.fillRect(0, 0, 512, 512);
    hctx.fillStyle = '#909090';
    hctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 460; i++) {
      const y = rnd() * 512;
      const h = 1 + rnd() * 4.5;
      ctx.fillStyle = rnd() > 0.45
        ? `rgba(156,142,122,${0.08 + rnd() * 0.16})`
        : `rgba(236,228,216,${0.12 + rnd() * 0.14})`;
      ctx.fillRect(0, y, 512, h);
      hctx.fillStyle = rnd() > 0.5 ? 'rgba(110,110,110,0.22)' : 'rgba(165,165,165,0.16)';
      hctx.fillRect(0, y, 512, h);
    }
  }
  const travNorm = configureTex(heightToNormalCanvas(travHgt, 1.8), 2, 2, false);
  const travertine = new THREE.MeshStandardMaterial({
    map: configureTex(travCol, 2, 2, true),
    normalMap: travNorm,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.68,
    metalness: 0.02,
  });

  const patio = new THREE.MeshStandardMaterial({
    map: configureTex(travCol, 7, 5, true),
    normalMap: travNorm,
    normalScale: new THREE.Vector2(0.35, 0.35),
    color: new THREE.Color('#dbd3c5'),
    roughness: 0.82,
  });

  // Polished microcement / limestone foyer threshold (subtle satin clearcoat!)
  const microcement = new THREE.MeshPhysicalMaterial({
    map: limeMap,
    normalMap: limeNorm,
    normalScale: new THREE.Vector2(0.18, 0.18),
    color: new THREE.Color('#c6c0b6'),
    roughness: 0.42,
    metalness: 0.03,
    clearcoat: 0.25,
    clearcoatRoughness: 0.38,
    envMapIntensity: 0.9,
  });

  // 6. Woven Jute / Bouclé Rug (with deep tactile normalMap!)
  const rugCol = makeCanvas(512, 512);
  const rugHgt = makeCanvas(512, 512);
  {
    const ctx = rugCol.getContext('2d');
    const hctx = rugHgt.getContext('2d');
    const rnd = seededRand(606);
    ctx.fillStyle = '#cfc2af';
    ctx.fillRect(0, 0, 512, 512);
    hctx.fillStyle = '#6e6e6e';
    hctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 6) {
      for (let x = 0; x < 512; x += 12) {
        const shift = (y / 6) % 2 === 0 ? 0 : 6;
        const c = 192 + Math.floor((rnd() - 0.5) * 26);
        ctx.fillStyle = `rgb(${c},${c - 11},${c - 26})`;
        ctx.fillRect((x + shift) % 512, y, 10, 4.5);
        hctx.fillStyle = rnd() > 0.45 ? '#dcdcdc' : '#404040';
        hctx.fillRect((x + shift) % 512, y, 10, 4.5);
      }
    }
  }
  const rug = new THREE.MeshPhysicalMaterial({
    map: configureTex(rugCol, 4.5, 3.5, true),
    normalMap: configureTex(heightToNormalCanvas(rugHgt, 2.8), 4.5, 3.5, false),
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.96,
    sheen: 0.45,
    sheenRoughness: 0.9,
    sheenColor: new THREE.Color('#efe5d6'),
  });

  // 7. Oatmeal Linen & Cream Bedding (MeshPhysicalMaterial with soft fabric sheen!)
  const linenCol = makeCanvas(256, 256);
  const linenHgt = makeCanvas(256, 256);
  {
    const ctx = linenCol.getContext('2d');
    const hctx = linenHgt.getContext('2d');
    const rnd = seededRand(707);
    ctx.fillStyle = '#e0d6c8';
    ctx.fillRect(0, 0, 256, 256);
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 256; i += 2) {
      const a = 0.05 + rnd() * 0.09;
      ctx.fillStyle = `rgba(138,124,104,${a})`;
      ctx.fillRect(i, 0, 1, 256);
      ctx.fillRect(0, i, 256, 1);
      hctx.fillStyle = `rgba(195,195,195,${a * 1.6})`;
      hctx.fillRect(i, 0, 1, 256);
      hctx.fillRect(0, i, 256, 1);
    }
  }
  const linenMap = configureTex(linenCol, 3, 3, true);
  const linenNorm = configureTex(heightToNormalCanvas(linenHgt, 1.8), 3, 3, false);

  const linen = new THREE.MeshPhysicalMaterial({
    map: linenMap,
    normalMap: linenNorm,
    normalScale: new THREE.Vector2(0.72, 0.72), // tactile woven fabric weave!
    roughness: 0.94,
    sheen: 0.72,
    sheenRoughness: 0.86,
    sheenColor: new THREE.Color('#f4ebdc'),
    envMapIntensity: 0.72,
  });

  const linenCream = new THREE.MeshPhysicalMaterial({
    map: linenMap,
    normalMap: linenNorm,
    normalScale: new THREE.Vector2(0.68, 0.68),
    color: new THREE.Color('#f3ede3'),
    roughness: 0.95,
    sheen: 0.78,
    sheenRoughness: 0.84,
    sheenColor: new THREE.Color('#fffaf2'),
    envMapIntensity: 0.78,
  });

  const curtain = new THREE.MeshPhysicalMaterial({
    map: configureTex(linenCol, 2, 4, true),
    color: new THREE.Color('#e8dfd2'),
    roughness: 0.95,
    sheen: 0.55,
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
  });

  // 8. Architectural Metals & Crisp Fresnel Glass
  const blackSteel = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1d1e20'),
    roughness: 0.36,
    metalness: 0.86,
    envMapIntensity: 1.25,
  });

  const brushedBronze = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#735f48'),
    roughness: 0.28,
    metalness: 0.9,
    envMapIntensity: 1.35,
  });

  // Architectural low-iron glass with subtle micro-dust roughness map, thickness feel & crisp Fresnel reflection!
  const glassDust = makeCanvas(512, 512);
  {
    const gctx = glassDust.getContext('2d');
    const rnd = seededRand(808);
    gctx.fillStyle = '#181818';
    gctx.fillRect(0, 0, 512, 512);
    // Faint edge dust & soft organic smudges catching oblique sunlight
    for (let i = 0; i < 65; i++) {
      const x = rnd() * 512;
      const y = rnd() * 512;
      const r = 18 + rnd() * 55;
      const gr = gctx.createRadialGradient(x, y, 2, x, y, r);
      gr.addColorStop(0, 'rgba(95,95,95,0.22)');
      gr.addColorStop(1, 'rgba(24,24,24,0)');
      gctx.fillStyle = gr;
      gctx.beginPath();
      gctx.arc(x, y, r, 0, Math.PI * 2);
      gctx.fill();
    }
    for (let i = 0; i < 900; i++) {
      gctx.fillStyle = `rgba(140,140,140,${0.06 + rnd() * 0.14})`;
      gctx.fillRect(rnd() * 512, rnd() * 512, 1.5, 1.5);
    }
  }
  // Fast crisp low-iron Fresnel glass by default (transmission toggled ON only in High quality preset for GPU safety!)
  const glass = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e6efeb'),
    roughnessMap: configureTex(glassDust, 2, 2, false),
    transmission: 0.0,
    thickness: 0.045,
    attenuationColor: new THREE.Color('#d8e6df'),
    attenuationDistance: 2.6,
    transparent: true,
    opacity: 0.16,
    roughness: 0.08,
    metalness: 0.04,
    ior: 1.52,
    reflectivity: 0.96,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.75,
    depthWrite: false,
  });

  const ceramic = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#bcb09d'),
    roughness: 0.62,
    metalness: 0.02,
    clearcoat: 0.18,
    clearcoatRoughness: 0.5,
  });

  const ceramicDark = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#6b5b49'),
    roughness: 0.55,
    metalness: 0.04,
    clearcoat: 0.2,
    clearcoatRoughness: 0.45,
  });

  const paperLamp = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f5ead6'),
    emissive: new THREE.Color('#ffbe6d'),
    emissiveIntensity: 0.35,
    roughness: 0.92,
  });

  const ledWarm = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fff2d4'),
    emissive: new THREE.Color('#ffb55b'),
    emissiveIntensity: 0.9,
    roughness: 0.4,
  });

  const grassSoil = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#586548'),
    roughness: 0.98,
  });

  // Real alpha-masked slender Mediterranean olive foliage sprig material!
  const oliveSprig = new THREE.MeshStandardMaterial({
    map: getOliveLeafTexture(),
    alphaTest: 0.35,
    roughness: 0.78,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const treeBark = new THREE.MeshStandardMaterial({
    map: oakJoinCol ? configureTex(oakJoinCol, 1, 2, true) : null,
    color: new THREE.Color('#7a6b58'),
    roughness: 0.94,
  });

  const rattan = new THREE.MeshStandardMaterial({
    map: configureTex(rugCol, 2.5, 2.5, true),
    normalMap: configureTex(heightToNormalCanvas(rugHgt, 2.4), 2.5, 2.5, false),
    normalScale: new THREE.Vector2(0.7, 0.7),
    color: new THREE.Color('#cca97c'),
    roughness: 0.82,
  });

  return {
    limewash,
    limewashDouble,
    ceiling,
    oakFloor,
    oakWood,
    oakWoodDark,
    marble,
    travertine,
    patio,
    microcement,
    rug,
    linen,
    linenCream,
    curtain,
    blackSteel,
    brushedBronze,
    glass,
    ceramic,
    ceramicDark,
    paperLamp,
    ledWarm,
    grassSoil,
    oliveSprig,
    treeBark,
    rattan,
  };
}

// Phase 1 Upgrade: Hot-swap canvas textures with real photo-scanned CC0 Poly Haven PBR maps!
export function applyScannedTextures(mats, maxAnisotropy = GLOBAL_MAX_ANISO) {
  const loader = new THREE.TextureLoader();

  const loadSet = (folder, rx, ry, onReady) => {
    const setup = (tex, isColor) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(rx, ry);
      tex.anisotropy = maxAnisotropy;
      tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      return tex;
    };
    const p = (file, isColor) =>
      new Promise((resolve) => {
        loader.load(
          `./public/textures/${folder}/${file}`,
          (t) => resolve(setup(t, isColor)),
          undefined,
          () => resolve(null)
        );
      });
    Promise.all([p('Diffuse.jpg', true), p('nor_gl.jpg', false), p('Rough.jpg', false)]).then(
      ([map, normalMap, roughnessMap]) => {
        if (map || normalMap || roughnessMap) onReady({ map, normalMap, roughnessMap });
      }
    );
  };

  // 1. Artisan beige limewash plaster walls & ceilings
  loadSet('beige_wall_001', 3.5, 2.2, ({ map, normalMap, roughnessMap }) => {
    for (const m of [mats.limewash, mats.limewashDouble]) {
      if (map) { m.map = map; m.color.set('#f2ece2'); }
      if (normalMap) { m.normalMap = normalMap; m.normalScale.set(0.75, 0.75); }
      if (roughnessMap) { m.roughnessMap = roughnessMap; m.roughness = 0.94; }
      m.needsUpdate = true;
    }
    if (map) { mats.ceiling.map = map; mats.ceiling.color.set('#f5f0e7'); }
    if (normalMap) { mats.ceiling.normalMap = normalMap; mats.ceiling.normalScale.set(0.32, 0.32); }
    if (roughnessMap) { mats.ceiling.roughnessMap = roughnessMap; mats.ceiling.roughness = 0.95; }
    mats.ceiling.needsUpdate = true;
  });

  // 2. Indoor floor keeps our polished white & warm-grey veined marble tile slabs (skip wood overwrite!)

  // 3. Real scanned white oak veneer (cabinets, floating stair treads, slats, headboard, doors)
  loadSet('white_oak_veneer', 1.4, 2.0, ({ map, normalMap, roughnessMap }) => {
    if (map) { mats.oakWood.map = map; mats.oakWood.color.set('#eadbc6'); }
    if (normalMap) { mats.oakWood.normalMap = normalMap; mats.oakWood.normalScale.set(0.68, 0.68); }
    if (roughnessMap) { mats.oakWood.roughnessMap = roughnessMap; mats.oakWood.roughness = 0.54; }
    mats.oakWood.clearcoat = 0.18;
    mats.oakWood.envMapIntensity = 1.05;
    mats.oakWood.needsUpdate = true;

    if (map) { mats.oakWoodDark.map = map; mats.oakWoodDark.color.set('#b8a082'); }
    if (normalMap) mats.oakWoodDark.normalMap = normalMap;
    if (roughnessMap) mats.oakWoodDark.roughnessMap = roughnessMap;
    mats.oakWoodDark.clearcoat = 0.2;
    mats.oakWoodDark.needsUpdate = true;
  });

  // 4. Real scanned honed marble (kitchen waterfall island, backsplash, divider countertop)
  loadSet('marble_01', 1.2, 1.2, ({ map, normalMap, roughnessMap }) => {
    if (map) { map.offset.set(0.08, 0.14); mats.marble.map = map; mats.marble.color.set('#efe5d6'); }
    if (normalMap) { normalMap.offset.set(0.08, 0.14); mats.marble.normalMap = normalMap; mats.marble.normalScale.set(0.3, 0.3); }
    if (roughnessMap) { roughnessMap.offset.set(0.08, 0.14); mats.marble.roughnessMap = roughnessMap; mats.marble.roughness = 0.24; }
    mats.marble.clearcoat = 0.62;
    mats.marble.clearcoatRoughness = 0.18;
    mats.marble.envMapIntensity = 1.45;
    mats.marble.needsUpdate = true;
  });

  // 5. Real scanned woven bouclé fabric (larger repeat + offset + macro tonal variation reduces tiling!)
  loadSet('wool_boucle', 2.8, 2.4, ({ map, normalMap, roughnessMap }) => {
    for (const [m, tint, ns, ox, oy, mStr] of [
      [mats.rug, '#e6dac8', 1.05, 0.17, 0.31, 0.18],
      [mats.linen, '#e6ddd0', 0.85, 0.29, 0.13, 0.14],
      [mats.linenCream, '#f6f1e8', 0.78, 0.41, 0.27, 0.12],
    ]) {
      if (map) { const mc = map.clone(); mc.offset.set(ox, oy); mc.needsUpdate = true; m.map = mc; m.color.set(tint); }
      if (normalMap) { const nc = normalMap.clone(); nc.offset.set(ox, oy); nc.needsUpdate = true; m.normalMap = nc; m.normalScale.set(ns, ns); }
      if (roughnessMap) { const rc = roughnessMap.clone(); rc.offset.set(ox, oy); rc.needsUpdate = true; m.roughnessMap = rc; m.roughness = 0.96; }
      applyMacroVariation(m, 0.85, mStr);
      m.needsUpdate = true;
    }
  });

  // 6. Real scanned sandstone/travertine courtyard pavers
  loadSet('large_sandstone_blocks_01', 4.5, 3.2, ({ map, normalMap, roughnessMap }) => {
    if (map) { mats.patio.map = map; mats.patio.color.set('#e5dccd'); }
    if (normalMap) { mats.patio.normalMap = normalMap; mats.patio.normalScale.set(0.95, 0.95); }
    if (roughnessMap) { mats.patio.roughnessMap = roughnessMap; mats.patio.roughness = 0.9; }
    mats.patio.needsUpdate = true;
  });
}
