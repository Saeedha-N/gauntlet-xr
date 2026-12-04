import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// --- Tunable constants (meters unless noted) -------------------------------
// Pinch hysteresis: a pinch starts below START and only releases above RELEASE.
const PINCH_START_DIST = 0.02;
const PINCH_RELEASE_DIST = 0.04;
// A starting pinch grabs the nearest free stone whose center is this close to the pinch point.
const GRAB_RADIUS = 0.06;
// The nearest free stone this close to the right index fingertip is highlighted.
const HOVER_RADIUS = 0.08;
const HOVER_SCALE = 1.1;             // × normal size while hovered
const HOVER_EMISSIVE_BOOST = 2.0;    // × normal emissiveIntensity while hovered
// Scatter ring around the user's position when AR starts.
const SCATTER_MIN_RADIUS = 0.8;
const SCATTER_MAX_RADIUS = 1.5;
const SCATTER_ARC_DEG = 180;         // centered on the starting view direction: front and both sides
const SCATTER_JITTER = 0.2;          // random angle jitter, as a fraction of the angle between stones
const STONE_HEIGHT = 0.95;           // stone center above the floor (about waist height)
const PEDESTAL_GAP = 0.07;           // stone center floats this far above its pedestal top (clears the 2.8× Mind stone)
const ASSUMED_EYE_HEIGHT = 1.6;      // floor estimate below the head if 'local-floor' is not granted

const STONE_NAMES = ['Stone_Power', 'Stone_Space', 'Stone_Reality', 'Stone_Soul', 'Stone_Time', 'Stone_Mind'];

// --- Stones: scale, charge-up, auto-fit ------------------------------------
// Stone_X fits Socket_X. The glove also has a Power stone and socket: it fits
// like the others, but only COMPLETE_STONES count towards the complete surge.
const DISPLAY_SCALE_FREE = 2.8;      // × model scale for every stone not seated in the glove
const FIT_SHRINK_DISTANCE = 0.30;    // m: a held stone shrinks (smoothstep 2.8 → 1.0) and charges up inside this distance of its socket
const FIT_SNAP_DISTANCE = 0.05;      // m: inside this it leaves the pinch and seats itself
const FIT_SEAT_DURATION = 0.2;       // s: ease-in move into the exact socket pose
const FREE_EASE_RATE = 10;           // 1/s: a stone let go near its socket eases back to full size and its rest orientation
const CHARGE_EMISSIVE_MAX = 2.0;     // × base emissive intensity when the stone reaches its socket
const CHARGE_RING_SIZE_MIN = 0.03;   // m: circle_05 at the socket, at the edge of the shrink range…
const CHARGE_RING_SIZE_MAX = 0.12;   // m: …and right at the socket
const CHARGE_RING_OPACITY_MAX = 0.9;
const GLOW_SIZE_RATIO = 6;           // fitted-stone light_01 glow width = stone radius × this
const GLOW_OPACITY = 0.35;
const GLOW_PULSE_DEPTH = 0.3;        // ± fraction of GLOW_OPACITY
const GLOW_PULSE_PERIOD = 2.6;       // s
const GLOW_FADE_IN = 0.6;            // s after seating
const COMPLETE_STONES = ['Stone_Space', 'Stone_Reality', 'Stone_Soul', 'Stone_Time', 'Stone_Mind'];
const COMPLETE_SURGE_DELAY = 0.6;    // s after the last of COMPLETE_STONES starts its fit burst
const STONE_TINTS = {
  Stone_Space: '#3A7BFF',
  Stone_Reality: '#FF2A2A',
  Stone_Soul: '#FF7A1A',
  Stone_Time: '#2BFF6A',
  Stone_Mind: '#FFD21A',
  Stone_Power: '#8A3BFF',            // not in the five; matches the model's violet
};

// Desktop test: keys 1–5 fit these stones, key 0 resets. The stones wait in a
// row above the spinning preview glove (meters, in the preview's world space).
const DESKTOP_FIT_KEYS = { 1: 'Stone_Space', 2: 'Stone_Reality', 3: 'Stone_Soul', 4: 'Stone_Time', 5: 'Stone_Mind' };
const DESKTOP_ROW_Y = 0.23;
const DESKTOP_ROW_Z = -0.05;
const DESKTOP_ROW_HALF_WIDTH = 0.3;

// --- Fit burst (playFitBurst) ----------------------------------------------
// Times in seconds from t = 0, the moment the stone is seated. Sizes in meters.
const BURST_START = 0.05;            // the white-out, flare and the rest start here
const WHITEOUT_ENABLED = true;
const WHITEOUT_COLOR = '#FFF4DC';    // warm white, full-view quad
const WHITEOUT_OPACITY = 0.7;
const WHITEOUT_HOLD = 0.08;          // s at full opacity…
const WHITEOUT_FADE = 0.35;          // …then fades over this
const FLARE_SIZE = 0.35;             // star_09 core, untinted (white-hot)
const FLARE_GROW = 0.08;             // s: 0 → FLARE_SIZE
const FLARE_FADE = 0.6;
const MAGIC_SIZE_RATIO = 1.25;       // magic_05 (tinted) relative to FLARE_SIZE
const MAGIC_ROTATION_DEG = 15;
const MAGIC_OPACITY = 0.85;
const MAGIC_FADE = 0.8;
const STREAK_WIDTH = 0.7;            // flare_01 stretched into a horizontal lens streak
const STREAK_HEIGHT = 0.05;
const STREAK_TINT = 0.35;            // 0 = white, 1 = full tint
const STREAK_FADE = 0.5;
const RAYS_SIZE_START = 0.15;        // scorch_01 light rays at the socket
const RAYS_SIZE_END = 0.5;
const RAYS_OPACITY = 0.8;
const RAYS_FADE = 0.6;
const RAYS_SPIN = 0.5;               // rad/s
const HALO_SIZE = 0.55;              // circle_05, larger than the flare
const HALO_OPACITY = 0.55;
const HALO_FADE = 1.0;
const BURST_LIGHT_PEAK = 6;          // point light at the socket, in the tint
const BURST_LIGHT_DECAY = 0.8;       // s back to 0
const BURST_LIGHT_DISTANCE = 0.6;    // m range
const SHOCK_SIZE_START = 0.02;       // circle_02 shockwave
const SHOCK_SIZE_END = 0.25;
const SHOCK_FADE = 0.5;
const SPARK_COUNT = 60;              // star_04
const SPARK_LIFE = 0.8;
const SPARK_SPEED_MIN = 0.4;         // m/s
const SPARK_SPEED_MAX = 1.4;
const SPARK_OUTWARD = 0.8;           // bias along the socket's outward normal
const SPARK_DOWNWARD = 0.5;          // bias downward
const SPARK_SIZE_MIN = 0.012;
const SPARK_SIZE_MAX = 0.03;
const SPARK_WHITE_MIX = 0.6;         // each spark is mixed up to this far toward white

// --- Arc crawl (part h of the fit burst; also the complete surge) ----------
const CRAWL_START = 0.1;             // s after seating
const CRAWL_END = 1.5;
const CRAWL_FADE_OUT = 0.5;          // s: everything thins out and fades over the last part
const FOREARM_LENGTH = 0.25;         // m: forearm line from the wrist joint, pointing away from the fingers
const FOREARM_SURFACE_OFFSET = 0.075; // m toward the back of the hand, so forearm effects sit on the cuff/arm, not inside it
const FOREARM_LATERAL_SPREAD = 0.025; // m sideways scatter about that line
const SURFACE_SAMPLES = 600;         // glove-surface points sampled once for the crawl effects
const SURFACE_BACK_MIN = 0.3;        // keep points whose normal faces the back of the hand at least this much (dot)
const SURFACE_LIFT = 0.004;          // m off the surface
const CRACKLE_MIN = 4;               // spark_01..04 crackle billboards over the glove
const CRACKLE_MAX = 6;
const CRACKLE_SWAP_FRAMES_MIN = 2;   // swap texture, rotation and size every 2–3 frames
const CRACKLE_SWAP_FRAMES_MAX = 3;
const CRACKLE_SIZE_MIN = 0.035;
const CRACKLE_SIZE_MAX = 0.08;
const CRACKLE_OPACITY = 0.9;
const CRACKLE_HOP_CHANCE = 0.35;     // chance per swap to jump to a new spot on the glove
const BOLT_COUNT = 2;                // spark_05/06 bolts running up the forearm
const BOLT_LENGTH_MIN = 0.06;
const BOLT_LENGTH_MAX = 0.11;
const BOLT_WIDTH = 0.035;
const BOLT_SPEED_MIN = 0.35;         // m/s, wrist toward elbow
const BOLT_SPEED_MAX = 0.7;
const BOLT_ON_CHANCE = 0.6;          // per-frame flicker
const BOLT_OPACITY = 0.9;
const GLINT_RATE = 30;               // star_01 glints spawned per second
const GLINT_SLOTS = 10;              // glints alive at once per crawl (× density)
const GLINT_LIFE_MIN = 0.1;
const GLINT_LIFE_MAX = 0.2;
const GLINT_SIZE_MIN = 0.012;
const GLINT_SIZE_MAX = 0.028;
const GLINT_VIOLET = '#B07CFF';
const GLINT_VIOLET_CHANCE = 0.25;    // the rest are white
const DUST_COUNT = 4;                // scorch_03 energy dust drifting along the forearm
const DUST_SIZE_MIN = 0.04;
const DUST_SIZE_MAX = 0.08;
const DUST_OPACITY = 0.2;
const DUST_SPEED = 0.05;             // m/s
const DUST_SPIN = 1.0;               // rad/s
const ARC_MIN = 6;                   // jagged line strips from the socket over the glove
const ARC_MAX = 10;
const ARC_REACH_START = 0.04;        // m: arcs first end this close to the socket…
const ARC_REACH_END = 0.16;          // …and spread out to this far…
const ARC_SPREAD_TIME = 0.5;         // …over this many seconds
const ARC_RETARGET_MIN = 0.06;       // s between new end points for each arc
const ARC_RETARGET_MAX = 0.16;
const ARC_JITTER = 0.012;            // m: random midpoint offset, regenerated every frame
const ARC_BULGE = 0.25;              // arc height off the surface, × its length
const ARC_INTENSITY = 1.6;           // line brightness
const ARC_FLICKER = 0.4;             // random brightness drop per frame, 0..1

// --- Complete surge (all of COMPLETE_STONES fitted) ------------------------
const SURGE_DURATION = 3.0;          // s of arc crawl in all five tints
const SURGE_DENSITY = 2;             // × crawl sprites, bolts and arcs (still within the caps)
const SURGE_WHITEOUT_HOLD = 0.12;
const SURGE_STONE_PULSE_TIME = 1.0;  // s: all stones pulse together, then settle to their steady glow
const SURGE_STONE_PULSE_COUNT = 3;   // pulses within that time
const SURGE_STONE_PULSE_PEAK = 4.0;  // × base emissive intensity at the top of a pulse
const SURGE_GLOW_GROWTH = 0.6;       // glow sprite grows by up to this fraction during the pulse
const SURGE_GLOW_OPACITY = 0.6;      // extra glow opacity at the top of a pulse

