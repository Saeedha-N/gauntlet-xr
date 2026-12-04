/**
 * @file The Enter AR button: checks for immersive-ar support, starts the
 * session (hand tracking, 'local-floor' if granted, else 'local') and reports
 * session start and end on the event bus.
 *
 * Events emitted:
 *   'input:gesture'     inside the tap, before any await (audio must start here)
 *   'xr:session-start'  just before the session is handed to three.js
 *   'xr:session-end'    when the session ends
 */

export class XRSessionManager {
  /**
   * @param {object} options
   * @param {import('three').WebGLRenderer} options.renderer
   * @param {HTMLButtonElement} options.button        The Enter AR button.
   * @param {(message: string) => void} options.setStatus
   * @param {import('./EventBus.js').EventBus} options.eventBus
   */
  constructor({ renderer, button, setStatus, eventBus }) {
    this.renderer = renderer;
    this.button = button;
    this.setStatus = setStatus;
    this.eventBus = eventBus;
    /** True when the session got a 'local-floor' reference space (floor at y = 0). */
    this.usingFloor = false;
    this.onClick = () => this.enterAR();
    button.addEventListener('click', this.onClick);
  }

  /**
   * Enable the button if this browser can run immersive-ar; otherwise explain why not.
   * @returns {Promise<void>}
   */
  async checkSupport() {
    if (!window.isSecureContext) {
      this.setStatus('WebXR needs HTTPS (or localhost). Open this page over https://.');
      return;
    }
    if (!('xr' in navigator)) {
      this.setStatus('WebXR is not supported in this browser. Try the Meta Quest Browser or Chrome on Android.');
      return;
    }
    let arSupported = false;
    try {
      arSupported = await navigator.xr.isSessionSupported('immersive-ar');
    } catch (e) {
      console.warn(e);
    }
    if (!arSupported) {
      this.setStatus('WebXR is available, but immersive-ar is not supported on this device/browser.');
      return;
    }
    this.button.disabled = false;
    this.setStatus('Ready. Enter AR, then show your left hand (hand tracking, no controllers).');
  }

  /** @private */
  async enterAR() {
    this.eventBus.emit('input:gesture'); // must happen inside the tap, before any await
    const { button, renderer } = this;
    button.disabled = true;
    try {
      const session = await navigator.xr.requestSession('immersive-ar', {
        optionalFeatures: ['hand-tracking', 'local-floor'],
      });

      // 'local-floor' is optional; fall back to 'local' if it wasn't granted.
      try {
        await session.requestReferenceSpace('local-floor');
        renderer.xr.setReferenceSpaceType('local-floor');
        this.usingFloor = true;
      } catch {
        renderer.xr.setReferenceSpaceType('local');
        this.usingFloor = false;
      }

      session.addEventListener('end', () => {
        this.eventBus.emit('xr:session-end');
        button.disabled = false;
        button.textContent = 'Enter AR';
        this.setStatus('AR session ended.');
      });

      this.eventBus.emit('xr:session-start');
      await renderer.xr.setSession(session);
      button.textContent = 'In AR…';
      this.setStatus('In AR. Show your left hand; pinch the stones with your right.');
    } catch (err) {
      console.error(err);
      button.disabled = false;
      this.setStatus(`Could not start AR: ${err.message || err}`);
    }
  }

  /** Stop listening to the button. */
  dispose() {
    this.button.removeEventListener('click', this.onClick);
  }
}
