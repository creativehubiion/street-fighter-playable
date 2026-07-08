/**
 * ============================================================
 *  PLAYABLE ENGINE
 * ============================================================
 *  Drives the interactive-video QTE loop:
 *   intro -> [play -> pause at cue -> await input -> resolve]* -> outro
 *
 *  Input handling supports tap, hold, swipe (4-dir) and mash,
 *  all off a single overlay so it works with touch and mouse.
 * ============================================================
 */

import type { Cue, PlayableConfig, QteInput } from "./timeline";

type El = HTMLElement;
const $ = <T extends El>(id: string) => document.getElementById(id) as T;

// Bullet-time tuning: how much footage-time before the freeze we start
// ramping into slow motion, and the slowest rate reached at the freeze.
const SLOW_LEAD = 0.55; // seconds of footage
const SLOW_RATE = 0.3; // 30% speed at the moment of the freeze

export class Playable {
  private cfg: PlayableConfig;
  private video: HTMLVideoElement;
  private cueIndex = 0;
  private combo = 0;
  private enemyHp = 100;
  private playerHp = 100;
  private rafId = 0;
  private activeCue: Cue | null = null;
  private windowTimer = 0;
  private mashCount = 0;
  private started = false;
  private finished = false;

  constructor(cfg: PlayableConfig) {
    this.cfg = cfg;
    this.video = $("video") as HTMLVideoElement;
    this.video.src = cfg.videoSrc;
    if (cfg.poster) this.video.poster = cfg.poster;
    $("stage").dataset.fit = cfg.videoFit;

    this.bindIntro();
    this.bindInputs();
    this.setCtaTargets();
    // Safety net: if the clip runs to its end, wrap up on a win.
    this.video.addEventListener("ended", () => this.finish(true));
  }

  // ---------- intro / lifecycle ----------

  private bindIntro() {
    $("btn-start").addEventListener("click", () => this.start());
    $("btn-retry").addEventListener("click", () => this.restart());
  }

  private setCtaTargets() {
    const cta = $("cta") as HTMLAnchorElement;
    cta.href = this.cfg.ctaUrl;
    cta.querySelector(".cta__text")!.textContent = this.cfg.ctaLabel;

    // End card: tickets CTA + trailer thumbnail
    const tickets = $("btn-tickets") as HTMLAnchorElement;
    tickets.href = this.cfg.ticketsUrl;
    tickets.textContent = this.cfg.ticketsLabel;

    const endcard = $("endcard") as HTMLAnchorElement;
    endcard.href = this.cfg.trailerUrl;

    const trailer = $("trailer-video") as HTMLVideoElement;
    trailer.src = this.cfg.trailerSrc;
  }

  start() {
    if (this.started) return;
    this.started = true;
    this.finished = false;
    $("screen-intro").setAttribute("hidden", "");
    this.cueIndex = 0;
    this.combo = 0;
    this.enemyHp = 100;
    this.playerHp = 100;
    this.updateHealth();
    // Reset transient HUD + effects so a retry starts clean.
    const combo = $("combo");
    combo.setAttribute("hidden", "");
    $("combo-num").textContent = "0";
    this.clearSlow();
    this.video.playbackRate = 1;
    this.video.preservesPitch = true;
    this.video.classList.remove("stage__video--frozen");
    $("ko-splash").setAttribute("hidden", "");
    this.beginPlayback();
    // Attempt sound after the user gesture (ad networks require muted autoplay,
    // but a tap lets us unmute for impact).
    this.video.muted = false;
    this.video.volume = this.cfg.volume;
    this.video.play().catch(() => {
      this.video.muted = true;
      this.video.play();
    });
  }

  restart() {
    $("screen-outro").setAttribute("hidden", "");
    const trailer = $("trailer-video") as HTMLVideoElement;
    trailer.pause();
    this.started = false;
    this.video.currentTime = 0;
    this.start();
  }

  // ---------- core cue loop ----------
  //
  // Playback is CONTINUOUS: the video plays, freezes at each cue's pauseAt,
  // and on a successful input resumes straight through the action into the
  // next cue (or plays out to the end). A cue's `playFrom` is only used to
  // seek when it sits notably ahead of the current position — that lets us
  // stitch non-adjacent trailer segments if we ever need to.

  private beginPlayback() {
    this.cueIndex = 0;
    const first = this.cfg.cues[0];
    this.video.currentTime = first ? first.playFrom : 0;
    this.hideQte();
    this.video.play();
    this.watchForCue();
  }

