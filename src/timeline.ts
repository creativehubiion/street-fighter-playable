/**
 * ============================================================
 *  PLAYABLE TIMELINE CONFIG
 * ============================================================
 *  This is the ONLY file you need to touch to re-tune the ad.
 *  Drop the real trailer clip in /public/assets/ and set the
 *  timestamps below. Hot reload will apply changes instantly.
 *
 *  How it works:
 *   - The video plays from `playFrom`.
 *   - At `pauseAt` the video freezes and a QTE prompt appears.
 *   - The player must trigger the correct input within
 *     `windowMs` (shown as a shrinking ring).
 *   - Success -> video resumes to the next cue.
 *   - Fail / timeout -> `onFail` outcome (retry or damage).
 * ============================================================
 */

export type QteInput =
  | "tap" // single tap anywhere / on the button
  | "hold" // press & hold until ring empties
  | "swipe-left"
  | "swipe-right"
  | "swipe-up"
  | "swipe-down"
  | "mash"; // rapid repeated taps

export interface Cue {
  /** Human label for the moment, for our own reference. */
  id: string;
  /** Where the clip resumes playing from for this beat (seconds). */
  playFrom: number;
  /** Freeze point where the QTE prompt appears (seconds). */
  pauseAt: number;
  /** What the player must do. */
  input: QteInput;
  /** On-screen action word, e.g. DODGE, BLOCK, COUNTER, PUNCH. */
  label: string;
  /** Glyph shown inside the button (letter, arrow, or emoji-ish). */
  glyph: string;
  /** Reaction window in ms before it counts as a miss. */
  windowMs: number;
  /** For "mash": how many taps required within the window. */
  mashTarget?: number;
  /** Damage dealt to enemy on success (0-100). */
  damage?: number;
  /** Slow-mo ramp length for THIS beat, in seconds of footage. Overrides the
   *  config default. 0 = snap freeze (no slow-mo). Use a longer value (~0.5)
   *  for dramatic beats, short (~0.15) for rapid successive ones. */
  slowLead?: number;
  /** A short note on what the footage is doing here (from client stills). */
  note?: string;
}

export interface PlayableConfig {
  /** Video source — replace with the real trailer cut. */
  videoSrc: string;
  /** Poster shown before playback. */
  poster?: string;
  /** How the 16:9 footage maps into the vertical frame. See styles.css. */
  videoFit: "cover" | "contain" | "band";
  /** Global reaction-window multiplier for quick difficulty tuning. */
  difficulty: number;
  /** Default slow-mo ramp length (seconds of footage) for beats that don't
   *  set their own. Keep short so rapid beats stay snappy. */
  slowLead: number;
  /** Playback volume 0..1 for the game audio and end-card trailer. */
  volume: number;
  /** Destination when the CTA is tapped (store URL / trailer / tickets). */
  ctaUrl: string;
  ctaLabel: string;
  /** Full trailer shown as a playing thumbnail on the end card. */
  trailerSrc: string;
  /** Tapping the trailer thumbnail opens this (e.g. YouTube). */
  trailerUrl: string;
  /** Primary end-card CTA. */
  ticketsUrl: string;
  ticketsLabel: string;
  /** The ordered QTE beats. */
  cues: Cue[];
}

/**
 * PLACEHOLDER VALUES — swap in the real clip + timestamps.
 * The three cues below model the exact beat you described:
 * dodge a couple of kicks, then counter-attack.
 */
export const config: PlayableConfig = {
  videoSrc: "assets/fight-scene.mp4",
  poster: "assets/poster.jpg",
  videoFit: "cover", // clip is native 960x640 — fills the frame exactly, no crop
  difficulty: 1,
  slowLead: 0.18, // short/snappy by default so rapid beats flow (hit-stop feel)
  volume: 0.35, // lowered default audio level
  ctaUrl: "https://www.youtube.com/watch?v=Xt4X4FvXk2A",
  ctaLabel: "SEE IT IN THEATERS",
  trailerSrc: "assets/trailer.mp4",
  trailerUrl: "https://www.youtube.com/watch?v=Xt4X4FvXk2A",
  ticketsUrl: "https://www.fandango.com/", // placeholder — swap for the real booking link
  ticketsLabel: "BOOK TICKETS",
  cues: [
    {
      // Anchor 1 — hero standing ready in profile. First evade.
      id: "dodge-1",
      playFrom: 0, // entry point (first cue's playFrom)
      pauseAt: 6.17,
      input: "swipe-left",
      label: "DODGE",
      glyph: "◀",
      windowMs: 2600, // generous first beat
      damage: 10,
      slowLead: 0.5, // dramatic slow-mo to open the fight
      note: "A1 — hero ready in profile; first evade.",
    },
    {
      // Anchor 2 — woman spin-kicks in from the right; duck/dodge under it.
      id: "dodge-2",
      playFrom: 0,
      pauseAt: 12.3,
      input: "swipe-up",
      label: "DODGE",
      glyph: "▲",
      windowMs: 2400,
      damage: 12,
      slowLead: 0, // snap freeze (no slow-mo/audio slowdown on mid beats)
      note: "A2 — dodge upward.",
    },
    {
      // Anchor 3 — incoming punch from the right; lean away.
      id: "dodge-3",
      playFrom: 0,
      pauseAt: 14.39,
      input: "swipe-left",
      label: "DODGE",
      glyph: "◀",
      windowMs: 2200,
      damage: 12,
      slowLead: 0,
      note: "A3 — punch from the right; lean left.",
    },
    {
      // Anchor 4 — dodge (evade the grab/slam).
      id: "dodge-4",
      playFrom: 0,
      pauseAt: 16.6,
      input: "swipe-right",
      label: "DODGE",
      glyph: "▶",
      windowMs: 2400,
      damage: 12,
      slowLead: 0,
      note: "A4 — evade the grab/slam; dodge right.",
    },
    {
      // Anchor 5 — opponent charges in; tap to block/guard.
      id: "block-5",
      playFrom: 0,
      pauseAt: 18.27,
      input: "tap",
      label: "BLOCK",
      glyph: "✋",
      windowMs: 2200,
      damage: 10,
      slowLead: 0,
      note: "A5 — opponent charges; tap to block.",
    },
    {
      // Anchor 6 — hero catches the kick; mash to counter and K.O.
      id: "counter-6",
      playFrom: 0,
      pauseAt: 20.14,
      input: "mash",
      label: "COUNTER",
      glyph: "✊",
      windowMs: 3200, // more time
      mashTarget: 4, // fewer taps needed — easier finisher
      damage: 100,
      slowLead: 0.5, // dramatic slow-mo for the finisher
      note: "A6 — hero catches the kick; mash to counter -> K.O.",
    },
  ],
};