// --- Audio (Web Audio; gains are linear 0..1) ------------------------------
const MASTER_GAIN = 1.0;
const PANNER_REF_DISTANCE = 0.5;     // m: HRTF panners play at full level inside this distance
const PANNER_ROLLOFF = 1;            // inverse-distance rolloff beyond it
const CHARGE_GAIN_MAX = 0.6;         // charge.mp3 level at the socket; 0 at FIT_SHRINK_DISTANCE
const CHARGE_LOOP = true;            // repeat charge.mp3 while the stone stays in range
const CHARGE_FADE = 0.08;            // s: fade-out on release or fit
const CHARGE_GAIN_SMOOTHING = 0.03;  // s time constant for the proximity volume
const CLICK_GAIN = 0.8;              // stone_click at t = 0
const DUCK_GAIN = 0.15;              // master gain at the bottom of the "suck-in"…
const DUCK_TIME = 0.06;              // …ramped down over 0–0.06 s, restored as the hit lands
const BOOM_GAIN = 1.0;               // impact_boom at t = DUCK_TIME
const CRACKLE_GAIN = 0.6;            // crackle at t = DUCK_TIME
const HUM_HIT_GAIN = 0.4;            // hum_loop played once at t = DUCK_TIME…
const HUM_HIT_FADE = 2.5;            // …fading out over this
const FIT_SOUND_TAIL = 3.5;          // s the fit's panner lives (longest layer plus margin)
const STONE_PLAYBACK_RATES = {       // per-stone variety, applied to boom, crackle and hum
  Stone_Space: 1.05,
  Stone_Reality: 0.95,
  Stone_Soul: 1.0,
  Stone_Time: 1.1,
  Stone_Mind: 0.9,
  Stone_Power: 1.0,
};
const SURGE_GAIN = 1.0;              // complete_surge
const HUM_LOOP_GAIN = 0.25;          // hum_loop, looping after the surge for as long as the glove is worn
const HUM_LOOP_FADE_IN = 1.0;        // s, overlapping the end of the surge
const HUM_LOOP_STOP_FADE = 0.3;      // s, on reset or session end
const HUM_WEAR_SMOOTHING = 0.15;     // s time constant: hum fades while the left hand isn't tracked
// Fallback synthesis, used per layer when its file failed to load.
const SYNTH_CHARGE_FREQ_START = 300; // Hz, triangle…
const SYNTH_CHARGE_FREQ_END = 900;   // …rising over…
const SYNTH_CHARGE_TIME = 1.0;       // …this many seconds, with rising gain
const SYNTH_CHARGE_GAIN_START = 0.1;
const SYNTH_CLICK_LENGTH = 0.003;    // s noise burst…
const SYNTH_CLICK_HIGHPASS = 3000;   // …through this highpass (Hz)
const SYNTH_BOOM_FREQ_START = 110;   // Hz sine sweep…
const SYNTH_BOOM_FREQ_END = 28;
const SYNTH_BOOM_TIME = 0.7;         // s
const SYNTH_BOOM_ATTACK = 0.005;     // s
const SYNTH_BOOM_NOISE_TIME = 0.15;  // s of filtered noise on the attack…
const SYNTH_BOOM_NOISE_LOWPASS = 900; // …below this (Hz)
const SYNTH_BOOM_NOISE_GAIN = 0.6;
const SYNTH_CRACKLE_LOW = 2000;      // Hz, bandpass edges
const SYNTH_CRACKLE_HIGH = 8000;
const SYNTH_CRACKLE_TIME = 1.2;      // s
const SYNTH_CRACKLE_GATE_MIN = 0.010; // s between random on/off flips
const SYNTH_CRACKLE_GATE_MAX = 0.040;
const SYNTH_HUM_FREQS = [55, 110];   // Hz, each doubled with a detuned copy
const SYNTH_HUM_DETUNE = 0.8;        // Hz offset of the copy
const SYNTH_HUM_HIGH_FREQ = 330;
const SYNTH_HUM_HIGH_GAIN = 0.12;
const SYNTH_HUM_TREMOLO = 4;         // Hz
const SYNTH_HUM_TREMOLO_DEPTH = 0.35;
const SYNTH_HUM_GAIN = 0.35;         // per sine
const SYNTH_SURGE_TIME = 3.0;        // s: boom + crackle + hum together…
const SYNTH_SURGE_GAIN = 1.6;        // …and louder

// Debug: per-frame held-stone distance log, asset load table, FPS readout.
// Also switched on by adding ?debug to the page URL (handy on the headset).
const DEBUG_DEFAULT = false;
const DEBUG = DEBUG_DEFAULT || new URLSearchParams(location.search).has('debug');
const FPS_UPDATE_INTERVAL = 0.5;     // s between FPS readout updates (DEBUG only)
const FPS_TARGET = 72;               // readout turns red below this
const FPS_PANEL_WIDTH = 0.06;        // m: readout sprite on the glove…
const FPS_PANEL_OFFSET = [0, -0.07, -0.12]; // …at this glove-frame position (above the back of the cuff)

// Assets preloaded before Enter AR is enabled.
const VFX_TEXTURE_NAMES = [
  'star_09', 'magic_05', 'flare_01', 'scorch_01', 'scorch_03', 'circle_02', 'circle_05', 'light_01',
  'spark_01', 'spark_02', 'spark_03', 'spark_04', 'spark_05', 'spark_06', 'star_01', 'star_04',
];
const AUDIO_NAMES = ['charge', 'stone_click', 'impact_boom', 'crackle', 'hum_loop', 'complete_surge'];
const AUDIO_DECODE_SAMPLE_RATE = 48000; // Hz; the decoded buffers play in any AudioContext

// --- VFX renderer: budgets and drawing -------------------------------------
// All effect sprites are drawn as one instanced quad per texture (additive,
// depthWrite off, billboarded); arcs as one LineSegments. No post-processing.
const MAX_PARTICLES = 200;           // sparks alive at once
const MAX_LINE_STRIPS = 24;          // procedural arc strips per frame
const MAX_CRAWL_SPRITES = 40;        // arc-crawl sprites (crackle, bolts, glints, dust) per frame
const SPRITE_BATCH_CAPACITY = 64;    // instances per texture per frame (the spark texture gets MAX_PARTICLES)
const SPRITE_CAMERA_PULL = 0.02;     // m: sprites drawn this much nearer the eye, so the glove surface doesn't cut them
const ARC_SEGMENTS = 8;              // segments per arc strip
const SPARK_TEXTURE = 'star_04';
const SPARK_GRAVITY = 1.5;           // m/s² ("light gravity")
const SPARK_DRAG = 2.0;              // 1/s velocity damping
const XR_FOVEATION = 1;              // 0..1 fixed foveated rendering (cheaper overdraw at the edges on Quest)

const button = document.getElementById('enter-ar');
const statusEl = document.getElementById('status');
const setStatus = (msg) => { statusEl.textContent = msg; };

// --- Renderer / scene ------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.xr.setFoveation(XR_FOVEATION);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.01, 20);
camera.position.set(0, 0, 0.6);

// Simple light. The bronze is metallic 1.0, which looks almost black under
// direct lights alone, so add a small PMREM room environment as well (README).
scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.5));
const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(0.5, 1, 0.8);
scene.add(sun);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

// --- Gauntlet --------------------------------------------------------------
// `anchor` receives the raw wrist-joint matrix each frame. The glove is its
// child, rotated 180° about (0, 1, -1)/√2 so that (README "Axis convention"):
//   glove +Y (fingers) -> joint -Z,  glove -Z (back) -> joint +Y,  glove -X (thumb) -> joint +X
// The glove origin is the wrist attachment point, so no offset is needed.
const anchor = new THREE.Group();
anchor.matrixAutoUpdate = false;
scene.add(anchor);

const WRIST_CORRECTION = new THREE.Quaternion()
  .setFromAxisAngle(new THREE.Vector3(0, 1, -1).normalize(), Math.PI);

let gauntlet = null;
async function loadGauntlet() {
  const gltf = await new GLTFLoader().loadAsync('assets/models/gauntlet.glb');
  gauntlet = gltf.scene;
  gauntlet.quaternion.copy(WRIST_CORRECTION);
  anchor.add(gauntlet);
  setUpStones(gauntlet);
}

// --- Asset preloading ------------------------------------------------------
// Everything loads before Enter AR is enabled. A texture or sound that fails
// gets a fallback (a soft procedural dot / a synthesized sound) and a warning.
const textures = {};     // name -> THREE.Texture
const audioBuffers = {}; // name -> AudioBuffer, or null to synthesize that layer
const loadLog = [];      // { kind, name, source: 'file' | 'fallback' }

function logLoad(kind, name, fromFile, err) {
  loadLog.push({ kind, name, source: fromFile ? 'file' : 'fallback' });
  if (!fromFile) {
    const why = (err && (err.message || err.type)) || String(err);
    console.warn(`[assets] ${kind} "${name}" failed to load (${why}); using the fallback.`);
  }
}

let fallbackTex = null;
function fallbackTexture() {
  if (fallbackTex) return fallbackTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.3, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  fallbackTex = new THREE.CanvasTexture(c);
  return fallbackTex;
}

const textureLoader = new THREE.TextureLoader();
async function loadTexture(name) {
  try {
    textures[name] = await textureLoader.loadAsync(`assets/vfx/${name}.png`);
    logLoad('texture', name, true);
  } catch (err) {
    textures[name] = fallbackTexture();
    logLoad('texture', name, false, err);
  }
}

// Decoding needs no user gesture in an OfflineAudioContext; the AudioContext
// that plays them is created later, inside the Enter AR tap.
const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
const decodeCtx = OfflineCtx ? new OfflineCtx(1, 1, AUDIO_DECODE_SAMPLE_RATE) : null;
async function loadAudio(name) {
  try {
    if (!decodeCtx) throw new Error('Web Audio is not available');
    const res = await fetch(`assets/audio/${name}.mp3`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    audioBuffers[name] = await decodeCtx.decodeAudioData(await res.arrayBuffer());
    logLoad('sound', name, true);
  } catch (err) {
    audioBuffers[name] = null;
    logLoad('sound', name, false, err);
  }
}

async function preload() {
  const total = 1 + VFX_TEXTURE_NAMES.length + AUDIO_NAMES.length;
  let done = 0;
  const tick = () => setStatus(`Loading assets… ${++done}/${total}`);
  setStatus(`Loading assets… 0/${total}`);
  await Promise.all([
    loadGauntlet().then(tick),
    ...VFX_TEXTURE_NAMES.map((n) => loadTexture(n).then(tick)),
    ...AUDIO_NAMES.map((n) => loadAudio(n).then(tick)),
  ]);
}

function onAssetsReady() {
  const fallbacks = loadLog.filter((e) => e.source === 'fallback').map((e) => e.name);
  if (DEBUG) {
    console.log('[assets] load sources:');
    console.table(loadLog);
    for (const e of loadLog) console.log(`[assets] ${e.kind} ${e.name}: ${e.source}`);
  }
  if (fallbacks.length) console.warn(`[assets] using fallbacks for: ${fallbacks.join(', ')}`);
  setUpVfx();
  placeStonesDesktop();
}

preload().then(
  async () => {
    onAssetsReady();
    await precompileVfx();
    await checkSupport();
  },
  (err) => {
    console.error(err);
    setStatus('Could not load assets/models/gauntlet.glb.');
  }
);

// --- Stones ----------------------------------------------------------------
// All six stones are taken off the glove and placed in the room in world
// (reference-space) coordinates. Their glove sockets stay, for auto-fit later.
const UP = new THREE.Vector3(0, 1, 0);
const PEDESTAL_HEIGHT = STONE_HEIGHT - PEDESTAL_GAP;
const PEDESTAL_GEOMETRY = new THREE.CylinderGeometry(0.035, 0.06, PEDESTAL_HEIGHT, 24);
const PEDESTAL_MATERIAL = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.8, metalness: 0.2 });

