import {
  SAVE_KEY, VERSES, EXPLORERS, SIDEKICKS, HUNT_ORDER, ROSTER,
  kindById, explorerById, sidekickById, defaultSave, RIGS, PLAN_FLAGS
} from "./data.js?v=8";
import { WORLD } from "./world-data.js?v=8";

const BUILD_ID = "8";
const BUILD_LABEL = "Build v8 · Nov 30, 2026";
/* Test-only route: the regression scripts open the game with ?test=1 to get a read-only hook.
   Normal players never get window.__bvDebug. Nothing is sent anywhere either way. */
const TEST = new URLSearchParams(location.search).has("test");

const stage = document.getElementById("stage");
const $ = (sel, el = stage) => el.querySelector(sel);
const HOVER = matchMedia("(hover: hover) and (pointer: fine)").matches;
const TAPWORD = HOVER ? "Click" : "Tap";

let save = load();
let screen = "title";
let modal = null; // { type: "pause" | "journal" | "found" | "confirm" | "done", ... }
let caption = "";
let lastFound = null;
let parentsUnlocked = false;
let walkedOnce = false;
let guardUntil = 0;        // touch guard: ignore taps for a moment after the grown-ups gate opens
let gateCode = null;

function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultSave();
    const data = { ...defaultSave(), ...JSON.parse(raw) };
    if (!Array.isArray(data.found)) data.found = [];
    if (typeof data.sound !== "boolean") data.sound = true;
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
  const p = $("#cap");
  if (p) p.textContent = text;
}

/* ---------- sound: one shared audio context, unlocked by the first tap (iPhone needs that) ---------- */
let AC = null;
function audio() {
  if (!AC) {
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { AC = null; }
  }
  return AC;
}
function unlockAudio() {
  const ctx = audio();
  if (!ctx) return;
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  try {   // a silent blip started from inside the tap unlocks Safari's audio for later sounds
    const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
    s.buffer = b; s.connect(ctx.destination); s.start(0);
  } catch { /* fine */ }
}
["pointerdown", "touchend", "keydown"].forEach((ev) => window.addEventListener(ev, unlockAudio, { passive: true }));
function tone(ctx, t0, f0, f1, dur, vol, type = "sine") {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t0);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur * 0.8);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(ctx.destination); o.start(t0); o.stop(t0 + dur + 0.02);
}
let soundsPlayed = 0;
function chime(kind = "find") {
  if (!save.sound) return;          // its own switch now; Reduce motion no longer mutes the game
  const ctx = audio();
  if (!ctx) return;
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  try {
    const t = ctx.currentTime + 0.01;
    soundsPlayed++;
    if (kind === "thump") {          // the stamp pressing down
      tone(ctx, t, 140, 48, 0.32, 0.5);
      tone(ctx, t, 90, 40, 0.22, 0.35, "triangle");
    } else if (kind === "cheer") {   // all found: a bright little run
      [523, 659, 784, 1047].forEach((f, i) => tone(ctx, t + i * 0.11, f, f, 0.34, 0.12, "triangle"));
    } else if (kind === "wiggle") {
      tone(ctx, t, 520, 780, 0.18, 0.08); tone(ctx, t + 0.12, 780, 620, 0.16, 0.06);
    } else if (kind === "ok") tone(ctx, t, 523, 784, 0.25, 0.08);
    else tone(ctx, t, 660, 880, 0.3, 0.09);          // find
  } catch { /* no audio is fine */ }
}

/* ---------- screens ---------- */

function render() {
  stage.classList.toggle("reduced", !!save.reducedMotion);
  stage.dataset.screen = screen;
  if (screen === "title") stage.innerHTML = titleScreen();
  else if (screen === "explorer") stage.innerHTML = explorerScreen();
  else if (screen === "sidekick") stage.innerHTML = sidekickScreen();
  else if (screen === "story") stage.innerHTML = storyScreen();
  else if (screen === "map") stage.innerHTML = mapScreen();
  else if (screen === "hunt") stage.innerHTML = huntScreen();
  else if (screen === "stamp") stage.innerHTML = stampScreen();
  else if (screen === "gate") stage.innerHTML = gateScreen();
  else if (screen === "settings") stage.innerHTML = settingsScreen();
  bind();
}

const slot = () => `<div id="modal-slot">${modalHTML()}</div>`;

function titleScreen() {
  const canContinue = !!(save.explorer && save.sidekick);
  const started = canContinue && (save.found.length > 0 || save.stamp || save.arrivalDone);
  return `
    <section class="screen title-screen" aria-label="Title">
      <img class="title-art" src="${art("title_clean.jpg")}" alt="Juni holds the Lamplight Compass, with Pip the dove, as the sun sets over the water and a distant ark.">
      <div class="title-scrim"></div>
      <div class="title-ui">
        <div class="brand">
          <h1>Bible <span>Voyage</span></h1>
          <p>Noah’s Ark · Animal Tracks</p>
          <span class="sample-tag">Playable sample</span>
        </div>
        <div class="title-actions">
          ${started
            ? `<button class="btn btn-gold btn-big" data-act="continue">${save.stamp ? "See my passport" : "Continue"}</button>
               <button class="btn btn-ghost" data-act="ask-restart">Play again</button>`
            : `<button class="btn btn-gold btn-big" data-act="play">Play</button>`}
          <button class="parents-link" data-act="parents">Grown-ups</button>
        </div>
      </div>
      ${slot()}
    </section>`;
}

