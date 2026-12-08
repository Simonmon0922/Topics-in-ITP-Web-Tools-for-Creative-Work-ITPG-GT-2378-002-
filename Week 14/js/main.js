// main.js — entry point: top bar + panel init. Panels never import each other;
// everything goes through state.
import { state } from "./state.js";
import { initCanvasPanel } from "./canvas-panel.js";
import { initFrames } from "./frames.js";
import { initColorsPanel } from "./colors-panel.js";
import { initPreviewPanel } from "./preview-panel.js";
import { initSequencePanel } from "./sequence-panel.js";
import { initPanelLayout, syncPanelColumns } from "./panel-layout.js";
import { initTryCursor } from "./try-cursor.js";
import { initTooltip } from "./tooltip.js";
import { initTour, TOUR_DONE_KEY } from "./tour.js";
import { buildInstallerZip } from "./installer.js";
import { encodeCur } from "./encoder/cur.js";
import { encodeAni } from "./encoder/ani.js";
import { decodeCur } from "./decoder/cur.js";
import { decodeAni } from "./decoder/ani.js";
import { t } from "./i18n.js";

// ---- language toggle ----
// Static text carries data-i18n (textContent) / data-i18n-tip /
// data-i18n-placeholder attributes; dynamic strings (frame label, Loop/Stop,
// alerts) are translated at the point of use via t(state.lang, key).
function applyI18n() {
  const lang = state.lang;
  document.documentElement.lang = lang === "zh" ? "zh" : "en";
  for (const el of document.querySelectorAll("[data-i18n]"))
    el.textContent = t(lang, el.dataset.i18n);
  // hints live in data-tip (custom tooltip, v0.12), never in title — a title
  // attribute would pop the native bubble on top of ours
  for (const el of document.querySelectorAll("[data-i18n-tip]")) {
    el.dataset.tip = t(lang, el.dataset.i18nTip);
    // icon-only buttons have no text: the tooltip doubles as the accessible name
    if (!el.textContent.trim()) el.setAttribute("aria-label", el.dataset.tip);
  }
  for (const el of document.querySelectorAll("[data-i18n-placeholder]"))
    el.placeholder = t(lang, el.dataset.i18nPlaceholder);
  document.getElementById("btn-lang").textContent = t(lang, "langBtn");
}

document.getElementById("btn-lang").addEventListener("click", () => {
  state.setLang(state.lang === "zh" ? "en" : "zh");
});
state.addEventListener("lang", applyI18n);

// ---- top bar ----
const nameInput = document.getElementById("project-name");

nameInput.addEventListener("change", () => {
  state.projectName = nameInput.value;
});

document.getElementById("btn-save").addEventListener("click", () => {
  const name = state.save();
  nameInput.value = name; // a blank name becomes "untitled" on save
  alert(t(state.lang, "savedAlert").replace("{name}", name));
});

// ---- saved-projects dropdown ----
const btnProjects = document.getElementById("btn-projects");
const projectsList = document.getElementById("projects-list");

function renderProjects() {
  projectsList.textContent = "";
  const projects = state.listProjects();
  if (!projects.length) {
    const empty = document.createElement("div");
    empty.className = "projects-empty";
    empty.textContent = t(state.lang, "projectsEmpty");
    projectsList.appendChild(empty);
    return;
  }
  for (const { name } of projects) {
    const row = document.createElement("div");
    row.className = "projects-row";
    const load = document.createElement("button");
    load.className = "projects-load";
    load.textContent = name;
    load.dataset.tip = t(state.lang, "projectsLoadTitle");
    load.addEventListener("click", () => {
      state.loadProject(name);
      nameInput.value = state.projectName;
      projectsList.hidden = true;
    });
    const del = document.createElement("button");
    del.className = "projects-del";
    del.textContent = "✕";
    del.dataset.tip = t(state.lang, "projectsDelTitle");
    del.addEventListener("click", () => {
      if (confirm(t(state.lang, "projectsDelConfirm").replace("{name}", name)))
        state.deleteProject(name);
    });
    row.append(load, del);
    projectsList.appendChild(row);
  }
}