const stonesRoot = new THREE.Group(); // identity transform, so stone positions are world positions
stonesRoot.visible = false;           // shown once the stones are placed in AR
scene.add(stonesRoot);

// One record per stone:
//   name, object, restQuat, mats: [{ material, base }], pedestal,
//   socket (Object3D or null), socketLocal / seatNormal (glove frame), tint, radius,
//   home (scatter position), state flags (hovered, inRange, seating, fitted) and their timers.
const stones = [];
let stonesPlaced = false;
let heldStone = null;
let hoveredStone = null;
let pinching = false;
let usingFloor = false;
let gauntletComplete = false; // all of COMPLETE_STONES fitted and the surge played (used by the snap step later)
let surgeAt = -1;             // time the complete surge is due, or -1

function setUpStones(root) {
  const missing = [];
  root.updateMatrixWorld(true);
  const toGlove = root.matrixWorld.clone().invert();
  for (const name of STONE_NAMES) {
    const object = root.getObjectByName(name);
    if (!object) {
      missing.push(name);
      continue;
    }
    // Turn the stone so its table (flat top facet) faces up. The socket's seat
    // normal is the direction the table faces while it sits on the glove.
    const socket = root.getObjectByName(name.replace('Stone_', 'Socket_')) || null;
    const n = socket && socket.userData.seat_normal_gltf;
    const restQuat = new THREE.Quaternion();
    const seatNormal = new THREE.Vector3(0, 0, -1); // glove back, if the socket has no normal
    if (Array.isArray(n) && n.length === 3) {
      seatNormal.set(...n).normalize();
      restQuat.setFromUnitVectors(seatNormal, UP);
    }
    if (!socket) console.warn(`${name} has no matching socket, so it can't be fitted.`);
    const socketLocal = socket ? socket.getWorldPosition(new THREE.Vector3()).applyMatrix4(toGlove) : null;
    // Each stone has its own material, so its glow can change without cloning.
    const mats = [];
    let radius = 0.01;
    object.traverse((o) => {
      if (!o.isMesh) return;
      mats.push({ material: o.material, base: o.material.emissiveIntensity });
      o.geometry.computeBoundingSphere();
      const bs = o.geometry.boundingSphere;
      radius = Math.max(radius, bs.radius + bs.center.length());
    });
    const pedestal = new THREE.Mesh(PEDESTAL_GEOMETRY, PEDESTAL_MATERIAL);
    stonesRoot.add(object, pedestal); // re-parenting removes the stone from the glove
    object.scale.setScalar(DISPLAY_SCALE_FREE);
    stones.push({
      name, object, restQuat, mats, pedestal, socket, socketLocal, seatNormal, radius,
      tint: new THREE.Color(STONE_TINTS[name] || '#ffffff'),
      home: new THREE.Vector3(),
      hovered: false,
      inRange: false, shrink: 1, charge: 0,  // held near its socket: shrink 1 → 0, charge 0 → 1
      seating: false, seatT: 0,
      seatFromPos: new THREE.Vector3(), seatFromQuat: new THREE.Quaternion(), seatFromScale: 1,
      fitted: false, fittedAt: 0,
      glowPhase: Math.random() * Math.PI * 2,
    });
  }
  if (missing.length) console.error(`gauntlet.glb is missing stone(s): ${missing.join(', ')}`);
}

function stoneByName(name) {
  return stones.find((s) => s.name === name) || null;
}

function shuffled(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Spread the stones evenly over an arc in front of and beside the user, at a
// random distance each. Even spacing plus limited jitter keeps them apart.
// Returns false if the viewer pose isn't available yet, so it retries next frame.
function placeStones(frame, refSpace) {
  const viewer = frame.getViewerPose(refSpace);
  if (!viewer) return false;
  const { position: p, orientation: o } = viewer.transform;

  const forward = new THREE.Vector3(0, 0, -1)
    .applyQuaternion(new THREE.Quaternion(o.x, o.y, o.z, o.w));
  forward.y = 0;
  if (forward.lengthSq() < 1e-6) forward.set(0, 0, -1); // looking straight up or down
  forward.normalize();

  const floorY = usingFloor ? 0 : p.y - ASSUMED_EYE_HEIGHT;
  const arc = THREE.MathUtils.degToRad(SCATTER_ARC_DEG);
  const order = shuffled(stones);
  const step = order.length > 1 ? arc / (order.length - 1) : 0;
  const start = order.length > 1 ? -arc / 2 : 0;

  setHover(null);
  order.forEach((s, i) => {
    const angle = start + i * step + (Math.random() * 2 - 1) * SCATTER_JITTER * step;
    const radius = THREE.MathUtils.randFloat(SCATTER_MIN_RADIUS, SCATTER_MAX_RADIUS);
    const dir = forward.clone().applyAxisAngle(UP, angle);
    s.home.set(p.x + dir.x * radius, floorY + STONE_HEIGHT, p.z + dir.z * radius);
    s.pedestal.position.set(s.home.x, floorY + PEDESTAL_HEIGHT / 2, s.home.z);
    s.pedestal.visible = true;
  });
  returnStonesHome();
  stonesRoot.visible = true;
  return true;
}

// Desktop preview: a row of stones above the spinning glove, no pedestals.
function placeStonesDesktop() {
  const n = stones.length;
  stones.forEach((s, i) => {
    const x = n > 1 ? -DESKTOP_ROW_HALF_WIDTH + (2 * DESKTOP_ROW_HALF_WIDTH * i) / (n - 1) : 0;
    s.home.set(x, DESKTOP_ROW_Y, DESKTOP_ROW_Z);
    s.pedestal.visible = false;
  });
  returnStonesHome();
  stonesRoot.visible = true;
}

// Take every stone out of the glove and put it back at its scatter position.
function returnStonesHome() {
  setHover(null);
  heldStone = null;
  for (const s of stones) {
    stonesRoot.add(s.object);
    s.object.position.copy(s.home);
    s.object.quaternion.copy(s.restQuat);
    s.object.scale.setScalar(DISPLAY_SCALE_FREE);
    s.inRange = false;
    s.shrink = 1;
    s.charge = 0;
    s.seating = false;
    s.fitted = false;
    for (const m of s.mats) m.material.emissiveIntensity = m.base;
  }
  gauntletComplete = false;
  surgeAt = -1;
}

// Key 0, and the start and end of every AR session.
function resetAll() {
  returnStonesHome();
  stopAllEffects();
  stopAllAudio(); // includes the hum
}

function resetStones() {
  resetAll();
  pinching = false;
  stonesPlaced = false;
  placeStonesDesktop(); // back to the desktop preview; re-scattered around you on the next session
}

function nearestFreeStone(point, maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const s of stones) {
    if (s === heldStone || s.fitted || s.seating) continue; // fitted stones can't be picked up again
    const d = s.object.position.distanceTo(point);
    if (d < bestDist) {
      best = s;
      bestDist = d;
    }
  }
  return best;
}

function setHover(stone) {
  if (stone === hoveredStone) return;
  if (hoveredStone) applyHighlight(hoveredStone, false);
  hoveredStone = stone;
  if (stone) applyHighlight(stone, true);
}

// Scale and glow are applied each frame in updateStones().
function applyHighlight(s, on) {
  s.hovered = on;
}

// --- Charge-up, auto-fit and fitted glow -----------------------------------
const _sockPos = new THREE.Vector3();
const _sockQuat = new THREE.Quaternion();
const _sockScale = new THREE.Vector3();
const _v = new THREE.Vector3();

function socketPose(s, pos, quat) {
  s.socket.matrixWorld.decompose(pos, quat, _sockScale);
}

// Called each frame for the stone in the right-hand pinch.
function updateHeldStone(s) {
  s.inRange = false;
  s.charge = 0;
  s.shrink = 1;
  if (!s.socket) {
    if (DEBUG) console.log(`[fit] ${s.name}: no matching socket`);
    return;
  }
  if (!anchor.visible) {
    if (DEBUG) console.log(`[fit] ${s.name}: glove not tracked`);
    return;
  }
  socketPose(s, _sockPos, _sockQuat);
  const d = s.object.position.distanceTo(_sockPos);
  if (DEBUG) console.log(`[fit] ${s.name} to socket: ${d.toFixed(3)} m`);
  if (d <= FIT_SNAP_DISTANCE) {
    beginSeat(s); // leaves the pinch
    return;
  }
  if (d >= FIT_SHRINK_DISTANCE) return;
  s.inRange = true;
  s.shrink = THREE.MathUtils.smoothstep(d, 0, FIT_SHRINK_DISTANCE); // 1 at the edge of the range, 0 at the socket
  s.charge = 1 - d / FIT_SHRINK_DISTANCE;
  // Turn it towards its seated orientation as it shrinks, so the seat move is short.
  s.object.quaternion.slerpQuaternions(s.restQuat, _sockQuat, 1 - s.shrink);
}

// Release the stone and animate it into its socket (also used by keys 1–5).
function beginSeat(s) {
  if (!s.socket || s.fitted || s.seating) return;
  if (heldStone === s) heldStone = null; // the pinch stays closed but holds nothing
  if (hoveredStone === s) setHover(null);
  s.inRange = false;
  s.charge = 0;
  s.seating = true;
  s.seatT = 0;
  s.seatFromPos.copy(s.object.position);
  s.seatFromQuat.copy(s.object.quaternion);
  s.seatFromScale = s.object.scale.x;
}

function updateSeating(s) {
  s.seatT += dt;
  const u = Math.min(1, s.seatT / FIT_SEAT_DURATION);
  const e = u * u; // ease-in
  socketPose(s, _sockPos, _sockQuat); // the glove keeps moving, so chase its current pose
  s.object.position.lerpVectors(s.seatFromPos, _sockPos, e);
  s.object.quaternion.slerpQuaternions(s.seatFromQuat, _sockQuat, e);
  s.object.scale.setScalar(THREE.MathUtils.lerp(s.seatFromScale, 1, e));
  if (u >= 1) finishSeat(s);
}

function finishSeat(s) {
  // Parent it to its socket at identity: exactly where it sat in the model.
  s.seating = false;
  s.fitted = true;
  s.fittedAt = now;
  s.socket.add(s.object);
  s.object.position.set(0, 0, 0);
  s.object.quaternion.identity();
  s.object.scale.setScalar(1);
  s.object.updateMatrixWorld(true);
  playFitBurst(s.name);
  if (surgeAt < 0 && !gauntletComplete && COMPLETE_STONES.every((n) => stoneByName(n)?.fitted)) {
    surgeAt = now + COMPLETE_SURGE_DELAY;
  }
}

