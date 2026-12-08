// state.js — the single source of truth. Panels only ever talk to this object;
// panel modules never import each other.
// Usage: import { state } from "./state.js";
//        state.addEventListener("frames", render);  // subscribe
//        state.setPixel(x, y);                       // mutate (broadcasts internally)

export const SIZE = 32; // standard cursor size, 32×32

class AppState extends EventTarget {
  constructor() {
    super();
    this.frames = [this.#blankFrame()]; // each frame = RGBA bytes (32*32*4)
    this.activeFrame = 0;
    this.currentColor = [0, 0, 0, 255]; // RGBA
    this.usedColors = [];   // recent colors: last painted first, max 8
    this.tool = "paint";    // "paint" | "eraser" | "pick" | "hotspot" | "select"
    this.brushSize = 1;     // 1–3 px square, shared by PAINT and ERASER; a UI preference, not project data
    this.hotspot = [0, 0];  // cursor hotspot (click point), written into .cur exports
    this.msPerFrame = 120;  // per-frame duration in ms: shared by preview playback and .ani export
    this.projectName = "";
    // UI language ("en" | "zh") — an app preference, not project data: it has
    // its own localStorage key and is never part of project save/undo.
    this.lang = localStorage.getItem("anicur-lang") || "en";
    // UI theme — same kind of app preference as lang; it lives in state (not
    // just main.js) because the canvas re-renders its board tint on change.
    this.theme = localStorage.getItem("anicur-theme") || "teal";
    // Undo/redo: stacks of "before" snapshots. One drag stroke = one snapshot
    // (panels call checkpoint() at stroke start); one-shot ops like add/dup/
    // delete frame, import and New checkpoint inside their own methods.
    this.undoStack = [];
    this.redoStack = [];
  }

  #blankFrame() {
    return new Uint8ClampedArray(SIZE * SIZE * 4); // all 0 = fully transparent
  }