function explorerScreen() {
  const cards = EXPLORERS.map((e) => `
    <button type="button" class="card tall ${save.explorer === e.id ? "selected" : ""}" data-act="pick-explorer" data-id="${e.id}" aria-pressed="${save.explorer === e.id}">
      <img src="${art(e.file)}" alt="${e.name}" draggable="false">
      <div class="name">${e.name}</div>
    </button>`).join("");
  return `
    <section class="screen pick">
      ${topbar("Who will explore?", "title")}
      <p class="hint-line">${TAPWORD} a face to choose.</p>
      <div class="select-wrap explorers" id="scroller">
        <div class="grid-explorers">${cards}</div>
      </div>
      <div class="more-cue hidden" id="more-cue" aria-hidden="true">More below ↓</div>
    </section>`;
}

function sidekickScreen() {
  const cards = SIDEKICKS.map((s) => `
    <button type="button" class="card ${save.sidekick === s.id ? "selected" : ""}" data-act="pick-sidekick" data-id="${s.id}" aria-pressed="${save.sidekick === s.id}">
      <img src="${art(s.file)}" alt="${s.name} the ${s.kind}" draggable="false">
      <div class="name">${s.name}</div>
      <div class="line">${s.kind}</div>
    </button>`).join("");
  return `
    <section class="screen pick">
      ${topbar("Pick a friend", "explorer")}
      <p class="hint-line">${TAPWORD} a friend to walk with you.</p>
      <div class="select-wrap sidekicks" id="scroller">
        <div class="grid-sidekicks">${cards}</div>
      </div>
      <div class="more-cue hidden" id="more-cue" aria-hidden="true">More friends below ↓</div>
    </section>`;
}

function storyScreen() {
  const v = VERSES.gen622;
  return `
    <section class="screen story-screen">
      <img class="story-bg" src="${fin("chapter-card.webp")}" alt="" draggable="false">
      <div class="story-topbar">
        <button class="btn-icon" data-act="back" data-back="sidekick" aria-label="Back">←</button>
        <button class="btn-chip" data-act="to-map">Voyage Map</button>
      </div>
      <div class="story-body">
        <img class="noah" src="${art("noah.jpg")}" alt="Noah stands beside the ark he is building, smiling." draggable="false">
        <div class="story-text">
          <p class="chapter-kicker">Chapter 1 · Animal Tracks</p>
          <p class="story">God told Noah to build a big ark. Noah did everything God said.</p>
          <div class="verse-card">
            <p class="ref">${v.ref} · King James Version</p>
            <blockquote>${v.text}</blockquote>
          </div>
          <button class="btn btn-gold btn-big" data-act="to-hunt">Find the animals</button>
        </div>
      </div>
    </section>`;
}

function mapScreen() {
  const exp = explorerById(save.explorer);
  const side = sidekickById(save.sidekick);
  return `
    <section class="screen map-screen">
      ${topbar("Voyage Map", "story")}
      <img class="map-art" src="${art("frame3_map_noah_lit.jpg")}" alt="Juni points at the Voyage Map. Noah’s island shows the ark. Other islands stay locked in this sample." draggable="false">
      <div class="map-panel">
        <p>Only Noah’s island is open. You are playing as ${exp.name} with ${side.name}.</p>
        <button class="btn btn-gold" data-act="to-story">Go to Noah’s island</button>
      </div>
    </section>`;
}

function huntScreen() {
  const exp = explorerById(save.explorer);
  const side = sidekickById(save.sidekick);
  const done = save.found.length >= HUNT_ORDER.length;
  if (!caption) {
    caption = done
      ? "You found every animal! Stamp your passport."
      : `Follow the tracks to find each animal. ${TAPWORD} where you want to walk.`;
  }
  return `
    <section class="screen hunt ${save.ageBand === "brave" ? "brave-mode" : ""}">
      <div class="hunt-top">
        <button class="btn-icon" data-act="pause" aria-label="Pause">❚❚</button>
        <div class="party">
          <img src="${art(exp.file)}" alt="${exp.name}" draggable="false">
          <img src="${art(side.file)}" alt="${side.name}" draggable="false">
        </div>
        <div class="hunt-name">Animal Tracks</div>
        <div class="counter" id="counter" aria-live="polite">${save.found.length} / ${HUNT_ORDER.length}</div>
      </div>
      <div class="world-wrap" id="world-wrap">
        ${worldHTML()}
        ${!done ? `<div class="pan-hint ${walkedOnce ? "faded" : ""}" id="pan-hint">${HOVER
          ? `<b>Click</b> where you want to walk<span class="ph-or">or use</span><kbd aria-label="arrow keys">← ↑ ↓ →</kbd>`
          : `<b>Tap</b> where you want to walk`}</div>` : ""}
      </div>
      <div class="caption ${save.captions ? "" : "no-words"}">
        <p id="cap" ${save.captions ? "" : "hidden"}>${caption}</p>
        <div class="hunt-tools" id="hunt-tools">${toolsHTML()}</div>
      </div>
      ${slot()}
    </section>`;
}
function toolsHTML() {
  const done = save.found.length >= HUNT_ORDER.length;
  return `<button class="tool" data-act="hint">Hint</button>
    <button class="tool" data-act="journal">Animals</button>
    ${done ? `<button class="tool tool-stamp glow" data-act="to-stamp">Stamp</button>` : ""}`;
}

