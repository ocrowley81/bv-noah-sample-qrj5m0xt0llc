import {
  SAVE_KEY, VERSES, EXPLORERS, SIDEKICKS, HUNT_ORDER, ROSTER,
  TOTAL_KINDS, TOTAL_ANIMALS, HUNT_SPOTS, kindById, explorerById,
  sidekickById, defaultSave, RIGS
} from "./data.js?v=7.2";
import { WORLD } from "./world-data.js?v=7.2";

const BUILD_ID = "7.2";
const BUILD_LABEL = "Build v7.2 · Nov 29, 2026";

const stage = document.getElementById("stage");
const $ = (sel, el = stage) => el.querySelector(sel);

let save = load();
let screen = "title";
let modal = null; // { type, kindId } | { type: "ledger" } | { type: "pause" }
let caption = "";
let lastFound = null;
let parentsUnlocked = false;
let holdTimer = null;
let holdStarted = 0;

function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultSave();
    const data = { ...defaultSave(), ...JSON.parse(raw) };
    if (!Array.isArray(data.found)) data.found = [];
    return data;
  } catch {
    return defaultSave();
  }
}

function persist() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    /* private mode or full — still playable this session */
  }
}

function art(file) { return `assets/art/${file}`; }
function fin(file) { return `assets/final/${file}`; }
function go(name) {
  screen = name;
  if (name !== "hunt") lastFound = null;
  modal = null;
  parentsUnlocked = name === "settings" ? parentsUnlocked : false;
  render();
}

function setCaption(text) {
  caption = text;
}

function chime(kind = "find") {
  if (save.reducedMotion) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = kind === "stamp" ? 392 : kind === "ok" ? 523 : 660;
    g.gain.value = 0.06;
    o.connect(g);
    g.connect(ctx.destination);
    o.start();
    o.frequency.exponentialRampToValueAtTime(kind === "stamp" ? 523 : 880, ctx.currentTime + 0.18);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    o.stop(ctx.currentTime + 0.32);
    setTimeout(() => ctx.close(), 500);
  } catch { /* no audio is fine */ }
}

/* ---------- screens ---------- */

function render() {
  stage.classList.toggle("reduced", !!save.reducedMotion);
  stage.classList.toggle("wide", screen === "hunt");
  if (screen === "title") stage.innerHTML = titleScreen();
  else if (screen === "explorer") stage.innerHTML = explorerScreen();
  else if (screen === "sidekick") stage.innerHTML = sidekickScreen();
  else if (screen === "map") stage.innerHTML = mapScreen();
  else if (screen === "chapter") stage.innerHTML = chapterScreen();
  else if (screen === "arrival") stage.innerHTML = arrivalScreen();
  else if (screen === "verse") stage.innerHTML = verseScreen();
  else if (screen === "memory") stage.innerHTML = memoryScreen();
  else if (screen === "hunt") stage.innerHTML = huntScreen();
  else if (screen === "stamp") stage.innerHTML = stampScreen();
  else if (screen === "gate") stage.innerHTML = gateScreen();
  else if (screen === "settings") stage.innerHTML = settingsScreen();
  bind();
}

function titleScreen() {
  const canContinue = !!(save.explorer && save.sidekick);
  return `
    <section class="screen" aria-label="Title">
      <img class="title-art" src="${art("frame1_title.jpg")}" alt="Juni holds the Lamplight Compass, with Pip the dove, as the sun sets over the water and a distant ark.">
      <div class="title-scrim"></div>
      <div class="title-ui">
        <div class="brand">
          <h1>Bible <span>Voyage</span></h1>
          <p>Noah’s Ark · Animal Tracks</p>
          <span class="sample-tag">Playable sample</span>
        </div>
        <div class="title-actions">
          <button class="btn btn-gold" data-act="play">${canContinue && save.found.length ? "Play again" : "Play"}</button>
          ${canContinue ? `<button class="btn btn-ghost" data-act="continue">${save.stamp ? "See passport" : save.found.length ? "Continue hunt" : "Continue"}</button>` : ""}
          <button class="parents-link" data-act="parents">Parents</button>
        </div>
      </div>
    </section>`;
}

function explorerScreen() {
  const cards = EXPLORERS.map((e) => `
    <button type="button" class="card ${save.explorer === e.id ? "selected" : ""}" data-act="pick-explorer" data-id="${e.id}" aria-pressed="${save.explorer === e.id}">
      <img src="${art(e.file)}" alt="${e.name}">
      <div class="name">${e.name}</div>
      <div class="line">${e.line}</div>
    </button>`).join("");
  return `
    <section class="screen">
      ${topbar("Choose your explorer", "title")}
      <p class="hint-line">Pick one explorer. Juni will still be your guide.</p>
      <div class="select-wrap explorers">
        <div class="grid-explorers">${cards}</div>
      </div>
      <div class="btn-row">
        <button class="btn btn-gold" data-act="to-sidekick" ${save.explorer ? "" : "disabled"}>Next</button>
      </div>
    </section>`;
}

function sidekickScreen() {
  const cards = SIDEKICKS.map((s) => `
    <button type="button" class="card ${save.sidekick === s.id ? "selected" : ""}" data-act="pick-sidekick" data-id="${s.id}" aria-pressed="${save.sidekick === s.id}">
      <img src="${art(s.file)}" alt="${s.name} the ${s.kind}">
      <div class="name">${s.name}</div>
      <div class="line">${s.kind}. ${s.line}</div>
    </button>`).join("");
  return `
    <section class="screen">
      ${topbar("Choose your sidekick", "explorer")}
      <p class="hint-line">Pick one friend to walk with you.</p>
      <div class="select-wrap sidekicks">
        <div class="grid-sidekicks">${cards}</div>
      </div>
      <div class="btn-row">
        <button class="btn btn-gold" data-act="to-map" ${save.sidekick ? "" : "disabled"}>Next</button>
      </div>
    </section>`;
}

function mapScreen() {
  const exp = explorerById(save.explorer);
  const side = sidekickById(save.sidekick);
  return `
    <section class="screen map-screen">
      ${topbar("Voyage Map", "sidekick")}
      <img class="map-art" src="${art("frame3_map_noah_lit.jpg")}" alt="Juni points at the Voyage Map. Noah’s island shows the ark. Other islands stay locked in this sample.">
      <div class="map-panel">
        <p><strong>Juni:</strong> Only Noah’s island is lit. You will play as ${exp.name} and ${side.name}.</p>
        <button class="btn btn-gold" data-act="to-chapter">Enter Noah’s island</button>
        <p class="locked-note">Jonah, Daniel, and David are locked. The Great Fish stays on the Jonah island.</p>
      </div>
    </section>`;
}

function chapterScreen() {
  return `
    <section class="screen chapter">
      <img class="chapter-art" src="${fin("chapter-card.webp")}" alt="A trail of glowing footprints leads across a golden meadow to the ark being built under a rainbow.">
      <div class="chapter-title">
        <span>Chapter 1</span>
        <strong>Animal Tracks</strong>
      </div>
      <div class="chapter-actions">
        <button class="btn btn-gold" data-act="to-arrival">Begin</button>
        <button class="parents-link" data-act="back" data-back="map">Back to map</button>
      </div>
    </section>`;
}

