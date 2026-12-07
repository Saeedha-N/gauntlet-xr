/**
 * @file Every tunable number in the app, grouped by feature.
 *
 * Units: meters, seconds and radians unless a comment says otherwise; gains
 * are linear 0..1. Per-stone values (tint, playback rate, desktop key) live in
 * config/stones.js and asset paths in config/assets.js.
 */

// --- Hand input and stone scatter (meters unless noted) --------------------
// Pinch hysteresis: a pinch starts below START and only releases above RELEASE.
export const PINCH_START_DIST = 0.02;
export const PINCH_RELEASE_DIST = 0.04;
// A starting pinch grabs the nearest free stone whose center is this close to the pinch point.
export const GRAB_RADIUS = 0.06;
// The nearest free stone this close to the right index fingertip is highlighted.
export const HOVER_RADIUS = 0.08;
export const HOVER_SCALE = 1.1;             // × normal size while hovered
export const HOVER_EMISSIVE_BOOST = 2.0;    // × normal emissiveIntensity while hovered
// Scatter ring around the user's position when AR starts.
export const SCATTER_MIN_RADIUS = 0.45;       // m, horizontally from the head: within arm's reach
export const SCATTER_MAX_RADIUS = 0.6;
export const SCATTER_ARC_DEG = 180;         // centered on the starting view direction: front and both sides
export const SCATTER_JITTER = 0.2;          // random angle jitter, as a fraction of the angle between stones
export const STONE_HEIGHT = 0.95;           // stone center above the floor (about waist height)
export const PEDESTAL_GAP = 0.07;           // stone center floats this far above its pedestal top (clears the 2.8× Mind stone)
export const ASSUMED_EYE_HEIGHT = 1.6;      // floor estimate below the head if 'local-floor' is not granted

// --- Stones: scale, charge-up, auto-fit ------------------------------------
// Stone_X fits Socket_X. All six stones behave the same way, and the complete
// surge plays once every stone is fitted.
export const DISPLAY_SCALE_FREE = 2.8;      // × model scale for every stone not seated in the glove
export const FIT_SHRINK_DISTANCE = 0.30;    // m: a held stone shrinks (smoothstep 2.8 → 1.0) and charges up inside this distance of its socket
export const FIT_SNAP_DISTANCE = 0.05;      // m: inside this it leaves the pinch and seats itself
export const FIT_SEAT_DURATION = 0.2;       // s: ease-in move into the exact socket pose
export const FREE_EASE_RATE = 10;           // 1/s: a stone let go near its socket eases back to full size and its rest orientation
export const CHARGE_EMISSIVE_MAX = 2.0;     // × base emissive intensity when the stone reaches its socket
export const CHARGE_RING_SIZE_MIN = 0.03;   // m: circle_05 at the socket, at the edge of the shrink range…
export const CHARGE_RING_SIZE_MAX = 0.12;   // m: …and right at the socket
export const CHARGE_RING_OPACITY_MAX = 0.9;
export const GLOW_SIZE_RATIO = 6;           // fitted-stone light_01 glow width = stone radius × this
export const GLOW_OPACITY = 0.35;
export const GLOW_PULSE_DEPTH = 0.3;        // ± fraction of GLOW_OPACITY
export const GLOW_PULSE_PERIOD = 2.6;       // s
export const GLOW_FADE_IN = 0.6;            // s after seating
export const COMPLETE_SURGE_DELAY = 0.6;    // s after the last stone starts its fit burst

// Desktop test: the stones wait in a row above the spinning preview glove
// (meters, desktop world: floor at y = 0). The keys are in config/stones.js.
export const DESKTOP_ROW_Y = 1.42;
export const DESKTOP_ROW_Z = -0.05;
export const DESKTOP_ROW_HALF_WIDTH = 0.3;
export const STONE_PEDESTAL_CLEARANCE = 0.25; // m: no scattered stone closer than this (horizontally) to the glove pedestal

