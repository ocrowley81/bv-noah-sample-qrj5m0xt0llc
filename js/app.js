import {
  SAVE_KEY, VERSES, EXPLORERS, SIDEKICKS, HUNT_ORDER, ROSTER,
  kindById, explorerById, sidekickById, defaultSave, RIGS
} from "./data.js?v=10.4.3";
import { WORLD } from "./world-data.js?v=10.4.3";
import { LINE, NARRATION, HINT_ZONE } from "./narration.js?v=10.4.3";
import { RIGS10 } from "./rigs10.js?v=10.4.3";

const BUILD_ID = "10.4.3";
const BUILD_LABEL = "Build v10 · Dec 5, 2026";
/* Test-only route: the regression scripts open the game with ?test=1 to get a read-only hook.
   Normal players never get window.__bvDebug. Nothing is sent anywhere either way. */
const TEST = new URLSearchParams(location.search).has("test");
// v10: skinned-mesh bone rigs (art/bones/rig11.py): one sheet per view, loaded per view; ?bones=0 falls back to the v9 cutout sheets
const BONES = new URLSearchParams(location.search).get("bones") !== "0";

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
  stopVoice();
  screen = name;
  if (name !== "hunt") lastFound = null;
  modal = null;
  parentsUnlocked = name === "settings" ? parentsUnlocked : false;
  render();
}

const capLog = [];
function setCaption(text) {
  caption = text; if (TEST && capLog[capLog.length - 1] !== text) capLog.push(text);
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
    } else if (kind === "call") {    // a mate calls back from nearby
      tone(ctx, t, 440, 560, 0.16, 0.07, "triangle"); tone(ctx, t + 0.2, 470, 600, 0.18, 0.07, "triangle");
    } else if (kind === "pair") {    // two and two
      tone(ctx, t, 587, 587, 0.18, 0.09, "triangle"); tone(ctx, t + 0.26, 784, 784, 0.22, 0.09, "triangle");
    } else if (kind === "lamp") tone(ctx, t, 1175, 1568, 0.4, 0.05);
    else if (kind === "door") { tone(ctx, t, 110, 55, 0.5, 0.45); tone(ctx, t + 0.02, 70, 40, 0.4, 0.3, "triangle"); }
    else if (kind === "ok") tone(ctx, t, 523, 784, 0.25, 0.08);
    else tone(ctx, t, 660, 880, 0.3, 0.09);          // find
  } catch { /* no audio is fine */ }
}

/* ---------- narrator (v9): one voice line at a time, on the same unlocked audio context ----------
   Lines come from js/narration.js. A line plays only when Sound is on and its file is marked ready;
   a missing or broken file is skipped silently. Captions are set the same way whether or not a voice plays. */
