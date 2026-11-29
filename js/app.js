import {
  SAVE_KEY, VERSES, EXPLORERS, SIDEKICKS, HUNT_ORDER, ROSTER,
  TOTAL_KINDS, TOTAL_ANIMALS, HUNT_SPOTS, kindById, explorerById,
  sidekickById, defaultSave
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
      <button class="spot ${found ? "found" : ""} ${justFound ? "pop" : ""}" style="left:${s.x}%;top:${s.y}%;--s:${s.s}"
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
      : `Slide the land, then tap the tracks. ${side.name} can help you look.`;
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
        </div>
        ${!done ? `<div class="pan-hint">Slide →</div>` : ""}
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
  if (screen === "hunt") bindHuntPan();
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
    go("hunt");
  } else if (act === "spot") findSpot(btn.getAttribute("data-id"));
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
    spot.scrollIntoView({ behavior: save.reducedMotion ? "auto" : "smooth", inline: "center", block: "center" });
  }
}

function bindHuntPan() {
  const wrap = $("#world-wrap");
  if (!wrap) return;
  let down = false, startX = 0, startLeft = 0, moved = false;
  wrap.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".spot")) return;
    down = true;
    moved = false;
    startX = e.clientX;
    startLeft = wrap.scrollLeft;
    wrap.classList.add("dragging");
    wrap.setPointerCapture(e.pointerId);
  });
  wrap.addEventListener("pointermove", (e) => {
    if (!down) return;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 4) moved = true;
    wrap.scrollLeft = startLeft - dx;
  });
  const end = () => {
    down = false;
    wrap.classList.remove("dragging");
  };
  wrap.addEventListener("pointerup", end);
  wrap.addEventListener("pointercancel", end);
  wrap.addEventListener("click", (e) => {
    if (moved && e.target.closest(".spot")) e.stopPropagation();
  }, true);
}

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