btnProjects.addEventListener("click", () => {
  projectsList.hidden = !projectsList.hidden;
  if (!projectsList.hidden) renderProjects();
});
state.addEventListener("projects", renderProjects);
// click anywhere else closes the dropdown
window.addEventListener("pointerdown", (e) => {
  if (!projectsList.hidden && !document.getElementById("projects-wrap").contains(e.target))
    projectsList.hidden = true;
});

// ---- File menu ----
const fileMenu = document.getElementById("file-menu");
document.getElementById("btn-file").addEventListener("click", () => {
  fileMenu.hidden = !fileMenu.hidden;
});
// choosing an action closes the menu; btn-projects stays (it opens the fly-out)
// and so does a projects ✕ (its confirm dialog shouldn't yank the menu away)
fileMenu.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b || b.id === "btn-projects" || b.classList.contains("projects-del")) return;
  fileMenu.hidden = true;
});
window.addEventListener("pointerdown", (e) => {
  if (!fileMenu.hidden && !document.getElementById("file-wrap").contains(e.target))
    fileMenu.hidden = true;
});

// ---- Tools menu: panel show/hide toggles (owner's pick, option A) ----
// Pure layout, like panel-layout: no other panel reacts to visibility, so this
// stays out of state. Stored as an app preference in its own localStorage key.
const toolsMenu = document.getElementById("tools-menu");
const HIDDEN_PANELS_KEY = "anicur-hidden-panels";
// v0.13: Sequence and Batch Select start hidden on EVERY load (owner's spec) —
// their visibility is session-only; the localStorage pref still covers Guide.
const SESSION_PANELS = new Set(["panel-sequence", "panel-batch"]);
const sessionShown = new Set();
function loadHiddenPanels() {
  try { return JSON.parse(localStorage.getItem(HIDDEN_PANELS_KEY)) || []; }
  catch { return []; }
}
function applyPanelVisibility() {
  const stored = loadHiddenPanels();
  for (const b of toolsMenu.querySelectorAll(".panel-toggle")) {
    const id = b.dataset.panel;
    const hidden = SESSION_PANELS.has(id) ? !sessionShown.has(id) : stored.includes(id);
    document.getElementById(id).hidden = hidden;
    b.classList.toggle("on", !hidden);
  }
  // v0.16: a newly shown panel becomes the rightmost column; a hidden one
  // leaves its column (no-op before initPanelLayout has run)
  syncPanelColumns();
}
function showSessionPanel(id) {
  sessionShown.add(id);
  applyPanelVisibility();
}
document.getElementById("btn-tools").addEventListener("click", () => {
  toolsMenu.hidden = !toolsMenu.hidden;
});
toolsMenu.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.classList.contains("panel-toggle")) {
    // toggles keep the menu open: flipping several panels in a row is the common case
    const id = b.dataset.panel;
    if (SESSION_PANELS.has(id)) {
      if (!sessionShown.delete(id)) sessionShown.add(id);
      // hiding the Batch Select box mustn't leave an invisible marquee
      // governing the canvas: fall back to the paint tool
      if (id === "panel-batch" && !sessionShown.has(id) && state.tool === "select")
        state.setTool("paint");
    } else {
      const hiddenIds = loadHiddenPanels();
      const i = hiddenIds.indexOf(id);
      if (i >= 0) hiddenIds.splice(i, 1); else hiddenIds.push(id);
      localStorage.setItem(HIDDEN_PANELS_KEY, JSON.stringify(hiddenIds));
    }
    applyPanelVisibility();
  } else {
    toolsMenu.hidden = true; // ⌨ cheat-sheet / ▶ tour open their own overlay
  }
});
window.addEventListener("pointerdown", (e) => {
  if (!toolsMenu.hidden && !document.getElementById("tools-wrap").contains(e.target))
    toolsMenu.hidden = true;
});
// v0.14: a brand-new user starts with the Guide hidden (the tour replaces it;
// Tools reopens it later). Only on the very first visit — a user who has shown
// the Guide and reloads keeps it.
if (!localStorage.getItem(TOUR_DONE_KEY)) {
  const hiddenIds = loadHiddenPanels();
  if (!hiddenIds.includes("panel-guide")) {
    hiddenIds.push("panel-guide");
    localStorage.setItem(HIDDEN_PANELS_KEY, JSON.stringify(hiddenIds));
  }
  // v0.15: the first-tour experience is English even on a browser that stored
  // 中文 before the tour feature existed; the user's later choice is remembered
  state.setLang("en");
}
applyPanelVisibility();