function arrivalScreen() {
  return `
    <section class="screen arrival">
      ${topbar("Noah’s island", "chapter")}
      <img class="noah" src="${art("noah.jpg")}" alt="Noah stands beside the ark with a wooden mallet, smiling.">
      <p class="story">God told Noah to make an ark of gopher wood, with rooms, a window, a door in the side, and three stories. This is a short retelling, not the verse itself.</p>
      <div class="btn-row">
        <button class="btn btn-gold" data-act="to-verse">Read the verse</button>
      </div>
    </section>`;
}

function verseScreen() {
  const v = VERSES.gen614_16;
  return `
    <section class="screen arrival">
      ${topbar("The pattern of the ark", "arrival")}
      <div class="verse-card">
        <p class="ref">${v.ref} · King James Version</p>
        <blockquote>${v.text}</blockquote>
        <span class="badge-kjv">Exact KJV</span>
      </div>
      <div class="btn-row">
        <button class="btn btn-gold" data-act="to-memory">Continue</button>
      </div>
    </section>`;
}

function memoryScreen() {
  const v = VERSES.gen622;
  return `
    <section class="screen arrival">
      ${topbar("A verse to remember", "verse")}
      <div class="verse-card">
        <p class="ref">${v.ref} · King James Version</p>
        <blockquote>${v.text}</blockquote>
        <span class="badge-kjv">Exact KJV</span>
      </div>
      <p class="story">Noah obeyed God. Now we will look for animals God told him to bring — Animal Tracks.</p>
      <div class="btn-row">
        <button class="btn btn-gold" data-act="to-hunt">Find the animals</button>
      </div>
    </section>`;
}

function huntScreen() {
  const exp = explorerById(save.explorer);
  const side = sidekickById(save.sidekick);
  const foundN = save.found.length;
  const done = foundN >= HUNT_ORDER.length;
  if (!caption) {
    caption = done
      ? "You found all eight kinds in this hunt. Stamp your passport when you are ready."
      : `Follow the tracks to find each animal. Tap where you want to walk. ${side.name} can help you look.`;
  }
  return `
    <section class="screen hunt ${save.ageBand === "brave" ? "brave-mode" : ""}">
      <div class="hunt-top">
        <button class="btn-icon" data-act="pause" aria-label="Pause">❚❚</button>
        <div class="party">
          <img src="${art(exp.file)}" alt="${exp.name}">
          <img src="${art(side.file)}" alt="${side.name}">
        </div>
        <div>
          <div style="font-weight:800;font-size:.9rem">Animal Tracks</div>
        </div>
        <div class="counter" aria-live="polite">${foundN} / 8 kinds</div>
      </div>
      <div class="world-wrap" id="world-wrap">
        ${worldHTML()}
        ${!done ? `<div class="pan-hint" id="pan-hint">${matchMedia("(hover: hover)").matches
          ? `<b>Click</b> where you want to walk<span class="ph-or">or use</span><kbd aria-label="arrow keys">← ↑ ↓ →</kbd>`
          : `<b>Tap</b> where you want to walk`}</div>` : ""}
      </div>
      <div class="caption" ${save.captions ? "" : "hidden"}>
        <p>${caption}</p>
        <div class="hunt-tools">
          <button class="tool" data-act="hint">Hint</button>
          <button class="tool" data-act="ledger">Ark list</button>
          ${done ? `<button class="tool" data-act="to-stamp">Stamp</button>` : ""}
        </div>
      </div>
      ${modalHTML()}
    </section>`;
}

function stampScreen() {
  return `
    <section class="screen">
      ${topbar("Voyage Passport", "hunt")}
      <div class="passport ${save.reducedMotion ? "reduced" : ""}">
        <div class="passport-book">
          <h2>Voyage Passport</h2>
          <p>Sample stamp for finishing Animal Tracks. The official rainbow island stamp comes after Rainbow Promise in the full game.</p>
          <div class="stamp-wrap"><img class="stamp-art" src="${fin("stamp.webp")}" alt="Rainbow passport stamp with the ark and a dove."><span class="sparkles big" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span></div>
          <p class="stamp-label">Chapter 1 · Animal Tracks</p>
          <p><strong>Saved on this device.</strong> No name or profile was stored.</p>
        </div>
        <div class="btn-row">
          <button class="btn btn-gold" data-act="title">Done</button>
          <button class="btn btn-teal" data-act="ledger">Ark list</button>
        </div>
      </div>
      ${modalHTML()}
    </section>`;
}

function gateScreen() {
  return `
    <section class="screen gate">
      ${topbar("Parents", "title")}
      <p>Hold the compass for three seconds to open parent settings. This gate collects no information.</p>
      <button class="hold-area" id="hold" aria-label="Hold for three seconds">Hold</button>
      <p id="hold-msg" style="text-align:center;font-weight:700"></p>
    </section>`;
}

function settingsScreen() {
  return `
    <section class="screen settings">
      ${topbar("Parent settings", "title")}
      <label>Age band
        <select data-set="ageBand">
          <option value="little" ${save.ageBand === "little" ? "selected" : ""}>Little Explorer (4–6)</option>
          <option value="brave" ${save.ageBand === "brave" ? "selected" : ""}>Brave Explorer (7–10)</option>
        </select>
      </label>
      <label>Captions
        <input type="checkbox" data-set="captions" ${save.captions ? "checked" : ""}>
      </label>
      <label>Reduce motion
        <input type="checkbox" data-set="reducedMotion" ${save.reducedMotion ? "checked" : ""}>
      </label>
      <p>Progress stays on this device only. Nothing is sent anywhere. This sample has no account, ads, or purchases.</p>
      <div class="btn-row">
        <button class="btn btn-ink" data-act="clear-save">Clear save</button>
        <button class="btn btn-gold" data-act="title">Done</button>
      </div>
    </section>`;
}

function topbar(title, back) {
  return `
    <div class="topbar">
      <button class="btn-icon" data-act="back" data-back="${back}" aria-label="Back">←</button>
      <h2>${title}</h2>
    </div>`;
}