// Per-frame scale, emissive glow and the stone's own sprites (charge ring, fitted glow).
function updateStones() {
  const surge = surgePulse(); // 0..1 while the complete surge pulses the stones
  const ease = Math.min(1, dt * FREE_EASE_RATE);
  for (const s of stones) {
    let emissive = 1;
    if (s.seating) {
      updateSeating(s);
      emissive = CHARGE_EMISSIVE_MAX;
    } else if (s.fitted) {
      emissive = 1 + (SURGE_STONE_PULSE_PEAK - 1) * surge;
      if (anchor.visible) {
        const age = now - s.fittedAt;
        const pulse = 1 + GLOW_PULSE_DEPTH * Math.sin((age / GLOW_PULSE_PERIOD) * Math.PI * 2 + s.glowPhase);
        const fadeIn = Math.min(1, age / GLOW_FADE_IN);
        const size = s.radius * GLOW_SIZE_RATIO * (1 + SURGE_GLOW_GROWTH * surge);
        _v.setFromMatrixPosition(s.object.matrixWorld);
        sprite('light_01', _v, size, size, 0, s.tint, GLOW_OPACITY * pulse * fadeIn + SURGE_GLOW_OPACITY * surge);
      }
    } else if (s === heldStone && s.inRange) {
      s.object.scale.setScalar(1 + (DISPLAY_SCALE_FREE - 1) * s.shrink);
      emissive = 1 + (CHARGE_EMISSIVE_MAX - 1) * s.charge;
      const size = THREE.MathUtils.lerp(CHARGE_RING_SIZE_MIN, CHARGE_RING_SIZE_MAX, s.charge);
      sprite('circle_05', _v.setFromMatrixPosition(s.socket.matrixWorld), size, size, 0, s.tint, CHARGE_RING_OPACITY_MAX * s.charge);
    } else {
      // Free: ease back to full display size and the rest orientation.
      const target = DISPLAY_SCALE_FREE * (s.hovered ? HOVER_SCALE : 1);
      s.object.scale.setScalar(THREE.MathUtils.lerp(s.object.scale.x, target, ease));
      s.object.quaternion.slerp(s.restQuat, ease);
      if (s.hovered) emissive = HOVER_EMISSIVE_BOOST;
    }
    for (const m of s.mats) m.material.emissiveIntensity = m.base * emissive;
  }
}

// --- Additive sprite renderer ----------------------------------------------
// Immediate mode: every frame the effects push the sprites they want into one
// batch per texture, and each batch is drawn as a single instanced quad. The
// instance buffers are sized once, so nothing is allocated per frame or per
// effect. A sprite either billboards with a free rotation, or (with `axis`)
// stretches its width along a world direction while still facing the eye.
const SPRITE_VERT = /* glsl */ `
  attribute vec3 iPos;
  attribute vec4 iSizeRot;   // width, height, rotation (rad), opacity
  attribute vec3 iColor;
  attribute vec3 iAxis;      // zero: free billboard; else width runs along this world direction
  uniform float uPull;
  varying vec2 vUv;
  varying vec4 vColor;
  void main() {
    vUv = uv;
    vColor = vec4(iColor, iSizeRot.w);
    vec4 mv = viewMatrix * vec4(iPos, 1.0);
    float d = length(mv.xyz);
    mv.xyz -= mv.xyz / max(d, 1e-4) * min(uPull, d * 0.5);
    float c = cos(iSizeRot.z), s = sin(iSizeRot.z);
    vec2 xd = vec2(c, s);
    if (dot(iAxis, iAxis) > 0.0) {
      vec2 a = (viewMatrix * vec4(iAxis, 0.0)).xy;
      if (dot(a, a) > 1e-10) {
        a = normalize(a);
        xd = vec2(a.x * c - a.y * s, a.x * s + a.y * c);
      }
    }
    vec2 yd = vec2(-xd.y, xd.x);
    mv.xy += xd * (position.x * iSizeRot.x) + yd * (position.y * iSizeRot.y);
    gl_Position = projectionMatrix * mv;
  }`;
const SPRITE_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying vec4 vColor;
  void main() {
    vec4 t = texture2D(uMap, vUv);
    gl_FragColor = vec4(vColor.rgb * t.rgb, t.a * vColor.a);
    #include <colorspace_fragment>
  }`;

const spriteQuad = new THREE.PlaneGeometry(1, 1);
const batches = {}; // texture name -> SpriteBatch
const ZERO = new THREE.Vector3();

class SpriteBatch {
  constructor(texture, capacity) {
    this.capacity = capacity;
    this.count = 0;
    this.pos = new Float32Array(capacity * 3);
    this.sizeRot = new Float32Array(capacity * 4);
    this.color = new Float32Array(capacity * 3);
    this.axis = new Float32Array(capacity * 3);
    const g = new THREE.InstancedBufferGeometry();
    g.index = spriteQuad.index;
    g.setAttribute('position', spriteQuad.getAttribute('position'));
    g.setAttribute('uv', spriteQuad.getAttribute('uv'));
    this.attrs = [['iPos', this.pos, 3], ['iSizeRot', this.sizeRot, 4], ['iColor', this.color, 3], ['iAxis', this.axis, 3]]
      .map(([name, array, size]) => {
        const a = new THREE.InstancedBufferAttribute(array, size);
        a.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute(name, a);
        return a;
      });
    g.instanceCount = 0;
    this.geometry = g;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uMap: { value: texture }, uPull: { value: SPRITE_CAMERA_PULL } },
      vertexShader: SPRITE_VERT,
      fragmentShader: SPRITE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    this.mesh.frustumCulled = false; // instances are placed in the shader
    this.mesh.renderOrder = 10;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  // p: world position; w, h: meters; rot: radians; color: THREE.Color (linear); opacity 0..1.
  add(p, w, h, rot, color, opacity, axis = ZERO) {
    if (this.count >= this.capacity || opacity <= 0.003 || w <= 0 || h <= 0) return false;
    const i = this.count++;
    this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
    this.sizeRot[i * 4] = w; this.sizeRot[i * 4 + 1] = h; this.sizeRot[i * 4 + 2] = rot; this.sizeRot[i * 4 + 3] = Math.min(opacity, 1);
    this.color[i * 3] = color.r; this.color[i * 3 + 1] = color.g; this.color[i * 3 + 2] = color.b;
    this.axis[i * 3] = axis.x; this.axis[i * 3 + 1] = axis.y; this.axis[i * 3 + 2] = axis.z;
    return true;
  }

  upload() {
    this.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (!this.count) return;
    for (const a of this.attrs) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.count * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

function sprite(name, p, w, h, rot, color, opacity, axis) {
  return batches[name].add(p, w, h, rot, color, opacity, axis);
}

// Arc-crawl sprites share one budget across all effects each frame.
let crawlSpritesUsed = 0;
function crawlSprite(name, p, w, h, rot, color, opacity, axis) {
  if (crawlSpritesUsed >= MAX_CRAWL_SPRITES) return false;
  if (sprite(name, p, w, h, rot, color, opacity, axis)) crawlSpritesUsed++;
  return true;
}

// --- Arc lines -------------------------------------------------------------
// Every strip of every effect goes into one LineSegments with vertex colors.
// Colors are pre-multiplied by intensity, which is how additive lines fade.
const LINE_VERTS = MAX_LINE_STRIPS * ARC_SEGMENTS * 2;
const linePositions = new Float32Array(LINE_VERTS * 3);
const lineColors = new Float32Array(LINE_VERTS * 3);
const lineGeometry = new THREE.BufferGeometry();
const linePosAttr = new THREE.BufferAttribute(linePositions, 3).setUsage(THREE.DynamicDrawUsage);
const lineColAttr = new THREE.BufferAttribute(lineColors, 3).setUsage(THREE.DynamicDrawUsage);
lineGeometry.setAttribute('position', linePosAttr);
lineGeometry.setAttribute('color', lineColAttr);
lineGeometry.setDrawRange(0, 0);
const lineMesh = new THREE.LineSegments(lineGeometry, new THREE.LineBasicMaterial({
  vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
}));
lineMesh.frustumCulled = false;
lineMesh.renderOrder = 11;
scene.add(lineMesh);
let lineVertCount = 0;
let lineStripsUsed = 0;

// pts: Float32Array holding ARC_SEGMENTS + 1 points (xyz). Returns false once the cap is hit.
function lineStrip(pts, color, intensity) {
  if (lineStripsUsed >= MAX_LINE_STRIPS) return false;
  lineStripsUsed++;
  const r = color.r * intensity, g = color.g * intensity, b = color.b * intensity;
  for (let k = 0; k < ARC_SEGMENTS; k++) {
    for (let e = 0; e < 2; e++) {
      const src = (k + e) * 3;
      const dst = lineVertCount * 3;
      linePositions[dst] = pts[src]; linePositions[dst + 1] = pts[src + 1]; linePositions[dst + 2] = pts[src + 2];
      lineColors[dst] = r; lineColors[dst + 1] = g; lineColors[dst + 2] = b;
      lineVertCount++;
    }
  }
  return true;
}

// --- Spark particles -------------------------------------------------------
// A fixed pool in flat arrays; dead particles are swap-removed.
const P = {
  n: 0,
  pos: new Float32Array(MAX_PARTICLES * 3),
  vel: new Float32Array(MAX_PARTICLES * 3),
  col: new Float32Array(MAX_PARTICLES * 3),
  age: new Float32Array(MAX_PARTICLES),
  life: new Float32Array(MAX_PARTICLES),
  size: new Float32Array(MAX_PARTICLES),
  rot: new Float32Array(MAX_PARTICLES),
};

function spawnParticle(p, v, life, size, color) {
  if (P.n >= MAX_PARTICLES) return false;
  const i = P.n++;
  P.pos[i * 3] = p.x; P.pos[i * 3 + 1] = p.y; P.pos[i * 3 + 2] = p.z;
  P.vel[i * 3] = v.x; P.vel[i * 3 + 1] = v.y; P.vel[i * 3 + 2] = v.z;
  P.col[i * 3] = color.r; P.col[i * 3 + 1] = color.g; P.col[i * 3 + 2] = color.b;
  P.age[i] = 0;
  P.life[i] = life;
  P.size[i] = size;
  P.rot[i] = Math.random() * Math.PI * 2;
  return true;
}

function killParticle(i) {
  const j = --P.n;
  if (i === j) return;
  for (let k = 0; k < 3; k++) {
    P.pos[i * 3 + k] = P.pos[j * 3 + k];
    P.vel[i * 3 + k] = P.vel[j * 3 + k];
    P.col[i * 3 + k] = P.col[j * 3 + k];
  }
  P.age[i] = P.age[j]; P.life[i] = P.life[j]; P.size[i] = P.size[j]; P.rot[i] = P.rot[j];
}

const _pp = new THREE.Vector3();
const _pc = new THREE.Color();
function updateParticles(dt, gravity, drag) {
  const damp = Math.max(0, 1 - drag * dt);
  for (let i = P.n - 1; i >= 0; i--) {
    P.age[i] += dt;
    if (P.age[i] >= P.life[i]) { killParticle(i); continue; }
    P.vel[i * 3] *= damp;
    P.vel[i * 3 + 1] = P.vel[i * 3 + 1] * damp - gravity * dt;
    P.vel[i * 3 + 2] *= damp;
    for (let k = 0; k < 3; k++) P.pos[i * 3 + k] += P.vel[i * 3 + k] * dt;
    const u = P.age[i] / P.life[i];
    _pp.fromArray(P.pos, i * 3);
    _pc.fromArray(P.col, i * 3);
    const size = P.size[i] * (1 - 0.5 * u);
    sprite(SPARK_TEXTURE, _pp, size, size, P.rot[i], _pc, 1 - u);
  }
}

function setUpVfx() {
  for (const name of VFX_TEXTURE_NAMES) {
    batches[name] = new SpriteBatch(textures[name], name === SPARK_TEXTURE ? MAX_PARTICLES + 16 : SPRITE_BATCH_CAPACITY);
  }
  sampleGloveSurface();
  setUpFps();
  vfxReady = true;
}

function beginVfxFrame() {
  for (const name in batches) batches[name].count = 0;
  crawlSpritesUsed = 0;
  lineVertCount = 0;
  lineStripsUsed = 0;
  burstLightLevel = 0;
}

function endVfxFrame() {
  burstLight.intensity = burstLightLevel;
  updateWhiteout();
  for (const name in batches) batches[name].upload();
  lineGeometry.setDrawRange(0, lineVertCount);
  lineMesh.visible = lineVertCount > 0;
  if (lineVertCount) {
    for (const a of [linePosAttr, lineColAttr]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, lineVertCount * 3);
      a.needsUpdate = true;
    }
  }
}

// --- Effects ---------------------------------------------------------------
// Each active effect has update() returning false once it has finished. They
// hold only plain numbers and references into the pools above, so a finished
// effect leaves nothing to dispose.
const effects = [];
let surgePulseStart = -Infinity;

function updateEffects() {
  for (let i = effects.length - 1; i >= 0; i--) {
    if (!effects[i].update()) effects.splice(i, 1);
  }
}

// 0..1: three decaying pulses over SURGE_STONE_PULSE_TIME, then 0.
function surgePulse() {
  const t = now - surgePulseStart;
  if (t < 0 || t > SURGE_STONE_PULSE_TIME) return 0;
  const u = t / SURGE_STONE_PULSE_TIME;
  return Math.abs(Math.sin(Math.PI * SURGE_STONE_PULSE_COUNT * u)) * (1 - u);
}

// White-out: a full-view quad drawn straight in clip space, so it covers each
// eye exactly, like a quad on the camera but with no near-plane or FOV fitting.
const whiteoutMaterial = new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color(WHITEOUT_COLOR) }, uOpacity: { value: 0 } },
  vertexShader: /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor;
    uniform float uOpacity;
    void main() {
      gl_FragColor = vec4(uColor, uOpacity);
      #include <colorspace_fragment>
    }`,
  transparent: true,
  depthTest: false,
  depthWrite: false,
});
const whiteoutMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), whiteoutMaterial);
whiteoutMesh.frustumCulled = false;
whiteoutMesh.renderOrder = 1000;
whiteoutMesh.visible = false;
scene.add(whiteoutMesh);
const whiteouts = []; // { start, hold }

