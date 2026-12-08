// tour.js — first-run walkthrough (v0.14). A full-screen overlay dims the page
// and a spotlight ring travels panel to panel; "Next"/"Skip" drive it. Runs
// once (localStorage flag), replayable from the Tools menu. Like every panel
// module it only talks to state.js + i18n.js, never to other panels.
import { state } from "./state.js";
import { t } from "./i18n.js";

export const TOUR_DONE_KEY = "anicur-tour-done";

// Spotlight targets in the owner's order: canvas+tools → brush color → preview+frame rate
const STEPS = [
  { target: "panel-canvas", title: "tourT1", body: "tourB1" },
  { target: "panel-colors", title: "tourT2", body: "tourB2" },
  { target: "panel-preview", title: "tourT3", body: "tourB3" },
];

let overlay = null;
let stepIndex = 0;

function endTour() {
  localStorage.setItem(TOUR_DONE_KEY, "1");
  overlay.remove();
  overlay = null;
  window.removeEventListener("resize", reposition);
  window.removeEventListener("scroll", reposition, true);
  window.removeEventListener("keydown", trapKeys, true);
}

// The page stays live under the mask; stop every key from reaching the app's
// shortcut handlers mid-tour (capture on window runs before their bubble
// listeners). Browser defaults survive stopPropagation, so Enter/Space still
// press the card's buttons and F5 still reloads — but Tab is redirected into
// a modal focus trap (v0.15): focus cycles between the card's two buttons,
// so the keyboard can never reach (and Enter can never fire) a page control.
function trapKeys(e) {
  e.stopPropagation();
  if (e.key === "Tab") {
    e.preventDefault();
    const skip = overlay.querySelector("#tour-skip");
    const next = overlay.querySelector("#tour-next");
    (document.activeElement === next ? skip : next).focus();
  }
}

function reposition() {
  if (overlay) renderStep();
}

function renderStep() {
  const lang = state.lang;
  const step = STEPS[stepIndex];
  const target = document.getElementById(step.target);
  target.scrollIntoView({ block: "nearest", inline: "nearest" });
  const r = target.getBoundingClientRect();

  const spot = overlay.querySelector("#tour-spot");
  const PAD = 6;
  spot.style.left = r.left - PAD + "px";
  spot.style.top = r.top - PAD + "px";
  spot.style.width = r.width + 2 * PAD + "px";
  spot.style.height = r.height + 2 * PAD + "px";

  overlay.querySelector("#tour-step-no").textContent =
    t(lang, "tourStep").replace("{i}", stepIndex + 1).replace("{n}", STEPS.length);
  overlay.querySelector("#tour-title").textContent = t(lang, step.title);
  overlay.querySelector("#tour-body").textContent = t(lang, step.body);
  overlay.querySelector("#tour-skip").textContent = t(lang, "tourSkip");
  overlay.querySelector("#tour-next").textContent =
    t(lang, stepIndex === STEPS.length - 1 ? "tourDone" : "tourNext");

  // card below the spotlight, else above, else beside it — a viewport-tall
  // panel leaves no vertical room, and the card must not cover the very
  // controls the step is introducing
  const card = overlay.querySelector("#tour-card");
  const ch = card.offsetHeight, cw = card.offsetWidth, GAP = 18;
  let x, y;
  if (r.bottom + GAP + ch < window.innerHeight - 8) {
    y = r.bottom + GAP;
    x = r.left;
  } else if (r.top - GAP - ch > 8) {
    y = r.top - GAP - ch;
    x = r.left;
  } else {
    y = Math.max(8, r.top + PAD);
    x = r.right + GAP + cw < window.innerWidth - 8 ? r.right + GAP : r.left - GAP - cw;
  }
  card.style.left = Math.min(Math.max(8, x), window.innerWidth - cw - 8) + "px";
  card.style.top = y + "px";
}

export function startTour() {
  if (overlay) return;
  stepIndex = 0;
  overlay = document.createElement("div");
  overlay.id = "tour-overlay";
  overlay.innerHTML =
    '<div id="tour-spot"></div>' +
    '<div id="tour-card">' +
    '<div id="tour-step-no"></div>' +
    '<h3 id="tour-title"></h3>' +
    '<p id="tour-body"></p>' +
    '<div id="tour-buttons">' +
    '<button id="tour-skip"></button>' +
    '<button id="tour-next" class="active"></button>' +
    "</div></div>";
  document.body.appendChild(overlay);
  overlay.querySelector("#tour-skip").addEventListener("click", endTour);
  overlay.querySelector("#tour-next").addEventListener("click", () => {
    if (stepIndex < STEPS.length - 1) {
      stepIndex += 1;
      renderStep();
    } else {
      endTour();
    }
  });
  window.addEventListener("resize", reposition);
  window.addEventListener("scroll", reposition, true);
  window.addEventListener("keydown", trapKeys, true);
  renderStep();
  // keyboard users start inside the card — trapKeys lets card-targeted keys through
  overlay.querySelector("#tour-next").focus();
}

export function initTour() {
  document.getElementById("btn-tour").addEventListener("click", startTour);
  state.addEventListener("lang", reposition); // language toggled mid-tour: re-render the card
  if (!localStorage.getItem(TOUR_DONE_KEY)) startTour();
}