// ---- Style menu: three pixel themes (v0.10) ----
// Theme lives in state like lang: this listener updates body[data-theme]
// FIRST (registered before panel init), then canvas-panel's own "theme"
// listener repaints and reads the new CSS variables.
const themeMenu = document.getElementById("theme-menu");
function applyTheme() {
  document.body.dataset.theme = state.theme;
  for (const b of themeMenu.querySelectorAll(".theme-pick"))
    b.classList.toggle("on", b.dataset.theme === state.theme);
}
state.addEventListener("theme", applyTheme);
document.getElementById("btn-theme").addEventListener("click", () => {
  themeMenu.hidden = !themeMenu.hidden;
});
themeMenu.addEventListener("click", (e) => {
  const b = e.target.closest("button.theme-pick");
  if (!b) return;
  state.setTheme(b.dataset.theme);
  themeMenu.hidden = true; // a radio pick: choosing closes the menu
});
window.addEventListener("pointerdown", (e) => {
  if (!themeMenu.hidden && !document.getElementById("theme-wrap").contains(e.target))
    themeMenu.hidden = true;
});
if (!["teal", "amber", "pink"].includes(state.theme)) state.theme = "teal";
applyTheme();

// ---- Guide accordion (v0.12) ----
// Opening a guide entry closes every other open one, except the opened
// entry's own ancestors (closing those would hide it). toggle doesn't
// bubble, so the panel listens in the capture phase.
const guidePanel = document.getElementById("panel-guide");
guidePanel.addEventListener("toggle", (e) => {
  const opened = e.target;
  if (!(opened instanceof HTMLDetailsElement) || !opened.open) return;
  for (const d of guidePanel.querySelectorAll("details.guide-item"))
    if (d !== opened && d.open && !d.contains(opened)) d.open = false;
}, true);

// ---- shortcut keys + cheat sheet ----
const cheatsheet = document.getElementById("cheatsheet");
const toggleCheatsheet = () => { cheatsheet.hidden = !cheatsheet.hidden; };
document.getElementById("btn-keys").addEventListener("click", toggleCheatsheet);
cheatsheet.addEventListener("click", (e) => {
  if (e.target === cheatsheet) toggleCheatsheet(); // click outside the box closes
});

window.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT") return; // never steal keys from text fields
  if (e.ctrlKey || e.metaKey || e.altKey) return; // Ctrl combos live elsewhere
  switch (e.key) {
    case "?": toggleCheatsheet(); return;
    case "Escape":
      if (!cheatsheet.hidden) toggleCheatsheet();
      fileMenu.hidden = true;
      projectsList.hidden = true;
      toolsMenu.hidden = true;
      themeMenu.hidden = true;
      return;
    case "b": case "B": state.setTool("paint"); return;
    case "e": case "E": state.setTool("eraser"); return;
    case "i": case "I": state.setTool("pick"); return;
    case "h": case "H": state.setTool("hotspot"); return;
    // S also reveals the Batch Select box — the select tool's buttons live
    // there, and a marquee without its controls visible is a dead end
    case "s": case "S": showSessionPanel("panel-batch"); state.setTool("select"); return;
    case "1": case "2": case "3": state.setBrushSize(Number(e.key)); return;
    case "ArrowLeft": e.preventDefault(); state.setActive(state.activeFrame - 1); return;
    case "ArrowRight": e.preventDefault(); state.setActive(state.activeFrame + 1); return;
    case "n": case "N": state.addFrame(); return;
    case "d": case "D": state.dupFrame(); return;
    case "Delete": state.deleteFrame(); return;
  }
});

