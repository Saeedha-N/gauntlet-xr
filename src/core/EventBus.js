/**
 * @file A tiny synchronous publish/subscribe bus, so systems can react to each
 * other (a stone fitted, the gauntlet complete, a session started) without
 * holding references to one another. See docs/ARCHITECTURE.md for the events.
 */

export class EventBus {
  constructor() {
    /** @type {Map<string, Set<Function>>} */
    this.listeners = new Map();
  }

  /**
   * Subscribe to an event.
   * @param {string} type                      Event name, e.g. 'stone:fitted'.
   * @param {(payload: any) => void} listener  Called synchronously by emit().
   * @returns {() => void} Call to unsubscribe.
   */
  on(type, listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(listener);
    return () => this.off(type, listener);
  }

  /**
   * Unsubscribe a listener added with on().
   * @param {string} type
   * @param {Function} listener
   */
  off(type, listener) {
    this.listeners.get(type)?.delete(listener);
  }

  /**
   * Call every listener of `type`, in subscription order, before returning.
   * @param {string} type
   * @param {any} [payload]
   */
  emit(type, payload) {
    const set = this.listeners.get(type);
    if (!set) return;
    for (const listener of [...set]) listener(payload);
  }

  /** Drop every listener. */
  dispose() {
    this.listeners.clear();
  }
}
