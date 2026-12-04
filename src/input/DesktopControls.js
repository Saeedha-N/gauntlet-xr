/**
 * @file Keyboard test controls for the desktop preview: the number keys in
 * config/stones.js fit their stone (seat animation, then the burst), and the
 * reset key returns every stone to its scattered position.
 *
 * Events emitted: 'input:gesture', 'app:reset-request', 'stone:fit-request' { name }.
 */
import { STONE_DEFS, DESKTOP_RESET_KEY } from '../config/stones.js';

export class DesktopControls {
  /**
   * @param {object} options
   * @param {import('../core/EventBus.js').EventBus} options.eventBus
   * @param {() => boolean} options.isReady  Keys are ignored until this returns true.
   */
  constructor({ eventBus, isReady }) {
    this.eventBus = eventBus;
    this.isReady = isReady;
    this.onKeyDown = (e) => this.handleKey(e);
    window.addEventListener('keydown', this.onKeyDown);
  }

  /** @private */
  handleKey(e) {
    if (e.repeat || !this.isReady()) return;
    this.eventBus.emit('input:gesture'); // a key press may start audio
    if (e.key === DESKTOP_RESET_KEY) {
      this.eventBus.emit('app:reset-request');
      return;
    }
    const def = STONE_DEFS.find((d) => d.desktopKey === e.key);
    if (def) this.eventBus.emit('stone:fit-request', { name: def.name });
  }

  /** Stop listening to the keyboard. */
  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
  }
}
