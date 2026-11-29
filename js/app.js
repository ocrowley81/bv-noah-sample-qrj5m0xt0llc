import {
  SAVE_KEY, VERSES, EXPLORERS, SIDEKICKS, HUNT_ORDER, ROSTER,
  TOTAL_KINDS, TOTAL_ANIMALS, HUNT_SPOTS, kindById, explorerById,
  sidekickById, defaultSave, WALK_ART
} from "./data.js";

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
  const spots = HUNT_SPOTS.map((s) => {
    const k = kindById(s.id);
    const found = save.found.includes(s.id);
    const justFound = lastFound === s.id;
    return `
      <button class="spot ${found ? "found" : ""} ${justFound ? "pop" : ""}" style="left:${s.x}%;top:${s.y}%;--s:${s.s};z-index:${Math.round(s.y)}"
        data-act="spot" data-id="${s.id}"
        aria-label="${found ? k.name + " found" : "Tracks: look for an animal"}">
        ${found
          ? `<img class="animal" src="${fin(s.id + ".webp")}" alt="${k.name}"><span class="sparkles" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>`
          : `<img class="track" src="${fin(s.track)}" alt="">`}
      </button>`;
  }).join("");
  const done = foundN >= HUNT_ORDER.length;
  if (!caption) {
    caption = done
      ? "You found all eight kinds in this hunt. Stamp your passport when you are ready."
      : `Walk to the glowing tracks. Tap where you want to go. ${side.name} can help you look.`;
  }
  return `
    <section class="screen hunt">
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
        <div class="world" id="world">
          <img class="field" src="${fin("hunt-field.webp")}" alt="A golden meadow with olive trees and the ark being built in the distance.">
          ${spots}
          ${walkersHTML()}
        </div>
        ${!done ? `<div class="pan-hint" id="pan-hint">${matchMedia("(hover: hover)").matches ? "Click to walk · arrow keys" : "Tap to walk"}</div>` : ""}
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
  if (screen === "hunt") bindWalk();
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
    resetWalkers();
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
  const next = HUNT_SPOTS.find((s) => !save.found.includes(s.id));
  const side = sidekickById(save.sidekick);
  if (!next) {
    setCaption("You already found every kind in this hunt.");
    render();
    return;
  }
  setCaption(`${side.name} found more tracks. Look for the glowing prints.`);
  render();
  const spot = stage.querySelector(`.spot[data-id="${next.id}"]`);
  if (spot) {
    spot.classList.add("hint");
    lookAt = { x: next.x, until: performance.now() + 1800 };
    kick();
  }
}

/* ---------- walking explorer ---------- */
const Y_MIN = 64, Y_MAX = 95;          // walkable ground band, % of field height
const hero = { x: 8, y: 86, face: 1 }; // % of field
const buddy = { x: 2, y: 80 };
let walkTarget = null;                 // { x, y } in %
let pendingFind = null;                // spot id to open on arrival
let lookAt = null;                     // hint: camera looks at a spot briefly
let walking = false, stepT = 0, frameI = 0, rafId = 0, lastT = 0;
const keys = new Set();
function resetWalkers() { hero.x = 8; hero.y = 86; hero.face = 1; buddy.x = 2; buddy.y = 80; walkTarget = null; pendingFind = null; lookAt = null; }

function walkArt(id, fallbackId) {
  const a = WALK_ART[id];
  if (a) return { ...a, id, fallback: false };
  return { ...WALK_ART[fallbackId], id: fallbackId, fallback: true };
}
function walkersHTML() {
  const e = walkArt(save.explorer || "juni", "juni");
  const k = walkArt(save.sidekick || "pip", "pip");
  return `
    <div class="walker buddy ${k.fly ? "fly" : ""}" id="buddy" aria-hidden="true">
      <div class="flip"><img src="assets/walk/${k.frames[0]}" alt="" draggable="false"></div>
    </div>
    <div class="walker hero" id="hero" role="img" aria-label="${explorerById(e.id).name}${e.fallback ? " (stand-in art)" : ""}">
      <div class="shadow"></div>
      <div class="flip"><img src="assets/walk/${e.frames[0]}" alt="" draggable="false"></div>
    </div>
    ${e.fallback ? `<div class="art-note">Walking art for ${(EXPLORERS.find((x) => x.id === save.explorer) || { name: "this explorer" }).name} is coming. Juni walks for now.</div>` : ""}`;
}
function spotAnchor(s) { return { x: s.x, y: s.y - 2 }; }
function walkToSpot(id) {
  if (modal) return;
  const s = HUNT_SPOTS.find((h) => h.id === id);
  if (!s) return;
  if (save.found.includes(id)) { findSpot(id); return; }
  const a = spotAnchor(s);
  walkTarget = { x: a.x, y: Math.min(Y_MAX, Math.max(Y_MIN, a.y + 3)) };
  pendingFind = id;
  if (save.reducedMotion) { hero.x = walkTarget.x; hero.y = walkTarget.y; }
  kick();
}
function bindWalk() {
  const wrap = $("#world-wrap");
  const world = $("#world");
  if (!wrap || !world) return;
  wrap.addEventListener("click", (e) => {
    if (modal || e.target.closest(".spot")) return;
    const r = world.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 100;
    const y = ((e.clientY - r.top) / r.height) * 100;
    walkTarget = { x: clamp(x, 2, 98), y: clamp(y, Y_MIN, Y_MAX) };
    pendingFind = null;
    showTapRing(walkTarget);
    kick();
  });
  placeWalkers(true);
  kick();
}
function showTapRing(t) {
  const world = $("#world");
  if (!world || save.reducedMotion) return;
  const ring = document.createElement("i");
  ring.className = "tap-ring";
  ring.style.left = t.x + "%"; ring.style.top = t.y + "%";
  world.appendChild(ring);
  setTimeout(() => ring.remove(), 700);
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function kick() {
  if (!rafId) { lastT = performance.now(); rafId = requestAnimationFrame(tick); }
}
function tick(t) {
  rafId = 0;
  if (screen !== "hunt") return;
  const world = $("#world"), wrap = $("#world-wrap");
  if (!world || !wrap) return;
  const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
  const W = world.clientWidth, H = world.clientHeight;
  const speed = 230; // px per second on the field
  let vx = 0, vy = 0;
  if (!modal) {
    if (keys.has("left")) vx -= 1;
    if (keys.has("right")) vx += 1;
    if (keys.has("up")) vy -= 1;
    if (keys.has("down")) vy += 1;
    if (vx || vy) { walkTarget = null; pendingFind = null; }
    else if (walkTarget) {
      const dx = (walkTarget.x - hero.x) * W / 100, dy = (walkTarget.y - hero.y) * H / 100;
      const d = Math.hypot(dx, dy);
      if (d < 4) { walkTarget = null; }
      else { vx = dx / d; vy = dy / d; }
    }
  }
  const mag = Math.hypot(vx, vy);
  walking = mag > 0;
  if (walking) {
    const sp = pendingFind ? speed * 1.5 : speed;
    hero.x = clamp(hero.x + (vx / mag) * sp * dt / W * 100, 2, 98);
    hero.y = clamp(hero.y + (vy / mag) * sp * 0.75 * dt / H * 100, Y_MIN, Y_MAX);
    if (Math.abs(vx) > 0.15) hero.face = vx > 0 ? 1 : -1;
    stepT += dt;
    if (stepT > 0.2) { stepT = 0; frameI ^= 1; }
  }
  // sidekick trails behind, birds fly a little higher
  const k = WALK_ART[save.sidekick] || WALK_ART.pip;
  const bx = hero.x - hero.face * (95 / W * 100);
  const by = hero.y - (k.fly ? 16 : 2);
  const ease = save.reducedMotion ? 1 : 1 - Math.pow(0.02, dt);
  buddy.x += (bx - buddy.x) * ease;
  buddy.y += (clamp(by, 40, Y_MAX) - buddy.y) * ease;
  // found when the explorer walks near unfound tracks
  if (!modal) {
    for (const s of HUNT_SPOTS) {
      if (save.found.includes(s.id)) continue;
      const a = spotAnchor(s);
      const dx = (a.x - hero.x) * W / 100, dy = (a.y - hero.y) * H / 100;
      if ((dx * dx) / (70 * 70) + (dy * dy) / (60 * 60) < 1 || (pendingFind === s.id && !walkTarget)) {
        walkTarget = null; pendingFind = null; keys.clear();
        findSpot(s.id);
        return;
      }
    }
    if (pendingFind && !walkTarget) { const id = pendingFind; pendingFind = null; findSpot(id); return; }
  }
  placeWalkers(false);
  // camera follows the explorer (or looks at a hinted spot briefly)
  let focus = hero.x;
  if (lookAt) { if (t < lookAt.until && !walking) focus = lookAt.x; else lookAt = null; }
  const want = clamp(focus / 100 * W - wrap.clientWidth / 2, 0, W - wrap.clientWidth);
  const camEase = save.reducedMotion ? 1 : 1 - Math.pow(0.004, dt);
  wrap.scrollLeft += (want - wrap.scrollLeft) * camEase;
  if (walking || lookAt || Math.abs(want - wrap.scrollLeft) > 1 || Math.abs(bx - buddy.x) > 0.2 || Math.abs(by - buddy.y) > 0.2) {
    rafId = requestAnimationFrame(tick);
  }
}
function placeWalkers(snap) {
  const h = $("#hero"), b = $("#buddy");
  if (!h || !b) return;
  const world = $("#world"), wrap = $("#world-wrap");
  if (snap && world && wrap) {
    const W = world.clientWidth;
    wrap.scrollLeft = clamp(hero.x / 100 * W - wrap.clientWidth / 2, 0, W - wrap.clientWidth);
  }
  const depth = (y) => 0.82 + (clamp(y, Y_MIN, Y_MAX) - Y_MIN) / (Y_MAX - Y_MIN) * 0.22;
  h.style.left = hero.x + "%"; h.style.top = hero.y + "%";
  h.style.setProperty("--d", depth(hero.y).toFixed(3));
  h.style.zIndex = String(Math.round(hero.y) + 1);
  b.style.left = buddy.x + "%"; b.style.top = buddy.y + "%";
  b.style.setProperty("--d", depth(buddy.y + (b.classList.contains("fly") ? 16 : 0)).toFixed(3));
  b.style.zIndex = String(Math.round(buddy.y + (b.classList.contains("fly") ? 30 : 0)));
  h.classList.toggle("walking", walking && !save.reducedMotion);
  b.classList.toggle("walking", (walking || Math.abs(buddy.x - (hero.x)) > 3) && !save.reducedMotion);
  h.querySelector(".flip").style.transform = `scaleX(${hero.face})`;
  const bf = buddy.x <= hero.x ? 1 : -1;
  b.querySelector(".flip").style.transform = `scaleX(${bf})`;
  const e = walkArt(save.explorer || "juni", "juni");
  const k = walkArt(save.sidekick || "pip", "pip");
  const fi = (save.reducedMotion || !walking) ? 0 : frameI;
  const hi = h.querySelector("img"), bi = b.querySelector("img");
  const hs = "assets/walk/" + e.frames[Math.min(fi, e.frames.length - 1)];
  const bs = "assets/walk/" + k.frames[k.fly && !save.reducedMotion ? frameI % k.frames.length : Math.min(fi, k.frames.length - 1)];
  if (!hi.src.endsWith(hs)) hi.src = hs;
  if (!bi.src.endsWith(bs)) bi.src = bs;
}
const KEYMAP = { ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right",
  ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down" };
window.addEventListener("keydown", (e) => {
  if (screen !== "hunt" || modal) return;
  const k = KEYMAP[e.key];
  if (!k) return;
  e.preventDefault();
  keys.add(k);
  kick();
});
window.addEventListener("keyup", (e) => { const k = KEYMAP[e.key]; if (k) keys.delete(k); });
window.addEventListener("blur", () => keys.clear());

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
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

render();
