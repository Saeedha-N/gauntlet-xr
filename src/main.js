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
const PEDESTAL_GAP = 0.04;           // stone center floats this far above its pedestal top
const ASSUMED_EYE_HEIGHT = 1.6;      // floor estimate below the head if 'local-floor' is not granted

const STONE_NAMES = ['Stone_Power', 'Stone_Space', 'Stone_Reality', 'Stone_Soul', 'Stone_Time', 'Stone_Mind'];

// Debug: per-frame held-stone distance log, asset load table, FPS readout.
// Also switched on by adding ?debug to the page URL (handy on the headset).
const DEBUG_DEFAULT = false;
const DEBUG = DEBUG_DEFAULT || new URLSearchParams(location.search).has('debug');

// Assets preloaded before Enter AR is enabled.
const VFX_TEXTURE_NAMES = [
  'star_09', 'magic_05', 'flare_01', 'scorch_01', 'scorch_03', 'circle_02', 'circle_05', 'light_01',
  'spark_01', 'spark_02', 'spark_03', 'spark_04', 'spark_05', 'spark_06', 'star_01', 'star_04',
];
const AUDIO_NAMES = ['charge', 'stone_click', 'impact_boom', 'crackle', 'hum_loop', 'complete_surge'];
const AUDIO_DECODE_SAMPLE_RATE = 48000; // Hz; the decoded buffers play in any AudioContext

const button = document.getElementById('enter-ar');
const statusEl = document.getElementById('status');
const setStatus = (msg) => { statusEl.textContent = msg; };

// --- Renderer / scene ------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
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
}

preload().then(
  async () => {
    onAssetsReady();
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

// One record per stone: { name, object, restQuat, mats: [{ material, base }], pedestal }
const stones = [];
let stonesPlaced = false;
let heldStone = null;
let hoveredStone = null;
let pinching = false;
let usingFloor = false;

function setUpStones(root) {
  const missing = [];
  for (const name of STONE_NAMES) {
    const object = root.getObjectByName(name);
    if (!object) {
      missing.push(name);
      continue;
    }
    // Turn the stone so its table (flat top facet) faces up. The socket's seat
    // normal is the direction the table faces while it sits on the glove.
    const socket = root.getObjectByName(name.replace('Stone_', 'Socket_'));
    const n = socket && socket.userData.seat_normal_gltf;
    const restQuat = new THREE.Quaternion();
    if (Array.isArray(n) && n.length === 3) {
      restQuat.setFromUnitVectors(new THREE.Vector3(...n).normalize(), UP);
    }
    // Each stone has its own material, so its glow can change without cloning.
    const mats = [];
    object.traverse((o) => {
      if (o.isMesh) mats.push({ material: o.material, base: o.material.emissiveIntensity });
    });
    const pedestal = new THREE.Mesh(PEDESTAL_GEOMETRY, PEDESTAL_MATERIAL);
    stonesRoot.add(object, pedestal); // re-parenting removes the stone from the glove
    stones.push({ name, object, restQuat, mats, pedestal });
  }
  if (missing.length) console.error(`gauntlet.glb is missing stone(s): ${missing.join(', ')}`);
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
    s.object.position.set(p.x + dir.x * radius, floorY + STONE_HEIGHT, p.z + dir.z * radius);
    s.object.quaternion.copy(s.restQuat);
    s.object.scale.setScalar(1);
    s.pedestal.position.set(s.object.position.x, floorY + PEDESTAL_HEIGHT / 2, s.object.position.z);
  });
  stonesRoot.visible = true;
  return true;
}

function resetStones() {
  heldStone = null;
  pinching = false;
  setHover(null);
  stonesPlaced = false;
  stonesRoot.visible = false;
}

function nearestFreeStone(point, maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const s of stones) {
    if (s === heldStone) continue;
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

function applyHighlight(s, on) {
  s.object.scale.setScalar(on ? HOVER_SCALE : 1);
  for (const m of s.mats) m.material.emissiveIntensity = m.base * (on ? HOVER_EMISSIVE_BOOST : 1);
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

renderer.setAnimationLoop((time, frame) => {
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

    await renderer.xr.setSession(session);
    button.textContent = 'In AR…';
    setStatus('In AR. Show your left hand; pinch the stones with your right.');
  } catch (err) {
    console.error(err);
    button.disabled = false;
    setStatus(`Could not start AR: ${err.message || err}`);
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