// --- Desktop preview (no headset) ------------------------------------------
// The desktop world has its floor at y = 0. The glove pedestal is placed as if
// a viewer stood at DESKTOP_HEAD_POSITION looking along −Z; the page camera
// frames the pedestal, the glove, its hint and the stone row.
export const DESKTOP_HEAD_POSITION = [0, 1.6, 0.6];
export const DESKTOP_CAMERA_POSITION = [0, 1.35, 0.95];
export const DESKTOP_CAMERA_TARGET = [0, 1.1, 0];
export const PREVIEW_POSITION = [0, 1.12, 0]; // the worn glove on desktop: upright, spinning, where the pedestal glove was
export const PREVIEW_SPIN_RATE = 0.5;       // rad/s

// --- Glove pedestal and pick-up-and-wear (WearController) -----------------
// Placement, once per session, from the first viewer pose (meters).
export const GLOVE_PEDESTAL_DISTANCE = 0.6; // in front of the head, horizontally (head pitch ignored)
export const GLOVE_HOVER_BELOW_HEAD = 0.55; // glove hover height = clamp(head height − this, MIN, MAX) above the floor (about elbow height)
export const GLOVE_HOVER_MIN = 0.85;
export const GLOVE_HOVER_MAX = 1.15;
export const GLOVE_HOVER_GAP = 0.10;        // glove wrist origin above the pedestal top (pedestal height = hover height − this)
export const GLOVE_PEDESTAL_CENTER_Y = 0.035; // glove-frame Y (toward the fingers) of the point centred over the pedestal
// The pedestal itself (original geometry: a lathed column with a bevelled top).
export const GLOVE_PEDESTAL_RADIUS = 0.11;
export const GLOVE_PEDESTAL_BEVEL = 0.012;  // m: the top edge is chamfered by this much
export const GLOVE_PEDESTAL_SEGMENTS = 48;
export const GLOVE_PEDESTAL_COLOR = '#4A3622'; // dark bronze
export const GLOVE_PEDESTAL_METALNESS = 1;
export const GLOVE_PEDESTAL_ROUGHNESS = 0.5;
export const GLOVE_PEDESTAL_RING_COLOR = '#FFB347'; // thin emissive ring round the top edge
export const GLOVE_PEDESTAL_RING_TUBE = 0.0035;     // m, tube radius
export const GLOVE_PEDESTAL_RING_TUBE_SEGMENTS = 8;
export const GLOVE_PEDESTAL_RING_EMISSIVE_MIN = 0.6; // emissiveIntensity with no hand near…
export const GLOVE_PEDESTAL_RING_EMISSIVE_MAX = 2.0; // …and with the left hand at the glove
export const GLOVE_PEDESTAL_GLOW_SIZE = 0.2;         // m: circle_05 decal on the top, under the glove
export const GLOVE_PEDESTAL_GLOW_COLOR = '#FFB347';
export const GLOVE_PEDESTAL_GLOW_OPACITY = 0.35;
export const GLOVE_PEDESTAL_GLOW_PULSE_DEPTH = 0.3;  // ± fraction of the opacity
export const GLOVE_PEDESTAL_GLOW_PULSE_FREQ = 0.5;   // Hz
export const GLOVE_PEDESTAL_GLOW_PROXIMITY_BOOST = 0.6; // extra opacity with the left hand at the glove
export const GLOVE_PEDESTAL_GLOW_LIFT = 0.002;       // m above the top, so the decal doesn't z-fight
export const GLOVE_PEDESTAL_SINK_DEPTH = 0.15;       // m: once equipping starts the pedestal sinks…
export const GLOVE_PEDESTAL_SINK_TIME = 0.6;         // …and fades out over this, then hides
// The glove on the pedestal: horizontal, palm down, fingers away from the user.
export const GLOVE_BOB_AMPLITUDE = 0.01;    // m, ±
export const GLOVE_BOB_FREQ = 0.4;          // Hz
export const GLOVE_SWAY_DEG = 5;            // slow yaw sway, ±
export const GLOVE_SWAY_FREQ = 0.12;        // Hz
export const GLOVE_IDLE_EASE_RATE = 3;      // 1/s: bob and sway ease to a stop (and back) as the left hand comes and goes
// Approach feedback (left hand only, while on the pedestal).
export const APPROACH_RANGE = 0.35;         // m, left wrist to the glove's wrist origin (pedestal pose)
export const APPROACH_EASE_RATE = 6;        // 1/s: proximity (0..1) follows the hand this fast
export const ASSIST_RANGE = 0.18;           // m: magnetic assist inside this…
export const ASSIST_PULL = 0.4;             // …the glove eases up to this fraction of the way toward the left wrist…
export const ASSIST_TURN = 0.5;             // …and turns up to this fraction of the way to the hand's orientation
export const ASSIST_EASE_RATE = 8;          // 1/s
// Equip condition: all true for EQUIP_CONFIRM_TIME, so it can't flicker.
export const WEAR_DISTANCE = 0.10;          // m, left wrist to the glove's wrist origin (as it is now, assist included)
export const EQUIP_MAX_ANGLE_DEG = 50;      // between the hand's forward (wrist → middle metacarpal) and the glove's
export const EQUIP_PALM_DOT_MIN = 0.3;      // hand palm normal · glove palm direction
export const EQUIP_CONFIRM_TIME = 0.1;      // s
// Equipping: every bone blends from the glove's pose to the hand's.
export const EQUIP_TIME = 0.35;             // s, ease-out
export const WEAR_CLOSE_TIME = 0.2;         // s after equip start: the cuff "closes" (clank, ring burst, sparks, light)
export const CUFF_POINT = [0, -0.08, 0];    // glove frame: where the clank and the equip burst happen
export const EQUIP_COLOR = '#FFB347';       // warm: ring burst, sparks, light
export const EQUIP_RING_SIZE_START = 0.03;  // m, circle_02…
export const EQUIP_RING_SIZE_END = 0.18;
export const EQUIP_RING_TIME = 0.35;        // s
export const EQUIP_RING_OPACITY = 0.9;
export const EQUIP_SPARK_COUNT = 14;
export const EQUIP_SPARK_LIFE = 0.5;          // s, longest…
export const EQUIP_SPARK_LIFE_MIN = 0.6;      // …shortest, × EQUIP_SPARK_LIFE
export const EQUIP_SPARK_SPEED_MIN = 0.3;   // m/s
export const EQUIP_SPARK_SPEED_MAX = 0.8;
export const EQUIP_SPARK_SIZE_MIN = 0.008;
export const EQUIP_SPARK_SIZE_MAX = 0.018;
export const EQUIP_LIGHT_PEAK = 2.5;        // BurstLight intensity…
export const EQUIP_LIGHT_DECAY = 0.3;       // …back to 0 over this (s)
// Worn.
export const WORN_LOST_HIDE_TIME = 0.3;     // s without the left hand before the glove hides…
export const WORN_FADE_IN_TIME = 0.15;      // …and it fades back in over this when the hand returns
export const GLOVE_RESET_FADE_TIME = 0.3;   // s: the glove (and pedestal) fade back in on the pedestal after a reset

