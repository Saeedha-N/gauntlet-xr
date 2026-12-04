# Architecture

Gauntlet XR is a WebXR (immersive-ar) page.
- The armored glove follows your **left** wrist.
- Six stones sit around the room. You **pinch** them with your right hand and carry them to their sockets.
- When a stone gets close it shrinks, charges and snaps into place, with a fit burst (light, arcs, sparks, sound).
- When all six are seated, the whole glove surges.

There is no build step:
- Every file is a native ES module, loaded with a relative import.
- three.js 0.170 comes from the CDN through the importmap in `index.html`.
- All asset URLs are relative, so the site runs the same from a local server or from GitHub Pages under `/<repo-name>/`.

## Folders

```
index.html            page, importmap, Enter AR button, status line
src/
  main.js             bootstrap: new App(...).start()
  config/             every tunable number, the stone table, asset names
  core/               App (owns everything), XR session, asset loading, event bus
  input/              hand joints, pinch detection, desktop keys
  gauntlet/           the glove, its surface, the stones and their state machine
  vfx/                instanced sprites, arcs, sparks, light, white-out, effects
  audio/              Web Audio engine, synth fallbacks, game sounds
  utils/              small math helpers, DEBUG flag, FPS readout
assets/               gauntlet.glb, VFX sprite PNGs, MP3s
docs/                 this file
```

## Modules

### config/

| File | Contents |
|---|---|
| `constants.js` | Every tunable number, as `UPPER_SNAKE_CASE` exports grouped by system (hand input, stones, desktop row, fit burst, arc crawl, surge, audio, synth, debug, VFX renderer). Change behaviour here. |
| `stones.js` | `STONE_DEFS`, one row per stone: mesh name, socket name, tint, fit-sound playback rate, desktop key. Also `DESKTOP_RESET_KEY`. |
| `assets.js` | `MODEL_URL`, the VFX texture and audio names, and `textureUrl()` / `soundUrl()`, all relative. |

### core/

| File | Responsibility |
|---|---|
| `App.js` | Creates the renderer, scene, camera, lights and environment map, then builds every system and passes each one its dependencies. Runs the frame loop (`tick`) and the reset logic. It is the only place that knows about all the systems. |
| `XRSessionManager.js` | Checks immersive-ar support and starts and ends the session from the Enter AR button. Picks a `local-floor` or `local` reference space. Emits the `xr:*` events. |
| `AssetLoader.js` | Loads the GLB, every sprite texture and every MP3, and updates the status line as it goes. A missing texture falls back to a generated dot, and a missing sound to a synthesized one. Records a load log (`logSummary()`, shown in DEBUG). |
| `EventBus.js` | Tiny synchronous pub/sub: `on` returns an unsubscribe function; `emit` and `dispose`. |

### input/

| File | Responsibility |
|---|---|
| `HandTracker.js` | Each XR frame, reads the left wrist pose and the right thumb and index tips from the hand joints. |
| `PinchDetector.js` | Thumb–index distance with hysteresis (start and end thresholds). Returns `'start'` or `'end'` on a transition, and exposes the pinch midpoint. |
| `DesktopControls.js` | Keys `1`–`6` fit a stone (see `STONE_DEFS[].desktopKey`); `0` resets. Desktop only, so the effects can be checked without a headset. |

### gauntlet/

| File | Responsibility |
|---|---|
| `Gauntlet.js` | The glove anchor. Applies the wrist-joint correction in XR, or the slow spinning preview on desktop. Provides socket lookup, forearm point and direction, and the glove surface. |
| `GloveSurface.js` | Points and normals sampled once from the body mesh. The effects use them to crawl arcs across the metal. |
| `Stone.js` | One stone: home pose, socket, display scale, charge, and the seat animation (`startSeat`, `updateSeat`, `seat`). |
| `StoneManager.js` | All the stones: placing them in the room (XR) or in the desktop row, grab and hover, the held-stone fit logic (shrink, charge, snap), seating, and the delayed complete surge. Emits the `stone:*` and `gauntlet:complete` events. |

### vfx/

| File | Responsibility |
|---|---|
| `VfxSystem.js` | Owns the shared renderers below and the list of running effects. Starts the effects from events. |
| `SpritePool.js` | One instanced, additive billboard batch per texture (one draw call each), refilled every frame. Also handles axis-stretched sprites (streaks) and the crawl sprites. |
| `ArcLines.js` | The lightning ribbons: each arc segment is an eye-facing quad with a white-hot core, a tinted glow and round ends, all in one mesh (one draw call) refilled every frame. (WebGL lines are always 1 px wide, too thin in a headset.) |
| `SparkParticles.js` | Pooled spark particles with gravity and drag. |
| `BurstLight.js` | One shared `PointLight`. It is added at start so no shader recompiles mid-session; each effect offers an intensity and the strongest wins. |
| `WhiteOut.js` | A full-view flash quad in clip space. |
| `FallbackTextures.js` | The generated dot texture used when a sprite PNG fails to load. |
| `FitBurst.js` | The burst when a stone seats: white-out, core flare, lens streak, rays, halo, shockwave and sparks. |
| `LightningBlast.js` | The fit's mini explosion: thick jagged bolts that shoot out of the socket, fork, crackle and die away in about half a second. |
| `ArcCrawl.js` | Arcs crawling over the glove surface from a socket, used after a fit (extra bright at first) and, denser, in the surge. |
| `CompleteSurge.js` | Starts the all-stones surge: a dense arc crawl plus a long white-out. |

### audio/

