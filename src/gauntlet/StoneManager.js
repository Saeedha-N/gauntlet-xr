/**
 * @file The six stones as a game system: taking them off the glove, scattering
 * them (around the user in AR, clear of the glove pedestal; in a row on
 * desktop), hover, grab and release, shrink-to-fit and charge-up near the
 * socket, auto-fit, the fitted glow, and the complete surge once every stone
 * is in. Stones can be grabbed at any time; shrink, charge and fit only happen
 * while the glove is worn (`canFit`).
 *
 * Events emitted:
 *   'stone:grabbed' { stone }, 'stone:released' { stone }
 *   'stone:fitted' { stone }           when a stone has seated (burst VFX + sound)
 *   'gauntlet:complete' { stones }     COMPLETE_SURGE_DELAY after the last fit
 * Events handled: 'stone:fit-request' { name } (desktop keys; ignored unless worn).
 */
import * as THREE from 'three';
import {
  GRAB_RADIUS, HOVER_RADIUS, HOVER_SCALE, HOVER_EMISSIVE_BOOST,
  SCATTER_MIN_RADIUS, SCATTER_MAX_RADIUS, SCATTER_ARC_DEG, SCATTER_JITTER,
  STONE_HEIGHT, PEDESTAL_GAP, STONE_PEDESTAL_CLEARANCE,
  DISPLAY_SCALE_FREE, FIT_SHRINK_DISTANCE, FIT_SNAP_DISTANCE, FREE_EASE_RATE,
  CHARGE_EMISSIVE_MAX, CHARGE_RING_SIZE_MIN, CHARGE_RING_SIZE_MAX, CHARGE_RING_OPACITY_MAX,
  GLOW_SIZE_RATIO, GLOW_OPACITY, GLOW_PULSE_DEPTH, GLOW_PULSE_PERIOD, GLOW_FADE_IN,
  COMPLETE_SURGE_DELAY, DESKTOP_ROW_Y, DESKTOP_ROW_Z, DESKTOP_ROW_HALF_WIDTH,
  SURGE_STONE_PULSE_TIME, SURGE_STONE_PULSE_COUNT, SURGE_STONE_PULSE_PEAK, SURGE_GLOW_GROWTH, SURGE_GLOW_OPACITY,
} from '../config/constants.js';
import { STONE_DEFS } from '../config/stones.js';
import { shuffled } from '../utils/math.js';
import { DEBUG, debugLog } from '../utils/debug.js';
import { Stone } from './Stone.js';

const UP = new THREE.Vector3(0, 1, 0);
const PEDESTAL_HEIGHT = STONE_HEIGHT - PEDESTAL_GAP;
const _sockPos = new THREE.Vector3();
const _sockQuat = new THREE.Quaternion();
const _v = new THREE.Vector3();

