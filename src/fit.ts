/**
 * Scales the fixed 960x640 authoring canvas to fit the host slot.
 *
 * Forced landscape: if the device is in portrait (taller than wide), the stage
 * is rotated 90° so the horizontal game fills the screen sideways. When the
 * user turns the phone to landscape the rotation drops away automatically.
 * The rotation state is written to the stage's `data-rotated` attribute so the
 * input layer can remap swipe directions.
 */
const BASE_W = 960;
const BASE_H = 640;

export function fitStage() {
  const stage = document.getElementById("stage");
  if (!stage) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const portrait = vh > vw;

  if (portrait) {
    // Screen height maps to the stage width, screen width to the stage height.
    const scale = Math.min(vh / BASE_W, vw / BASE_H);
    stage.style.transform = `translate(-50%, -50%) rotate(90deg) scale(${scale})`;
    stage.dataset.rotated = "1";
  } else {
    const scale = Math.min(vw / BASE_W, vh / BASE_H);
    stage.style.transform = `translate(-50%, -50%) scale(${scale})`;
    stage.dataset.rotated = "0";
  }
}