| File | Responsibility |
|---|---|
| `AudioEngine.js` | The AudioContext, started on the first user gesture. Master gain and duck, HRTF panners that follow scene objects, `playLayer()`. |
| `SynthFallbacks.js` | Synthesized stand-ins for any MP3 that failed to load. |
| `GauntletSounds.js` | The game's sounds: the charge loop while a stone is in range, the fit (a click, a 60 ms duck, then boom, crackle and a hum tail), and the surge followed by the glove hum, which fades while the left hand is lost. |

### utils/

| File | Responsibility |
|---|---|
| `math.js` | `clamp01`, `fadeOut`, `easeOut`, `pick`, `randInt`, `shuffled`. |
| `debug.js` | `DEBUG` (on with `?debug`), `debugLog()`, and `FpsReadout`, the head-locked FPS label shown in DEBUG only. |

## Conventions

- One class, or one group of related functions, per file, with a header comment and JSDoc on the exports.
- Classes and their files use PascalCase; constants use `UPPER_SNAKE_CASE` and live in `src/config/`.
- No hidden globals: each system receives what it needs (`scene`, `eventBus`, `clock`, other systems) through its constructor.
- Systems expose `update(dt, …)` and `dispose()`.
- The shared clock is a plain object, `{ now, dt }`, in seconds. App updates it once per frame and the systems read it.

## Startup

0. `index.html` preloads `assets/models/gauntlet.glb` (`<link rel="preload">`), so the largest download starts with the page instead of after the app has started up; `GLTFLoader` then reuses it. Keep its `href` in step with `MODEL_URL`.
1. `main.js` creates `App` and calls `start()`.
2. `App.start()` starts the animation loop, which renders the preview while loading.
3. `AssetLoader.load()` loads everything. The glove model is attached as soon as it arrives.
4. When the assets are ready:
   - the VFX batches are created from the textures;
   - the glove surface is sampled;
   - the FPS readout is created (DEBUG only);
   - the stones are placed in the desktop row.
5. `renderer.compile()` pre-warms every shader, and the Enter AR button is enabled if immersive-ar is supported.

## Per-frame update order (`App.tick`)

```
clock.now / clock.dt (dt clamped to 0.1 s)
if XR frame:
    HandTracker.update            wrist pose, right thumb/index tips
    Gauntlet.setWristPose         glove follows left wrist (hidden if not tracked)
    StoneManager.placeInRoom      once, the first frame a pose is available
    right hand: PinchDetector.update → StoneManager.updateGrab
else:
    Gauntlet.updatePreview        desktop spin
Gauntlet.updateMatrixWorld        effects need this frame's socket positions
if assets ready:
    VfxSystem.beginFrame          clear sprites, lines, light
    StoneManager.update           held stone, surge timer, stone scale/glow/sprites
    VfxSystem.update              run effects, then sparks
    VfxSystem.endFrame            light, white-out, upload sprites and lines
    GauntletSounds.update         listener, charge, hum, emitter positions
    FpsReadout.update             DEBUG only
renderer.render
```

Events fire synchronously. A fit that completes inside `StoneManager.update` therefore starts its burst in the same frame, before `VfxSystem.update` runs.

## Events

| Event | Payload | Emitted by | Handled by |
|---|---|---|---|
| `input:gesture` | – | `XRSessionManager` (Enter AR tap), `DesktopControls` (key) | `AudioEngine`: create or resume the AudioContext |
| `xr:session-start` | – | `XRSessionManager` | `App`: reset everything and hide the stones until the room placement |
| `xr:session-end` | – | `XRSessionManager` | `App`: reset, clear the pinch, put the stones back in the desktop row |
| `app:reset-request` | – | `DesktopControls` (key `0`) | `App`: reset everything |
| `stone:fit-request` | `{ name }` | `DesktopControls` (keys `1`–`6`) | `StoneManager`: start seating that stone |
| `stone:grabbed` | `{ stone }` | `StoneManager` | (none) |
| `stone:released` | `{ stone }` | `StoneManager` | (none) |
| `stone:fitted` | `{ stone }` | `StoneManager` | `VfxSystem` (fit burst, lightning blast, arc crawl, white-out), `GauntletSounds` (fit sound) |
| `gauntlet:complete` | `{ stones }` | `StoneManager`, `COMPLETE_SURGE_DELAY` after the sixth fit | `VfxSystem` (complete surge), `GauntletSounds` (surge sound, then the glove hum) |

The charge sound is not event-driven. `GauntletSounds.update` reads the held stone's `charge` every frame.

## Data flow

```
 XR frame ──► HandTracker ──► left wrist ──────────────► Gauntlet (anchor, sockets, surface)
                    │                                        ▲
                    └─► right tips ─► PinchDetector          │ socket / surface positions
                                            │                │
 keys 1–6 ─► DesktopControls ─┐             ▼                │
                              └─ stone:fit-request ─► StoneManager ◄─┘
                                                        │  grab, shrink, charge, snap, seat
                                                        │
                                   stone:fitted / gauntlet:complete (EventBus)
                                           ┌────────────┴────────────┐
                                           ▼                         ▼
                                       VfxSystem               GauntletSounds
                 FitBurst · LightningBlast · ArcCrawl          fit · surge · hum
                 CompleteSurge · SpritePool · ArcLines         (charge: polled from
                 Sparks · BurstLight · WhiteOut                  StoneManager)
                                                                      │
                                                                  AudioEngine
```

## Reset

`App.resetAll()` runs on key `0` and on session start and end. It:
- puts every stone back home and clears the held stone, hover, the surge timer and the complete flag;
- stops all effects, the white-out and the sparks;
- stops the charge loop and the glove hum, and restores the master gain (one-shot fit sounds already playing finish on their own).