const voiceBuf = new Map();        // id -> AudioBuffer | "missing" | Promise
const voiceLog = [];               // test hook only: what each request did
let voiceSrc = null, voiceSeq = 0;
function logVoice(id, result) { if (TEST) { voiceLog.push({ id, result }); if (voiceLog.length > 200) voiceLog.shift(); } }
function loadVoice(l) {
  const have = voiceBuf.get(l.id);
  if (have) return Promise.resolve(have);
  const ctx = audio();
  if (!ctx) return Promise.resolve("missing");
  const p = fetch(`${l.file}?v=${BUILD_ID}`).then((r) => { if (!r.ok) throw new Error("no file"); return r.arrayBuffer(); })
    .then((ab) => new Promise((res, rej) => { const q = ctx.decodeAudioData(ab, res, rej); if (q && q.then) q.then(res, rej); }))
    .then((buf) => { voiceBuf.set(l.id, buf); return buf; })
    .catch(() => { voiceBuf.set(l.id, "missing"); return "missing"; });
  voiceBuf.set(l.id, p);
  return p;
}
function stopVoice() {
  voiceSeq++;
  if (voiceSrc) { try { voiceSrc.stop(); } catch { /* already done */ } voiceSrc = null; }
}
/* speak("id") or speak(["id1", "id2"]) – later lines in a list play after the one before ends */
function speak(ids) {
  stopVoice();
  const list = (Array.isArray(ids) ? ids : [ids]).map((id) => LINE[id]).filter(Boolean);
  const seq = voiceSeq;
  const next = (i) => {
    if (i >= list.length || seq !== voiceSeq) return;
    const l = list[i];
    if (!save.sound) { logVoice(l.id, "muted"); return; }
    if (!l.ready) { logVoice(l.id, "not-ready"); next(i + 1); return; }
    loadVoice(l).then((buf) => {
      if (seq !== voiceSeq || !save.sound) return;
      if (buf === "missing") { logVoice(l.id, "missing"); next(i + 1); return; }
      const ctx = audio();
      try {
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        const s = ctx.createBufferSource(), g = ctx.createGain();
        g.gain.value = 0.95; s.buffer = buf; s.connect(g); g.connect(ctx.destination);
        s.onended = () => { if (voiceSrc === s) voiceSrc = null; next(i + 1); };
        s.start(ctx.currentTime + 0.02); voiceSrc = s; logVoice(l.id, "played");
      } catch { logVoice(l.id, "missing"); next(i + 1); }
    });
  };
  next(0);
}
/* say: put the line's exact words in the caption and read them */
function say(id, also) {
  const l = LINE[id];
  if (!l) return;
  setCaption(l.text);
  speak(also ? [id].concat(also) : id);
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
      <img class="map-art" src="${art("frame3_map_noah_lit.jpg")}" alt="Juni points at the Voyage Map. Noah’s land shows the ark. Other lands stay locked in this sample." draggable="false">
      <div class="map-panel">
        <p>Only Noah’s land is open. You are playing as ${exp.name} with ${side.name}.</p>
        <button class="btn btn-gold" data-act="to-story">Go to Noah’s land</button>
      </div>
    </section>`;
}

function huntScreen() {
  const exp = explorerById(save.explorer);
  const side = sidekickById(save.sidekick);
  const done = save.found.length >= HUNT_ORDER.length;
  if (!caption) caption = LINE[save.boarded ? "verse-gen716" : done ? "all-found" : HOVER ? "hunt-start-click" : "hunt-start-tap"].text;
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
  const done = !!save.boarded;   // v9: the stamp comes after the animals are in the ark
  const home = allFound() && !done && !board;   // v10.1: after the last find the way home is always one tap away
  return `${home ? `<button class="tool tool-ark glow" data-act="go-ark">To the ark</button>` : `<button class="tool" data-act="hint">Hint</button>`}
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
          <p class="stamp-sub">You found every animal in Noah’s land.</p>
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
  // Aaron, Dec 4: goats and pigs are fine as animals in the hunt and on the list; they are only kept off the playable cast
  const rows = ROSTER.map((k) => `<tr class="${k.inHunt ? "" : "dim"}"><td>${k.name}</td><td>${k.group}</td><td>${k.draft}</td><td>${k.verse}</td><td>${k.inHunt ? "Yes" : ""}</td></tr>`).join("");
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
    return `
      <div class="modal-back" data-backdrop="1"><div class="modal found" role="dialog" aria-label="${k.name} found">
        ${closeX()}
        <div class="found-stage"><img class="found-art" src="${fin(k.id + ".webp")}" alt="${k.name}" draggable="false"><span class="sparkles big" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span></div>
        <div class="found-text">
          <h3>${k.name}</h3>
          <p class="found-note">${k.kid || k.note}</p>
          <div class="btn-row"><button class="btn btn-gold btn-big" data-act="close-modal">Got it</button></div>
        </div>
      </div></div>`;
  }
  if (modal.type === "done") {
    return `
      <div class="modal-back celebrate" data-backdrop="1"><div class="modal done" role="dialog" aria-label="All found">
        <div class="confetti" aria-hidden="true">${"<i></i>".repeat(18)}</div>
        <h3>They are all safe in the ark!</h3>
        <div class="verse-card small"><p class="ref">${VERSES.gen716.ref} · King James Version</p><blockquote>${VERSES.gen716.text}</blockquote></div>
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
    // v9: its mate comes and the pair joins the line; after the last find, lead them all home
    const fresh = !parade.some((m) => m.id === was.kindId);
    if (fresh && save.found.includes(was.kindId)) joinParade(was.kindId);
    if (allFound() && !save.boarded) { say("all-found"); chime("cheer"); const t = $("#hunt-tools"); if (t) t.innerHTML = toolsHTML(); }
    else if (fresh) say("mate-joins");
  }
}

/* ---------- events ---------- */

function bind() {
  stage.onclick = onClick;
  if (screen === "hunt") bindWorld();
  if (screen === "stamp") stampIn();
  if (screen === "story") speak(["story-intro", "verse-gen622"]);
  if (screen === "explorer" || screen === "sidekick") bindMoreCue();
  stage.querySelectorAll("[data-set]").forEach((el) => {
    el.addEventListener("change", () => {
      if (performance.now() < guardUntil) { render(); return; }
      const key = el.getAttribute("data-set");
      save[key] = el.type === "checkbox" ? el.checked : el.value;
      persist();
      if (key === "reducedMotion") stage.classList.toggle("reduced", !!save.reducedMotion);
      if (key === "sound" && save.sound) chime("ok");
      if (key === "sound" && !save.sound) stopVoice();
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
      caption = "";
      resetWorld();
      go("hunt");
      say(save.boarded ? "all-safe" : allFound() ? "all-found" : save.found.length ? "welcome-back" : HOVER ? "hunt-start-click" : "hunt-start-tap");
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
    caption = "";
    resetWorld();
    go("hunt");
    say(HOVER ? "hunt-start-click" : "hunt-start-tap");
  } else if (act === "spot") walkToSpot(btn.getAttribute("data-id"));
  else if (act === "hint") hint();
  else if (act === "go-ark") { if (!goToArk()) hint(); }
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
  save.boarded = false;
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
  setTimeout(() => { if (screen === "stamp") speak(["stamp", "verse-gen622"]); }, save.reducedMotion ? 300 : 1300);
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
  say(`find-${id}`);
  lastFound = id;
  if (isNew) showFoundInWorld(id);
  openModal({ type: "found", kindId: id });
}

function hint() {
  if (board && board.phase !== "end") return;
  say(worldHint());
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
const V10_VIS = { noah: 265, shem: 262, ham: 266, japheth: 256, wife: 238, shemw: 242, hamw: 240, japhethw: 244 };   // on-screen standing height at depth 1 (same as the v9.3 sheets); kids 221
const v10Cache = new Map();
function v10Rig(id) {
  const r = BONES && RIGS10[id]; if (!r) return null;
  if (!v10Cache.has(id)) { const s = r.views.side; v10Cache.set(id, { ...r, id, fallback: false, v10: true, file: s.file, cols: s.cols, rows: 1, w: s.w, hw: (V10_VIS[id] || r.visH || 221) / r.vis }); }
  return v10Cache.get(id);
}
function rigFor(id, fallback) {
  const pr = v10Rig(id); if (pr) return pr;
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
  parade = []; ptrail = [{ x: hero.x, y: hero.y }]; board = null; resetNoah(); famReset();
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
  // v9: found animals walk in the parade (mounted in bindWorld), so only unfound tracks are drawn here
  const spots = WORLD.spots.map((sp) => (found.has(sp.id) ? "" : printsFor(sp) + spotBtnHTML(sp))).join("");
  const db = ARK.doorBox, inArk = !!save.boarded;
  const ark = `<div class="ark-door ${inArk ? "shut" : ""}" style="left:${db.l}px;top:${db.t}px;width:${db.w}px;height:${db.h}px"></div>`
    + ARK.lamps.map(([x, y], i) => `<i class="ark-lamp ${inArk ? "lit" : ""}" data-n="${i}" style="left:${x}px;top:${y}px"></i>`).join("")
    + (inArk ? "" : `<div class="sprite noah-at noah-rig" id="noah" role="img" aria-label="Noah, waiting at the ark" style="background-image:url(assets/walk/${(v10Rig("noah") || RIGS.noah).file}?v=${BUILD_ID});background-size:${(v10Rig("noah") || RIGS.noah).cols * 100}% ${(v10Rig("noah") || RIGS.noah).rows * 100}%"></div>`);
  return `
    <div class="world2" id="world">
      <img class="ground" draggable="false" src="assets/world/world.webp?v=${BUILD_ID}" alt="A wide land: a meadow by the ark, an olive grove, a stream with a little bridge, rocky hills and a palm oasis." style="width:${WORLD.W}px;height:${WORLD.H}px">
      ${bridge}${ark}${props}${spots}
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
           <span class="aw"><img draggable="false" src="${fin(sp.id + ".webp")}" alt=""></span><span class="sparkles" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span></div>`;
}
function spotBtnHTML(sp) {
  const d = depth(sp.y);
  return `<button class="spot-btn" data-act="spot" data-id="${sp.id}" aria-label="Tracks: walk here to look for an animal"
        style="left:${sp.x}px;top:${sp.y}px;width:max(${150 * d}px, var(--mins, 0px));height:max(${150 * d}px, var(--mins, 0px))"></button>`;
}
/* ---------- v9 parade: "bring them home" ----------
   A find brings the animal's mate; the pair falls in line behind the explorer and the friend, on the
   explorer's own trail (A* around water, like the friend). At the ark, Noah waits at the ramp; the pairs
   walk up two and two, Noah goes in last, the door shuts, and Genesis 7:16 shows. */
const ARK = {
  goal: { x: 420, y: 395 },      // walk this close to start boarding
  heroAt: { x: 540, y: 430 },    // where the explorer stands to watch
  noah: { x: 392, y: 316 },      // Noah waits beside the foot of the ramp (v9.3: a step back, so the pairs pass in front of him)
  foot: { x: 335, y: 350 },      // last walkable point before the ramp
  // v9.3: measured on the painted stairs (the old points ran up the left edge, off the planks)
  lane: { x: 322, y: 290 },      // the dirt path just below the bottom step
  rampLow: { x: 302, y: 257 }, door: { x: 246, y: 190 },
  doorBox: { l: 229, t: 154, w: 28, h: 32 },
  lamps: [[52, 166], [84, 170], [116, 172], [148, 172], [182, 170], [208, 168], [300, 168], [336, 164]]
};
const PARADE_CAP = 16;          // all eight pairs; measured smooth on a throttled phone profile (see tests)
const LEAD_GAP = 190, LAT = 34;
/* v9.1: the walkers use the pets' rigs (assets/walk/<id>.webp, built by art/tools/rig4.py): real legs that step
   with the distance walked, side / front / back views, squash-turns, spring sway and breathing when they stop. */
const RIG_IDLE_H = { ox: 225, sheep: 225, goat: 226, hart: 240, camel: 248, lion: 225, dove: 105, raven: 104 };   // v9.3 sheets are 75% size   // idle pose height in sheet px
const SIDE_AR = { ox: 0.95, sheep: 0.73, goat: 0.8, hart: 0.62, camel: 0.69, lion: 0.93, dove: 0.92, raven: 0.94 };   // side-view width / height
const MATE_S = 0.92;
const memberRigs = new Map();
function memberRig(id, mate) {   // the animal's walk rig, scaled so it stands as tall as its picture did
  const key = id + (mate ? "*" : "");
  if (!memberRigs.has(key)) {
    const b = v10Rig(id);
    if (b) { memberRigs.set(key, { ...b, hw: (ANIMAL_H[id] || 180) * (mate ? MATE_S : 1) / b.vis }); return memberRigs.get(key); }   // v10: bone sheets, scaled to the picture's standing height
    const r = RIGS[id];
    memberRigs.set(key, r ? { ...r, id, hw: (ANIMAL_H[id] || 180) * (mate ? MATE_S : 1) * r.h / (RIG_IDLE_H[id] || r.h * 0.94) } : null);
  }
  return memberRigs.get(key);
}
// how wide each animal is from the side at full size, so big pairs get more room in the line
const BODY_W = (id) => (ANIMAL_H[id] || 180) * (SIDE_AR[id] || 0.8);
const STAGGER = (id) => 0.45 * BODY_W(id);   // the mate walks this far behind its partner (and to one side), so a big pair never stacks into one
const LAT_OF = (id) => LAT + 0.18 * BODY_W(id);
function slotGap(slot) {   // trail distance (at depth 1) from the explorer back to pair number `slot`
  // v10.4: the first pair walks clear of the friend (the donkey and the sheep used to overlap), and pairs keep more room
  const k = rigFor(save.sidekick || "pip", "pip"), fly = k.kind === "bird", first = save.found[0] || "ox";
  const friendBack = fly ? 0 : 120 + 0.5 * BODY_W(save.sidekick || "olive");
  let g = Math.max(LEAD_GAP + BODY_W(first) * 0.3, friendBack + 0.5 * BODY_W(first) + 45);
  for (let i = 1; i <= slot; i++) g += 0.5 * (BODY_W(save.found[i - 1]) + BODY_W(save.found[i])) + STAGGER(save.found[i - 1]) + 40;
  return g;
}
let parade = [];                // members: { id, mate, slot, side, x, y, px, py, face, dist, state, el, aw, ... }
let ptrail = [];                // the explorer's trail for the line (never cut short like the friend's)
let board = null;               // boarding timeline while it runs
// v9.3: Noah walks on his own rig (assets/walk/noah.webp from our Noah art): side / front / back walk, and a wave in the front idle columns
const NOAH_IDLE_H = 401;
const noahW = { ...newPose(), x: ARK.noah.x, y: ARK.noah.y, px: ARK.noah.x, py: ARK.noah.y, dist: 0, moving: false, face: 1, state: "wait", _w: 0, deep: true, waveT: 0, fade: 1, vx: 0, vy: 0 };
function noahRig() { return noahW.rig || (noahW.rig = v10Rig("noah") || (RIGS.noah ? { ...RIGS.noah, id: "noah", hw: NOAH_H * RIGS.noah.h / NOAH_IDLE_H } : null)); }
function resetNoah() { Object.assign(noahW, newPose(), { x: ARK.noah.x, y: ARK.noah.y, px: ARK.noah.x, py: ARK.noah.y, dist: 0, moving: false, going: false, face: 1, state: "wait", way: null, _w: 0, waveT: 0, fade: 1, vx: 0, vy: 0, topT: 0 }); }
let aStarBudget = 0;
const NOAH_H = 265, NOAH_AR = 307 / 560, NOAH_PAD = 0;   // assets/final/noah-stand.webp is cropped tight
function depthX(y) {            // keeps shrinking past the top of the field, up the ramp into the ark
  if (y >= WORLD.yMin) return depth(y);
  return WORLD.dMin * (0.55 + 0.45 * clamp((y - 180) / (WORLD.yMin - 180), 0, 1));
}
function allFound() { return save.found.length >= HUNT_ORDER.length; }
function boxFor(id, x, y, mate) {
  const d = depthX(y), vis = (ANIMAL_H[id] || 180) * d * (mate ? 0.92 : 1), full = vis / (1 - 2 * ART_PAD), w = full * (ANIMAL_AR[id] || 450) / 560;
  return { w, h: full, top: y + full * ART_PAD };
}
function memberHTML(m, extra = "", style = "") {
  const k = kindById(m.id), r = m.rig;
  return `<div class="sprite animal-at walker ${r.kind === "bird" ? "bird" : ""} ${extra}" data-id="${m.id}" ${m.mate ? 'data-mate="1"' : ""} role="img" aria-label="${k.name}${m.mate ? ", its mate" : ""}"
    style="background-image:url(assets/walk/${r.file}?v=${BUILD_ID});background-size:${r.cols * 100}% ${r.rows * 100}%;z-index:${Math.round(m.y)}${style}"><span class="sparkles" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span></div>`;
}
function newMember(id, mate, x, y, state) {
  return { ...newPose(), id, mate, slot: save.found.indexOf(id), side: mate ? 1 : -1, x, y, px: x, py: y, face: -1, dist: 0, moving: false, going: false, state, t: 0, el: null, _w: 0,
    rig: memberRig(id, mate), deep: true, alt: 0, vx: 0, vy: 0, fade: 1, flipT: 0, faceT: 0 };
}
function freeNear(x, y, rad) {
  for (let k = 0; k < 24; k++) {
    const a = k * 2.399, r = rad * (0.4 + 0.6 * ((k % 6) / 5));
    const nx = x + Math.cos(a) * r, ny = y + Math.sin(a) * r * 0.6;
    if (!blocked(nx, ny)) return { x: nx, y: ny };
  }
  const c = nearestFree(Math.floor(x / CELL), Math.floor(y / CELL));
  return c ? { x: (c[0] + 0.5) * CELL, y: (c[1] + 0.5) * CELL } : { x: hero.x, y: hero.y };
}
/* resume or re-render: every found pair is already in the line (or already in the ark) */
function ensureParade() {
  if (save.boarded) { parade = []; return; }
  for (const id of save.found) {
    if (parade.some((m) => m.id === id)) continue;
    if (parade.length >= PARADE_CAP) break;
    for (const mate of [false, true]) { const p = freeNear(hero.x - 60, hero.y, 140); parade.push(newMember(id, mate, p.x, p.y, "follow")); }
  }
  parade.forEach((m) => { m.slot = save.found.indexOf(m.id); });
}
function mountParade() {
  if (!els || !els.world) return;
  els.world.querySelectorAll(".animal-at.walker").forEach((n) => n.remove());
  const html = parade.filter((m) => m.state !== "in").map((m) => memberHTML(m)).join("");
  els.world.insertAdjacentHTML("beforeend", html);
  for (const m of parade) {
    m.el = els.world.querySelector(`.animal-at.walker[data-id="${m.id}"]${m.mate ? '[data-mate="1"]' : ":not([data-mate])"}`);
    m._w = 0; if (m.el) placeMember(m);
  }
}
/* a new find: the found animal steps out (after its card closes), then its mate trots over */
function joinParade(id) {
  if (parade.some((m) => m.id === id) || parade.length >= PARADE_CAP) return;
  const sp = WORLD.spots.find((s) => s.id === id), at = animalAt(sp);
  const lead = newMember(id, false, at.x, at.y, "wait");
  lead.t = save.reducedMotion ? 0 : 1.0;
  // the mate comes from a little way off, on open ground away from the explorer
  const away = Math.atan2(at.y - hero.y, at.x - hero.x), d = depth(at.y);
  let mp = null;
  for (let k = 0; k < 10 && !mp; k++) {
    const a = away + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.55, r = 260 * d;
    const x = at.x + Math.cos(a) * r, y = at.y + Math.sin(a) * r * 0.7;
    if (!blocked(x, y) && los(x, y, at.x, at.y)) mp = { x, y };
  }
  if (!mp) mp = freeNear(at.x, at.y, 120);
  const mate = newMember(id, true, mp.x, mp.y, "come");
  lead.face = hero.x > at.x ? 1 : -1; mate.face = at.x > mp.x ? 1 : -1;
  parade.push(lead, mate);
  // v9.1: the found picture hands over to the walking rig (a quick cross-fade), and the mate trots in
  const old = els && els.world.querySelector(`.animal-at[data-id="${id}"]:not(.walker)`);
  if (els) {
    const fx = save.reducedMotion ? "" : "fadein";
    els.world.insertAdjacentHTML("beforeend", memberHTML(lead, fx)); lead.el = els.world.lastElementChild; placeMember(lead);
    els.world.insertAdjacentHTML("beforeend", memberHTML(mate, fx)); mate.el = els.world.lastElementChild; placeMember(mate);
    // v9.3: drop the fade-in class once it has played (a held animation would override the door fade later)
    if (fx) for (const m of [lead, mate]) { const el = m.el; el.addEventListener("animationend", () => el.classList.remove("fadein"), { once: true }); setTimeout(() => el.classList.remove("fadein"), 700); }
  }
  if (old) { old.classList.add("handoff"); setTimeout(() => { old.remove(); if (els) els.animals = [...els.world.querySelectorAll(".animal-at")]; }, save.reducedMotion ? 0 : 420); }
  chime("call");
}
function trailLen() { let L = 0; for (let i = ptrail.length - 1; i > 0; i--) L += hyp(ptrail[i].x - ptrail[i - 1].x, ptrail[i].y - ptrail[i - 1].y); return L; }
function trailAt(need) {
  for (let i = ptrail.length - 1; i > 0; i--) {
    const a = ptrail[i], b = ptrail[i - 1], seg = hyp(a.x - b.x, a.y - b.y);
    if (need <= seg) { const f = need / (seg || 1); return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, dx: (a.x - b.x) / (seg || 1), dy: (a.y - b.y) / (seg || 1) }; }
    need -= seg;
  }
  return null;
}
function moveMember(m, tx, ty, dt, opts = {}) {
  const d = depthX(m.y);
  let gx = tx, gy = ty;
  if (!opts.free && !los(m.x, m.y, tx, ty)) {
    m.pAge = (m.pAge || 0) + dt;
    const end = m.bpath && m.bpath.length ? m.bpath[m.bpath.length - 1] : null;
    if ((!end || m.pAge > 0.5 || hyp(end.x - tx, end.y - ty) > 80) && aStarBudget > 0) { aStarBudget--; m.bpath = findPath(m.x, m.y, tx, ty) || []; m.pAge = 0; }
    if (m.bpath) {
      while (m.bpath.length > 1 && hyp(m.bpath[0].x - m.x, m.bpath[0].y - m.y) < 4) m.bpath.shift();
      if (m.bpath.length) { gx = m.bpath[0].x; gy = m.bpath[0].y; }
    }
  } else m.bpath = null;
  const dx = gx - m.x, dy = gy - m.y, dd = hyp(dx, dy);
  if (!m.going && dd > (opts.start || 12) * d) m.going = true;
  if (m.going && dd < (opts.start ? 0.2 : 3)) m.going = false;   // scripted walks go right to each point
  let moved = 0;
  if (m.going && dd > 0.1) {
    const far = hyp(tx - m.x, ty - m.y);
    const gait = opts.speed || (far > 300 * d ? 2.1 : far > 70 * d ? 1.6 : 1);
    const v = 250 * d * gait * (dd < 20 * d ? 0.7 : 1);
    const k = Math.min(dd, v * dt);
    let nx = m.x + dx / dd * k, ny = m.y + dy / dd * k;
    if (!opts.free && blocked(nx, ny) && !blocked(m.x, m.y)) { if (!blocked(nx, m.y)) ny = m.y; else if (!blocked(m.x, ny)) nx = m.x; else { nx = m.x; ny = m.y; } }
    if (!opts.free && onWater(nx, ny) && !onWater(m.x, m.y)) { nx = m.x; ny = m.y; }   // v9.3: a hard per-step guard, never a hoof in the river
    moved = hyp(nx - m.x, ny - m.y);
    if (moved > 0.02) { m.vx = (nx - m.x) / moved; m.vy = (ny - m.y) / moved; }
    m.x = nx; m.y = ny;
    // v9.3: turn only when the new heading has held for a moment (no flip-flopping on a wiggly path)
    if (Math.abs(dx / dd) > 0.35) { const f = dx > 0 ? 1 : -1; if (f !== m.face) { m.faceT = (m.faceT || 0) + dt; if (m.faceT > 0.09 || !m.deep) { m.face = f; m.faceT = 0; } } else m.faceT = 0; }
  }
  m.moving = moved > 0.02; m.dist += moved;
  if (m.rig) advanceGait(m.rig, m, moved);
  return dd;
}
/* v9.3: decode every walk sheet up front (once), so the first time a pair or Noah appears there is no decode hitch */
const sheetCache = new Map();
function buildTag() {   // v10.4: a small, always-visible build label so a screen recording shows which build it is
  if (document.getElementById("buildTag")) return;
  const t = document.createElement("div"); t.id = "buildTag"; t.setAttribute("aria-hidden", "true");
  t.textContent = `Build v${BUILD_ID}${location.pathname.includes("/preview/") ? " preview" : ""}`;
  t.style.cssText = "position:fixed;left:6px;bottom:calc(6px + env(safe-area-inset-bottom));z-index:99999;font:600 11px/1.2 system-ui,sans-serif;color:#fff;background:rgba(0,0,0,.45);padding:2px 6px;border-radius:6px;pointer-events:none;letter-spacing:.2px";
  document.body.appendChild(t);
}
buildTag();
function preloadSheets() {
  // v10: the side / front / back sheets of everyone in the level; the 3/4 turn sheets load the first time they are shown
  const sheetsOf = (id, all) => { const r = v10Rig(id); return r ? (all ? Object.keys(r.views) : ["side", "front", "back"]).map((v) => r.views[v] && r.views[v].file).filter(Boolean) : RIGS[id] ? [RIGS[id].file] : []; };
  const files = new Set([...sheetsOf("noah", true), ...sheetsOf(save.explorer || "juni", true), ...sheetsOf(save.sidekick || "pip", true), ...HUNT_ORDER.flatMap((id) => sheetsOf(id))]);
  for (const f of files) {
    if (sheetCache.has(f)) continue;
    const im = new Image(); im.src = `assets/walk/${f}?v=${BUILD_ID}`; sheetCache.set(f, im);
    if (im.decode) im.decode().catch(() => {});
  }
}
function stepNoahPose(dt) {
  if (!noahRig() || noahW.state === "in") return;
  updatePose(noahW, noahW.vx, noahW.vy, noahW.moving, dt);
  noahW.waveT = Math.max(0, noahW.waveT - dt);
  noahW.vx = 0; noahW.vy = 0;
}
function stepParade(dt) {
  stepNoahPose(dt);
  if (!parade.length && !board) return;
  const lc = ptrail[ptrail.length - 1];
  if (!lc || hyp(hero.x - lc.x, hero.y - lc.y) > 6) { ptrail.push({ x: hero.x, y: hero.y }); if (ptrail.length > 420) ptrail.shift(); }
  const dh = depth(hero.y), have = trailLen();
  let joinedNow = false; const goals = [];
  for (const m of parade) {
    if (m.state === "in") continue;
    m.vx = 0; m.vy = 0;
    if (m.state === "wait") { m.t -= dt; m.moving = false; if (m.t <= 0 && !parade.some((o) => o.id === m.id && o.mate && o.state === "come")) m.state = "follow"; continue; }
    if (m.state === "come") {
      const lead = parade.find((o) => o.id === m.id && !o.mate), d = depthX(lead.y);
      const dd = moveMember(m, lead.x + 46 * d, lead.y + 6 * d, dt, { speed: 1.5 });
      if (dd < 8 * d || (m.t += dt) > 6) { m.state = "follow"; if (lead.state === "wait") lead.t = Math.min(lead.t, 0.15); joinedNow = true; }
      continue;
    }
    if (m.state === "board") { stepBoarder(m, dt); continue; }
    // follow: a point on the explorer's trail, pairs side by side
    const need = (m.gap || (m.gap = slotGap(m.slot) + (m.mate ? STAGGER(m.id) : 0))) * dh;
    let p = need < have ? trailAt(need) : null;
    if (!p) {   // the trail is still short (just started, or a jump): stand still, unless far from it
      const o = ptrail[0];
      if (!o || hyp(o.x - m.x, o.y - m.y) < 420 * depthX(m.y)) { m.moving = false; m.going = false; continue; }
      const q = { x: o.x - m.slot * 34 * depth(o.y), y: o.y + m.side * 14 * depth(o.y) };
      p = blocked(q.x, q.y) ? { x: o.x, y: o.y, dx: 1, dy: 0 } : { ...q, dx: 1, dy: 0 };
    }
    let tx = p.x, ty = p.y;
    { const sp = bridgeSpread(p.x, p.y); if (sp < 1) { const q = deckPoint(p.x, p.y), k = 1 - sp; tx += (q.x - tx) * k; ty += (q.y - ty) * k; } }   // v9.3: walk the middle of the planks
    // v9.3: single file over the bridge (the side-by-side offset fades out near the deck and back in after it)
    const lat = LAT_OF(m.id) * depth(p.y) * bridgeSpread(p.x, p.y), ox = -p.dy * m.side * lat, oy = p.dx * m.side * lat * 0.6;
    if (!blocked(tx + ox, ty + oy) && los(tx, ty, tx + ox, ty + oy)) { tx += ox; ty += oy; }
    if (hyp(tx - m.x, ty - m.y) > 1100) {   // far behind (a jump on the map): catch up out of sight
      const q = freeNear(tx, ty, 40); m.x = m.px = q.x; m.y = m.py = q.y; m.going = false; continue;
    }
    goals.push({ m, tx, ty });
  }
  // v10.4: keep followers from stacking on one another where the trail bends back (the targets push apart a little)
  for (let it = 0; it < 3; it++) for (let i = 0; i < goals.length; i++) for (let j = i + 1; j < goals.length; j++) {
    const a = goals[i], c = goals[j], r = 0.28 * (BODY_W(a.m.id) + BODY_W(c.m.id)) * depth(0.5 * (a.ty + c.ty));
    // measure both where they are and where they are headed (a follower lags its target a little)
    const dT = hyp(c.tx - a.tx, (c.ty - a.ty) / 0.6), dN = hyp(c.m.x - a.m.x, (c.m.y - a.m.y) / 0.6), useN = dN < dT;
    let dx = useN ? c.m.x - a.m.x : c.tx - a.tx, dy = (useN ? c.m.y - a.m.y : c.ty - a.ty) / 0.6; const d = Math.min(dT, dN);
    if (d >= r) continue;
    if (d < 0.01) { dx = 1; dy = 0; } else { dx /= d; dy /= d; }
    const push = 0.5 * (r - d), ax = a.tx - dx * push, ay = a.ty - dy * push * 0.6, cx = c.tx + dx * push, cy = c.ty + dy * push * 0.6;
    if (!blocked(ax, ay)) { a.tx = ax; a.ty = ay; }
    if (!blocked(cx, cy)) { c.tx = cx; c.ty = cy; }
  }
  for (const g of goals) {
    moveMember(g.m, g.tx, g.ty, dt);
  }
  // v9.1: every walker runs the pet's pose code (view with hysteresis, squash-turn, spring sway when it stops)
  for (const m of parade) {
    if (m.state === "in") continue;
    updatePose(m, m.vx, m.vy, m.moving, dt);
    if (m.rig && m.rig.kind === "bird") {   // v10.4.3: the birds fly (low) whenever they travel: following, hovering at the ramp foot, and up through the doorway
      m.airT = m.moving || m.state === "board" || (m.state === "follow" && hero.moving) ? 0.5 : Math.max(0, (m.airT || 0) - dt);   // short grace so a pause does not land and relaunch
      const want = m.airT > 0 ? 46 * depthX(m.y) : 0;
      m.alt += (want - m.alt) * (1 - Math.pow(0.02, dt));
    }
  }
  if (joinedNow && save.found.length === 1 && !allFound() && !board) say("parade-tip");
  if (board) stepBoarding(dt);
  else if (allFound() && !save.boarded && !modal && ((hero.x - ARK.goal.x) / 260) ** 2 + ((hero.y - ARK.goal.y) / 110) ** 2 < 1) startBoarding();   // the grass in front of the ramp
}
function deckPoint(x, y) {   // nearest point on the bridge's centre line
  const [a, b] = WORLD.bridge.deck, dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1);
  return { x: a[0] + dx * t, y: a[1] + dy * t };
}
function bridgeSpread(x, y) {
  const b = WORLD.bridge, dd = segDist(x, y, b.deck[0], b.deck[1]);
  return clamp((dd - b.half - 30) / 90, 0, 1);
}
/* the painted river itself (not the bridge deck): what a walker's feet must never touch */
function onWater(x, y) {
  const c = Math.floor(x / CELL), r = Math.floor(y / CELL), row = WORLD.water[r];
  if (!row || row.charCodeAt(c) !== 49) return false;
  const b = WORLD.bridge;
  return segDist(x, y, b.deck[0], b.deck[1]) > b.half + 8;
}
/* ---- v10.1/v10.2: Noah's family goes into the ark with him (Genesis 7:7, 7:13): Noah, Shem, Ham, Japheth, Noah's wife and his sons' three wives.
   v10.2: they are painted and bone-rigged exactly like Noah and the explorers (same sheets pipeline, walk cycle, planted feet,
   3/4 turns, ramp climb). Invented faces, no likenesses; the women are modestly dressed with covered heads and long hair. ---- */
const FAMILY = [
  { id: "shem", name: "Shem" }, { id: "ham", name: "Ham" }, { id: "japheth", name: "Japheth" },
  { id: "wife", name: "Noah\u2019s wife" }, { id: "shemw", name: "Shem\u2019s wife" }, { id: "hamw", name: "Ham\u2019s wife" }, { id: "japhethw", name: "Japheth\u2019s wife" }
];
let fam = [];
function famReset() { for (const f of fam) if (f.el) f.el.remove(); fam = []; }
function famMake() {
  fam = FAMILY.map((spec, i) => ({ ...newPose(), spec, i, x: ARK.noah.x, y: ARK.noah.y, px: ARK.noah.x, py: ARK.noah.y, going: false, moving: false, dist: 0, face: -1, vx: 0, vy: 0, fade: 0, state: "stand", way: null, delay: 0, ready: false, el: null,
    deep: true, rampUp: true, view: "front", pv: "front", rig: v10Rig(spec.id), _w: 0 }));
}
function famMount() {
  if (!els || !els.world) return;
  for (const f of fam) {
    if (f.el && f.el.isConnected) continue;
    if (f.state === "in" || !f.rig) continue;
    const el = document.createElement("div");
    el.className = "sprite fam-at"; el.dataset.id = f.spec.id; el.setAttribute("role", "img"); el.setAttribute("aria-label", f.spec.name + ", with Noah");
    el.style.opacity = "0"; el._op = "0"; el._w = 0; el._bgf = null; el._to = null;
    els.world.appendChild(el); f.el = el; f._op = undefined;
  }
}
function famPreload() {   // decode the family's three walking views just before they appear (they load on demand, never at game start)
  for (const f of fam) {
    if (!f.rig) continue;
    for (const v of ["front", "side", "back"]) {
      const file = f.rig.views[v] && f.rig.views[v].file; if (!file || sheetCache.has(file)) continue;
      const im = new Image(); im.src = `assets/walk/${file}?v=${BUILD_ID}`; sheetCache.set(file, im); if (im.decode) im.decode().catch(() => {});
    }
  }
}
/* the family waits in a loose group beside Noah, facing the animals, and files up the ramp behind him */
function famStandSpots() {
  const base = [[26, 12], [60, 6], [92, 14], [2, 44], [38, 48], [72, 46], [104, 52]];   // two loose rows beside Noah, staggered so every face shows
  return base.map(([dx, dy]) => freeNear(ARK.noah.x + dx, ARK.noah.y + dy, 14));
}
function famStart() {
  famReset(); famMake(); famPreload();
  const spots = famStandSpots();
  fam.forEach((f, i) => { f.x = f.px = spots[i].x; f.y = f.py = spots[i].y; f.face = -1; });
  famMount();
}
function famRoute(f) {
  const k = 0.2 * (f.i + 1);   // queue on the planks behind Noah: each a little lower down the ramp
  const wait = { x: ARK.door.x + (ARK.rampLow.x - ARK.door.x) * k + 4, y: ARK.door.y + 9 + (ARK.rampLow.y - ARK.door.y - 9) * k };
  const via = findPath(f.x, f.y, ARK.lane.x + 14 + f.i * 3, ARK.lane.y + 8) || [{ x: ARK.lane.x + 14, y: ARK.lane.y + 8 }];
  return via.concat([{ x: ARK.lane.x, y: ARK.lane.y + 2 }, { x: ARK.rampLow.x, y: ARK.rampLow.y }, wait]);
}
function famStepAll(dt, phase) {
  let allReady = true, allIn = true;
  for (const f of fam) {
    if (f.state === "in") continue;
    allIn = false;
    if (f.rig) updatePose(f, f.vx, f.vy, f.moving, dt);
    f.moving = false; f.vx = 0; f.vy = 0;
    if (f.state === "stand") { f.fade = Math.min(1, f.fade + dt / 0.7); if (phase === "family-up" || phase === "family-in") { f.state = "up"; } }
    if (f.state === "up") {
      if (f.delay > 0) { f.delay -= dt; allReady = false; continue; }
      if (!f.way) f.way = famRoute(f);
      const w = f.way[0];
      if (w) {
        const dd = moveMember(f, w.x, w.y, dt, { free: true, speed: f.way.length === 1 ? 1.1 : 1.4, start: 1 });
        if (dd < 2.5) f.way.shift();
        if (f.way.length) allReady = false; else f.ready = true;
      } else f.ready = true;
      if (!f.ready) allReady = false;
    } else if (f.state === "enter") {
      if (f.delay > 0) { f.delay -= dt; continue; }
      const dd = moveMember(f, ARK.door.x + 3, ARK.door.y + 9, dt, { free: true, speed: 1.1, start: 1 });
      f.fade = clamp((dd - 2.5) / RAMP_FADE, 0, 1);
      if (dd < 2.5) { f.state = "in"; f.fade = 0; f.moving = false; if (f.el) f.el.style.opacity = "0"; }
    } else if (f.state === "stand") allReady = false;
    if (f.state !== "in" && f.state !== "enter") { /* keep fading in while standing */ }
  }
  return { allReady, allIn };
}
function famDraw() {
  if (!fam.length || !els) return;
  for (const f of fam) {
    if (!f.el || f.state === "in" || !f.rig) continue;
    placeSprite(f.el, f.rig, f, frameFor(f.rig, f));
  }
}
function famForceIn() { for (const f of fam) { f.state = "in"; f.fade = 0; if (f.el) f.el.style.opacity = "0"; } }
/* ---- boarding ---- */
function startBoarding() {
  board = { phase: "walk", t: 0, next: 0, lit: 0, gap: 0, T: 0 };
  keys.clear(); pendingFind = null;
  path = findPath(hero.x, hero.y, ARK.heroAt.x, ARK.heroAt.y) || [];
  const ph = $("#pan-hint"); if (ph) ph.remove();
  say("at-ark");
  { const t = $("#hunt-tools"); if (t) t.innerHTML = toolsHTML(); }
  famStart();   // v10.1: Noah's family stands beside him, watching the animals go in
  noahW.waveT = 2.0;   // Noah turns to the explorer and waves the animals in
}
/* v9.3 boarding: each pair walks to the foot of the ramp, steps up it single file on the planks (their walk keeps going,
   legs locked to distance), and fades into the dark doorway over its last stretch, so nobody pops. ~15 s in all. */
const RAMP_FADE = 16;   // v10.4: walkers fade only in the last stretch into the dark doorway (42 made them vanish about halfway up the ramp)
function boardRoute(m) {
  const d = depthX(ARK.rampLow.y);
  const foot = { x: ARK.foot.x + m.side * 6, y: ARK.foot.y + (m.mate ? 5 : 0) };
  const via = findPath(m.x, m.y, foot.x, foot.y) || [foot];
  return via.concat([{ x: ARK.lane.x + m.side * 3 * d, y: ARK.lane.y }, { x: ARK.rampLow.x, y: ARK.rampLow.y, ramp: 1 }, { x: ARK.door.x, y: ARK.door.y, ramp: 1, door: 1 }]);
}
function rampClear(m) {   // a pair waits at the foot until the pair ahead is a little way up, so the ramp never stacks
  const ahead = parade.filter((o) => o.state === "board" && o.slotB === m.slotB - 1);
  return ahead.every((o) => !o.way || o.way.length <= 1 || o.y < ARK.rampLow.y - 14);
}
function stepBoarder(m, dt) {
  const w = m.way[0];
  if (!w) return;
  if (w.ramp && !w.door && !m.onRamp) { if (!rampClear(m)) { m.moving = false; m.going = false; return; } m.onRamp = true; }
  const far = hyp(m.x - ARK.foot.x, m.y - ARK.foot.y) > 420 * depthX(m.y);
  const dd = moveMember(m, w.x, w.y, dt, { free: true, speed: w.ramp ? 1.5 : far ? 3.1 : 2.4, start: 1 });
  if (w.door) m.fade = clamp((dd - 2.5) / RAMP_FADE, 0, 1);   // reaches 0 exactly at the doorway, over the last ~0.45 s of the climb
  if (dd < 2.5) {
    m.way.shift(); m.going = true;
    if (!m.way.length) {
      m.state = "in"; m.moving = false; m.fade = 0;
      if (m.el) { m.el.style.opacity = "0"; m.el._op = "0"; m.el.classList.add("gone"); }
      const pairIn = parade.filter((o) => o.id === m.id).every((o) => o.state === "in");
      if (pairIn) lightLamp();
    }
  }
}
function lightLamp() {
  const n = board ? board.lit++ : 0;
  const l = els && els.world.querySelector(`.ark-lamp[data-n="${n}"]`);
  if (l) l.classList.add("lit");
  chime("lamp");
}
function stepBoarding(dt) {
  board.t += dt; board.T += dt;
  const B = board;
  if (B.phase === "walk" || B.phase === "pairs") famStepAll(dt, "stand");
  // v10.1 safety: boarding can never hang. If it has not finished in 90 s, everyone is sent in and the door shuts.
  if (B.T > 90 && B.phase !== "door" && B.phase !== "end") {
    for (const m of parade) { m.state = "in"; m.fade = 0; if (m.el) { m.el.style.opacity = "0"; m.el._op = "0"; m.el.classList.add("gone"); } }
    noahW.state = "in"; noahW.fade = 0; if (els && els.noah) { els.noah.style.opacity = "0"; els.noah._op = "0"; els.noah.classList.add("gone"); }
    famForceIn(); B.phase = "door"; B.t = 0; B.forced = true;
  }
  if (B.phase === "walk") {
    if ((!path.length && B.t > 0.6) || B.t > 4) { B.phase = "pairs"; B.t = 0; B.next = 0; hero.face = -1; }
    return;
  }
  if (B.phase === "pairs") {
    const order = save.found.filter((id) => parade.some((m) => m.id === id));
    if (B.next < order.length && B.t >= B.gap) {
      const id = order[B.next];
      for (const m of parade.filter((o) => o.id === id)) { m.state = "board"; m.slotB = B.next; m.way = boardRoute(m); m.going = true; m.onRamp = false; }
      B.next++;
      if (B.next === 1) say("pair-in");   // v9.5: said once, as the first pair starts up the ramp (lamps still light per pair)
      chime("pair");
      B.t = 0; B.gap = 0.72;
    }
    if (B.next >= order.length && parade.every((m) => m.state === "in")) {
      B.phase = "noah"; B.t = 0; noahW.state = "board"; say("noah-in");
      fam.forEach((f) => { f.delay = 0.7 + f.i * 0.55; f.state = "up"; f.ready = false; f.way = null; });
      noahW.way = [{ x: ARK.lane.x, y: ARK.lane.y }, { x: ARK.rampLow.x, y: ARK.rampLow.y }, { x: ARK.door.x + 3, y: ARK.door.y + 9, top: 1 }];
    }
    return;
  }
  if (B.phase === "noah") {
    const fs = famStepAll(dt, "family-up");
    if (B.t < 0.25) return;               // a beat: he turns toward the ramp (squash-turn into the walk)
    const w = noahW.way[0];
    if (w) {
      const dd = moveMember(noahW, w.x, w.y, dt, { free: true, speed: w.top ? 1.1 : 1.4, start: 1 });
      if (dd < 2.5) { noahW.way.shift(); if (!noahW.way.length) { noahW.topT = 0; noahW.moving = false; } }
      return;
    }
    // at the top: turn to the explorer, a small wave, turn back and step into the doorway (fading), then the door shuts
    noahW.topT = (noahW.topT || 0) + dt;
    const t = noahW.topT;
    const WV = noahRig() && noahRig().v10 ? 1.5 : 0.9;   // v10: a fuller wave (raise, wave, lower)
    if (t < WV) { if (!noahW.waveT && t < 0.1) noahW.waveT = WV - 0.05; noahW.view = "front"; return; }
    // v10.1: Noah waits at the door for his family to climb up behind him (at most 9 s), then they all go in together
    if (!B.cap7) { B.cap7 = true; if (!voiceSrc) setCaption(LINE["family-in"].text); else B.cap7 = false; }
    if (!fs.allReady && (B.famWait = (B.famWait || 0) + dt) < 9) { noahW.topT -= dt; noahW.view = "front"; return; }
    if (!B.famGo) { B.famGo = true; if (LINE["family-in"]) setCaption(LINE["family-in"].text); fam.forEach((f) => { f.state = "enter"; f.delay = 0.55 + f.i * 0.5; f.ready = true; f.way = null; }); }
    if (t < WV + 0.6) {
      noahW.view = "back";
      const k = clamp((t - WV) / 0.6, 0, 1);
      const prev = noahW.y;
      noahW.x = ARK.door.x + 3 - 3 * k; noahW.y = ARK.door.y + 9 - 9 * k;
      noahW.moving = true; noahW.vy = -1; advanceGait(noahW.rig, noahW, Math.abs(prev - noahW.y));
      noahW.fade = 1 - k; return;
    }
    if (noahW.state !== "in") {
      noahW.state = "in"; noahW.moving = false; noahW.fade = 0;
      if (els && els.noah) { els.noah.style.opacity = "0"; els.noah._op = "0"; els.noah.classList.add("gone"); }
      B.phase = "family"; B.t = 0;
    }
    return;
  }
  if (B.phase === "family") {   // v10.1: Noah has gone in; his sons, his wife and his sons' wives go in after him, then the door shuts
    const fs = famStepAll(dt, "family-in");
    if (fs.allIn || B.t > 14) { if (!fs.allIn) famForceIn(); B.phase = "door"; B.t = 0; }
    return;
  }
  if (B.phase === "door") {
    if (B.t > 0.3 && !B.shut) { B.shut = true; const d = els && els.world.querySelector(".ark-door"); if (d) d.classList.add("shut"); chime("door"); }
    if (B.t > 0.9 && !B.verse) {
      B.verse = true; say("verse-gen716");
      save.boarded = true; persist();
      const t = $("#hunt-tools"); if (t) t.innerHTML = toolsHTML();
    }
    // let the verse finish first when the narrator reads it
    if (B.t > 2.4 && !modal && (!voiceSrc || B.t > 12)) { B.phase = "end"; B.endT = B.T; chime("cheer"); openModal({ type: "done" }); speak("all-safe"); }
  }
}
/* how far to lean the camera so a standing explorer can see her line of animals (never more than a quarter screen) */
function lineBias(vw, hx) {
  let sx = 0, n = 0;
  for (const m of parade) if (m.state === "follow" && Math.abs(m.x - hero.x) < 900) { sx += m.x; n++; }
  if (n < 2) return 0;
  let b = clamp((sx / n - hero.x) * 0.5, -vw * 0.25, vw * 0.25);
  // never lean a track the child can see now (or the ark) off the screen
  const L0 = hx - vw / 2, keep = WORLD.spots.filter((sp) => !save.found.includes(sp.id)).map((sp) => sp.x);
  if (allFound()) keep.push(ARK.foot.x);
  for (const x of keep) if (x > L0 && x < L0 + vw) b = clamp(b, x + 70 - vw - L0, x - 70 - L0);
  return b;
}
/* v9.3 stable layering: the walkers keep a sticky front-to-back order: two of them only swap once one is clearly
   (2.5 px) lower than the other, so animals walking level never flicker; z then rises strictly along that order */
let zOrder = [], lastZn = -1;
function sortMembers() {
  const vis = parade.filter((m) => m.el && m.state !== "in");
  zOrder = zOrder.filter((m) => vis.includes(m));
  for (const m of vis) if (!zOrder.includes(m)) { const y = ry(m); let k = zOrder.findIndex((o) => ry(o) > y); if (k < 0) k = zOrder.length; zOrder.splice(k, 0, m); }
  const Y = new Map(zOrder.map((m) => [m, ry(m)]));
  let moved = false;
  for (let i = 1; i < zOrder.length; i++) { let j = i; while (j > 0 && Y.get(zOrder[j - 1]) - Y.get(zOrder[j]) > 2.5) { const t = zOrder[j - 1]; zOrder[j - 1] = zOrder[j]; zOrder[j] = t; j--; moved = true; } }
  // z never falls along the order (ties drawn in page order), and the page order follows the sticky order, rebuilt only on a swap
  let prev = -1e9;
  for (const m of zOrder) { const z = Math.max(Math.round(Y.get(m)), prev); m.zSet = z; prev = z; }
  if (moved || zOrder.length !== lastZn) { for (const m of zOrder) if (m.el.parentNode) m.el.parentNode.appendChild(m.el); lastZn = zOrder.length; }
}
function placeMember(m) {
  if (!m.el || m.state === "in" || !m.rig) return;
  placeSprite(m.el, m.rig, m, frameFor(m.rig, m), (m.alt || 0) + (m.rig.kind === "bird" ? flyLift(m.rig, m, depthX(m.y)) : 0));
}
function placeWalker(m, isNoah) {
  const el = m.el;
  if (!el || m.state === "in") return;
  const X = m.px + (m.x - m.px) * alpha, Y = m.py + (m.y - m.py) * alpha;
  let b;
  if (isNoah) { const d = depthX(Y), h = NOAH_H * d / (1 - 2 * NOAH_PAD); b = { w: h * NOAH_AR, h, top: Y + h * NOAH_PAD }; }
  else b = boxFor(m.id, X, Y, m.mate);
  if (Math.abs(b.w - m._w) > 0.4) { el.style.width = b.w.toFixed(1) + "px"; el.style.height = b.h.toFixed(1) + "px"; m._w = b.w; }
  el.style.left = X.toFixed(1) + "px"; el.style.top = b.top.toFixed(1) + "px";
  const z = String(Math.round(Y));
  if (el.style.zIndex !== z) el.style.zIndex = z;
  const aw = m.aw;
  if (!aw) return;
  const d = depthX(Y), bird = m.id === "dove" || m.id === "raven";
  const ph = m.dist / ((bird ? 26 : 38) * d) * Math.PI;
  const walk = m.moving && !save.reducedMotion;
  const bob = walk ? Math.abs(Math.sin(ph)) * (bird ? 14 : 6) * d : 0, rot = walk ? Math.sin(ph) * (bird ? 2 : 3.5) : 0;
  const art = 1;   // only Noah still uses the picture walker (his cut-out looks right)
  const flip = art === 0 ? 1 : (m.face > 0 ? 1 : -1) * art;
  aw.style.transform = `translateY(${(-bob).toFixed(2)}px) rotate(${rot.toFixed(2)}deg) scaleX(${flip})`;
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
  if (board && board.phase !== "end") return false;   // the explorer stands and watches the animals go in
  if (homeLead && homeMode()) { if (!path.length) goToArk(); return false; }   // being led home: a tap cannot pull her off the way
  const p = findPath(hero.x, hero.y, x, y);
  path = p || [];
  if (p) fadePill();
  pendingFind = p ? findId : null;
  return !!p;
}
/* ---- v10.1: after the last find the way home can never dead-end ---- */
function homeMode() { return screen === "hunt" && allFound() && !save.boarded && !board && !modal; }
function nearArk() { return ((hero.x - ARK.goal.x) / 260) ** 2 + ((hero.y - ARK.goal.y) / 110) ** 2 < 1; }
function goToArk() {
  if (!homeMode()) return false;
  const tx = ARK.goal.x + 30, ty = ARK.goal.y + 10;
  const p = nearArk() ? [] : findPath(hero.x, hero.y, tx, ty);
  if (p && p.length) { path = p; pendingFind = null; keys.clear(); fadePill(); showTapRing(p[p.length - 1]); return true; }
  // no walkable route (or already beside the ark): set the explorer down at the ark, boarding starts on the next step
  hero.x = ARK.heroAt.x; hero.y = ARK.heroAt.y; hero.px = hero.x; hero.py = hero.y; path = []; pendingFind = null; keys.clear();
  return true;
}
goToArk.fallback = () => { hero.x = ARK.heroAt.x; hero.y = ARK.heroAt.y; hero.px = hero.x; hero.py = hero.y; path = []; pendingFind = null; keys.clear(); };
const HOME_NUDGE = 7, HOME_AUTO = 16;   // seconds standing still before the button glows and the narrator reminds; before the explorer walks home herself
const HOME_PROGRESS = 25;   // seconds without getting any closer to the ark (even while tapping) before the explorer is led home
let homeLead = false;   // set when the game itself leads the explorer home: taps and keys cannot pull her away until she is at the ark
let homeIdle = 0, homeStall = 0, homeNudged = false, homeLX = 0, homeLY = 0, homeBest = Infinity, homeProg = 0;
function homeWatch(dt) {
  if (!homeMode()) { homeIdle = 0; homeStall = 0; homeNudged = false; homeBest = Infinity; homeProg = 0; homeLead = false; return; }
  const dA = hyp(hero.x - ARK.goal.x, hero.y - ARK.goal.y);
  if (dA < homeBest - 60) { homeBest = dA; homeProg = 0; } else homeProg += dt;
  if (homeProg > HOME_PROGRESS) { homeProg = 0; homeBest = dA; homeLead = true; say("hint-home"); goToArk(); return; }
  const moved = hyp(hero.x - homeLX, hero.y - homeLY); homeLX = hero.x; homeLY = hero.y;
  if (path.length && moved < 0.05) { homeStall += dt; if (homeStall > 2.5) { path = []; pendingFind = null; homeStall = 0; } } else homeStall = 0;   // a walk that goes nowhere is dropped
  if (path.length || moved > 0.05 || keys.size) { homeIdle = 0; return; }
  homeIdle += dt;
  if (homeIdle > HOME_NUDGE && !homeNudged) { homeNudged = true; say("hint-home"); }
  if (homeIdle > HOME_AUTO) { homeIdle = 0; homeNudged = false; homeLead = true; goToArk(); }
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
    animals: [...stage.querySelectorAll(".animal-at")], hint: $("#pan-hint"), mmDim: false, frame: 0, noah: $("#noah")
  };
  noahW.el = els.noah; noahW.aw = null; noahW._w = 0; if (els.noah) { els.noah._w = 0; els.noah._to = null; els.noah._op = null; }
  preloadSheets();
  ensureParade();
  mountParade();
  famMount();
  els.printState = new Map();
  wrap.addEventListener("click", (e) => {
    if (modal || e.target.closest(".spot-btn") || e.target.closest(".minimap")) return;
    // v10.1: a tap on an animal wiggles it AND still sends the explorer there. In v10 the tap stopped at the wiggle, so once the
    // whole herd stood around the explorer after the last find, nearly every tap landed on an animal and nothing else happened.
    const an = e.target.closest(".animal-at, .noah-at");
    if (an) wiggle(an);
    if (an && homeMode() && !an.classList.contains("noah-at")) { goToArk(); return; }   // after the last find, tapping the animals leads the whole line home
    const r = wrap.getBoundingClientRect();
    const x = cam.x + (e.clientX - r.left) / cam.s, y = cam.y + (e.clientY - r.top) / cam.s;
    if (walkTo(x, y)) showTapRing(path[path.length - 1]);
    else if (homeMode()) goToArk();   // a tap that cannot be walked to (water, rocks) still leads home once every animal is found
  });
  els.minimap.addEventListener("click", (e) => {
    e.stopPropagation();
    if (modal) return;
    const r = els.minimap.getBoundingClientRect();
    if (!walkTo((e.clientX - r.left) / r.width * WORLD.W, (e.clientY - r.top) / r.height * WORLD.H) && homeMode()) goToArk();
  });
  measureWrap();
  for (const pr of els.props) { const im = pr.el; const setA = () => { pr.ar = (im.naturalWidth || 1) / (im.naturalHeight || 1); }; if (im.complete) setA(); else im.addEventListener("load", setA, { once: true }); }
  if (window.ResizeObserver) { els.ro = new ResizeObserver(() => { measureWrap(); els.mmRect = null; layoutCam(true); }); els.ro.observe(wrap); }
  for (const who of [hero, buddy, noahW, ...parade]) { who.px = who.x; who.py = who.y; }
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
  let hx = rx(hero), hy = ry(hero);
  const boarding = board && board.phase !== "end";
  const noahUp = boarding && (board.phase === "noah" || board.phase === "door") && noahW.rig && noahW.rig.v10;
  if (noahUp) { hx = ARK.rampLow.x * 0.5 + ARK.door.x * 0.5; hy = ARK.rampLow.y * 0.5 + ARK.door.y * 0.5 + 40; }   // v10: hold on Noah's climb
  else if (boarding) { hx = Math.min(hx, 346); hy = Math.min(hy, 300); }   // frame the ark, the ramp and Noah
  else if (parade.length && !hero.moving) hx += lineBias(w / Math.max(cam.s, 0.01), hx);   // standing still: lean the view toward the line behind
  // phones: 1.3x the field height; wide desktop windows zoom in so the world stays several screens wide
  cam.s = Math.min(Math.max(h * 1.3 / WORLD.H, w * 3.1 / WORLD.W), h * 2.6 / WORLD.H);
  // v9.3: ease in closer on the ramp while the animals and Noah board, so the walk up the planks reads (eases back out after)
  const zt = cam.forceZ || (boarding && !save.reducedMotion ? (h > w ? 1.7 : 1.45) * (noahUp ? 1.2 : 1) : 1);   // forceZ: test-only close-up for clips
  cam.z = cam.z || 1; cam.z += (zt - cam.z) * (1 - Math.exp(-Math.min(lastDt, 0.05) * 1.8)); if (Math.abs(cam.z - zt) < 0.002) cam.z = zt;
  cam.s *= cam.z;
  const vw = w / cam.s, vh = h / cam.s;
  if (els && els.world && (!els._mins || Math.abs(els._mins / cam.s - 1) > 0.04)) { els.world.style.setProperty("--mins", (56 / cam.s).toFixed(1) + "px"); els._mins = cam.s; }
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
let frozen = false;   // test-only (?test=1 freeze hook): hold the picture still for a clean screenshot
function tick(t) {
  rafId = 0;
  if (frozen) { lastT = t; rafId = requestAnimationFrame(tick); return; }
  if (t === loopFrame) loopCount++; else { loopFrame = t; loopCount = 1; }
  if (screen !== "hunt" || !els || !document.body.contains(els.wrap)) return;
  const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t; lastDt = dt; clock += dt;
  if (!modal) {
    acc += dt;
    let n = 0;
    aStarBudget = 1;   // v9.3: at most one path search per drawn frame, however many physics steps catch up
    while (acc >= STEP && n < 8) {
      hero.px = hero.x; hero.py = hero.y; buddy.px = buddy.x; buddy.py = buddy.y;
      noahW.px = noahW.x; noahW.py = noahW.y;
      for (const m of parade) { m.px = m.x; m.py = m.y; }
      for (const f of fam) { f.px = f.x; f.py = f.y; }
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
  if (board && board.phase !== "end") { vx = 0; vy = 0; keys.clear(); }
  if (homeLead && homeMode()) { vx = 0; vy = 0; keys.clear(); }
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
  // v10.4: "moving" means really moving (with a short grace so a one-step hitch never flashes the idle pose).
  // Before, a path the explorer could not follow kept him in a frozen walk pose.
  if (moved > 0.01) { hero.still = 0; hero.stuck = 0; if (moved > 1) hero.unstuck = 0; }
  else { hero.still = (hero.still || 0) + dt; if (path.length && (hero.stuck = (hero.stuck || 0) + dt) > 0.45) {
      const end = path[path.length - 1]; hero.stuck = 0; hero.unstuck = (hero.unstuck || 0) + 1;
      // first try a fresh route; if that fails too, give up the route (and when the game is leading her home, set her at the ark)
      const np = hero.unstuck < 3 ? findPath(hero.x + (Math.random() - 0.5) * 8, hero.y + (Math.random() - 0.5) * 8, end.x, end.y) : null;
      if (np && np.length) path = np;
      else { path = []; hero.unstuck = 0; if (homeLead && homeMode()) goToArk.fallback(); }
    } }
  hero.moving = moved > 0.01 || hero.still < 0.09;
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
  stepParade(dt);
  homeWatch(dt);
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
const VIEW_ROW = { side: 0, front: 1, back: 2, qfront: 3, qback: 4 };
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
  // v10.4: on stopping, finish the step (to the next both-feet-down pose) before the idle loop takes over
  if (moving) who.settle = 0.2;
  else if (who.settle > 0 && who.ph != null) {
    who.settle -= dt; const tgt = Math.ceil(who.ph * 2 - 1e-6) / 2, adv = Math.min(tgt - who.ph, dt * 2.6);
    who.ph = (who.ph + Math.max(0, adv)) % 1; if (adv <= 1e-4 || who.settle <= 0) who.settle = 0;
  }
  who.was = moving;
  // squash-turn: a quick narrow-and-back on every view change or face flip, so turning reads as turning
  if (who.view !== who.pv || (who.view === "side" && who.face !== who.pf)) {
    // v9.3: a side-to-side flip passes through the front pose for a few frames instead of mirroring instantly
    if (who.deep && who.view === "side" && who.pv === "side" && who.face !== who.pf && !save.reducedMotion) who.flipT = FLIP_T;
    if (!save.reducedMotion) who.turn = TURN_T; who.fromV = who.pv; who.pv = who.view; who.pf = who.face;
  }
  who.turn = Math.max(0, who.turn - dt);
  if (who.flipT) who.flipT = Math.max(0, who.flipT - dt);
}
const TURN_T = 0.16, FLIP_T = 0.1;
// v9.3: rigs built with planted feet export `stride` (ground covered per cycle / cell height), so legs lock to distance and hooves don't skate
// v10: Noah grows a little as he climbs (up to +22% at the door) so his walk up the planks reads; his stride grows with him
function rampBoost(who, y) { return (who === noahW || who.rampUp) && who.rig && who.rig.v10 && y < WORLD.yMin ? 1 + 0.22 * clamp((WORLD.yMin - y) / Math.max(1, WORLD.yMin - ARK.door.y), 0, 1) : 1; }
function gaitCycle(rig, who) {
  if (rig.v10) return (who.view === "side" ? rig.stride : rig.strideV) * rig.hw * (who.deep ? depthX : depth)(who.y) * rampBoost(who, who.y);   // baked, so planted feet stay put
  return (rig.stride || (rig.kind === "biped" ? 0.8 : 0.62)) * rig.hw * (who.deep ? depthX : depth)(who.y) * (who.view === "side" ? 1 : 0.8); }
// v7.2: legs advance by distance walked at the CURRENT depth, accumulated, so moving up/down the field never skates
function advanceGait(rig, who, moved) { if (moved > 0) who.ph = (who.ph + moved / gaitCycle(rig, who)) % 1; }
function idleCol(rig, who) {
  const i = Math.max(0, Math.min(rig.idleN - 1, Math.round((Math.max(-1, Math.min(1, who.sw)) + 1) / 2 * (rig.idleN - 1))));
  return rig.walkN + i;
}
function flyPhase(who) {   // v10.4.3: each bird flaps out of step with the others
  if (who.fp == null) { let h = 0; const k = String((who.id || "b") + (who.mate ? "m" : "")); for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) % 97; who.fp = h % 8; }
  return who.fp;
}
function flyLift(rig, who, d) {   // v10.4.3: a gentle bob while airborne (3 px at depth 1, none with reduce motion)
  return who.alt > 4 && !save.reducedMotion ? Math.sin(clock * 5.2 + flyPhase(who) * 0.8) * 3 * d : 0;
}
function frameFor(rig, who) {
  const walkN = rig.walkN;
  if (rig.kind === "bird" && rig.v10) {   // v10 birds: walk cols = hop-and-flap (by distance), then idle loop, then a flying flap loop
    if (who.alt > 4 || who.moving || who.airT > 0) return rig.walkN + rig.idleN + Math.floor(clock * 12 + flyPhase(who)) % rig.flyN;   // v10.4.3: a moving bird never steps, it flaps

    return save.reducedMotion ? rig.walkN : rig.walkN + Math.floor(((who.idleT || 0) / 2.4) * rig.idleN) % rig.idleN;
  }
  if (rig.kind === "bird") {
    if (who.alt > 4) return Math.floor(clock * 14) % walkN;
    return idleCol(rig, who);
  }
  if (rig.v10) {   // v10: idle = an 8-frame breathing loop; Noah's wave = raise, wave, lower
    if (who === noahW && who.waveT > 0 && !who.moving && rig.waveN) {
      if (!who.waveOn) { who.waveOn = true; who.wave0 = clock; }
      const e = clock - who.wave0, base = rig.walkN + rig.idleN;
      if (who.waveT < 0.3) return base + Math.max(0, Math.min(2, Math.floor(who.waveT / 0.1)));
      if (e < 0.3) return base + Math.min(2, Math.floor(e / 0.1));
      return base + 3 + Math.floor((e - 0.3) * 10) % 6;
    }
    if (who === noahW) who.waveOn = false;
    if (!who.moving && who.settle > 0 && !save.reducedMotion) return Math.floor(who.ph * walkN) % walkN;   // v10.4: finishing the step
    if (!who.moving) return save.reducedMotion ? rig.walkN : rig.walkN + Math.floor(((who.idleT || 0) / 3.2) * rig.idleN) % rig.idleN;   // reduce motion: hold the neutral pose
    return Math.floor(who.ph * walkN) % walkN;
  }
  if (who === noahW && who.waveT > 0 && !who.moving) return rig.walkN + [0, 1, 2, 3, 2, 1][Math.floor(clock * 9) % 6];
  if (!who.moving) return idleCol(rig, who);
  // one full cycle = two steps; matched to leg length so feet don't skate
  return Math.floor(who.ph * walkN) % walkN;
}
function placeSprite(el, rig, who, frame, lift = 0) {
  const X = rx(who), Y = ry(who);
  const d = (who.deep ? depthX : depth)(Y) * rampBoost(who, Y), h = rig.hw * d, w0 = h * rig.w / rig.h;
  let vw = (who.flipT > 0 || (who === noahW && who.waveT > 0 && !who.moving)) ? "front" : who.view;
  // v10: turning passes through a 3/4 view (toward the camera, or away when the turn involves the back)
  if (rig.v10 && !save.reducedMotion) {
    if (who.flipT > 0 || (who.turn > 0 && who.fromV === "side" && who.view === "side")) vw = "qfront";   // a left/right turn faces the camera for a moment
    else if (who.turn > 0 && who.fromV && who.fromV !== who.view && !(who === noahW && who.waveT > 0 && !who.moving)) vw = (who.fromV === "back" || who.view === "back") ? "qback" : "qfront";
  }
  let row = Math.min(rig.rows - 1, VIEW_ROW[vw] || 0), w = w0, vm = null;
  if (rig.v10) {   // one sheet per view, set when the view changes (the browser loads and decodes a view the first time it is shown)
    if (!rig.views[vw] && vw[0] === "q") vw = vw === "qback" ? "back" : "front";   // animals have no 3/4 rows: turn through the front / back pose
    if (!rig.views[vw]) vw = "side";
    vm = rig.views[vw]; row = VIEW_ROW[vw]; w = h * vm.w / rig.h;
    if (el._bgf !== vm.file) { el.style.backgroundImage = `url(assets/walk/${vm.file}?v=${BUILD_ID})`; el.style.backgroundSize = `${vm.cols * 100}% 100%`; el._bgf = vm.file; }
  }
  who.col = frame; who.row = row;
  if (el._w !== w) { el.style.width = w + "px"; el.style.height = h + "px"; el._w = w; }
  el.style.left = (X - rig.ax * w).toFixed(2) + "px";
  el.style.top = (Y - rig.ay * h - lift).toFixed(2) + "px";
  // a flying bird draws over the explorer only when it is level with or in front of her, not behind her
  // v9.3: walkers sort by a y that only moves after a 3 px change (no flicker when two are level); equal values keep DOM order
  let zy = who.y;
  if (who.deep) { zy = who.zSet != null ? who.zSet : who.y; who.zY = zy; }
  const z = String(Math.round(zy) + (rig.kind === "bird" && lift > 4 && who !== hero && who.y > hero.y - 30 ? 400 : 1));
  if (el.style.zIndex !== z) el.style.zIndex = z;
  el.style.backgroundPosition = vm ? `${Math.min(frame, vm.cols - 1) / (vm.cols - 1) * 100}% 0%` : `${frame / (rig.cols - 1) * 100}% ${rig.rows > 1 ? row / (rig.rows - 1) * 100 : 0}%`;
  // breathing: a slow, tiny rise and fall while standing still (off with reduce motion)
  const breathe = !rig.v10 && !who.moving && !save.reducedMotion && lift < 4 ? 1 + 0.012 * Math.sin(who.idleT * 2 * Math.PI / 3.2) : 1;   // proto rigs breathe in the art
  const tq = !rig.v10 && who.turn > 0 ? 1 - 0.2 * Math.sin((1 - who.turn / TURN_T) * Math.PI) : 1;
  const mir = row === 0 || row === 3 || row === 4 ? who.face : 1;
  el.style.transform = `scale(${(mir * tq).toFixed(4)}, ${breathe.toFixed(4)})`;
  if (el._to !== rig.file) { el.style.transformOrigin = `${rig.ax * 100}% ${rig.ay * 100}%`; el._to = rig.file; }
  if (who.deep) { const o = who.fade === undefined ? "1" : who.fade.toFixed(3); if (el._op !== o) { el.style.opacity = o; el._op = o; } }
}
function draw() {
  if (!els) return;
  const e = rigFor(save.explorer || "juni", "juni"), k = rigFor(save.sidekick || "pip", "pip");
  els.world.style.transform = `translate3d(${(-cam.x * cam.s).toFixed(2)}px, ${(-cam.y * cam.s).toFixed(2)}px, 0) scale(${cam.s})`;
  placeSprite(els.hero, e, hero, frameFor(e, hero));
  let lift = buddy.alt + (k.kind === "bird" ? flyLift(k, buddy, depth(buddy.y)) : 0);
  if (buddy.hop > 0 && buddy.hop < 0.35 && !k.v10) lift += Math.sin(buddy.hop / 0.35 * Math.PI) * 14;
  placeSprite(els.buddy, k, buddy, frameFor(k, buddy), lift);
  sortMembers();
  for (const m of parade) placeMember(m);
  famDraw();
  if (noahW.el && noahW.state !== "in") { const r = noahRig(); if (r) placeSprite(noahW.el, r, noahW, frameFor(r, noahW)); else placeWalker(noahW, true); }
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
  for (const m of parade) {
    if (m.state === "in") continue;
    const b = boxFor(m.id, m.x, m.y, m.mate);
    subs.push({ y: m.y, box: boxOf(m.x, m.y, b.w * 0.8, b.h * (1 - 2 * ART_PAD)) });
  }
  for (const sp of WORLD.spots) {   // found animals past the parade cap still stand where they were found
    if (!save.found.includes(sp.id) || parade.some((m) => m.id === sp.id)) continue;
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
  if (board || save.boarded) return null;
  if (allFound()) return hyp(ARK.goal.x - hero.x, ARK.goal.y - hero.y) > 280 ? ARK.goal : null;   // lead them home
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
/* v9: hint lines are fixed per area, so the narrator can read exactly what the caption says */
function worldHint() {
  if (save.boarded) return "all-safe";
  const sp = nearestUnfound();
  if (!sp) return "hint-home";
  hintSpot = sp.id; hintUntil = performance.now() + 9000;
  const zone = [...WORLD.zones].reverse().find((z) => sp.trail[0] >= z.x) || WORLD.zones[0];
  return HINT_ZONE(zone.name);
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
    v10rig: (id) => { const r = ANIMAL_H[id] ? memberRig(id, false) : id === "noah" ? noahRig() : v10Rig(id); return r && r.v10 ? { id, kind: r.kind, hw: r.hw, h: r.h, vis: r.vis, walkN: r.walkN, idleN: r.idleN, stride: r.stride, strideV: r.strideV, views: r.views } : null; },
    v10ids: () => Object.keys(RIGS10),
    rigs: () => ({ hero: rigFor(save.explorer || "juni", "juni"), buddy: rigFor(save.sidekick || "pip", "pip") }),
    get hero() { return { ...hero }; }, get buddy() { return { ...buddy }; }, get cam() { return { ...cam }; },
    place: (x, y) => { hero.x = x; hero.y = y; path = []; seedCrumbs(); ptrail = [{ x, y }]; buddy.x = x - 110; buddy.y = y; if (grid && blocked(buddy.x, buddy.y)) buddy.x = x; buddy.going = false; hero.px = hero.x; hero.py = hero.y; buddy.px = buddy.x; buddy.py = buddy.y; },
    blocked: (x, y) => (grid ? blocked(x, y) : null), spots: () => WORLD.spots, world: () => ({ W: WORLD.W, H: WORLD.H, bridge: WORLD.bridge, props: WORLD.props }),
    walkTo: (x, y) => walkTo(x, y),
    animals: () => WORLD.spots.map((sp) => ({ id: sp.id, ...animalAt(sp), h: ANIMAL_H[sp.id] })),
    get gate() { return gateCode ? [...gateCode.want] : null; },
    get modal() { return modal ? modal.type : null; },
    get crumbs() { return crumbs.length; },
    get parade() { return parade.map((m) => ({ id: m.id, mate: m.mate, state: m.state, slot: m.slot, x: m.x, y: m.y, moving: m.moving, view: m.view, face: m.face, col: m.col, row: m.row, ph: m.ph, dist: m.dist, alt: m.alt, vx: m.vx, vy: m.vy, turn: m.turn, sw: m.sw, kind: m.rig && m.rig.kind, file: m.rig && m.rig.file, hw: m.rig && m.rig.hw, walkN: m.rig && m.rig.walkN, frac: m.rig && (m.rig.v10 ? m.rig.vis : (RIG_IDLE_H[m.id] || m.rig.h) / m.rig.h), v10: !!(m.rig && m.rig.v10), strideV: m.rig && m.rig.strideV, fade: m.fade, zY: m.zY, flipT: m.flipT, stride: m.rig && m.rig.stride, ar: m.rig && m.rig.w / m.rig.h, onRamp: !!m.onRamp, z: m.el ? +m.el.style.zIndex : null, op: m.el ? m.el.style.opacity : null, idx: parade.indexOf(m) })); },
    paradeFx: () => parade.map((m) => [m.id + (m.mate ? "*" : ""), m.state, m.el ? +getComputedStyle(m.el).opacity : -1, !!(m.el && m.el.isConnected), document.querySelectorAll(`.animal-at.walker[data-id="${m.id}"]${m.mate ? '[data-mate="1"]' : ":not([data-mate])"}`).length]),
    get board() { return board ? { phase: board.phase, lit: board.lit, next: board.next, forced: !!board.forced } : null; },
    get family() { return fam.map((f) => ({ id: f.spec.id, state: f.state, x: f.x, y: f.y, fade: f.fade, vis: !!(f.el && f.el.isConnected), view: f.view, col: f.col, moving: f.moving, rig: !!(f.rig && f.rig.v10), bg: f.el ? f.el.style.backgroundImage : "" })); },
    bumpBoardT: (sec) => { if (board) board.T += sec; },   // test-only: skips ahead on the boarding clock to prove the 90 s safety net
    get caps() { return capLog.slice(); },
    gaitLive: () => parade.map((m) => ({ id: m.id, mate: m.mate, ph: m.ph, dist: m.dist, moving: m.moving, state: m.state, cyc: m.rig ? gaitCycle(m.rig, m) : 0, view: m.view, col: m.col, y: m.y, x: m.x, bw: BODY_W(m.id) * depth(m.y) })),   // test-only: legs locked to distance walked
    goToArk: () => goToArk(), get homeProg() { return homeProg; }, get homeIdle() { return homeIdle; }, homeMode: () => homeMode(),
    get noah() { return { x: noahW.x, y: noahW.y, state: noahW.state, view: noahW.view, row: noahW.row, col: noahW.col, ph: noahW.ph, dist: noahW.dist, moving: noahW.moving, fade: noahW.fade, waveT: noahW.waveT, face: noahW.face, hw: noahW.rig && noahW.rig.hw }; },
    freeze: (on) => { frozen = !!on; }, zoom: (z) => { cam.forceZ = z || 0; },
    get boardT() { return board ? { T: board.T, phase: board.phase, endT: board.endT } : null; },
    water: (x, y) => (grid ? onWater(x, y) : null), spread: (x, y) => bridgeSpread(x, y),
    ark: () => JSON.parse(JSON.stringify(ARK)), cap: PARADE_CAP,
    get caption() { return caption; },
    get voice() { return voiceLog.slice(); },
    lines: () => NARRATION.map((l) => ({ id: l.id, text: l.text, file: l.file, ready: l.ready })),
    get speaking() { return !!voiceSrc; },   // test-only: a voice line is playing right now
    markReady: (id) => { if (LINE[id]) LINE[id].ready = true; },   // test-only: pretend a file was generated
    say: (id) => say(id),
    giveAll: () => { save.found = [...HUNT_ORDER]; persist(); caption = ""; go("hunt"); },   // test-only shortcut: every animal found
    get trail() { return ptrail.length; },
    get bones() { return BONES; }, get proto() { return BONES; },
    probe: (w) => { const o = w === "noah" ? noahW : hero, el = w === "noah" ? noahW.el : els && els.hero; if (!el) return null;   // test-only: where the sprite is drawn this frame
      return { x: o.x, y: o.y, left: parseFloat(el.style.left), top: parseFloat(el.style.top), w: parseFloat(el.style.width), h: parseFloat(el.style.height), col: o.col, row: o.row, face: o.face, moving: o.moving, view: o.view, ph: o.ph, t: performance.now(), cam: cam.s }; },
    lineAt: () => parade.map((m) => {   // test-only: how far back along the explorer's trail each walker is
      let best = 1e9, at = 0, acc = 0;
      for (let i = ptrail.length - 1; i > 0; i--) { const a = ptrail[i], b = ptrail[i - 1], sx = b.x - a.x, sy = b.y - a.y, L = hyp(sx, sy) || 1;
        const t = clamp(((m.x - a.x) * sx + (m.y - a.y) * sy) / (L * L), 0, 1), dd = hyp(a.x + sx * t - m.x, a.y + sy * t - m.y);
        if (dd < best) { best = dd; at = acc + t * L; } acc += L; }
      return { id: m.id, mate: m.mate, slot: m.slot, at, off: best };
    }),
    rawParade: () => parade.map((m) => ({ id: m.id, mate: m.mate, state: m.state, x: m.x, y: m.y, going: m.going, way: m.way, moving: m.moving }))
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
