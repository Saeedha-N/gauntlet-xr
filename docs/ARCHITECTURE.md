# Architecture

Gauntlet XR is a WebXR (immersive-ar) page.
- The armored glove is a skinned mesh worn on your **left** hand: every finger bone follows the hand-tracking joints.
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
| `assets.js` | `MODEL_URL` (the rigged glove, `assets/models/gauntlet_rigged.glb`), the VFX texture and audio names, and `textureUrl()` / `soundUrl()`, all relative. |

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
| `HandTracker.js` | Each XR frame, reads the right thumb and index tips (for the pinch). The left hand is read by `HandRig`. |
| `PinchDetector.js` | Thumb–index distance with hysteresis (start and end thresholds). Returns `'start'` or `'end'` on a transition, and exposes the pinch midpoint. |
| `DesktopControls.js` | Keys `1`–`6` fit a stone (see `STONE_DEFS[].desktopKey`); `0` resets. Desktop only, so the effects can be checked without a headset. |

### gauntlet/

| File | Responsibility |
|---|---|
| `Gauntlet.js` | The glove's model root (`anchor`): placed by `HandRig` in XR (`setXRPose`), or the slow spinning bind-pose preview on desktop. Finds the wrist bone and keeps `wristFrame`, the glove frame carried by it. Provides socket lookup, the forearm line (from the wrist bone) and the glove surface. Turns off frustum culling on the skinned mesh. |
| `HandRig.js` | Drives the skeleton from WebXR hand tracking: maps each bone of `Glove_Rig` to the left-hand joint with the same name (`renderer.xr.getHand`) and poses it every XR frame. See *Skinned glove* below. Also the `?debug&joints` axes. |
| `GloveSurface.js` | Points and normals sampled once (bind pose) from the body mesh, each pinned to the bone that weighs most on its vertex, so they follow the fingers. The effects use them to crawl arcs across the metal. |
| `Stone.js` | One stone: home pose, socket (on a bone), seat normal in the socket's frame (`seatNormalWorld()`), display scale, charge, and the seat animation (`startSeat`, `updateSeat`, `seat`). |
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
| `debug.js` | `DEBUG` (on with `?debug`), `DEBUG_JOINTS` (on with `?debug&joints`), `debugLog()`, and `FpsReadout`, the FPS label on the glove shown in DEBUG only. |

## Conventions

- One class, or one group of related functions, per file, with a header comment and JSDoc on the exports.
- Classes and their files use PascalCase; constants use `UPPER_SNAKE_CASE` and live in `src/config/`.
- No hidden globals: each system receives what it needs (`scene`, `eventBus`, `clock`, other systems) through its constructor.
- Systems expose `update(dt, …)` and `dispose()`.
- The shared clock is a plain object, `{ now, dt }`, in seconds. App updates it once per frame and the systems read it.

## Startup

0. `index.html` preloads `assets/models/gauntlet_rigged.glb` (`<link rel="preload">`), so the largest download starts with the page instead of after the app has started up; `GLTFLoader` then reuses it. Keep its `href` in step with `MODEL_URL`.
1. `main.js` creates `App` and calls `start()`.
2. `App.start()` starts the animation loop, which renders the preview while loading.
3. `AssetLoader.load()` loads everything. As soon as the glove model arrives, still in its bind pose: `Gauntlet.attachModel` (finds the wrist bone), `HandRig.setUp` (collects the bones and their rest poses, detects their axis convention) and `StoneManager.setUp` (takes the stones off the glove; the sockets stay on their bones).
4. When the assets are ready:
   - the VFX batches are created from the textures;
   - the glove surface is sampled (bind pose);
   - the FPS readout is created (DEBUG only);
   - the stones are placed in the desktop row.
5. `renderer.compile()` pre-warms every shader, and the Enter AR button is enabled if immersive-ar is supported.

## Per-frame update order (`App.tick`)