// --- Hints (world-space text panels; WearHints) ----------------------------
export const HINT_FADE_TIME = 0.3;          // s, in and out
export const HINT_FONT_SIZE = 0.018;        // m per em: readable at 0.6 m
export const HINT_CANVAS_FONT_PX = 64;      // canvas pixels per em
export const HINT_PADDING = 0.4;            // em round the text
export const HINT_LINE_SPACING = 1.25;      // × the font size, line to line
export const HINT_CANVAS_STEP = 64;         // px: canvas sizes round up to this, so similar text reuses its texture
export const HINT_TEXT_COLOR = '#FFF1DC';
export const HINT_BACKGROUND = 'rgba(14, 10, 6, 0.62)';
export const HINT_ABOVE_GLOVE = 0.22;       // m above the glove on the pedestal
export const HINT_SLIDE_RETURN_TIME = 3;    // s the left hand must stay out of APPROACH_RANGE before the slide hint returns
export const HINT_COLLECT_TIME = 4;         // s "Collect the stones" shows after the glove is worn…
export const HINT_COLLECT_ABOVE = 0.15;     // …this far above the worn glove
export const RIGHT_HAND_HINT_DISTANCE = 0.15; // m: right wrist this close to the glove…
export const RIGHT_HAND_HINT_DELAY = 1;     // …for this long shows "Use your left hand"…
export const RIGHT_HAND_HINT_TIME = 2;      // …for at least this long
export const STONE_WEAR_HINT_DISTANCE = 0.15; // m: a held stone this close to the glove on its pedestal…
export const STONE_WEAR_HINT_TIME = 2;      // …shows "Wear the gauntlet first" for this long
export const HEAD_HINT_DISTANCE = 0.6;      // m in front of the head (controllers hint)…
export const HEAD_HINT_DROP = 0.1;          // …and this far below eye level
export const CONTROLLER_HINT_DELAY = 1;     // s with no hand input source before the controllers hint shows
// Ghost hand: a translucent low-poly left hand that slides into the cuff on a loop.
export const GHOST_LOOP_TIME = 2.5;         // s per loop
export const GHOST_FADE_IN_END = 0.25;      // s into the loop: faded in at the start offset…
export const GHOST_SLIDE_END = 1.5;         // …slid into the cuff…
export const GHOST_HOLD_END = 1.9;          // …held…
export const GHOST_FADE_OUT_END = 2.3;      // …faded out (hidden for the rest of the loop)
export const GHOST_START_OFFSET = 0.3;      // m back from the glove's wrist origin (toward the user) at the start
export const GHOST_COLOR = '#FFD9A0';
export const GHOST_OPACITY = 0.22;          // fill
export const GHOST_EDGE_OPACITY = 0.55;     // outline
export const GHOST_EDGE_ANGLE = 30;         // degrees: outline where faces meet at more than this
// Ghost hand shape, glove frame (meters): wrist at the origin, fingers +Y, back of the hand −Z, thumb −X.
export const GHOST_HAND_SHAPE = Object.freeze({
  palm: [0.075, 0.085, 0.024],              // width, length, thickness; starts at the wrist
  forearm: [0.026, 0.08],                   // radius, length (back from the wrist, −Y)
  fingerRadius: 0.0085,
  fingerX: [-0.027, -0.009, 0.009, 0.027],  // index, middle, ring, pinky
  fingerLength: [0.072, 0.08, 0.075, 0.06],
  thumbBase: [-0.036, 0.025],               // x, y
  thumbRadius: 0.0095,
  thumbLength: 0.055,
  thumbAngleDeg: 40,                        // from +Y toward −X
  segments: 6,                              // round segments of the fingers and forearm
});

