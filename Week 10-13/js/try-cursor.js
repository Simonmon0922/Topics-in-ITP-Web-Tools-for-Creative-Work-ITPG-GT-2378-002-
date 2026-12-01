// try-cursor.js — "Try cursor": use the artwork as the live page cursor.
// Scope is this page's viewport only — leaving the window restores the OS
// cursor (CSS `cursor: url(...)`, supported by Chrome and Safari engines).
// Animation: CSS cursors don't play animated images, so multi-frame projects
// are simulated by swapping the cursor image on a timer at state.msPerFrame.
import { state, SIZE } from "./state.js";

/** One frame's RGBA bytes → a PNG data URI (pure; no DOM state, no events).
 *  Kept standalone so the future "cursor code for your own site" export can
 *  reuse it unchanged. */
export function frameToPngUri(pixels) {
  const c = document.createElement("canvas");
  c.width = SIZE;
  c.height = SIZE;
  c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(pixels), SIZE, SIZE), 0, 0);
  return c.toDataURL("image/png");
}

/** CSS that applies one frame as the page-wide cursor (with the hotspot). */
export function cursorRule(uri, hx, hy) {
  return `* { cursor: url("${uri}") ${hx} ${hy}, auto !important; }`;
}

let active = false;
let uris = [];      // one PNG data URI per frame, rebuilt when the artwork changes
let frameIdx = 0;
let timer = null;
let styleEl = null; // the injected <style>; rewriting its text swaps the frame

function applyFrame() {
  const [hx, hy] = state.hotspot;
  styleEl.textContent = cursorRule(uris[frameIdx], hx, hy);
}

function rebuild() {
  if (!active) return;
  uris = state.frames.map(frameToPngUri);
  frameIdx = Math.min(frameIdx, uris.length - 1);
  applyFrame();
  restartTimer();
}

function restartTimer() {
  clearInterval(timer);
  timer = null;
  if (uris.length < 2) return; // a single frame needs no animation
  timer = setInterval(() => {
    frameIdx = (frameIdx + 1) % uris.length;
    applyFrame();
  }, state.msPerFrame);
}

function start() {
  active = true;
  styleEl = document.createElement("style");
  document.head.appendChild(styleEl);
  frameIdx = state.activeFrame; // start the loop on the frame being edited
  rebuild();
}

function stop() {
  active = false;
  clearInterval(timer);
  timer = null;
  styleEl?.remove();
  styleEl = null;
  uris = [];
}

export function initTryCursor() {
  const btn = document.getElementById("btn-try-cursor");
  btn.addEventListener("click", () => {
    if (active) stop(); else start();
    btn.classList.toggle("active", active);
  });
  // Live while trying: edits, frame ops, hotspot moves and speed changes all
  // show up in the cursor immediately (rebuild is a no-op when inactive).
  for (const ev of ["pixels", "frames", "hotspot"]) state.addEventListener(ev, rebuild);
  state.addEventListener("timing", restartTimer);
}
