/**
 * @file The pick-up-and-wear flow: the glove's state, its pose on the
 * pedestal, the left hand's approach (proximity, magnetic assist), the equip
 * condition, the equip blend, hiding the worn glove while the hand is lost,
 * and reset.
 *
 * States:
 *   'onPedestal'  the glove hovers over its pedestal in its bind pose, bobbing
 *                 and swaying; the left hand's approach brightens the pedestal,
 *                 stops the bob and (close in) pulls the glove toward the hand.
 *   'equipping'   EQUIP_TIME: every bone blends from where it was to the hand
 *                 (HandRig.blendTo), or to the desktop preview pose.
 *   'worn'        HandRig.drive poses the glove from the left hand (desktop:
 *                 the spinning preview). Only a reset takes it off.
 *
 * Events emitted:
 *   'gauntlet:equip-start'  the equip condition held for EQUIP_CONFIRM_TIME (or key W)
 *   'gauntlet:worn'         the blend finished; HandRig has taken over
 *   'gauntlet:reset'        the glove is back on its pedestal (reset, key W while worn)
 * Events handled: 'gauntlet:wear-toggle-request' (desktop key W).
 */
import * as THREE from 'three';
import {
  GLOVE_PEDESTAL_DISTANCE, GLOVE_HOVER_BELOW_HEAD, GLOVE_HOVER_MIN, GLOVE_HOVER_MAX, GLOVE_HOVER_GAP,
  GLOVE_PEDESTAL_CENTER_Y, GLOVE_BOB_AMPLITUDE, GLOVE_BOB_FREQ, GLOVE_SWAY_DEG, GLOVE_SWAY_FREQ,
  GLOVE_IDLE_EASE_RATE, APPROACH_RANGE, APPROACH_EASE_RATE, ASSIST_RANGE, ASSIST_PULL, ASSIST_TURN,
  ASSIST_EASE_RATE, WEAR_DISTANCE, EQUIP_MAX_ANGLE_DEG, EQUIP_PALM_DOT_MIN, EQUIP_CONFIRM_TIME, EQUIP_TIME,
  WORN_LOST_HIDE_TIME, WORN_FADE_IN_TIME, GLOVE_RESET_FADE_TIME,
} from '../config/constants.js';
import { clamp01, easeOut } from '../utils/math.js';
import { debugLog } from '../utils/debug.js';
import { GlovePedestal } from './GlovePedestal.js';

const UP = new THREE.Vector3(0, 1, 0);
const ONE = new THREE.Vector3(1, 1, 1);
const SWAY = THREE.MathUtils.degToRad(GLOVE_SWAY_DEG);
const EQUIP_MAX_ANGLE = THREE.MathUtils.degToRad(EQUIP_MAX_ANGLE_DEG);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _yaw = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _wrist = new THREE.Vector3();
const _anchorPos = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _palm = new THREE.Vector3();

/** @typedef {'onPedestal'|'equipping'|'worn'} GloveState */

export class WearController {
  /**
   * @param {object} options
   * @param {THREE.Scene} options.scene
   * @param {import('./Gauntlet.js').Gauntlet} options.gauntlet
   * @param {import('./HandRig.js').HandRig} options.handRig
   * @param {import('../core/EventBus.js').EventBus} options.eventBus
   * @param {{ now: number }} options.clock  Render loop clock, seconds.
   */
  constructor({ scene, gauntlet, handRig, eventBus, clock }) {
    this.gauntlet = gauntlet;
    this.handRig = handRig;
    this.eventBus = eventBus;
    this.clock = clock;
    /** @type {GloveState} */
    this.state = 'onPedestal';
    /** False until the pedestal has been placed (each AR session, from the first viewer pose). */
    this.placed = false;
    /** True during an XR frame (set by update). */
    this.inXR = false;
    this.pedestal = new GlovePedestal(scene);
    /** Where the glove's centre hovers (no bob), world. */
    this.hoverPoint = new THREE.Vector3();
    /** The glove's orientation on the pedestal (no sway). */
    this.restQuaternion = new THREE.Quaternion();
    /** Glove wrist origin on the pedestal (no bob, sway or assist), world: the approach is measured to it. */
    this.restWrist = new THREE.Vector3();
    /** 0..1: the left hand's closeness (eased), 1 at the glove, 0 outside APPROACH_RANGE. */
    this.proximity = 0;
    /** True while the left wrist is inside APPROACH_RANGE. */
    this.handInRange = false;
    this.idle = 1;     // bob and sway amount, eased
    this.assist = 0;   // magnetic assist, eased
    this.confirm = 0;  // s the equip condition has held
    this.equipT = 0;   // s into equipping
    this.equipHum = 0; // approach hum level frozen at equip start
    this.lostTime = 0; // s the worn glove's hand has been lost
    this.hiddenForLoss = false;
    this.fade = { start: -1, time: 0, from: 1, to: 1 };
    /** Glove centre and wrist origin as they are this frame, world. */
    this.gloveCenter = new THREE.Vector3();
    this.gloveWrist = new THREE.Vector3();
    /** Last equip-condition check, for the debug HUD. */
    this.check = { wristDistance: Infinity, angleDeg: 180, palmDot: -1, near: false, aligned: false, palm: false, tracked: false };
    this.target = new THREE.Matrix4();
    this.offToggle = eventBus.on('gauntlet:wear-toggle-request', () => this.toggleDesktop());
  }