// --- Fit burst (playFitBurst) ----------------------------------------------
// Times in seconds from t = 0, the moment the stone is seated. Sizes in meters.
export const BURST_START = 0.05;            // the white-out, flare and the rest start here
export const WHITEOUT_ENABLED = true;
export const WHITEOUT_COLOR = '#FFF4DC';    // warm white, full-view quad
export const WHITEOUT_OPACITY = 0.7;
export const WHITEOUT_HOLD = 0.08;          // s at full opacity…
export const WHITEOUT_FADE = 0.35;          // …then fades over this
export const FLARE_SIZE = 0.35;             // star_09 core, untinted (white-hot)
export const FLARE_GROW = 0.08;             // s: 0 → FLARE_SIZE
export const FLARE_FADE = 0.6;
export const MAGIC_SIZE_RATIO = 1.25;       // magic_05 (tinted) relative to FLARE_SIZE
export const MAGIC_ROTATION_DEG = 15;
export const MAGIC_OPACITY = 0.85;
export const MAGIC_FADE = 0.8;
export const STREAK_WIDTH = 0.7;            // flare_01 stretched into a horizontal lens streak
export const STREAK_HEIGHT = 0.05;
export const STREAK_TINT = 0.35;            // 0 = white, 1 = full tint
export const STREAK_FADE = 0.5;
export const RAYS_SIZE_START = 0.15;        // scorch_01 light rays at the socket
export const RAYS_SIZE_END = 0.5;
export const RAYS_OPACITY = 0.8;
export const RAYS_FADE = 0.6;
export const RAYS_SPIN = 0.5;               // rad/s
export const HALO_SIZE = 0.55;              // circle_05, larger than the flare
export const HALO_OPACITY = 0.55;
export const HALO_FADE = 1.0;
export const BURST_LIGHT_PEAK = 6;          // point light at the socket, in the tint
export const BURST_LIGHT_DECAY = 0.8;       // s back to 0
export const BURST_LIGHT_DISTANCE = 0.6;    // m range
export const SHOCK_SIZE_START = 0.02;       // circle_02 shockwave
export const SHOCK_SIZE_END = 0.25;
export const SHOCK_FADE = 0.5;
export const SPARK_COUNT = 60;              // star_04
export const SPARK_LIFE = 0.8;
export const SPARK_SPEED_MIN = 0.4;         // m/s
export const SPARK_SPEED_MAX = 1.4;
export const SPARK_OUTWARD = 0.8;           // bias along the socket's outward normal
export const SPARK_DOWNWARD = 0.5;          // bias downward
export const SPARK_SIZE_MIN = 0.012;
export const SPARK_SIZE_MAX = 0.03;
export const SPARK_WHITE_MIX = 0.6;         // each spark is mixed up to this far toward white