  private watchForCue() {
    cancelAnimationFrame(this.rafId);
    const cue = this.cfg.cues[this.cueIndex];
    const tick = () => {
      if (cue) {
        // Ramp into slow motion as we approach the freeze point: playback
        // rate and audio pitch drop, and the frame grades + vignettes. Lead
        // is per-cue so rapid beats snap and key beats slow dramatically.
        const lead = cue.slowLead ?? this.cfg.slowLead ?? SLOW_LEAD;
        const remaining = cue.pauseAt - this.video.currentTime;
        if (lead > 0 && remaining <= lead && remaining > 0) {
          const p = remaining / lead; // 1 -> 0 as we approach
          // Visual grade only — we deliberately DON'T touch playbackRate, since
          // changing a video's rate forces mobile decoders to re-sync and lags.
          // Back-load the grade so it peaks right as the freeze + UI hit.
          this.setSlow(Math.pow(1 - p, 2.5));
        }
        if (this.video.currentTime >= cue.pauseAt) {
          this.video.pause();
          this.openQte(cue);
          return;
        }
      } else if (this.video.ended || this.video.currentTime >= this.video.duration - 0.1) {
        // No more cues — let the final action play out, then finish.
        return this.finish(true);
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private resumeAfterCue() {
    this.hideQte();
    const next = this.cfg.cues[this.cueIndex];
    // Skip a gap only if the next beat starts clearly ahead of where we are.
    if (next && next.playFrom - this.video.currentTime > 0.3) {
      this.video.currentTime = next.playFrom;
    }
    this.clearSlow();
    this.cameraShake();
    this.resumePlayback(); // snap back to full speed (reliable, no rate thrash)
    this.watchForCue();
  }

  // ---------- bullet-time helpers ----------

  private setSlow(intensity: number) {
    const stage = $("stage");
    stage.classList.add("stage--slowmo");
    stage.style.setProperty("--slow", intensity.toFixed(3));
  }
  private clearSlow() {
    const stage = $("stage");
    stage.classList.remove("stage--slowmo");
    stage.style.setProperty("--slow", "0");
  }
  private resumePlayback() {
    // Snap straight back to full speed — a single rate change avoids the
    // media stalls that per-frame rate ramps caused.
    this.video.preservesPitch = true;
    this.video.playbackRate = 1;
    const p = this.video.play();
    // On mobile a play() can be rejected transiently; retry once so the clip
    // doesn't get stuck paused mid-sequence.
    if (p && typeof p.catch === "function") {
      p.catch(() => {
        window.setTimeout(() => this.video.play().catch(() => {}), 60);
      });
    }
  }
  private cameraShake() {
    const s = document.querySelector(".stage__screen") as El | null;
    if (!s) return;
    s.classList.remove("shake");
    void s.getBoundingClientRect();
    s.classList.add("shake");
  }

  private openQte(cue: Cue) {
    this.activeCue = cue;
    this.mashCount = 0;

    const qte = $("qte");
    qte.removeAttribute("hidden");
    $("qte-glyph").textContent = cue.glyph;
    $("qte-label").textContent = cue.label;
    qte.dataset.input = cue.input;

    // Swipe cues get the animated directional affordance; tap/hold/mash keep
    // the pressable button.
    const isSwipe = cue.input.startsWith("swipe");
    qte.dataset.mode = isSwipe ? "swipe" : "button";
    if (isSwipe) {
      const dir = cue.input.replace("swipe-", "").toUpperCase();
      $("qte-hint").textContent = `SWIPE ${dir} TO ${cue.label}`;
    } else if (cue.input === "mash") {
      $("qte-hint").textContent = `TAP FAST TO ${cue.label}`;
    } else {
      $("qte-hint").textContent = `TAP TO ${cue.label}`;
    }

    this.video.classList.add("stage__video--frozen");
    this.setSlow(1); // hold full grade/vignette while frozen
    this.flash("hit"); // clean white pop as the moment locks in

    const windowMs = cue.windowMs * this.cfg.difficulty;
    this.startRing(windowMs);

    clearTimeout(this.windowTimer);
    this.windowTimer = window.setTimeout(() => this.resolve(false), windowMs);
  }

  private startRing(windowMs: number) {
    const ring = $("qte-ring-progress") as unknown as SVGCircleElement;
    const len = 2 * Math.PI * 46;
    ring.style.strokeDasharray = `${len}`;
    ring.style.transition = "none";
    ring.style.strokeDashoffset = "0";
    // Force reflow so the transition restarts cleanly.
    void (ring as unknown as HTMLElement).getBoundingClientRect();
    ring.style.transition = `stroke-dashoffset ${windowMs}ms linear`;
    ring.style.strokeDashoffset = `${len}`;
  }

  // ---------- input handling ----------

  private bindInputs() {
    const surface = $("qte");
    let sx = 0;
    let sy = 0;

    const pointerDown = (x: number, y: number) => {
      sx = x;
      sy = y;
      // First in-game touch unmutes (covers the auto-start-muted path).
      if (this.video.muted) {
        this.video.muted = false;
        this.video.volume = this.cfg.volume;
      }
      if (this.activeCue?.input === "mash") this.registerMash();
    };
    const pointerUp = (x: number, y: number) => {
      const cue = this.activeCue;
      if (!cue) return;
      let dx = x - sx;
      let dy = y - sy;
      // When the stage is rotated 90° for forced-landscape, map the screen-space
      // swipe back into the stage's own axes so directions stay correct.
      if ($("stage").dataset.rotated === "1") {
        const rdx = dy;
        const rdy = -dx;
        dx = rdx;
        dy = rdy;
      }
      this.evaluateGesture(cue.input, dx, dy);
    };

    surface.addEventListener("touchstart", (e) => {
      const t = e.changedTouches[0];
      pointerDown(t.clientX, t.clientY);
    }, { passive: true });
    surface.addEventListener("touchend", (e) => {
      const t = e.changedTouches[0];
      pointerUp(t.clientX, t.clientY);
    }, { passive: true });

    surface.addEventListener("mousedown", (e) => pointerDown(e.clientX, e.clientY));
    surface.addEventListener("mouseup", (e) => pointerUp(e.clientX, e.clientY));
  }

  private registerMash() {
    const cue = this.activeCue;
    if (!cue || cue.input !== "mash") return;
    this.mashCount++;
    this.bumpButton();
    if (this.mashCount >= (cue.mashTarget ?? 5)) this.resolve(true);
  }

  private evaluateGesture(input: QteInput, dx: number, dy: number) {
    if (input === "mash") return; // handled on each down
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    const THRESH = 24;
    let ok = false;

    switch (input) {
      case "tap":
      case "hold":
        ok = absX < THRESH && absY < THRESH;
        break;
      case "swipe-left":
        ok = dx < -THRESH && absX > absY;
        break;
      case "swipe-right":
        ok = dx > THRESH && absX > absY;
        break;
      case "swipe-up":
        ok = dy < -THRESH && absY > absX;
        break;
      case "swipe-down":
        ok = dy > THRESH && absY > absX;
        break;
    }
    if (ok) this.resolve(true);
  }

  // ---------- resolution ----------

  private resolve(success: boolean) {
    if (!this.activeCue) return;
    const cue = this.activeCue;
    this.activeCue = null;
    clearTimeout(this.windowTimer);
    this.hideQte();

    if (success) {
      this.combo++;
      this.showCombo();
      if (cue.damage) {
        this.enemyHp = Math.max(0, this.enemyHp - cue.damage);
        this.updateHealth();
      }
      this.flash("success");
      this.cueIndex++;
      // Always resume — after the final beat there are no more cues, so the
      // video plays through to the end (the K.O. payoff) and then finishes.
      this.resumeAfterCue();
    } else {
      this.combo = 0;
      this.playerHp = Math.max(0, this.playerHp - 34);
      this.updateHealth();
      this.flash("fail");
      this.finish(false);
    }
  }

  private finish(win: boolean) {
    if (this.finished) return;
    this.finished = true;
    cancelAnimationFrame(this.rafId);
    this.clearSlow();
    this.video.playbackRate = 1;
    this.video.pause();

    if (win) {
      // Slam the K.O. onto the frozen last frame, then reveal the end card.
      this.showKoSplash(() => this.showEndCard(true));
    } else {
      this.showEndCard(false);
    }
  }

  private showKoSplash(done: () => void) {
    const ko = $("ko-splash");
    ko.removeAttribute("hidden");
    ko.classList.remove("ko-splash--go");
    void ko.getBoundingClientRect();
    ko.classList.add("ko-splash--go");
    this.cameraShake();
    window.setTimeout(() => {
      ko.setAttribute("hidden", "");
      done();
    }, 1600);
  }

  private showEndCard(win: boolean) {
    const outro = $("screen-outro");
    outro.removeAttribute("hidden");
    $("outro-title").textContent = win ? "YOU WIN" : "TRY AGAIN";
    (outro as El).dataset.win = String(win);

    // Start the end-card trailer thumbnail playing from the top, with sound.
    // We're inside a user-gesture chain (the last tap), so unmute should be
    // allowed; fall back to muted if the browser blocks it.
    const trailer = $("trailer-video") as HTMLVideoElement;
    trailer.currentTime = 0;
    trailer.muted = false;
    trailer.volume = this.cfg.volume;
    trailer.play().catch(() => {
      trailer.muted = true;
      trailer.play().catch(() => {});
    });
  }

  // ---------- ui helpers ----------

  private hideQte() {
    $("qte").setAttribute("hidden", "");
    this.video.classList.remove("stage__video--frozen");
  }

  private bumpButton() {
    const b = $("qte-button");
    b.classList.remove("qte__button--bump");
    void b.getBoundingClientRect();
    b.classList.add("qte__button--bump");
  }

  private showCombo() {
    if (this.combo < 2) return;
    const c = $("combo");
    c.removeAttribute("hidden");
    $("combo-num").textContent = "×" + this.combo;
    c.classList.remove("combo--pop");
    void c.getBoundingClientRect();
    c.classList.add("combo--pop");
  }

  private updateHealth() {
    ($("hp-player") as El).style.width = `${this.playerHp}%`;
    ($("hp-enemy") as El).style.width = `${this.enemyHp}%`;
  }

  private flash(kind: "success" | "fail") {
    const f = $("flash");
    f.dataset.kind = kind;
    f.classList.remove("flash--on");
    void f.getBoundingClientRect();
    f.classList.add("flash--on");
  }
}