  /**
   * @param {Record<string, THREE.Texture>} textures Loaded VFX textures (circle_05 for the pedestal glow).
   */
  init(textures) {
    this.pedestal.init(textures.circle_05);
  }

  /**
   * Place the pedestal and the glove from the viewer (once per session, and
   * for the desktop preview). Puts the glove on it at once.
   * @param {import('../utils/placement.js').Placement} placement
   */
  place({ head, forward, floorY }) {
    const hover = THREE.MathUtils.clamp(head.y - floorY - GLOVE_HOVER_BELOW_HEAD, GLOVE_HOVER_MIN, GLOVE_HOVER_MAX);
    const base = new THREE.Vector3(head.x + forward.x * GLOVE_PEDESTAL_DISTANCE, floorY, head.z + forward.z * GLOVE_PEDESTAL_DISTANCE);
    this.pedestal.place(base, hover - GLOVE_HOVER_GAP);
    // Horizontal, palm down: glove +Y (fingers) away from the user, −Z (back of
    // the hand) up, so the cuff opening faces the user.
    const y = forward.clone();
    const z = UP.clone().negate();
    const x = new THREE.Vector3().crossVectors(y, z);
    this.restQuaternion.setFromRotationMatrix(_m.makeBasis(x, y, z));
    this.hoverPoint.copy(base).setY(floorY + hover);
    this.restWrist.copy(this.hoverPoint).addScaledVector(y, -GLOVE_PEDESTAL_CENTER_Y);
    this.placed = true;
    debugLog(`[wear] pedestal at ${base.toArray().map((n) => n.toFixed(2)).join(', ')}, glove hover ${hover.toFixed(2)} m`);
    this.backToPedestal(0);
  }

  /** Hide the glove and pedestal until the next place() (AR session start). */
  unplace() {
    this.placed = false;
    this.gauntlet.visible = false;
    this.pedestal.hide();
  }

  /** @returns {THREE.Vector3} The pedestal's floor point (stones keep clear of it). */
  get pedestalBase() {
    return this.pedestal.base;
  }

  /** 0..1: how loud the approach hum should be. */
  get humLevel() {
    if (this.state === 'onPedestal') return this.proximity;
    if (this.state === 'equipping') return this.equipHum;
    return 0;
  }

  /**
   * Back on the pedestal: bind pose, glove and pedestal fading in, state
   * 'onPedestal', emits 'gauntlet:reset'. (Key 0, session start and end, key W while worn.)
   */
  reset() {
    if (!this.gauntlet.model) return;
    this.backToPedestal(GLOVE_RESET_FADE_TIME);
    this.eventBus.emit('gauntlet:reset');
  }

  /** @private */
  backToPedestal(fadeTime) {
    this.state = 'onPedestal';
    this.confirm = 0;
    this.equipT = 0;
    this.assist = 0;
    this.proximity = 0;
    this.handInRange = false;
    this.idle = 1;
    this.lostTime = 0;
    this.hiddenForLoss = false;
    this.handRig.reset();
    if (!this.placed) return;
    this.gauntlet.visible = true;
    this.startFade(fadeTime > 0 ? 0 : 1, 1, fadeTime);
    this.pedestal.show(this.clock.now, fadeTime);
    this.poseOnPedestal(0, null); // so this frame already shows it there
  }