function stampScreen() {
  const v = VERSES.gen622;
  return `
    <section class="screen stamp-screen">
      ${topbar("Voyage Passport", "hunt")}
      <div class="passport ${save.reducedMotion ? "reduced" : ""}">
        <div class="passport-book">
          <h2>You did it!</h2>
          <p class="stamp-sub">You found every animal on Noah’s island.</p>
          <div class="stamp-wrap" id="stamp-wrap"><img class="stamp-art" src="${fin("stamp.webp")}" alt="Passport stamp with the ark and a dove." draggable="false"><span class="sparkles big" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span></div>
          <p class="stamp-label">Chapter 1 · Animal Tracks</p>
          <div class="verse-card small">
            <p class="ref">${v.ref} · King James Version</p>
            <blockquote>${v.text}</blockquote>
          </div>
          <p class="fine">Saved on this device only.</p>
        </div>
        <div class="confetti" aria-hidden="true">${"<i></i>".repeat(18)}</div>
        <div class="btn-row">
          <button class="btn btn-gold btn-big" data-act="title">Done</button>
          <button class="btn btn-teal" data-act="ask-restart">Play again</button>
        </div>
      </div>
      ${slot()}
    </section>`;
}

const NUMWORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
function newGateCode() {
  const d = []; while (d.length < 3) { const n = 1 + Math.floor(Math.random() * 9); if (!d.includes(n)) d.push(n); }
  gateCode = { want: d, got: [] };
}
function gateScreen() {
  if (!gateCode) newGateCode();
  const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9, "⌫", 0].map((k) => `<button class="key" data-act="${k === "⌫" ? "gate-del" : "gate-key"}" data-id="${k}" aria-label="${k === "⌫" ? "Delete" : k}">${k}</button>`).join("");
  const boxes = [0, 1, 2].map((i) => `<span class="digit">${gateCode.got[i] ?? ""}</span>`).join("");
  return `
    <section class="screen gate">
      ${topbar("Grown-ups only", "title")}
      <div class="gate-body">
        <p class="gate-ask">Ask a grown-up to help.</p>
        <p class="gate-q">Type the numbers:<br><strong>${gateCode.want.map((n) => NUMWORDS[n]).join(", ")}</strong></p>
        <div class="digits" id="digits">${boxes}</div>
        <p id="gate-msg" class="gate-msg" aria-live="polite"></p>
        <div class="keypad">${keys}</div>
        <p class="fine">This gate stores nothing and sends nothing.</p>
      </div>
    </section>`;
}

function settingsScreen() {
  const v = VERSES.gen72_3, c = VERSES.gen614_16;
  const rows = ROSTER.map((k) => {
    const flag = PLAN_FLAGS[k.id];
    return `<tr class="${k.inHunt ? "" : "dim"}${flag ? " flag" : ""}"><td>${k.name}${flag ? ` <span class="flag-mark" title="${flag}">⚑</span>` : ""}</td><td>${k.group}</td><td>${k.draft}</td><td>${k.verse}</td><td>${k.inHunt ? "Yes" : ""}</td></tr>`;
  }).join("");
  const flags = Object.entries(PLAN_FLAGS).map(([id, t]) => `<li><strong>${kindById(id).name}:</strong> ${t}</li>`).join("");
  return `
    <section class="screen settings">
      ${topbar("Grown-ups", "title")}
      <div class="settings-body">
        <div class="set-group">
          <label>Age band
            <select data-set="ageBand">
              <option value="little" ${save.ageBand === "little" ? "selected" : ""}>Little Explorer (4–6)</option>
              <option value="brave" ${save.ageBand === "brave" ? "selected" : ""}>Brave Explorer (7–10)</option>
            </select>
          </label>
          <label>Captions (words only; buttons always stay)
            <input type="checkbox" data-set="captions" ${save.captions ? "checked" : ""}>
          </label>
          <label>Sound
            <input type="checkbox" data-set="sound" ${save.sound ? "checked" : ""}>
          </label>
          <label>Reduce motion
            <input type="checkbox" data-set="reducedMotion" ${save.reducedMotion ? "checked" : ""}>
          </label>
        </div>
        <p>Progress stays on this device only. Nothing is sent anywhere. This sample has no account, ads, or purchases.</p>

        <h3 class="set-h">The ark’s pattern</h3>
        <div class="verse-card">
          <p class="ref">${c.ref} · King James Version</p>
          <blockquote>${c.text}</blockquote>
        </div>

        <h3 class="set-h">Ark boarding list <span class="ruling">Needs the pastor’s ruling</span></h3>
        <p>Until the pastor rules, children see only the verse’s own words: “by sevens” or “by two”. They do not see clean or unclean tags, pair counts or totals. The draft groups below are for grown-ups to review and are not shown in play. The names are for play; Genesis does not list these kinds.</p>
        <div class="table-scroll"><table class="ledger">
          <thead><tr><th>Kind</th><th>Group</th><th>Draft tag (pending)</th><th>Verse wording</th><th>In hunt</th></tr></thead>
          <tbody>${rows}</tbody>
        </table></div>
        <div class="verse-card">
          <p class="ref">${v.ref} · King James Version</p>
          <blockquote>${v.text}</blockquote>
        </div>
        <div class="plan-flags"><p><strong>⚑ For Aaron to decide (not changed yet):</strong></p><ul>${flags}</ul></div>

        <div class="btn-row">
          <button class="btn btn-ink" data-act="ask-clear">Clear save</button>
          <button class="btn btn-gold" data-act="title">Done</button>
        </div>
        <p class="build-tag">${BUILD_LABEL}</p>
      </div>
      ${slot()}
    </section>`;
}

