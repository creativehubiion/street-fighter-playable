/**
 * ============================================================
 *  PLAYABLE AUTHORING TOOL
 * ============================================================
 *  Frame-accurate scrubber for the trailer clip. Drop numbered
 *  anchor markers on exact frames, then export them as JSON to
 *  hand back for wiring into the playable timeline.
 * ============================================================
 */

const FPS = 24000 / 1001; // 23.976
const STORE_KEY = "sf_playable_markers_v1";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const v = $("v") as unknown as HTMLVideoElement;
const seek = $("seek") as unknown as HTMLInputElement;
const speed = $("speed") as unknown as HTMLSelectElement;

interface Marker {
  n: number;
  t: number; // seconds
  frame: number;
  tc: string; // timecode HH:MM:SS:FF
}

let markers: Marker[] = load();

// ---------- time helpers ----------

function frameOf(t: number): number {
  return Math.floor(t * FPS + 1e-4);
}
function timecode(t: number): string {
  const f = frameOf(t);
  const ff = f % Math.round(FPS);
  const totalSec = Math.floor(f / Math.round(FPS));
  const s = totalSec % 60;
  const m = Math.floor(totalSec / 60) % 60;
  const h = Math.floor(totalSec / 3600);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${p(h)}:${p(m)}:${p(s)}:${p(ff)}`;
}
function seekToFrame(frame: number) {
  const clamped = Math.max(0, Math.min(frame, frameOf(v.duration || 0)));
  // Land in the middle of the target frame so the browser doesn't round down.
  v.currentTime = (clamped + 0.5) / FPS;
}

// ---------- render ----------

function updateReadout() {
  const t = v.currentTime;
  $("tc").textContent = timecode(t);
  $("frame").textContent = `frame ${frameOf(t)}`;
  $("secs").textContent = `${t.toFixed(3)}s`;
  if (v.duration) {
    seek.value = String(Math.round((t / v.duration) * 1000));
  }
  const here = frameOf(t);
  const on = markers.find((m) => m.frame === here);
  const flag = $("onmarker");
  if (on) {
    flag.textContent = `▼ Anchor ${on.n}`;
    flag.removeAttribute("hidden");
  } else {
    flag.setAttribute("hidden", "");
  }
}

function renderTicks() {
  const ticks = $("ticks");
  ticks.innerHTML = "";
  if (!v.duration) return;
  for (const m of markers) {
    const tick = document.createElement("div");
    tick.className = "tick";
    tick.style.left = `${(m.t / v.duration) * 100}%`;
    tick.title = `Anchor ${m.n} — ${m.tc}`;
    tick.textContent = String(m.n);
    tick.onclick = () => seekToFrame(m.frame);
    ticks.appendChild(tick);
  }
}

function renderList() {
  const list = $("mlist");
  list.innerHTML = "";
  markers.sort((a, b) => a.t - b.t).forEach((m, i) => {
    m.n = i + 1; // renumber in chronological order
    const li = document.createElement("li");
    li.innerHTML = `
      <span class="badge">${m.n}</span>
      <span class="mtc">${m.tc}</span>
      <span class="muted">${m.t.toFixed(3)}s · f${m.frame}</span>
      <span class="row-actions">
        <button data-seek="${m.frame}">Go</button>
        <button data-del="${m.frame}" class="danger">✕</button>
      </span>`;
    list.appendChild(li);
  });
  renderTicks();
}

// ---------- actions ----------

function addMarker() {
  const t = v.currentTime;
  const frame = frameOf(t);
  if (markers.some((m) => m.frame === frame)) return; // no dupes on same frame
  markers.push({ n: 0, t: frame / FPS, frame, tc: timecode(t) });
  save();
  renderList();
  updateReadout();
}
function removeMarker(frame: number) {
  markers = markers.filter((m) => m.frame !== frame);
  save();
  renderList();
  updateReadout();
}
function step(frames: number) {
  v.pause();
  setPlayLabel();
  seekToFrame(frameOf(v.currentTime) + frames);
}
function togglePlay() {
  if (v.paused) v.play();
  else v.pause();
  setPlayLabel();
}
function setPlayLabel() {
  $("playbtn").textContent = v.paused ? "▶ Play" : "⏸ Pause";
}

function exportJSON(): string {
  const out = markers
    .slice()
    .sort((a, b) => a.t - b.t)
    .map((m, i) => ({ n: i + 1, timecode: m.tc, seconds: +m.t.toFixed(3), frame: m.frame }));
  return JSON.stringify(out, null, 2);
}

// ---------- persistence ----------

function save() {
  localStorage.setItem(STORE_KEY, JSON.stringify(markers));
}
function load(): Marker[] {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) || "[]");
  } catch {
    return [];
  }
}

// ---------- wiring ----------

v.addEventListener("loadedmetadata", () => {
  renderList();
  updateReadout();
});
v.addEventListener("timeupdate", updateReadout);
v.addEventListener("seeked", updateReadout);
v.addEventListener("play", setPlayLabel);
v.addEventListener("pause", setPlayLabel);

seek.addEventListener("input", () => {
  if (!v.duration) return;
  v.currentTime = (Number(seek.value) / 1000) * v.duration;
});

speed.addEventListener("change", () => {
  v.playbackRate = Number(speed.value);
});

document.querySelector(".transport")!.addEventListener("click", (e) => {
  const btn = (e.target as HTMLElement).closest("button");
  if (!btn) return;
  switch (btn.dataset.act) {
    case "play": togglePlay(); break;
    case "prev": step(-1); break;
    case "next": step(1); break;
    case "back1s": step(-Math.round(FPS)); break;
    case "fwd1s": step(Math.round(FPS)); break;
    case "mark": addMarker(); break;
  }
});

document.querySelector(".markers__actions")!.addEventListener("click", async (e) => {
  const btn = (e.target as HTMLElement).closest("button");
  if (!btn) return;
  if (btn.dataset.act === "copy") {
    const json = exportJSON();
    try {
      await navigator.clipboard.writeText(json);
      btn.textContent = "Copied!";
      setTimeout(() => (btn.textContent = "Copy JSON"), 1200);
    } catch {
      // Fallback: dump to console so it can still be grabbed.
      console.log("[MARKERS]\n" + json);
      btn.textContent = "See console";
      setTimeout(() => (btn.textContent = "Copy JSON"), 1400);
    }
  }
  if (btn.dataset.act === "clear") {
    if (confirm("Clear all anchors?")) {
      markers = [];
      save();
      renderList();
      updateReadout();
    }
  }
});

$("mlist").addEventListener("click", (e) => {
  const btn = (e.target as HTMLElement).closest("button");
  if (!btn) return;
  if (btn.dataset.seek) seekToFrame(Number(btn.dataset.seek));
  if (btn.dataset.del) removeMarker(Number(btn.dataset.del));
});

window.addEventListener("keydown", (e) => {
  if ((e.target as HTMLElement).tagName === "SELECT") return;
  switch (e.key) {
    case " ": e.preventDefault(); togglePlay(); break;
    case "ArrowLeft": e.preventDefault(); step(e.shiftKey ? -Math.round(FPS) : -1); break;
    case "ArrowRight": e.preventDefault(); step(e.shiftKey ? Math.round(FPS) : 1); break;
    case "m": case "M": addMarker(); break;
  }
});

// Expose markers for tooling / quick inspection.
(window as unknown as { getMarkers: () => string }).getMarkers = exportJSON;