function triggerWhiteout(start, hold) {
  if (WHITEOUT_ENABLED) whiteouts.push({ start, hold });
}

function updateWhiteout() {
  let a = 0;
  for (let i = whiteouts.length - 1; i >= 0; i--) {
    const t = now - whiteouts[i].start;
    const hold = whiteouts[i].hold;
    if (t > hold + WHITEOUT_FADE) whiteouts.splice(i, 1);
    else if (t >= 0) a = Math.max(a, t <= hold ? 1 : 1 - (t - hold) / WHITEOUT_FADE);
  }
  whiteoutMaterial.uniforms.uOpacity.value = a * WHITEOUT_OPACITY;
  whiteoutMesh.visible = a > 0;
}

// One shared point light, in the scene from the start (intensity 0) so adding
// it never recompiles the glove's shaders mid-burst. The strongest burst wins.
const burstLight = new THREE.PointLight(0xffffff, 0, BURST_LIGHT_DISTANCE, 2);
scene.add(burstLight);
let burstLightLevel = 0;
function offerBurstLight(pos, color, intensity) {
  if (intensity <= burstLightLevel) return;
  burstLightLevel = intensity;
  burstLight.position.copy(pos);
  burstLight.color.copy(color);
}

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const fadeOut = (t, dur) => clamp01(1 - t / dur);
const easeOut = (u) => 1 - (1 - u) * (1 - u);
const WHITE = new THREE.Color(1, 1, 1);
const BURST_END = Math.max(FLARE_FADE, MAGIC_FADE, STREAK_FADE, RAYS_FADE, HALO_FADE, SHOCK_FADE, BURST_LIGHT_DECAY);
const MAGIC_ROTATION = THREE.MathUtils.degToRad(MAGIC_ROTATION_DEG);
const _bp = new THREE.Vector3();
const _bq = new THREE.Quaternion();
const _bn = new THREE.Vector3();
const _bv = new THREE.Vector3();
const _bc = new THREE.Color();

class FitBurst {
  constructor(stone) {
    this.s = stone;
    this.start = now;
    this.sparked = false;
    this.raysRot = Math.random() * Math.PI * 2;
  }

  update() {
    const t = now - this.start - BURST_START;
    if (t > BURST_END) return false;
    if (t < 0 || !anchor.visible) return true; // nothing to anchor it to while the glove is lost
    const s = this.s;
    const tint = s.tint;
    socketPose(s, _bp, _bq);

    if (!this.sparked) {
      this.sparked = true;
      this.spawnSparks();
    }

    const grow = Math.min(1, t / FLARE_GROW);
    // b. core flare: white-hot star, then the tinted magic ring at 15°.
    const flare = FLARE_SIZE * grow;
    sprite('star_09', _bp, flare, flare, 0, WHITE, fadeOut(t, FLARE_FADE) ** 2);
    const magic = flare * MAGIC_SIZE_RATIO;
    sprite('magic_05', _bp, magic, magic, MAGIC_ROTATION, tint, MAGIC_OPACITY * fadeOut(t, MAGIC_FADE));
    // c. lens streak: horizontal on screen, lightly tinted.
    _bc.copy(WHITE).lerp(tint, STREAK_TINT);
    sprite('flare_01', _bp, STREAK_WIDTH * (0.4 + 0.6 * grow), STREAK_HEIGHT, 0, _bc, fadeOut(t, STREAK_FADE));
    // d. light rays: grow, spin slowly and fade.
    const rays = THREE.MathUtils.lerp(RAYS_SIZE_START, RAYS_SIZE_END, easeOut(clamp01(t / RAYS_FADE)));
    sprite('scorch_01', _bp, rays, rays, this.raysRot + RAYS_SPIN * t, tint, RAYS_OPACITY * fadeOut(t, RAYS_FADE));
    // e. halo and the light spike.
    const halo = HALO_SIZE * (0.7 + 0.3 * grow);
    sprite('circle_05', _bp, halo, halo, 0, tint, HALO_OPACITY * fadeOut(t, HALO_FADE));
    offerBurstLight(_bp, tint, BURST_LIGHT_PEAK * fadeOut(t, BURST_LIGHT_DECAY) ** 2);
    // f. shockwave ring.
    const shock = THREE.MathUtils.lerp(SHOCK_SIZE_START, SHOCK_SIZE_END, easeOut(clamp01(t / SHOCK_FADE)));
    sprite('circle_02', _bp, shock, shock, 0, tint, fadeOut(t, SHOCK_FADE));
    return true;
  }

  // g. sparks: outward from the socket and downward, light gravity.
  spawnSparks() {
    _bn.copy(this.s.seatNormal).transformDirection(gauntlet.matrixWorld);
    for (let i = 0; i < SPARK_COUNT; i++) {
      _bv.randomDirection().addScaledVector(_bn, SPARK_OUTWARD);
      _bv.y -= SPARK_DOWNWARD;
      _bv.normalize().multiplyScalar(THREE.MathUtils.randFloat(SPARK_SPEED_MIN, SPARK_SPEED_MAX));
      _bc.copy(this.s.tint).lerp(WHITE, Math.random() * SPARK_WHITE_MIX);
      const life = SPARK_LIFE * THREE.MathUtils.randFloat(0.6, 1);
      if (!spawnParticle(_bp, _bv, life, THREE.MathUtils.randFloat(SPARK_SIZE_MIN, SPARK_SIZE_MAX), _bc)) break;
    }
  }
}

// --- Arc crawl -------------------------------------------------------------
// Glove-surface points (glove frame), sampled once from Gauntlet_Body's
// vertices on the back-of-hand side, where the wearer sees them.
const surf = { n: 0, pos: new Float32Array(SURFACE_SAMPLES * 3), nrm: new Float32Array(SURFACE_SAMPLES * 3) };

function sampleGloveSurface() {
  let mesh = null;
  gauntlet.getObjectByName('Gauntlet_Body')?.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  if (mesh && mesh.geometry.attributes.normal) {
    gauntlet.updateMatrixWorld(true);
    const toGlove = gauntlet.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
    const normalToGlove = new THREE.Matrix3().getNormalMatrix(toGlove);
    const posA = mesh.geometry.attributes.position;
    const nrmA = mesh.geometry.attributes.normal;
    for (let tries = 0; surf.n < SURFACE_SAMPLES && tries < SURFACE_SAMPLES * 100; tries++) {
      const i = Math.floor(Math.random() * posA.count);
      n.fromBufferAttribute(nrmA, i).applyMatrix3(normalToGlove).normalize();
      if (-n.z < SURFACE_BACK_MIN) continue; // glove −Z is the back of the hand
      p.fromBufferAttribute(posA, i).applyMatrix4(toGlove).addScaledVector(n, SURFACE_LIFT);
      p.toArray(surf.pos, surf.n * 3);
      n.toArray(surf.nrm, surf.n * 3);
      surf.n++;
    }
  }
  if (!surf.n) {
    // No body mesh: crawl over the sockets instead.
    console.warn('Gauntlet_Body not found: the arc crawl uses the socket positions only.');
    for (const s of stones) {
      if (!s.socketLocal || surf.n >= SURFACE_SAMPLES) continue;
      s.socketLocal.toArray(surf.pos, surf.n * 3);
      s.seatNormal.toArray(surf.nrm, surf.n * 3);
      surf.n++;
    }
  }
}

const randomSurfaceIndex = () => Math.floor(Math.random() * surf.n);

