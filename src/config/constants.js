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
export const SCATTER_MIN_RADIUS = 0.8;
export const SCATTER_MAX_RADIUS = 1.5;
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
// (meters, in the preview's world space). The keys are in config/stones.js.
export const DESKTOP_ROW_Y = 0.23;
export const DESKTOP_ROW_Z = -0.05;
export const DESKTOP_ROW_HALF_WIDTH = 0.3;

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

// --- Debug ----------------------------------------------------------------
// Per-frame held-stone distance log, asset load table, FPS readout.
// Also switched on by adding ?debug to the page URL (handy on the headset).
export const DEBUG_DEFAULT = false;
export const FPS_UPDATE_INTERVAL = 0.5;     // s between FPS readout updates (DEBUG only)
export const FPS_TARGET = 72;               // readout turns red below this
export const FPS_PANEL_WIDTH = 0.06;        // m: readout sprite on the glove…
export const FPS_PANEL_OFFSET = [0, -0.07, -0.12]; // …at this glove-frame position (above the back of the cuff)
export const JOINT_HELPER_SIZE = 0.02;      // m: axes drawn on each left-hand joint with ?debug&joints (red X, green Y, blue Z)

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