function modalHTML() {
  if (!modal) return "";
  if (modal.type === "pause") {
    return `
      <div class="modal-back"><div class="modal">
        <h3>Paused</h3>
        <div class="btn-row">
          <button class="btn btn-gold" data-act="resume">Resume</button>
          <button class="btn btn-teal" data-act="title">Title</button>
          <button class="btn btn-ghost" style="color:#2c2416;border-color:#2c2416" data-act="parents">Parents</button>
        </div>
        <p class="build-tag" id="build-tag">${BUILD_LABEL}</p>
      </div></div>`;
  }
  if (modal.type === "ledger") {
    const rows = ROSTER.map((k) => {
      const found = save.found.includes(k.id);
      const cls = found ? "found-row" : k.inHunt ? "" : "dim";
      const status = found ? "Found" : k.inHunt ? "In this hunt" : "Not in this hunt";
      return `<tr class="${cls}"><td>${k.name}</td><td>${k.tag}</td><td>${k.board}</td><td>${status}</td></tr>`;
    }).join("");
    const v = VERSES.gen72_3;
    return `
      <div class="modal-back"><div class="modal">
        <h3>Ark boarding list</h3>
        <p class="totals">${TOTAL_KINDS} kinds · ${TOTAL_ANIMALS} animals will board. This hunt shows 8 kinds. We do not draw all ${TOTAL_ANIMALS}.</p>
        <p class="hint-line">These names are for play. Genesis does not list twenty-four species.</p>
        <table class="ledger">
          <thead><tr><th>Kind</th><th>Tag</th><th>Board</th><th></th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="verse-card" style="margin:12px 0">
          <p class="ref">${v.ref} · King James Version</p>
          <blockquote>${v.text}</blockquote>
          <span class="badge-kjv">Exact KJV</span>
        </div>
        <div class="btn-row"><button class="btn btn-gold" data-act="close-modal">Close</button></div>
      </div></div>`;
  }
  if (modal.type === "found") {
    const k = kindById(modal.kindId);
    const clean = k.tag.startsWith("Clean");
    const tagClass = clean ? "clean" : k.tag.startsWith("Creeping") ? "creeping" : "unclean";
    const pairWord = k.board === 14 ? "seven pairs (14)" : "one pair (2)";
    const brave = save.ageBand === "brave"
      ? `<p>${k.tag}. Fowls board by sevens, even if a fowl is unclean. Beasts that are not clean board by two.</p>`
      : "";
    return `
      <div class="modal-back"><div class="modal">
        <div class="found-stage"><img class="found-art" src="${fin(k.id + ".webp")}" alt="${k.name}"><span class="sparkles big" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span></div>
        <h3 style="text-align:center">${k.name}</h3>
        <div style="text-align:center">
          <span class="tag ${tagClass}"><span class="mark ${k.mark}" aria-hidden="true"></span> ${k.tag}</span>
        </div>
        <p class="board-count">This kind boards as ${pairWord}.</p>
        <p style="text-align:center">${k.note}</p>
        ${brave}
        <div class="btn-row"><button class="btn btn-gold" data-act="close-found">Got it</button></div>
      </div></div>`;
  }
  return "";
}

/* ---------- events ---------- */

function bind() {
  stage.onclick = onClick;
  if (screen === "hunt") bindWorld();
  if (screen === "gate") bindHold();
  stage.querySelectorAll("[data-set]").forEach((el) => {
    el.addEventListener("change", () => {
      const key = el.getAttribute("data-set");
      save[key] = el.type === "checkbox" ? el.checked : el.value;
      persist();
    });
  });
}

function onClick(ev) {
  const btn = ev.target.closest("[data-act]");
  if (!btn) return;
  const act = btn.getAttribute("data-act");
  if (act === "play") {
    save.found = [];
    save.stamp = false;
    save.arrivalDone = false;
    persist();
    go("explorer");
  } else if (act === "continue") {
    if (save.stamp) go("stamp");
    else if (save.found.length && save.explorer && save.sidekick) {
      setCaption("Welcome back. Find the rest of the tracks.");
      go("hunt");
    } else if (save.explorer && save.sidekick) go("map");
    else go("explorer");
  } else if (act === "parents") go("gate");
  else if (act === "back") go(btn.getAttribute("data-back") || "title");
  else if (act === "pick-explorer") {
    save.explorer = btn.getAttribute("data-id");
    persist();
    render();
  } else if (act === "pick-sidekick") {
    save.sidekick = btn.getAttribute("data-id");
    persist();
    render();
  } else if (act === "to-sidekick") { if (save.explorer) go("sidekick"); }
  else if (act === "to-map") { if (save.sidekick) go("map"); }
  else if (act === "to-chapter") go("chapter");
  else if (act === "to-arrival") go("arrival");
  else if (act === "to-verse") go("verse");
  else if (act === "to-memory") go("memory");
  else if (act === "to-hunt") {
    save.arrivalDone = true;
    persist();
    setCaption("");
    resetWorld();
    go("hunt");
  } else if (act === "spot") walkToSpot(btn.getAttribute("data-id"));
  else if (act === "hint") hint();
  else if (act === "ledger") { modal = { type: "ledger" }; render(); }
  else if (act === "pause") { modal = { type: "pause" }; render(); }
  else if (act === "resume" || act === "close-modal") { modal = null; render(); }
  else if (act === "close-found") {
    modal = null;
    if (save.found.length >= HUNT_ORDER.length) {
      setCaption("You found all eight kinds in this hunt. Stamp your passport when you are ready.");
    }
    render();
    lastFound = null;
  } else if (act === "to-stamp") {
    save.stamp = true;
    persist();
    chime("stamp");
    go("stamp");
  } else if (act === "title") go("title");
  else if (act === "clear-save") {
    save = defaultSave();
    persist();
    go("title");
  }
}

function findSpot(id) {
  if (modal) return;
  const k = kindById(id);
  if (!k) return;
  if (!save.found.includes(id)) {
    save.found = [...save.found, id];
    persist();
    chime("find");
  }
  const pairWord = k.board === 14 ? "fourteen will board (seven pairs)" : "two will board (one pair)";
  setCaption(`${k.name}: ${pairWord}.`);
  modal = { type: "found", kindId: id };
  lastFound = id;
  render();
}

function hint() {
  const side = sidekickById(save.sidekick);
  setCaption(worldHint(side));
  render();
}

/* ---------- explorable world ---------- */
const CELL = WORLD.cell;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hyp = Math.hypot;
let grid = null;
const hero = { x: WORLD.start.x, y: WORLD.start.y, face: 1, dist: 0, moving: false, ...newPose() };
const buddy = { x: WORLD.start.x - 110, y: WORLD.start.y - 10, face: 1, dist: 0, moving: false, alt: 0, hop: 0, ...newPose() };
/* pose: which view (side / front = walking down the screen / back = walking up), plus a damped spring that
   lets hair, hems, ears and tails swing on after the body stops, then settle. */
function newPose() { return { ph: 0, turn: 0, pf: 1, pv: "side", view: "side", svx: 0, svy: 0, hold: 0, sw: 0, swv: 0, was: false, idleT: 0, col: 0, row: 0, switches: 0 }; }
let crumbs = [];
let path = [];
let pendingFind = null;
let hintSpot = null, hintUntil = 0;
const cam = { x: 0, y: 0, s: 1, ready: false };
let els = null, rafId = 0, lastT = 0, clock = 0;
const STEP = 1 / 120;   // v7.2: fixed simulation step; drawing interpolates between steps
let acc = 0, alpha = 1;
const view = { w: 1, h: 1 };   // cached world-window size (read on resize only, never every frame)
function measureWrap() { if (els && els.wrap) { view.w = els.wrap.clientWidth || 1; view.h = els.wrap.clientHeight || 1; } }
const keys = new Set();
const brave = () => save.ageBand === "brave";