function topbar(title, back) {
  return `
    <div class="topbar">
      <button class="btn-icon" data-act="back" data-back="${back}" aria-label="Back">←</button>
      <h2>${title}</h2>
    </div>`;
}

function closeX() { return `<button class="modal-x" data-act="close-modal" aria-label="Close">✕</button>`; }
function modalHTML() {
  if (!modal) return "";
  if (modal.type === "pause") {
    return `
      <div class="modal-back" data-backdrop="1"><div class="modal small" role="dialog" aria-label="Paused">
        ${closeX()}
        <h3>Paused</h3>
        <div class="btn-row col">
          <button class="btn btn-gold btn-big" data-act="close-modal">Keep playing</button>
          <button class="btn btn-teal" data-act="title">Title</button>
          <button class="btn btn-line" data-act="parents">Grown-ups</button>
        </div>
        <p class="build-tag" id="build-tag">${BUILD_LABEL}</p>
      </div></div>`;
  }
  if (modal.type === "journal") {
    const faces = HUNT_ORDER.map((id) => {
      const k = kindById(id), got = save.found.includes(id);
      return `<div class="jface ${got ? "got" : ""}"><div class="jimg"><img src="${fin(id + ".webp")}" alt="${got ? k.name : "Not found yet"}" draggable="false">${got ? "" : `<b aria-hidden="true">?</b>`}</div><span>${got ? k.name : "?"}</span></div>`;
    }).join("");
    return `
      <div class="modal-back" data-backdrop="1"><div class="modal journal" role="dialog" aria-label="Animals found">
        ${closeX()}
        <h3>My animals <small>${save.found.length} of ${HUNT_ORDER.length}</small></h3>
        <div class="jgrid">${faces}</div>
      </div></div>`;
  }
  if (modal.type === "found") {
    const k = kindById(modal.kindId);
    const brave = save.ageBand === "brave" && k.group === "Fowl"
      ? `<p class="brave-line">“Of fowls also of the air by sevens, the male and the female” (Genesis 7:3).</p>` : "";
    return `
      <div class="modal-back" data-backdrop="1"><div class="modal found" role="dialog" aria-label="${k.name} found">
        ${closeX()}
        <div class="found-stage"><img class="found-art" src="${fin(k.id + ".webp")}" alt="${k.name}" draggable="false"><span class="sparkles big" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span></div>
        <div class="found-text">
          <h3>${k.name}</h3>
          <p class="board-count">The verse says: ${k.verse}.</p>
          <p class="found-note">${k.note}</p>
          ${brave}
          <div class="btn-row"><button class="btn btn-gold btn-big" data-act="close-modal">Got it</button></div>
        </div>
      </div></div>`;
  }
  if (modal.type === "done") {
    return `
      <div class="modal-back celebrate" data-backdrop="1"><div class="modal done" role="dialog" aria-label="All found">
        <div class="confetti" aria-hidden="true">${"<i></i>".repeat(18)}</div>
        <h3>You found every animal!</h3>
        <p>Stamp your passport.</p>
        <button class="stamp-btn glow" data-act="to-stamp" aria-label="Stamp my passport"><img src="${fin("stamp.webp")}" alt="" draggable="false"><span>Stamp!</span></button>
      </div></div>`;
  }
  if (modal.type === "confirm") {
    const C = {
      restart: ["Start again?", "This clears the animals you found.", "Yes, start again", "No, keep them"],
      clear: ["Clear the save?", "This clears the explorer, friend and animals found on this device.", "Clear save", "Cancel"],
      leave: ["Leave the game?", "Your animals are saved on this device.", "Leave", "Stay and play"]
    }[modal.kind];
    return `
      <div class="modal-back" data-backdrop="1"><div class="modal small" role="alertdialog" aria-label="${C[0]}">
        <h3>${C[0]}</h3>
        <p>${C[1]}</p>
        <div class="btn-row col">
          <button class="btn btn-gold btn-big" data-act="close-modal">${C[3]}</button>
          <button class="btn btn-line" data-act="confirm-yes">${C[2]}</button>
        </div>
      </div></div>`;
  }
  return "";
}

