/**
 * @file The six stones: which glove socket each fits, its tint, its sound
 * pitch and its desktop test key.
 *
 * Stone_X fits Socket_X. The order is the order the stones are created in,
 * which also sets their left-to-right order in the desktop preview row.
 */

/**
 * @typedef {object} StoneDef
 * @property {string} name          Mesh name in gauntlet.glb.
 * @property {string} socketName    Empty in gauntlet.glb the stone seats into.
 * @property {string} tint          sRGB hex colour of the stone's effects.
 * @property {number} playbackRate  Per-stone pitch for the boom, crackle and hum (1 = as recorded).
 * @property {string} desktopKey    Key that fits this stone in the desktop test.
 */

/** @type {ReadonlyArray<Readonly<StoneDef>>} */
export const STONE_DEFS = Object.freeze([
  { name: 'Stone_Power', socketName: 'Socket_Power', tint: '#8A3BFF', playbackRate: 0.85, desktopKey: '6' }, // the model's violet
  { name: 'Stone_Space', socketName: 'Socket_Space', tint: '#3A7BFF', playbackRate: 1.05, desktopKey: '1' },
  { name: 'Stone_Reality', socketName: 'Socket_Reality', tint: '#FF2A2A', playbackRate: 0.95, desktopKey: '2' },
  { name: 'Stone_Soul', socketName: 'Socket_Soul', tint: '#FF7A1A', playbackRate: 1.0, desktopKey: '3' },
  { name: 'Stone_Time', socketName: 'Socket_Time', tint: '#2BFF6A', playbackRate: 1.1, desktopKey: '4' },
  { name: 'Stone_Mind', socketName: 'Socket_Mind', tint: '#FFD21A', playbackRate: 0.9, desktopKey: '5' },
].map((def) => Object.freeze(def)));

/** Desktop test key that resets every stone. */
export const DESKTOP_RESET_KEY = '0';

/** Desktop test key that puts the glove on (from its pedestal) or takes it back to the pedestal. */
export const DESKTOP_WEAR_KEY = 'w';
