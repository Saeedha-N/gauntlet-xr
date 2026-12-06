# Architecture

Gauntlet XR is a WebXR (immersive-ar) page.
- The armored glove waits on a **pedestal** in front of you. You slide your **left** hand into it to put it on. Once worn, it is a skinned mesh whose finger bones follow the hand-tracking joints.
- Six stones sit around the room. You **pinch** them with your right hand (at any time) and, once the glove is worn, carry them to their sockets.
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
  gauntlet/           the glove, its pedestal and wear flow, its surface, the stones and their state machine
  vfx/                instanced sprites, arcs, sparks, light, white-out, effects
  audio/              Web Audio engine, synth fallbacks, game sounds
  ui/                 world-space text panels, the ghost hand, the wear hints
  utils/              small math helpers, room placement, DEBUG flag, FPS readout and HUD
assets/               gauntlet.glb, VFX sprite PNGs, MP3s
docs/                 this file
```

## Modules

### config/

| File | Contents |
|---|---|
| `constants.js` | Every tunable number, as `UPPER_SNAKE_CASE` exports grouped by system (hand input, stones, desktop row and preview, glove pedestal and wear flow, hints and ghost hand, fit burst, arc crawl, surge, audio, synth, debug, VFX renderer). Change behaviour here. |
| `stones.js` | `STONE_DEFS`, one row per stone: mesh name, socket name, tint, fit-sound playback rate, desktop key. Also `DESKTOP_RESET_KEY` and `DESKTOP_WEAR_KEY`. |
| `assets.js` | `MODEL_URL` (the rigged glove, `assets/models/gauntlet_rigged.glb`), the VFX texture and audio names (including `wear_clank`, which is synthesized until `assets/audio/wear_clank.mp3` exists), and `textureUrl()` / `soundUrl()`, all relative. |

### core/

| File | Responsibility |
|---|---|
| `App.js` | Creates the renderer, scene, camera, lights and environment map, then builds every system and passes each one its dependencies. Runs the frame loop (`tick`), the once-per-session room placement, the desktop camera and layout, and the reset logic. It is the only place that knows about all the systems. |
| `XRSessionManager.js` | Checks immersive-ar support and starts and ends the session from the Enter AR button. Picks a `local-floor` or `local` reference space. Emits the `xr:*` events. |
| `AssetLoader.js` | Loads the GLB, every sprite texture and every MP3, and updates the status line as it goes. A missing texture falls back to a generated dot, and a missing sound to a synthesized one. Records a load log (`logSummary()`, shown in DEBUG). |
| `EventBus.js` | Tiny synchronous pub/sub: `on` returns an unsubscribe function; `emit` and `dispose`. |

### input/

| File | Responsibility |
|---|---|
| `HandTracker.js` | Each XR frame, reads the right thumb and index tips (for the pinch) and the right wrist (the "Use your left hand" hint), and whether any input source is a hand (the controllers hint). The left hand is read by `HandRig`. |
| `PinchDetector.js` | Thumb–index distance with hysteresis (start and end thresholds). Returns `'start'` or `'end'` on a transition, and exposes the pinch midpoint. |
| `DesktopControls.js` | Keys `1`–`6` fit a stone (see `STONE_DEFS[].desktopKey`; only while the glove is worn); `W` puts the glove on from its pedestal, or back on the pedestal; `0` resets. Desktop only, so the flow and the effects can be checked without a headset. |

### gauntlet/

| File | Responsibility |
|---|---|
| `Gauntlet.js` | The glove's model root (`anchor`), placed with `setPose` by whoever owns the glove in its wear state, and `visible`. The desktop preview pose (`previewPose`, `updatePreview`). Finds the wrist bone and keeps `wristFrame`, the glove frame carried by it. Provides socket lookup, the cuff point (`cuff`, `cuffPoint`), the forearm line (from the wrist bone) and the glove surface. `setOpacity` fades the glove and any seated stone (its materials are transparent from the start, so a fade never recompiles a shader). Turns off frustum culling on the skinned mesh. |
| `HandRig.js` | The skeleton and WebXR hand tracking: maps each bone of `Glove_Rig` to the left-hand joint with the same name (`renderer.xr.getHand`). `sample()` reads the left hand every XR frame; `drive()` poses the worn glove from it; `blendTo()` is the equip blend; `reset()` is the bind pose. See *Skinned glove* below. Also the `?debug&joints` axes. |
| `WearController.js` | The pick-up-and-wear state machine (`onPedestal` → `equipping` → `worn`): places the pedestal and the glove on it, the bob and sway, the left hand's approach (proximity, magnetic assist), the equip condition, the equip blend, hiding the worn glove while the hand is lost, and reset. Emits the `gauntlet:equip-start`, `gauntlet:worn` and `gauntlet:reset` events. See *Pick-up-and-wear* below. |
| `GlovePedestal.js` | The pedestal: a lathed dark-bronze column with a bevelled top, an emissive warm ring round the top edge and a pulsing `circle_05` decal under the glove, brightening with proximity. Sinks and fades out when equipping starts; reappears on reset. |
| `GloveSurface.js` | Points and normals sampled once (bind pose) from the body mesh, each pinned to the bone that weighs most on its vertex, so they follow the fingers. The effects use them to crawl arcs across the metal. |
| `Stone.js` | One stone: home pose, socket (on a bone), seat normal in the socket's frame (`seatNormalWorld()`), display scale, charge, and the seat animation (`startSeat`, `updateSeat`, `seat`). |
| `StoneManager.js` | All the stones: placing them in the room (XR, clear of the glove pedestal) or in the desktop row, grab and hover, the held-stone fit logic (shrink, charge, snap; only while `canFit()`, i.e. while the glove is worn), seating, and the delayed complete surge. Emits the `stone:*` and `gauntlet:complete` events. |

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
| `EquipBurst.js` | The cuff closing, `WEAR_CLOSE_TIME` after equip start: a warm `circle_02` ring growing at the cuff, a few warm sparks and a short light pulse. No white-out. |

### audio/

| File | Responsibility |
|---|---|
| `AudioEngine.js` | The AudioContext, started on the first user gesture. Master gain and duck, HRTF panners that follow scene objects, `playLayer()`. |
| `SynthFallbacks.js` | Synthesized stand-ins for any MP3 that failed to load (the clank: a 1.5–4 kHz band-passed noise burst plus a decaying 220 Hz ping). |
| `GauntletSounds.js` | The game's sounds: the approach hum at the pedestal glove (louder as the left hand comes closer, stopped once worn), the clank as the cuff closes, the charge loop while a stone is in range, the fit (a click, a 60 ms duck, then boom, crackle and a hum tail), and the surge followed by the glove hum, which fades while the left hand is lost. |

### ui/

| File | Responsibility |
|---|---|
| `TextPanel.js` | One world-space text panel: canvas text on a quad that faces the user, fading in and out (a text change fades the old text out first). Drawn on top, without depth test. |
| `GhostHand.js` | A translucent low-poly left hand (box palm, capsule fingers, outline) on the glove's model root that slides into the cuff on a loop. |
| `WearHints.js` | Which hint shows when: "Slide your left hand into the gauntlet" with the ghost hand, "Use your left hand", "Wear the gauntlet first", "Collect the stones", and the head-locked "Put down your controllers to use hand tracking". See *Hints* below. |

### utils/

| File | Responsibility |
|---|---|
| `math.js` | `clamp01`, `fadeOut`, `easeOut`, `pick`, `randInt`, `shuffled`. |
| `placement.js` | The room layout's starting point (`Placement`: head position, horizontal view direction, floor height) from the XR viewer pose (`xrPlacement`) or the desktop's virtual viewer (`desktopPlacement`). |
| `debug.js` | `DEBUG` (on with `?debug`), `DEBUG_JOINTS` (on with `?debug&joints`), `debugLog()`, `FpsReadout`, the FPS label on the glove, and `DebugHud`, the wear-flow lines (glove state, wrist distance, hand-to-glove angle, palm dot, which equip conditions hold), head-locked in the headset and in a corner of the page. DEBUG only. |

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
3. `AssetLoader.load()` loads everything. As soon as the glove model arrives, still in its bind pose: `Gauntlet.attachModel` (finds the wrist bone, makes the materials fadeable), `HandRig.setUp` (collects the bones and their rest poses, detects their axis convention) and `StoneManager.setUp` (takes the stones off the glove; the sockets stay on their bones).
4. When the assets are ready:
   - the VFX batches are created from the textures, and the pedestal gets its glow texture;
   - the glove surface is sampled (bind pose);
   - the FPS readout and debug HUD are created (DEBUG only);
   - the desktop layout is placed: the pedestal with the glove on it (`desktopPlacement`) and the stones in their row.
5. `renderer.compile()` pre-warms every shader, and the Enter AR button is enabled if immersive-ar is supported.

## Per-frame update order (`App.tick`)

```
clock.now / clock.dt (dt clamped to 0.1 s)
if XR frame:
    HandTracker.update            right thumb/index tips and wrist, hand input present?
    HandRig.sample                left hand: tracked?, where the glove would sit on it, wrist, forward, palm
    head = viewer pose
    once per session, on the first viewer pose (assets ready):
        WearController.place      pedestal and glove, from the head
        StoneManager.placeInRoom  the stones, clear of the pedestal