function openModal(m) {
  modal = m;
  const s = $("#modal-slot");
  if (s) s.innerHTML = modalHTML(); else render();
  if (screen === "hunt") { keys.clear(); }
  const f = s && s.querySelector(".btn-gold, .stamp-btn");
  if (f && HOVER) f.focus({ preventScroll: true });
}
function closeModal() {
  const was = modal;
  modal = null;
  const s = $("#modal-slot");
  if (s) s.innerHTML = "";
  if (was && was.type === "found") {
    lastFound = null;
    // the animal steps out once the card is closed, so the child sees it happen
    stage.querySelectorAll(".animal-at.await").forEach((el) => { el.classList.remove("await"); if (el.dataset.enter) el.classList.add(el.dataset.enter); });
    if (save.found.length >= HUNT_ORDER.length && !save.stamp) {
      setCaption("You found every animal! Stamp your passport.");
      chime("cheer");
      openModal({ type: "done" });
    }
  }
}

/* ---------- events ---------- */

function bind() {
  stage.onclick = onClick;
  if (screen === "hunt") bindWorld();
  if (screen === "stamp") stampIn();
  if (screen === "explorer" || screen === "sidekick") bindMoreCue();
  stage.querySelectorAll("[data-set]").forEach((el) => {
    el.addEventListener("change", () => {
      if (performance.now() < guardUntil) { render(); return; }
      const key = el.getAttribute("data-set");
      save[key] = el.type === "checkbox" ? el.checked : el.value;
      persist();
      if (key === "reducedMotion") stage.classList.toggle("reduced", !!save.reducedMotion);
      if (key === "sound" && save.sound) chime("ok");
    });
  });
}
function bindMoreCue() {
  const sc = $("#scroller"), cue = $("#more-cue");
  if (!sc || !cue) return;
  const upd = () => cue.classList.toggle("hidden", sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 12);
  sc.addEventListener("scroll", upd, { passive: true });
  requestAnimationFrame(upd);
  cue.onclick = () => sc.scrollBy({ top: sc.clientHeight * 0.7, behavior: save.reducedMotion ? "auto" : "smooth" });
}
// stop the first touch after the gate opens from landing on a setting under the finger
stage.addEventListener("click", (e) => { if (performance.now() < guardUntil) { e.preventDefault(); e.stopPropagation(); } }, true);
stage.addEventListener("pointerdown", (e) => { if (performance.now() < guardUntil) { e.preventDefault(); e.stopPropagation(); } }, true);

function onClick(ev) {
  if (ev.target.closest("[data-backdrop]") && ev.target === ev.target.closest("[data-backdrop]")) {
    if (modal) closeModal();     // tap outside = close (for a question, that is the safe "no")
    return;
  }
  const btn = ev.target.closest("[data-act]");
  if (!btn) return;
  const act = btn.getAttribute("data-act");
  if (act === "play") startOver();
  else if (act === "ask-restart") openModal({ type: "confirm", kind: "restart" });
  else if (act === "ask-clear") openModal({ type: "confirm", kind: "clear" });
  else if (act === "confirm-yes") {
    const k = modal && modal.kind;
    modal = null;
    if (k === "restart") startOver();
    else if (k === "clear") { save = defaultSave(); persist(); walkedOnce = false; go("title"); }
    else if (k === "leave") leaveGame();
  } else if (act === "continue") {
    if (save.stamp) go("stamp");
    else if (save.arrivalDone && save.explorer && save.sidekick) {
      setCaption(save.found.length ? "Welcome back. Find the rest of the tracks." : "");
      resetWorld();
      go("hunt");
    } else if (save.explorer && save.sidekick) go("story");
    else go("explorer");
  } else if (act === "parents") { newGateCode(); go("gate"); }
  else if (act === "back") go(btn.getAttribute("data-back") || "title");
  else if (act === "pick-explorer") {
    save.explorer = btn.getAttribute("data-id");
    persist();
    pickThen(btn, "sidekick");
  } else if (act === "pick-sidekick") {
    save.sidekick = btn.getAttribute("data-id");
    persist();
    pickThen(btn, "story");
  } else if (act === "to-map") go("map");
  else if (act === "to-story") go("story");
  else if (act === "to-hunt") {
    save.arrivalDone = true;
    persist();
    setCaption("");
    resetWorld();
    go("hunt");
  } else if (act === "spot") walkToSpot(btn.getAttribute("data-id"));
  else if (act === "hint") hint();
  else if (act === "journal") openModal({ type: "journal" });
  else if (act === "pause") openModal({ type: "pause" });
  else if (act === "close-modal") closeModal();
  else if (act === "to-stamp") {
    save.stamp = true;
    persist();
    go("stamp");
  } else if (act === "title") go("title");
  else if (act === "gate-key") gateKey(+btn.getAttribute("data-id"));
  else if (act === "gate-del") { gateCode.got.pop(); gateDigits(); }
}
function startOver() {
  save.found = [];
  save.stamp = false;
  save.arrivalDone = false;
  persist();
  walkedOnce = false;
  caption = "";
  go("explorer");
}
function pickThen(btn, next) {
  stage.querySelectorAll(".card.selected").forEach((c) => { c.classList.remove("selected"); c.setAttribute("aria-pressed", "false"); });
  btn.classList.add("selected"); btn.setAttribute("aria-pressed", "true");
  chime("ok");
  const at = screen;
  setTimeout(() => { if (screen === at) go(next); }, save.reducedMotion ? 120 : 380);
}
function gateDigits() {
  const d = $("#digits");
  if (d) d.innerHTML = [0, 1, 2].map((i) => `<span class="digit">${gateCode.got[i] ?? ""}</span>`).join("");
}
function gateKey(n) {
  if (gateCode.got.length >= 3) return;
  gateCode.got.push(n);
  gateDigits();
  if (gateCode.got.length < 3) return;
  if (gateCode.got.every((x, i) => x === gateCode.want[i])) {
    parentsUnlocked = true;
    gateCode = null;
    guardUntil = performance.now() + 500;
    go("settings");
    const s = $(".settings");
    if (s) { s.classList.add("guarded"); setTimeout(() => s.classList.remove("guarded"), 500); }
  } else {
    const m = $("#gate-msg");
    if (m) m.textContent = "Not quite. Try these numbers.";
    setTimeout(() => { if (screen !== "gate") return; newGateCode(); const keep = $("#gate-msg") && $("#gate-msg").textContent; render(); const m2 = $("#gate-msg"); if (m2) m2.textContent = keep; }, 600);
  }
}
function stampIn() {
  const w = $("#stamp-wrap");
  if (!w) return;
  if (save.reducedMotion) { chime("thump"); return; }
  w.classList.add("pressing");
  setTimeout(() => { if (screen !== "stamp") return; chime("thump"); stage.classList.add("shake"); w.classList.add("landed"); setTimeout(() => stage.classList.remove("shake"), 400); setTimeout(() => chime("cheer"), 380); }, 520);
}