// --- Arc crawl (part h of the fit burst; also the complete surge) ----------
export const CRAWL_START = 0.1;             // s after seating
export const CRAWL_END = 1.5;
export const CRAWL_FADE_OUT = 0.5;          // s: everything thins out and fades over the last part
export const FOREARM_LENGTH = 0.25;         // m: forearm line from the wrist joint, pointing away from the fingers
export const FOREARM_SURFACE_OFFSET = 0.075; // m toward the back of the hand, so forearm effects sit on the cuff/arm, not inside it
export const FOREARM_LATERAL_SPREAD = 0.025; // m sideways scatter about that line
export const SURFACE_SAMPLES = 600;         // glove-surface points sampled once for the crawl effects
export const SURFACE_BACK_MIN = 0.3;        // keep points whose normal faces the back of the hand at least this much (dot)
export const SURFACE_LIFT = 0.004;          // m off the surface
export const CRACKLE_MIN = 4;               // spark_01..04 crackle billboards over the glove
export const CRACKLE_MAX = 6;
export const CRACKLE_SWAP_FRAMES_MIN = 2;   // swap texture, rotation and size every 2–3 frames
export const CRACKLE_SWAP_FRAMES_MAX = 3;
export const CRACKLE_SIZE_MIN = 0.035;
export const CRACKLE_SIZE_MAX = 0.08;
export const CRACKLE_OPACITY = 0.9;
export const CRACKLE_HOP_CHANCE = 0.35;     // chance per swap to jump to a new spot on the glove
export const BOLT_COUNT = 2;                // spark_05/06 bolts running up the forearm
export const BOLT_LENGTH_MIN = 0.06;
export const BOLT_LENGTH_MAX = 0.11;
export const BOLT_WIDTH = 0.035;
export const BOLT_SPEED_MIN = 0.35;         // m/s, wrist toward elbow
export const BOLT_SPEED_MAX = 0.7;
export const BOLT_ON_CHANCE = 0.6;          // per-frame flicker
export const BOLT_OPACITY = 0.9;
export const GLINT_RATE = 30;               // star_01 glints spawned per second
export const GLINT_SLOTS = 10;              // glints alive at once per crawl (× density)
export const GLINT_LIFE_MIN = 0.1;
export const GLINT_LIFE_MAX = 0.2;
export const GLINT_SIZE_MIN = 0.012;
export const GLINT_SIZE_MAX = 0.028;
export const GLINT_VIOLET = '#B07CFF';
export const GLINT_VIOLET_CHANCE = 0.25;    // the rest are white
export const DUST_COUNT = 4;                // scorch_03 energy dust drifting along the forearm
export const DUST_SIZE_MIN = 0.04;
export const DUST_SIZE_MAX = 0.08;
export const DUST_OPACITY = 0.2;
export const DUST_SPEED = 0.05;             // m/s
export const DUST_SPIN = 1.0;               // rad/s
export const ARC_MIN = 6;                   // jagged line strips from the socket over the glove
export const ARC_MAX = 10;
export const ARC_REACH_START = 0.06;        // m: arcs first end this close to the socket…
export const ARC_REACH_END = 0.2;           // …and spread out to this far…
export const ARC_SPREAD_TIME = 0.3;         // …over this many seconds
export const ARC_RETARGET_MIN = 0.06;       // s between new end points for each arc
export const ARC_RETARGET_MAX = 0.16;
export const ARC_JITTER = 0.012;            // m: random midpoint offset, regenerated every frame
export const ARC_BULGE = 0.25;              // arc height off the surface, × its length
export const ARC_INTENSITY = 2.0;           // ribbon brightness (core and glow)
export const ARC_FLICKER = 0.4;             // random brightness drop per frame, 0..1
export const ARC_WIDTH = 0.009;             // m: ribbon width of the crawl arcs (glow edge to edge)
export const ARC_CORE = 0.35;               // white-hot core, as a fraction of the ribbon width
export const ARC_CORE_WHITE = 0.9;          // core brightness (white), × the arc's intensity
export const ARC_FIT_BOOST = 1.5;           // fit crawl only: extra × brightness at its start…
export const ARC_FIT_BOOST_TIME = 0.45;     // …fading to none over this many seconds

