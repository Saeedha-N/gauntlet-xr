/**
 * @file Owns every visual effect: the sprite pool, arc lines, sparks, burst
 * light, white-out and the list of running effects (fit bursts, lightning
 * blasts, arc crawls).
 * Plays the fit burst on 'stone:fitted', the complete surge on
 * 'gauntlet:complete' and the equip burst (at the cuff, WEAR_CLOSE_TIME later)
 * on 'gauntlet:equip-start'.
 *
 * Per frame: beginFrame() → (stones and effects push sprites) → update(dt) → endFrame().
 * No post-processing: bloom is faked with additive glow sprites.
 */
import {
  BURST_START, WHITEOUT_HOLD, CRAWL_START, CRAWL_END, ARC_FIT_BOOST,
} from '../config/constants.js';
import { debugLog } from '../utils/debug.js';
import { ArcLines } from './ArcLines.js';
import { SparkParticles } from './SparkParticles.js';
import { BurstLight } from './BurstLight.js';
import { WhiteOut } from './WhiteOut.js';
import { FitBurst } from './FitBurst.js';
import { LightningBlast } from './LightningBlast.js';
import { ArcCrawl } from './ArcCrawl.js';
import { EquipBurst } from './EquipBurst.js';
import { startCompleteSurge } from './CompleteSurge.js';

export class VfxSystem {
  /**
   * @param {object} options
   * @param {import('three').Scene} options.scene
   * @param {{ now: number, dt: number }} options.clock  Render loop clock, seconds.
   * @param {import('../gauntlet/Gauntlet.js').Gauntlet} options.gauntlet
   * @param {import('./SpritePool.js').SpritePool} options.sprites
   * @param {import('../core/EventBus.js').EventBus} options.eventBus
   */
  constructor({ scene, clock, gauntlet, sprites, eventBus }) {
    this.lines = new ArcLines(scene);
    this.whiteOut = new WhiteOut(scene, clock);
    this.light = new BurstLight(scene);
    this.sparks = new SparkParticles(sprites);
    this.sprites = sprites;
    /** @type {import('./FitBurst.js').VfxDeps} */
    this.deps = { clock, gauntlet, sprites, lines: this.lines, sparks: this.sparks, light: this.light };
    /** Running effects; each update() returns false once finished. */
    this.effects = [];
    this.unsubscribe = [
      eventBus.on('stone:fitted', ({ stone }) => this.playFitBurst(stone)),
      eventBus.on('gauntlet:complete', ({ stones }) => this.playCompleteSurge(stones)),
      eventBus.on('gauntlet:equip-start', () => this.addEffect(new EquipBurst(this.deps))),
    ];
  }

  /**
   * Create the sprite batches once the textures are loaded.
   * @param {Record<string, import('three').Texture>} textures
   */
  init(textures) {
    this.sprites.init(textures);
  }

  /**
   * Add a running effect.
   * @param {{ update(dt: number): boolean }} effect
   */
  addEffect(effect) {
    this.effects.push(effect);
  }

  /**
   * The full fit burst at a stone's socket: flare, rays, halo, shockwave,
   * sparks and the lightning blast, with the white-out, from BURST_START; then
   * the arc crawl at CRAWL_START, extra bright at first.
   * @param {import('../gauntlet/Stone.js').Stone} stone  A stone that has just been seated.
   */
  playFitBurst(stone) {
    if (!stone.socket) return;
    const now = this.deps.clock.now;
    debugLog(`[fit] ${stone.name} seated: burst`);
    this.addEffect(new FitBurst(stone, this.deps));
    this.addEffect(new LightningBlast(stone, this.deps));
    this.addEffect(new ArcCrawl({
      start: now + CRAWL_START, duration: CRAWL_END - CRAWL_START, sources: [stone], tints: [stone.tint], density: 1,
      boost: ARC_FIT_BOOST,
    }, this.deps));
    this.whiteOut.trigger(now + BURST_START, WHITEOUT_HOLD);
  }

  /**
   * The complete surge over the glove and forearm.
   * @param {import('../gauntlet/Stone.js').Stone[]} stones  The fitted stones.
   */
  playCompleteSurge(stones) {
    startCompleteSurge(this, stones);
  }

  /** Start a frame: empty the sprite batches, line strips and light. */
  beginFrame() {
    this.sprites.beginFrame();
    this.lines.beginFrame();
    this.light.beginFrame();
  }

  /**
   * Run every effect and the sparks.
   * @param {number} dt Seconds since the last frame.
   */
  update(dt) {
    const effects = this.effects;
    for (let i = effects.length - 1; i >= 0; i--) {
      if (!effects[i].update(dt)) effects.splice(i, 1);
    }
    this.sparks.update(dt);
  }

  /** Finish the frame: apply the light and white-out, upload sprites and lines. */
  endFrame() {
    this.light.endFrame();
    this.whiteOut.update();
    this.sprites.endFrame();
    this.lines.endFrame();
  }

  /** Stop every effect, flash and spark at once (reset, session start/end). */
  stopAll() {
    this.effects.length = 0;
    this.whiteOut.clear();
    this.sparks.clear();
  }

  /** Free every effect resource. */
  dispose() {
    for (const off of this.unsubscribe) off();
    this.stopAll();
    this.sprites.dispose();
    this.lines.dispose();
    this.whiteOut.dispose();
    this.light.dispose();
  }
}