/* Back button: keep one guard entry in history and ask before leaving. */
let leaving = false;
function armBack() { try { history.pushState({ bv: 1 }, ""); } catch { /* fine */ } }
window.addEventListener("popstate", () => {
  if (leaving) return;
  armBack();
  if (modal && modal.type !== "confirm") { closeModal(); return; }
  if (!modal) openModal({ type: "confirm", kind: "leave" });
});
function leaveGame() {
  leaving = true;
  history.go(-2);
  setTimeout(() => { leaving = false; render(); }, 800);   // nowhere to go back to: stay on the title
}
/* no long-press menus or text selection anywhere in the game */
document.addEventListener("contextmenu", (e) => e.preventDefault());
document.addEventListener("selectstart", (e) => { if (!e.target.closest || !e.target.closest("input, select")) e.preventDefault(); });
document.addEventListener("dragstart", (e) => e.preventDefault());
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && modal) { e.preventDefault(); closeModal(); }
});

function findSpot(id) {
  if (modal) return;
  const k = kindById(id);
  if (!k) return;
  const isNew = !save.found.includes(id);
  if (isNew) {
    save.found = [...save.found, id];
    persist();
    chime("find");
  }
  setCaption(`You found the ${k.name.toLowerCase()}! The verse says ${k.verse}.`);
  lastFound = id;
  if (isNew) showFoundInWorld(id);
  openModal({ type: "found", kindId: id });
}