// --- Lightning blast (the fit's mini explosion of bolts out of the socket) ---
export const BLAST_BOLTS_MIN = 7;           // main bolts
export const BLAST_BOLTS_MAX = 10;
export const BLAST_DURATION = 0.45;         // s from BURST_START; brightest at once, then dies away
export const BLAST_GROW_TIME = 0.06;        // s for the bolts to shoot out to full length
export const BLAST_LENGTH_MIN = 0.08;       // m
export const BLAST_LENGTH_MAX = 0.15;
export const BLAST_OUTWARD = 0.9;           // bias away from the glove along the seat normal (0 = any direction)
export const BLAST_JITTER = 0.18;           // jaggedness, × bolt length, re-rolled every frame
export const BLAST_REDIRECT_MIN = 0.05;     // s before a bolt jumps to a new direction
export const BLAST_REDIRECT_MAX = 0.1;
export const BLAST_FORK_CHANCE = 0.7;       // chance a bolt has a side fork
export const BLAST_FORK_LENGTH = 0.5;       // × the bolt's length
export const BLAST_FORK_SPREAD = 1.2;       // how far a fork bends off its bolt
export const BLAST_WIDTH = 0.011;           // m: ribbon width of a main bolt
export const BLAST_FORK_WIDTH = 0.007;      // m: ribbon width of a fork
export const BLAST_INTENSITY = 3.0;         // peak brightness
export const BLAST_WHITE_MIX = 0.1;         // glow colour: stone tint mixed this much toward white (the core is white anyway)
export const BLAST_FLICKER = 0.35;          // random brightness drop per frame, 0..1

// --- Complete surge (all six stones fitted) -------------------------------
export const SURGE_DURATION = 3.0;          // s of arc crawl in all six tints
export const SURGE_DENSITY = 2;             // × crawl sprites, bolts and arcs (still within the caps)
export const SURGE_WHITEOUT_HOLD = 0.12;
export const SURGE_STONE_PULSE_TIME = 1.0;  // s: all stones pulse together, then settle to their steady glow
export const SURGE_STONE_PULSE_COUNT = 3;   // pulses within that time
export const SURGE_STONE_PULSE_PEAK = 4.0;  // × base emissive intensity at the top of a pulse
export const SURGE_GLOW_GROWTH = 0.6;       // glow sprite grows by up to this fraction during the pulse
export const SURGE_GLOW_OPACITY = 0.6;      // extra glow opacity at the top of a pulse