function depth(y) { return WORLD.dMin + (WORLD.dMax - WORLD.dMin) * clamp((y - WORLD.yMin) / (WORLD.yMax - WORLD.yMin), 0, 1); }
function rigFor(id, fallback) {
  if (RIGS[id]) return { ...RIGS[id], id, fallback: false };
  return { ...RIGS[fallback], id: fallback, fallback: true };
}
function segDist(x, y, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1);
  return hyp(x - (a[0] + dx * t), y - (a[1] + dy * t));
}
function buildGrid() {
  const { gw, gh } = WORLD;
  const g = new Uint8Array(gw * gh);
  const deck = WORLD.bridge.deck, half = WORLD.bridge.half + 8;
  for (let r = 0; r < gh; r++) {
    const row = WORLD.water[r];
    for (let c = 0; c < gw; c++) {
      const x = (c + 0.5) * CELL, y = (r + 0.5) * CELL;
      let b = row.charCodeAt(c) === 49;                       // painted riverbed (water + pebbles)
      if (b && segDist(x, y, deck[0], deck[1]) <= half) b = false;  // the bridge deck, between the ropes
      if (y < WORLD.yMin || y > WORLD.yMax || x < 40 || x > WORLD.W - 40) b = true;
      g[r * gw + c] = b ? 1 : 0;
    }
  }
  for (const p of WORLD.props) {
    const d = depth(p.y), rx = p.rx * d, ry = p.ry * d;
    for (let r = Math.floor((p.y - ry) / CELL); r <= Math.ceil((p.y + ry) / CELL); r++) {
      for (let c = Math.floor((p.x - rx) / CELL); c <= Math.ceil((p.x + rx) / CELL); c++) {
        if (r < 0 || c < 0 || r >= gh || c >= gw) continue;
        const x = (c + 0.5) * CELL, y = (r + 0.5) * CELL;
        if (((x - p.x) / rx) ** 2 + ((y - p.y) / ry) ** 2 <= 1.25) g[r * gw + c] = 1;
      }
    }
  }
  grid = g;
}
function cellBlocked(c, r) {
  if (c < 0 || r < 0 || c >= WORLD.gw || r >= WORLD.gh) return true;
  return grid[r * WORLD.gw + c] === 1;
}
function blocked(x, y) { return cellBlocked(Math.floor(x / CELL), Math.floor(y / CELL)); }
function nearestFree(c, r) {
  for (let rad = 1; rad < 40; rad++) {
    let best = null, bd = Infinity;
    for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) {
      if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
      if (!cellBlocked(c + dc, r + dr)) { const d = dc * dc + dr * dr; if (d < bd) { bd = d; best = [c + dc, r + dr]; } }
    }
    if (best) return best;
  }
  return null;
}
function los(x0, y0, x1, y1) {
  const n = Math.ceil(hyp(x1 - x0, y1 - y0) / (CELL / 3));
  for (let i = 1; i <= n; i++) if (blocked(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false;
  return true;
}
function findPath(sx, sy, tx, ty) {
  const { gw, gh } = WORLD;
  let tc = Math.floor(tx / CELL), tr = Math.floor(ty / CELL);
  if (cellBlocked(tc, tr)) { const n = nearestFree(tc, tr); if (!n) return null; [tc, tr] = n; tx = (tc + 0.5) * CELL; ty = (tr + 0.5) * CELL; }
  let sc = Math.floor(sx / CELL), sr = Math.floor(sy / CELL);
  if (cellBlocked(sc, sr)) { const n = nearestFree(sc, sr); if (n) [sc, sr] = n; }
  if (los(sx, sy, tx, ty)) return [{ x: tx, y: ty }];
  const N = gw * gh, G = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const heap = [];
  const push = (f, i) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  const s = sr * gw + sc, t = tr * gw + tc;
  G[s] = 0; push(0, s);
  const H = (i) => hyp((i % gw) - tc, Math.floor(i / gw) - tr);
  let found = false, guard = 0;
  while (heap.length && guard++ < 60000) {
    const [, i] = pop();
    if (closed[i]) continue;
    closed[i] = 1;
    if (i === t) { found = true; break; }
    const c = i % gw, r = (i - c) / gw;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const nc = c + dc, nr = r + dr;
      if (cellBlocked(nc, nr)) continue;
      if (dr && dc && (cellBlocked(c + dc, r) || cellBlocked(c, r + dr))) continue;
      const j = nr * gw + nc, ng = G[i] + (dr && dc ? 1.414 : 1);
      if (ng < G[j]) { G[j] = ng; came[j] = i; push(ng + H(j), j); }
    }
  }
  if (!found) return null;
  const cells = [];
  for (let i = t; i !== -1; i = came[i]) cells.push(i);
  cells.reverse();
  const pts = cells.map((i) => ({ x: ((i % gw) + 0.5) * CELL, y: (Math.floor(i / gw) + 0.5) * CELL }));
  pts[pts.length - 1] = { x: tx, y: ty };
  // string-pull
  const out = [];
  let ax = sx, ay = sy, k = 0;
  while (k < pts.length) {
    let far = k;
    for (let j = pts.length - 1; j > k; j--) if (los(ax, ay, pts[j].x, pts[j].y)) { far = j; break; }
    out.push(pts[far]); ax = pts[far].x; ay = pts[far].y; k = far + 1;
  }
  return out;
}
function seedCrumbs() {
  crumbs = [];
  for (let i = 12; i >= 0; i--) crumbs.push({ x: hero.x - i * 10, y: hero.y });
}
function resetWorld() {
  hero.x = WORLD.start.x; hero.y = WORLD.start.y; hero.face = 1; hero.dist = 0; Object.assign(hero, newPose()); Object.assign(buddy, newPose());
  buddy.x = hero.x - 110; buddy.y = hero.y; buddy.alt = 0; buddy.face = 1;
  path = []; pendingFind = null; hintSpot = null; cam.ready = false;
  seedCrumbs();
}
seedCrumbs();

function sprite(rig, cls, idAttr, label) {
  return `<div class="sprite ${cls}" id="${idAttr}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}
    style="background-image:url(assets/walk/${rig.file}?v=${BUILD_ID});background-size:${rig.cols * 100}% ${rig.rows * 100}%"></div>`;
}
function printsFor(sp) {
  const [sx, sy] = sp.trail;
  const dx = sp.x - sx, dy = sp.y - sy, L = hyp(dx, dy);
  const n = 6, ang = Math.atan2(dy, dx) * 180 / Math.PI + 90;
  const px = -dy / L, py = dx / L;
  let h = "";
  for (let i = 0; i < n; i++) {
    const t = i / n, side = i % 2 ? 1 : -1;
    const x = sx + dx * t + px * side * 12, y = sy + dy * t + py * side * 12;
    const d = depth(y);
    h += `<img class="print" draggable="false" data-spot="${sp.id}" src="assets/world/print-${sp.p}.webp?v=${BUILD_ID}" alt=""
      style="left:${x}px;top:${y}px;width:${46 * d}px;transform:translate(-50%,-50%) rotate(${ang}deg) scaleY(.62)">`;
  }
  return h;
}
// v7.2: found animals are sized by their real visible height next to the explorer (235 tall at depth 1)
const ANIMAL_H = { ox: 230, camel: 260, hart: 200, lion: 170, sheep: 140, goat: 140, raven: 85, dove: 80 };   // birds a touch larger than life so small hands can spot them
const ANIMAL_AR = { ox: 535, sheep: 449, goat: 430, hart: 355, dove: 359, camel: 376, lion: 465, raven: 445 };   // art width at 560 tall
const ART_PAD = 21 / 560;   // transparent padding top and bottom in assets/final art
// where a found animal shows itself (the raven hid in the olive tree and the dove behind a bush; they hop out beside them)
const REVEAL = { raven: { x: 1390, y: 470 }, dove: { x: 1862, y: 632 } };
function animalAt(sp) { return REVEAL[sp.id] || { x: sp.x, y: sp.y }; }
function animalBox(sp) {
  const at = animalAt(sp), d = depth(at.y);
  const vis = (ANIMAL_H[sp.id] || 180) * d, full = vis / (1 - 2 * ART_PAD), w = full * (ANIMAL_AR[sp.id] || 450) / 560;
  return `left:${at.x}px;top:${(at.y + full * ART_PAD).toFixed(1)}px;width:${w.toFixed(1)}px;height:${full.toFixed(1)}px;z-index:${Math.round(at.y)}`;
}
function worldHTML() {
  const e = rigFor(save.explorer || "juni", "juni");
  const k = rigFor(save.sidekick || "pip", "pip");
  const props = WORLD.props.map((p) => {
    const d = depth(p.y);
    return `<img class="prop" draggable="false" data-t="${p.t}" src="assets/world/${p.t}.webp?v=${BUILD_ID}" alt="" style="left:${p.x}px;top:${p.y}px;height:${p.h * d}px;z-index:${Math.round(p.y)};transform:translate(-50%,-${(p.a * 100).toFixed(1)}%)${p.f ? " scaleX(-1)" : ""}">`;
  }).join("");
  const b = WORLD.bridge;
  const bridge = `<img class="prop bridge" draggable="false" src="assets/world/bridge.webp?v=${BUILD_ID}" alt="" style="left:${b.x - b.w / 2}px;top:${b.top}px;width:${b.w}px;height:${b.h}px;z-index:3">`;
  const found = new Set(save.found);
  const spots = WORLD.spots.map((sp) => {
    const kd = kindById(sp.id), d = depth(sp.y);
    const isFound = found.has(sp.id);
    const animal = isFound
      ? `<div class="animal-at ${lastFound === sp.id ? "pop" : ""}" data-id="${sp.id}" style="${animalBox(sp)}">
           <img draggable="false" src="${fin(sp.id + ".webp")}" alt="${kd.name}"><span class="sparkles" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span></div>`
      : printsFor(sp);
    const btn = isFound ? "" : `<button class="spot-btn" data-act="spot" data-id="${sp.id}" aria-label="Tracks: walk here to look for an animal"
        style="left:${sp.x}px;top:${sp.y}px;width:${150 * d}px;height:${150 * d}px"></button>`;
    return animal + btn;
  }).join("");
  return `
    <div class="world2" id="world">
      <img class="ground" draggable="false" src="assets/world/world.webp?v=${BUILD_ID}" alt="A wide land: a meadow by the ark, an olive grove, a stream with a little bridge, rocky hills and a palm oasis." style="width:${WORLD.W}px;height:${WORLD.H}px">
      ${bridge}${props}${spots}
      ${sprite(k, "buddy " + (k.kind === "bird" ? "bird" : ""), "buddy")}
      ${sprite(e, "hero", "hero", explorerById(e.id).name + (e.fallback ? " (stand-in art)" : ""))}
    </div>
    <div class="compass hidden" id="compass" aria-hidden="true"><span>➜</span></div>
    <button class="minimap" id="minimap" aria-label="Map: tap to walk there">
      <img draggable="false" src="assets/world/world-mini.webp?v=${BUILD_ID}" alt="">
      <i class="mm-view" id="mm-view"></i>
      ${WORLD.spots.filter((s) => found.has(s.id)).map((s) => `<i class="mm-found" style="left:${s.x / WORLD.W * 100}%;top:${s.y / WORLD.H * 100}%"></i>`).join("")}
      <i class="mm-hero" id="mm-hero"></i>
    </button>
    ${e.fallback ? `<div class="art-note">Walking art for ${(EXPLORERS.find((x) => x.id === save.explorer) || { name: "this explorer" }).name} is coming. Juni walks for now.</div>` : ""}`;
}
function walkTo(x, y, findId = null) {
  const p = findPath(hero.x, hero.y, x, y);
  path = p || [];
  pendingFind = p ? findId : null;
  return !!p;
}
function walkToSpot(id) {
  if (modal) return;
  const s = WORLD.spots.find((h) => h.id === id);
  if (!s) return;
  if (save.found.includes(id) || save.reducedMotion) { findSpot(id); return; }
  walkTo(s.x, s.y + 40 * depth(s.y), id);
}
function bindWorld() {
  if (!grid) buildGrid();
  const wrap = $("#world-wrap");
  if (!wrap) return;
  els = {
    wrap, world: $("#world"), hero: $("#hero"), buddy: $("#buddy"), compass: $("#compass"),
    mmHero: $("#mm-hero"), mmView: $("#mm-view"), minimap: $("#minimap"),
    prints: [...stage.querySelectorAll(".print")]
  };
  els.printState = new Map();
  wrap.addEventListener("click", (e) => {
    if (modal || e.target.closest(".spot-btn") || e.target.closest(".minimap")) return;
    const r = wrap.getBoundingClientRect();
    const x = cam.x + (e.clientX - r.left) / cam.s, y = cam.y + (e.clientY - r.top) / cam.s;
    if (walkTo(x, y)) showTapRing(path[path.length - 1]);
  });
  els.minimap.addEventListener("click", (e) => {
    e.stopPropagation();
    if (modal) return;
    const r = els.minimap.getBoundingClientRect();
    walkTo((e.clientX - r.left) / r.width * WORLD.W, (e.clientY - r.top) / r.height * WORLD.H);
  });
  measureWrap();
  if (window.ResizeObserver) { els.ro = new ResizeObserver(() => { measureWrap(); layoutCam(true); }); els.ro.observe(wrap); }
  for (const who of [hero, buddy]) { who.px = who.x; who.py = who.y; }
  acc = 0; alpha = 1;
  layoutCam(true);
  draw();
  if (!rafId) { lastT = performance.now(); rafId = requestAnimationFrame(tick); }
}
function showTapRing(t) {
  if (!els || save.reducedMotion || !t) return;
  const ring = document.createElement("i");
  ring.className = "tap-ring";
  ring.style.left = t.x + "px"; ring.style.top = t.y + "px";
  els.world.appendChild(ring);
  setTimeout(() => ring.remove(), 700);
}
function layoutCam(snap) {
  const w = view.w, h = view.h;
  const hx = rx(hero), hy = ry(hero);
  // phones: 1.3x the field height; wide desktop windows zoom in so the world stays several screens wide
  cam.s = Math.min(Math.max(h * 1.3 / WORLD.H, w * 3.1 / WORLD.W), h * 2.6 / WORLD.H);
  const vw = w / cam.s, vh = h / cam.s;
  const tx = clamp(hx - vw / 2, 0, WORLD.W - vw), ty = clamp(hy - vh * 0.62, 0, WORLD.H - vh);
  if (snap || !cam.ready || save.reducedMotion) { cam.x = tx; cam.y = ty; cam.vx = 0; cam.vy = 0; cam.ready = true; }
  else {
    // critically damped follow: no snapping, no overshoot, smooth at any frame rate
    const wn = 5.5, dt = Math.min(lastDt, 0.05);
    for (const a of ["x", "y"]) {
      const t = a === "x" ? tx : ty, v = a === "x" ? "vx" : "vy";
      const f = 1 + 2 * dt * wn, oo = wn * wn, hoo = dt * oo, hhoo = dt * hoo, det = 1 / (f + hhoo);
      const nx = (f * cam[a] + dt * cam[v] + hhoo * t) * det; cam[v] = (cam[v] + hoo * (t - cam[a])) * det; cam[a] = nx;
    }
  }
}
function rx(who) { return who.px === undefined ? who.x : who.px + (who.x - who.px) * alpha; }
function ry(who) { return who.py === undefined ? who.y : who.py + (who.y - who.py) * alpha;
}
let lastDt = 0.016;
let loopCount = 0, loopFrame = -1;
function tick(t) {
  rafId = 0;
  if (t === loopFrame) loopCount++; else { loopFrame = t; loopCount = 1; }
  if (screen !== "hunt" || !els || !document.body.contains(els.wrap)) return;
  const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t; lastDt = dt; clock += dt;
  if (!modal) {
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 8) {
      hero.px = hero.x; hero.py = hero.y; buddy.px = buddy.x; buddy.py = buddy.y;
      step(STEP); acc -= STEP; n++;
      if (modal || screen !== "hunt" || !els) break;
    }
    if (n === 8) acc = 0;
    alpha = save.reducedMotion ? 1 : clamp(acc / STEP, 0, 1);
  } else alpha = 1;
  if (screen !== "hunt" || !els) return;
  layoutCam(false);
  draw();
  // a find re-renders and may already have restarted the loop; never run two loops at once
  if (!rafId) rafId = requestAnimationFrame(tick);
}
function step(dt) {
  const d = depth(hero.y), speed = 250 * d;
  let vx = 0, vy = 0;
  if (keys.has("left")) vx -= 1;
  if (keys.has("right")) vx += 1;
  if (keys.has("up")) vy -= 1;
  if (keys.has("down")) vy += 1;
  if (vx || vy) { path = []; pendingFind = null; const m = hyp(vx, vy); vx /= m; vy /= m; }
  else {
    while (path.length && hyp(path[0].x - hero.x, path[0].y - hero.y) < 5) path.shift();
    if (path.length) { const dx = path[0].x - hero.x, dy = path[0].y - hero.y, dd = hyp(dx, dy); vx = dx / dd; vy = dy / dd; }
  }
  const ox = hero.x, oy = hero.y;
  if (vx || vy) {
    const nx = hero.x + vx * speed * dt, ny = hero.y + vy * speed * 0.85 * dt;
    if (!blocked(nx, ny)) { hero.x = nx; hero.y = ny; }
    else if (vx && !blocked(nx, hero.y)) hero.x = nx;
    else if (vy && !blocked(hero.x, ny)) hero.y = ny;
    else if (path.length) path = findPath(hero.x, hero.y, path[path.length - 1].x, path[path.length - 1].y) || [];
    if (Math.abs(vx) > 0.2) hero.face = vx > 0 ? 1 : -1;
  }
  const moved = hyp(hero.x - ox, hero.y - oy);
  hero.moving = moved > 0.01 || path.length > 0;
  updatePose(hero, (hero.x - ox) / (dt || 0.016), (hero.y - oy) / (dt || 0.016), moved > 0.01, dt);
  hero.dist += moved;
  advanceGait(rigFor(save.explorer || "juni", "juni"), hero, moved);
  const lc = crumbs[crumbs.length - 1];
  if (hyp(hero.x - lc.x, hero.y - lc.y) > 5) { crumbs.push({ x: hero.x, y: hero.y }); if (crumbs.length > 500) crumbs.shift(); }
  // found when the explorer walks near an animal's hiding place
  const R = (brave() ? 110 : 145) * depth(hero.y);
  for (const sp of WORLD.spots) {
    if (save.found.includes(sp.id)) continue;
    if (hyp(sp.x - hero.x, (sp.y - hero.y) * 1.2) < R) { path = []; pendingFind = null; keys.clear(); findSpot(sp.id); return; }
  }
  if (pendingFind && !path.length) { const id = pendingFind; pendingFind = null; findSpot(id); return; }
  stepBuddy(dt);
}
function stepBuddy(dt) {
  const rig = rigFor(save.sidekick || "pip", "pip");
  const fly = rig.kind === "bird";
  const dh = depth(hero.y), db = depth(buddy.y);
  const followD = (fly ? 85 : 120) * dh, minGap = (fly ? 45 : 75) * dh;
  // target: a point on the explorer's own path, followD behind her
  let need = followD, tx = crumbs[0].x, ty = crumbs[0].y, tIdx = 0;
  for (let i = crumbs.length - 1; i > 0; i--) {
    const a = crumbs[i], b = crumbs[i - 1], seg = hyp(a.x - b.x, a.y - b.y);
    if (need <= seg) { const f = need / seg; tx = a.x + (b.x - a.x) * f; ty = a.y + (b.y - a.y) * f; tIdx = i - 1; break; }
    need -= seg;
  }
  const gap = hyp(hero.x - buddy.x, hero.y - buddy.y);
  if (gap < followD * 0.9 && los(buddy.x, buddy.y, hero.x, hero.y)) {
    // she came back toward us: forget the old trail, so we wait, turn and follow her new way
    crumbs = [{ x: buddy.x, y: buddy.y }, { x: hero.x, y: hero.y }];
    tx = buddy.x; ty = buddy.y;
    if (gap < minGap && !fly) {
      // too close: step aside behind her, facing the way we walk
      const ax = buddy.x + (buddy.x - hero.x) / (gap || 1) * (minGap - gap + 4), ay = buddy.y + (buddy.y - hero.y) / (gap || 1) * (minGap - gap + 4);
      if (!blocked(ax, ay)) { tx = ax; ty = ay; }
    }
  }
  // walking straight down or up the screen: step out to the side so it is not hidden behind her
  let latWant = 0;
  if (!fly && hero.moving && hero.view !== "side") {
    const side = buddy.x < hero.x - 4 ? -1 : buddy.x > hero.x + 4 ? 1 : (buddy.lside || -1);
    buddy.lside = side;
    const lx = tx + side * 0.45 * followD;
    if (!blocked(lx, ty) && los(tx, ty, lx, ty)) latWant = side * 0.45 * followD;
  }
  buddy.lat = (buddy.lat || 0) + (latWant - (buddy.lat || 0)) * (1 - Math.exp(-dt / 0.35));
  if (buddy.lat && !blocked(tx + buddy.lat, ty) && los(tx, ty, tx + buddy.lat, ty)) tx += buddy.lat;
  // never cut a corner across water: if the straight line is blocked, route around it with A* (re-planned a few times a second)
  if (!fly && !los(buddy.x, buddy.y, tx, ty)) {
    buddy.pAge = (buddy.pAge || 0) + dt;
    const end = buddy.bpath && buddy.bpath.length ? buddy.bpath[buddy.bpath.length - 1] : null;
    if (!end || buddy.pAge > 0.4 || hyp(end.x - tx, end.y - ty) > 60) { buddy.bpath = findPath(buddy.x, buddy.y, tx, ty) || []; buddy.pAge = 0; }
    while (buddy.bpath.length > 1 && hyp(buddy.bpath[0].x - buddy.x, buddy.bpath[0].y - buddy.y) < 4) buddy.bpath.shift();
    if (buddy.bpath.length) { tx = buddy.bpath[0].x; ty = buddy.bpath[0].y; }
  } else buddy.bpath = null;
  const dx = tx - buddy.x, dy = ty - buddy.y, dd = hyp(dx, dy);
  // start/stop with hysteresis so it never creeps or jitters
  if (!buddy.going && dd > 14 * db) buddy.going = true;
  if (buddy.going && dd < 3) buddy.going = false;
  let moved = 0;
  buddy.gait = 1;
  if (buddy.going && dd > 0.5) {
    const base = 250 * db;
    buddy.gait = dd > 70 * db ? 1.6 : 1;                 // falls behind -> faster trot, legs keep up
    const sp = base * buddy.gait * (dd < 20 * db ? 0.7 : 1);
    const m = Math.min(dd, sp * dt);
    const vx = dx / dd, vy = dy / dd;
    let nx = buddy.x + vx * m, ny = buddy.y + vy * m;
    if (!fly && blocked(nx, ny) && !blocked(buddy.x, buddy.y)) {
      if (!blocked(nx, buddy.y)) ny = buddy.y; else if (!blocked(buddy.x, ny)) nx = buddy.x; else { nx = buddy.x; ny = buddy.y; }
    }
    moved = hyp(nx - buddy.x, ny - buddy.y); buddy.x = nx; buddy.y = ny;
    buddy.vx = vx;
    if (Math.abs(vx) > 0.25) buddy.face = vx > 0 ? 1 : -1;  // always faces the way it walks
  }
  const bvx = buddy.going && dd > 0.5 ? dx / dd : 0, bvy = buddy.going && dd > 0.5 ? dy / dd : 0;
  buddy.moving = moved > 0.02;
  buddy.dist += moved;
  advanceGait(rig, buddy, moved);
  updatePose(buddy, bvx, bvy, buddy.moving || (fly && buddy.alt > 4 && hero.moving), dt);
  if (fly) {
    const want = buddy.moving || hero.moving ? 75 * db : 0;
    buddy.alt += (want - buddy.alt) * (1 - Math.pow(0.02, dt));
    if (!buddy.moving && !hero.moving && buddy.alt < 2 && !save.reducedMotion) {
      buddy.hop += dt;
      if (buddy.hop > 2.4) buddy.hop = 0;
    } else buddy.hop = 0;
  }
}
const VIEW_ROW = { side: 0, front: 1, back: 2 };
function updatePose(who, vx, vy, moving, dt) {
  // smoothed heading -> view, with hysteresis and a minimum hold so it never flickers
  const k = 1 - Math.exp(-dt / 0.09);
  who.svx += (vx - who.svx) * k; who.svy += (vy - who.svy) * k;
  const sp = hyp(who.svx, who.svy);
  let want = who.view;
  if (moving && sp > 1e-3) {
    const ax = Math.abs(who.svx) / sp, ay = Math.abs(who.svy) / sp;
    if (who.view === "side") { if (ay > 0.8) want = who.svy > 0 ? "front" : "back"; }
    else if (ax > 0.7) want = "side";
    else if (ay > 0.8) want = who.svy > 0 ? "front" : "back";
  }
  if (want !== who.view) {
    who.hold += dt;
    if (who.hold >= 0.18) { who.view = want; who.hold = 0; who.switches++; }
  } else who.hold = 0;
  // secondary motion: walking sway is baked into the walk frames; on stopping, the spring starts
  // from the trailing pose and rings down through the idle sway frames (reduce-motion: settle at once)
  if (moving) { who.sw = who.view === "side" ? 0.85 : Math.sin(who.dist * 0.02); who.swv = 0; who.idleT = 0; }
  else if (save.reducedMotion) { who.sw = 0; who.swv = 0; }
  else {
    who.idleT += dt;
    const h = Math.min(dt, 0.033);
    who.swv += (-38 * who.sw - 4.2 * who.swv) * h; who.sw += who.swv * h;
    if (Math.abs(who.sw) < 0.02 && Math.abs(who.swv) < 0.05) { who.sw = 0; who.swv = 0; }
  }
  who.was = moving;
  // squash-turn: a quick narrow-and-back on every view change or face flip, so turning reads as turning
  if (who.view !== who.pv || (who.view === "side" && who.face !== who.pf)) { if (!save.reducedMotion) who.turn = TURN_T; who.pv = who.view; who.pf = who.face; }
  who.turn = Math.max(0, who.turn - dt);
}
const TURN_T = 0.16;
function gaitCycle(rig, who) { return (rig.kind === "biped" ? 0.8 : 0.62) * rig.hw * depth(who.y) * (who.view === "side" ? 1 : 0.8); }
// v7.2: legs advance by distance walked at the CURRENT depth, accumulated, so moving up/down the field never skates
function advanceGait(rig, who, moved) { if (moved > 0) who.ph = (who.ph + moved / gaitCycle(rig, who)) % 1; }
function idleCol(rig, who) {
  const i = Math.max(0, Math.min(rig.idleN - 1, Math.round((Math.max(-1, Math.min(1, who.sw)) + 1) / 2 * (rig.idleN - 1))));
  return rig.walkN + i;
}
function frameFor(rig, who) {
  const walkN = rig.walkN;
  if (rig.kind === "bird") {
    if (who.alt > 4) return Math.floor(clock * 14) % walkN;
    return idleCol(rig, who);
  }
  if (!who.moving) return idleCol(rig, who);
  // one full cycle = two steps; matched to leg length so feet don't skate
  return Math.floor(who.ph * walkN) % walkN;
}
function placeSprite(el, rig, who, frame, lift = 0) {
  const X = rx(who), Y = ry(who);
  const d = depth(Y), h = rig.hw * d, w = h * rig.w / rig.h;
  const row = Math.min(rig.rows - 1, VIEW_ROW[who.view] || 0);
  who.col = frame; who.row = row;
  if (el._w !== w) { el.style.width = w + "px"; el.style.height = h + "px"; el._w = w; }
  el.style.left = (X - rig.ax * w).toFixed(2) + "px";
  el.style.top = (Y - rig.ay * h - lift).toFixed(2) + "px";
  // a flying bird draws over the explorer only when it is level with or in front of her, not behind her
  const z = String(Math.round(who.y) + (rig.kind === "bird" && lift > 4 && who !== hero && who.y > hero.y - 30 ? 400 : 1));
  if (el.style.zIndex !== z) el.style.zIndex = z;
  el.style.backgroundPosition = `${frame / (rig.cols - 1) * 100}% ${rig.rows > 1 ? row / (rig.rows - 1) * 100 : 0}%`;
  // breathing: a slow, tiny rise and fall while standing still (off with reduce motion)
  const breathe = !who.moving && !save.reducedMotion && lift < 4 ? 1 + 0.012 * Math.sin(who.idleT * 2 * Math.PI / 3.2) : 1;
  const tq = who.turn > 0 ? 1 - 0.2 * Math.sin((1 - who.turn / TURN_T) * Math.PI) : 1;
  el.style.transform = `scale(${((row === 0 ? who.face : 1) * tq).toFixed(4)}, ${breathe.toFixed(4)})`;
  if (!el._to) { el.style.transformOrigin = `${rig.ax * 100}% ${rig.ay * 100}%`; el._to = 1; }
}
function draw() {
  if (!els) return;
  const e = rigFor(save.explorer || "juni", "juni"), k = rigFor(save.sidekick || "pip", "pip");
  els.world.style.transform = `translate3d(${(-cam.x * cam.s).toFixed(2)}px, ${(-cam.y * cam.s).toFixed(2)}px, 0) scale(${cam.s})`;
  placeSprite(els.hero, e, hero, frameFor(e, hero));
  let lift = buddy.alt;
  if (buddy.hop > 0 && buddy.hop < 0.35) lift += Math.sin(buddy.hop / 0.35 * Math.PI) * 14;
  placeSprite(els.buddy, k, buddy, frameFor(k, buddy), lift);
  // tracks glow only when you are close (or the hint points at them)
  const near = (brave() ? 260 : 340), now = performance.now();
  for (const p of els.prints) {
    const sp = p.dataset.spot;
    const x = parseFloat(p.style.left), y = parseFloat(p.style.top);
    const lit = hyp(x - hero.x, y - hero.y) < near * depth(y) || (hintSpot === sp && now < hintUntil);
    if (els.printState.get(p) !== lit) { p.classList.toggle("lit", lit); els.printState.set(p, lit); }
  }
  // minimap
  els.mmHero.style.left = rx(hero) / WORLD.W * 100 + "%"; els.mmHero.style.top = ry(hero) / WORLD.H * 100 + "%";
  const vw = view.w / cam.s, vh = view.h / cam.s;
  Object.assign(els.mmView.style, { left: cam.x / WORLD.W * 100 + "%", top: cam.y / WORLD.H * 100 + "%", width: vw / WORLD.W * 100 + "%", height: vh / WORLD.H * 100 + "%" });
  // compass: always on for Little Explorer while off-trail; Brave Explorer after Hint
  const target = compassTarget();
  if (target) {
    const sx = (rx(hero) - cam.x) * cam.s, sy = (ry(hero) - e.hw * depth(ry(hero)) - cam.y) * cam.s - 26;
    const a = Math.atan2(target.y - hero.y, target.x - hero.x) * 180 / Math.PI;
    els.compass.classList.remove("hidden");
    els.compass.style.left = sx + "px"; els.compass.style.top = sy + "px";
    els.compass.firstElementChild.style.transform = `rotate(${a}deg)`;
  } else els.compass.classList.add("hidden");
}
function nearestUnfound() {
  let best = null, bd = Infinity;
  for (const sp of WORLD.spots) {
    if (save.found.includes(sp.id)) continue;
    const d = hyp(sp.trail[0] - hero.x, sp.trail[1] - hero.y);
    if (d < bd) { bd = d; best = sp; }
  }
  return best;
}
function compassTarget() {
  if (modal) return null;
  const now = performance.now();
  let sp = null;
  if (hintSpot && now < hintUntil) sp = WORLD.spots.find((s) => s.id === hintSpot && !save.found.includes(s.id));
  else if (!brave()) sp = nearestUnfound();
  if (!sp) return null;
  const onTrail = hyp(sp.trail[0] - hero.x, sp.trail[1] - hero.y) < 140 || hyp(sp.x - hero.x, sp.y - hero.y) < 300;
  if (onTrail) return null;
  return { x: sp.trail[0], y: sp.trail[1] };
}
function worldHint(side) {
  const sp = nearestUnfound();
  if (!sp) return "You already found every kind in this hunt.";
  hintSpot = sp.id; hintUntil = performance.now() + 9000;
  const zone = [...WORLD.zones].reverse().find((z) => sp.trail[0] >= z.x) || WORLD.zones[0];
  const dx = sp.trail[0] - hero.x;
  const dir = Math.abs(dx) < 250 ? "close by" : dx > 0 ? "that way →" : "← that way";
  return `${side.name} spotted tracks in ${zone.name}, ${dir}. Follow the arrow, then the glowing prints.`;
}
const KEYMAP = { ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right",
  ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down" };
window.addEventListener("keydown", (e) => {
  if (screen !== "hunt" || modal) return;
  const k = KEYMAP[e.key];
  if (!k) return;
  e.preventDefault();
  keys.add(k);
});
window.addEventListener("keyup", (e) => { const k = KEYMAP[e.key]; if (k) keys.delete(k); });
window.addEventListener("blur", () => keys.clear());
window.addEventListener("resize", () => { if (els && screen === "hunt") { measureWrap(); layoutCam(true); } });
/* read-only state for the automated regression test (no data leaves the device) */
window.__bvDebug = {
  build: BUILD_ID, depth: (y) => depth(y),
  get live() { return !!els && els.buddy === document.querySelector("#buddy") && els.hero === document.querySelector("#hero"); },
  get loops() { return loopCount; },
  placeBuddy: (x, y) => { buddy.x = x; buddy.y = y; buddy.going = false; },
  get pose() { return { hero: { view: hero.view, row: hero.row, col: hero.col, sw: hero.sw, switches: hero.switches, moving: hero.moving },
    buddy: { view: buddy.view, row: buddy.row, col: buddy.col, sw: buddy.sw, switches: buddy.switches, moving: buddy.moving } }; },
  setReduced: (v) => { save.reducedMotion = !!v; },  // test-only, not saved
  rigs: () => ({ hero: rigFor(save.explorer || "juni", "juni"), buddy: rigFor(save.sidekick || "pip", "pip") }),
  get hero() { return { ...hero }; }, get buddy() { return { ...buddy }; }, get cam() { return { ...cam }; },
  place: (x, y) => { hero.x = x; hero.y = y; path = []; seedCrumbs(); buddy.x = x - 110; buddy.y = y; if (grid && blocked(buddy.x, buddy.y)) buddy.x = x; buddy.going = false; hero.px = hero.x; hero.py = hero.y; buddy.px = buddy.x; buddy.py = buddy.y; },
  blocked: (x, y) => (grid ? blocked(x, y) : null), spots: () => WORLD.spots, world: () => ({ W: WORLD.W, H: WORLD.H, bridge: WORLD.bridge, props: WORLD.props }),
  walkTo: (x, y) => walkTo(x, y),
  animals: () => WORLD.spots.map((sp) => ({ id: sp.id, ...animalAt(sp), h: ANIMAL_H[sp.id] })),
  get crumbs() { return crumbs.length; }
};

function bindHold() {
  const hold = $("#hold");
  const msg = $("#hold-msg");
  if (!hold) return;
  const start = (e) => {
    e.preventDefault();
    hold.classList.add("holding");
    holdStarted = Date.now();
    hold.textContent = "Keep holding…";
    holdTimer = setTimeout(() => {
      parentsUnlocked = true;
      chime("ok");
      go("settings");
    }, 3000);
  };
  const stop = () => {
    hold.classList.remove("holding");
    clearTimeout(holdTimer);
    if (!parentsUnlocked && Date.now() - holdStarted < 3000) {
      hold.textContent = "Hold";
      if (msg) msg.textContent = "Hold a little longer.";
    }
  };
  hold.addEventListener("pointerdown", start);
  hold.addEventListener("pointerup", stop);
  hold.addEventListener("pointerleave", stop);
  hold.addEventListener("pointercancel", stop);
}

/* ---------- service worker (same-origin only) ---------- */
/* Old-build guard: if the server has a newer build than this page, reload once to get it.
   Same-origin file only; nothing is sent anywhere. */
fetch("version.json?t=" + Date.now(), { cache: "no-store" }).then((r) => r.ok ? r.json() : null).then((v) => {
  if (!v || String(v.build) === BUILD_ID) return;
  const u = new URL(location.href);
  if (u.searchParams.get("b") === String(v.build)) return;   // already tried once
  u.searchParams.set("b", String(v.build));
  const go = () => location.replace(u.toString());
  if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
    navigator.serviceWorker.getRegistration().then((reg) => (reg ? reg.update() : null)).catch(() => {}).finally(go);
  } else go();
}).catch(() => {});
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

render();