function hint() {
  const side = sidekickById(save.sidekick);
  setCaption(worldHint(side));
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
// v8: hart, lion and camel step out into the open instead of standing behind a tree, bush or palm
const REVEAL_HART = { x: 800, y: 670 }, REVEAL_LION = { x: 3110, y: 745 }, REVEAL_CAMEL = { x: 2920, y: 620 };
const REVEAL = { raven: { x: 1390, y: 470 }, dove: { x: 1862, y: 632 }, hart: REVEAL_HART, lion: REVEAL_LION, camel: REVEAL_CAMEL };
function animalAt(sp) { return REVEAL[sp.id] || { x: sp.x, y: sp.y }; }
function animalBox(sp) {
  const at = animalAt(sp), d = depth(at.y);
  const vis = (ANIMAL_H[sp.id] || 180) * d, full = vis / (1 - 2 * ART_PAD), w = full * (ANIMAL_AR[sp.id] || 450) / 560;
  return `left:${at.x}px;top:${(at.y + full * ART_PAD).toFixed(1)}px;width:${w.toFixed(1)}px;height:${full.toFixed(1)}px;z-index:${Math.round(at.y)}`;
}
function worldHTML() {
  const e = rigFor(save.explorer || "juni", "juni");
  const k = rigFor(save.sidekick || "pip", "pip");
  const props = WORLD.props.map((p, i) => {
    const d = depth(p.y);
    return `<img class="prop" draggable="false" data-i="${i}" data-t="${p.t}" src="assets/world/${p.t}.webp?v=${BUILD_ID}" alt="" style="left:${p.x}px;top:${p.y}px;height:${p.h * d}px;z-index:${Math.round(p.y)};transform:translate(-50%,-${(p.a * 100).toFixed(1)}%)${p.f ? " scaleX(-1)" : ""}">`;
  }).join("");
  const b = WORLD.bridge;
  const bridge = `<img class="prop bridge" draggable="false" src="assets/world/bridge.webp?v=${BUILD_ID}" alt="" style="left:${b.x - b.w / 2}px;top:${b.top}px;width:${b.w}px;height:${b.h}px;z-index:3">`;
  const found = new Set(save.found);
  const spots = WORLD.spots.map((sp) => (found.has(sp.id) ? animalHTML(sp, false) : printsFor(sp) + spotBtnHTML(sp))).join("");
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
function animalHTML(sp, pop) {
  const kd = kindById(sp.id);
  const at = animalAt(sp), out = pop && REVEAL[sp.id];
  const move = out ? `;--fx:${(sp.x - at.x).toFixed(0)}px;--fy:${(sp.y - at.y).toFixed(0)}px` : "";
  return `<div class="animal-at ${pop ? "await" : ""}" data-enter="${out ? "stepout" : pop ? "pop" : ""}" data-id="${sp.id}" role="img" aria-label="${kd.name}" style="${animalBox(sp)}${move}">
           <img draggable="false" src="${fin(sp.id + ".webp")}" alt=""><span class="sparkles" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span></div>`;
}
function spotBtnHTML(sp) {
  const d = depth(sp.y);
  return `<button class="spot-btn" data-act="spot" data-id="${sp.id}" aria-label="Tracks: walk here to look for an animal"
        style="left:${sp.x}px;top:${sp.y}px;width:max(${150 * d}px, var(--mins, 0px));height:max(${150 * d}px, var(--mins, 0px))"></button>`;
}
/* v8: a find updates only what changed (no world rebuild, no re-requested pictures) */
function showFoundInWorld(id) {
  if (!els || !els.world) return;
  const sp = WORLD.spots.find((s) => s.id === id);
  els.world.querySelectorAll(`.print[data-spot="${id}"], .spot-btn[data-id="${id}"]`).forEach((n) => n.remove());
  els.prints = els.prints.filter((p) => p.dataset.spot !== id);
  els.world.insertAdjacentHTML("beforeend", animalHTML(sp, !save.reducedMotion));
  els.animals = [...els.world.querySelectorAll(".animal-at")];
  if (els.minimap) els.minimap.insertAdjacentHTML("beforeend", `<i class="mm-found" style="left:${sp.x / WORLD.W * 100}%;top:${sp.y / WORLD.H * 100}%"></i>`);
  const c = $("#counter"); if (c) c.textContent = `${save.found.length} / ${HUNT_ORDER.length}`;
  const t = $("#hunt-tools"); if (t) t.innerHTML = toolsHTML();
  if (save.found.length >= HUNT_ORDER.length) { const ph = $("#pan-hint"); if (ph) ph.remove(); }
}
function fadePill() {
  if (walkedOnce) return;
  walkedOnce = true;
  const ph = $("#pan-hint");
  if (ph) ph.classList.add("faded");
}
function wiggle(el) {
  chime("wiggle");
  if (save.reducedMotion) return;
  el.classList.remove("wiggle"); void el.offsetWidth; el.classList.add("wiggle");
  setTimeout(() => el.classList.remove("wiggle"), 700);
}
function walkTo(x, y, findId = null) {
  const p = findPath(hero.x, hero.y, x, y);
  path = p || [];
  if (p) fadePill();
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
    prints: [...stage.querySelectorAll(".print")],
    props: [...stage.querySelectorAll(".world2 .prop[data-i]")].map((el) => ({ el, p: WORLD.props[+el.dataset.i], tall: TALL.has(WORLD.props[+el.dataset.i].t), see: false })),
    animals: [...stage.querySelectorAll(".animal-at")], hint: $("#pan-hint"), mmDim: false, frame: 0
  };
  els.printState = new Map();
  wrap.addEventListener("click", (e) => {
    if (modal || e.target.closest(".spot-btn") || e.target.closest(".minimap")) return;
    const an = e.target.closest(".animal-at");
    if (an) { wiggle(an); return; }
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
  for (const pr of els.props) { const im = pr.el; const setA = () => { pr.ar = (im.naturalWidth || 1) / (im.naturalHeight || 1); }; if (im.complete) setA(); else im.addEventListener("load", setA, { once: true }); }
  if (window.ResizeObserver) { els.ro = new ResizeObserver(() => { measureWrap(); els.mmRect = null; layoutCam(true); }); els.ro.observe(wrap); }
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
  if (els && els.world && els._mins !== cam.s) { els.world.style.setProperty("--mins", (56 / cam.s).toFixed(1) + "px"); els._mins = cam.s; }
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
  litNear.clear();
  for (const p of els.prints) {
    const sp = p.dataset.spot;
    if (p._x === undefined) { p._x = parseFloat(p.style.left); p._y = parseFloat(p.style.top); }
    const close = hyp(p._x - hero.x, p._y - hero.y) < near * depth(p._y);
    if (close) litNear.add(sp);
    const lit = close || (hintSpot === sp && now < hintUntil);
    if (els.printState.get(p) !== lit) { p.classList.toggle("lit", lit); els.printState.set(p, lit); }
  }
  if ((els.frame++ & 3) === 0) { seeThrough(e, k); minimapDodge(); }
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
const litNear = new Set();
const TALL = new Set(["olive", "palm", "bush1", "bush2", "rock1", "rock2"]);
function boxOf(x, y, w, h) { return { l: x - w / 2, r: x + w / 2, t: y - h, b: y }; }
function overlapFrac(a, b) {
  const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
  return w > 0 && h > 0 ? (w * h) / ((a.r - a.l) * (a.b - a.t)) : 0;
}
/* v8: a tree, bush or rock turns see-through while the explorer, the friend or a found animal stands behind it */
function seeThrough(e, k) {
  const subs = [];
  const add = (x, y, rig) => { const d = depth(y), h = rig.hw * d; subs.push({ y, box: boxOf(x, y, h * rig.w / rig.h * 0.55, h * 0.9) }); };
  add(hero.x, hero.y, e);
  if (k.kind !== "bird" || buddy.alt < 4) add(buddy.x, buddy.y, k);
  for (const sp of WORLD.spots) {
    if (!save.found.includes(sp.id)) continue;
    const at = animalAt(sp), d = depth(at.y), h = (ANIMAL_H[sp.id] || 180) * d, w = h * (ANIMAL_AR[sp.id] || 450) / 560 * 0.8;
    subs.push({ y: at.y, box: boxOf(at.x, at.y, w, h) });
  }
  for (const pr of els.props) {
    if (!pr.tall) continue;
    const p = pr.p, d = depth(p.y), h = p.h * d, w = h * (pr.ar || 1);
    const pb = { l: p.x - w / 2, r: p.x + w / 2, t: p.y - h * p.a, b: p.y + h * (1 - p.a) - h * 0.04 };
    const hide = subs.some((s) => s.y < p.y - 2 && overlapFrac(s.box, pb) > 0.18);
    if (hide !== pr.see) { pr.see = hide; pr.el.classList.toggle("see-through", hide); }
  }
}
/* v8: the little map steps aside (fades, lets taps through) when tracks sit under it */
function minimapDodge() {
  if (!els.minimap) return;
  const W = view.w, mr = els.mmRect || (els.mmRect = (() => { const a = els.minimap.getBoundingClientRect(), b = els.wrap.getBoundingClientRect(); return { l: a.left - b.left - 20, r: a.right - b.left + 20, t: a.top - b.top - 20, b: a.bottom - b.top + 30 }; })());
  let under = false;
  for (const sp of WORLD.spots) {
    if (save.found.includes(sp.id)) continue;
    for (const [x, y] of [[sp.x, sp.y], sp.trail]) {
      const sx = (x - cam.x) * cam.s, sy = (y - cam.y) * cam.s;
      if (sx > mr.l && sx < mr.r && sy > mr.t && sy < mr.b && sx < W) under = true;
    }
  }
  if (under !== els.mmDim) { els.mmDim = under; els.minimap.classList.toggle("dodge", under); }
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
  // v8: the arrow stays on until that animal's prints are glowing, so there is never a gap with no guide
  const onTrail = litNear.has(sp.id) || hyp(sp.x - hero.x, sp.y - hero.y) < 120;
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
  fadePill();
});
window.addEventListener("keyup", (e) => { const k = KEYMAP[e.key]; if (k) keys.delete(k); });
window.addEventListener("blur", () => keys.clear());
window.addEventListener("resize", () => { if (els && screen === "hunt") { measureWrap(); els.mmRect = null; layoutCam(true); } });
/* read-only state for the automated regression test: only on the ?test=1 route, never for players */
if (TEST) {
  window.__bvDebug = {
    build: BUILD_ID, depth: (y) => depth(y),
    get live() { return !!els && els.buddy === document.querySelector("#buddy") && els.hero === document.querySelector("#hero"); },
    get loops() { return loopCount; },
    get sounds() { return soundsPlayed; },
    get audioState() { return AC ? AC.state : "none"; },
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
    get gate() { return gateCode ? [...gateCode.want] : null; },
    get modal() { return modal ? modal.type : null; },
    get crumbs() { return crumbs.length; }
  };
}

/* ---------- service worker (same-origin only) ---------- */
/* Old-build guard: if the server has a newer build than this page, reload once to get it.
   Same-origin file only; nothing is sent anywhere. */
fetch("version.json?t=" + Date.now(), { cache: "no-store" }).then((r) => r.ok ? r.json() : null).then((v) => {
  if (!v || String(v.build) === BUILD_ID) return;
  const u = new URL(location.href);
  if (u.searchParams.get("b") === String(v.build)) return;   // already tried once
  u.searchParams.set("b", String(v.build));
  const reload = () => location.replace(u.toString());
  if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
    navigator.serviceWorker.getRegistration().then((reg) => (reg ? reg.update() : null)).catch(() => {}).finally(reload);
  } else reload();
}).catch(() => {});
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

armBack();
render();
