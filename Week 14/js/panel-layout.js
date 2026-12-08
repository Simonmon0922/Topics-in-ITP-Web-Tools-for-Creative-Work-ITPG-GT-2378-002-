// panel-layout.js — v0.16 tangram layout: panels live in vertical columns
// (div.pcol) inside #panels, so one tall panel can sit beside a stack of
// short ones. Dragging a title over a panel's left/right edge opens a NEW
// column there; over its top/bottom half stacks above/below it. Everything
// stays in normal document flow — no absolute positioning — so panels can
// never overlap by construction. Pure layout; never touches state. The
// layout is NOT persisted (owner's spec): refresh restores the default.
const ORDER = ["panel-canvas", "panel-colors", "panel-preview", "panel-guide", "panel-batch"];
const SEQUENCE = "panel-sequence"; // pinned full-width at the bottom, never in a column

let container = null;
let sequence = null;
let indicator = null;

function newColumn(panel, beforeCol) {
  const col = document.createElement("div");
  col.className = "pcol";
  col.appendChild(panel);
  container.insertBefore(col, beforeCol ?? sequence);
  return col;
}

function dropEmptyColumns() {
  for (const col of container.querySelectorAll(".pcol"))
    if (!col.firstElementChild) col.remove();
}

// Reconcile columns with the panels' hidden flags: a panel hidden while in a
// column is parked back as a (display:none) direct child; a panel shown while
// parked becomes a new RIGHTMOST column (owner's rule for Tools-opened
// panels). The sequence panel shows/hides in place at the bottom instead.
export function syncPanelColumns() {
  if (!container) return; // visibility is applied once before layout init
  for (const p of container.querySelectorAll(".pcol > .panel"))
    if (p.hidden) container.insertBefore(p, sequence);
  for (const p of container.querySelectorAll(":scope > .panel"))
    if (!p.hidden && p.id !== SEQUENCE) newColumn(p);
  dropEmptyColumns();
}

// Pointer position → drop slot. Three passes: directly over a panel (edge
// bands → new column beside it, else top/bottom half → stack); over a
// column's x-range but above/below its panels (stack at that end); over a
// gap or past the ends (new column there).
function colPanels(col, dragged) {
  return [...col.children].filter((p) => p !== dragged && !p.hidden);
}

function findDrop(x, y, dragged) {
  const cols = [...container.querySelectorAll(".pcol")];
  for (const col of cols) {
    for (const p of colPanels(col, dragged)) {
      const r = p.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
      const band = Math.min(60, r.width * 0.3);
      if (x < r.left + band) return { type: "col", ref: col, before: true };
      if (x > r.right - band) return { type: "col", ref: col, before: false };
      const before = y < (r.top + r.bottom) / 2;
      return { type: "stack", ref: p, before };
    }
  }
  for (const col of cols) {
    const ps = colPanels(col, dragged);
    if (!ps.length) continue;
    const cr = col.getBoundingClientRect();
    if (x < cr.left || x > cr.right) continue;
    return y < ps[0].getBoundingClientRect().top
      ? { type: "stack", ref: ps[0], before: true }
      : { type: "stack", ref: ps[ps.length - 1], before: false };
  }
  if (!cols.length) return null;
  for (const col of cols)
    if (x < col.getBoundingClientRect().left) return { type: "col", ref: col, before: true };
  return { type: "col", ref: cols[cols.length - 1], before: false };
}

// Accent bar in the 14px gap where the panel will land: horizontal for a
// stack slot, vertical for a new-column slot.
function showIndicator(drop) {
  if (!drop) { indicator.hidden = true; return; }
  const r = drop.ref.getBoundingClientRect();
  const T = 4;
  if (drop.type === "stack") {
    const y = drop.before ? r.top - 7 : r.bottom + 7;
    indicator.style.left = r.left + "px";
    indicator.style.top = y - T / 2 + "px";
    indicator.style.width = r.width + "px";
    indicator.style.height = T + "px";
  } else {
    const x = drop.before ? r.left - 7 : r.right + 7;
    indicator.style.left = x - T / 2 + "px";
    indicator.style.top = r.top + "px";
    indicator.style.width = T + "px";
    indicator.style.height = Math.max(r.height, 60) + "px";
  }
  indicator.hidden = false;
}

function applyDrop(panel, drop) {
  if (drop.type === "stack") {
    if (drop.ref === panel) return;
    drop.ref.parentElement.insertBefore(panel, drop.before ? drop.ref : drop.ref.nextSibling);
  } else {
    newColumn(panel, drop.before ? drop.ref : drop.ref.nextSibling);
  }
  dropEmptyColumns(); // the move may leave the panel's old column empty
}

function attachDrag(panel) {
  const header = panel.querySelector("h2");
  header.classList.add("drag-handle");
  header.addEventListener("pointerdown", (down) => {
    if (down.button !== 0) return;
    down.preventDefault();
    panel.classList.add("dragging");
    let drop = null;

    const move = (ev) => {
      drop = findDrop(ev.clientX, ev.clientY, panel);
      showIndicator(drop);
    };
    const finish = (apply) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      panel.classList.remove("dragging");
      indicator.hidden = true;
      if (apply && drop) applyDrop(panel, drop);
    };
    const up = () => finish(true);
    const cancel = () => finish(false);
    // Listeners live on window (not the title): the browser may release
    // pointer capture mid-drag, and the drop must still be caught.
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
  });
}

export function initPanelLayout() {
  container = document.getElementById("panels");
  sequence = document.getElementById(SEQUENCE);
  // pre-v0.16 flat order; no longer read, clear it so it can't confuse anyone
  localStorage.removeItem("anicur-panel-order");

  for (const id of ORDER) {
    const p = document.getElementById(id);
    if (p && !p.hidden) newColumn(p);
  }
  syncPanelColumns(); // any visible panel ORDER missed still gets a column

  indicator = document.createElement("div");
  indicator.id = "drop-indicator";
  indicator.hidden = true;
  document.body.appendChild(indicator);

  for (const p of container.querySelectorAll(".panel"))
    if (p !== sequence) attachDrag(p); // sequence is pinned: no handle at all
}
