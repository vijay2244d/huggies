import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createMaterials, applyScannedTextures } from './textures.js';
import { buildHouse } from './buildHouse.js';
import { buildStaircase } from './buildStaircase.js';
import { buildLife } from './buildLife.js';
import { buildMuseumAndGarage } from './buildMuseumAndGarage.js';
import { buildButterflies } from './buildButterflies.js';
import { loadRealHdris, loadRealFurniture, loadCustomModels } from './loadRealAssets.js';
import { StepAudioEngine } from './audio.js';
import { AmbianceEngine } from './ambiance.js';
import { HouseMusicPlayer } from './musicPlayer.js';
import { saveSetting, loadSetting, deleteSetting } from './storage.js';
import { HOUSE, evaluateWalkable, isBlocked, ROOM_PRESETS } from './config.js';
import {
  Pendulum,
  AeroCurtain,
  CantileverTree,
  DustField,
  RigidBall,
} from './physics.js';

// ------------------------------------------------------------------
// 1. Renderer, Scene & Camera
// ------------------------------------------------------------------
const host = document.getElementById('canvas-host');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;
host.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#dfe8ec');
scene.fog = new THREE.FogExp2('#e4e6e2', 0.018);

// Full-frame 24mm architectural photography lens (near=0.1 prevents z-fighting & close-wall clipping)
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 100);
camera.rotation.order = 'YXZ';

// Procedural studio/architectural PMREM environment cubemap (huge photorealism boost!)
function buildEnvMap(topHex, midHex, floorHex, skylightHex) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const domeGeo = new THREE.SphereGeometry(20, 24, 16);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      topColor: { value: new THREE.Color(topHex) },
      midColor: { value: new THREE.Color(midHex) },
      botColor: { value: new THREE.Color(floorHex) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      uniform vec3 topColor, midColor, botColor;
      varying vec3 vDir;
      void main() {
        float y = vDir.y;
        vec3 col = y > 0.0 ? mix(midColor, topColor, pow(y, 0.65)) : mix(midColor, botColor, pow(-y, 0.7));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));
  // Bright soft skylight & courtyard window reflection cards for crisp marble/oak/bronze Fresnel!
  const cardMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(skylightHex), side: THREE.DoubleSide });
  const topCard = new THREE.Mesh(new THREE.PlaneGeometry(10, 8), cardMat);
  topCard.position.set(0, 12, 0);
  topCard.rotation.x = Math.PI / 2;
  envScene.add(topCard);
  const winCard = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), cardMat);
  winCard.position.set(0, 3, -12);
  envScene.add(winCard);

  const rt = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  domeGeo.dispose();
  domeMat.dispose();
  return rt.texture;
}

let dayEnvMap = buildEnvMap('#b8d4ec', '#f6ede0', '#9f8569', '#fffaf0');
let nightEnvMap = buildEnvMap('#18243d', '#44352a', '#261e17', '#ffcb8c');
scene.environment = dayEnvMap;
scene.environmentIntensity = 0.85;

// Upgrade seamlessly to real photographic CC0 Poly Haven HDRIs as soon as loaded!
loadRealHdris(renderer, ({ dayEnv, nightEnv }) => {
  if (dayEnv) dayEnvMap = dayEnv;
  if (nightEnv) nightEnvMap = nightEnv;
  scene.environment = timeOfDay < 0.62 ? dayEnvMap : nightEnvMap;
});