  /** @private Desktop key W: on → equip; worn → back to the pedestal. */
  toggleDesktop() {
    if (this.inXR || !this.placed || !this.gauntlet.model) return;
    if (this.state === 'onPedestal') this.startEquip();
    else if (this.state === 'worn') this.reset();
  }

  /**
   * Per frame: pose the glove for its state.
   * @param {number} dt      Seconds.
   * @param {number} timeMs  Render loop time, ms (the desktop preview spin).
   * @param {boolean} inXR   True in an XR frame (HandRig.sample has run).
   */
  update(dt, timeMs, inXR) {
    this.inXR = inXR;
    if (!this.placed || !this.gauntlet.model) {
      this.gauntlet.visible = false;
      return;
    }
    if (this.state === 'onPedestal') this.updateOnPedestal(dt);
    else if (this.state === 'equipping') this.updateEquipping(dt, timeMs);
    else this.updateWorn(dt, timeMs);
    this.updateFade();
    this.pedestal.update(this.clock.now, this.proximity);
  }

  /** @private */
  updateOnPedestal(dt) {
    const hand = this.inXR && this.handRig.left.tracked ? this.handRig.left : null;
    const d = hand ? hand.wristPosition.distanceTo(this.restWrist) : Infinity;
    this.handInRange = d < APPROACH_RANGE;
    const ease = (rate) => Math.min(1, dt * rate);
    this.proximity += (clamp01(1 - d / APPROACH_RANGE) - this.proximity) * ease(APPROACH_EASE_RATE);
    this.idle += ((this.handInRange ? 0 : 1) - this.idle) * ease(GLOVE_IDLE_EASE_RATE);
    const assistTarget = hand ? 1 - THREE.MathUtils.smoothstep(d, 0, ASSIST_RANGE) : 0;
    this.assist += (assistTarget - this.assist) * ease(ASSIST_EASE_RATE);
    this.poseOnPedestal(this.assist, hand);
    if (hand) this.checkEquip(dt, hand);
    else this.resetCheck();
  }

  /**
   * @private Bob, sway and assist, then set the model root.
   * @param {number} assist  0..1
   * @param {import('./HandRig.js').LeftHandState|null} hand
   */
  poseOnPedestal(assist, hand) {
    const now = this.clock.now;
    const bob = this.idle * GLOVE_BOB_AMPLITUDE * Math.sin(now * GLOVE_BOB_FREQ * Math.PI * 2);
    const yaw = this.idle * SWAY * Math.sin(now * GLOVE_SWAY_FREQ * Math.PI * 2);
    _q.copy(this.restQuaternion).premultiply(_yaw.setFromAxisAngle(UP, yaw));
    // The glove's centre stays over the pedestal; find its wrist origin.
    _wrist.set(0, -GLOVE_PEDESTAL_CENTER_Y, 0).applyQuaternion(_q).add(this.hoverPoint);
    _wrist.y += bob;
    if (hand && assist > 0) {
      _wrist.lerp(hand.wristPosition, ASSIST_PULL * assist);
      _q.slerp(hand.quaternion, ASSIST_TURN * assist);
    }
    this.gloveWrist.copy(_wrist);
    _anchorPos.copy(this.gauntlet.wristRestPosition).applyQuaternion(_q).negate().add(_wrist);
    this.gauntlet.setPose(_m.compose(_anchorPos, _q, ONE));
    this.gloveCenter.set(0, GLOVE_PEDESTAL_CENTER_Y, 0).applyQuaternion(_q).add(_wrist);
  }

  /** @private The equip condition, held for EQUIP_CONFIRM_TIME. */
  checkEquip(dt, hand) {
    const c = this.check;
    _q.setFromRotationMatrix(this.gauntlet.anchor.matrix);
    _fwd.set(0, 1, 0).applyQuaternion(_q);
    _palm.set(0, 0, 1).applyQuaternion(_q);
    c.wristDistance = hand.wristPosition.distanceTo(this.gloveWrist);
    const angle = hand.forward.angleTo(_fwd);
    c.angleDeg = THREE.MathUtils.radToDeg(angle);
    c.palmDot = hand.palmNormal.dot(_palm);
    c.near = c.wristDistance < WEAR_DISTANCE;
    c.aligned = angle < EQUIP_MAX_ANGLE;
    c.palm = c.palmDot > EQUIP_PALM_DOT_MIN;
    c.tracked = hand.fullyTracked;
    this.confirm = c.near && c.aligned && c.palm && c.tracked ? this.confirm + dt : 0;
    if (this.confirm >= EQUIP_CONFIRM_TIME) this.startEquip();
  }