```
clock.now / clock.dt (dt clamped to 0.1 s)
if XR frame:
    HandTracker.update            right thumb/index tips
    HandRig.update                left hand: glove frame from the wrist joint (Gauntlet.setXRPose,
                                  hidden if the wrist isn't tracked), then every bone from its joint
    StoneManager.placeInRoom      once, the first frame a pose is available
    right hand: PinchDetector.update → StoneManager.updateGrab
else:
    Gauntlet.updatePreview        desktop spin, bind pose
Gauntlet.updateMatrixWorld        bones, sockets, fitted stones and wristFrame for this frame;
                                  everything below reads their world positions from here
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
| `xr:session-end` | – | `XRSessionManager` | `App`: reset, clear the pinch, return the bones to the bind pose (`HandRig.reset`), put the stones back in the desktop row |
| `app:reset-request` | – | `DesktopControls` (key `0`) | `App`: reset everything |
| `stone:fit-request` | `{ name }` | `DesktopControls` (keys `1`–`6`) | `StoneManager`: start seating that stone |
| `stone:grabbed` | `{ stone }` | `StoneManager` | (none) |
| `stone:released` | `{ stone }` | `StoneManager` | (none) |
| `stone:fitted` | `{ stone }` | `StoneManager` | `VfxSystem` (fit burst, lightning blast, arc crawl, white-out), `GauntletSounds` (fit sound) |
| `gauntlet:complete` | `{ stones }` | `StoneManager`, `COMPLETE_SURGE_DELAY` after the sixth fit | `VfxSystem` (complete surge), `GauntletSounds` (surge sound, then the glove hum) |

The charge sound is not event-driven. `GauntletSounds.update` reads the held stone's `charge` every frame.

## Data flow

```
 XR frame ─┬─► HandRig ─► left joints ──────────────────────► Gauntlet (model root, bones, sockets, surface)
           │                                                      ▲
           └─► HandTracker ─► right tips                          │ socket / bone / surface positions
                                    │                             │
                                    ▼                             │
 keys 1–6 ─► DesktopControls  PinchDetector                       │
                    │               │                             │
                    └───────────────┴────────────► StoneManager ◄─┘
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

## Skinned glove and hand tracking

The glove model (`gauntlet_rigged.glb`) is `Gauntlet_Body`, a skinned mesh, on the `Glove_Rig` skeleton. It has 25 bones, one per WebXR hand joint, with the same names (`wrist`, `thumb-metacarpal` … `pinky-finger-tip`). Each socket and stone hangs under the bone it sits on:
- Mind: on `wrist`.
- Power, Space, Reality and Soul: on the index, middle, ring and pinky metacarpals.
- Time: on `thumb-phalanx-proximal`.

Each XR frame, `HandRig.update`:
1. If the left wrist joint has no pose, hides the glove (`Gauntlet.setXRPose(null)`) and stops.
2. Places the model root so the wrist bone lands on the wrist joint: `wristJoint · jointToBone · inverse(wristBindPose)`. Anything parented to the model root (FPS readout, hum emitter) rides along.
3. For every bone whose joint has a pose this frame: `bone.matrix = inverse(bone.parent.matrixWorld) · joint.matrixWorld · jointToBone`, decomposed into position, quaternion and scale. A joint without a pose keeps its bone's last pose.
4. Skips the index, middle, ring and pinky metacarpals (`WRIST_RIGID_BONES`): they stay in their bind pose, rigid with the wrist. Their knuckle mounts hold the Power, Space, Reality and Soul stones, but the back-of-hand shell and the gold strands around them are skinned to `wrist`. If these bones were tracked, any difference between the wearer's metacarpals and the rig's would sink the mounts into the shell and hide those stones. Real finger metacarpals barely move against the wrist; the thumb metacarpal does, so it stays tracked.

`jointToBone` turns WebXR joint axes into the rig's bone axes:
- **WebXR joints:** −Z along the bone toward the fingertip, +Y out of the back of the hand.
- **Blender bones:** +Y along the bone, +Z out of the back of the hand. These need a −90° turn about X.

`HandRig.setUp` detects which convention the rig uses from the direction of `middle-finger-metacarpal` in the wrist bone's frame. A rig re-exported with WebXR axes then just works. With the Blender axes, the glove frame lands exactly where the old rigid attachment (the README's 180° turn about (0, 1, −1)/√2) put it.

What reads positions from the bones (all after `Gauntlet.updateMatrixWorld`, every frame):
- **Sockets:** `Stone.socketPose`, `Stone.seatNormalWorld` and `socket.matrixWorld`. Used for snap and seat (`StoneManager`), the charge ring, the fit burst, the lightning blast and the arcs (`vfx/`), and the fit sound emitter (`AudioEngine`). Seated stones are children of their sockets.
- **Glove surface points:** each rides its strongest-weighted bone.
- **Forearm line:** `Gauntlet.forearmPoint` and `forearmDirection` start at the wrist bone (`wristFrame`).

On desktop the model stays in its bind pose and spins. After a session, `HandRig.reset()` restores the bind pose. The skinned mesh has `frustumCulled = false`, because its bounding volume doesn't follow the bones.

`?debug&joints` adds the left hand's joint groups to the scene with a small `AxesHelper` on each joint (`JOINT_HELPER_SIZE`; red X, green Y, blue Z, in WebXR's axes, so blue runs back along each bone).

## Reset

`App.resetAll()` runs on key `0` and on session start and end. It:
- puts every stone back home and clears the held stone, hover, the surge timer and the complete flag;
- stops all effects, the white-out and the sparks;
- stops the charge loop and the glove hum, and restores the master gain (one-shot fit sounds already playing finish on their own).