else:
    head = desktop camera
WearController.update             the glove for its state:
                                    onPedestal: bob/sway, approach, assist (Gauntlet.setPose), equip check
                                    equipping:  HandRig.blendTo (XR: to the hand; desktop: to the preview pose)
                                    worn:       HandRig.drive, or hide after the hand is lost (desktop: updatePreview)
                                  then the glove fade and the pedestal (sink, ring, glow)
if XR and placed:
    right hand: PinchDetector.update → StoneManager.updateGrab
Gauntlet.updateMatrixWorld        bones, sockets, fitted stones, cuff and wristFrame for this frame;
                                  everything below reads their world positions from here
if assets ready:
    VfxSystem.beginFrame          clear sprites, lines, light
    StoneManager.update           held stone (fit only while worn), surge timer, stone scale/glow/sprites
    VfxSystem.update              run effects, then sparks
    VfxSystem.endFrame            light, white-out, upload sprites and lines
    WearHints.update              hint panels and ghost hand (needs this frame's glove pose and head)
    GauntletSounds.update         listener, approach hum, charge, glove hum, emitter positions
    FpsReadout.update, DebugHud.update   DEBUG only
renderer.render
```

Events fire synchronously. A fit that completes inside `StoneManager.update` therefore starts its burst in the same frame, before `VfxSystem.update` runs. Likewise `gauntlet:equip-start`, emitted inside `WearController.update`, has queued the equip burst and scheduled the clank before the effects and sounds run that frame.

## Events

| Event | Payload | Emitted by | Handled by |
|---|---|---|---|
| `input:gesture` | – | `XRSessionManager` (Enter AR tap), `DesktopControls` (key) | `AudioEngine`: create or resume the AudioContext |
| `xr:session-start` | – | `XRSessionManager` | `App`: reset everything, hide the glove, pedestal and stones until the room placement on the first viewer pose |
| `xr:session-end` | – | `XRSessionManager` | `App`: reset, clear the pinch, restore the desktop camera, place the desktop layout (pedestal, glove on it, stone row) |
| `app:reset-request` | – | `DesktopControls` (key `0`) | `App`: reset everything (the pedestal stays where it is) |
| `gauntlet:wear-toggle-request` | – | `DesktopControls` (key `W`) | `WearController` (desktop only): on the pedestal → equip; worn → back to the pedestal (`reset`) |
| `stone:fit-request` | `{ name }` | `DesktopControls` (keys `1`–`6`) | `StoneManager`: start seating that stone, if the glove is worn. `WearHints`: if it isn't, "Wear the gauntlet first" |
| `gauntlet:equip-start` | – | `WearController`, when the equip condition has held `EQUIP_CONFIRM_TIME` (or key `W`) | `VfxSystem` (equip burst at the cuff, `WEAR_CLOSE_TIME` later), `GauntletSounds` (`wear_clank` at the cuff, `WEAR_CLOSE_TIME` later) |
| `gauntlet:worn` | – | `WearController`, at the end of the `EQUIP_TIME` blend | `GauntletSounds` (stop the approach hum), `WearHints` ("Collect the stones") |
| `gauntlet:reset` | – | `WearController.reset` (key `0`, session start and end, key `W` while worn) | `GauntletSounds` (stop the approach and glove hums), `WearHints` (back to the slide hint) |
| `stone:grabbed` | `{ stone }` | `StoneManager` | (none) |
| `stone:released` | `{ stone }` | `StoneManager` | (none) |
| `stone:fitted` | `{ stone }` | `StoneManager` | `VfxSystem` (fit burst, lightning blast, arc crawl, white-out), `GauntletSounds` (fit sound) |
| `gauntlet:complete` | `{ stones }` | `StoneManager`, `COMPLETE_SURGE_DELAY` after the sixth fit | `VfxSystem` (complete surge), `GauntletSounds` (surge sound, then the glove hum) |

The charge sound and the approach hum are not event-driven. `GauntletSounds.update` reads the held stone's `charge` and `WearController.humLevel` every frame.

## Data flow

```
 XR frame ─┬─► HandRig.sample ─► left hand ─► WearController ─────────► Gauntlet (model root, bones, sockets, cuff)
           │                                  │  state, approach,         ▲      (HandRig.blendTo / drive)
 key W ────┼──────────────────────────────────┘  assist, equip            │
           │                                  │ gauntlet:equip-start /    │ socket / bone / cuff /
           │                                  │ worn / reset (EventBus)   │ surface positions
           └─► HandTracker ─► right tips      ▼                           │
                     │  right wrist ──► WearHints (panels, ghost hand)    │
                     ▼                                                    │
 keys 1–6 ─► DesktopControls  PinchDetector                               │
                    │               │                                     │
                    └───────────────┴────────────► StoneManager ◄─────────┘
                                                        │  grab; shrink, charge, snap, seat (worn only)
                                                        │
                    stone:fitted / gauntlet:complete / gauntlet:equip-start (EventBus)
                                           ┌────────────┴────────────┐
                                           ▼                         ▼
                                       VfxSystem               GauntletSounds
                 FitBurst · LightningBlast · ArcCrawl          fit · surge · hum · clank
                 CompleteSurge · EquipBurst · SpritePool       (charge and approach hum:
                 ArcLines · Sparks · BurstLight · WhiteOut      polled from StoneManager
                                                                 and WearController)
                                                                      │
                                                                  AudioEngine
```

## Pick-up-and-wear

`WearController` owns the glove's state. `HandRig` poses bones only while equipping (`blendTo`) and worn (`drive`); on the pedestal the glove shows its bind pose.

```
            equip condition held EQUIP_CONFIRM_TIME (or key W on desktop)
 onPedestal ───────────────────────────────────────────────► equipping
     ▲            emits gauntlet:equip-start                     │ EQUIP_TIME blend ends
     │                                                           ▼ emits gauntlet:worn
     └──────────── reset (key 0, session start/end, ◄──────── worn
                   key W while worn) emits gauntlet:reset
```

**Placement.** Once per AR session, on the first frame with a viewer pose, from the head position and its horizontal view direction (`utils/placement.js`). The floor is y = 0 with `local-floor`, otherwise `ASSUMED_EYE_HEIGHT` below the head. The pedestal stands `GLOVE_PEDESTAL_DISTANCE` in front of the head. The glove hovers at `clamp(head height − GLOVE_HOVER_BELOW_HEAD, GLOVE_HOVER_MIN, GLOVE_HOVER_MAX)`, `GLOVE_HOVER_GAP` above the pedestal top: horizontal, palm down, fingers pointing away and the cuff facing the user. It bobs and sways slowly. The stones are scattered at least `STONE_PEDESTAL_CLEARANCE` from the pedestal. Key `0` doesn't place anything again; the next session does. On desktop, the pedestal is placed for a virtual viewer at `DESKTOP_HEAD_POSITION`, and the page camera frames it.

**Approach** (left hand only, `onPedestal`). Measured from the left wrist to the glove's wrist origin on the pedestal (without bob, sway or assist):
- Inside `APPROACH_RANGE`: the bob and sway ease to a stop. `proximity` (0..1) brightens the pedestal ring and glow and sets the approach hum (0 to `APPROACH_HUM_GAIN_MAX`).
- Inside `ASSIST_RANGE`: magnetic assist. The glove's wrist origin eases up to `ASSIST_PULL` of the way to the hand's wrist, and its rotation slerps up to `ASSIST_TURN` toward the hand's glove orientation (`HandRig.left.quaternion`).

**Equip condition.** All of these must hold for `EQUIP_CONFIRM_TIME`:
- the left wrist is within `WEAR_DISTANCE` of the glove's wrist origin (as it is now, assist included);
- the hand's forward (wrist → middle-finger metacarpal) is within `EQUIP_MAX_ANGLE_DEG` of the glove's +Y;
- the hand's palm normal · the glove's palm direction (+Z) is above `EQUIP_PALM_DOT_MIN`;
- the wrist and all five fingertips have poses this frame.

**Equipping.** `HandRig.captureBlendStart` records the model root's and every bone's world pose. For `EQUIP_TIME` (ease-out), `HandRig.blendTo` blends each one toward its live target, recomputed every frame (position lerp, quaternion slerp). In XR the target is the joint pose, and the wrist-rigid metacarpals end in their bind pose on the hand. On desktop it is the spinning preview pose. At `WEAR_CLOSE_TIME` the cuff closes: `EquipBurst` and `wear_clank` play at `Gauntlet.cuff`. The pedestal sinks `GLOVE_PEDESTAL_SINK_DEPTH` and fades out over `GLOVE_PEDESTAL_SINK_TIME`, then hides.

**Worn.** `HandRig.drive` every frame. If the left wrist is lost for more than `WORN_LOST_HIDE_TIME`, the glove hides. When the wrist comes back, the glove fades in over `WORN_FADE_IN_TIME` and stays worn. Shrink, charge and auto-fit run only in this state (`StoneManager` `canFit`). Stones can be grabbed in every state.

**Reset.** `WearController.reset()`: bind pose, the glove on its pedestal fading in over `GLOVE_RESET_FADE_TIME`, the pedestal back at full height (fading in too), state `onPedestal`, emits `gauntlet:reset`.

### Hints

`WearHints` uses one panel above the glove and one head-locked panel. Each panel is a `TextPanel`: it faces the user and fades over `HINT_FADE_TIME`.

| Hint | When | Where |
|---|---|---|
| "Wear the gauntlet first" | a held stone comes within `STONE_WEAR_HINT_DISTANCE` of the glove on its pedestal, or a desktop fit key is pressed before it is worn; for `STONE_WEAR_HINT_TIME` | `HINT_ABOVE_GLOVE` above the pedestal glove (first priority) |
| "Use your left hand" | the right wrist stays within `RIGHT_HAND_HINT_DISTANCE` of the glove for `RIGHT_HAND_HINT_DELAY`; for at least `RIGHT_HAND_HINT_TIME` | same (second priority) |
| "Slide your left hand into the gauntlet" + ghost hand | from placement and reset; hidden once the left hand is inside `APPROACH_RANGE`; back after it has stayed out for `HINT_SLIDE_RETURN_TIME` | same (third priority); the ghost hand slides into the cuff every `GHOST_LOOP_TIME` |
| "Collect the stones" | `HINT_COLLECT_TIME` after `gauntlet:worn` | `HINT_COLLECT_ABOVE` above the worn glove |
| "Put down your controllers to use hand tracking" | XR, no input source is a hand for `CONTROLLER_HINT_DELAY`, until hands appear | head-locked, `HEAD_HINT_DISTANCE` ahead |

With `?debug`, `DebugHud` shows the glove state, wrist distance, hand-to-glove angle, palm dot, which equip conditions hold, the confirm timer, proximity and assist.

## Skinned glove and hand tracking

The glove model (`gauntlet_rigged.glb`) is `Gauntlet_Body`, a skinned mesh, on the `Glove_Rig` skeleton. It has 25 bones, one per WebXR hand joint, with the same names (`wrist`, `thumb-metacarpal` … `pinky-finger-tip`). Each socket and stone hangs under the bone it sits on:
- Mind: on `wrist`.
- Power, Space, Reality and Soul: on the index, middle, ring and pinky metacarpals.
- Time: on `thumb-phalanx-proximal`.

Each XR frame, `HandRig.sample` reads the left hand into `HandRig.left`: whether the wrist (and all five fingertips) are tracked, `gloveMatrix` (where the model root goes so the wrist bone lands on the wrist joint: `wristJoint · jointToBone · inverse(wristBindPose)`), the wrist position, the forward direction (wrist → middle-finger metacarpal) and the palm normal (the glove frame's +Z on that hand). It poses nothing.

While the glove is worn, `HandRig.drive`:
1. Does nothing if the left wrist has no pose. `WearController` then hides the glove after `WORN_LOST_HIDE_TIME`.
2. Places the model root at `left.gloveMatrix`. Anything parented to the model root (FPS readout, cuff, hum emitter) rides along.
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

On desktop the worn glove stays in its bind pose and spins at `PREVIEW_POSITION`. On the pedestal, and after every reset, `HandRig.reset()` restores the bind pose. The skinned mesh has `frustumCulled = false`, because its bounding volume doesn't follow the bones.

`?debug&joints` adds the left hand's joint groups to the scene with a small `AxesHelper` on each joint (`JOINT_HELPER_SIZE`; red X, green Y, blue Z, in WebXR's axes, so blue runs back along each bone).

## Reset

`App.resetAll()` runs on key `0` and on session start and end. It:
- puts every stone back home and clears the held stone, hover, the surge timer and the complete flag;
- stops all effects, the white-out and the sparks;
- stops the charge loop, the approach and glove hums and any pending clank, and restores the master gain (one-shot fit sounds already playing finish on their own);
- puts the glove back on its pedestal (`WearController.reset`, which emits `gauntlet:reset`, so the hints start over). The pedestal keeps its place; a new AR session places it again from the first viewer pose.