  /** @private */
  resetCheck() {
    const c = this.check;
    c.wristDistance = Infinity;
    c.near = c.aligned = c.palm = c.tracked = false;
    this.confirm = 0;
  }

  /** @private */
  startEquip() {
    this.state = 'equipping';
    this.equipT = 0;
    this.confirm = 0;
    this.equipHum = this.proximity;
    this.gauntlet.visible = true;
    this.startFade(this.gauntlet.opacity, 1, WORN_FADE_IN_TIME);
    this.handRig.captureBlendStart();
    this.pedestal.sink(this.clock.now);
    debugLog('[wear] equip start');
    this.eventBus.emit('gauntlet:equip-start');
  }

  /** @private */
  updateEquipping(dt, timeMs) {
    this.equipT += dt;
    const u = clamp01(this.equipT / EQUIP_TIME);
    const target = this.inXR ? this.handRig.left.gloveMatrix : this.gauntlet.previewPose(timeMs, this.target);
    this.handRig.blendTo(easeOut(u), target, this.inXR);
    this.gloveWrist.setFromMatrixPosition(this.gauntlet.anchor.matrix);
    this.gloveCenter.copy(this.gloveWrist);
    if (u < 1) return;
    this.state = 'worn';
    this.lostTime = 0;
    debugLog('[wear] worn');
    this.eventBus.emit('gauntlet:worn');
  }

  /** @private */
  updateWorn(dt, timeMs) {
    if (!this.inXR) {
      this.gauntlet.updatePreview(timeMs);
    } else if (this.handRig.drive()) {
      this.lostTime = 0;
      if (this.hiddenForLoss) {
        this.hiddenForLoss = false;
        this.gauntlet.visible = true;
        this.startFade(0, 1, WORN_FADE_IN_TIME);
      }
    } else {
      // Hand lost: hold the last pose briefly, then hide until it comes back.
      this.lostTime += dt;
      if (this.lostTime > WORN_LOST_HIDE_TIME && !this.hiddenForLoss) {
        this.hiddenForLoss = true;
        this.gauntlet.visible = false;
      }
    }
    this.gloveWrist.setFromMatrixPosition(this.gauntlet.anchor.matrix);
    this.gloveCenter.copy(_v.set(0, GLOVE_PEDESTAL_CENTER_Y, 0).applyMatrix4(this.gauntlet.anchor.matrix));
  }

  /** @private */
  startFade(from, to, time) {
    const f = this.fade;
    f.start = this.clock.now;
    f.time = time;
    f.from = from;
    f.to = to;
    this.gauntlet.setOpacity(time > 0 ? from : to);
    if (time <= 0) f.start = -1;
  }

  /** @private */
  updateFade() {
    const f = this.fade;
    if (f.start < 0) return;
    const u = clamp01((this.clock.now - f.start) / f.time);
    this.gauntlet.setOpacity(THREE.MathUtils.lerp(f.from, f.to, u));
    if (u >= 1) f.start = -1;
  }

  /** @returns {string[]} Debug HUD lines: state, wrist distance, angle, palm dot, which equip conditions hold. */
  debugLines() {
    const c = this.check;
    const mark = (ok) => (ok ? 'OK' : '--');
    const dist = Number.isFinite(c.wristDistance) ? `${c.wristDistance.toFixed(3)} m` : 'n/a';
    return [
      `glove: ${this.state}${this.hiddenForLoss ? ' (hand lost)' : ''}`,
      `wrist dist ${dist}  [${mark(c.near)}] < ${WEAR_DISTANCE}`,
      `angle ${c.angleDeg.toFixed(0)} deg  [${mark(c.aligned)}] < ${EQUIP_MAX_ANGLE_DEG}`,
      `palm dot ${c.palmDot.toFixed(2)}  [${mark(c.palm)}] > ${EQUIP_PALM_DOT_MIN}`,
      `tracked [${mark(c.tracked)}]  confirm ${this.confirm.toFixed(2)} s`,
      `proximity ${this.proximity.toFixed(2)}  assist ${this.assist.toFixed(2)}`,
    ];
  }

  /** Remove the pedestal and stop listening. */
  dispose() {
    this.offToggle();
    this.pedestal.dispose();
  }
}