// A random surface point no farther than `reach` from `local` (glove frame), or the nearest of a few tries.
function surfaceIndexNear(local, reach) {
  let best = 0;
  let bestD = Infinity;
  for (let k = 0; k < 24; k++) {
    const i = randomSurfaceIndex();
    const dx = surf.pos[i * 3] - local.x, dy = surf.pos[i * 3 + 1] - local.y, dz = surf.pos[i * 3 + 2] - local.z;
    const d = dx * dx + dy * dy + dz * dz;
    if (d <= reach * reach) return i;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

function surfacePoint(i, out, outNormal) {
  out.fromArray(surf.pos, i * 3).applyMatrix4(gauntlet.matrixWorld);
  if (outNormal) outNormal.fromArray(surf.nrm, i * 3).transformDirection(gauntlet.matrixWorld);
  return out;
}

// Point u meters along the forearm line (glove −Y from the wrist joint), raised
// onto the back of the arm and offset sideways by `lateral`.
function forearmPoint(u, lateral, out) {
  return out.set(lateral, -u, -FOREARM_SURFACE_OFFSET).applyMatrix4(gauntlet.matrixWorld);
}

const CRACKLE_TEXTURES = ['spark_01', 'spark_02', 'spark_03', 'spark_04'];
const BOLT_TEXTURES = ['spark_05', 'spark_06'];
const GLINT_VIOLET_COLOR = new THREE.Color(GLINT_VIOLET);
const arcPoints = new Float32Array((ARC_SEGMENTS + 1) * 3);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const _cp = new THREE.Vector3();
const _cn = new THREE.Vector3();
const _ca = new THREE.Vector3();
const _cb = new THREE.Vector3();
const _cm = new THREE.Vector3();
const _ar = new THREE.Vector3();

class ArcCrawl {
  // sources: fitted stones the arcs start from; tints: colors to pick from;
  // density: multiplies every count (the caps still apply).
  constructor({ start, duration, sources, tints, density }) {
    this.start = start;
    this.duration = duration;
    this.sources = sources;
    this.tints = tints;
    this.crackles = Array.from({ length: Math.round(randInt(CRACKLE_MIN, CRACKLE_MAX) * density) }, () => ({
      pt: randomSurfaceIndex(), tex: 0, rot: 0, size: 0, frames: 0, tint: pick(tints),
    }));
    this.bolts = Array.from({ length: Math.round(BOLT_COUNT * density) }, () => this.newBolt({}, Math.random() * FOREARM_LENGTH));
    this.glints = Array.from({ length: Math.round(GLINT_SLOTS * density) }, () => ({
      life: 0, age: 0, onGlove: true, pt: 0, u: 0, lat: 0, size: 0, rot: 0, color: WHITE,
    }));
    this.glintRate = GLINT_RATE * density;
    this.glintAcc = 0;
    this.dust = Array.from({ length: Math.round(DUST_COUNT * density) }, () => ({
      u: Math.random() * FOREARM_LENGTH,
      lat: (Math.random() * 2 - 1) * FOREARM_LATERAL_SPREAD,
      size: THREE.MathUtils.randFloat(DUST_SIZE_MIN, DUST_SIZE_MAX),
      rot: Math.random() * Math.PI * 2,
      spin: (Math.random() < 0.5 ? -1 : 1) * DUST_SPIN,
      tint: pick(tints),
    }));
    this.arcs = Array.from({ length: Math.min(MAX_LINE_STRIPS, Math.round(randInt(ARC_MIN, ARC_MAX) * density)) }, () => ({
      src: pick(sources), end: 0, retargetAt: -1, tint: pick(tints),
    }));
  }

  newBolt(b, u = 0) {
    b.u = u;
    b.speed = THREE.MathUtils.randFloat(BOLT_SPEED_MIN, BOLT_SPEED_MAX);
    b.len = THREE.MathUtils.randFloat(BOLT_LENGTH_MIN, BOLT_LENGTH_MAX);
    b.lat = (Math.random() * 2 - 1) * FOREARM_LATERAL_SPREAD;
    b.tint = pick(this.tints);
    return b;
  }

  update() {
    const t = now - this.start;
    if (t > this.duration) return false;
    if (t < 0 || !anchor.visible || !surf.n) return true;
    const fade = clamp01((this.duration - t) / CRAWL_FADE_OUT); // thins out and fades at the end
    const live = (list) => Math.ceil(list.length * fade);
    _ca.set(0, -1, 0).transformDirection(gauntlet.matrixWorld); // forearm direction, world

    // Electric crackle over the glove.
    for (let i = 0, n = live(this.crackles); i < n; i++) {
      const c = this.crackles[i];
      if (--c.frames <= 0) {
        c.frames = randInt(CRACKLE_SWAP_FRAMES_MIN, CRACKLE_SWAP_FRAMES_MAX);
        c.tex = (c.tex + randInt(1, CRACKLE_TEXTURES.length - 1)) % CRACKLE_TEXTURES.length;
        c.rot = Math.random() * Math.PI * 2;
        c.size = THREE.MathUtils.randFloat(CRACKLE_SIZE_MIN, CRACKLE_SIZE_MAX);
        if (Math.random() < CRACKLE_HOP_CHANCE) c.pt = randomSurfaceIndex();
      }
      crawlSprite(CRACKLE_TEXTURES[c.tex], surfacePoint(c.pt, _cp), c.size, c.size, c.rot, c.tint, CRACKLE_OPACITY * fade);
    }

    // Bolts running from the wrist toward the elbow, flickering. The bolt
    // textures run vertically, so rotate them a quarter turn onto the arm.
    for (let i = 0, n = live(this.bolts); i < n; i++) {
      const b = this.bolts[i];
      b.u += b.speed * dt;
      if (b.u - b.len / 2 > FOREARM_LENGTH) this.newBolt(b, 0);
      if (Math.random() > BOLT_ON_CHANCE) continue;
      forearmPoint(Math.min(b.u, FOREARM_LENGTH), b.lat, _cp);
      const rot = Math.random() < 0.5 ? -Math.PI / 2 : Math.PI / 2;
      crawlSprite(pick(BOLT_TEXTURES), _cp, BOLT_WIDTH, b.len, rot, b.tint, BOLT_OPACITY * fade, _ca);
    }

    // Energy dust drifting along the forearm.
    for (let i = 0, n = live(this.dust); i < n; i++) {
      const d = this.dust[i];
      d.u = (d.u + DUST_SPEED * dt) % FOREARM_LENGTH;
      d.rot += d.spin * dt;
      crawlSprite('scorch_03', forearmPoint(d.u, d.lat, _cp), d.size, d.size, d.rot, d.tint, DUST_OPACITY * fade);
    }

    // Glints: short-lived white (sometimes violet) stars on the glove and forearm.
    this.glintAcc += this.glintRate * fade * dt;
    for (const g of this.glints) {
      if (g.life > 0) {
        g.age += dt;
        if (g.age >= g.life) g.life = 0;
      }
      if (g.life === 0 && this.glintAcc >= 1) {
        this.glintAcc -= 1;
        g.life = THREE.MathUtils.randFloat(GLINT_LIFE_MIN, GLINT_LIFE_MAX);
        g.age = 0;
        g.onGlove = Math.random() < 0.5;
        g.pt = randomSurfaceIndex();
        g.u = Math.random() * FOREARM_LENGTH;
        g.lat = (Math.random() * 2 - 1) * FOREARM_LATERAL_SPREAD;
        g.size = THREE.MathUtils.randFloat(GLINT_SIZE_MIN, GLINT_SIZE_MAX);
        g.rot = Math.random() * Math.PI * 2;
        g.color = Math.random() < GLINT_VIOLET_CHANCE ? GLINT_VIOLET_COLOR : WHITE;
      }
      if (g.life === 0) continue;
      if (g.onGlove) surfacePoint(g.pt, _cp);
      else forearmPoint(g.u, g.lat, _cp);
      crawlSprite('star_01', _cp, g.size, g.size, g.rot, g.color, Math.sin(Math.PI * g.age / g.life) * fade);
    }
    this.glintAcc = Math.min(this.glintAcc, 1);

    // Procedural arcs from the socket over the glove, new midpoints every frame.
    const reach = THREE.MathUtils.lerp(ARC_REACH_START, ARC_REACH_END, clamp01(t / ARC_SPREAD_TIME));
    for (let i = 0, n = live(this.arcs); i < n; i++) {
      const a = this.arcs[i];
      if (now >= a.retargetAt) {
        a.retargetAt = now + THREE.MathUtils.randFloat(ARC_RETARGET_MIN, ARC_RETARGET_MAX);
        a.end = surfaceIndexNear(a.src.socketLocal, reach);
      }
      this.buildArc(a.src, a.end);
      const intensity = ARC_INTENSITY * fade * (1 - ARC_FLICKER * Math.random());
      if (!lineStrip(arcPoints, a.tint, intensity)) break;
    }
    return true;
  }

  buildArc(src, endIndex) {
    socketPose(src, _cb, _bq);
    _cn.copy(src.seatNormal).transformDirection(gauntlet.matrixWorld);
    _cb.addScaledVector(_cn, SURFACE_LIFT);
    surfacePoint(endIndex, _cm, _ar);
    _cn.add(_ar).normalize(); // bulge direction: between the two surface normals
    const len = _cb.distanceTo(_cm);
    for (let k = 0; k <= ARC_SEGMENTS; k++) {
      const u = k / ARC_SEGMENTS;
      const w = Math.sin(Math.PI * u);
      _cp.lerpVectors(_cb, _cm, u).addScaledVector(_cn, len * ARC_BULGE * w);
      if (k > 0 && k < ARC_SEGMENTS) _cp.add(_ar.randomDirection().multiplyScalar(ARC_JITTER * Math.random()));
      _cp.toArray(arcPoints, k * 3);
    }
  }
}

function playFitBurst(stoneName) {
  const s = stoneByName(stoneName);
  if (!s || !s.socket) return;
  if (DEBUG) console.log(`[fit] ${stoneName} seated: burst`);
  effects.push(new FitBurst(s));
  playFitAudio(s);
  effects.push(new ArcCrawl({
    start: now + CRAWL_START, duration: CRAWL_END - CRAWL_START, sources: [s], tints: [s.tint], density: 1,
  }));
  triggerWhiteout(now + BURST_START, WHITEOUT_HOLD);
}

function playCompleteSurge() {
  gauntletComplete = true;
  if (DEBUG) console.log('[fit] complete surge');
  const five = COMPLETE_STONES.map(stoneByName).filter((s) => s && s.fitted);
  if (five.length) {
    effects.push(new ArcCrawl({
      start: now, duration: SURGE_DURATION, sources: five, tints: five.map((s) => s.tint), density: SURGE_DENSITY,
    }));
  }
  triggerWhiteout(now, SURGE_WHITEOUT_HOLD);
  surgePulseStart = now;
  playSurgeAudio();
}

function stopAllEffects() {
  effects.length = 0;
  whiteouts.length = 0;
  P.n = 0;
  surgePulseStart = -Infinity;
}

// --- Audio -----------------------------------------------------------------
// The AudioContext is created (and resumed) inside the Enter AR tap, or on the
// first desktop key press. Every effect plays through its own HRTF panner that
// follows a point on the glove, into one master gain.
let audioCtx = null;
let masterGain = null;
let noiseBuffer = null;

function ensureAudio() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      console.warn('Web Audio is not available: no sound.');
      return;
    }
    audioCtx = new AC();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = MASTER_GAIN;
    masterGain.connect(audioCtx.destination);
    noiseBuffer = audioCtx.createBuffer(1, audioCtx.sampleRate * 2, audioCtx.sampleRate);
    const d = noiseBuffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (audioCtx.state !== 'running') audioCtx.resume().catch((err) => console.warn('AudioContext resume failed:', err));
}