// ---- undo / redo ----
const btnUndo = document.getElementById("btn-undo");
const btnRedo = document.getElementById("btn-redo");
btnUndo.addEventListener("click", () => state.undo());
btnRedo.addEventListener("click", () => state.redo());
state.addEventListener("history", () => {
  btnUndo.disabled = !state.canUndo;
  btnRedo.disabled = !state.canRedo;
  nameInput.value = state.projectName; // undo/redo may bring the project name back
});
window.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT") return; // don't steal Ctrl+Z from text inputs
  if (!e.ctrlKey && !e.metaKey) return;
  const k = e.key.toLowerCase();
  if (k === "z" && e.shiftKey) { e.preventDefault(); state.redo(); }
  else if (k === "z") { e.preventDefault(); state.undo(); }
  else if (k === "y") { e.preventDefault(); state.redo(); }
});

// ---- import .cur / .ani ----
const fileInput = document.getElementById("import-file");
document.getElementById("btn-import").addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", async () => {
  const file = fileInput.files[0];
  fileInput.value = ""; // allow picking the same file again next time
  if (!file) return;
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    // Detect by magic bytes, not extension: "RIFF" start = .ani, otherwise .cur
    const isAni = bytes.length >= 4 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF";
    if (isAni) {
      state.importProject(decodeAni(bytes));
    } else {
      const { pixels, hotspot } = decodeCur(bytes);
      state.importProject({ frames: [pixels], hotspot });
    }
    state.projectName = file.name.replace(/\.(cur|ani|ico)$/i, "");
    nameInput.value = state.projectName;
  } catch (err) {
    // err.message stays English (technical, matches the code); only the prefix translates
    alert(t(state.lang, "importFailed") + err.message);
  }
});

function download(bytes, mime, filename) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

document.getElementById("btn-export").addEventListener("click", () => {
  const bytes = encodeCur(state.pixels, state.hotspot[0], state.hotspot[1]);
  download(bytes, "image/x-icon", `${state.projectName || "cursor"}.cur`);
});

document.getElementById("btn-export-ani").addEventListener("click", () => {
  const bytes = encodeAni(state.frames, state.msPerFrame, state.hotspot[0], state.hotspot[1]);
  download(bytes, "application/x-navi-animation", `${state.projectName || "cursor"}.ani`);
});

// v0.17: installer package — same encoders as the plain exports (multi-frame
// projects get .ani, single-frame .cur), plus install/uninstall .inf + README
document.getElementById("btn-export-pack").addEventListener("click", () => {
  const isAni = state.frames.length > 1;
  const bytes = isAni
    ? encodeAni(state.frames, state.msPerFrame, state.hotspot[0], state.hotspot[1])
    : encodeCur(state.pixels, state.hotspot[0], state.hotspot[1]);
  const zip = buildInstallerZip(bytes, isAni, state.projectName);
  download(zip, "application/zip", `${state.projectName || "cursor"}-installer.zip`);
});

document.getElementById("btn-new").addEventListener("click", () => {
  if (confirm(t(state.lang, "confirmNew"))) {
    state.reset();
    nameInput.value = "";
  }
});

// ---- panels ----
initCanvasPanel();
initFrames();
initColorsPanel();
initPreviewPanel();
initSequencePanel();
initPanelLayout();
initTryCursor();
initTooltip();

// try to restore the previous project on startup
if (state.load()) {
  nameInput.value = state.projectName;
}

applyI18n(); // after panel init, so the saved language applies to everything
initTour(); // last: the tour measures the fully laid-out panels
