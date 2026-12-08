# AniCur — DIY Animated Cursor Editor (v0.17)

(Displayed app name: **MOuse7** — the owner's pick for the top-left logo.)

Draw pixel cursors and multi-frame animations in the browser, export real
Windows `.cur` / `.ani` files. Pure static page: no framework, no build step —
`index.html` + ES modules is everything.

## How to run

1. Open this folder in VS Code and install the **Live Server** extension;
2. Right-click `index.html` → *Open with Live Server*;
3. The browser opens — painting, frame switching, Save and ▶ Loop preview all work.

(No Live Server? `npx serve .` or any static server works too.
Note you can't just double-click index.html — browsers block ES modules on `file://`.)

## Structure (who owns what)

| File | Responsibility |
|---|---|
| `js/state.js` | **Single source of truth**: frames, active frame, color, tool, hotspot, undo/redo stacks. Panels only read/write it and subscribe to its events |
| `js/canvas-panel.js` | Pixel canvas: rendering (checkerboard → next-frame onion skin → current frame → grid → hotspot cross → selection marquee / paste ghost), paint/pick, hotspot drag in HOTSPOT mode, region select / copy / paste in SELECT mode |
| `js/frames.js` | Frame navigation: ◀ ▶ ＋ ⧉ ✕ |
| `js/colors-panel.js` | Color wheel (angle=hue, radius=saturation, slider=lightness) + 16 presets + recent colors (last 8) + hex |
| `js/preview-panel.js` | Loop playback preview with ×4 / 1:1 (actual cursor size) toggle; writes ms/frame into shared state (the .ani export uses it too) |
| `js/sequence-panel.js` | Sequence bar: one thumbnail per frame (click to jump, ＋ to add), redrawn from state events |
| `js/encoder/cur.js` | One frame → `.cur` bytes (pure function; no DOM, no state events) |
| `js/encoder/ani.js` | Frames → `.ani` bytes (RIFF ACON container embedding one .cur per frame) |
| `js/decoder/cur.js` | `.cur` bytes → pixels + hotspot (inverse of the encoder; clear errors outside the supported range) |
| `js/decoder/ani.js` | `.ani` bytes → frames + hotspot + frame rate (walks the RIFF, hands each frame to decoder/cur.js) |
| `js/panel-layout.js` | Tangram panel layout (v0.16): panels live in vertical columns; hold a title and drop on another panel's left/right edge (new column) or top/bottom half (stack); pure layout, never touches state, never persisted |
| `js/installer.js` | Installer package (v0.17): dependency-free STORE-mode ZIP writer + install.inf / uninstall.inf / README.txt templates; pure functions, main.js hands in the encoded cursor bytes |
| `js/i18n.js` | UI string dictionary (English/Chinese) + `t(lang, key)` lookup; the current language lives in state (`state.lang`, "lang" event) |
| `js/main.js` | Startup; top bar (File menu: Save/Projects/Import/Export/New; Tools menu: panel show/hide + shortcuts + tour replay; Style menu: 3 pixel themes; undo-redo); keyboard shortcuts + cheat sheet |
| `js/tour.js` | First-run spotlight walkthrough (v0.14): overlay + travelling ring over Canvas → Colors → Preview, Skip/Next, `anicur-tour-done` localStorage flag, replay via Tools |

**Iron rule: panel modules never import each other.** To communicate, write to
state and listen for its events.

## Done / to do

- [x] 32×32 canvas, paint/erase/pick, checkerboard transparency
- [x] Multi-frame: add / duplicate / delete / switch
- [x] Preset palette + hex
- [x] Loop preview (adjustable ms/frame)
- [x] localStorage Save/restore
- [x] `js/encoder/cur.js` — single-frame .cur packing (6+16+40-byte headers + bottom-up BGRA + AND mask)
- [x] Top-bar Export .cur (current frame + hotspot)
- [x] Panel drag reordering (hold a panel title, drag left/right; superseded
      by the v0.16 tangram layout)
- [x] Color wheel (presets kept)
- [x] Onion skin: next frame shown under the current frame, above the checkerboard
- [x] Hotspot cross: defaults to (0,0), movable with the HOTSPOT ✛ tool; written into .cur/.ani exports
- [x] `js/encoder/ani.js` — RIFF `ACON` packing of all frames + top-bar Export .ani
- [x] Recent colors: auto-remembers the last 8 painted colors (deduped, newest first), click to reuse, saved with the project
- [x] Undo/redo: ↶↷ buttons + Ctrl+Z / Ctrl+Y (one stroke / frame op = one step, up to 50)
- [x] Import local .cur/.ani: supports 32×32, 32bpp, uncompressed (what this tool exports, and most modern cursor files); anything else gets a clear error
- [x] Region select & copy on the canvas: SELECT ⬚ marquee, Copy/Paste buttons
      + Ctrl+C/V, click places the copy (ghost preview), clipboard survives
      frame switches, transparent pixels don't overwrite (stamp semantics),
      Esc cancels, one paste = one undo step
- [x] Language toggle (top-right 中文/EN button): all UI text, Guide, tooltips
      and dialogs switch between English and Chinese; the choice is an app
      preference saved in its own localStorage key, independent of projects.
      Decoder error messages stay English (technical strings, like the code)
- [x] ERASER 🧽 as an explicit tool (replaces the Transp/Solid toggle, which
      user testing showed was only readable if you knew the implementation)
- [x] Brush size 1/2/3 px, shared by PAINT and ERASER (odd sizes center on the
      clicked cell; size 2 extends right/down)
- [x] Hover tooltips on every toolbar button (frame ops incl. delete, New,
      play), bilingual like the rest of the UI
- [x] Sequence bar: full-width strip of frame thumbnails (live-updating,
      active frame highlighted, click to jump, ＋ tile to add); panels saved
      before it existed keep it at its default bottom position
- [x] Preview ×4 / 1:1 toggle — 1:1 shows the cursor at its real on-screen
      size (32×32, centered), also while the animation is playing
- [x] Shortcut keys: B/E/I/H/S tools, 1/2/3 brush, ←/→ frames, N/D/Delete
      frame ops; ? (or the ⌨ button) opens a bilingual cheat-sheet overlay;
      all ignored while typing in a text field
- [x] Local project list (pure frontend, no login): Save stores under the
      current file name in a localStorage map; Projects ▾ dropdown lists,
      loads (undoable) and deletes; the pre-v0.9 single-slot save migrates
      in automatically and is left untouched
- [x] "Cursor basics" intro at the top of the Guide: what .cur/.ani are,
      why the hotspot matters, how to install an exported file
- [x] ~~Stop Motion placeholder panel~~ → folded into the Guide (see below)
- [x] Icon-only tool buttons (owner's pick, option A): PAINT/ERASER/PICK/
      HOTSPOT/SELECT are monochrome inline SVGs (currentColor, so the active
      black/white inversion recolors them); name + shortcut moved into the
      bilingual tooltip, which also becomes the aria-label. Pixel-style icon
      art comes with the whole-page styling pass later
- [x] Collapsible Guide: every entry shows a short topic phrase with a native
      `<details>` arrow and expands on click; tool entries carry the same
      monochrome SVG icons as the Canvas toolbar (no more colored emoji)
- [x] Topbar File menu: Save, Projects (fly-out submenu), Import, Export .cur,
      Export .ani and New File collapsed into one dropdown; button ids are
      unchanged so panel wiring stayed untouched; Esc / outside click closes
- [x] Topbar Tools menu (owner's pick, option A): show/hide toggles for the
      Guide and Sequence panels (✓ marks visible; choice saved as an app
      preference) + the ⌨ shortcuts entry moved in from the top bar
- [x] "Stop motion & animated cursors" Guide entry (replaces the Stop Motion
      placeholder panel; owner placed it right below "What .cur/.ani are" in
      Cursor basics): expands into a one-line summary (animated cursor =
      still frames + playback speed) + collapsible sub-entries on still
      frames, frame rate, persistence of vision, onion skin, and how each
      concept maps onto the Canvas / Sequence / Preview / .ani export modules
- [x] Whole-page pixel styling (v0.10): all UI colors moved to CSS variables;
      three switchable themes sampled from the owner's reference images —
      Teal Night (default) / Amber Dusk / Pink Twilight — picked from the
      top-right Style ▾ menu (saved as an app preference); banded-gradient
      page background, square 3px borders + hard-offset shadows, aliased
      (crispEdges) icons, themed topbar/panels distinct from the backdrop.
      The transparency checkerboards (Canvas / Preview / Sequence) take a
      pale low-saturation theme tint (--board-a/--board-b; the canvas reads
      them at render time and repaints on the state "theme" event) — display
      only: exports read state.frames, never canvas pixels, so .cur/.ani
      transparency is untouched. Drawn artwork itself is never recolored.
      Logo renamed to MOuse7. No CJK pixel font on purpose: headings use a
      monospace stack for the retro look, Chinese falls back to the system
      font and stays readable
- [x] Stepped pixel corners + richer background (v0.10.1): panels, the
      cheat-sheet and buttons swap their square corners for 3px staircase
      steps (clip-path polygon + a ::before fill inset by the border width;
      drop-shadow instead of box-shadow because filters apply after clipping,
      so the shadow follows the steps). Dropdown menus deliberately keep
      square corners — the Projects fly-out pokes outside its parent menu and
      a clip-path would cut it off; sequence thumbnails opt out too. The page
      background gains two original pixel-art SVG layers over the gradient:
      a full-height irregular city SILHOUETTE (two depth rows via
      fill-opacity, a merged dark base mass, only a few dim windows — per
      the owner's correction it reads as backdrop, tall enough to be covered
      by the panels and show through the gaps) and faint stepped smoke
      clouds near the top; colored per theme, generated as data URIs —
      original rect-grid art, not copies of the owner's reference images,
      which only informed the palette and the idea. The gradient itself got
      much richer: 12 hue-shifting hard-stop bands per theme, brightness
      peaking at the tower-tops zone and darkening again through the city
      mass so silhouettes stay subtle. Static by design (no animation)
- [x] Reference-art backdrop + translucent panels (v0.10.3, per the owner's
      mockup): the page background is now the owner's three reference images
      (`assets/bg-*.{jpg,png}`, compressed; the amber one is vector-style
      art pixelated by storing it at a coarse 220px grid and upscaling with
      `image-rendering: pixelated`; the pink one is one static frame of an
      animated GIF) on a fixed `body::before` layer, dimmed by a per-theme
      overlay and blurred 2.5px so panels stay readable. Panels became
      translucent (82% fill; the Sequence bar 68%, the cheat-sheet 94%),
      which forced a border rework: the fill is now the element's own
      background and the border is an opaque staircase RING on `::before`
      (one `polygon(evenodd, outer…, inner…)` clip), so corner steps are
      genuinely border-colored. Border "glints": the ring base is a dimmed
      border tone and the bright accent appears only in seeded-random
      segments (two repeating-linear-gradients — deterministic, so the
      pattern never changes between reloads). Buttons keep opaque fills but
      their fill is clipped by a parallel staircase, making the 2px border
      uniform through the corners
- [x] v0.10.4 polish (owner's picks): border highlight is back to full
      coverage — no random segments — but slightly dimmed (86% of the
      accent toward the panel tone); panels add `backdrop-filter: blur(3px)`
      so the backdrop seen through the translucent fill is softly frosted
- [x] Try cursor (v0.11): a top-bar toggle that applies the artwork as the
      page's REAL cursor via `cursor: url(png) hx hy, auto` on every element —
      this page's viewport only; leaving the window restores the OS cursor,
      so it works on Mac without installing anything. Frames render to PNG
      data URIs (`js/try-cursor.js` — `frameToPngUri`/`cursorRule` are pure
      and standalone, ready for the planned "cursor code for your own site"
      export). Multi-frame projects animate by rewriting one injected <style>
      at ms/frame (CSS cursors don't play animated images). Live: edits,
      frame ops, hotspot moves and speed changes update the cursor while
      trying. Engine note (also in the Guide): Chrome and Safari both accept
      the mechanism; on Safari the animation's visual swap cadence may depend
      on mouse movement — to be confirmed on a real Mac
- [x] v0.12 (user-test feedback round 2, part 1):
      **Guide accordion** — opening a guide entry auto-collapses every other
      open entry (ancestors of the opened entry stay open; `toggle` listener
      in the capture phase, since toggle doesn't bubble).
      **Custom tooltips at 0.75 s** — the native title bubble's delay isn't
      tunable, so every hint moved from `title` to a `data-tip` attribute
      (`data-i18n-title` → `data-i18n-tip`; dynamic tips in sequence/colors/
      projects follow) and `js/tooltip.js` draws one themed bubble: 750 ms
      hover delay, viewport-clamped, flips above when there's no room below,
      hides on click/scroll/Esc; applyI18n still copies the tip to aria-label
      on icon-only buttons.
      **Brush size slider** — "Brush/笔刷" label renamed "Brush size/笔刷大小";
      the three size buttons became a 3-step range slider (1–3, live while
      dragging, synced with keys 1/2/3 via the shared "tool" event); a small
      `n×n` readout sits beside it
- [x] v0.13 (user-test feedback round 2, part 2):
      **Batch Select view-box** — SELECT + Copy + Paste moved out of the
      Canvas panel (user testing read them as whole-canvas operations) into
      a new `#panel-batch` panel named "Batch Select / 批量筛选", joined by
      Select-all (whole-canvas marquee) and Delete (clears the marquee's
      pixels back to transparent via `state.clearRegion`, one undo step);
      every tooltip states it acts on the marquee, not the whole canvas.
      Button ids are unchanged, so canvas-panel.js kept its wiring.
      **Hidden-by-default view-boxes** — Sequence and Batch Select start
      hidden on EVERY load (session-only visibility; the localStorage pref
      now covers only Guide) and open from the Tools menu; hiding Batch
      Select while the select tool is active falls back to PAINT so no
      invisible marquee governs the canvas; the S shortcut reveals the box.
      **Sequence add-tile** — dashed accent border + larger accent ＋ so it
      reads as a button, not a frame; its tooltip is now "Add a frame after
      the current one / 从当前帧后增加一帧"
- [x] v0.14 (user-test feedback round 2, part 3 — final item):
      **First-run tour** — `js/tour.js`: on the very first load the Guide
      starts hidden (added once to the hidden-panels pref; Tools reopens it)
      and a 3-step walkthrough runs: ① Canvas + its tools → ② Colors →
      ③ Preview & frame rate. A transparent full-screen overlay blocks the
      page; the dimming is the spotlight's huge box-shadow, so the accent
      ring cut-out needs no SVG mask, and the card (step counter, title,
      blurb, Skip / Next-Done) sits below the ring, above it, or beside it
      when the panel is viewport-tall. Keys are swallowed by a capture-phase
      window listener during the tour (browser defaults like Tab/Enter/F5
      survive `stopPropagation`). Finish or Skip sets the
      `anicur-tour-done` localStorage flag — the tour never auto-runs again —
      and "▶ Tour / 载入导览" in the Tools menu replays it on demand
- [x] v0.15 (owner's trial feedback on v0.14):
      **First-run English** — when the first-run tour triggers, the language
      is reset to English even on a browser that had stored 中文 before the
      tour feature existed (new users were already English by default); the
      user's later EN/中文 choice is remembered as before.
      **Tour keyboard lock** — Tab/Shift+Tab now cycle focus between the
      card's Skip and Next/Done buttons (modal focus trap in `trapKeys`), so
      the keyboard can no longer reach — and Enter can no longer fire — any
      page control behind the mask; after Done/Skip the keyboard is fully
      restored
- [x] v0.16 (user-test feedback round 3): **tangram panel layout** —
      `js/panel-layout.js` replaces `js/panel-drag.js`. Panels now live in
      vertical columns (`div.pcol` flex stacks inside the `#panels` flex row),
      so one tall panel can sit beside a stack of short ones (e.g. Preview
      directly under Colors). Hold a panel title and drop it: on another
      panel's **left/right edge band** → it becomes a new column on that
      side; on its **top/bottom half** → it stacks above/below it in that
      column; an accent bar previews the slot during the drag and the DOM
      only changes on release. Everything stays in normal document flow —
      no absolute positioning — so panels can never overlap, by
      construction. **No persistence** (owner's spec): refresh restores the
      default left-to-right Canvas → Colors → Preview; the old
      `anicur-panel-order` key is no longer read (and is cleared). **No
      edge-resize** (owner's spec): panel sizes stay content-driven; use the
      browser's Ctrl +/− zoom. The **Sequence bar is pinned** full-width at
      the bottom — it has no drag handle and can't enter a column. Panels
      opened from the Tools menu (Guide, Batch Select) appear as a new
      **rightmost** column (hiding one removes its column); Sequence instead
      shows/hides in place at the bottom
- [x] v0.17: **Export installer (.zip)** — a new File-menu entry packs the
      cursor into a ZIP a Windows user can install without this site:
      `cursor.cur`/`cursor.ani` (single-frame → .cur, multi-frame → .ani,
      byte-identical to the plain Export buttons), `install.inf`,
      `uninstall.inf` and a bilingual `README.txt`. Right-click
      install.inf → "Install" (Windows-native; UAC prompts by itself)
      copies the cursor into the system Cursors folder and registers a
      pointer scheme — covering only the Arrow role, other pointers keep
      the system defaults — then the user picks the scheme in Mouse
      settings → Pointers and applies. uninstall.inf removes the scheme,
      the file and the Arrow override. The .inf files are plain readable
      ASCII with no executable code; the ZIP writer is dependency-free
      (STORE mode, `js/installer.js`, pure functions). Windows only — the
      menu tooltip and a new Guide entry both say so and walk the steps.
      Also: the "Arrange panels" Guide entry now describes the v0.16
      column layout (the old text still said left/right drag only)
- [ ] Onion-skin previous-frame option / toggle

## Installing a .cur / .ani to verify

1. Draw something (a .ani needs at least two frames — check it with ▶ Loop and
   tune ms/frame) → top bar **Export .cur** (static, current frame) or
   **Export .ani** (animated, all frames);
2. Windows: Settings → Bluetooth & devices → Mouse → Additional mouse settings
   → Pointers (or Control Panel → Mouse → Pointers), pick a role → **Browse** →
   select the downloaded file → Apply. The same Browse dialog accepts both
   `.cur` and `.ani`;
3. The hotspot is the red cross on the canvas (top-left by default) — click
   HOTSPOT ✛ and drag it to the pen tip / arrow point before exporting
   (all frames of a .ani share one hotspot).