// Panners. `target` is an Object3D whose world position the sound follows.
const emitters = []; // { panner, target, until }
const _ap = new THREE.Vector3();
const _aq = new THREE.Quaternion();
const _as = new THREE.Vector3();
const _af = new THREE.Vector3();
const _au = new THREE.Vector3();

function setXYZ(x, y, z, px, py, pz, legacy) {
  if (px) {
    px.value = x; py.value = y; pz.value = z;
  } else legacy(x, y, z);
}

function placeEmitter(e) {
  _ap.setFromMatrixPosition(e.target.matrixWorld);
  const p = e.panner;
  setXYZ(_ap.x, _ap.y, _ap.z, p.positionX, p.positionY, p.positionZ, (x, y, z) => p.setPosition(x, y, z));
}

function createEmitter(target, lifetime) {
  const panner = audioCtx.createPanner();
  panner.panningModel = 'HRTF';
  panner.distanceModel = 'inverse';
  panner.refDistance = PANNER_REF_DISTANCE;
  panner.rolloffFactor = PANNER_ROLLOFF;
  panner.connect(masterGain);
  const e = { panner, target, until: audioCtx.currentTime + lifetime };
  placeEmitter(e);
  emitters.push(e);
  return e;
}

function updateListener() {
  camera.matrixWorld.decompose(_ap, _aq, _as); // in XR, three keeps this camera on the head pose
  _af.set(0, 0, -1).applyQuaternion(_aq);
  _au.set(0, 1, 0).applyQuaternion(_aq);
  const L = audioCtx.listener;
  setXYZ(_ap.x, _ap.y, _ap.z, L.positionX, L.positionY, L.positionZ, (x, y, z) => L.setPosition(x, y, z));
  if (L.forwardX) {
    L.forwardX.value = _af.x; L.forwardY.value = _af.y; L.forwardZ.value = _af.z;
    L.upX.value = _au.x; L.upY.value = _au.y; L.upZ.value = _au.z;
  } else {
    L.setOrientation(_af.x, _af.y, _af.z, _au.x, _au.y, _au.z);
  }
}

// One sound layer: the decoded file if it loaded, else its synthesized fallback.
// Returns { out: GainNode, stop(fade) }.
function playLayer(name, dest, { when = audioCtx.currentTime, gain = 1, rate = 1, loop = false, fadeOut = 0 } = {}) {
  const out = audioCtx.createGain();
  out.gain.value = gain;
  out.connect(dest);
  let sources;
  const buffer = audioBuffers[name];
  if (buffer) {
    const src = audioCtx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    src.loop = loop;
    src.connect(out);
    src.start(when);
    sources = [src];
  } else {
    sources = SYNTHS[name](when, rate, out, loop);
  }
  if (fadeOut > 0) {
    out.gain.setValueAtTime(gain, when);
    out.gain.linearRampToValueAtTime(0, when + fadeOut);
    for (const s of sources) safeStop(s, when + fadeOut + 0.05);
  }
  return {
    out,
    stop(fade) {
      const t = audioCtx.currentTime;
      out.gain.cancelScheduledValues(t);
      out.gain.setValueAtTime(out.gain.value, t);
      out.gain.linearRampToValueAtTime(0, t + fade);
      for (const s of sources) safeStop(s, t + fade + 0.02);
    },
  };
}

function safeStop(source, t) {
  try {
    source.stop(t);
  } catch {
    // already stopped
  }
}

// --- Fallback synthesis (one function per sound file) -----------------------
// Each schedules its nodes at time t into `out` and returns the source nodes.
function noiseSource(t) {
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  src.start(t, Math.random() * noiseBuffer.duration);
  return src;
}

function synthBoom(t, rate, out) {
  const ctx = audioCtx;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(SYNTH_BOOM_FREQ_START * rate, t);
  osc.frequency.exponentialRampToValueAtTime(SYNTH_BOOM_FREQ_END * rate, t + SYNTH_BOOM_TIME);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(1, t + SYNTH_BOOM_ATTACK);
  env.gain.exponentialRampToValueAtTime(0.001, t + SYNTH_BOOM_TIME);
  osc.connect(env).connect(out);
  osc.start(t);
  osc.stop(t + SYNTH_BOOM_TIME + 0.05);
  const noise = noiseSource(t);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = SYNTH_BOOM_NOISE_LOWPASS;
  const nEnv = ctx.createGain();
  nEnv.gain.setValueAtTime(SYNTH_BOOM_NOISE_GAIN, t);
  nEnv.gain.linearRampToValueAtTime(0, t + SYNTH_BOOM_NOISE_TIME);
  noise.connect(lp).connect(nEnv).connect(out);
  noise.stop(t + SYNTH_BOOM_NOISE_TIME + 0.02);
  return [osc, noise];
}

function synthCrackle(t, rate, out, duration = SYNTH_CRACKLE_TIME) {
  const ctx = audioCtx;
  const noise = noiseSource(t);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  const center = Math.sqrt(SYNTH_CRACKLE_LOW * SYNTH_CRACKLE_HIGH);
  bp.frequency.value = center * rate;
  bp.Q.value = center / (SYNTH_CRACKLE_HIGH - SYNTH_CRACKLE_LOW);
  const gate = ctx.createGain();
  gate.gain.setValueAtTime(0, t);
  for (let at = t; at < t + duration; at += THREE.MathUtils.randFloat(SYNTH_CRACKLE_GATE_MIN, SYNTH_CRACKLE_GATE_MAX)) {
    gate.gain.setValueAtTime(Math.random() < 0.5 ? 1 : 0, at);
  }
  gate.gain.setValueAtTime(0, t + duration);
  noise.connect(bp).connect(gate).connect(out);
  noise.stop(t + duration + 0.02);
  return [noise];
}

function synthHum(t, rate, out, loop, duration = HUM_HIT_FADE) {
  const ctx = audioCtx;
  const sum = ctx.createGain();
  sum.gain.value = 1 - SYNTH_HUM_TREMOLO_DEPTH / 2;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = SYNTH_HUM_TREMOLO;
  const depth = ctx.createGain();
  depth.gain.value = SYNTH_HUM_TREMOLO_DEPTH / 2;
  lfo.connect(depth).connect(sum.gain);
  const sources = [lfo];
  const tone = (freq, level) => {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq * rate;
    const g = ctx.createGain();
    g.gain.value = level;
    o.connect(g).connect(sum);
    sources.push(o);
  };
  for (const f of SYNTH_HUM_FREQS) {
    tone(f, SYNTH_HUM_GAIN);
    tone(f + SYNTH_HUM_DETUNE, SYNTH_HUM_GAIN);
  }
  tone(SYNTH_HUM_HIGH_FREQ, SYNTH_HUM_HIGH_GAIN);
  sum.connect(out);
  for (const s of sources) {
    s.start(t);
    if (!loop) s.stop(t + duration + 0.05);
  }
  return sources;
}

const SYNTHS = {
  charge(t, rate, out) {
    const osc = audioCtx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(SYNTH_CHARGE_FREQ_START, t);
    osc.frequency.exponentialRampToValueAtTime(SYNTH_CHARGE_FREQ_END, t + SYNTH_CHARGE_TIME);
    const env = audioCtx.createGain();
    env.gain.setValueAtTime(SYNTH_CHARGE_GAIN_START, t);
    env.gain.linearRampToValueAtTime(1, t + SYNTH_CHARGE_TIME);
    osc.connect(env).connect(out);
    osc.start(t); // held at the top pitch until stopped
    return [osc];
  },
  stone_click(t, rate, out) {
    const noise = noiseSource(t);
    const hp = audioCtx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = SYNTH_CLICK_HIGHPASS;
    const env = audioCtx.createGain();
    env.gain.setValueAtTime(1, t);
    env.gain.linearRampToValueAtTime(0, t + SYNTH_CLICK_LENGTH);
    noise.connect(hp).connect(env).connect(out);
    noise.stop(t + SYNTH_CLICK_LENGTH + 0.01);
    return [noise];
  },
  impact_boom: synthBoom,
  crackle: (t, rate, out) => synthCrackle(t, rate, out),
  hum_loop: (t, rate, out, loop) => synthHum(t, rate, out, loop),
  complete_surge(t, rate, out) {
    const loud = audioCtx.createGain();
    loud.gain.value = SYNTH_SURGE_GAIN;
    loud.connect(out);
    const humOut = audioCtx.createGain();
    humOut.gain.setValueAtTime(1, t);
    humOut.gain.linearRampToValueAtTime(0, t + SYNTH_SURGE_TIME);
    humOut.connect(loud);
    return [
      ...synthBoom(t, rate, loud),
      ...synthCrackle(t, rate, loud, SYNTH_SURGE_TIME),
      ...synthHum(t, rate, humOut, false, SYNTH_SURGE_TIME),
    ];
  },
};

// --- Sound events ----------------------------------------------------------
let chargeVoice = null; // { stone, emitter, layer } while a held stone is in range
let humVoice = null;    // { layer, gate, emitter, worn } after the complete surge

function updateChargeAudio() {
  const target = heldStone && heldStone.inRange ? heldStone : null;
  if (chargeVoice && chargeVoice.stone !== target) stopCharge();
  if (!target) return;
  if (!chargeVoice) {
    const emitter = createEmitter(target.socket, Infinity);
    chargeVoice = { stone: target, emitter, layer: playLayer('charge', emitter.panner, { gain: 0, loop: CHARGE_LOOP }) };
  }
  chargeVoice.layer.out.gain.setTargetAtTime(CHARGE_GAIN_MAX * target.charge, audioCtx.currentTime, CHARGE_GAIN_SMOOTHING);
}

function stopCharge() {
  if (!chargeVoice) return;
  chargeVoice.layer.stop(CHARGE_FADE);
  chargeVoice.emitter.until = audioCtx.currentTime + CHARGE_FADE + 0.1;
  chargeVoice = null;
}

function playFitAudio(s) {
  if (!audioCtx) return;
  stopCharge();
  const t0 = audioCtx.currentTime;
  const hit = t0 + DUCK_TIME;
  const rate = STONE_PLAYBACK_RATES[s.name] || 1;
  const panner = createEmitter(s.socket, FIT_SOUND_TAIL).panner;
  playLayer('stone_click', panner, { when: t0, gain: CLICK_GAIN });
  // The "suck-in": duck everything for 60 ms, then the hit lands at full level.
  const g = masterGain.gain;
  g.cancelScheduledValues(t0);
  g.setValueAtTime(MASTER_GAIN, t0);
  g.linearRampToValueAtTime(DUCK_GAIN, hit);
  g.setValueAtTime(MASTER_GAIN, hit);
  playLayer('impact_boom', panner, { when: hit, gain: BOOM_GAIN, rate });
  playLayer('crackle', panner, { when: hit, gain: CRACKLE_GAIN, rate });
  playLayer('hum_loop', panner, { when: hit, gain: HUM_HIT_GAIN, rate, fadeOut: HUM_HIT_FADE });
}

