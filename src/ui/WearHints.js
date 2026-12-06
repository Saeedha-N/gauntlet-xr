/**
 * @file The hints around wearing the glove: small world-space text panels
 * that face the user and fade in and out, plus the ghost hand.
 *
 * Above the glove on its pedestal (one panel, highest priority first):
 *   "Wear the gauntlet first"   a held stone came within STONE_WEAR_HINT_DISTANCE
 *                               of the glove, or a desktop fit key was pressed (STONE_WEAR_HINT_TIME)
 *   "Use your left hand"        the right wrist stayed near the glove for RIGHT_HAND_HINT_DELAY
 *   "Slide your left hand into the gauntlet", with the ghost hand: from
 *                               placement until the left hand comes within
 *                               APPROACH_RANGE; back after it has been away HINT_SLIDE_RETURN_TIME
 * Above the worn glove: "Collect the stones" for HINT_COLLECT_TIME after 'gauntlet:worn'.
 * Head-locked (XR): "Put down your controllers to use hand tracking" while no
 * input source is a hand.
 *
 * Events handled: 'gauntlet:worn', 'gauntlet:reset', 'stone:fit-request'.
 */
import * as THREE from 'three';
import {
  HINT_ABOVE_GLOVE, HINT_SLIDE_RETURN_TIME, HINT_COLLECT_TIME, HINT_COLLECT_ABOVE, RIGHT_HAND_HINT_DISTANCE,
  RIGHT_HAND_HINT_DELAY, RIGHT_HAND_HINT_TIME, STONE_WEAR_HINT_DISTANCE, STONE_WEAR_HINT_TIME,
  HEAD_HINT_DISTANCE, HEAD_HINT_DROP, CONTROLLER_HINT_DELAY,
} from '../config/constants.js';
import { TextPanel } from './TextPanel.js';
import { GhostHand } from './GhostHand.js';

const TEXT = Object.freeze({
  slide: 'Slide your left hand into the gauntlet',
  useLeft: 'Use your left hand',
  wearFirst: 'Wear the gauntlet first',
  collect: 'Collect the stones',
  controllers: 'Put down your controllers to use hand tracking',
});
const _p = new THREE.Vector3();

/**
 * @typedef {object} HeadPose
 * @property {THREE.Vector3} position
 * @property {THREE.Quaternion} quaternion
 */

export class WearHints {
  /**
   * @param {object} options
   * @param {THREE.Scene} options.scene
   * @param {import('../gauntlet/WearController.js').WearController} options.wear
   * @param {import('../gauntlet/Gauntlet.js').Gauntlet} options.gauntlet
   * @param {import('../gauntlet/StoneManager.js').StoneManager} options.stones
   * @param {import('../input/HandTracker.js').HandTracker} options.hands
   * @param {import('../core/EventBus.js').EventBus} options.eventBus
   */
  constructor({ scene, wear, gauntlet, stones, hands, eventBus }) {
    this.wear = wear;
    this.gauntlet = gauntlet;
    this.stones = stones;
    this.hands = hands;
    this.glovePanel = new TextPanel(scene);
    this.headPanel = new TextPanel(scene);
    this.ghost = new GhostHand(gauntlet.anchor);
    this.reset();
    this.unsubscribe = [
      eventBus.on('gauntlet:worn', () => { this.collectT = HINT_COLLECT_TIME; }),
      eventBus.on('gauntlet:reset', () => this.reset()),
      eventBus.on('stone:fit-request', () => {
        if (this.wear.state !== 'worn') this.wearFirstT = STONE_WEAR_HINT_TIME;
      }),
    ];
  }

  /** Back to the start: the slide hint on, every timed hint off. */
  reset() {
    this.slideOn = true;
    this.awayTime = 0;
    this.rightNearTime = 0;
    this.useLeftT = 0;
    this.wearFirstT = 0;
    this.stoneWasNear = false;
    this.collectT = 0;
    this.noHandsTime = 0;
  }

  /**
   * Per frame, after the glove is posed.
   * @param {number} dt
   * @param {HeadPose} head
   * @param {boolean} inXR
   */
  update(dt, head, inXR) {
    const { wear } = this;
    this.updateTimers(dt, inXR);
    let text = null;
    if (wear.placed && this.gauntlet.visible) {
      if (wear.state === 'onPedestal') {
        if (this.wearFirstT > 0) text = TEXT.wearFirst;
        else if (this.useLeftT > 0) text = TEXT.useLeft;
        else if (this.slideOn) text = TEXT.slide;
        _p.copy(wear.gloveCenter).y += HINT_ABOVE_GLOVE;
      } else if (wear.state === 'worn' && this.collectT > 0) {
        text = TEXT.collect;
        _p.copy(wear.gloveWrist).y += HINT_COLLECT_ABOVE;
      }
    }
    if (text) {
      this.glovePanel.show(text);
      this.glovePanel.place(_p, head.position);
    } else {
      this.glovePanel.hide();
    }
    this.glovePanel.update(dt);
    this.ghost.setVisible(wear.placed && wear.state === 'onPedestal' && this.slideOn);
    this.ghost.update(dt, this.gauntlet.wristRestPosition);

    // Controllers instead of hands: head-locked, in front and a little low.
    if (inXR && this.noHandsTime >= CONTROLLER_HINT_DELAY) {
      this.headPanel.show(TEXT.controllers);
      _p.set(0, -HEAD_HINT_DROP, -HEAD_HINT_DISTANCE).applyQuaternion(head.quaternion).add(head.position);
      this.headPanel.place(_p, head.position);
    } else {
      this.headPanel.hide();
    }
    this.headPanel.update(dt);
  }

  /** @private */
  updateTimers(dt, inXR) {
    const { wear, hands } = this;
    this.collectT = Math.max(0, this.collectT - dt);
    this.useLeftT = Math.max(0, this.useLeftT - dt);
    this.wearFirstT = Math.max(0, this.wearFirstT - dt);
    this.noHandsTime = inXR && !hands.handInputPresent ? this.noHandsTime + dt : 0;
    if (wear.state !== 'onPedestal') return;
    // The slide hint: off once the left hand is close; back after it has stayed away.
    if (wear.handInRange) {
      this.slideOn = false;
      this.awayTime = 0;
    } else if (!this.slideOn) {
      this.awayTime += dt;
      if (this.awayTime >= HINT_SLIDE_RETURN_TIME) this.slideOn = true;
    }
    // The right hand trying to take the glove.
    const rightNear = inXR && hands.rightWristTracked && hands.rightWrist.distanceTo(wear.gloveCenter) < RIGHT_HAND_HINT_DISTANCE;
    this.rightNearTime = rightNear ? this.rightNearTime + dt : 0;
    if (this.rightNearTime >= RIGHT_HAND_HINT_DELAY) {
      this.useLeftT = RIGHT_HAND_HINT_TIME;
      this.rightNearTime = 0;
    }
    // A stone brought to the glove before it is worn.
    const held = this.stones.heldStone;
    const stoneNear = Boolean(held && held.object.position.distanceTo(wear.gloveCenter) < STONE_WEAR_HINT_DISTANCE);
    if (stoneNear && !this.stoneWasNear) this.wearFirstT = STONE_WEAR_HINT_TIME;
    this.stoneWasNear = stoneNear;
  }

  /** Remove the panels and the ghost hand. */
  dispose() {
    for (const off of this.unsubscribe) off();
    this.glovePanel.dispose();
    this.headPanel.dispose();
    this.ghost.dispose();
  }
}
