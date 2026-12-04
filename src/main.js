/**
 * @file Entry point: create the app on the page's canvas container, Enter AR
 * button and status line, and start it. See docs/ARCHITECTURE.md.
 */
import { App } from './core/App.js';

const app = new App({
  container: document.body,
  button: document.getElementById('enter-ar'),
  statusEl: document.getElementById('status'),
});
app.start();