// --- Audio (Web Audio; gains are linear 0..1) ------------------------------
export const MASTER_GAIN = 1.0;
export const PANNER_REF_DISTANCE = 0.5;     // m: HRTF panners play at full level inside this distance
export const PANNER_ROLLOFF = 1;            // inverse-distance rolloff beyond it
export const CHARGE_GAIN_MAX = 0.6;         // charge.mp3 level at the socket; 0 at FIT_SHRINK_DISTANCE
export const CHARGE_LOOP = true;            // repeat charge.mp3 while the stone stays in range
export const CHARGE_FADE = 0.08;            // s: fade-out on release or fit
export const CHARGE_GAIN_SMOOTHING = 0.03;  // s time constant for the proximity volume
export const CLICK_GAIN = 0.8;              // stone_click at t = 0
export const DUCK_GAIN = 0.15;              // master gain at the bottom of the "suck-in"…
export const DUCK_TIME = 0.06;              // …ramped down over 0–0.06 s, restored as the hit lands
export const BOOM_GAIN = 1.0;               // impact_boom at t = DUCK_TIME
export const CRACKLE_GAIN = 0.6;            // crackle at t = DUCK_TIME
export const HUM_HIT_GAIN = 0.4;            // hum_loop played once at t = DUCK_TIME…
export const HUM_HIT_FADE = 2.5;            // …fading out over this
export const FIT_SOUND_TAIL = 3.5;          // s the fit's panner lives (longest layer plus margin)
export const SURGE_GAIN = 1.0;              // complete_surge
export const HUM_LOOP_GAIN = 0.25;          // hum_loop, looping after the surge for as long as the glove is worn
export const HUM_LOOP_FADE_IN = 1.0;        // s, overlapping the end of the surge
export const HUM_LOOP_STOP_FADE = 0.3;      // s, on reset or session end
export const HUM_WEAR_SMOOTHING = 0.15;     // s time constant: hum fades while the left hand isn't tracked
export const APPROACH_HUM_GAIN_MAX = 0.25;  // hum_loop at the pedestal glove, 0 → this with left-hand proximity
export const APPROACH_HUM_SMOOTHING = 0.05; // s time constant
export const APPROACH_HUM_STOP_FADE = 0.3;  // s, once the glove is worn (or reset)
export const CLANK_GAIN = 0.9;              // wear_clank at WEAR_CLOSE_TIME
export const CLANK_SOUND_TAIL = 1.0;        // s its panner lives after the clank
// Fallback synthesis, used per layer when its file failed to load.
export const SYNTH_CHARGE_FREQ_START = 300; // Hz, triangle…
export const SYNTH_CHARGE_FREQ_END = 900;   // …rising over…
export const SYNTH_CHARGE_TIME = 1.0;       // …this many seconds, with rising gain
export const SYNTH_CHARGE_GAIN_START = 0.1;
export const SYNTH_CLICK_LENGTH = 0.003;    // s noise burst…
export const SYNTH_CLICK_HIGHPASS = 3000;   // …through this highpass (Hz)
export const SYNTH_BOOM_FREQ_START = 110;   // Hz sine sweep…
export const SYNTH_BOOM_FREQ_END = 28;
export const SYNTH_BOOM_TIME = 0.7;         // s
export const SYNTH_BOOM_ATTACK = 0.005;     // s
export const SYNTH_BOOM_NOISE_TIME = 0.15;  // s of filtered noise on the attack…
export const SYNTH_BOOM_NOISE_LOWPASS = 900; // …below this (Hz)
export const SYNTH_BOOM_NOISE_GAIN = 0.6;
export const SYNTH_CRACKLE_LOW = 2000;      // Hz, bandpass edges
export const SYNTH_CRACKLE_HIGH = 8000;
export const SYNTH_CRACKLE_TIME = 1.2;      // s
export const SYNTH_CRACKLE_GATE_MIN = 0.010; // s between random on/off flips
export const SYNTH_CRACKLE_GATE_MAX = 0.040;
export const SYNTH_HUM_FREQS = [55, 110];   // Hz, each doubled with a detuned copy
export const SYNTH_HUM_DETUNE = 0.8;        // Hz offset of the copy
export const SYNTH_HUM_HIGH_FREQ = 330;
export const SYNTH_HUM_HIGH_GAIN = 0.12;
export const SYNTH_HUM_TREMOLO = 4;         // Hz
export const SYNTH_HUM_TREMOLO_DEPTH = 0.35;
export const SYNTH_HUM_GAIN = 0.35;         // per sine
export const SYNTH_SURGE_TIME = 3.0;        // s: boom + crackle + hum together…
export const SYNTH_SURGE_GAIN = 1.6;        // …and louder
export const SYNTH_CLANK_NOISE_TIME = 0.06; // s noise burst…
export const SYNTH_CLANK_LOW = 1500;        // …through a 1.5–4 kHz bandpass (Hz)…
export const SYNTH_CLANK_HIGH = 4000;
export const SYNTH_CLANK_NOISE_GAIN = 0.7;
export const SYNTH_CLANK_PING_FREQ = 220;   // …plus a sine ping (Hz)…
export const SYNTH_CLANK_PING_TIME = 0.3;   // …decaying over this (s)
export const SYNTH_CLANK_PING_GAIN = 0.6;

