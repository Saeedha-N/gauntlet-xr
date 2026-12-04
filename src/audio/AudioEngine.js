/**
 * @file The Web Audio plumbing: the AudioContext (created and resumed on the
 * first user gesture), the master gain and its duck, HRTF panners that follow
 * objects in the scene, the listener on the camera, and playLayer(), which
 * plays a loaded sound or its synthesized fallback.
 *
 * Events handled: 'input:gesture' (create/resume the context).
 */
import * as THREE from 'three';
import { MASTER_GAIN, PANNER_REF_DISTANCE, PANNER_ROLLOFF, DUCK_GAIN } from '../config/constants.js';
import { createSynthFallbacks } from './SynthFallbacks.js';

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

function safeStop(source, t) {
  try {
    source.stop(t);
  } catch {
    // already stopped
  }
}

/**
 * @typedef {object} Emitter  A panner that follows an object.
 * @property {PannerNode} panner
 * @property {THREE.Object3D} target  Its world position is the sound's position.
 * @property {number} until           AudioContext time after which it is disconnected.
 */

/**
 * @typedef {object} Layer  A playing sound.
 * @property {GainNode} out                   Its level.
 * @property {(fade: number) => void} stop    Fade out over `fade` seconds, then stop.
 */

export class AudioEngine {
  /**
   * @param {object} options
   * @param {Record<string, AudioBuffer|null>} options.buffers  Decoded sounds by name (null → synthesize).
   * @param {THREE.Camera} options.camera   The listener follows it (three keeps it on the head pose in XR).
   * @param {import('../core/EventBus.js').EventBus} options.eventBus
   */
  constructor({ buffers, camera, eventBus }) {
    this.buffers = buffers;
    this.camera = camera;
    /** @type {AudioContext|null} Null until the first user gesture. */
    this.ctx = null;
    /** @type {GainNode|null} */
    this.master = null;
    /** @type {AudioBuffer|null} 2 s of white noise for the synth fallbacks. */
    this.noiseBuffer = null;
    /** @type {Emitter[]} */
    this.emitters = [];
    this.synths = createSynthFallbacks(this);
    this.offGesture = eventBus.on('input:gesture', () => this.ensure());
  }

  /** Create the AudioContext if needed and resume it. Call inside a user gesture. */
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) {
        console.warn('Web Audio is not available: no sound.');
        return;
      }
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = MASTER_GAIN;
      this.master.connect(this.ctx.destination);
      this.noiseBuffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const d = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch((err) => console.warn('AudioContext resume failed:', err));
  }

  /**
   * A new HRTF panner into the master gain, following `target`.
   * @param {THREE.Object3D} target
   * @param {number} lifetime  Seconds until it is disconnected (Infinity until `until` is changed).
   * @returns {Emitter}
   */
  createEmitter(target, lifetime) {
    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = PANNER_REF_DISTANCE;
    panner.rolloffFactor = PANNER_ROLLOFF;
    panner.connect(this.master);
    const e = { panner, target, until: this.ctx.currentTime + lifetime };
    this.placeEmitter(e);
    this.emitters.push(e);
    return e;
  }

  /** @private */
  placeEmitter(e) {
    _ap.setFromMatrixPosition(e.target.matrixWorld);
    const p = e.panner;
    setXYZ(_ap.x, _ap.y, _ap.z, p.positionX, p.positionY, p.positionZ, (x, y, z) => p.setPosition(x, y, z));
  }

  /**
   * One sound layer: the decoded file if it loaded, else its synthesized fallback.
   * @param {string} name        A name from AUDIO_NAMES.
   * @param {AudioNode} dest     Where it plays into (a panner or gain).
   * @param {object} [options]
   * @param {number} [options.when]     AudioContext start time (default: now).
   * @param {number} [options.gain]     Level, linear.
   * @param {number} [options.rate]     Playback rate (pitch).
   * @param {boolean} [options.loop]
   * @param {number} [options.fadeOut]  If > 0, fade to silence over this many seconds from `when`, then stop.
   * @returns {Layer}
   */
  playLayer(name, dest, { when = this.ctx.currentTime, gain = 1, rate = 1, loop = false, fadeOut = 0 } = {}) {
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.value = gain;
    out.connect(dest);
    let sources;
    const buffer = this.buffers[name];
    if (buffer) {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = rate;
      src.loop = loop;
      src.connect(out);
      src.start(when);
      sources = [src];
    } else {
      sources = this.synths[name](when, rate, out, loop);
    }
    if (fadeOut > 0) {
      out.gain.setValueAtTime(gain, when);
      out.gain.linearRampToValueAtTime(0, when + fadeOut);
      for (const s of sources) safeStop(s, when + fadeOut + 0.05);
    }
    return {
      out,
      stop(fade) {
        const t = ctx.currentTime;
        out.gain.cancelScheduledValues(t);
        out.gain.setValueAtTime(out.gain.value, t);
        out.gain.linearRampToValueAtTime(0, t + fade);
        for (const s of sources) safeStop(s, t + fade + 0.02);
      },
    };
  }

  /**
   * The "suck-in": ramp the master gain down to DUCK_GAIN from `start` to
   * `end`, then jump back to full level at `end`.
   * @param {number} start AudioContext time.
   * @param {number} end   AudioContext time.
   */
  duck(start, end) {
    const g = this.master.gain;
    g.cancelScheduledValues(start);
    g.setValueAtTime(MASTER_GAIN, start);
    g.linearRampToValueAtTime(DUCK_GAIN, end);
    g.setValueAtTime(MASTER_GAIN, end);
  }

  /** Cancel any duck and put the master gain back to full level. */
  resetMaster() {
    this.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.master.gain.setValueAtTime(MASTER_GAIN, this.ctx.currentTime);
  }

  /** Put the listener on the camera's current pose. */
  updateListener() {
    this.camera.matrixWorld.decompose(_ap, _aq, _as); // in XR, three keeps this camera on the head pose
    _af.set(0, 0, -1).applyQuaternion(_aq);
    _au.set(0, 1, 0).applyQuaternion(_aq);
    const L = this.ctx.listener;
    setXYZ(_ap.x, _ap.y, _ap.z, L.positionX, L.positionY, L.positionZ, (x, y, z) => L.setPosition(x, y, z));
    if (L.forwardX) {
      L.forwardX.value = _af.x; L.forwardY.value = _af.y; L.forwardZ.value = _af.z;
      L.upX.value = _au.x; L.upY.value = _au.y; L.upZ.value = _au.z;
    } else {
      L.setOrientation(_af.x, _af.y, _af.z, _au.x, _au.y, _au.z);
    }
  }

  /** Move every panner to its target; disconnect the expired ones. */
  updateEmitters() {
    const t = this.ctx.currentTime;
    for (let i = this.emitters.length - 1; i >= 0; i--) {
      const e = this.emitters[i];
      if (t > e.until) {
        e.panner.disconnect();
        this.emitters.splice(i, 1);
      } else {
        this.placeEmitter(e);
      }
    }
  }

  /** Close the AudioContext. */
  dispose() {
    this.offGesture();
    for (const e of this.emitters) e.panner.disconnect();
    this.emitters.length = 0;
    if (this.ctx) this.ctx.close();
    this.ctx = null;
  }
}
