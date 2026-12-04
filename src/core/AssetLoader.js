/**
 * @file Preloads the glove model, the VFX textures and the sounds, with a
 * loading count in the status line. A texture that fails gets the procedural
 * fallback dot; a sound that fails is left null so it is synthesized. Both
 * are logged.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AUDIO_DECODE_SAMPLE_RATE } from '../config/constants.js';
import { MODEL_URL, VFX_TEXTURE_NAMES, AUDIO_NAMES, textureUrl, soundUrl } from '../config/assets.js';
import { getFallbackTexture } from '../vfx/FallbackTextures.js';
import { DEBUG } from '../utils/debug.js';

/**
 * @typedef {object} LoadLogEntry
 * @property {'texture'|'sound'} kind
 * @property {string} name
 * @property {'file'|'fallback'} source
 */

export class AssetLoader {
  /**
   * @param {object} options
   * @param {(message: string) => void} options.setStatus Shows loading progress to the user.
   */
  constructor({ setStatus }) {
    this.setStatus = setStatus;
    /** @type {Record<string, THREE.Texture>} Texture by name; filled by load(). */
    this.textures = {};
    /** @type {Record<string, AudioBuffer|null>} Decoded sound by name, or null to synthesize it. */
    this.audioBuffers = {};
    /** @type {LoadLogEntry[]} */
    this.loadLog = [];
    this.textureLoader = new THREE.TextureLoader();
    // Decoding needs no user gesture in an OfflineAudioContext; the decoded
    // buffers play in the AudioContext created later in the Enter AR tap.
    const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    this.decodeCtx = OfflineCtx ? new OfflineCtx(1, 1, AUDIO_DECODE_SAMPLE_RATE) : null;
  }

  /**
   * Load everything in parallel. Resolves once all of it is in (or replaced by
   * a fallback); rejects only if the model fails.
   * @param {object} options
   * @param {(model: THREE.Group) => void} options.onModel Called as soon as the model is in, before the rest finishes.
   * @returns {Promise<void>}
   */
  async load({ onModel }) {
    const total = 1 + VFX_TEXTURE_NAMES.length + AUDIO_NAMES.length;
    let done = 0;
    const tick = () => this.setStatus(`Loading assets… ${++done}/${total}`);
    this.setStatus(`Loading assets… 0/${total}`);
    await Promise.all([
      this.loadModel(onModel).then(tick),
      ...VFX_TEXTURE_NAMES.map((n) => this.loadTexture(n).then(tick)),
      ...AUDIO_NAMES.map((n) => this.loadSound(n).then(tick)),
    ]);
  }

  /** @private */
  async loadModel(onModel) {
    const gltf = await new GLTFLoader().loadAsync(MODEL_URL);
    onModel(gltf.scene);
  }

  /** @private */
  async loadTexture(name) {
    try {
      this.textures[name] = await this.textureLoader.loadAsync(textureUrl(name));
      this.log('texture', name, true);
    } catch (err) {
      this.textures[name] = getFallbackTexture();
      this.log('texture', name, false, err);
    }
  }

  /** @private */
  async loadSound(name) {
    try {
      if (!this.decodeCtx) throw new Error('Web Audio is not available');
      const res = await fetch(soundUrl(name));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      this.audioBuffers[name] = await this.decodeCtx.decodeAudioData(await res.arrayBuffer());
      this.log('sound', name, true);
    } catch (err) {
      this.audioBuffers[name] = null;
      this.log('sound', name, false, err);
    }
  }

  /** @private */
  log(kind, name, fromFile, err) {
    this.loadLog.push({ kind, name, source: fromFile ? 'file' : 'fallback' });
    if (!fromFile) {
      const why = (err && (err.message || err.type)) || String(err);
      console.warn(`[assets] ${kind} "${name}" failed to load (${why}); using the fallback.`);
    }
  }

  /** Log where each asset came from (DEBUG), and always warn about fallbacks. */
  logSummary() {
    const fallbacks = this.loadLog.filter((e) => e.source === 'fallback').map((e) => e.name);
    if (DEBUG) {
      console.log('[assets] load sources:');
      console.table(this.loadLog);
      for (const e of this.loadLog) console.log(`[assets] ${e.kind} ${e.name}: ${e.source}`);
    }
    if (fallbacks.length) console.warn(`[assets] using fallbacks for: ${fallbacks.join(', ')}`);
  }
}
