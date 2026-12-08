// tooltip.js — custom hover tooltips (v0.12). The browser's native title
// bubble has a fixed, slow delay; the owner wants hints at 0.75 s, so every
// hint now lives in a data-tip attribute (applyI18n keeps them translated)
// and this module draws the bubble itself. Pure UI: reads no shared state.
const DELAY_MS = 750;

const tip = document.createElement("div");
tip.id = "app-tooltip";
tip.hidden = true;

let timer = 0;
let current = null; // element the pending/visible tip belongs to

function hide() {
  clearTimeout(timer);
  timer = 0;
  current = null;
  tip.hidden = true;
}

function show(el) {
  if (!el.isConnected) { hide(); return; } // e.g. a sequence tile rebuilt away
  tip.textContent = el.dataset.tip;
  tip.hidden = false;
  // measure after unhiding, then clamp into the viewport; flip above when
  // there's no room below (the sequence bar sits at the bottom of the page)
  const r = el.getBoundingClientRect();
  let x = r.left + r.width / 2 - tip.offsetWidth / 2;
  x = Math.max(4, Math.min(x, window.innerWidth - tip.offsetWidth - 4));
  let y = r.bottom + 8;
  if (y + tip.offsetHeight > window.innerHeight - 4) y = r.top - tip.offsetHeight - 8;
  tip.style.left = `${x}px`;
  tip.style.top = `${y}px`;
}

export function initTooltip() {
  document.body.appendChild(tip);
  document.addEventListener("pointerover", (e) => {
    const el = e.target.closest?.("[data-tip]");
    if (el === current) return; // moving between children of the same element
    hide();
    if (!el || !el.dataset.tip) return;
    current = el;
    timer = setTimeout(() => show(el), DELAY_MS);
  });
  document.addEventListener("pointerout", (e) => {
    if (current && !current.contains(e.relatedTarget)) hide();
  });
  // a click or scroll means the user is acting, not asking — drop the tip
  document.addEventListener("pointerdown", hide, true);
  window.addEventListener("scroll", hide, true);
  window.addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); });
}
