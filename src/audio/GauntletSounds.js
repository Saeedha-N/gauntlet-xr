/**
 * @file The gauntlet's sound timelines:
 *   - charge: loops while a held stone is near its socket, louder as it gets closer;
 *   - fit ('stone:fitted'): click, a short master duck, then boom, crackle and
 *     a one-shot hum, pitched per stone, at the socket;
 *   - surge ('gauntlet:complete'): the surge sound, then a hum loop at the
 *     glove that fades while the left hand isn't tracked.
 */
import {
  CHARGE_GAIN_MAX, CHARGE_LOOP, CHARGE_FADE, CHARGE_GAIN_SMOOTHING, CLICK_GAIN, DUCK_TIME, BOOM_GAIN,
  CRACKLE_GAIN, HUM_HIT_GAIN, HUM_HIT_FADE, FIT_SOUND_TAIL, SURGE_GAIN, HUM_LOOP_GAIN, HUM_LOOP_FADE_IN,
  HUM_LOOP_STOP_FADE, HUM_WEAR_SMOOTHING, SYNTH_SURGE_TIME,
} from '../config/constants.js';

export class GauntletSounds {
  /**
   * @param {object} options
   * @param {import('./AudioEngine.js').AudioEngine} options.engine
   * @param {import('../gauntlet/StoneManager.js').StoneManager} options.stones  Read for the held stone's charge.
   * @param {import('../gauntlet/Gauntlet.js').Gauntlet} options.gauntlet       The hum follows it.
   * @param {import('../core/EventBus.js').EventBus} options.eventBus
   */
  constructor({ engine, stones, gauntlet, eventBus }) {
    this.engine = engine;
    this.stones = stones;
    this.gauntlet = gauntlet;
    this.chargeVoice = null; // { stone, emitter, layer } while a held stone is in range
    this.humVoice = null;    // { layer, gate, emitter, worn } after the complete surge
    this.unsubscribe = [
      eventBus.on('stone:fitted', ({ stone }) => this.playFit(stone)),
      eventBus.on('gauntlet:complete', () => this.playSurge()),
    ];
  }

  /**
   * Per frame: listener, charge level, hum gate and panner positions.
   * Does nothing until the AudioContext exists.
   * @param {number} dt Seconds since the last frame (unused).
   */
  update(dt) {
    const { engine, gauntlet } = this;
    if (!engine.ctx) return;
    engine.updateListener();
    this.updateCharge();
    const hum = this.humVoice;
    if (hum && hum.worn !== gauntlet.visible) {
      // "For as long as the glove is worn": fade while the left hand is lost.
      hum.worn = gauntlet.visible;
      hum.gate.gain.setTargetAtTime(gauntlet.visible ? 1 : 0, engine.ctx.currentTime, HUM_WEAR_SMOOTHING);
    }
    engine.updateEmitters();
  }

  /** @private */
  updateCharge() {
    const { engine } = this;
    const held = this.stones.heldStone;
    const target = held && held.inRange ? held : null;
    if (this.chargeVoice && this.chargeVoice.stone !== target) this.stopCharge();
    if (!target) return;
    if (!this.chargeVoice) {
      const emitter = engine.createEmitter(target.socket, Infinity);
      this.chargeVoice = { stone: target, emitter, layer: engine.playLayer('charge', emitter.panner, { gain: 0, loop: CHARGE_LOOP }) };
    }
    this.chargeVoice.layer.out.gain.setTargetAtTime(CHARGE_GAIN_MAX * target.charge, engine.ctx.currentTime, CHARGE_GAIN_SMOOTHING);
  }

  /** @private */
  stopCharge() {
    if (!this.chargeVoice) return;
    this.chargeVoice.layer.stop(CHARGE_FADE);
    this.chargeVoice.emitter.until = this.engine.ctx.currentTime + CHARGE_FADE + 0.1;
    this.chargeVoice = null;
  }

  /**
   * The fit timeline at the stone's socket.
   * @param {import('../gauntlet/Stone.js').Stone} s  The stone just seated.
   */
  playFit(s) {
    const { engine } = this;
    if (!engine.ctx) return;
    this.stopCharge();
    const t0 = engine.ctx.currentTime;
    const hit = t0 + DUCK_TIME;
    const rate = s.playbackRate;
    const panner = engine.createEmitter(s.socket, FIT_SOUND_TAIL).panner;
    engine.playLayer('stone_click', panner, { when: t0, gain: CLICK_GAIN });
    // The "suck-in": duck everything for 60 ms, then the hit lands at full level.
    engine.duck(t0, hit);
    engine.playLayer('impact_boom', panner, { when: hit, gain: BOOM_GAIN, rate });
    engine.playLayer('crackle', panner, { when: hit, gain: CRACKLE_GAIN, rate });
    engine.playLayer('hum_loop', panner, { when: hit, gain: HUM_HIT_GAIN, rate, fadeOut: HUM_HIT_FADE });
  }

  /** The complete surge, then the hum loop at the glove. */
  playSurge() {
    const { engine, gauntlet } = this;
    if (!engine.ctx) return;
    const t0 = engine.ctx.currentTime;
    const buffer = engine.buffers.complete_surge;
    const surgeLength = buffer ? buffer.duration : SYNTH_SURGE_TIME;
    engine.playLayer('complete_surge', engine.createEmitter(gauntlet.model, surgeLength + 0.5).panner, { when: t0, gain: SURGE_GAIN });
    // Then the hum loops at the glove, fading in under the end of the surge.
    this.stopHum();
    const start = t0 + Math.max(0, surgeLength - HUM_LOOP_FADE_IN);
    const emitter = engine.createEmitter(gauntlet.model, Infinity);
    const gate = engine.ctx.createGain();
    gate.gain.value = gauntlet.visible ? 1 : 0;
    gate.connect(emitter.panner);
    const layer = engine.playLayer('hum_loop', gate, { when: start, gain: 0, loop: true });
    layer.out.gain.setValueAtTime(0, start);
    layer.out.gain.linearRampToValueAtTime(HUM_LOOP_GAIN, start + HUM_LOOP_FADE_IN);
    this.humVoice = { layer, gate, emitter, worn: gauntlet.visible };
  }

  /** @private */
  stopHum() {
    if (!this.humVoice) return;
    this.humVoice.layer.stop(HUM_LOOP_STOP_FADE);
    this.humVoice.emitter.until = this.engine.ctx.currentTime + HUM_LOOP_STOP_FADE + 0.1;
    this.humVoice = null;
  }

  /** Stop the charge and the hum and undo any duck (reset, session start/end). */
  stopAll() {
    if (!this.engine.ctx) return;
    this.stopCharge();
    this.stopHum();
    this.engine.resetMaster();
  }

  /** Stop listening for fits and the surge. */
  dispose() {
    for (const off of this.unsubscribe) off();
  }
}
