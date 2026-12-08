// sequence-panel.js — the frame timeline: one thumbnail per frame, click to
// jump, ＋ tile to add. Reads frames from state and calls setActive/addFrame;
// like every panel it never imports another panel.
import { state, SIZE } from "./state.js";
import { t } from "./i18n.js";

const strip = document.getElementById("seq-strip");

function drawThumb(canvas, pixels) {
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4;
      if (pixels[i + 3] === 0) continue;
      ctx.fillStyle = `rgba(${pixels[i]},${pixels[i + 1]},${pixels[i + 2]},${pixels[i + 3] / 255})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

function rebuild() {
  strip.textContent = "";
  state.frames.forEach((pixels, i) => {
    const tile = document.createElement("button");
    tile.className = "seq-tile" + (i === state.activeFrame ? " active" : "");
    tile.dataset.tip = t(state.lang, "seqTileTitle").replace("{i}", i + 1);
    const c = document.createElement("canvas");
    c.width = SIZE;
    c.height = SIZE;
    drawThumb(c, pixels);
    const num = document.createElement("span");
    num.textContent = i + 1;
    tile.append(c, num);
    tile.addEventListener("click", () => state.setActive(i));
    strip.appendChild(tile);
  });
  const add = document.createElement("button");
  add.className = "seq-tile seq-add";
  add.textContent = "＋";
  add.dataset.tip = t(state.lang, "seqAddTitle");
  add.addEventListener("click", () => state.addFrame());
  strip.appendChild(add);
}

function repaintActive() {
  // strokes only ever touch the active frame, so redraw just that thumbnail
  const tile = strip.children[state.activeFrame];
  if (tile) drawThumb(tile.querySelector("canvas"), state.pixels);
}

export function initSequencePanel() {
  state.addEventListener("frames", rebuild); // count, order and active frame may all change
  state.addEventListener("pixels", repaintActive);
  state.addEventListener("lang", rebuild); // tooltips are translated
  rebuild();
}