  #emit(type) {
    this.dispatchEvent(new Event(type));
  }

  // ---- undo / redo ----
  // Snapshots hold the artwork only (frames, active frame, hotspot, frame rate,
  // name); the recent-colors row is a memory, so it deliberately doesn't rewind.
  #snapshot() {
    return {
      frames: this.frames.map((f) => new Uint8ClampedArray(f)),
      activeFrame: this.activeFrame,
      hotspot: [...this.hotspot],
      msPerFrame: this.msPerFrame,
      projectName: this.projectName, // import renames the project; undo must rename back
    };
  }

  #restore(s) {
    this.frames = s.frames;
    this.activeFrame = s.activeFrame;
    this.hotspot = s.hotspot;
    this.msPerFrame = s.msPerFrame;
    this.projectName = s.projectName;
    this.#emit("frames");
    this.#emit("hotspot");
    this.#emit("timing");
  }

  /** Call before a group of changes: saves a "before" snapshot, clears redo */
  checkpoint() {
    this.undoStack.push(this.#snapshot());
    if (this.undoStack.length > 50) this.undoStack.shift(); // keep at most 50 steps
    this.redoStack = [];
    this.#emit("history");
  }

  undo() {
    if (!this.undoStack.length) return;
    this.redoStack.push(this.#snapshot());
    this.#restore(this.undoStack.pop());
    this.#emit("history");
  }

  redo() {
    if (!this.redoStack.length) return;
    this.undoStack.push(this.#snapshot());
    this.#restore(this.redoStack.pop());
    this.#emit("history");
  }

  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }

  // ---- pixels ----
  get pixels() {
    return this.frames[this.activeFrame];
  }

  /** Next frame's pixels (for the onion skin); null on the last frame */
  get nextPixels() {
    return this.frames[this.activeFrame + 1] ?? null;
  }

  setPixel(x, y) {
    // Brush: a brushSize×brushSize square. Odd sizes center on the clicked
    // cell; the even size (2) extends right/down from it.
    const off = Math.floor((this.brushSize - 1) / 2);
    const erase = this.tool === "eraser";
    const [r, g, b, a] = this.currentColor;
    const p = this.pixels;
    let touched = false;
    for (let dy = 0; dy < this.brushSize; dy++) {
      for (let dx = 0; dx < this.brushSize; dx++) {
        const tx = x - off + dx, ty = y - off + dy;
        if (tx < 0 || ty < 0 || tx >= SIZE || ty >= SIZE) continue;
        const i = (ty * SIZE + tx) * 4;
        if (erase) {
          p[i] = p[i + 1] = p[i + 2] = p[i + 3] = 0;
        } else {
          p[i] = r; p[i + 1] = g; p[i + 2] = b; p[i + 3] = a;
        }
        touched = true;
      }
    }
    if (!touched) return; // whole brush square off-canvas
    if (!erase) this.#recordUsed(); // "used" = actually painted with (erase/pick don't count)
    this.#emit("pixels");
  }

  getPixel(x, y) {
    const i = (y * SIZE + x) * 4;
    const p = this.pixels;
    return [p[i], p[i + 1], p[i + 2], p[i + 3]];
  }

  /** Stamp a copied block with its top-left at (dx, dy), clipped at the edges.
   *  Transparent pixels in the block are skipped (stamp semantics), so pasting
   *  a region with transparent background can't erase artwork underneath. */
  blit(dx, dy, { w, h, pixels }) {
    this.checkpoint(); // one paste = one undo step
    const p = this.pixels;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const tx = dx + x, ty = dy + y;
        if (tx < 0 || ty < 0 || tx >= SIZE || ty >= SIZE) continue;
        const s = (y * w + x) * 4;
        if (pixels[s + 3] === 0) continue;
        const t = (ty * SIZE + tx) * 4;
        p[t] = pixels[s]; p[t + 1] = pixels[s + 1];
        p[t + 2] = pixels[s + 2]; p[t + 3] = pixels[s + 3];
      }
    }
    this.#emit("pixels");
  }

  /** Clear (make transparent) every pixel in the inclusive cell rect. */
  clearRegion(x0, y0, x1, y1) {
    this.checkpoint(); // one delete = one undo step
    const p = this.pixels;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++)
        p.fill(0, (y * SIZE + x) * 4, (y * SIZE + x) * 4 + 4);
    this.#emit("pixels");
  }

  // ---- frames ----
  addFrame() {
    this.checkpoint();
    this.frames.splice(this.activeFrame + 1, 0, this.#blankFrame());
    this.activeFrame++;
    this.#emit("frames");
  }

  dupFrame() {
    this.checkpoint();
    this.frames.splice(this.activeFrame + 1, 0, new Uint8ClampedArray(this.pixels));
    this.activeFrame++;
    this.#emit("frames");
  }

  deleteFrame() {
    if (this.frames.length === 1) return; // always keep at least one frame
    this.checkpoint();
    this.frames.splice(this.activeFrame, 1);
    this.activeFrame = Math.min(this.activeFrame, this.frames.length - 1);
    this.#emit("frames");
  }

  setActive(i) {
    if (i < 0 || i >= this.frames.length) return;
    this.activeFrame = i;
    this.#emit("frames");
  }

  // ---- tools and colors ----
  setColor(rgba) {
    this.currentColor = rgba;
    this.#emit("color");
  }

  setTool(tool) {
    this.tool = tool;
    this.#emit("tool");
  }

  setBrushSize(n) {
    this.brushSize = Math.max(1, Math.min(3, n | 0));
    this.#emit("tool"); // tool buttons and brush buttons share one sync event
  }

  // Record the current color into the recent row: dedupe, insert first, keep 8.
  // A drag stroke calls this per pixel, but we return early when the color is
  // already at the front, so it doesn't spam events.
  #recordUsed() {
    const c = this.currentColor;
    const same = (u) => u[0] === c[0] && u[1] === c[1] && u[2] === c[2] && u[3] === c[3];
    if (this.usedColors[0] && same(this.usedColors[0])) return;
    this.usedColors = [[...c], ...this.usedColors.filter((u) => !same(u))].slice(0, 8);
    this.#emit("used");
  }

  setLang(lang) {
    this.lang = lang;
    localStorage.setItem("anicur-lang", lang);
    this.#emit("lang");
  }

  setTheme(theme) {
    this.theme = theme;
    localStorage.setItem("anicur-theme", theme);
    this.#emit("theme");
  }

  setMsPerFrame(ms) {
    this.msPerFrame = Math.max(20, Math.round(ms) || 120);
    this.#emit("timing");
  }

  setHotspot(x, y) {
    this.hotspot = [
      Math.max(0, Math.min(SIZE - 1, x)),
      Math.max(0, Math.min(SIZE - 1, y)),
    ];
    this.#emit("hotspot");
  }

  /** Apply a decoded .cur/.ani import, replacing the project (snapshot first, so Ctrl+Z works) */
  importProject({ frames, hotspot, msPerFrame }) {
    this.checkpoint();
    this.frames = frames;
    this.activeFrame = 0;
    this.hotspot = hotspot;
    if (msPerFrame) this.msPerFrame = msPerFrame;
    this.#emit("frames");
    this.#emit("hotspot");
    this.#emit("timing");
  }

  // ---- project save/load ----
  // Multi-slot localStorage, Excalidraw-style: "anicur-projects" holds a
  // {name: projectData} map (pure frontend, no login, no server). The pre-v0.9
  // single-slot "anicur-project" key is migrated in on first read and left in
  // place, so downgrading never loses data.
  #readStore() {
    const store = JSON.parse(localStorage.getItem("anicur-projects") || "{}");
    const legacy = localStorage.getItem("anicur-project");
    if (legacy && !Object.keys(store).length) {
      const data = JSON.parse(legacy);
      store[data.name || "untitled"] = data;
      localStorage.setItem("anicur-projects", JSON.stringify(store));
    }
    return store;
  }

  #projectData() {
    return {
      name: this.projectName,
      frames: this.frames.map((f) => Array.from(f)),
      hotspot: this.hotspot,
      msPerFrame: this.msPerFrame,
      usedColors: this.usedColors,
      savedAt: Date.now(),
    };
  }

  #applyProject(data) {
    this.projectName = data.name || "";
    this.frames = data.frames.map((a) => new Uint8ClampedArray(a));
    this.hotspot = data.hotspot || [0, 0]; // older saves don't have this field
    this.msPerFrame = data.msPerFrame || 120;
    this.usedColors = data.usedColors || [];
    this.activeFrame = 0;
    this.#emit("frames");
    this.#emit("timing"); // sync the ms/frame input to the restored value
    this.#emit("used");
  }

  /** Save under the current project name ("untitled" when blank). */
  save() {
    if (!this.projectName) this.projectName = "untitled";
    const store = this.#readStore();
    store[this.projectName] = this.#projectData();
    localStorage.setItem("anicur-projects", JSON.stringify(store));
    this.#emit("projects");
    return this.projectName;
  }

  /** Saved projects, newest first: [{name, savedAt}] */
  listProjects() {
    return Object.values(this.#readStore())
      .map((d) => ({ name: d.name || "untitled", savedAt: d.savedAt || 0 }))
      .sort((a, b) => b.savedAt - a.savedAt);
  }

  loadProject(name) {
    const data = this.#readStore()[name];
    if (!data) return false;
    this.checkpoint(); // loading replaces the artwork — make it undoable
    this.#applyProject(data);
    return true;
  }

  deleteProject(name) {
    const store = this.#readStore();
    delete store[name];
    localStorage.setItem("anicur-projects", JSON.stringify(store));
    this.#emit("projects");
  }

  /** Startup restore: most recently saved project, if any. */
  load() {
    const latest = this.listProjects()[0];
    if (!latest) return false;
    this.#applyProject(this.#readStore()[latest.name]);
    return true;
  }

  reset() {
    this.checkpoint();
    this.frames = [this.#blankFrame()];
    this.activeFrame = 0;
    this.hotspot = [0, 0];
    this.msPerFrame = 120;
    this.usedColors = [];
    this.projectName = "";
    this.#emit("frames");
    this.#emit("used");
  }
}

export const state = new AppState();
