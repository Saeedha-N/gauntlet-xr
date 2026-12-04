/**
 * @file The complete surge, when the last stone is in: a long, dense arc
 * crawl in every fitted stone's tint and a second, longer white-out. (The
 * stones' own pulse is in StoneManager, the sound in GauntletSounds.)
 */
import { SURGE_DURATION, SURGE_DENSITY, SURGE_WHITEOUT_HOLD } from '../config/constants.js';
import { ArcCrawl } from './ArcCrawl.js';

/**
 * Start the surge's effects.
 * @param {import('./VfxSystem.js').VfxSystem} vfx
 * @param {import('../gauntlet/Stone.js').Stone[]} stones  The fitted stones.
 */
export function startCompleteSurge(vfx, stones) {
  const now = vfx.deps.clock.now;
  if (stones.length) {
    vfx.addEffect(new ArcCrawl({
      start: now, duration: SURGE_DURATION, sources: stones, tints: stones.map((s) => s.tint), density: SURGE_DENSITY,
    }, vfx.deps));
  }
  vfx.whiteOut.trigger(now, SURGE_WHITEOUT_HOLD);
}