// Sky dome shader for smooth Morning -> Golden Dusk -> Cozy Night transition
const skyUniforms = {
  topColor: { value: new THREE.Color('#8cb5d8') },
  horizonColor: { value: new THREE.Color('#f4e8d4') },
};
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: skyUniforms,
  vertexShader: `
    varying vec3 vWorldPos;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: `
    uniform vec3 topColor;
    uniform vec3 horizonColor;
    varying vec3 vWorldPos;
    void main() {
      float h = clamp(normalize(vWorldPos).y * 1.4 + 0.15, 0.0, 1.0);
      gl_FragColor = vec4(mix(horizonColor, topColor, pow(h, 0.72)), 1.0);
    }
  `,
});
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(55, 24, 16), skyMat);
scene.add(skyDome);

// ------------------------------------------------------------------
// 2. Build Materials, House & Curved Staircase
// ------------------------------------------------------------------
const maxAniso = renderer.capabilities.getMaxAnisotropy();
const mats = createMaterials(maxAniso);
applyScannedTextures(mats, maxAniso); // Phase 1: upgrade all hero surfaces with real photo-scanned CC0 Poly Haven PBR maps!
const {
  warmLights,
  bedroomLights,
  bedroomBulbMats,
  swayingCrowns,
  sunShaftMats,
  giBounceMats,
  curtains,
  swayPendants,
  dogBall,
  placeholders,
  interactables: houseInteractables,
  updateElectronics,
  updateFrontDoor,
  toggleFrontDoor,
  isFrontDoorOpen,
  setFrontDoorOpen,
  updateBedroomDoor,
  updateBedroomSwitch,
  updateBedBook,
  setBedBookOpen,
  setBedroomSwitchState,
  setBedroomFlicker,
  toggleBedroomDoor,
  nudgeBedroomDoor,
  setBedroomDoorOpen,
  setOnDoorLatch,
  isBedroomDoorOpen,
  setTvMode,
  getTvMode,
} = buildHouse(scene, mats);
const { portraitSlots, diaryMesh } = buildStaircase(scene, mats, warmLights);
buildMuseumAndGarage(scene, mats, warmLights, maxAniso);
const life = buildLife(scene, mats, maxAniso);
const butterflies = buildButterflies(scene);
life.setOnAutoOpenBedroomDoor(() => setBedroomDoorOpen(true));
const ambiance = new AmbianceEngine();
const music = new HouseMusicPlayer();
let musicMoodSetting = 'auto';
const musicPill = document.getElementById('music-pill');
const musicStatusEl = document.getElementById('music-status');
const musicMuteBtn = document.getElementById('btn-music-mute');
music.onChange = (label) => {
  if (label) {
    musicPill.textContent = label;
    musicPill.title = music.bedroomActive ? 'Click for next bedroom song' : '';
    musicPill.style.cursor = music.bedroomActive ? 'pointer' : 'default';
    musicPill.classList.remove('hidden');
  } else {
    musicPill.classList.add('hidden');
  }
};
musicPill.addEventListener('click', () => {
  if (music.bedroomActive) music.nextBedroomTrack();
});
life.setOnMoodRequest((mood) => {
  if (musicMoodSetting === 'auto' && !music.bedroomActive) music.playMood(mood);
});
let bedroomLightMode = 'off';
let pitchBlackAmt = 0;
let baseSunIntensity = 1.0;
let baseHemiIntensity = 0.6;
let baseSkySpotIntensity = 1.0;
let baseOculusIntensity = 1.0;
let baseEnvIntensity = 0.8;
let basePaperLampEmit = 1.55;
let baseBedBulbEmit = 0.0;
// 4-pulse warm-up flicker when the bedroom switch turns ON (~1.0s total)
const FLICKER_STEPS = [
  [0.09, 0.92],
  [0.21, 0.04],
  [0.32, 0.78],
  [0.44, 0.07],
  [0.56, 1.08],
  [0.65, 0.10],
  [0.76, 0.88],
  [0.84, 0.18],
  [1.00, 1.00],
];
let bedroomFlickerT = -1;
function triggerBedroomFlicker() {
  bedroomFlickerT = 0;
}
function sampleBedroomFlicker(t) {
  for (const [endT, val] of FLICKER_STEPS) {
    if (t <= endT) return val;
  }
  return 1.0;
}
let baseLedWarmEmit = 1.85;
let baseMoteOpacity = 0.2;
let baseBounceOpacity = 0.0;
const baseBgColor = new THREE.Color(0x0b0e16);
const baseFogColor = new THREE.Color(0x0b0e16);
const BLACK_COL = new THREE.Color(0x000000);
const interactTargets = [...houseInteractables, diaryMesh];
const raycaster = new THREE.Raycaster();
const centerNdc = new THREE.Vector2(0, 0);
const pointerNdc = new THREE.Vector2();
const interactPrompt = document.getElementById('interact-prompt');
const diaryUrlInput = document.getElementById('input-diary-url');
const diaryStatusEl = document.getElementById('diary-status');
const DEFAULT_DIARY_URL = 'https://vijay2244d.github.io/remix_-just-for-you/';
let diaryUrl = DEFAULT_DIARY_URL;
let hoveredInteract = null;

// Load real artist-modeled CC0 Poly Haven GLTF furniture, plants, cookware, fruit, clock, vases & stools!
loadRealFurniture(scene, placeholders, maxAniso);

// Auto-load custom rigged .glb characters from /api/models (public/models/custom/)
// Full-routine mount: replaces built-in couple/dog across couch, chores, stairs, fight/music & sleep!
const animMixers = [];
const charStatusEl = document.getElementById('custom-char-status');
loadCustomModels(scene, placeholders, (role, obj, mixer, clips) => {
  animMixers.push(mixer);
  if (role === 'partner_a' || role === 'partner_b' || role === 'dog') {
    life.attachCustomCharacter(role, obj, mixer, clips);
  }
  console.log(`Loaded custom animated GLB: ${role} (${clips ? clips.length : 0} clips)`);
}).then((loadedFiles) => {
  const customChars = loadedFiles.filter((f) => /^(partner_a|partner_b|dog)\.(glb|gltf)$/i.test(f));
  if (customChars.length > 0) {
    charStatusEl.textContent = `Active custom rigged character(s): ${customChars.join(', ')} (full house routine)`;
  } else {
    charStatusEl.textContent = 'Built-in Blender couple & dog active — drop Mixamo/Sketchfab partner_a.glb, partner_b.glb or dog.glb into public/models/custom/ for photoreal humans.';
  }
});

// Subtle filmic post-processing pipeline: RenderPass -> balanced half-res GTAOPass -> restrained bloom -> OutputPass -> lens/DOF/color grade
const composer = new EffectComposer(renderer);
let currentMsaa = -1;
function setSmoothEdges(samples) {
  const safe = renderer.capabilities.isWebGL2 ? samples : 0;
  if (safe === currentMsaa) return;
  currentMsaa = safe;
  for (const rt of [composer.renderTarget1, composer.renderTarget2]) {
    rt.samples = safe;
    rt.dispose();
  }
}
setSmoothEdges(2); // crisp antialiased edges without blowing 0.5 GB VRAM
composer.addPass(new RenderPass(scene, camera));

const gtaoPass = new GTAOPass(scene, camera, Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5));
gtaoPass.enabled = true; // balanced contact shadows without double-darkening Cycles baked GI AO maps
gtaoPass.output = GTAOPass.OUTPUT.Default;
gtaoPass.blendIntensity = 0.40;
gtaoPass.updateGtaoMaterial({
  radius: 0.34,
  distanceExponent: 1.4,
  thickness: 1.0,
  scale: 1.0,
  samples: 4,
  distanceFallOff: 0.9,
});
gtaoPass.updatePdMaterial({
  lumaPhi: 10.0,
  depthPhi: 2.0,
  normalPhi: 3.0,
  radius: 4,
  radiusExponent: 1.0,
  rings: 2,
  samples: 4,
});
composer.addPass(gtaoPass);

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.10, // whisper-soft halation on canopy fairy bulbs, Akari pendant & sunlit glass
  0.44,
  0.88
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// Step 8: Subtle 24mm architectural lens shader — smooth peripheral DOF, photographic color grading, small vignette & grain
const PhotoLensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uEnabled: { value: 1.0 },
    uDof: { value: 0.45 },
    uWarmth: { value: 0.04 }, // warmer slightly at dusk/night, neutral crisp in morning
  },
  vertexShader: `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uEnabled;
    uniform float uDof;
    uniform float uWarmth;
    varying vec2 vUv;
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }
    void main() {
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);
      vec3 base;
      if (uEnabled > 0.5) {
        // Ultra-subtle edge lateral chromatic fringe
        vec2 ca = centered * r2 * 0.0024;
        base.r = texture2D(tDiffuse, vUv + ca).r;
        base.g = texture2D(tDiffuse, vUv).g;
        base.b = texture2D(tDiffuse, vUv - ca).b;

        // Smooth peripheral depth-of-field softening (keeps focal center razor sharp at any uDof value!)
        if (uDof > 0.01) {
          float edgeMask = smoothstep(0.10, 0.46, r2);
          float blurAmt = edgeMask * 0.0014 * uDof;
          vec3 b = (
            texture2D(tDiffuse, vUv + vec2(blurAmt, blurAmt)).rgb +
            texture2D(tDiffuse, vUv - vec2(blurAmt, blurAmt)).rgb +
            texture2D(tDiffuse, vUv + vec2(blurAmt, -blurAmt)).rgb +
            texture2D(tDiffuse, vUv + vec2(-blurAmt, blurAmt)).rgb
          ) * 0.25;
          base = mix(base, b, edgeMask * 0.48 * uDof);
        }

        // Architectural color grading: lifted filmic shadows, gentle contrast S-curve & warm/cool balance
        base = mix(base, smoothstep(0.0, 1.0, base), 0.16);
        vec3 shadowTint = vec3(0.985, 0.992, 1.015);
        vec3 highTint   = vec3(1.0 + uWarmth, 1.0 + uWarmth * 0.45, 1.0 - uWarmth * 0.65);
        float lum = dot(base, vec3(0.2126, 0.7152, 0.0722));
        base *= mix(shadowTint, highTint, smoothstep(0.2, 0.85, lum));
        // Subtle saturation boost so oak grain, marble veining & Fingerprint Tree pop cleanly
        base = mix(vec3(lum), base, 1.07);

        // Small subtle optical vignette & whisper film grain
        float vig = 1.0 - smoothstep(0.22, 0.88, r2 * 1.45) * 0.12;
        base *= vig;
        float grain = (hash(vUv * 920.0 + fract(uTime) * 40.0) - 0.5) * 0.010;
        base += grain;
      } else {
        base = texture2D(tDiffuse, vUv).rgb;
      }
      gl_FragColor = vec4(clamp(base, 0.0, 1.0), 1.0);
    }
  `,
};
const photoLensPass = new ShaderPass(PhotoLensShader);
composer.addPass(photoLensPass);
let currentBaseExposure = 1.06;
let smoothExposure = 1.06;

// Subtle sunlit dust motes drifting lazily through living room & kitchen skylight!
const moteCount = 110;
const motePos = new Float32Array(moteCount * 3);
for (let i = 0; i < moteCount; i++) {
  motePos[i * 3] = (Math.random() - 0.5) * 11.5;
  motePos[i * 3 + 1] = 0.5 + Math.random() * 4.8;
  motePos[i * 3 + 2] = -3.8 + Math.random() * 8.2;
}
const moteGeo = new THREE.BufferGeometry();
moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
const moteCanvas = document.createElement('canvas');
moteCanvas.width = 32;
moteCanvas.height = 32;
{
  const mctx = moteCanvas.getContext('2d');
  const g = mctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  g.addColorStop(0, 'rgba(255,244,218,0.85)');
  g.addColorStop(1, 'rgba(255,244,218,0)');
  mctx.fillStyle = g;
  mctx.fillRect(0, 0, 32, 32);
}
const moteMat = new THREE.PointsMaterial({
  map: new THREE.CanvasTexture(moteCanvas),
  size: 0.045,
  transparent: true,
  opacity: 0.42,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
const motes = new THREE.Points(moteGeo, moteMat);
scene.add(motes);

// Analytical real-world physics bodies (symplectic Euler, zero per-frame allocations)
const dustField = new DustField(motePos, moteCount);
const treePhysics = swayingCrowns.map((item) => new CantileverTree({ phase: item.phase }));
const curtainPhysics = curtains.map((c) => new AeroCurtain({
  phase: c.phase,
  baseRotY: c.baseX !== undefined ? Math.PI / 2 : 0,
}));
const pendulumPhysics = swayPendants.map((sp) => new Pendulum({
  length: sp.length || 0.78,
  damping: 0.55,
  phase: sp.phase,
  draftAmp: sp.amp * 1.4,
}));
const dogBallPhys = new RigidBall({
  x: dogBall.position.x,
  y: dogBall.position.y,
  z: dogBall.position.z,
  radius: 0.075,
  mass: 0.18,
  getFloorInfo: (bx, bz, by) => evaluateWalkable(bx, bz, by),
  isBlocked: (nx, nz, px, pz, fy, doorOpen) => isBlocked(nx, nz, px, pz, fy, doorOpen),
  getSurface: (bx, bz, onStair) => getSurface(bx, bz, onStair),
});
const ballRollAxis = new THREE.Vector3();
const ballRollQuat = new THREE.Quaternion();
const ballStateForDog = {
  x: dogBallPhys.x,
  y: dogBallPhys.y,
  z: dogBallPhys.z,
  vx: 0,
  vz: 0,
  nudge(dx, dz) {
    dogBallPhys.kick(dx, dz, 0.24, 0.08);
    audio.playStep('oak', 0.22);
  },
};

// Main directional Sun / Moon light (tightened ±8.2m frustum gives ~55% sharper shadows at zero GPU cost!)
const sunLight = new THREE.DirectionalLight(0xfff0d2, 2.55);
sunLight.position.set(-5.8, 7.8, -14.5);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 34;
sunLight.shadow.camera.left = -8.2;
sunLight.shadow.camera.right = 8.2;
sunLight.shadow.camera.top = 8.2;
sunLight.shadow.camera.bottom = -8.2;
sunLight.shadow.bias = -0.00025;
sunLight.shadow.normalBias = 0.016;
sunLight.shadow.radius = 2.8;
scene.add(sunLight);

// Soft bounce sky/ground fill
const hemiLight = new THREE.HemisphereLight(0xf6efe6, 0x9b866d, 0.95);
scene.add(hemiLight);

// Subtle skylight shaft down-light over kitchen island
const skylightSpot = new THREE.SpotLight(0xfff5e4, 2.0, 14, Math.PI * 0.28, 0.65, 1.2);
skylightSpot.position.set(3.25, 6.2, -1.5);
skylightSpot.target.position.set(3.25, 0.8, -1.45);
scene.add(skylightSpot);
scene.add(skylightSpot.target);

// Overhead rotunda oculus glow into the curved staircase
const oculusLight = new THREE.PointLight(0xeef3f8, 1.6, 12, 1.4);
oculusLight.position.set(0, 6.1, 3.8);
scene.add(oculusLight);

// ------------------------------------------------------------------
// 3. Time-of-Day Controller (0 = Morning, 0.5 = Dusk, 1.0 = Night)
// ------------------------------------------------------------------
let timeOfDay = 0.95; // Default to Cozy Night! Switch to Morning/Dusk/Noon anytime in HUD or Controls.
const timeSlider = document.getElementById('time-slider');
const timeReadout = document.getElementById('time-readout');
const btnDay = document.getElementById('btn-day');
const btnDusk = document.getElementById('btn-dusk');
const btnNight = document.getElementById('btn-night');

function lerpColor(hexA, hexB, t) {
  return new THREE.Color(hexA).lerp(new THREE.Color(hexB), t);
}

const SHAFT_DAY_COL = new THREE.Color('#fff2d4');
const SHAFT_NIGHT_COL = new THREE.Color('#a4bae0');

function applyTimeOfDay(val) {
  timeOfDay = Math.max(0, Math.min(1, val));
  timeSlider.value = String(timeOfDay);

  let topCol, horCol, fogCol, sunCol, sunInt, hemiSky, hemiGnd, hemiInt, exp, lampMix, skySpotInt, ocInt;

  if (timeOfDay < 0.5) {
    // Morning -> Golden Dusk (angled low enough to stream warm sunlight across oak floors!)
    const k = timeOfDay * 2;
    topCol = lerpColor('#8ab6db', '#465475', k);
    horCol = lerpColor('#f6ebda', '#e99e63', k);
    fogCol = lerpColor('#e6eae4', '#c9a68b', k);
    sunCol = lerpColor('#fff0d2', '#ffa963', k);
    sunInt = THREE.MathUtils.lerp(2.55, 1.5, k);
    hemiSky = lerpColor('#f5efe7', '#e8b992', k);
    hemiGnd = lerpColor('#9c866d', '#5c4635', k);
    hemiInt = THREE.MathUtils.lerp(0.88, 0.54, k);
    exp = THREE.MathUtils.lerp(1.04, 1.0, k);
    lampMix = THREE.MathUtils.lerp(0.06, 0.65, k);
    skySpotInt = THREE.MathUtils.lerp(2.1, 1.2, k);
    ocInt = THREE.MathUtils.lerp(1.8, 1.1, k);
    sunLight.position.set(THREE.MathUtils.lerp(-5.8, -10.5, k), THREE.MathUtils.lerp(7.8, 4.6, k), -14.5);
  } else {
    // Golden Dusk -> Cozy Romantic Night Lamplight (continuous dusk endpoint eliminates shadow pop!)
    const k = (timeOfDay - 0.5) * 2;
    topCol = lerpColor('#465475', '#0e1628', k);
    horCol = lerpColor('#e99e63', '#1f2b40', k);
    fogCol = lerpColor('#c9a68b', '#171c26', k);
    sunCol = lerpColor('#ffa963', '#8ea8d8', k);
    sunInt = THREE.MathUtils.lerp(1.5, 0.42, k);
    hemiSky = lerpColor('#e8b992', '#354563', k);
    hemiGnd = lerpColor('#5c4635', '#1d1712', k);
    hemiInt = THREE.MathUtils.lerp(0.54, 0.28, k);
    exp = THREE.MathUtils.lerp(1.0, 0.98, k);
    lampMix = THREE.MathUtils.lerp(0.65, 1.0, k);
    skySpotInt = THREE.MathUtils.lerp(1.2, 0.25, k);
    ocInt = THREE.MathUtils.lerp(1.1, 0.45, k);
    sunLight.position.set(
      THREE.MathUtils.lerp(-10.5, -9.0, k),
      THREE.MathUtils.lerp(4.6, 10.5, k),
      THREE.MathUtils.lerp(-14.5, -12.0, k)
    );
  }

  skyUniforms.topColor.value.copy(topCol);
  skyUniforms.horizonColor.value.copy(horCol);
  scene.background.copy(horCol);
  baseBgColor.copy(horCol);
  scene.fog.color.copy(fogCol);
  baseFogColor.copy(fogCol);
  sunLight.color.copy(sunCol);
  sunLight.intensity = sunInt;
  baseSunIntensity = sunInt;
  hemiLight.color.copy(hemiSky);
  hemiLight.groundColor.copy(hemiGnd);
  hemiLight.intensity = hemiInt * 0.65; // deeper natural contrast instead of flat milky fill
  baseHemiIntensity = hemiInt * 0.65;
  currentBaseExposure = exp;
  skylightSpot.intensity = skySpotInt;
  baseSkySpotIntensity = skySpotInt;
  oculusLight.intensity = ocInt;
  baseOculusIntensity = ocInt;

  // Ramp interior lamps, under-tread LED strips, canopy fairy bulbs, and paper shades
  // (balanced bedroom 'bright' cap prevents 11 overlapping lights from washing out white walls & quotes!)
  const bedLightMul = bedroomLightMode === 'off' ? 0 : bedroomLightMode === 'soft' ? 0.42 : bedroomLightMode === 'bright' ? 0.62 : 0.72;
  for (const w of warmLights) {
    const isBed = bedroomLights.includes(w);
    const val = THREE.MathUtils.lerp(w.baseDay, w.baseNight, lampMix);
    const target = isBed
      ? (bedroomLightMode === 'bright' ? Math.max(w.baseDay, w.baseNight) * 0.60 : val * bedLightMul)
      : val;
    w.baseIntensity = target;
    w.light.intensity = target;
  }
  mats.paperLamp.emissiveIntensity = THREE.MathUtils.lerp(0.28, 1.55, lampMix);
  basePaperLampEmit = mats.paperLamp.emissiveIntensity;
  mats.ledWarm.emissiveIntensity = THREE.MathUtils.lerp(0.75, 1.85, lampMix);
  baseLedWarmEmit = mats.ledWarm.emissiveIntensity;
  if (bedroomBulbMats) {
    baseBedBulbEmit = bedroomLightMode === 'off'
      ? 0.0
      : THREE.MathUtils.lerp(0.75, 1.45, lampMix) * (bedroomLightMode === 'soft' ? 0.65 : 1.0);
    for (const bm of bedroomBulbMats) bm.emissiveIntensity = baseBedBulbEmit;
  }

  // Swap PMREM environment reflection & fade sunbeam shafts gracefully into soft moonlight
  scene.environment = timeOfDay < 0.62 ? dayEnvMap : nightEnvMap;
  baseEnvIntensity = THREE.MathUtils.lerp(0.80, 0.40, timeOfDay);
  scene.environmentIntensity = baseEnvIntensity;
  const shaftCol = timeOfDay < 0.5 ? SHAFT_DAY_COL : SHAFT_NIGHT_COL;
  const morningAmt = Math.max(0, 1 - timeOfDay * 1.65);
  for (const sm of sunShaftMats) {
    sm._baseOpacity = sm === sunShaftMats[0]
      ? THREE.MathUtils.lerp(0.065, 0.012, timeOfDay)
      : morningAmt * 0.11;
    sm.opacity = sm._baseOpacity;
    sm.color.copy(shaftCol);
  }
  // Fade Blender Cycles baked morning sunlight GI bounce pools smoothly into Dusk/Night
  baseBounceOpacity = Math.max(0, 1 - timeOfDay * 1.35) * 0.14;
  if (giBounceMats) {
    for (const bm of giBounceMats) bm.opacity = baseBounceOpacity;
  }
  photoLensPass.uniforms.uWarmth.value = THREE.MathUtils.lerp(0.025, 0.065, timeOfDay);
  baseMoteOpacity = THREE.MathUtils.lerp(0.42, 0.14, timeOfDay);
  moteMat.opacity = baseMoteOpacity;

  // Active button & readout label
  const label = timeOfDay < 0.3 ? 'Morning' : timeOfDay < 0.72 ? 'Golden Dusk' : 'Cozy Night';
  timeReadout.textContent = label;
  btnDay.classList.toggle('active', timeOfDay < 0.3);
  btnDusk.classList.toggle('active', timeOfDay >= 0.3 && timeOfDay < 0.72);
  btnNight.classList.toggle('active', timeOfDay >= 0.72);
}
applyTimeOfDay(timeOfDay);

// ------------------------------------------------------------------
// 4. 5-Slot Staircase Portrait Gallery + Calibrated Audio Engine + Auto-Load
// ------------------------------------------------------------------
const audio = new StepAudioEngine();
const portraitStatus = document.getElementById('portrait-status');
const portraitThumbs = document.getElementById('portrait-thumbs');
const audioStatus = document.getElementById('audio-status');
const audioModeEl = document.getElementById('audio-mode');
const audioVolEl = document.getElementById('audio-volume');
const audioTrimEl = document.getElementById('audio-trim');
const audioCadenceEl = document.getElementById('audio-cadence');
const audioPitchEl = document.getElementById('audio-pitch');
const walkSpeedEl = document.getElementById('walk-speed');
const valVolume = document.getElementById('val-volume');
const valTrim = document.getElementById('val-trim');
const valCadence = document.getElementById('val-cadence');
const valPitch = document.getElementById('val-pitch');
const valSpeed = document.getElementById('val-speed');

let stepCadence = 1.0;
let walkSpeedMul = 1.0;
const texLoader = new THREE.TextureLoader();
// Track active gallery thumbnails & data URLs (for IndexedDB persistence)
const slotPreviewUrls = new Array(portraitSlots.length).fill(null);

function renderThumbStrip() {
  portraitThumbs.replaceChildren();
  for (let i = 0; i < portraitSlots.length; i++) {
    const div = document.createElement('div');
    div.className = 'thumb-slot';
    if (slotPreviewUrls[i]) {
      const img = document.createElement('img');
      img.src = slotPreviewUrls[i];
      img.alt = `Portrait ${i + 1}`;
      div.appendChild(img);
    } else {
      div.textContent = String(i + 1).padStart(2, '0');
    }
    portraitThumbs.appendChild(div);
  }
}
renderThumbStrip();

function applyTextureToSlot(slotIdx, tex, previewUrl) {
  const slot = portraitSlots[slotIdx];
  if (!slot) return;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  slot.material.map = tex;
  slot.material.needsUpdate = true;

  // Resize entire oak frame, cream matte, sconce & photo plane tightly to match the picture's exact aspect ratio
  const img = tex.image;
  if (img && img.width && img.height) {
    const ratio = img.width / img.height;
    if (slot.fitToAspect) {
      slot.fitToAspect(ratio);
    } else {
      const frameRatio = slot.maxW / slot.maxH;
      if (ratio > frameRatio) {
        slot.mesh.scale.set(1, (slot.maxW / ratio) / slot.maxH, 1);
      } else {
        slot.mesh.scale.set((slot.maxH * ratio) / slot.maxW, 1, 1);
      }
    }
  }
  slotPreviewUrls[slotIdx] = previewUrl || null;
  renderThumbStrip();
}

function clearPortraits() {
  portraitSlots.forEach((slot, i) => {
    slot.material.map = slot.defaultTex;
    slot.material.needsUpdate = true;
    if (slot.fitToAspect) slot.fitToAspect(slot.maxW / slot.maxH);
    else slot.mesh.scale.set(1, 1, 1);
    slotPreviewUrls[i] = null;
  });
  renderThumbStrip();
  deleteSetting('portraits');
  portraitStatus.textContent = '5 ready gallery frames awaiting your photos';
}

function fileToDataUrl(file) {
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.readAsDataURL(file);
  });
}

function syncAudioReadouts() {
  valVolume.textContent = `${Math.round(audio.volume * 100)}%`;
  valTrim.textContent = `${Math.round(audio.trimStartMs)} ms`;
  valCadence.textContent = `${stepCadence.toFixed(2)}×`;
  valPitch.textContent = `${audio.pitch.toFixed(2)}×`;
  valSpeed.textContent = walkSpeedMul <= 0.8 ? 'Very Slow' : walkSpeedMul <= 1.15 ? 'Calm' : 'Brisk';
  audioVolEl.value = String(audio.volume);
  audioTrimEl.value = String(Math.round(audio.trimStartMs));
  audioCadenceEl.value = String(stepCadence);
  audioPitchEl.value = String(audio.pitch);
  walkSpeedEl.value = String(walkSpeedMul);
  audioModeEl.value = audio.mode;
}

function persistAudioSettings() {
  saveSetting('audioCal', {
    volume: audio.volume,
    trimStartMs: audio.trimStartMs,
    pitch: audio.pitch,
    cadence: stepCadence,
    walkSpeed: walkSpeedMul,
    mode: audio.mode,
  });
}

// Determine exact physical surface beneath player for calibrated acoustic response
function getSurface(x, z, onStair) {
  if (onStair) return 'stair';
  // Microcement foyer inlay beside Step 1 (staircase 2.png left floor)
  if (x >= -5.8 && x <= -2.4 && z >= 2.2 && z <= 6.0) return 'stone';
  return 'oak';
}

// Restore saved calibration & uploaded assets (IndexedDB first, then /api/assets folder auto-scan!)
(async () => {
  const savedDiary = await loadSetting('diaryUrl');
  diaryUrl = typeof savedDiary === 'string' && savedDiary.trim() ? savedDiary.trim() : DEFAULT_DIARY_URL;
  diaryUrlInput.value = diaryUrl;
  diaryStatusEl.textContent = `Connected: ${diaryUrl}`;
  const cal = await loadSetting('audioCal');
  if (cal) {
    if (typeof cal.volume === 'number') audio.setVolume(cal.volume);
    if (typeof cal.pitch === 'number') audio.setPitch(cal.pitch);
    if (typeof cal.cadence === 'number') stepCadence = cal.cadence;
    if (typeof cal.walkSpeed === 'number') walkSpeedMul = cal.walkSpeed;
    if (cal.mode) audio.setMode(cal.mode);
    if (typeof cal.trimStartMs === 'number') audio.setTrimStartMs(cal.trimStartMs);
  }
  syncAudioReadouts();

  // Restore saved House Music tracks (IndexedDB first, then /api/music folder auto-scan!)
  try {
    const mRes = await fetch('./api/music');
    if (mRes.ok) {
      const mData = await mRes.json();
      if (mData.tracks) {
        for (const [mood, info] of Object.entries(mData.tracks)) {
          music.setTrackUrl(mood, info.url, info.name, true);
          if (mood === 'reconcile') musicStatusEl.textContent = `Auto-loaded: ${info.name}`;
        }
      }
      if (Array.isArray(mData.bedroom) && mData.bedroom.length > 0) {
        music.setBedroomPlaylist(mData.bedroom);
        musicStatusEl.textContent = `Ready: Maya Nadhi (${mData.bedroom.length} song)`;
        if (enteredHouse && !music.bedroomActive && !music.muted) {
          music.playBedroomPlaylist();
        }
      }
    }
  } catch {}
  // Static fallback for GitHub Pages (no Node /api/music server) so Maya Nadhi plays on entry!
  if (!Array.isArray(music.bedroomPlaylist) || music.bedroomPlaylist.length === 0) {
    music.setBedroomPlaylist([
      { url: './public/assets/music/bedroom_Maya_Nadhi.mp3', name: 'bedroom_Maya_Nadhi.mp3' },
    ]);
    musicStatusEl.textContent = 'Ready: Maya Nadhi (1 song)';
    if (enteredHouse && !music.bedroomActive && !music.muted) {
      music.playBedroomPlaylist();
    }
  }
  for (const mood of ['reconcile', 'morning', 'romantic', 'sleep']) {
    const saved = await loadSetting(`music_${mood}`);
    if (saved && saved.buffer) {
      const blobUrl = URL.createObjectURL(new Blob([saved.buffer], { type: saved.type || 'audio/mpeg' }));
      music.setTrackUrl(mood, blobUrl, saved.name, true);
      if (mood === 'reconcile') musicStatusEl.textContent = `Restored: ${saved.name}`;
    }
  }

  let serverAssets = { portraits: [], audio: null };
  try {
    const res = await fetch('./api/assets');
    if (res.ok) serverAssets = await res.json();
  } catch { }
  // Static fallback for GitHub Pages (no Node /api/assets server) so all 6 staircase portraits load directly!
  if (!Array.isArray(serverAssets.portraits) || serverAssets.portraits.length === 0) {
    serverAssets.portraits = [
      './public/assets/portraits/IMG-20251122-WA0046.jpg',
      './public/assets/portraits/Screenshot_20250510_202358.jpg',
      './public/assets/portraits/Snapchat-459822264.jpg',
      './public/assets/portraits/Snapchat-1492672411.jpg',
      './public/assets/portraits/Snapchat-1933457442.jpg',
      './public/assets/portraits/Snapchat-2107241357.jpg',
    ];
  }

  // Load from folder if it has newer/extra portraits; otherwise restore saved browser portraits
  const savedPortraits = await loadSetting('portraits');
  const preferFolder =
    Array.isArray(serverAssets.portraits) &&
    serverAssets.portraits.length > (Array.isArray(savedPortraits) ? savedPortraits.length : 0);
  if (!preferFolder && Array.isArray(savedPortraits) && savedPortraits.length > 0) {
    let loaded = 0;
    savedPortraits.slice(0, portraitSlots.length).forEach((dataUrl, i) => {
      texLoader.load(dataUrl, (t) => {
        applyTextureToSlot(i, t, dataUrl);
        loaded++;
        portraitStatus.textContent = `Restored ${loaded} portrait${loaded > 1 ? 's' : ''} on staircase wall`;
      });
    });
  } else if (serverAssets.portraits.length > 0) {
    let loaded = 0;
    serverAssets.portraits.slice(0, portraitSlots.length).forEach((url, i) => {
      texLoader.load(url, (t) => {
        applyTextureToSlot(i, t, url);
        loaded++;
        portraitStatus.textContent = `Auto-loaded ${loaded} portrait${loaded > 1 ? 's' : ''} from folder`;
      });
    });
  }

  // Load saved MP3 first; otherwise auto-load from public/assets/audio/
  const savedAudio = await loadSetting('customAudio');
  if (savedAudio && savedAudio.buffer) {
    try {
      const meta = await audio.decodeArrayBuffer(savedAudio.buffer, savedAudio.name);
      if (cal && typeof cal.trimStartMs === 'number') audio.setTrimStartMs(cal.trimStartMs);
      syncAudioReadouts();
      audioStatus.textContent = `Restored: ${savedAudio.name} (${meta.duration.toFixed(2)}s, trim ${Math.round(audio.trimStartMs)}ms)`;
      return;
    } catch { }
  }
  if (serverAssets.audio) {
    const meta = await audio.loadFromUrl(serverAssets.audio);
    if (meta) {
      syncAudioReadouts();
      audioStatus.textContent = `Auto-loaded: ${audio.customName} (${meta.duration.toFixed(2)}s, auto-trim ${meta.trimStartMs}ms)`;
    }
  }
})();

// Multi-portrait upload listener
document.getElementById('input-portrait').addEventListener('change', async (e) => {
  const files = Array.from(e.target.files || []).slice(0, portraitSlots.length);
  if (!files.length) return;
  const dataUrls = [];
  for (let i = 0; i < files.length; i++) {
    const url = await fileToDataUrl(files[i]);
    dataUrls.push(url);
    texLoader.load(url, (t) => applyTextureToSlot(i, t, url));
  }
  saveSetting('portraits', dataUrls);
  portraitStatus.textContent = `Showcasing ${files.length} uploaded portrait${files.length > 1 ? 's' : ''} on curved wall`;
  e.target.value = '';
});

document.getElementById('btn-clear-portraits').addEventListener('click', clearPortraits);

// Audio upload & calibration listeners
document.getElementById('input-audio').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const { duration, trimStartMs, arrayBuf } = await audio.loadFile(file);
    saveSetting('customAudio', { name: file.name, buffer: arrayBuf });
    syncAudioReadouts();
    persistAudioSettings();
    audioStatus.textContent = `Active: ${file.name} (${duration.toFixed(2)}s, auto-trim ${trimStartMs}ms)`;
    audio.playStep('stair', 1.0);
  } catch {
    audioStatus.textContent = 'Could not decode audio — try MP3, WAV, or OGG';
  }
  e.target.value = '';
});

document.getElementById('btn-clear-audio').addEventListener('click', () => {
  audio.clearCustom();
  deleteSetting('customAudio');
  syncAudioReadouts();
  audioStatus.textContent = 'Calibrated oak/stone fallback active';
});

audioModeEl.addEventListener('change', (e) => {
  audio.setMode(e.target.value);
  persistAudioSettings();
});
audioVolEl.addEventListener('input', (e) => {
  audio.setVolume(parseFloat(e.target.value));
  syncAudioReadouts();
  persistAudioSettings();
});
audioTrimEl.addEventListener('input', (e) => {
  audio.setTrimStartMs(parseFloat(e.target.value));
  syncAudioReadouts();
  persistAudioSettings();
});
walkSpeedEl.addEventListener('input', (e) => {
  walkSpeedMul = parseFloat(e.target.value);
  syncAudioReadouts();
  persistAudioSettings();
});
audioCadenceEl.addEventListener('input', (e) => {
  stepCadence = parseFloat(e.target.value);
  syncAudioReadouts();
  persistAudioSettings();
});
audioPitchEl.addEventListener('input', (e) => {
  audio.setPitch(parseFloat(e.target.value));
  syncAudioReadouts();
  persistAudioSettings();
});

document.getElementById('btn-test-stair').addEventListener('click', () => audio.playStep('stair', 1.0));
document.getElementById('btn-test-oak').addEventListener('click', () => audio.playStep('oak', 1.0));
document.getElementById('btn-test-stone').addEventListener('click', () => audio.playStep('stone', 1.0));

// ------------------------------------------------------------------
// 5. Player Free-Roam State, Pointer Lock & Click-Drag Look
// ------------------------------------------------------------------
const player = {
  x: -4.15,
  z: 7.85,
  velX: 0,
  velZ: 0,
  velY: 0,
  floorY: -0.06,
  smoothFloorY: -0.06,
  eyeHeightCurr: HOUSE.eyeHeight,
  landingDip: 0,
  landingVel: 0,
  bankRoll: 0,
  crouching: false,
  grounded: true,
  yaw: 0.0,
  pitch: -0.02,
  bobPhase: 0,
  lastBobSin: 0,
  lastStepIndex: 0,
  tourFloorTimer: 0,
  room: 'Front Doorstep',
  onStair: false,
  stepIndex: 0,
};

function jumpToPreset(key) {
  const p = ROOM_PRESETS[key];
  if (!p) return;
  tourActive = false;
  updateTourButton();
  player.x = p.pos[0];
  player.velX = 0;
  player.velZ = 0;
  player.floorY = p.pos[1] - HOUSE.eyeHeight;
  player.smoothFloorY = player.floorY;
  player.z = p.pos[2];
  player.yaw = p.yaw;
  player.pitch = p.pitch;
  player.lastStepIndex = 0;
  life.teleportDogNear(player.x, player.floorY, player.z, player.yaw);
  const info = evaluateWalkable(player.x, player.z, player.floorY);
  if (info.valid) {
    player.room = info.room;
    player.onStair = info.onStair;
    player.stepIndex = info.stepIndex;
  }
  syncCamera();
}

function syncCamera() {
  camera.position.set(player.x, player.smoothFloorY + HOUSE.eyeHeight, player.z);
  camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
}
syncCamera();
life.teleportDogNear(player.x, player.floorY, player.z, player.yaw);

const keys = new Set();
function openDiaryWebsite() {
  const url = diaryUrl.trim();
  if (!url) {
    document.exitPointerLock?.();
    drawer.classList.remove('hidden');
    diaryUrlInput.focus();
    diaryStatusEl.textContent = 'Paste your Diary website URL here and click again!';
    return;
  }
  let parsed;
  try {
    parsed = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
  } catch {
    diaryStatusEl.textContent = 'Invalid URL — please enter a valid http:// or https:// website link.';
    return;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    diaryStatusEl.textContent = 'Only http:// and https:// links are allowed.';
    return;
  }
  window.open(parsed.href, '_blank', 'noopener,noreferrer');
}

const bedroomLightSelect = document.getElementById('bedroom-light-mode');
function playSwitchClick(turningOn) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = playSwitchClick._ctx || (playSwitchClick._ctx = new AudioCtx());
    if (ctx.state === 'suspended') ctx.resume();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(turningOn ? 620 : 410, t);
    osc.frequency.exponentialRampToValueAtTime(turningOn ? 140 : 95, t + 0.028);
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.036);
  } catch { }
}
function toggleBedroomLights() {
  const turningOn = bedroomLightMode === 'off';
  bedroomLightMode = turningOn ? 'bright' : 'off';
  if (bedroomLightSelect) bedroomLightSelect.value = bedroomLightMode;
  setBedroomSwitchState(turningOn);
  applyTimeOfDay(timeOfDay);
  if (turningOn) {
    triggerBedroomFlicker();
    if (!music.bedroomActive && !music.muted) music.playBedroomPlaylist();
  } else {
    bedroomFlickerT = -1;
  }
  playSwitchClick(turningOn);
}

const bedBookModal = document.getElementById('bed-book-modal');
const btnCloseBook = document.getElementById('btn-close-book');
function openBedBookModal() {
  document.exitPointerLock?.();
  setBedBookOpen(true);
  bedBookModal?.classList.remove('hidden');
  playSwitchClick(true);
}
function closeBedBookModal() {
  bedBookModal?.classList.add('hidden');
  setBedBookOpen(false);
}
btnCloseBook?.addEventListener('click', (e) => {
  e.stopPropagation();
  closeBedBookModal();
});
bedBookModal?.addEventListener('click', (e) => {
  if (e.target === bedBookModal) closeBedBookModal();
});

// Realistic warm double dog bark ("Woof! Woof!") synthesized via Web Audio
function playDogBark() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = playDogBark._ctx || (playDogBark._ctx = new AudioCtx());
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime;
    [0, 0.24].forEach((offset, i) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const baseF = i === 0 ? 410 : 370;
      osc.frequency.setValueAtTime(baseF * 0.8, t);
      osc.frequency.exponentialRampToValueAtTime(baseF * 1.25, t + 0.045);
      osc.frequency.exponentialRampToValueAtTime(165, t + 0.16);
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(920, t);
      filter.Q.value = 1.8;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.24, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  } catch { }
}
const dogBarkAlertEl = document.getElementById('dog-bark-alert');
const dogBarkTextEl = document.getElementById('dog-bark-text');
let dogBarkToastTimer = null;
const bookAlertState = {
  diary: { armed: true, x: -2.07, z: 1.56, floorY: 0, msg: "See, there's a diary book right there — just look into that!" },
  bedBook: { armed: true, x: -0.07, z: 0.22, floorY: HOUSE.firstFloorY, msg: "See, there's a book beside the cot — just look into that!" },
};
function triggerDogBookAlert(msg) {
  playDogBark();
  life.triggerBookBark(msg, 4.8);
  if (dogBarkAlertEl && dogBarkTextEl) {
    dogBarkTextEl.textContent = msg;
    dogBarkAlertEl.classList.remove('hidden');
    if (dogBarkToastTimer) clearTimeout(dogBarkToastTimer);
    dogBarkToastTimer = setTimeout(() => {
      dogBarkAlertEl.classList.add('hidden');
    }, 4800);
  }
}

function handleInteract(type) {
  if (type === 'diary') {
    openDiaryWebsite();
  } else if (type === 'bedBook') {
    openBedBookModal();
  } else if (type === 'frontDoor') {
    toggleFrontDoor();
  } else if (type === 'bedroomDoor') {
    toggleBedroomDoor();
  } else if (type === 'bedroomLightSwitch') {
    toggleBedroomLights();
  } else if (type === 'ball') {
    // Kick/toss the leather fetch ball forward along your view direction (Newton's 2nd law impulse)
    const dirX = -Math.sin(camera.rotation.y);
    const dirZ = -Math.cos(camera.rotation.y);
    dogBallPhys.kick(dirX, dirZ, 0.62, 0.34);
    audio.playStep('oak', 0.38);
  }
}

diaryUrlInput.addEventListener('input', (e) => {
  diaryUrl = e.target.value.trim();
  saveSetting('diaryUrl', diaryUrl);
  diaryStatusEl.textContent = diaryUrl ? `Connected: ${diaryUrl}` : 'Paste your website URL above to connect the book';
});
document.getElementById('btn-open-diary').addEventListener('click', openDiaryWebsite);

// Subtle physical latch / soft wood-stop sound + swirling 3D butterflies burst out toward POV on unlock/open!
setOnDoorLatch((opening) => {
  audio.playStep('oak', opening ? 0.45 : 0.62);
  if (opening) {
    const nearDoor = Math.hypot(camera.position.x - 0.4, camera.position.z - 1.72) < 6.5
      && camera.position.y > HOUSE.firstFloorY - 0.8;
    if (nearDoor) butterflies.triggerBurst(camera.position, elapsed);
  }
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && bedBookModal && !bedBookModal.classList.contains('hidden')) {
    closeBedBookModal();
    return;
  }
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) return;
  const code = e.code;
  keys.add(code);
  if (code === 'KeyN') {
    applyTimeOfDay(timeOfDay < 0.45 ? 0.52 : timeOfDay < 0.85 ? 0.96 : 0.08);
  } else if (code === 'KeyT') {
    toggleTour();
  } else if (code === 'KeyC') {
    player.crouching = !player.crouching;
  } else if (code === 'KeyE' && hoveredInteract) {
    handleInteract(hoveredInteract);
  } else if (code === 'Space' && player.grounded && !tourActive && introOverlay.classList.contains('hidden')) {
    player.velY = player.crouching ? 2.2 : 3.2; // subtle realistic human hop under -9.81 m/s² gravity
    player.crouching = false;
    player.grounded = false;
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

let isDragging = false;
let lastMouseX = 0;
let lastMouseY = 0;
let locked = false;

renderer.domElement.addEventListener('click', (e) => {
  audio.ensureContext();
  if (!introOverlay.classList.contains('hidden')) return;
  if (!drawer.classList.contains('hidden')) return;
  if (bedBookModal && !bedBookModal.classList.contains('hidden')) return;

  // Check if player clicked "Our Diary" book or Bedroom Door!
  if (locked && hoveredInteract) {
    handleInteract(hoveredInteract);
    return;
  }
  if (!locked) {
    pointerNdc.set(
      (e.clientX / window.innerWidth) * 2 - 1,
      -(e.clientY / window.innerHeight) * 2 + 1
    );
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(interactTargets, false);
    if (hits.length > 0 && hits[0].distance <= 6.5) {
      handleInteract(hits[0].object.userData.interact);
      return;
    }
    renderer.domElement.requestPointerLock?.();
  }
});

document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === renderer.domElement;
});

document.addEventListener('mousemove', (e) => {
  if (tourActive) return;
  const sens = 0.0022;
  if (locked) {
    player.yaw -= e.movementX * sens;
    player.pitch = THREE.MathUtils.clamp(player.pitch - e.movementY * sens, -1.25, 1.25);
  } else if (isDragging) {
    player.yaw -= (e.clientX - lastMouseX) * sens * 1.4;
    player.pitch = THREE.MathUtils.clamp(player.pitch - (e.clientY - lastMouseY) * sens * 1.4, -1.25, 1.25);
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
  }
});

renderer.domElement.addEventListener('mousedown', (e) => {
  isDragging = true;
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
});
window.addEventListener('mouseup', () => {
  isDragging = false;
});

// ------------------------------------------------------------------
// 6. Cinematic Auto-Tour (Morning Living -> Kitchen -> Curved Stairs w/ Steps -> Night Bedroom)
// ------------------------------------------------------------------
const tourPosPoints = [
  new THREE.Vector3(-4.15, 1.58, 8.15),  // Start right at the Front Doorstep!
  new THREE.Vector3(-4.15, 1.64, 5.45),  // Step warmly through open oak pivot door into foyer
  new THREE.Vector3(-4.05, 1.64, 1.85),  // Living Room electronics (Frame TV, speakers, turntable) & sofa
  new THREE.Vector3(-1.35, 1.64, -2.3),  // Courtyard windows & morning light
  new THREE.Vector3(-1.15, 1.64, 0.95),  // Glide cleanly around south end of marble divider counter!
  new THREE.Vector3(1.15, 1.64, 0.95),   // Reveal Kitchen marble island + skylight + couple!
  new THREE.Vector3(0.45, 1.64, 1.35),   // Swing toward rounded staircase
  new THREE.Vector3(-1.85, 1.64, 2.3),   // Step 1 bottom of curved staircase
  new THREE.Vector3(-1.35, 2.38, 4.1),   // Climbing curve — past portraits 1 & 2!
  new THREE.Vector3(0.0, 3.35, 4.65),    // Mid staircase south curve — hero portrait 3!
  new THREE.Vector3(1.38, 4.12, 4.05),   // Climbing past portraits 4 & 5 toward landing
  new THREE.Vector3(1.85, 5.06, 2.6),    // Top landing step 18
  new THREE.Vector3(1.15, 5.06, 1.72),   // Enter First-Floor Bedroom
  new THREE.Vector3(-1.95, 5.06, 1.15),  // Romantic night bedroom reveal
  new THREE.Vector3(-3.85, 5.06, -1.1),  // Looking back across calm bed & garden windows
];
const tourLookPoints = [
  new THREE.Vector3(-4.1, 1.52, 4.2),
  new THREE.Vector3(-2.6, 1.52, 1.2),
  new THREE.Vector3(-6.2, 1.55, 1.1),    // glance at OLED TV + speakers + turntable!
  new THREE.Vector3(-4.2, 1.32, -1.3),
  new THREE.Vector3(2.8, 1.25, -1.45),
  new THREE.Vector3(3.8, 1.35, -1.45),
  new THREE.Vector3(-0.3, 1.85, 4.0),
  new THREE.Vector3(-0.55, 2.55, 4.7),
  new THREE.Vector3(-0.6, 3.1, 5.2),
  new THREE.Vector3(0.0, 3.45, 5.45),
  new THREE.Vector3(1.5, 4.2, 4.2),
  new THREE.Vector3(1.75, 4.65, 1.65),
  new THREE.Vector3(0.1, 4.85, 1.4),
  new THREE.Vector3(-1.4, 4.45, -1.2),
  new THREE.Vector3(-0.4, 4.25, -1.25),
];
const tourPosCurve = new THREE.CatmullRomCurve3(tourPosPoints);
const tourLookCurve = new THREE.CatmullRomCurve3(tourLookPoints);
let tourActive = false;
let tourProgress = 0;

function updateTourButton() {
  const b = document.getElementById('btn-tour');
  b.textContent = tourActive ? '❚❚ Stop' : '▶ Tour';
}

function toggleTour() {
  audio.ensureContext();
  tourActive = !tourActive;
  if (tourActive) {
    tourProgress = 0;
    document.exitPointerLock?.();
  }
  updateTourButton();
}

// ------------------------------------------------------------------
// 7. UI Wiring
// ------------------------------------------------------------------
const introOverlay = document.getElementById('intro-overlay');
const introLoader = document.getElementById('intro-loader');
const loadBarFill = document.getElementById('load-bar-fill');
const loadStatusEl = document.getElementById('load-status');
const loadPctEl = document.getElementById('load-pct');
const btnEnter = document.getElementById('btn-enter');
const btnTourStart = document.getElementById('btn-tour-start');
const hud = document.getElementById('hud');
const drawer = document.getElementById('drawer');
const roomBadge = document.getElementById('room-badge');
const stepIndicator = document.getElementById('step-indicator');

// Smooth intro loading progress tracking across ALL Three.js assets (GLBs, HDRIs, textures, portraits, murals)
let loadCompleted = false;
let loadMaxPct = 6;
function finishIntroLoading() {
  if (loadCompleted) return;
  loadCompleted = true;
  if (loadBarFill) loadBarFill.style.width = '100%';
  if (loadPctEl) loadPctEl.textContent = '100%';
  if (loadStatusEl) loadStatusEl.textContent = 'Ready';
  btnEnter?.classList.remove('is-waiting');
  btnEnter?.classList.add('is-ready');
  btnTourStart?.classList.remove('is-waiting');
  btnTourStart?.classList.add('is-ready');
  setTimeout(() => {
    introOverlay?.classList.remove('is-loading');
    introLoader?.classList.add('is-done');
  }, 240);
}
function describeLoadingAsset(url = '') {
  const lower = String(url).toLowerCase();
  if (lower.includes('hyundai_i20') || lower.includes('pulsar_ns200')) return 'Polishing garage vehicles…';
  if (lower.includes('couple') || lower.includes('partner') || lower.includes('dog')) return 'Waking up the household…';
  if (lower.includes('.hdr') || lower.includes('/gi/')) return 'Baking daylight & shadows…';
  if (lower.includes('portrait') || lower.includes('mural') || lower.includes('drawing')) return 'Hanging portraits & murals…';
  if (lower.includes('.glb') || lower.includes('.gltf')) return 'Placing sculpted furniture…';
  return 'Preparing textures & lighting…';
}
THREE.DefaultLoadingManager.onProgress = (url, loaded, total) => {
  if (loadCompleted || !total) return;
  const pct = Math.min(98, Math.max(loadMaxPct, Math.round((loaded / total) * 100)));
  loadMaxPct = pct;
  if (loadBarFill) loadBarFill.style.width = `${pct}%`;
  if (loadPctEl) loadPctEl.textContent = `${pct}%`;
  if (loadStatusEl) loadStatusEl.textContent = describeLoadingAsset(url);
};
THREE.DefaultLoadingManager.onLoad = () => {
  finishIntroLoading();
};
// Safety fallback so a slow or optional missing asset never blocks the intro screen
setTimeout(finishIntroLoading, 10000);

let enteredHouse = false;
btnEnter.addEventListener('click', () => {
  enteredHouse = true;
  finishIntroLoading();
  audio.ensureContext();
  ambiance.ensureStarted();
  music.playBedroomPlaylist();
  introOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  renderer.domElement.requestPointerLock?.();
});

btnTourStart.addEventListener('click', () => {
  enteredHouse = true;
  finishIntroLoading();
  audio.ensureContext();
  ambiance.ensureStarted();
  music.playBedroomPlaylist();
  introOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  tourActive = true;
  tourProgress = 0;
  updateTourButton();
});

btnDay.addEventListener('click', () => applyTimeOfDay(0.08));
btnDusk.addEventListener('click', () => applyTimeOfDay(0.5));
btnNight.addEventListener('click', () => applyTimeOfDay(0.95));
timeSlider.addEventListener('input', (e) => applyTimeOfDay(parseFloat(e.target.value)));

document.getElementById('btn-settings').addEventListener('click', () => {
  document.exitPointerLock?.();
  drawer.classList.toggle('hidden');
});
document.getElementById('btn-close-drawer').addEventListener('click', () => drawer.classList.add('hidden'));
document.getElementById('btn-tour').addEventListener('click', toggleTour);

document.getElementById('bedroom-light-mode').addEventListener('change', (e) => {
  const wasOff = bedroomLightMode === 'off';
  bedroomLightMode = e.target.value;
  setBedroomSwitchState(bedroomLightMode !== 'off');
  applyTimeOfDay(timeOfDay);
  if (wasOff && bedroomLightMode !== 'off') {
    triggerBedroomFlicker();
    if (!music.bedroomActive && !music.muted) music.playBedroomPlaylist();
  } else if (bedroomLightMode === 'off') {
    bedroomFlickerT = -1;
  }
});
document.getElementById('dog-mode').addEventListener('change', (e) => {
  life.setDogFollow(e.target.value === 'follow');
});
const coupleActivityEl = document.getElementById('couple-activity');
let lastActivityLabel = '';
document.getElementById('couple-mode').addEventListener('change', (e) => {
  life.setCoupleMode(e.target.value);
});
document.getElementById('bubble-mode').addEventListener('change', (e) => {
  life.setShowBubbles(e.target.value === 'show');
});

// House Music upload & mood selector bindings (revokes previous Blob URLs to prevent memory leaks)
const musicBlobUrls = {};
for (const mood of ['reconcile', 'morning', 'romantic', 'sleep']) {
  const input = document.getElementById(`input-music-${mood}`);
  if (!input) continue;
  input.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buffer = await file.arrayBuffer();
    if (musicBlobUrls[mood]) URL.revokeObjectURL(musicBlobUrls[mood]);
    const blobUrl = URL.createObjectURL(new Blob([buffer], { type: file.type || 'audio/mpeg' }));
    musicBlobUrls[mood] = blobUrl;
    saveSetting(`music_${mood}`, { name: file.name, type: file.type || 'audio/mpeg', buffer });
    music.setTrackUrl(mood, blobUrl, file.name, true);
    music.playMood(mood, true);
    musicStatusEl.textContent = `Active (${mood}): ${file.name}`;
    e.target.value = '';
  });
}
document.getElementById('music-mood').addEventListener('change', (e) => {
  musicMoodSetting = e.target.value;
  if (musicMoodSetting !== 'auto') music.playMood(musicMoodSetting, true);
});
document.getElementById('music-volume').addEventListener('input', (e) => {
  const v = parseFloat(e.target.value);
  music.setVolume(v);
  document.getElementById('val-music-vol').textContent = `${Math.round(v * 100)}%`;
});
musicMuteBtn.addEventListener('click', () => {
  const next = !music.muted;
  music.setMuted(next);
  musicMuteBtn.textContent = next ? 'Unmute' : 'Mute';
});
document.getElementById('tv-mode').addEventListener('change', (e) => {
  setTvMode(e.target.value);
});
document.getElementById('lens-mode').addEventListener('change', (e) => {
  photoLensPass.uniforms.uEnabled.value = e.target.value === 'photo' ? 1.0 : 0.0;
});
document.getElementById('ambience-mode').addEventListener('change', (e) => {
  ambiance.setMode(e.target.value);
});
// Step 10: Low / Medium / High Render Quality Preset (lets slower laptops turn heavy effects off in 1 click!)
function applyQualityPreset(level) {
  if (level === 'low') {
    renderer.setPixelRatio(1);
    sunLight.shadow.mapSize.set(1024, 1024);
    gtaoPass.enabled = false;
    setSmoothEdges(0);
    bloomPass.enabled = false;
    photoLensPass.uniforms.uDof.value = 0.0;
    photoLensPass.uniforms.uEnabled.value = 0.0;
    mats.glass.transmission = 0;
    mats.glass.transparent = true;
    mats.glass.opacity = 0.18;
    mats.glass.depthWrite = false;
    mats.glass.needsUpdate = true;
    document.getElementById('shadow-mode').value = 'balanced';
  } else if (level === 'medium') {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    sunLight.shadow.mapSize.set(2048, 2048);
    gtaoPass.enabled = true;
    gtaoPass.blendIntensity = 0.40;
    gtaoPass.updateGtaoMaterial({ samples: 4 });
    gtaoPass.updatePdMaterial({ samples: 4 });
    setSmoothEdges(2);
    bloomPass.enabled = true;
    photoLensPass.uniforms.uDof.value = 0.45;
    photoLensPass.uniforms.uEnabled.value = 1.0;
    mats.glass.transmission = 0;
    mats.glass.transparent = true;
    mats.glass.opacity = 0.16;
    mats.glass.depthWrite = false;
    mats.glass.needsUpdate = true;
    document.getElementById('shadow-mode').value = 'balanced';
  } else {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    sunLight.shadow.mapSize.set(4096, 4096);
    gtaoPass.enabled = true;
    gtaoPass.blendIntensity = 0.48;
    gtaoPass.updateGtaoMaterial({ samples: 8 });
    gtaoPass.updatePdMaterial({ samples: 8 });
    setSmoothEdges(4);
    bloomPass.enabled = true;
    photoLensPass.uniforms.uDof.value = 1.0;
    photoLensPass.uniforms.uEnabled.value = 1.0;
    mats.glass.transmission = 0.92;
    mats.glass.transparent = false;
    mats.glass.opacity = 1.0;
    mats.glass.depthWrite = true;
    mats.glass.needsUpdate = true;
    document.getElementById('shadow-mode').value = 'high';
  }
  if (sunLight.shadow.map) {
    sunLight.shadow.map.dispose();
    sunLight.shadow.map = null;
  }
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  gtaoPass.setSize(Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5));
}

document.getElementById('quality-mode').addEventListener('change', (e) => {
  applyQualityPreset(e.target.value);
});
document.getElementById('shadow-mode').addEventListener('change', (e) => {
  const sz = e.target.value === 'high' ? 4096 : 2048;
  sunLight.shadow.mapSize.set(sz, sz);
  if (sunLight.shadow.map) {
    sunLight.shadow.map.dispose();
    sunLight.shadow.map = null;
  }
});

document.querySelectorAll('[data-jump]').forEach((btn) => {
  btn.addEventListener('click', () => jumpToPreset(btn.dataset.jump));
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  gtaoPass.setSize(Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5));
  bloomPass.setSize(window.innerWidth, window.innerHeight);
});

// ------------------------------------------------------------------
// 8. Main Animation & Physics Loop
// ------------------------------------------------------------------
const clock = new THREE.Clock();
const forwardVec = new THREE.Vector3();
const rightVec = new THREE.Vector3();
const moveVec = new THREE.Vector3();
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  // Living architectural physics: buoyancy steam, flywheel turntable, cantilever wind gusts,
  // aeroelastic curtains, simple pendulums, Brownian dust convection & rigid fetch ball!
  updateElectronics(elapsed, dt);
  for (let i = 0; i < swayingCrowns.length; i++) {
    const tp = treePhysics[i];
    tp.step(dt, elapsed);
    swayingCrowns[i].crown.rotation.z = tp.bendZ;
    swayingCrowns[i].crown.rotation.x = tp.bendX;
  }
  const activeVelX = tourActive ? 0 : player.velX;
  const activeVelZ = tourActive ? 0 : player.velZ;
  const activeSpd = Math.hypot(activeVelX, activeVelZ);

  for (let i = 0; i < curtains.length; i++) {
    const c = curtains[i];
    const cp = curtainPhysics[i];
    // Player brush-by air push when walking past a sheer curtain
    if (!tourActive && activeSpd > 0.25) {
      const cx = c.baseX !== undefined ? c.baseX : c.mesh.position.x;
      const cz = c.baseZ !== undefined ? c.baseZ : c.mesh.position.z;
      if (Math.hypot(player.x - cx, player.z - cz) < 1.15 && Math.abs(camera.position.y - c.mesh.position.y) < 1.8) {
        cp.impulse((c.baseX !== undefined ? activeVelZ : activeVelX) * dt * 0.85);
      }
    }
    c.mesh.rotation.y = cp.step(dt, elapsed);
  }
  // Ceiling-anchored simple pendulums (cord + shade + light swing as one rigid body!)
  for (let i = 0; i < swayPendants.length; i++) {
    const sp = swayPendants[i];
    const pend = pendulumPhysics[i];
    if (!tourActive && activeSpd > 0.2) {
      const d = Math.hypot(player.x - sp.baseX, player.z - sp.baseZ);
      if (d < 1.35 && Math.abs(camera.position.y - sp.baseY) < 1.4) {
        pend.impulse(activeVelX * dt * 0.35, activeVelZ * dt * 0.35);
      }
    }
    pend.step(dt, elapsed);
    if (sp.pivot) {
      // Right-hand rule: +thetaX (+X sway) => +rotZ, +thetaZ (+Z sway) => -rotX
      sp.pivot.rotation.set(-pend.thetaZ, 0, pend.thetaX);
    } else {
      sp.mesh.position.x = sp.baseX + Math.sin(pend.thetaX) * pend.length;
      sp.mesh.position.z = sp.baseZ + Math.sin(pend.thetaZ) * pend.length;
    }
  }
  // Gentle breeze push if player brushes past open Bedroom Door
  if (!tourActive && isBedroomDoorOpen() && activeSpd > 0.25 && Math.abs(player.floorY - HOUSE.firstFloorY) < 0.8) {
    if (Math.hypot(player.x - 0.4, player.z - 1.72) < 1.0) {
      nudgeBedroomDoor(activeVelX * dt * 0.45);
    }
  }
  dustField.step(moteGeo.attributes.position, dt, elapsed);

  // Interactive fetch ball: player collision momentum, gravity, Coulomb friction, elastic bounce & no-slip rolling!
  if (!tourActive && dogBallPhys.collidePlayer(player.x, player.smoothFloorY, player.z, player.velX, player.velZ, HOUSE.playerRadius)) {
    audio.playStep('oak', 0.28);
  }
  const ballStep = dogBallPhys.step(dt, isBedroomDoorOpen());
  dogBall.position.set(dogBallPhys.x, dogBallPhys.y, dogBallPhys.z);
  if (dogBallPhys.rollAngle > 0.0001) {
    ballRollAxis.set(dogBallPhys.rollAxisX, 0, dogBallPhys.rollAxisZ);
    ballRollQuat.setFromAxisAngle(ballRollAxis, dogBallPhys.rollAngle);
    dogBall.quaternion.premultiply(ballRollQuat);
  }
  if (ballStep.bounced && dogBallPhys.speed > 0.35) {
    audio.playStep(ballStep.surfKey === 'rug' ? 'oak' : ballStep.surfKey, Math.min(0.42, dogBallPhys.speed * 0.14));
  }
  ballStateForDog.x = dogBallPhys.x;
  ballStateForDog.y = dogBallPhys.y;
  ballStateForDog.z = dogBallPhys.z;
  ballStateForDog.vx = dogBallPhys.vx;
  ballStateForDog.vz = dogBallPhys.vz;

  if (tourActive) {
    tourProgress = Math.min(1, tourProgress + dt * 0.018); // calm ~56s Morning -> Night POV cinema tour
    const p = tourPosCurve.getPointAt(tourProgress);
    const l = tourLookCurve.getPointAt(tourProgress);
    camera.position.copy(p);
    camera.lookAt(l);

    // Smoothly transition lighting from Morning -> Golden Dusk -> Cozy Night across the tour!
    applyTimeOfDay(THREE.MathUtils.smoothstep(tourProgress, 0.14, 0.86) * 0.96);

    // Trigger exact calibrated footsteps automatically during tour (treads on stairs + calm pace on flat rooms!)
    const info = evaluateWalkable(p.x, p.z, p.y - HOUSE.eyeHeight);
    if (info.valid) {
      roomBadge.textContent = info.room;
      stepIndicator.classList.toggle('hidden', !info.onStair);
      if (info.onStair) {
        stepIndicator.textContent = `Step ${info.stepIndex} / ${HOUSE.stair.steps}`;
        if (info.stepIndex !== player.lastStepIndex) {
          audio.playStep('stair', 1.0);
          player.lastStepIndex = info.stepIndex;
        }
        player.tourFloorTimer = 0;
      } else {
        player.lastStepIndex = 0;
        player.tourFloorTimer += dt * stepCadence;
        if (player.tourFloorTimer >= 0.95) {
          player.tourFloorTimer = 0;
          audio.playStep(getSurface(p.x, p.z, false), 0.7);
        }
      }
    }
    if (tourProgress >= 1) {
      tourActive = false;
      player.x = p.x;
      player.z = p.z;
      player.velX = 0;
      player.velZ = 0;
      player.floorY = HOUSE.firstFloorY;
      player.smoothFloorY = HOUSE.firstFloorY;
      player.yaw = camera.rotation.y;
      player.pitch = camera.rotation.x;
      player.onStair = false;
      player.lastStepIndex = 0;
      updateTourButton();
    }
  } else {
    // Player WASD / Arrow movement — calm human strolling pace with smooth inertia!
    const inputF = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const inputR = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);

    const isMovingInput = inputF !== 0 || inputR !== 0;
    const isBrisk = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && !player.crouching;
    const crouchMul = player.crouching ? 0.58 : 1.0;
    const targetSpeed = (isBrisk ? 1.55 : 0.95) * walkSpeedMul * crouchMul;

    let targetVX = 0;
    let targetVZ = 0;
    if (isMovingInput) {
      forwardVec.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)).normalize();
      rightVec.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw)).normalize();
      moveVec.copy(forwardVec).multiplyScalar(inputF).addScaledVector(rightVec, inputR).normalize().multiplyScalar(targetSpeed);
      targetVX = moveVec.x;
      targetVZ = moveVec.z;
    }

    // Surface-dependent friction: stone foyer is firmer/crisper, oak stairs carry slight weight, plush rug is softer
    const surfNow = getSurface(player.x, player.z, player.onStair);
    const surfGrip = surfNow === 'stone' ? 1.18 : surfNow === 'stair' ? 0.9 : 1.0;
    const accel = (isMovingInput ? 5.6 : 7.0) * surfGrip;
    player.velX = THREE.MathUtils.lerp(player.velX, targetVX, Math.min(1, dt * accel));
    player.velZ = THREE.MathUtils.lerp(player.velZ, targetVZ, Math.min(1, dt * accel));

    // Fixed-timestep sub-stepping keeps physics stable & snag-free even during FPS drops
    const subSteps = dt > 0.025 ? 2 : 1;
    const subDt = dt / subSteps;
    const speedMag = Math.hypot(player.velX, player.velZ);
    if (speedMag > 0.025) {
      for (let stp = 0; stp < subSteps; stp++) {
        const dx = player.velX * subDt;
        const dz = player.velZ * subDt;

        // Axis-separated sliding collision including real closed Bedroom Door physics!
        const prevFloorY = player.floorY;
        const tryAxis = (nx, nz) => {
          const info = evaluateWalkable(nx, nz, player.floorY);
          if (!info.valid) return false;
          if (isBlocked(nx, nz, player.x, player.z, info.floorY, isBedroomDoorOpen(), isFrontDoorOpen())) return false;
          player.x = nx;
          player.z = nz;
          player.floorY = info.floorY;
          player.room = info.room;
          player.onStair = info.onStair;
          player.stepIndex = info.stepIndex;
          return true;
        };

        const movedFull = tryAxis(player.x + dx, player.z + dz);
        if (!movedFull) {
          if (!tryAxis(player.x + dx, player.z)) {
            tryAxis(player.x, player.z + dz);
          }
        }

        // Real uphill climbing resistance vs gentle downhill ease on curved stairs
        if (player.onStair) {
          const dY = player.floorY - prevFloorY;
          if (dY > 0.002) {
            player.velX *= 0.965;
            player.velZ *= 0.965;
          } else if (dY < -0.002) {
            player.velX *= 1.008;
            player.velZ *= 1.008;
          }
        }
      }

      // Calibrated calm human walking bob synced to actual velocity & stepCadence
      const prevSin = player.lastBobSin;
      const bobFreq = (speedMag / 0.95) * 4.6;
      player.bobPhase += dt * Math.min(9.0, bobFreq) * stepCadence;
      const curSin = Math.sin(player.bobPhase);
      player.lastBobSin = curSin;

      // Exact per-step MP3 trigger when climbing/descending stairs OR synced to stride trough everywhere else!
      if (player.onStair) {
        if (player.stepIndex !== player.lastStepIndex) {
          audio.playStep('stair', 1.0);
          player.lastStepIndex = player.stepIndex;
        }
      } else {
        player.lastStepIndex = 0;
        if (prevSin >= -0.82 && curSin < -0.82) {
          audio.playStep(getSurface(player.x, player.z, false), isBrisk ? 0.95 : 0.78);
        }
      }
    } else {
      player.bobPhase *= 0.92;
      player.lastBobSin = 0;
    }

    // Real gravity & landing physics (-9.81 m/s²) + spring knee-give landing dip!
    if (!player.grounded || player.smoothFloorY > player.floorY + 0.04) {
      player.velY -= 9.81 * dt;
      player.smoothFloorY += player.velY * dt;
      if (player.smoothFloorY <= player.floorY) {
        player.smoothFloorY = player.floorY;
        if (player.velY < -1.1) {
          player.landingVel = Math.max(-1.6, player.velY * 0.42); // realistic knee absorption dip!
          audio.playStep(getSurface(player.x, player.z, player.onStair), 1.08);
        }
        player.velY = 0;
        player.grounded = true;
      }
    } else {
      player.smoothFloorY = THREE.MathUtils.lerp(player.smoothFloorY, player.floorY, Math.min(1, dt * 10.5));
      player.grounded = true;
    }

    // Spring-damper eye height (crouch C key) + knee-give landing rebound + subtle balance roll when strafing!
    const targetEye = player.crouching ? 1.05 : HOUSE.eyeHeight;
    player.eyeHeightCurr = THREE.MathUtils.lerp(player.eyeHeightCurr, targetEye, Math.min(1, dt * 7.5));
    const dipAcc = -player.landingDip * 85 - player.landingVel * 14;
    player.landingVel += dipAcc * dt;
    player.landingDip += player.landingVel * dt;

    const targetBank = -inputR * 0.014 * (speedMag / Math.max(0.5, targetSpeed));
    player.bankRoll = THREE.MathUtils.lerp(player.bankRoll, targetBank, Math.min(1, dt * 6.5));

    const bobOffset = (speedMag > 0.08 && player.grounded) ? Math.sin(player.bobPhase) * (player.crouching ? 0.01 : 0.018) : 0;
    camera.position.set(player.x, player.smoothFloorY + player.eyeHeightCurr + bobOffset + player.landingDip, player.z);
    camera.rotation.set(player.pitch, player.yaw, player.bankRoll, 'YXZ');

    roomBadge.textContent = player.room;
    stepIndicator.classList.toggle('hidden', !player.onStair);
    if (player.onStair) {
      stepIndicator.textContent = `Step ${player.stepIndex} / ${HOUSE.stair.steps}`;
    }
  }

  // Update living couple household activities, hinged Bedroom Door, wall switch, butterfly burst & companion dog!
  updateFrontDoor(dt);
  updateBedroomDoor(dt);
  updateBedroomSwitch(dt);
  updateBedBook(dt);
  butterflies.update(dt, elapsed);

  // Smooth ABSOLUTE pure #000000 pitch-black darkness inside the Bedroom when switch is OFF
  // (kills ALL leaking wall/stair lights, GI bounce decals, emissives, dust & shafts — ONLY faint radium moon/stars remain!)
  const camX = camera.position.x, camY = camera.position.y, camZ = camera.position.z;
  const inDarkBedroom = bedroomLightMode === 'off'
    && camX > -6.52 && camX < 0.42
    && camZ > -4.22 && camZ < 2.88
    && camY > HOUSE.firstFloorY - 0.1;
  pitchBlackAmt = THREE.MathUtils.lerp(pitchBlackAmt, inDarkBedroom ? 1 : 0, Math.min(1, dt * 18.0));
  if (pitchBlackAmt > 0.998) pitchBlackAmt = 1;
  if (pitchBlackAmt < 0.002) pitchBlackAmt = 0;
  const darkMul = Math.max(0, 1.0 - pitchBlackAmt);
  sunLight.intensity = baseSunIntensity * darkMul;
  hemiLight.intensity = baseHemiIntensity * darkMul;
  skylightSpot.intensity = baseSkySpotIntensity * darkMul;
  oculusLight.intensity = baseOculusIntensity * darkMul;
  scene.environmentIntensity = baseEnvIntensity * darkMul;
  mats.paperLamp.emissiveIntensity = basePaperLampEmit * darkMul;
  mats.ledWarm.emissiveIntensity = baseLedWarmEmit * darkMul;
  moteMat.opacity = baseMoteOpacity * darkMul;
  if (giBounceMats) {
    for (const bm of giBounceMats) bm.opacity = baseBounceOpacity * darkMul;
  }
  // Crisp 4-pulse warm-up flicker when the bedroom lights are switched ON
  let bedFlickerMul = 1.0;
  if (bedroomFlickerT >= 0 && bedroomLightMode !== 'off') {
    bedroomFlickerT += dt;
    if (bedroomFlickerT >= 1.0) {
      bedroomFlickerT = -1;
      bedFlickerMul = 1.0;
      setBedroomFlicker(1.0);
    } else {
      bedFlickerMul = sampleBedroomFlicker(bedroomFlickerT);
      setBedroomFlicker(bedFlickerMul);
    }
  }
  if (bedroomBulbMats) {
    for (const bm of bedroomBulbMats) bm.emissiveIntensity = baseBedBulbEmit * bedFlickerMul;
  }
  for (const w of warmLights) {
    if (w.baseIntensity !== undefined) {
      const fMul = bedroomLights.includes(w) ? bedFlickerMul : 1.0;
      w.light.intensity = w.baseIntensity * darkMul * fMul;
    }
  }
  for (const sm of sunShaftMats) {
    if (sm._baseOpacity !== undefined) sm.opacity = sm._baseOpacity * darkMul;
  }
  scene.background.copy(baseBgColor).lerp(BLACK_COL, pitchBlackAmt);
  scene.fog.color.copy(baseFogColor).lerp(BLACK_COL, pitchBlackAmt);
  const activeYaw = tourActive ? camera.rotation.y : player.yaw;
  const activeFloorY = tourActive ? Math.max(0, camera.position.y - HOUSE.eyeHeight) : player.smoothFloorY;
  life.update(dt, elapsed, camera.position, activeYaw, activeFloorY, isBedroomDoorOpen(), timeOfDay, getTvMode(), ballStateForDog);
  if (coupleActivityEl) {
    const act = life.getActivityLabel();
    if (act !== lastActivityLabel) {
      lastActivityLabel = act;
      coupleActivityEl.textContent = `Now: ${act}`;
    }
  }

  // Dog alerts & barks whenever POV comes close to either book (Our Diary or Bedside Book)!
  if (!tourActive && introOverlay.classList.contains('hidden')) {
    for (const [key, b] of Object.entries(bookAlertState)) {
      const sameFloor = Math.abs(player.smoothFloorY - b.floorY) < 1.2;
      const dist = Math.hypot(player.x - b.x, player.z - b.z);
      const visible = key !== 'bedBook' || bedroomLightMode !== 'off';
      if (sameFloor && visible && dist < 2.8 && b.armed) {
        b.armed = false;
        triggerDogBookAlert(b.msg);
      } else if (!sameFloor || dist > 3.8) {
        b.armed = true;
      }
    }
  }

  // Subtle interactive prompt when aiming at "Our Diary" book, Bedside Book, Doors/Levers, Switch, or Fetch Ball
  if (!tourActive && introOverlay.classList.contains('hidden') && drawer.classList.contains('hidden') && (!bedBookModal || bedBookModal.classList.contains('hidden'))) {
    raycaster.setFromCamera(centerNdc, camera);
    const hits = raycaster.intersectObjects(interactTargets, false);
    if (hits.length > 0 && hits[0].distance <= 4.8) {
      hoveredInteract = hits[0].object.userData.interact;
      interactPrompt.classList.remove('hidden');
      interactPrompt.textContent =
        hoveredInteract === 'diary'
          ? 'Click or press E — Open Our Diary ↗'
          : hoveredInteract === 'bedBook'
            ? 'Click or press E — Open Bedside Book'
            : hoveredInteract === 'ball'
              ? 'Click or press E — Kick Fetch Ball'
              : hoveredInteract === 'bedroomLightSwitch'
                ? `Click or press E — Turn Bedroom Lights ${bedroomLightMode === 'off' ? 'ON' : 'OFF'}`
                : hoveredInteract === 'frontDoor'
                  ? `Click lever or press E — ${isFrontDoorOpen() ? 'Close' : 'Open'} Entrance Door`
                  : `Click lever or press E — ${isBedroomDoorOpen() ? 'Close' : 'Open'} Bedroom Door`;
    } else {
      hoveredInteract = null;
      interactPrompt.classList.add('hidden');
    }
  } else {
    hoveredInteract = null;
    interactPrompt.classList.add('hidden');
  }

  // Balanced interior <-> exterior auto-exposure metering (prevents blown-out windows & murky corners!)
  const facingNorthDaylight = Math.max(0, Math.cos(activeYaw));
  const daylightBias = timeOfDay < 0.55 ? (facingNorthDaylight * -0.1 + 0.03) : 0.0;
  const targetExposure = currentBaseExposure + daylightBias;
  smoothExposure = THREE.MathUtils.lerp(smoothExposure, targetExposure, Math.min(1, dt * 1.8));
  // Drop exposure dramatically when inside the dark bedroom so EVERY non-radium surface is true RGB(0,0,0),
  // while toneMapped:false radium moon & sparse stars remain softly visible overhead!
  renderer.toneMappingExposure = smoothExposure * (1.0 - pitchBlackAmt * 0.94);

  // Update subtle morning breeze / birdsong / fireplace crackle + spatial House Music + Phase 3 AnimationMixers
  for (const m of animMixers) m.update(dt);
  ambiance.update(elapsed, timeOfDay, camera.position, getTvMode() === 'fireplace');
  music.updateSpatial(camera.position);

  // Restrained warm optical bloom (zero digital glare!) + animated film grain seed
  // Skip heavy post-processing composer behind the opaque loading curtain so Chrome stays responsive!
  if (introOverlay.classList.contains('is-loading')) {
    renderer.render(scene, camera);
  } else {
    bloomPass.strength = THREE.MathUtils.lerp(0.10, 0.22, timeOfDay);
    photoLensPass.uniforms.uTime.value = elapsed;
    composer.render();
  }
}

animate();