function playSurgeAudio() {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime;
  const surgeLength = audioBuffers.complete_surge ? audioBuffers.complete_surge.duration : SYNTH_SURGE_TIME;
  playLayer('complete_surge', createEmitter(gauntlet, surgeLength + 0.5).panner, { when: t0, gain: SURGE_GAIN });
  // Then the hum loops at the glove, fading in under the end of the surge.
  stopHum();
  const start = t0 + Math.max(0, surgeLength - HUM_LOOP_FADE_IN);
  const emitter = createEmitter(gauntlet, Infinity);
  const gate = audioCtx.createGain();
  gate.gain.value = anchor.visible ? 1 : 0;
  gate.connect(emitter.panner);
  const layer = playLayer('hum_loop', gate, { when: start, gain: 0, loop: true });
  layer.out.gain.setValueAtTime(0, start);
  layer.out.gain.linearRampToValueAtTime(HUM_LOOP_GAIN, start + HUM_LOOP_FADE_IN);
  humVoice = { layer, gate, emitter, worn: anchor.visible };
}

function stopHum() {
  if (!humVoice) return;
  humVoice.layer.stop(HUM_LOOP_STOP_FADE);
  humVoice.emitter.until = audioCtx.currentTime + HUM_LOOP_STOP_FADE + 0.1;
  humVoice = null;
}

function stopAllAudio() {
  if (!audioCtx) return;
  stopCharge();
  stopHum();
  masterGain.gain.cancelScheduledValues(audioCtx.currentTime);
  masterGain.gain.setValueAtTime(MASTER_GAIN, audioCtx.currentTime);
}

function updateAudio() {
  if (!audioCtx) return;
  updateListener();
  updateChargeAudio();
  if (humVoice && humVoice.worn !== anchor.visible) {
    // "For as long as the glove is worn": fade while the left hand is lost.
    humVoice.worn = anchor.visible;
    humVoice.gate.gain.setTargetAtTime(anchor.visible ? 1 : 0, audioCtx.currentTime, HUM_WEAR_SMOOTHING);
  }
  const t = audioCtx.currentTime;
  for (let i = emitters.length - 1; i >= 0; i--) {
    const e = emitters[i];
    if (t > e.until) {
      e.panner.disconnect();
      emitters.splice(i, 1);
    } else {
      placeEmitter(e);
    }
  }
}

// --- DEBUG FPS readout -----------------------------------------------------
// In the headset it's a small sprite on the glove cuff; on desktop, a corner label.
let fps = null; // { ctx, tex, panel, el, frames, since }

function setUpFps() {
  if (!DEBUG) return;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 48;
  const tex = new THREE.CanvasTexture(canvas);
  const panel = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  panel.scale.set(FPS_PANEL_WIDTH, (FPS_PANEL_WIDTH * canvas.height) / canvas.width, 1);
  panel.position.fromArray(FPS_PANEL_OFFSET);
  panel.renderOrder = 1001;
  gauntlet.add(panel);
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;top:8px;left:8px;font:12px monospace;color:#8f8;background:#0008;padding:2px 6px';
  document.body.appendChild(el);
  fps = { ctx: canvas.getContext('2d'), tex, panel, el, frames: 0, since: 0 };
}

function updateFps() {
  if (!fps) return;
  fps.frames++;
  if (!fps.since) fps.since = now;
  if (now - fps.since < FPS_UPDATE_INTERVAL) return;
  const value = fps.frames / (now - fps.since);
  fps.frames = 0;
  fps.since = now;
  const label = `${value.toFixed(0)} fps`;
  const g = fps.ctx;
  g.clearRect(0, 0, 128, 48);
  g.fillStyle = 'rgba(0,0,0,0.6)';
  g.fillRect(0, 0, 128, 48);
  g.fillStyle = value >= FPS_TARGET - 1 ? '#7f7' : '#f66';
  g.font = 'bold 30px monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(label, 64, 25);
  fps.tex.needsUpdate = true;
  fps.el.textContent = `${label}  particles ${P.n}  effects ${effects.length}`;
}

// Compile every effect shader before entering XR, so the first burst doesn't hitch.
async function precompileVfx() {
  const hidden = [];
  scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  try {
    await renderer.compileAsync(scene, camera);
  } catch (err) {
    console.warn('Shader precompile failed (effects will compile on first use):', err);
  }
  for (const o of hidden) o.visible = false;
}

// --- Hand tracking ---------------------------------------------------------
// three.js only draws hand meshes if you attach an XRHandModelFactory model to
// renderer.xr.getHand(i). We don't, and hide the hand groups just in case.
for (let i = 0; i < 2; i++) renderer.xr.getHand(i).visible = false;

function findHand(session, handedness) {
  for (const source of session.inputSources) {
    if (source.hand && source.handedness === handedness) return source.hand;
  }
  return null;
}

// Right hand: pinch-to-grab and hover.
const thumbPos = new THREE.Vector3();
const indexPos = new THREE.Vector3();
const pinchPoint = new THREE.Vector3();

function updateRightHand(frame, refSpace) {
  const hand = findHand(frame.session, 'right');
  const thumb = hand && hand.get('thumb-tip');
  const index = hand && hand.get('index-finger-tip');
  const thumbPose = thumb && frame.getJointPose(thumb, refSpace);
  const indexPose = index && frame.getJointPose(index, refSpace);
  if (!thumbPose || !indexPose) {
    // Right hand not tracked: drop any held stone where it last was.
    heldStone = null;
    pinching = false;
    setHover(null);
    return;
  }

  const t = thumbPose.transform.position;
  const ix = indexPose.transform.position;
  thumbPos.set(t.x, t.y, t.z);
  indexPos.set(ix.x, ix.y, ix.z);
  pinchPoint.addVectors(thumbPos, indexPos).multiplyScalar(0.5);
  const gap = thumbPos.distanceTo(indexPos);

  if (!pinching && gap < PINCH_START_DIST) {
    pinching = true;
    heldStone = nearestFreeStone(pinchPoint, GRAB_RADIUS); // null if nothing is close enough
  } else if (pinching && gap > PINCH_RELEASE_DIST) {
    pinching = false;
    heldStone = null; // dropped: it stays where it is (no snapping yet)
  }

  if (heldStone) heldStone.object.position.copy(pinchPoint);

  // Hover marks stones you could grab now, so nothing is highlighted while holding one.
  setHover(heldStone ? null : nearestFreeStone(indexPos, HOVER_RADIUS));
}

// Desktop / pre-AR preview: glove upright in front of the camera.
const previewMatrix = new THREE.Matrix4();
const previewEuler = new THREE.Euler();
const previewQuat = new THREE.Quaternion();
const ONE = new THREE.Vector3(1, 1, 1);
const PREVIEW_POS = new THREE.Vector3(0, -0.05, 0);

let now = 0;   // seconds, from the animation loop clock
let dt = 0;    // seconds since the previous frame, clamped
let vfxReady = false;

renderer.setAnimationLoop((time, frame) => {
  const t = time / 1000;
  dt = now ? Math.min(Math.max(t - now, 0), 0.1) : 0; // the clock source changes when XR starts/ends
  now = t;

  if (frame) {
    const refSpace = renderer.xr.getReferenceSpace();
    const hand = findHand(frame.session, 'left');
    const wrist = hand && hand.get('wrist');
    const pose = wrist && frame.getJointPose(wrist, refSpace);
    if (pose) {
      anchor.matrix.fromArray(pose.transform.matrix);
      anchor.matrixWorldNeedsUpdate = true;
      anchor.visible = true;
    } else {
      anchor.visible = false; // left hand not tracked this frame
    }

    if (!stonesPlaced) stonesPlaced = placeStones(frame, refSpace);
    if (stonesPlaced) updateRightHand(frame, refSpace);
  } else {
    // Undo the wrist correction so the preview shows fingers up, back to the viewer, then spin.
    previewEuler.set(0, time * 0.0005, 0);
    previewQuat.setFromEuler(previewEuler).multiply(WRIST_CORRECTION.clone().invert());
    anchor.matrix.copy(previewMatrix.compose(PREVIEW_POS, previewQuat, ONE));
    anchor.matrixWorldNeedsUpdate = true;
    anchor.visible = true;
  }
  // Effects read socket and glove positions, so bring the glove's world
  // matrices up to date with this frame's wrist pose first.
  anchor.updateMatrixWorld(true);

  if (vfxReady) {
    if (heldStone) updateHeldStone(heldStone);
    if (surgeAt >= 0 && now >= surgeAt) {
      surgeAt = -1;
      playCompleteSurge();
    }
    beginVfxFrame();
    updateStones();
    updateEffects();
    updateParticles(dt, SPARK_GRAVITY, SPARK_DRAG);
    endVfxFrame();
    updateAudio();
    updateFps();
  }
  renderer.render(scene, camera);
});

// --- Enter AR --------------------------------------------------------------
async function checkSupport() {
  if (!window.isSecureContext) {
    setStatus('WebXR needs HTTPS (or localhost). Open this page over https://.');
    return;
  }
  if (!('xr' in navigator)) {
    setStatus('WebXR is not supported in this browser. Try the Meta Quest Browser or Chrome on Android.');
    return;
  }
  let arSupported = false;
  try {
    arSupported = await navigator.xr.isSessionSupported('immersive-ar');
  } catch (e) {
    console.warn(e);
  }
  if (!arSupported) {
    setStatus('WebXR is available, but immersive-ar is not supported on this device/browser.');
    return;
  }
  button.disabled = false;
  setStatus('Ready. Enter AR, then show your left hand (hand tracking, no controllers).');
}

button.addEventListener('click', async () => {
  ensureAudio(); // must happen inside the tap, before any await
  button.disabled = true;
  try {
    const session = await navigator.xr.requestSession('immersive-ar', {
      optionalFeatures: ['hand-tracking', 'local-floor'],
    });

    // 'local-floor' is optional; fall back to 'local' if it wasn't granted.
    try {
      await session.requestReferenceSpace('local-floor');
      renderer.xr.setReferenceSpaceType('local-floor');
      usingFloor = true;
    } catch {
      renderer.xr.setReferenceSpaceType('local');
      usingFloor = false;
    }

    session.addEventListener('end', () => {
      resetStones(); // re-scattered around you on the next session
      button.disabled = false;
      button.textContent = 'Enter AR';
      setStatus('AR session ended.');
    });

    resetAll();                 // start every session with all stones free
    stonesRoot.visible = false; // until they are scattered around you
    await renderer.xr.setSession(session);
    button.textContent = 'In AR…';
    setStatus('In AR. Show your left hand; pinch the stones with your right.');
  } catch (err) {
    console.error(err);
    button.disabled = false;
    setStatus(`Could not start AR: ${err.message || err}`);
  }
});

// --- Desktop test keys -----------------------------------------------------
window.addEventListener('keydown', (e) => {
  if (e.repeat || !vfxReady) return;
  ensureAudio();
  if (e.key === '0') {
    resetAll();
    return;
  }
  const name = DESKTOP_FIT_KEYS[e.key];
  const s = name && stoneByName(name);
  if (s) beginSeat(s); // seats it, then plays the burst
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