// --- Debug ----------------------------------------------------------------
// Per-frame held-stone distance log, asset load table, FPS readout.
// Also switched on by adding ?debug to the page URL (handy on the headset).
export const DEBUG_DEFAULT = false;
export const FPS_UPDATE_INTERVAL = 0.5;     // s between FPS readout updates (DEBUG only)
export const FPS_TARGET = 72;               // readout turns red below this
export const FPS_PANEL_WIDTH = 0.06;        // m: readout sprite on the glove…
export const FPS_PANEL_OFFSET = [0, -0.07, -0.12]; // …at this glove-frame position (above the back of the cuff)
export const JOINT_HELPER_SIZE = 0.02;      // m: axes drawn on each left-hand joint with ?debug&joints (red X, green Y, blue Z)
export const DEBUG_HUD_INTERVAL = 0.1;      // s between debug HUD redraws
export const DEBUG_HUD_OFFSET = [-0.14, -0.13, -0.5]; // head frame (m): lower left of the view
export const DEBUG_HUD_FONT_SIZE = 0.009;   // m per em

// --- Asset loading --------------------------------------------------------
export const AUDIO_DECODE_SAMPLE_RATE = 48000; // Hz; the decoded buffers play in any AudioContext

// --- VFX renderer: budgets and drawing -------------------------------------
// All effect sprites are drawn as one instanced quad per texture (additive,
// depthWrite off, billboarded); arcs as one mesh of glowing ribbons. No post-processing.
export const MAX_PARTICLES = 200;           // sparks alive at once
export const MAX_LINE_STRIPS = 64;          // arc and blast strips per frame (a fit uses up to ~30)
export const MAX_CRAWL_SPRITES = 40;        // arc-crawl sprites (crackle, bolts, glints, dust) per frame
export const SPRITE_BATCH_CAPACITY = 64;    // instances per texture per frame (the spark texture gets MAX_PARTICLES)
export const SPRITE_CAMERA_PULL = 0.02;     // m: sprites drawn this much nearer the eye, so the glove surface doesn't cut them
export const ARC_SEGMENTS = 8;              // segments per arc strip
export const ARC_JOINT_OVERLAP = 0.5;       // round cap on each ribbon segment, × its width (0.5 = a full half-circle), so joints don't gap
export const SPARK_TEXTURE = 'star_04';
export const SPARK_GRAVITY = 1.5;           // m/s² ("light gravity")
export const SPARK_DRAG = 2.0;              // 1/s velocity damping
export const XR_FOVEATION = 1;              // 0..1 fixed foveated rendering (cheaper overdraw at the edges on Quest)
