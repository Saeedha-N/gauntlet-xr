/**
 * @file The application: owns the renderer, scene, camera, clock and render
 * loop, creates every system, wires them together through the event bus, and
 * runs them in a fixed order each frame (see docs/ARCHITECTURE.md).
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MODEL_URL } from '../config/assets.js';
import { XR_FOVEATION, DESKTOP_CAMERA_POSITION, DESKTOP_CAMERA_TARGET } from '../config/constants.js';
import { DEBUG, FpsReadout, DebugHud } from '../utils/debug.js';
import { xrPlacement, desktopPlacement } from '../utils/placement.js';
import { EventBus } from './EventBus.js';
import { AssetLoader } from './AssetLoader.js';
import { XRSessionManager } from './XRSessionManager.js';
import { HandTracker } from '../input/HandTracker.js';
import { PinchDetector } from '../input/PinchDetector.js';
import { DesktopControls } from '../input/DesktopControls.js';
import { Gauntlet } from '../gauntlet/Gauntlet.js';
import { HandRig } from '../gauntlet/HandRig.js';
import { WearController } from '../gauntlet/WearController.js';
import { StoneManager } from '../gauntlet/StoneManager.js';
import { WearHints } from '../ui/WearHints.js';
import { SpritePool } from '../vfx/SpritePool.js';
import { VfxSystem } from '../vfx/VfxSystem.js';
import { AudioEngine } from '../audio/AudioEngine.js';
import { GauntletSounds } from '../audio/GauntletSounds.js';

export class App {
  /**
   * @param {object} options
   * @param {HTMLElement} options.container          Receives the canvas.
   * @param {HTMLButtonElement} options.button       The Enter AR button.
   * @param {HTMLElement} options.statusEl           One-line status text.
   */
  constructor({ container, button, statusEl }) {
    const setStatus = (msg) => { statusEl.textContent = msg; };

    // --- Renderer / scene ----------------------------------------------------
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.xr.enabled = true;
    renderer.xr.setFoveation(XR_FOVEATION);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.01, 20);

    // Simple light. The bronze is metallic 1.0, which looks almost black under
    // direct lights alone, so add a small PMREM room environment as well (README).
    scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.5));
    const sun = new THREE.DirectionalLight(0xffffff, 2);
    sun.position.set(0.5, 1, 0.8);
    scene.add(sun);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.setStatus = setStatus;
    /** Render loop clock, shared by the systems: `now` and `dt` in seconds. */
    this.clock = { now: 0, dt: 0 };
    /** True once every asset is in and the systems are set up. */
    this.ready = false;
    /** @type {FpsReadout|null} */
    this.fps = null;
    /** @type {DebugHud|null} */
    this.hud = null;
    /** False until the glove pedestal and the stones have been placed around you in this AR session. */
    this.placed = false;
    /** This frame's head pose: the XR viewer, or the desktop camera. */
    this.head = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), valid: false };
    this.placeDesktopCamera();

    // --- Systems -------------------------------------------------------------
    const eventBus = new EventBus();
    this.eventBus = eventBus;
    this.assets = new AssetLoader({ setStatus });
    this.gauntlet = new Gauntlet(scene);
    this.sprites = new SpritePool(scene);
    this.handRig = new HandRig({ renderer, scene, gauntlet: this.gauntlet });
    this.wear = new WearController({ scene, gauntlet: this.gauntlet, handRig: this.handRig, eventBus, clock: this.clock });
    this.stones = new StoneManager({
      scene, gauntlet: this.gauntlet, sprites: this.sprites, eventBus, clock: this.clock,
      canFit: () => this.wear.state === 'worn',
    });
    this.vfx = new VfxSystem({ scene, clock: this.clock, gauntlet: this.gauntlet, sprites: this.sprites, eventBus });
    this.hands = new HandTracker(renderer);
    this.hints = new WearHints({ scene, wear: this.wear, gauntlet: this.gauntlet, stones: this.stones, hands: this.hands, eventBus });
    this.pinch = new PinchDetector();
    this.audio = new AudioEngine({ buffers: this.assets.audioBuffers, camera, eventBus });
    this.sounds = new GauntletSounds({ engine: this.audio, stones: this.stones, gauntlet: this.gauntlet, wear: this.wear, eventBus });
    this.xrSession = new XRSessionManager({ renderer, button, setStatus, eventBus });
    this.desktop = new DesktopControls({ eventBus, isReady: () => this.ready });

    // --- Wiring --------------------------------------------------------------
    this.unsubscribe = [
      eventBus.on('app:reset-request', () => this.resetAll()),
      eventBus.on('xr:session-start', () => {
        this.resetAll();     // every stone free, the glove back on its pedestal
        this.placed = false; // pedestal and stones are placed around you on the first viewer pose
        this.wear.unplace();
        this.stones.hide();
      }),
      eventBus.on('xr:session-end', () => {
        this.resetAll();
        this.pinch.reset();
        this.placed = false;
        this.placeDesktopCamera(); // three leaves the camera on the last head pose
        if (this.ready) this.placeDesktop(); // re-placed around you on the next session
      }),
    ];

    this.onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', this.onResize);
  }

  /**
   * Start rendering, load the assets, set the systems up and enable Enter AR.
   * @returns {Promise<void>}
   */
  async start() {
    this.renderer.setAnimationLoop((time, frame) => this.tick(time, frame));
    try {
      await this.assets.load({
        onModel: (model) => {
          this.gauntlet.attachModel(model);
          this.handRig.setUp(model);
          this.stones.setUp(model);
        },
      });
    } catch (err) {
      console.error(err);
      this.setStatus(`Could not load ${MODEL_URL}.`);
      return;
    }
    this.onAssetsReady();
    await this.precompile();
    await this.xrSession.checkSupport();
  }

  /** @private The page camera for the desktop preview: it frames the pedestal, the glove, its hint and the stone row. */
  placeDesktopCamera() {
    this.camera.position.fromArray(DESKTOP_CAMERA_POSITION);
    this.camera.lookAt(new THREE.Vector3().fromArray(DESKTOP_CAMERA_TARGET));
    this.camera.updateMatrixWorld();
  }

  /** @private The glove on its pedestal and the stones in their row, for the desktop preview. */
  placeDesktop() {
    this.wear.place(desktopPlacement());
    this.stones.placeDesktop();
  }

  /** @private */
  onAssetsReady() {
    this.assets.logSummary();
    this.vfx.init(this.assets.textures);
    this.wear.init(this.assets.textures);
    this.gauntlet.surface.sample(
      this.gauntlet.model,
      this.stones.stones.filter((s) => s.socket).map((s) => ({ object: s.socket, position: new THREE.Vector3(), normal: s.seatNormalLocal })),
    );
    if (DEBUG) {
      this.fps = new FpsReadout({
        parent: this.gauntlet.model,
        getStats: () => `particles ${this.vfx.sparks.count}  effects ${this.vfx.effects.length}`,
      });
      this.hud = new DebugHud(this.scene, () => this.wear.debugLines());
    }
    this.ready = true;
    this.placeDesktop();
  }

  /** @private Compile every shader before entering XR, so the first burst doesn't hitch. */
  async precompile() {
    const hidden = [];
    this.scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    try {
      await this.renderer.compileAsync(this.scene, this.camera);
    } catch (err) {
      console.warn('Shader precompile failed (effects will compile on first use):', err);
    }
    for (const o of hidden) o.visible = false;
  }

  /**
   * Back to the start (key 0, session start/end): every stone home, every
   * effect and sound stopped, the glove back on its pedestal with its hints
   * (WearController.reset emits 'gauntlet:reset'). The pedestal stays where it
   * is; it is placed again only on the next session start.
   */
  resetAll() {
    this.stones.returnHome();
    this.vfx.stopAll();
    this.sounds.stopAll(); // includes the hums
    this.wear.reset();
  }

  /**
   * One frame. Order matters: input → placement → glove pose → stones → effects → hints → audio → render.
   * @private
   * @param {number} time     Milliseconds (window or XR frame clock).
   * @param {XRFrame} [frame] Present while in XR.
   */
  tick(time, frame) {
    const { clock, gauntlet, stones } = this;
    const t = time / 1000;
    clock.dt = clock.now ? Math.min(Math.max(t - clock.now, 0), 0.1) : 0; // the clock source changes when XR starts/ends
    clock.now = t;
    const dt = clock.dt;

    const xr = Boolean(frame);
    if (xr) {
      this.hands.update(dt, frame);    // right fingertips and wrist, hand input present
      this.handRig.sample();           // left hand: tracked?, where the glove would sit, forward, palm
      this.readHead(frame);
      if (!this.placed && this.ready && this.head.valid) {
        // Once per session, from the first viewer pose: the glove pedestal, then the stones clear of it.
        const placement = xrPlacement(this.head.position, this.head.quaternion, this.xrSession.usingFloor);
        this.wear.place(placement);
        stones.placeInRoom(placement, this.wear.pedestalBase);
        this.placed = true;
      }
    } else {
      this.head.position.copy(this.camera.position);
      this.head.quaternion.copy(this.camera.quaternion);
    }
    this.wear.update(dt, time, xr); // the glove: pedestal, equip blend or worn (HandRig / desktop preview)
    if (xr && this.placed) this.updateRightHand();
    // Effects and sounds read socket, bone and glove positions, so bring the
    // glove's world matrices up to date with this frame's pose first.
    gauntlet.updateMatrixWorld();

    if (this.ready) {
      this.vfx.beginFrame();
      stones.update(dt);
      this.vfx.update(dt);
      this.vfx.endFrame();
      this.hints.update(dt, this.head, xr);
      this.sounds.update(dt);
      if (this.fps) this.fps.update(clock.now);
      if (this.hud) this.hud.update(clock.now, dt, this.head);
    }
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * @private This frame's viewer pose into `head` (valid: false until there is one).
   * @param {XRFrame} frame
   */
  readHead(frame) {
    const viewer = frame.getViewerPose(this.renderer.xr.getReferenceSpace());
    this.head.valid = Boolean(viewer);
    if (!viewer) return;
    const { position: p, orientation: o } = viewer.transform;
    this.head.position.set(p.x, p.y, p.z);
    this.head.quaternion.set(o.x, o.y, o.z, o.w);
  }

  /** @private Right hand: pinch to grab and carry a stone, hover to highlight. */
  updateRightHand() {
    const { hands, pinch, stones } = this;
    if (!hands.rightTracked) {
      stones.dropHeld(); // right hand not tracked: drop any held stone where it last was
      pinch.reset();
      return;
    }
    const event = pinch.update(hands.thumbTip, hands.indexTip);
    stones.updateGrab(event, pinch.point, hands.indexTip);
  }

  /** Stop the loop and free everything. */
  dispose() {
    this.renderer.setAnimationLoop(null);
    window.removeEventListener('resize', this.onResize);
    for (const off of this.unsubscribe) off();
    this.desktop.dispose();
    this.xrSession.dispose();
    this.sounds.dispose();
    this.audio.dispose();
    this.vfx.dispose();
    this.hints.dispose();
    this.wear.dispose();
    this.stones.dispose();
    this.hands.dispose();
    this.handRig.dispose();
    this.fps?.dispose();
    this.hud?.dispose();
    this.gauntlet.dispose();
    this.eventBus.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