export class StoneManager {
  /**
   * @param {object} options
   * @param {THREE.Scene} options.scene
   * @param {import('./Gauntlet.js').Gauntlet} options.gauntlet
   * @param {import('../vfx/SpritePool.js').SpritePool} options.sprites  For the charge ring and fitted glow.
   * @param {import('../core/EventBus.js').EventBus} options.eventBus
   * @param {{ now: number }} options.clock  Render loop clock, seconds.
   * @param {() => boolean} options.canFit  True while the glove is worn (shrink, charge and fit only then).
   */
  constructor({ scene, gauntlet, sprites, eventBus, clock, canFit }) {
    this.gauntlet = gauntlet;
    this.canFit = canFit;
    this.sprites = sprites;
    this.eventBus = eventBus;
    this.clock = clock;
    this.pedestalGeometry = new THREE.CylinderGeometry(0.035, 0.06, PEDESTAL_HEIGHT, 24);
    this.pedestalMaterial = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.8, metalness: 0.2 });
    /** Identity transform, so stone positions are world (reference-space) positions. */
    this.root = new THREE.Group();
    this.root.visible = false; // shown once the stones are placed
    scene.add(this.root);
    /** @type {Stone[]} */
    this.stones = [];
    /** @type {Stone|null} The stone in the right-hand pinch. */
    this.heldStone = null;
    /** @type {Stone|null} The stone the right index fingertip is near. */
    this.hoveredStone = null;
    /** Every stone fitted and the surge played (used by the snap step later). */
    this.gauntletComplete = false;
    this.surgeAt = -1;               // render-clock time the complete surge is due, or -1
    this.surgePulseStart = -Infinity;
    this.offFitRequest = eventBus.on('stone:fit-request', ({ name }) => {
      const s = this.stoneByName(name);
      if (s && this.canFit()) this.beginSeat(s); // seats it, then plays the burst
    });
  }

  /**
   * Take every stone off the loaded glove and set up its record. Its socket
   * stays on the glove (on its bone) for auto-fit. Call in the bind pose.
   * @param {THREE.Group} model gltf.scene of the glove.
   */
  setUp(model) {
    const missing = [];
    model.updateMatrixWorld(true);
    const toGlove = model.matrixWorld.clone().invert();
    const worldToGlove = model.getWorldQuaternion(new THREE.Quaternion()).invert();
    /** From glove-frame directions into obj's own frame (bind pose). */
    const gloveToLocal = (obj) => obj.getWorldQuaternion(new THREE.Quaternion()).premultiply(worldToGlove).invert();
    for (const def of STONE_DEFS) {
      const object = model.getObjectByName(def.name);
      if (!object) {
        missing.push(def.name);
        continue;
      }
      // Turn the stone so its table (flat top facet) faces up. The socket's seat
      // normal (glove frame) is the direction the table faces while it sits on
      // the glove; turn it into the stone's own frame for the rest pose, and
      // into the socket's frame so it can follow the bone.
      const socket = model.getObjectByName(def.socketName) || null;
      const n = socket && socket.userData.seat_normal_gltf;
      const restQuat = new THREE.Quaternion();
      const seatNormal = new THREE.Vector3(0, 0, -1); // glove back, if the socket has no normal
      if (Array.isArray(n) && n.length === 3) {
        seatNormal.set(...n).normalize();
        restQuat.setFromUnitVectors(seatNormal.clone().applyQuaternion(gloveToLocal(object)), UP);
      }
      const seatNormalLocal = seatNormal.clone();
      if (socket) seatNormalLocal.applyQuaternion(gloveToLocal(socket));
      if (!socket) console.warn(`${def.name} has no matching socket, so it can't be fitted.`);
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
      const pedestal = new THREE.Mesh(this.pedestalGeometry, this.pedestalMaterial);
      this.root.add(object, pedestal); // re-parenting removes the stone from the glove
      object.scale.setScalar(DISPLAY_SCALE_FREE);
      this.stones.push(new Stone({ def, object, socket, socketLocal, seatNormalLocal, restQuat, mats, radius, pedestal }));
    }
    if (missing.length) console.error(`gauntlet.glb is missing stone(s): ${missing.join(', ')}`);
  }

  /**
   * @param {string} name e.g. 'Stone_Mind'
   * @returns {Stone|null}
   */
  stoneByName(name) {
    return this.stones.find((s) => s.name === name) || null;
  }

  /**
   * Spread the stones evenly over an arc in front of and beside the user, at a
   * random distance each. Even spacing plus limited jitter keeps them apart;
   * any that lands within STONE_PEDESTAL_CLEARANCE of the glove pedestal is
   * pushed straight away from it.
   * @param {import('../utils/placement.js').Placement} placement
   * @param {THREE.Vector3} avoid  The glove pedestal's floor point.
   */
  placeInRoom({ head: p, forward, floorY }, avoid) {
    const arc = THREE.MathUtils.degToRad(SCATTER_ARC_DEG);
    const order = shuffled(this.stones);
    const step = order.length > 1 ? arc / (order.length - 1) : 0;
    const start = order.length > 1 ? -arc / 2 : 0;

    this.setHover(null);
    order.forEach((s, i) => {
      const angle = start + i * step + (Math.random() * 2 - 1) * SCATTER_JITTER * step;
      const radius = THREE.MathUtils.randFloat(SCATTER_MIN_RADIUS, SCATTER_MAX_RADIUS);
      const dir = forward.clone().applyAxisAngle(UP, angle);
      s.home.set(p.x + dir.x * radius, floorY + STONE_HEIGHT, p.z + dir.z * radius);
      _v.set(s.home.x - avoid.x, 0, s.home.z - avoid.z);
      if (_v.lengthSq() < STONE_PEDESTAL_CLEARANCE ** 2) {
        if (_v.lengthSq() < 1e-6) _v.copy(forward);
        _v.setLength(STONE_PEDESTAL_CLEARANCE);
        s.home.x = avoid.x + _v.x;
        s.home.z = avoid.z + _v.z;
      }
      s.pedestal.position.set(s.home.x, floorY + PEDESTAL_HEIGHT / 2, s.home.z);
      s.pedestal.visible = true;
    });
    this.returnHome();
    this.root.visible = true;
  }

  /** Desktop preview: a row of stones above the spinning glove, no pedestals. */
  placeDesktop() {
    const n = this.stones.length;
    this.stones.forEach((s, i) => {
      const x = n > 1 ? -DESKTOP_ROW_HALF_WIDTH + (2 * DESKTOP_ROW_HALF_WIDTH * i) / (n - 1) : 0;
      s.home.set(x, DESKTOP_ROW_Y, DESKTOP_ROW_Z);
      s.pedestal.visible = false;
    });
    this.returnHome();
    this.root.visible = true;
  }

  /** Take every stone out of the glove and put it back at its scatter position. */
  returnHome() {
    this.setHover(null);
    this.setHeld(null);
    for (const s of this.stones) s.resetToHome(this.root);
    this.gauntletComplete = false;
    this.surgeAt = -1;
    this.surgePulseStart = -Infinity;
  }

  /** Hide every stone until the next placement. */
  hide() {
    this.root.visible = false;
  }

  /**
   * Right-hand pinch for this frame: grab on pinch start, drop on pinch end,
   * carry the held stone, and highlight the stone you could grab.
   * @param {'start'|'end'|null} pinchEvent  From PinchDetector.update().
   * @param {THREE.Vector3} pinchPoint       Midpoint of thumb and index tips, meters.
   * @param {THREE.Vector3} indexTip         Right index fingertip, meters.
   */
  updateGrab(pinchEvent, pinchPoint, indexTip) {
    if (pinchEvent === 'start') {
      this.setHeld(this.nearestFree(pinchPoint, GRAB_RADIUS)); // null if nothing is close enough
    } else if (pinchEvent === 'end') {
      this.setHeld(null); // dropped: it stays where it is
    }
    if (this.heldStone) this.heldStone.object.position.copy(pinchPoint);
    // Hover marks stones you could grab now, so nothing is highlighted while holding one.
    this.setHover(this.heldStone ? null : this.nearestFree(indexTip, HOVER_RADIUS));
  }

  /** Right hand lost: drop any held stone where it last was. */
  dropHeld() {
    this.setHeld(null);
    this.setHover(null);
  }

  /**
   * Per frame: charge-up and auto-fit for the held stone, the complete surge
   * when due, then every stone's scale, emissive glow and sprites.
   * Call between the sprite pool's beginFrame() and endFrame().
   * @param {number} dt Seconds since the last frame.
   */
  update(dt) {
    if (this.heldStone) this.updateHeldStone(this.heldStone);
    if (this.surgeAt >= 0 && this.clock.now >= this.surgeAt) {
      this.surgeAt = -1;
      this.completeSurge();
    }
    this.updateStones(dt);
  }

  /**
   * Release a stone and animate it into its socket. Does nothing if it has no
   * socket or is already fitted or seating.
   * @param {Stone} s
   */
  beginSeat(s) {
    if (!s.socket || s.fitted || s.seating) return;
    if (this.heldStone === s) this.setHeld(null); // the pinch stays closed but holds nothing
    if (this.hoveredStone === s) this.setHover(null);
    s.startSeat();
  }

  /** @private */
  setHeld(stone) {
    const previous = this.heldStone;
    if (stone === previous) return;
    this.heldStone = stone;
    if (previous) this.eventBus.emit('stone:released', { stone: previous });
    if (stone) this.eventBus.emit('stone:grabbed', { stone });
  }

  /** @private */
  nearestFree(point, maxDist) {
    let best = null;
    let bestDist = maxDist;
    for (const s of this.stones) {
      if (s === this.heldStone || s.fitted || s.seating) continue; // fitted stones can't be picked up again
      const d = s.object.position.distanceTo(point);
      if (d < bestDist) {
        best = s;
        bestDist = d;
      }
    }
    return best;
  }

  /** @private Scale and glow are applied each frame in updateStones(). */
  setHover(stone) {
    if (stone === this.hoveredStone) return;
    if (this.hoveredStone) this.hoveredStone.hovered = false;
    this.hoveredStone = stone;
    if (stone) stone.hovered = true;
  }

  /** @private Called each frame for the stone in the right-hand pinch. */
  updateHeldStone(s) {
    s.inRange = false;
    s.charge = 0;
    s.shrink = 1;
    if (!s.socket) {
      if (DEBUG) console.log(`[fit] ${s.name}: no matching socket`);
      return;
    }
    if (!this.canFit()) return; // the glove isn't worn yet: carry it, nothing more
    if (!this.gauntlet.visible) {
      if (DEBUG) console.log(`[fit] ${s.name}: glove not tracked`);
      return;
    }
    s.socketPose(_sockPos, _sockQuat);
    const d = s.object.position.distanceTo(_sockPos);
    if (DEBUG) console.log(`[fit] ${s.name} to socket: ${d.toFixed(3)} m`);
    if (d <= FIT_SNAP_DISTANCE) {
      this.beginSeat(s); // leaves the pinch
      return;
    }
    if (d >= FIT_SHRINK_DISTANCE) return;
    s.inRange = true;
    s.shrink = THREE.MathUtils.smoothstep(d, 0, FIT_SHRINK_DISTANCE); // 1 at the edge of the range, 0 at the socket
    s.charge = 1 - d / FIT_SHRINK_DISTANCE;
    // Turn it towards its seated orientation as it shrinks, so the seat move is short.
    s.object.quaternion.slerpQuaternions(s.restQuat, _sockQuat, 1 - s.shrink);
  }

  /** @private */
  finishSeat(s) {
    s.seat(this.clock.now);
    this.eventBus.emit('stone:fitted', { stone: s });
    if (this.surgeAt < 0 && !this.gauntletComplete && this.stones.every((st) => st.fitted)) {
      this.surgeAt = this.clock.now + COMPLETE_SURGE_DELAY;
    }
  }

  /** @private */
  completeSurge() {
    this.gauntletComplete = true;
    debugLog('[fit] complete surge');
    this.surgePulseStart = this.clock.now;
    this.eventBus.emit('gauntlet:complete', { stones: this.stones.filter((s) => s.fitted) });
  }

  /** @private 0..1: decaying pulses over SURGE_STONE_PULSE_TIME, then 0. */
  surgePulse() {
    const t = this.clock.now - this.surgePulseStart;
    if (t < 0 || t > SURGE_STONE_PULSE_TIME) return 0;
    const u = t / SURGE_STONE_PULSE_TIME;
    return Math.abs(Math.sin(Math.PI * SURGE_STONE_PULSE_COUNT * u)) * (1 - u);
  }

  /** @private Per-frame scale, emissive glow and the stone's own sprites (charge ring, fitted glow). */
  updateStones(dt) {
    const now = this.clock.now;
    const surge = this.surgePulse(); // 0..1 while the complete surge pulses the stones
    const ease = Math.min(1, dt * FREE_EASE_RATE);
    for (const s of this.stones) {
      let emissive = 1;
      if (s.seating) {
        if (s.updateSeat(dt)) this.finishSeat(s);
        emissive = CHARGE_EMISSIVE_MAX;
      } else if (s.fitted) {
        emissive = 1 + (SURGE_STONE_PULSE_PEAK - 1) * surge;
        if (this.gauntlet.visible) {
          const age = now - s.fittedAt;
          const pulse = 1 + GLOW_PULSE_DEPTH * Math.sin((age / GLOW_PULSE_PERIOD) * Math.PI * 2 + s.glowPhase);
          const fadeIn = Math.min(1, age / GLOW_FADE_IN);
          const size = s.radius * GLOW_SIZE_RATIO * (1 + SURGE_GLOW_GROWTH * surge);
          _v.setFromMatrixPosition(s.object.matrixWorld);
          this.sprites.add('light_01', _v, size, size, 0, s.tint, GLOW_OPACITY * pulse * fadeIn + SURGE_GLOW_OPACITY * surge);
        }
      } else if (s === this.heldStone && s.inRange) {
        s.object.scale.setScalar(1 + (DISPLAY_SCALE_FREE - 1) * s.shrink);
        emissive = 1 + (CHARGE_EMISSIVE_MAX - 1) * s.charge;
        const size = THREE.MathUtils.lerp(CHARGE_RING_SIZE_MIN, CHARGE_RING_SIZE_MAX, s.charge);
        this.sprites.add('circle_05', _v.setFromMatrixPosition(s.socket.matrixWorld), size, size, 0, s.tint, CHARGE_RING_OPACITY_MAX * s.charge);
      } else {
        // Free: ease back to full display size and the rest orientation.
        const target = DISPLAY_SCALE_FREE * (s.hovered ? HOVER_SCALE : 1);
        s.object.scale.setScalar(THREE.MathUtils.lerp(s.object.scale.x, target, ease));
        s.object.quaternion.slerp(s.restQuat, ease);
        if (s.hovered) emissive = HOVER_EMISSIVE_BOOST;
      }
      s.setEmissive(emissive);
    }
  }

  /** Remove the stones from the scene and free the pedestals. */
  dispose() {
    this.offFitRequest();
    this.root.removeFromParent();
    this.pedestalGeometry.dispose();
    this.pedestalMaterial.dispose();
  }
}
