// preview-panel.js — animation preview: loops through all frames at ms/frame.
import { state, SIZE } from "./state.js";
import { t } from "./i18n.js";

const canvas = document.getElementById("preview");
const ctx = canvas.getContext("2d");
const SCALE = canvas.width / SIZE; // 128/32 = 4

let playing = false;
let frameIndex = 0;
let lastSwitch = 0;
let scale = SCALE; // ×4 zoomed by default; 1 = actual cursor size, centered
let lastDrawn = null; // so the size toggle can redraw whatever is on screen

function drawFrame(pixels) {
  lastDrawn = pixels;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const off = scale === 1 ? (canvas.width - SIZE) / 2 : 0;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4;
      if (pixels[i + 3] === 0) continue;
      ctx.fillStyle = `rgba(${pixels[i]},${pixels[i + 1]},${pixels[i + 2]},${pixels[i + 3] / 255})`;
      ctx.fillRect(off + x * scale, off + y * scale, scale, scale);
    }
  }
}

function tick(now) {
  if (!playing) return;
  if (now - lastSwitch >= state.msPerFrame) {
    frameIndex = (frameIndex + 1) % state.frames.length;
    drawFrame(state.frames[frameIndex]);
    lastSwitch = now;
  }
  requestAnimationFrame(tick);
}

export function initPreviewPanel() {
  const btn = document.getElementById("btn-play");
  // ×4 / 1:1 size toggle — a module-local view preference, not shared state
  const btnZoom = document.getElementById("preview-zoom");
  const btnActual = document.getElementById("preview-actual");
  const setScale = (s) => {
    scale = s;
    btnZoom.classList.toggle("active", s !== 1);
    btnActual.classList.toggle("active", s === 1);
    if (lastDrawn) drawFrame(lastDrawn); // works mid-playback too
  };
  btnZoom.addEventListener("click", () => setScale(SCALE));
  btnActual.addEventListener("click", () => setScale(1));
  // ms/frame is shared state: preview playback and the .ani export both use it
  const msInput = document.getElementById("frame-ms");
  msInput.value = state.msPerFrame;
  msInput.addEventListener("change", () => state.setMsPerFrame(Number(msInput.value)));
  state.addEventListener("timing", () => { msInput.value = state.msPerFrame; });
  const syncBtn = () => { btn.textContent = t(state.lang, playing ? "stop" : "loop"); };
  state.addEventListener("lang", syncBtn);
  syncBtn();
  btn.addEventListener("click", () => {
    playing = !playing;
    syncBtn();
    if (playing) {
      frameIndex = state.activeFrame;
      lastSwitch = performance.now();
      requestAnimationFrame(tick);
    } else {
      drawFrame(state.pixels); // show the current frame when stopped
    }
  });
  // follow edits live while not playing
  const syncStill = () => { if (!playing) drawFrame(state.pixels); };
  state.addEventListener("pixels", syncStill);
  state.addEventListener("frames", syncStill);
  drawFrame(state.pixels);
}
