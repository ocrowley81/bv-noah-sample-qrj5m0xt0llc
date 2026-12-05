// Regression check for the explorable Animal Tracks world (round 2).
// Covers: big 2.5D map, first tap on tracks, tap/keys/mini-map walking, obstacles + A* pathing
// (never stands in water or a prop), stream crossing by the bridge, sidekick follow without
// overlap, walk-cycle frames, Hint + compass, all 8 found, stamp, no network, no errors.
// Round 3 adds: river vs painted riverbed (tap AND keys), zone seams, depth sorting behind/in front of
// trees, no selection highlight / opaque sprite backgrounds, sidekick faces + animates while moving,
// depth scaling, and the build tag / version check.
// v7.2 adds: limbs attached in every view (no floating pieces, clean cell gutters), sidekick faces its travel,
// never steps on water, legs never skate, depth sort by foot y for everything, found-animal sizes, raven visible,
// squash-turn, smooth motion, minimap box aspect, styled hint and caption.
// v8 adds: tablets 820x1180 + 1180x820, the short start (4 taps to play), verse-only wording on kids' cards,
// picture journal (X, tap outside, Escape), pop-ups above the hint and map, hint fades after the first walk,
// no gap between the arrow and the glowing prints, see-through trees, animals in the open, tap = wiggle + sound,
// ending (glowing stamp, thump), Continue gold / Play again asks, typed grown-ups gate + 0.5 s touch guard,
// captions off keeps the buttons, sound switch, back-button confirm, no long-press menu, test hook only on ?test=1,
// everything precached for offline, full-window layouts on tablets.
// v9 adds: the parade home (a mate joins every find, pairs follow on the explorer's trail and never stand in
// water, side by side and in order, smooth on a throttled phone, Noah at the ramp, pairs board two and two, lamps,
// Noah goes in, the door shuts, Genesis 7:16 exact, then the stamp; no stamp art before that), goat and swine kept
// without flags, and the narrator (manifest, every caption is a manifest line, silent fallback for lines not made yet
// or missing files, plays a real file through the unlocked audio, Sound off = no voice).
// Run: NODE_PATH=/workspace/bvtools/node_modules node hunt-regression.js [baseUrl] [shotDir] [prefix]
const puppeteer = require("puppeteer-core");
const BASE = process.argv[2] || "http://127.0.0.1:8765/";
const SHOTS = process.argv[3] || "";
const PREFIX = process.argv[4] || "world";
const ONLY = process.env.SIZES ? process.env.SIZES.split(",") : null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BED = require("./riverbed.json");
// ground truth from the painted art: is (x,y) on the riverbed (water or pebbles)?
const onBed = (x, y) => { const r = BED.rows[String(Math.round(y / BED.step) * BED.step)]; return !!r && r.some(([a, b]) => x >= a + 6 && x <= b - 6); };
(async () => {
  const browser = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"] });
  const sizes = [["desk1280", 1280, 800, false, "juni", "pip"], ["desk1920", 1920, 1080, false, "ezra", "olive"], ["aaron", 1672, 1150, false, "clara", "jasper"], ["phone", 390, 844, true, "caleb", "ari"], ["tabletP", 820, 1180, true, "mia", "bo"], ["tabletL", 1180, 820, true, "eden", "penny"]]
    .filter((s) => !ONLY || ONLY.includes(s[0]));
  let fails = 0;
  const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
  for (const [tag, w, h, mob, exp, side] of sizes) {
    const page = await browser.newPage();
    const ext = [], errs = [];
    page.on("request", (r) => { if (!r.url().startsWith(BASE)) ext.push(r.url()); });
    page.on("pageerror", (e) => errs.push(String(e)));
    await page.setViewport({ width: w, height: h, isMobile: mob, hasTouch: mob, deviceScaleFactor: mob ? 2 : 1 });
    await page.goto(BASE + "?test=1", { waitUntil: "networkidle0" });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: "networkidle0" });
    const act = async (a, id) => { const s = id ? `[data-act="${a}"][data-id="${id}"]` : `[data-act="${a}"]`; await page.waitForSelector(s, { timeout: 6000 }); await page.$eval(s, (e) => e.click()); await sleep(280); };
    const shot = async (n) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${PREFIX}-${tag}-${n}.png` }); };
    const D = (expr) => page.evaluate(expr);
    await shot("1-title");
    // v8 start: Play, tap a face, tap a friend, one story card, play (4 taps)
    const scr = () => D(() => document.getElementById("stage").dataset.screen);
    const stageW = await D(() => document.getElementById("stage").getBoundingClientRect().width);
    ok(w < 700 || stageW >= Math.min(w, 1600) - 1, `${tag}: title uses the full window, not a phone strip (${stageW.toFixed(0)} of ${w} px)`);
    await act("play"); ok(await scr() === "explorer", `${tag}: Play opens the explorer faces`);
    await act("pick-explorer", exp); await sleep(500); ok(await scr() === "sidekick", `${tag}: tapping a face goes straight to the friends (no Next)`); await shot("2-pick");
    { const cue = await D(() => { const sc = document.querySelector("#scroller"); const c = document.querySelector("#more-cue"); return { over: sc.scrollHeight > sc.clientHeight + 12, shown: c && !c.classList.contains("hidden") }; });
      ok(cue.over === cue.shown, `${tag}: friends list shows a "more below" cue exactly when it scrolls (scrolls ${cue.over}, cue ${cue.shown})`); }
    await act("pick-sidekick", side); await sleep(500); ok(await scr() === "story", `${tag}: tapping a friend opens the one story card`);
    { const st = await D(() => ({ txt: document.querySelector(".story-screen").innerText, cubits: /cubits/.test(document.body.innerText) }));
      ok(/Thus did Noah; according to all that God commanded him, so did he\./.test(st.txt) && !st.cubits, `${tag}: story card has Genesis 6:22 (exact KJV) and no long cubits verse`); }
    await shot("2b-story");
    await act("to-hunt"); await sleep(1000);
    ok(await scr() === "hunt", `${tag}: playing after 4 taps (Play, face, friend, Find the animals)`);
    await shot("3-hunt-start");
    // v9: record every caption shown, to check each one is a narrator manifest line, word for word
    await D(() => { window.__caps = new Set(); window.__capT = setInterval(() => { const c = document.querySelector("#cap"); if (c && c.textContent) window.__caps.add(c.textContent); }, 80); });
    const modalOpen = () => D(() => !!document.querySelector(".modal.found"));
    let sawDone = false;
    const waitModal = async (ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await modalOpen()) return true; await sleep(100); } return false; };
    const foundTexts = [];
    const closeModal = async () => { if (await modalOpen()) { foundTexts.push(await D(() => document.querySelector(".modal.found").innerText)); await page.$eval('.modal.found .btn-gold[data-act="close-modal"]', (e) => e.click()); await sleep(350); }
      if (await D(() => __bvDebug.modal === "done")) { sawDone = true; await shot("8b-all-found"); await page.keyboard.press("Escape"); await sleep(250); } };
    const press = async (x, y) => { if (mob) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
    const idle = async (ms = 30000) => { const t = Date.now(); await sleep(250); while (Date.now() - t < ms) { if (await modalOpen()) return; const m = await D(() => __bvDebug.hero.moving); if (!m) return; await sleep(120); } };
    // sampler: records explorer/sidekick each frame (test-only, in-page)
    await D(() => { window.__S = []; const f = () => { const d = window.__bvDebug; if (d && d.hero) { const he = d.hero, b = d.buddy; const H = document.querySelector("#hero"), B = document.querySelector("#buddy"); window.__S.push({ t: performance.now(), x: he.x, y: he.y, m: he.moving, bl: d.blocked(he.x, he.y), bx: b.x, by: b.y, bface: b.face, bd: b.dist, bm: b.moving, bg: b.going, bst: B && B.getAttribute("style").slice(-160), alt: b.alt, hf: H && H.style.backgroundPosition, bf: B && B.style.backgroundPosition }); } requestAnimationFrame(f); }; f(); });
    const takeS = () => D(() => { const s = window.__S; window.__S = []; return s; });


    // ---- v8: before the first find ----
    { const sz = await D(() => [...document.querySelectorAll(".spot-btn")].map((b) => b.getBoundingClientRect().width));
      ok(Math.min(...sz) >= 44, `${tag}: every tracks button is at least 44 px on screen (smallest ${Math.min(...sz).toFixed(0)})`); }
    ok(await D(() => { const h = document.querySelector("#pan-hint"); return !!h && !h.classList.contains("faded"); }), `${tag}: walk hint shows at the start`);
    { await act("journal");
      const J = await D(() => { const hit = (el) => { if (!el) return true; const r = el.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!(e && e.closest(".modal-back")); };
        return { faces: document.querySelectorAll(".jface").length, got: document.querySelectorAll(".jface.got").length, x: !!document.querySelector(".modal.journal .modal-x"), mm: hit(document.querySelector("#minimap")), pill: hit(document.querySelector("#pan-hint")), words: /Unclean|Clean|168|pairs/.test(document.querySelector(".modal.journal").innerText) }; });
      ok(J.faces === 8 && J.got === 0 && J.x && !J.words, `${tag}: picture journal: 8 big faces, none filled yet, X at the top, no word table (${JSON.stringify(J)})`);
      ok(J.mm && J.pill, `${tag}: pop-ups cover the little map and the walk hint (map under: ${J.mm}, hint under: ${J.pill})`);
      await shot("3b-journal");
      await page.$eval(".modal.journal .modal-x", (e) => e.click()); await sleep(200);
      const c1 = await D(() => __bvDebug.modal);
      await act("journal"); const bk = await D(() => { const r = document.querySelector(".modal-back").getBoundingClientRect(); return [r.left + 40, r.top + 40]; }); await press(bk[0], bk[1]); await sleep(250);
      const c2 = await D(() => __bvDebug.modal);
      await act("journal"); await page.keyboard.press("Escape"); await sleep(200);
      const c3 = await D(() => __bvDebug.modal);
      ok(c1 === null && c2 === null && c3 === null, `${tag}: journal closes by X, tap outside and Escape (${c1},${c2},${c3})`); }
    { // guidance never has a gap: walking toward any animal there is always the arrow or glowing prints
      const gaps = await D(async () => { const D = __bvDebug, out = []; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        for (const sp of D.spots()) { const [tx, ty] = sp.trail; const dx = 1650 - tx, dy = 900 - ty, L = Math.hypot(dx, dy) || 1;
          for (let t = 0; t <= 900; t += 45) { const x = tx + dx / L * t, y = ty + dy / L * t; if (D.blocked(x, y)) continue; D.place(x, y); await sleep(70);
            const arrow = !document.querySelector("#compass").classList.contains("hidden"), lit = document.querySelectorAll(".print.lit").length;
            if (!arrow && !lit) out.push(`${sp.id}@${x.toFixed(0)},${y.toFixed(0)}`); } }
        return out; });
      ok(gaps.length === 0, `${tag}: no guidance gap on the way to any animal (arrow or glowing prints at every step; gaps: ${gaps.slice(0, 6).join(" ")})`);
      await D(() => __bvDebug.place(170, 930)); await sleep(1800); }
    // 0) the world is big: several screens wide, with vertical room too
    const dims = await D(() => { const wr = document.querySelector("#world-wrap").getBoundingClientRect(); const c = __bvDebug.cam; return { screensW: 3312 * c.s / wr.width, screensH: 1280 * c.s / wr.height }; });
    ok(dims.screensW >= 3 && dims.screensH > 1.1, `${tag}: world is ${dims.screensW.toFixed(1)} screens wide, ${dims.screensH.toFixed(2)} tall`);
    const onScreen = () => D(() => { const wr = document.querySelector("#world-wrap").getBoundingClientRect(); return [...document.querySelectorAll(".spot-btn")].map((s) => { const r = s.getBoundingClientRect(); return [s.dataset.id, r.left + r.width / 2, r.top + r.height * 0.6]; }).filter((s) => s[1] > wr.left + 20 && s[1] < wr.right - 20 && s[2] > wr.top + 20 && s[2] < wr.bottom - 20); });
    const vis0 = await onScreen();
    ok(vis0.length >= 1 && vis0.length <= 4, `${tag}: only ${vis0.length} of 8 animal spots in view at start (${vis0.map((v) => v[0])})`);
    const hidden = await D(() => __bvDebug.spots().filter((s) => document.querySelectorAll(".prop").length && [...document.querySelectorAll(".prop")].some((p) => Math.abs(parseFloat(p.style.left) - s.x) < 40 && parseFloat(p.style.top) > s.y && parseFloat(p.style.top) - s.y < 80)).map((s) => s.id));
    ok(hidden.length >= 3, `${tag}: animals hiding behind bushes/rocks: ${hidden.join(",")}`);

    // 1) first real tap/click on a visible track walks there and finds it
    await takeS();
    await press(vis0[0][1], vis0[0][2]);
    await sleep(700); await shot("4-walking");
    const firstOpen = await waitModal(12000);
    ok(firstOpen, `${tag}: first tap on track "${vis0[0][0]}" walks there and finds it`);
    ok(await D(() => { const h = document.querySelector("#pan-hint"); return !h || h.classList.contains("faded"); }), `${tag}: walk hint fades after the first walk`);
    { const t = await D(() => document.querySelector(".modal.found").innerText);
      ok(!/verse says|seven|by two|twos\b/i.test(t) && /You found|[a-z]\./i.test(t) && !/pair|14|168|\bclean\b|unclean|Genesis 7:3/i.test(t), `${tag}: v9.5 found card has a warm line, no "by sevens"/"by two", no pairs/counts/clean tags ("${t.replace(/\s+/g, " ").slice(0, 90)}")`); }
    let S = await takeS();
    const frames = new Set(S.filter((s) => s.m).map((s) => s.hf)), bframes = new Set(S.map((s) => s.bf));
    ok(frames.size >= 6, `${tag}: ${exp} shows ${frames.size} distinct walk frames`);
    ok(bframes.size >= 4, `${tag}: ${side} shows ${bframes.size} distinct follow frames`);
    await shot("5-found"); await closeModal();

    // 2) tap ground to walk (lower right), sidekick follows without overlapping
    const wr = await page.$eval("#world-wrap", (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
    const h0 = await D(() => __bvDebug.hero);
    await takeS();
    await press(wr[0] + wr[2] * 0.75, wr[1] + wr[3] * 0.8);
    await idle(); await closeModal();
    const h1 = await D(() => __bvDebug.hero);
    ok(Math.hypot(h1.x - h0.x, h1.y - h0.y) > 40, `${tag}: tap on ground walks (${h0.x.toFixed(0)},${h0.y.toFixed(0)}) -> (${h1.x.toFixed(0)},${h1.y.toFixed(0)})`);
    await sleep(900);
    S = await takeS();
    const birdy = side === "pip" || side === "penny";
    const minGap = Math.min(...S.slice(20).map((s) => Math.hypot(s.x - s.bx, s.y - s.by)));
    ok(minGap > (birdy ? 20 : 40), `${tag}: sidekick never overlaps (closest ${minGap.toFixed(0)} world px)`);
    const lastS = S[S.length - 1];
    ok(lastS && Math.hypot(lastS.x - lastS.bx, lastS.y - lastS.by) < 200, `${tag}: sidekick caught up and stopped near the explorer`);

    // 3) keyboard walking (desktop)
    if (!mob) {
      const k0 = await D(() => __bvDebug.hero.x);
      await page.keyboard.down("ArrowRight"); await sleep(700); await page.keyboard.up("ArrowRight");
      await page.keyboard.down("s"); await sleep(300); await page.keyboard.up("s");
      await sleep(200); await closeModal();
      const k1 = await D(() => __bvDebug.hero.x);
      ok(k1 > k0 + 30 || (await modalOpen()), `${tag}: arrow keys / WASD walk (${k0.toFixed(0)} -> ${k1.toFixed(0)})`);
    }

    // 4) obstacles: route around a rock, never stand inside one
    const rock = await D(() => { const p = [...document.querySelectorAll(".prop")].find((e) => e.src.includes("rock")); return { x: parseFloat(p.style.left), y: parseFloat(p.style.top) }; });
    ok(await D(`__bvDebug.blocked(${rock.x}, ${rock.y})`), `${tag}: rock at (${rock.x},${rock.y}) is solid`);
    await takeS();
    await D(`__bvDebug.walkTo(${rock.x}, ${rock.y})`); await idle(40000); await closeModal();
    // 5) cross the stream: must use the bridge, never wade
    const goTo = async (x, y) => { for (let k = 0; k < 6; k++) { await D(`__bvDebug.walkTo(${x}, ${y})`); await idle(40000); const fm = await modalOpen(); await closeModal(); const p = await D(() => __bvDebug.hero); if (!fm && Math.hypot(p.x - x, p.y - y) < 40) return true; } return false; };
    ok(await goTo(1300, 1000), `${tag}: walked to the west bank`);
    ok(await goTo(2050, 1000), `${tag}: walked to the east bank`);
    S = await takeS();
    const bad = S.filter((s) => s.bl).length;
    ok(bad === 0, `${tag}: explorer never stood in water or a prop (${S.length} frames sampled, ${bad} bad)`);
    const hx = await D(() => __bvDebug.hero.x);
    ok(hx > 1780, `${tag}: crossed the stream (x=${hx.toFixed(0)})`);
    const deck = await D(() => __bvDebug.world().bridge);
    const segD = (x, y) => { const [a, b] = deck.deck, dx = b[0] - a[0], dy = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };
    const wet = S.filter((s) => onBed(s.x, s.y) && segD(s.x, s.y) > deck.half + 10);
    const onDeck = S.filter((s) => onBed(s.x, s.y));
    ok(onDeck.length > 0 && wet.length === 0, `${tag}: crossed the painted river only on the bridge deck (${onDeck.length} frames over the riverbed, ${wet.length} in the water)`);


    // ---- Round 3 checks ----
    // R1b) keyboard into the river below the bridge must stop at the bank (no wading)
    if (!mob) {
      await D(() => __bvDebug.place(1440, 1000)); await sleep(200); await takeS();
      await page.keyboard.down("ArrowRight"); await sleep(2600); await page.keyboard.up("ArrowRight"); await sleep(150); await closeModal();
      S = await takeS();
      const wetK = S.filter((s) => onBed(s.x, s.y));
      ok(wetK.length === 0 && S.length > 20, `${tag}: arrow keys stop at the river bank (${wetK.length} wet frames, max x ${Math.max(...S.map((s) => s.x)).toFixed(0)})`);
    }
    if (process.env.TRACE) console.log("  dist before R1c", await D(() => __bvDebug.buddy.dist));
    // R1c) real tap/click on the far bank from the west side walks via the bridge
    await D(() => __bvDebug.place(1380, 1040)); await sleep(400); await takeS();
    { const pt = await D(() => { const c = __bvDebug.cam, r = document.querySelector("#world-wrap").getBoundingClientRect(); const wx = Math.min(2000, c.x + r.width / c.s - 30), wy = 1040; return [r.left + (wx - c.x) * c.s, r.top + (wy - c.y) * c.s, wx]; });
      await press(pt[0], pt[1]); await idle(40000); await closeModal();
      S = await takeS(); const end = await D(() => __bvDebug.hero);
      const wetT = S.filter((s) => onBed(s.x, s.y) && segD(s.x, s.y) > deck.half + 10);
      ok(wetT.length === 0 && (end.x > 1800 || pt[2] < 1800), `${tag}: tap across the river routes over the bridge (end x ${end.x.toFixed(0)}, ${wetT.length} wet frames)`); }
    if (process.env.TRACE) console.log("  dist before R2)", await D(() => __bvDebug.buddy.dist));
    // R2) no harsh zone seams in the ground art
    const seams = await D(async () => { const img = new Image(); img.src = document.querySelector(".world2 .ground").src; await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0); const d = g.getImageData(0, 400, img.width, 850).data; const W = img.width, col = new Float32Array(W * 3);
      for (let y = 0; y < 850; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; col[x * 3] += d[i]; col[x * 3 + 1] += d[i + 1]; col[x * 3 + 2] += d[i + 2]; }
      for (let i = 0; i < col.length; i++) col[i] /= 850;
      const mean = (a, b, ch) => { let s = 0; for (let x = a; x < b; x++) s += col[x * 3 + ch]; return s / (b - a); };
      return [648, 1296, 1944, 2592].map((sx) => { let j = 0; for (let x = sx - 40; x < sx + 80; x += 4) for (let ch = 0; ch < 3; ch++) j = Math.max(j, Math.abs(mean(x + 4, x + 12, ch) - mean(x - 12, x - 4, ch))); return Math.round(j * 10) / 10; }); });
    ok(seams.every((j) => j < 14), `${tag}: zone seams blend (largest colour step per seam: ${seams.join(", ")}; the old build had 19.6)`);
    if (process.env.TRACE) console.log("  dist before R3)", await D(() => __bvDebug.buddy.dist));
    // R3) depth sorting: behind a tree trunk = hidden by it; in front = drawn over it
    const trees = await D(() => __bvDebug.world().props.filter((p) => p.t === "olive" || p.t === "palm").slice(0, 6));
    let sortBad = [];
    for (const p of trees) {
      for (const [dy, want] of [[-22, "prop"], [26, "hero"]]) {
        const y = p.y + dy * (0.42 + 0.66 * Math.max(0, Math.min(1, (p.y - 340) / 910)));
        const okPlace = await D(`(() => { if (__bvDebug.blocked(${p.x}, ${y})) return false; __bvDebug.place(${p.x}, ${y}); return true; })()`);
        if (!okPlace) continue;
        await sleep(450);
        const top = await D(`(() => { const c = __bvDebug.cam, r = document.querySelector("#world-wrap").getBoundingClientRect(); const d = __bvDebug.depth(${p.y}); const wx = ${p.x}, wy = ${p.y} - 0.1 * ${p.h} * d; const sx = r.left + (wx - c.x) * c.s, sy = r.top + (wy - c.y) * c.s; if (sx < r.left || sx > r.right || sy < r.top || sy > r.bottom) return "off"; const inR = (e) => { const b = e.getBoundingClientRect(); return sx >= b.left && sx <= b.right && sy >= b.top && sy <= b.bottom; }; const H = document.querySelector("#hero"); const P = [...document.querySelectorAll(".world2 .prop")].find((e) => Math.abs(parseFloat(e.style.left) - wx) < 2 && Math.abs(parseFloat(e.style.top) - ${p.y}) < 2); if (!P || !inR(H) || !inR(P)) return "none"; return (+H.style.zIndex > +P.style.zIndex) ? "hero" : "prop"; })()`);
        if (top !== "off" && top !== want) sortBad.push(`${p.t}@${p.x},${p.y} ${dy < 0 ? "behind" : "front"}=${top}`);
      }
    }
    ok(sortBad.length === 0, `${tag}: explorer sorts behind/in front of ${trees.length} trees by foot position ${sortBad.join(" ")}`);
    if (process.env.TRACE) console.log("  dist before R4)", await D(() => __bvDebug.buddy.dist));
    // R4) no selection highlight or opaque sprite backgrounds (the blue box)
    const sel = await D(() => { const imgs = [...document.querySelectorAll(".world2 img, .world2 .sprite")]; return imgs.filter((e) => getComputedStyle(e).userSelect !== "none").length; });
    { const r = await page.$eval("#world-wrap", (e) => { const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
      if (!mob) { await page.mouse.click(r[0], r[1], { clickCount: 2 }); await page.mouse.click(r[0], r[1], { clickCount: 3 }); }
      const selected = await D(() => String(window.getSelection()));
      await D(() => __bvDebug.place(__bvDebug.hero.x, __bvDebug.hero.y));
      ok(sel === 0 && selected === "", `${tag}: world can't be text/image-selected by double-click (${sel} selectable, selection "${selected}")`); }
    const opaque = await D(async () => { const urls = [...new Set([...document.querySelectorAll(".sprite")].map((e) => getComputedStyle(e).backgroundImage.slice(5, -2)))].concat([...document.querySelectorAll(".animal-at img")].map((i) => i.src)); const bad = [];
      for (const u of urls) { const img = new Image(); img.src = u; await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0); const n = Math.max(1, Math.round(img.width / img.height * 2.2)); const pts = [[1, 1], [img.width - 2, 1], [1, img.height - 2], [img.width - 2, img.height - 2]]; for (const [x, y] of pts) if (g.getImageData(x, y, 1, 1).data[3] > 10) bad.push(u.split("/").pop()); }
      return bad; });
    ok(opaque.length === 0, `${tag}: sprite sheets and animal art have transparent backgrounds ${opaque.join(",")}`);
    if (process.env.TRACE) console.log("  dist before R5)", await D(() => __bvDebug.buddy.dist));
    // R5) sidekick: faces its travel direction, legs animate whenever it moves, catches up with a faster gait
    await D(() => __bvDebug.place(700, 1000)); await sleep(500); await takeS();
    await D(() => __bvDebug.walkTo(1150, 1060)); await idle(30000); await closeModal(); await sleep(1200);
    await D(() => __bvDebug.walkTo(560, 980)); await idle(30000); await closeModal(); await sleep(1500);
    S = await takeS();
    if (process.env.TRACE) console.log("  trace", JSON.stringify(S.filter((_, k) => k % 15 === 0).map((s) => [Math.round(s.t), Math.round(s.bx), Math.round(s.by), s.bm, s.bg, s.bst])));
    let wrongFace = 0, movingFrames = 0, glide = 0, maxB = 0;
    for (let i = 3; i < S.length; i++) {
      const vx = S[i].bx - S[i - 3].bx, vy = S[i].by - S[i - 3].by, v = Math.hypot(vx, vy);
      if (v > 1.5) { movingFrames++; if (Math.abs(vx) > 0.5 * v && Math.sign(vx) !== S[i].bface) wrongFace++; }
    }
    for (let i = 0, j = 0; i < S.length; i++) { while (S[i].t - S[j].t > 350) j++; const dist = Math.hypot(S[i].bx - S[j].bx, S[i].by - S[j].by); if (dist > 18 && !birdy) { const fr = new Set(S.slice(j, i + 1).map((s) => s.bf)); if (fr.size < 2) { glide++; if (glide <= 2) console.log("  glide window", JSON.stringify(S.slice(j, i + 1).filter((_, k) => k % 6 === 0).map((s) => [Math.round(s.t), Math.round(s.bx), Math.round(s.by), s.bf]))); } } }
    ok(movingFrames > 30 && wrongFace === 0, `${tag}: ${side} always faces the way it moves (${movingFrames} moving frames, ${wrongFace} backwards)`);
    ok(glide === 0, `${tag}: ${side}'s legs/wings animate whenever it moves (${glide} gliding windows; engine bound to live sprites: ${await D(() => __bvDebug.live)})`);
    await sleep(100);
    const loops = await D(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(__bvDebug.loops)))));
    ok(loops === 1, `${tag}: one animation loop after finding animals (${loops}); a second loop froze the sidekick's legs`);
    // catch-up: sidekick left far behind trots faster, legs still cycling
    await D(() => { __bvDebug.place(1000, 1000); __bvDebug.placeBuddy(680, 1000); }); await takeS(); await sleep(1600);
    S = await takeS();
    for (let i = 3; i < S.length; i++) maxB = Math.max(maxB, Math.hypot(S[i].bx - S[i - 3].bx, S[i].by - S[i - 3].by) / Math.max(1, S[i].t - S[i - 3].t) * 1000);
    const cuFrames = new Set(S.map((s) => s.bf)).size;
    ok(maxB > 300 && cuFrames >= 6, `${tag}: ${side} catches up with a faster gait (top speed ${maxB.toFixed(0)} px/s vs walk ~250, ${cuFrames} frames)`);
    // R6) depth scaling: far (top) vs near (bottom)
    await D(() => __bvDebug.place(600, 400)); await sleep(500);
    const hFar = await D(() => document.querySelector("#hero").getBoundingClientRect().height);
    await D(() => __bvDebug.place(600, 1230)); await sleep(500);
    const hNear = await D(() => document.querySelector("#hero").getBoundingClientRect().height);
    ok(hNear / hFar > 2, `${tag}: depth scaling, explorer is ${(hNear / hFar).toFixed(2)}x taller near the front than at the back (${hFar.toFixed(0)} vs ${hNear.toFixed(0)} px)`);
    await shot("6b-depth-front");
    // R7) build tag in the pause menu matches the server's version.json
    await act("pause"); await sleep(250);
    const tagText = await D(() => (document.querySelector("#build-tag") || {}).textContent || "");
    const ver = await D(async () => (await (await fetch("version.json", { cache: "no-store" })).json()).build);
    const bid = await D(() => __bvDebug.build);
    ok(/Build v\d+/.test(tagText) && String(ver) === String(bid), `${tag}: pause menu shows "${tagText}", page build ${bid} = server build ${ver}`);
    await shot("6c-pause-build"); await page.keyboard.press("Escape"); await sleep(200);
    ok(await D(() => __bvDebug.modal) === null, `${tag}: Escape closes the pause box`);

    // ---- v7: multi-joint rigs, directional views, secondary motion ----
    // V1) every sheet has 3 views (side/front/back) x (12 walk + 5 idle sway) frames, and the image matches
    const sheet = await D(async () => {
      const R = __bvDebug.rigs(); const out = {};
      for (const who of ["hero", "buddy"]) {
        const r0 = R[who];
        if (r0.v10) {   // v10: one sheet per view (side, front, back, 3/4 front, 3/4 back)
          const rows = []; let okAll = true;
          for (const v of r0.kind === "biped" ? ["side", "front", "back", "qfront", "qback"] : ["side", "front", "back"]) {
            const vm = r0.views[v]; if (!vm) { okAll = false; continue; }
            const img = new Image(); img.src = `assets/walk/${vm.file}?v=${__bvDebug.build}`; await img.decode();
            const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; const g = c.getContext("2d"); g.drawImage(img, 0, 0);
            const cell = (col, half) => { const d = g.getImageData(col * vm.w, half ? r0.h / 2 : 0, vm.w, half ? r0.h / 2 : r0.h).data; let h = 0; for (let i = 3; i < d.length; i += 4 * 7) h = (h * 31 + (d[i] >> 4) + (d[i - 3] >> 5)) >>> 0; return h; };
            const walk = new Set(), legs = new Set(), idle = new Set(); let filled = 0;
            for (let col = 0; col < r0.walkN; col++) { walk.add(cell(col)); legs.add(cell(col, true)); }
            for (let col = r0.walkN; col < r0.walkN + r0.idleN; col++) idle.add(cell(col));
            const d = g.getImageData(0, 0, vm.w, r0.h).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 20) filled++;
            if (img.naturalWidth !== vm.cols * vm.w || img.naturalHeight !== r0.h || vm.cols < r0.walkN + r0.idleN) okAll = false;
            rows.push({ walk: walk.size, legs: legs.size, idle: idle.size, fill: filled / (vm.w * r0.h) });
          }
          out[who] = { id: r0.id, kind: r0.kind, v10: true, rows: rows.length, walkN: r0.walkN, idleN: r0.idleN, ok: okAll, perRow: rows };
          continue;
        }
        const r = r0; const img = new Image(); img.src = `assets/walk/${r.file}?v=${__bvDebug.build}`; await img.decode();
        const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; const g = c.getContext("2d"); g.drawImage(img, 0, 0);
        const cell = (row, col, half) => { const d = g.getImageData(col * r.w, row * r.h + (half ? r.h / 2 : 0), r.w, half ? r.h / 2 : r.h).data; let h = 0; for (let i = 3; i < d.length; i += 4 * 7) h = (h * 31 + (d[i] >> 4) + (d[i - 3] >> 5)) >>> 0; return h; };
        const rows = [];
        for (let row = 0; row < r.rows; row++) {
          const walk = new Set(), legs = new Set(), idle = new Set(); let filled = 0;
          for (let col = 0; col < r.walkN; col++) { walk.add(cell(row, col)); legs.add(cell(row, col, true)); }
          for (let col = r.walkN; col < r.cols; col++) idle.add(cell(row, col));
          const d = g.getImageData(0, row * r.h, r.w, r.h).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 20) filled++;
          rows.push({ walk: walk.size, legs: legs.size, idle: idle.size, fill: filled / (r.w * r.h) });
        }
        out[who] = { id: r.id, kind: r.kind, rows: r.rows, cols: r.cols, walkN: r.walkN, idleN: r.idleN, ok: img.naturalWidth === r.cols * r.w && img.naturalHeight === r.rows * r.h, perRow: rows };
      }
      return out;
    });
    for (const who of ["hero", "buddy"]) {
      const sh = sheet[who];
      if (sh.v10) ok(sh.rows === (sh.kind === "biped" ? 5 : 3) && sh.walkN === (sh.kind === "bird" ? 12 : 16) && sh.idleN === 6 && sh.ok, `${tag}: ${sh.id} v10 bone sheets: ${sh.rows} views x ${sh.walkN} walk + ${sh.idleN} idle frames, image sizes match`);
      else ok(sh.rows === 3 && sh.cols === 17 && sh.walkN === 12 && sh.idleN === 5 && sh.ok, `${tag}: ${sh.id} sheet has side/front/back rows x 12 walk + 5 idle frames, image size matches`);
      ok(sh.perRow.every((r) => r.walk >= 11 && r.fill > 0.08), `${tag}: ${sh.id} every view row has 12 distinct walk frames and real art (${sh.perRow.map((r) => r.walk + "/" + (r.fill * 100).toFixed(0) + "%").join(", ")})`);
      ok(sh.kind === "bird" || sh.perRow.every((r) => r.legs >= 6), `${tag}: ${sh.id} legs (lower half) move in every view (${sh.perRow.map((r) => r.legs).join(", ")} distinct)`);
      ok(sh.perRow.every((r) => r.idle >= 3), `${tag}: ${sh.id} idle sway poses differ (hair/hem/ears/tail) (${sh.perRow.map((r) => r.idle).join(", ")})`);
    }
    // V2) view follows walking direction: down = front, up = back, sideways = side; no flicker
    const lane = await D(() => { for (let x = 500; x < 3200; x += 20) { let clear = true; for (let y = 560; y <= 1180; y += 8) if (__bvDebug.blocked(x, y) || __bvDebug.blocked(x + 40, y) || __bvDebug.blocked(x - 40, y)) { clear = false; break; } if (clear) return x; } return null; });
    ok(lane !== null, `${tag}: found a clear north-south lane at x=${lane}`);
    const poseLog = async (key, ms) => { await D(() => { window.__P = []; window.__Pon = true; const f = () => { if (!window.__Pon) return; const p = __bvDebug.pose; window.__P.push([p.hero.view, p.hero.row, p.buddy.view, p.buddy.row, p.hero.col, p.buddy.col]); requestAnimationFrame(f); }; f(); });
      if (key) { await page.keyboard.down(key); await sleep(ms); await page.keyboard.up(key); } else await sleep(ms);
      return D(() => { window.__Pon = false; return window.__P; }); };
    const runs = (arr) => arr.reduce((n, v, i) => n + (i && v !== arr[i - 1] ? 1 : 0), 0);
    await D(`__bvDebug.place(${lane}, 600)`); await sleep(400);
    let P = await poseLog("ArrowDown", 1800);
    const downEnd = P.slice(-10);
    ok(downEnd.every((p) => p[0] === "front" && p[1] === 1), `${tag}: walking down the screen shows the FRONT view (row 1)`);
    ok(runs(P.map((p) => p[0])) <= 1, `${tag}: no flicker walking down (${runs(P.map((p) => p[0]))} view change)`);
    ok(P.slice(-6).some((p) => p[2] === "front"), `${tag}: ${side} also turns to face the camera when following down (${P[P.length - 1][2]})`);
    await shot("v7-front");
    P = await poseLog("ArrowUp", 1800);
    ok(P.slice(-10).every((p) => p[0] === "back" && p[1] === 2), `${tag}: walking up the screen shows the BACK view (row 2)`);
    ok(runs(P.map((p) => p[0])) <= 1, `${tag}: no flicker walking up (${runs(P.map((p) => p[0]))} view change)`);
    await shot("v7-back");
    P = await poseLog("ArrowRight", 900);
    ok(P.slice(-10).every((p) => p[0] === "side" && p[1] === 0), `${tag}: walking sideways shows the SIDE view (row 0)`);
    // diagonal (down-right, ~45deg) must hold one view, not flip-flop
    await D(`__bvDebug.place(${lane}, 640)`); await sleep(300);
    await page.keyboard.down("ArrowRight"); P = await poseLog("ArrowDown", 1400); await page.keyboard.up("ArrowRight");
    ok(runs(P.map((p) => p[0])) <= 1, `${tag}: diagonal walk keeps a steady view (${runs(P.map((p) => p[0]))} changes, ends "${P[P.length - 1][0]}")`);
    // V3) secondary motion: after stopping, hair/hem/tail swing through the idle sway poses, then settle to neutral; breathing while idle
    await D(`__bvDebug.place(${lane}, 900)`); await sleep(300);
    await page.keyboard.down("ArrowRight"); await sleep(800); await page.keyboard.up("ArrowRight");
    P = await poseLog(null, 2600);
    const idleCols = new Set(P.map((p) => p[4]));
    const last = await D(() => __bvDebug.pose.hero);
    const hr = await D(() => __bvDebug.rigs().hero);
    if (hr.v10) {   // v10: the idle is a baked breathing/sway loop (hair, hem) instead of CSS scaling
      const idleOnly = P.slice(Math.floor(P.length / 4)).map((p) => p[4]);
      ok(new Set(idleOnly).size >= 3 && idleOnly.every((c) => c >= hr.walkN && c < hr.walkN + hr.idleN), `${tag}: after stopping, the explorer stands in the baked idle loop (${new Set(idleOnly).size} poses, cols ${[...new Set(idleOnly)].sort((a, b) => a - b)})`);
      const br = new Set(); for (let i = 0; i < 8; i++) { br.add(await D(() => __bvDebug.pose.hero.col)); await sleep(250); }
      ok(br.size >= 3, `${tag}: gentle idle breathing in the art (${br.size} distinct idle frames)`);
    } else {
    ok(idleCols.size >= 3 && last.col === 14 && last.sw === 0, `${tag}: after stopping the sway rings down through ${idleCols.size} poses and settles to neutral (col ${last.col})`);
    const br = new Set(); for (let i = 0; i < 8; i++) { br.add(await D(() => document.querySelector("#hero").style.transform)); await sleep(150); }
    ok(br.size >= 3, `${tag}: gentle idle breathing (${br.size} distinct scales)`); }
    // V4) reduce motion: no sway ring-down and no breathing
    await D(() => __bvDebug.setReduced(true));
    await page.keyboard.down("ArrowLeft"); await sleep(700); await page.keyboard.up("ArrowLeft");
    P = await poseLog(null, 600);
    const rmCols = new Set(P.slice(3).map((p) => p[4]));
    const rmT = await D(() => document.querySelector("#hero").style.transform);
    ok(rmCols.size === 1 && [...rmCols][0] === (hr.v10 ? hr.walkN : 14) && /, 1(\.0+)?\)/.test(rmT), `${tag}: reduce motion settles at once (${[...rmCols]}) with no breathing (${rmT})`);
    await D(() => __bvDebug.setReduced(false));
    await D(() => __bvDebug.place(1300, 1000)); await sleep(300);

    // 6) Hint names a zone, lights the trail and shows the compass
    await act("hint"); await sleep(400);
    const cap = await D(() => document.querySelector(".caption p").textContent);
    ok(/spotted tracks in/.test(cap), `${tag}: hint caption: "${cap}"`);
    const comp = await D(() => !document.querySelector("#compass").classList.contains("hidden"));
    ok(comp || /close by/.test(cap), `${tag}: compass arrow shows after Hint (or tracks are close by)`);
    await shot("6-hint-compass");

    // 7) mini-map tap walks toward that place
    const mmState = await D(() => ({ cls: document.querySelector("#minimap").className, pe: getComputedStyle(document.querySelector("#minimap")).pointerEvents }));
    const m0 = await D(() => __bvDebug.hero.x);
    const mm = await page.$eval("#minimap", (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
    await press(mm[0] + mm[2] * 0.85, mm[1] + mm[3] * 0.75);
    await sleep(1200);
    const m1 = await D(() => __bvDebug.hero.x);
    // v9: standing still, the view leans toward the line; if tracks then sit under the map it steps aside (v8 design) and the tap walks on the field
    const dodged = /dodge/.test(mmState.cls), pe = mmState.pe;
    ok(dodged ? (pe === "none" && Math.abs(m1 - m0) > 15) : (m1 > m0 + 40 || (await modalOpen())), `${tag}: mini-map tap walks there${dodged ? " (map had stepped aside for tracks; the tap walked on the field)" : ""} (${m0.toFixed(0)} -> ${m1.toFixed(0)})`);
    if (process.env.QUICK) { await page.close(); continue; }
    await idle(40000); await closeModal();

    // ---- v7.2 ----
    // W1) every sheet: each cell is ONE connected figure (no floating arm/leg) with a transparent gutter at its edges
    const sheetIds = tag === "aaron" ? null : [exp, side];
    const limb = await D(`(async () => {
      const { RIGS } = await import("./js/data.js?v=" + __bvDebug.build);
      const out = [];
      for (const [id, r] of Object.entries(RIGS)) {
        if (${JSON.stringify(sheetIds)} && !${JSON.stringify(sheetIds)}.includes(id)) continue;
        const img = new Image(); img.src = "assets/walk/" + r.file + "?v=" + __bvDebug.build; await img.decode();
        const W = img.naturalWidth / r.cols, H = img.naturalHeight / r.rows, cv = document.createElement("canvas"); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
        const g = cv.getContext("2d"); g.drawImage(img, 0, 0); const A = g.getImageData(0, 0, cv.width, cv.height).data;
        let edge = 0, loose = [], worst = 0;
        for (let rr = 0; rr < r.rows; rr++) for (let c = 0; c < r.cols; c++) {
          const x0 = Math.round(c * W), y0 = Math.round(rr * H), w = Math.round(W), h = Math.round(H);
          const S = 2, gw = Math.ceil(w / S), gh = Math.ceil(h / S), m = new Uint8Array(gw * gh);
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = A[((y0 + y) * cv.width + x0 + x) * 4 + 3]; if (a > 60) m[(y / S | 0) * gw + (x / S | 0)] = 1; if (a > 10 && (x < 2 || x >= w - 2)) edge++; }
          const lab = new Int32Array(gw * gh), sizes = []; let n = 0;
          for (let i = 0; i < m.length; i++) if (m[i] && !lab[i]) { n++; let q = [i], sz = 0; lab[i] = n; while (q.length) { const j = q.pop(); sz++; const jx = j % gw, jy = j / gw | 0; for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]) { const kx = jx + dx, ky = jy + dy; if (kx < 0 || ky < 0 || kx >= gw || ky >= gh) continue; const k = ky * gw + kx; if (m[k] && !lab[k]) { lab[k] = n; q.push(k); } } } sizes.push(sz); }
          sizes.sort((a, b) => b - a); const tot = sizes.reduce((a, b) => a + b, 0); const frac = tot ? (tot - sizes[0]) / tot : 0;
          worst = Math.max(worst, frac);
          if (sizes[1] && sizes[1] / tot > 0.004) loose.push(r.views[rr] + c + ":" + (sizes[1] / tot * 100).toFixed(1) + "%");
        }
        out.push({ id, edge, loose, worst });
      }
      return out;
    })()`);
    for (const L of limb) ok(L.loose.length === 0 && L.edge === 0, `${tag}: ${L.id} limbs attached in every view and frame (${L.loose.length ? "loose pieces " + L.loose.slice(0, 6).join(" ") : "1 connected figure per cell"}; ${L.edge} edge pixels)`);
    // W2) sidekick on a real route (west meadow -> over the bridge -> down and up past the ox): faces its travel, never on water, no skating
    const birdK = (await D(() => __bvDebug.rigs().buddy.kind)) === "bird";
    await D(() => { window.__R = []; window.__Ron = true; const f = () => { if (!window.__Ron) return; const d = __bvDebug, b = d.buddy, B = document.querySelector("#buddy"); window.__R.push({ x: b.x, y: b.y, face: b.face, view: b.view, col: d.pose.buddy.col, m: b.moving, alt: b.alt, ph: b.ph, dp: d.depth(b.y), wet: d.blocked(b.x, b.y), tr: B.style.transform, hx: d.hero.x, hy: d.hero.y, hv: d.hero.view, hz: +document.querySelector("#hero").style.zIndex, bz: +B.style.zIndex, t: performance.now(), sx: document.querySelector("#hero").getBoundingClientRect().left }); requestAnimationFrame(f); }; f(); });
    await D(() => __bvDebug.place(1300, 1000)); await sleep(500);
    for (const [x, y] of [[1460, 700], [2050, 760], [2050, 1000], [1300, 1000], [1440, 690], [1900, 760], [1420, 700], [700, 700], [520, 1100], [520, 640], [300, 980]]) { await D(`__bvDebug.walkTo(${x}, ${y})`); await idle(40000); await closeModal(); }
    let R = await D(() => { window.__Ron = false; return window.__R; });
    let back = 0, wetB = 0, moveF = 0, run = 0, moon = 0;
    for (let i = 1; i < R.length; i++) { const a = R[i - 1], b = R[i], dx = b.x - a.x; if (b.m && b.view === "side" && Math.abs(dx) > 0.6 && Math.abs(dx) > Math.abs(b.y - a.y)) { moveF++; if (Math.sign(dx) !== b.face) { back++; run++; if (run === 3) moon++; } else run = 0; } if (!birdK && b.wet) wetB++; }
    ok(moveF > 30 && moon === 0 && back <= Math.max(2, moveF * 0.005), `${tag}: ${side} faces the way it travels over the whole route (${moveF} sideways frames, ${back} single-frame lags at a turn, ${moon} moonwalks of 3+ frames)`);
    ok(wetB === 0, `${tag}: ${side} never steps on water or a prop while following over the bridge (${wetB} of ${R.length} frames)`);
    // skating: legs advance with distance walked at the local depth; compare the frames shown with the distance covered
    { const rg = await D(() => __bvDebug.rigs().buddy); let ex = 0, got = 0;
      if (rg.kind !== "bird") for (let i = 1; i < R.length; i++) { const a = R[i - 1], b = R[i]; if (!a.m || !b.m || a.col >= rg.walkN || b.col >= rg.walkN) continue; const d = Math.hypot(b.x - a.x, b.y - a.y), cyc = rg.v10 ? (b.view === "side" ? rg.stride : rg.strideV) * rg.hw * b.dp : (rg.kind === "biped" ? 0.8 : 0.62) * rg.hw * b.dp * (b.view === "side" ? 1 : 0.8); ex += d / cyc * rg.walkN; let dc = ((b.col - a.col) % rg.walkN + rg.walkN) % rg.walkN; if (dc > rg.walkN / 2) dc -= rg.walkN; got += dc; }
      ok(rg.kind === "bird" || (ex > 20 && Math.abs(got / ex - 1) < 0.15), `${tag}: ${side}'s feet keep pace with the ground, no skating (${got} frames shown for ${ex.toFixed(0)} expected)`); }
    // sidekick steps out to the side when she walks straight down/up (not hidden behind her)
    { const vert = R.filter((s) => s.m && (s.hv === "front" || s.hv === "back")); const lat = vert.slice(Math.floor(vert.length / 3)).map((s) => Math.abs(s.x - s.hx));
      ok(birdK || (vert.length > 20 && lat.reduce((a, b) => a + b, 0) / Math.max(1, lat.length) > 18), `${tag}: ${side} walks beside, not straight behind, when going up/down (avg sideways ${(lat.reduce((a, b) => a + b, 0) / Math.max(1, lat.length)).toFixed(0)} px over ${vert.length} frames)`); }
    // smooth: the explorer's on-screen speed per frame while walking straight has no hitches
    { await D(() => __bvDebug.place(700, 1000)); await sleep(1200);
      await D(() => { window.__R = []; window.__Ron = true; const f = () => { if (!window.__Ron) return; const H = document.querySelector("#hero"); window.__R.push({ t: performance.now(), x: parseFloat(H.style.left) + parseFloat(H.style.width) / 2 });   /* sprite centre: v10 views have their own cell widths */ /* drawn, interpolated */ requestAnimationFrame(f); }; f(); });
      await D(() => __bvDebug.walkTo(1250, 1000)); await sleep(1800); R = await D(() => { window.__Ron = false; return window.__R; });
      const v = []; for (let i = 6; i < R.length; i++) { const dt = R[i].t - R[i - 1].t; if (dt > 0) v.push((R[i].x - R[i - 1].x) / dt); }
      const back2 = v.filter((q) => q < -0.001).length, mean = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length);
      ok(back2 === 0 && sd / mean < 0.35, `${tag}: smooth walking, no stutter (speed variation ${(sd / mean * 100).toFixed(0)}% over ${v.length} frames, ${back2} backward steps)`);
      await idle(20000); await closeModal(); }
    // squash-turn on a direction change
    { await D(() => __bvDebug.place(700, 1000)); await sleep(300);
      await D(() => __bvDebug.walkTo(900, 1000)); await sleep(700);
      await D(() => { window.__R = []; window.__Ron = true; const f = () => { if (!window.__Ron) return; window.__R.push({ tr: document.querySelector("#hero").style.transform, v: ["side", "front", "back", "qfront", "qback"][__bvDebug.pose.hero.row] }); requestAnimationFrame(f); }; f(); });
      await D(() => __bvDebug.walkTo(600, 1000)); await sleep(600); R = await D(() => { window.__Ron = false; return window.__R; });
      if (hr.v10) ok(R.some((t) => /q/.test(t.v)), `${tag}: turning around passes through a 3/4 view (${[...new Set(R.map((t) => t.v))].join(", ")})`);
      else { const sx = R.map((t) => Math.abs(parseFloat(/scale\(([-\d.]+)/.exec(t.tr)[1])));
      ok(Math.min(...sx) < 0.9 && Math.min(...sx) > 0.7, `${tag}: turning around plays a quick squash-turn (narrowest ${Math.min(...sx).toFixed(2)})`); }
      await idle(20000); await closeModal(); }
    // minimap viewport box has the camera's aspect; hint and caption are styled pills
    { const mm = await D(() => { const v = document.querySelector("#mm-view").getBoundingClientRect(), w = document.querySelector("#world-wrap").getBoundingClientRect(); return { v: v.width / v.height, w: w.width / w.height }; });
      ok(Math.abs(mm.v / mm.w - 1) < 0.08, `${tag}: minimap view box matches the camera (${mm.v.toFixed(2)} vs ${mm.w.toFixed(2)})`);
      const st = await D(() => { const q = (s) => { const e = document.querySelector(s); if (!e) return null; const c = getComputedStyle(e); return { pad: parseFloat(c.paddingLeft), rad: parseFloat(c.borderTopLeftRadius), fs: parseFloat(c.fontSize), bg: c.backgroundColor }; }; return { hint: q("#pan-hint"), cap: q(".caption p") }; });
      ok(!st.hint || (st.hint.pad >= 10 && st.hint.rad >= 12 && st.hint.fs >= 14), `${tag}: walk hint is a clear pill (${JSON.stringify(st.hint)})`);
      ok(st.cap && st.cap.pad >= 10 && st.cap.rad >= 10, `${tag}: caption sits in a padded pill (${JSON.stringify(st.cap)})`); }

    // 8) find the rest by tapping each track's button (keyboard / tap fallback walks there)
    for (let n = 0; n < 12; n++) {
      const left = await D(() => [...document.querySelectorAll(".spot-btn")].map((s) => s.dataset.id));
      if (!left.length) break;
      const id = left[0];
      await page.$eval(`.spot-btn[data-id="${id}"]`, (e) => e.click());
      if (id === "sheep" || id === "lion") { await sleep(1500); }
      const got = await waitModal(40000);
      ok(got, `${tag}: walked to and found "${id}"`);
      if (id === "dove" || id === "sheep") await shot(`7-found-${id}`);
      await closeModal();
      if (id === "lion" || n === 3) { await sleep(600); await shot(`8-trail-${n}`); }
    }
    S = await takeS();
    ok(S.filter((s) => s.bl).length === 0, `${tag}: still never stood in water or a prop`);
    const found = await D(() => JSON.parse(localStorage.getItem(Object.keys(localStorage)[0])).found.length);
    ok(found === 8, `${tag}: all 8 kinds found (${found})`);
    // W3) depth sort: every prop, found animal, explorer and sidekick stacks by its foot position
    { await D(() => __bvDebug.place(900, 900)); await sleep(500); await D(() => __bvDebug.walkTo(1250, 900)); await idle(20000); await sleep(2500);   // v9: the line stands still behind her
      const Z = await D(() => { const c = __bvDebug.cam, r = document.querySelector("#world-wrap").getBoundingClientRect(); const toW = (sy) => c.y + (sy - r.top) / c.s;
        const items = [];
        for (const e of document.querySelectorAll(".world2 .prop:not(.bridge)")) items.push({ k: "prop " + e.dataset.t, foot: parseFloat(e.style.top), z: +e.style.zIndex });
        const PW = __bvDebug.parade;
        for (const e of document.querySelectorAll(".animal-at")) { const im = e.querySelector("img"); let foot;
          if (im) { const r2 = im.getBoundingClientRect(); foot = toW(r2.bottom - r2.height * 21 / 560); }
          else { const m = PW.find((q) => q.id === e.dataset.id && q.mate === (e.dataset.mate === "1")); foot = m ? m.y : NaN; }   // v9.1 walk rigs stand on their own y
          items.push({ k: "animal " + e.dataset.id + (e.dataset.mate ? "*" : ""), foot, z: +e.style.zIndex }); }
        items.push({ k: "hero", foot: __bvDebug.hero.y, z: +document.querySelector("#hero").style.zIndex });
        if (__bvDebug.rigs().buddy.kind !== "bird") items.push({ k: "buddy", foot: __bvDebug.buddy.y, z: +document.querySelector("#buddy").style.zIndex });
        return items; });
      const badZ = []; for (const a of Z) for (const b of Z) if (a !== b && a.foot < b.foot - 4 && a.z > b.z) badZ.push(`${a.k}@${a.foot.toFixed(0)} over ${b.k}@${b.foot.toFixed(0)}`);
      const off = Z.filter((a) => a.k.startsWith("animal") && Math.abs(a.foot - a.z) > 4).map((a) => `${a.k} feet ${a.foot.toFixed(0)} z ${a.z}`);
      ok(badZ.length === 0 && off.length === 0, `${tag}: depth sort by foot y for ${Z.length} things (${badZ.slice(0, 4).join("; ")}${off.join("; ")})`);
      // explorer right in front of / behind the ox
      const ox = Z.find((a) => a.k === "animal ox"); const res = [];
      for (const [dy, want] of [[30, "hero"], [-30, "ox"]]) { const y = ox.foot + dy; if (await D(`__bvDebug.blocked(430, ${y})`)) continue; await D(`__bvDebug.place(430, ${y})`); await sleep(300); const hz = await D(() => +document.querySelector("#hero").style.zIndex); res.push((hz > ox.z ? "hero" : "ox") === want); }
      ok(res.length > 0 && res.every(Boolean), `${tag}: explorer drawn in front of the ox when nearer, behind it when farther (${res.length} checks)`); }
    await sleep(1500);
    // W4) found animals: real-life sizes next to the explorer; the dove and raven are small, the raven is not hidden by a tree
    { const A2 = await D(() => { const c = __bvDebug.cam, PW = __bvDebug.parade; return [...document.querySelectorAll(".animal-at")].map((e) => { const im = e.querySelector("img"), r = (im || e).getBoundingClientRect(); const y = +e.style.zIndex;
        const m = PW.find((q) => q.id === e.dataset.id && q.mate === (e.dataset.mate === "1")); const vis = im ? r.height * (1 - 42 / 560) : r.height * m.frac;   // walk rig: idle pose height share of its cell
        return { id: e.dataset.id, mate: e.dataset.mate === "1", rel: vis / (235 * __bvDebug.depth(y) * c.s), rect: [r.left, r.top, r.right, r.bottom], z: y }; }); });
      const want = { dove: [0.25, 0.45], raven: [0.28, 0.48], sheep: [0.45, 0.75], goat: [0.45, 0.75], lion: [0.55, 0.9], hart: [0.7, 1.0], ox: [0.8, 1.15], camel: [0.9, 1.25] };
      const badS = A2.filter((a) => a.rel < want[a.id][0] || a.rel > want[a.id][1]).map((a) => a.id + " " + a.rel.toFixed(2));
      const lead = A2.filter((a) => !a.mate), mates = A2.filter((a) => a.mate);
      const badS2 = lead.filter((a) => a.rel < want[a.id][0] || a.rel > want[a.id][1]).map((a) => a.id + " " + a.rel.toFixed(2));
      ok(lead.length === 8 && badS2.length === 0, `${tag}: found animals sized to the explorer (${lead.map((a) => a.id + " " + a.rel.toFixed(2)).join(", ")})`);
      const badM = mates.filter((m) => { const l = lead.find((a) => a.id === m.id); return !l || Math.abs(m.rel / l.rel - 0.92) > 0.06; }).map((m) => m.id);
      ok(mates.length === 8 && badM.length === 0, `${tag}: every animal has its mate beside it, a little smaller (${mates.length} mates${badM.length ? ", off: " + badM.join(",") : ""})`);
      const rv = A2.find((a) => a.id === "raven" && !a.mate);
      const cover = await D(`(() => { const rv = ${JSON.stringify(rv)}; let worst = 0; for (const e of document.querySelectorAll(".world2 .prop:not(.see-through)")) { if (+e.style.zIndex <= rv.z) continue; const b = e.getBoundingClientRect(); const ix = Math.max(0, Math.min(b.right, rv.rect[2]) - Math.max(b.left, rv.rect[0])), iy = Math.max(0, Math.min(b.bottom, rv.rect[3]) - Math.max(b.top, rv.rect[1])); worst = Math.max(worst, ix * iy / ((rv.rect[2] - rv.rect[0]) * (rv.rect[3] - rv.rect[1]))); } return worst; })()`);
      ok(cover < 0.25, `${tag}: the found raven is in plain sight: no solid tree in front of it (${(cover * 100).toFixed(0)}% covered; trees in front turn see-through)`); }

    // ---- v9: after all eight, the parade ----
    { const P = await D(() => __bvDebug.parade);
      const ids = [...new Set(P.map((m) => m.id))];
      const pairs = ids.every((id) => P.filter((m) => m.id === id).length === 2 && P.filter((m) => m.id === id && m.mate).length === 1);
      ok(P.length === 16 && ids.length === 8 && pairs, `${tag}: every find brought its mate: 8 pairs in the line (${P.length} animals)`);
      const st = await D(() => ({ cap: __bvDebug.caption, modal: __bvDebug.modal, tools: [...document.querySelectorAll("#hunt-tools [data-act]")].map((e) => e.dataset.act).join(",") }));
      ok(!sawDone && st.cap === "You found every animal! Lead them home to the ark." && !/to-stamp/.test(st.tools), `${tag}: the last find says "lead them home"; no stamp yet (${JSON.stringify(st)})`); }
    // the line follows the explorer across the bridge and never stands in water or a prop
    { await D(() => __bvDebug.place(2150, 760)); await sleep(1500);
      await D(() => __bvDebug.walkTo(2550, 800)); await idle(15000); await sleep(1500);   // v9.1: a long enough trail for all eight pairs
      const cdp = mob ? await page.target().createCDPSession() : null;
      if (cdp) await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await D(() => { window.__PL = []; window.__PLon = true; let last = performance.now(); const f = (t) => { if (!window.__PLon) return; const d = window.__bvDebug; window.__PL.push({ dt: t - last, bad: d.parade.filter((m) => m.state === "follow" && d.blocked(m.x, m.y)).map((m) => m.id + (m.mate ? "*" : "") + "@" + m.x.toFixed(0) + "," + m.y.toFixed(0)),
          wetFeet: d.parade.filter((m) => { if (m.state !== "follow" || m.kind === "bird") return false; const half = 0.3 * m.hw * d.depth(m.y) * m.ar; return [-half, 0, half].some((o) => d.water(m.x + (m.view === "side" ? o : o * 0.35), m.y)); }).map((m) => m.id + (m.mate ? "*" : "") + "@" + m.x.toFixed(0) + "," + m.y.toFixed(0)),
          onDeck: d.parade.filter((m) => m.state === "follow" && d.spread(m.x, m.y) < 0.01).length }); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); });
      await D(() => __bvDebug.walkTo(1050, 780));
      await idle(30000); await sleep(3500);
      const PL = await D(() => { window.__PLon = false; return window.__PL; });
      if (cdp) { await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 }); await cdp.detach(); }
      const wet = PL.flatMap((q) => q.bad);
      ok(PL.length > 60 && wet.length === 0, `${tag}: the whole line crossed by the bridge; no animal ever stood in water or a prop (${PL.length} frames${wet.length ? ", " + wet.slice(0, 3).join(" ") : ""})`);
      { const wf = PL.flatMap((q) => q.wetFeet), deck = Math.max(...PL.map((q) => q.onDeck));   // v9.3: the whole body, not just its centre
        ok(wf.length === 0 && deck >= 4, `${tag}: v9.3 never on water: no hoof of any follower over the river in ${PL.length} frames, single file over the bridge (up to ${deck} on the deck at once${wf.length ? "; " + wf.slice(0, 3).join(" ") : ""})`); }
      const ft = PL.slice(5).map((q) => q.dt).sort((a, b) => a - b), med = ft[ft.length >> 1], p95 = ft[Math.floor(ft.length * 0.95)];
      ok(med < 20 && p95 < 34, `${tag}: 16 followers stay smooth${mob ? " on a 4x-slowed phone CPU" : ""} (median ${med.toFixed(1)} ms, 95% under ${p95.toFixed(1)} ms per frame)`);
      const hero = await D(() => __bvDebug.hero), P = await D(() => __bvDebug.parade), dep = await D(`__bvDebug.depth(${hero.y})`);
      const LA = await D(() => __bvDebug.lineAt()); const order = []; for (let s2 = 0; s2 < 8; s2++) { const pr = LA.filter((m) => m.slot === s2); order.push(pr.reduce((a, m) => a + m.at, 0) / pr.length); }   // v9.1: measured along her trail (the line bends at the bridge)
      const inOrder = order.every((d, i) => i === 0 || d > order[i - 1] - 25);
      const gaps = []; for (let s2 = 0; s2 < 8; s2++) { const pr = P.filter((m) => m.slot === s2); gaps.push(Math.hypot(pr[0].x - pr[1].x, pr[0].y - pr[1].y) / dep); }
      ok(inOrder && order[0] > 120 * dep, `${tag}: pairs line up behind the explorer in the order found (${order.map((d) => d.toFixed(0)).join(" < ")})`);
      ok(gaps.every((g) => g > 18 && g < 165), `${tag}: each pair walks side by side (${gaps.map((g) => g.toFixed(0)).join(", ")})`);
      await shot("8c-parade"); }
    // v9.1: every follower walks like the pet: legs step with the distance walked, it faces the way it travels
    { await D(() => { window.__WK = []; window.__WKon = true; const f = () => { if (!window.__WKon) return; const d = window.__bvDebug;
        window.__WK.push(d.parade.map((m) => { const e = document.querySelector(`.animal-at.walker[data-id="${m.id}"]${m.mate ? '[data-mate="1"]' : ":not([data-mate])"}`);
          return [m.id + (m.mate ? "*" : ""), m.state, m.moving ? 1 : 0, m.view, m.face, m.col, m.ph, m.dist, m.vx, m.vy, m.hw * d.depth(m.y), m.kind, e ? e.style.transform : "", e ? e.style.backgroundPosition : "", m.walkN, m.sw, m.stride, m.z, m.y, m.flipT, m.row, e ? [...e.parentNode.children].indexOf(e) : 0, m.v10 ? m.strideV / m.stride : 0.8]; })); requestAnimationFrame(f); }; f(); });
      await D(() => __bvDebug.walkTo(1500, 1060)); await idle(20000); await sleep(1200);
      await D(() => __bvDebug.walkTo(1700, 690)); await idle(20000); await sleep(1200);
      await D(() => __bvDebug.walkTo(1150, 760)); await idle(20000); await sleep(2600);
      const WK = await D(() => { window.__WKon = false; return window.__WK; });
      const by = {}; for (const fr of WK) for (const r of fr) (by[r[0]] = by[r[0]] || []).push(r);
      const legBad = [], faceBad = [], viewBad = [], seen = { side: 0, front: 0, back: 0 }, idleBad = [];
      for (const [k, R] of Object.entries(by)) {
        if (R[0][11] === "bird") continue;
        let dph = 0, dd = 0, frozen = 0, cols = new Set(), run = 0, worst = 0, vrun = 0, vworst = 0, wrongCol = 0;
        for (let i = 1; i < R.length; i++) { const a = R[i - 1], b = R[i]; if (b[1] !== "follow") continue;
          const step = b[7] - a[7]; let p = b[6] - a[6]; if (p < 0) p += 1;
          if (b[2]) { seen[b[3]]++; cols.add(b[5]); if (b[5] >= b[14]) wrongCol++;
            if (step > 0.3) { dph += p; dd += step / (b[10] * (b[3] === "side" ? 1 : b[22])); /* v10: front/back use the baked strideV */ if (p === 0) frozen++; } }
          // facing: sideways travel -> the side view looks that way; up/down -> back/front view (allowing the 0.18 s hold)
          const sx = Math.abs(b[8]), sy = Math.abs(b[9]);
          if (b[2] && b[3] === "side" && sx > 0.6 && !(b[19] > 0)) { const tr = /scale\((-?[\d.]+)/.exec(b[12]); const sg = tr ? Math.sign(+tr[1]) : 0; if (Math.sign(b[8]) !== b[4] || sg !== b[4]) { run++; worst = Math.max(worst, run); } else run = 0; } else run = 0;
          if (b[2] && sy > 0.9) { const want = b[9] > 0 ? "front" : "back"; if (b[3] !== want) { vrun++; vworst = Math.max(vworst, vrun); } else vrun = 0; } else vrun = 0; }
        const ratio = dph > 0 ? dd / dph : 0;   // cell heights walked per stride cycle: v9.3 must equal the rig's own planted-foot stride
        const want = R[0][16] || 0.62;
        if (!(cols.size >= 8 && Math.abs(ratio / want - 1) < 0.12 && frozen < 3 && wrongCol <= 4)) legBad.push(`${k} cols ${cols.size} stride ${ratio.toFixed(3)} vs rig ${want} frozen ${frozen} idle-while-moving ${wrongCol}`);
        if (worst > 9) faceBad.push(`${k} ${worst} frames backwards`);   // v9.3: a 0.09 s hold before turning (no flip-flop) + the front-pose turn
        if (vworst > 40) viewBad.push(`${k} ${vworst} frames in the wrong view`);
        const last = R[R.length - 1]; if (last[2] || last[5] < last[14]) idleBad.push(k);
      }
      ok(Object.keys(by).length === 16 && legBad.length === 0, `${tag}: all 16 followers step their legs with the distance walked, no skating (${legBad.slice(0, 3).join("; ") || "stride matched for every quad"})`);
      ok(faceBad.length === 0 && viewBad.length === 0 && seen.side > 50 && seen.front > 20 && seen.back > 20, `${tag}: every follower faces the way it walks: side, front and back views (${JSON.stringify(seen)}${faceBad.concat(viewBad).slice(0, 3).join("; ")})`);
      // v9.3: stable layering: two walkers level with each other never swap in front/behind back and forth (flicker)
      { let flick = 0; const ex = []; const keys = Object.keys(by).filter((k) => by[k][0][11] !== "bird");   // birds fly over on purpose
        for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
          const A = by[keys[i]], B = by[keys[j]], n = Math.min(A.length, B.length); let last = 0, lastI = -99;
          for (let f2 = 0; f2 < n; f2++) { if (A[f2][17] == null || B[f2][17] == null) continue; const sgn = Math.sign((A[f2][17] - B[f2][17]) * 100 + (A[f2][21] - B[f2][21])); if (!sgn) continue;
            if (last && sgn !== last) { if (f2 - lastI < 12 && Math.abs(A[f2][18] - B[f2][18]) < 2.5) { flick++; if (ex.length < 3) ex.push(`${keys[i]}/${keys[j]} f${f2} dy ${(A[f2][18] - B[f2][18]).toFixed(1)} z ${A[f2][17]}/${B[f2][17]}`); } lastI = f2; } last = sgn; } }
        ok(flick === 0, `${tag}: v9.3 layering is stable: no flicker between animals walking level (${flick} quick swaps${ex.length ? ": " + ex.join("; ") : ""})`); }
      // v9.3: a side-to-side turn passes through the front pose for a few frames (no instant mirror flip)
      { let turns = 0, snap = 0;
        for (const R of Object.values(by)) for (let i = 1; i < R.length; i++) { const a = R[i - 1], b = R[i];
          if (a[3] === "side" && b[3] === "side" && a[4] !== b[4] && b[1] === "follow") { turns++; if (!(b[19] > 0 && (b[20] === 1 || b[20] === 3))) snap++; /* v10 turns through the 3/4 front view */ } }
        ok(turns > 0 && snap === 0, `${tag}: v9.3 turns: ${turns} side-to-side turns, each through the front pose (${snap} instant flips)`); }
      const tf = WK[WK.length - 1].map((r) => r[12]);
      ok(idleBad.length === 0 && tf.some((t) => /scale\([^,]+, (?!1\.0000)/.test(t)), `${tag}: when the line stops they stand in their idle pose and breathe, like the pet (${idleBad.join(",")})`);
      await shot("8c2-parade-stopped"); }
    // v9.3: the served walk sheets themselves (full resolution): no leg ever separates from the body, and a planted hoof stays put
    // v10: every bone sheet the game can show (9 explorers, Noah, 7 pets, 8 animals): limbs joined in every cell, planted feet
    // hold still against the runtime stride (gaitCycle = stride x hw x depth), memory per character and per level
    const BONES10 = await D(() => !!(__bvDebug.bones && __bvDebug.v10ids().length));
    if (BONES10) { const S10 = await D(async () => {
        const d = __bvDebug, out = [];
        for (const id of d.v10ids()) {
          const r = d.v10rig(id); if (!r) continue;
          const res = { id, kind: r.kind, worst: 1, slip: {}, dec: 0 }, k = r.hw / r.h, N = r.walkN;
          for (const [v, vm] of Object.entries(r.views)) {
            const im = new Image(); im.src = `assets/walk/${vm.file}?v=${d.build}`; await im.decode();
            const W = im.naturalWidth, H = im.naturalHeight, w = vm.w; res.dec += W * H * 4 / 1048576;
            const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d"); g.drawImage(im, 0, 0);
            const A = g.getImageData(0, 0, W, H).data, al = (x, y) => A[(y * W + x) * 4 + 3], op = (x, y) => al(x, y) > 128;
            if (r.kind !== "bird") for (let c = 0; c < Math.min(vm.cols, N + r.idleN); c++) {   // largest 4-connected blob holds ~all opaque pixels
              const gr = new Uint8Array(w * H); let tot = 0, best = 0;
              for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) if (al(c * w + x, y) > 100) { gr[y * w + x] = 1; tot++; }
              const st = [];
              for (let i = 0; i < gr.length; i++) if (gr[i] === 1) { let n = 0; gr[i] = 2; st.push(i); while (st.length) { const j = st.pop(); n++; const x = j % w, y = (j / w) | 0;
                  for (const q of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, y > 0 ? j - w : -1, y < H - 1 ? j + w : -1]) if (q >= 0 && gr[q] === 1) { gr[q] = 2; st.push(q); } }
                best = Math.max(best, n); }
              if (tot) res.worst = Math.min(res.worst, best / tot); }
            if (v === "side") {   // planted contacts in a thin sole band; stance drift on the stillest edge, frame by frame
              const adv = r.stride * r.h / N; let yb = 0;
              for (let y = H - 1; y >= 0 && !yb; y--) for (let x = 0; x < N * w; x++) if (op(x, y)) { yb = y; break; }
              const C = []; for (let c = 0; c < N; c++) { const band = new Uint8Array(w); for (let y = yb - 5; y < yb - 2; y++) for (let x = 0; x < w; x++) if (op(c * w + x, y)) band[x] = 1;
                const rs = []; for (let x = 0; x < w; x++) if (band[x]) { if (rs.length && x - rs[rs.length - 1][1] <= 2) rs[rs.length - 1][1] = x; else rs.push([x, x]); }
                C.push(rs.filter((q) => q[1] - q[0] >= 3)); }
              const chains = []; let live = [];
              for (let c = 0; c <= 2 * N; c++) { const nl = [];
                for (const [a0, a1] of C[c % N]) { const x0 = a0 + c * adv, x1 = a1 + c * adv, xc = (x0 + x1) / 2, ww = x1 - x0; let b = null, bd = 1e9;
                  for (const ch of live) { if (nl.includes(ch)) continue; const p = ch[ch.length - 1], pw = p[1] - p[0], dc = Math.abs((p[0] + p[1]) / 2 - xc);
                    if (Math.abs(pw - ww) <= 0.2 * Math.max(pw, ww) + 2 && dc < 0.04 * w && dc < bd) { b = ch; bd = dc; } }
                  if (b) { b.push([x0, x1]); nl.push(b); } else { const ch = [[x0, x1]]; chains.push(ch); nl.push(ch); } }
                live = nl; }
              const dr = chains.filter((ch) => ch.length >= 3).map((ch) => { let s = 0; for (let i = 1; i < ch.length; i++) s += Math.min(Math.abs(ch[i][0] - ch[i - 1][0]), Math.abs(ch[i][1] - ch[i - 1][1])); return s * k; });
              res.slip.side = dr.length ? Math.max(...dr) : null; res.stances = dr.length;
            } else if (v === "front" || v === "back") {   // each foot's ground y: the stillest 40%-of-cycle stretch
              const adv = r.strideV * r.h / N, sg = v === "back" ? -1 : 1, span = Math.round(0.4 * N), y7 = Math.floor(H * 0.7); let worstV = 0;
              for (const half of [0, 1]) { const ys = [];
                for (let c = 0; c < 2 * N; c++) { const cc = c % N, xa = half ? w >> 1 : 0, xb = half ? w : w >> 1; let low = -1;
                  for (let y = H - 1; y >= y7 && low < 0; y--) for (let x = xa; x < xb; x++) if (op(cc * w + x, y)) { low = y; break; }
                  ys.push((low >= 0 ? low + 1 : H) + sg * c * adv); }
                let m = 1e9; for (let i = 0; i < N; i++) { const s = ys.slice(i, i + span + 1); m = Math.min(m, Math.max(...s) - Math.min(...s)); }
                worstV = Math.max(worstV, m); }
              res.slip[v] = worstV * k; }
          }
          out.push(res); }
        return out; });
      const bad = S10.filter((q) => q.kind !== "bird" && q.worst < 0.995);
      ok(S10.length === 25 && bad.length === 0, `${tag}: v10 limbs stay on: in all ${S10.length} bone characters, every walk and idle cell of every view is one joined figure (worst ${Math.min(...S10.map((q) => q.worst)).toFixed(4)}${bad.length ? ": " + bad.map((q) => q.id).join(",") : ""})`);
      for (const q of S10) { const sl = Object.values(q.slip), w = Math.max(...sl.map((x) => (x == null ? 99 : x)));
        ok(sl.length === 3 && w <= 6 && (q.stances || 0) >= 2, `${tag}: v10 slip ${q.id} (${q.kind}): planted feet hold within 6 px (side ${q.slip.side == null ? "none" : q.slip.side.toFixed(1)}, front ${q.slip.front.toFixed(1)}, back ${q.slip.back.toFixed(1)} px; ${q.stances} side stances)`); }
      const MB = Object.fromEntries(S10.map((q) => [q.id, q.dec]));
      ok(S10.every((q) => q.dec < 20), `${tag}: v10 memory: every character's sheets under 20 MB decoded (largest ${S10.reduce((a, q) => (q.dec > a.dec ? q : a)).id} ${Math.max(...S10.map((q) => q.dec)).toFixed(1)} MB)`);
      const kids = ["juni", "eden", "clara", "mia", "abigail", "caleb", "ezra", "micah", "asher"], pets = ["pip", "penny", "clover", "olive", "jasper", "ari", "bo"], hunt = ["ox", "sheep", "goat", "hart", "camel", "lion", "dove", "raven"];
      const lvl = MB.noah + Math.max(...kids.map((x) => MB[x])) + Math.max(...pets.map((x) => MB[x])) + hunt.reduce((a, x) => a + MB[x], 0);
      ok(lvl < 150, `${tag}: v10 memory: the heaviest level (Noah + biggest explorer + biggest pet + all 8 animals, every view decoded) is ${lvl.toFixed(1)} MB, under 150`);
      // the game really moves the explorer by the baked stride: frames shown vs distance walked
      { await D(() => __bvDebug.place(700, 1000)); await sleep(600);
        await D(() => { window.__G = []; window.__Gon = true; const f = () => { if (!window.__Gon) return; const d = __bvDebug; window.__G.push([d.hero.x, d.hero.y, d.pose.hero.col, d.pose.hero.moving, d.pose.hero.view, d.depth(d.hero.y)]); requestAnimationFrame(f); }; f(); });
        await D(() => __bvDebug.walkTo(1250, 1000)); await sleep(2000); const G = await D(() => { window.__Gon = false; return window.__G; });
        const hr2 = await D(() => __bvDebug.rigs().hero); let ex = 0, got = 0;
        for (let i = 1; i < G.length; i++) { const a = G[i - 1], b = G[i]; if (!a[3] || !b[3] || b[4] !== "side" || a[2] >= hr2.walkN || b[2] >= hr2.walkN) continue;
          ex += Math.hypot(b[0] - a[0], b[1] - a[1]) / (hr2.stride * hr2.hw * b[5]) * hr2.walkN; let dc = ((b[2] - a[2]) % hr2.walkN + hr2.walkN) % hr2.walkN; if (dc > hr2.walkN / 2) dc -= hr2.walkN; got += dc; }
        ok(ex > 20 && Math.abs(got / ex - 1) < 0.06, `${tag}: v10 the explorer advances exactly the stride baked into the sheet (${got} frames for ${ex.toFixed(1)} expected)`);
        await idle(20000); await closeModal(); }
    }
    if (!BONES10) { const SH = await D(async () => {
        const out = []; const P = __bvDebug.parade; const seen = new Set();
        for (const m of P) { if (seen.has(m.id)) continue; seen.add(m.id);
          const im = new Image(); im.src = `assets/walk/${m.file}?v=${(await (await fetch("version.json", { cache: "no-store" })).json()).build}`; await im.decode();
          const cols = 17, rows = 3, w = Math.round(im.naturalWidth / cols), h = Math.round(im.naturalHeight / rows);
          const cv = document.createElement("canvas"); cv.width = im.naturalWidth; cv.height = im.naturalHeight; const cx = cv.getContext("2d"); cx.drawImage(im, 0, 0);
          const A = cx.getImageData(0, 0, cv.width, cv.height).data; const al = (x, y) => A[(y * cv.width + x) * 4 + 3];
          let worst = 1;
          if (m.kind !== "bird") for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {   // largest 4-connected blob (2 px grid) holds ~all opaque pixels
            const gw = w, gh = h, g = new Uint8Array(gw * gh); let tot = 0;
            for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (al(c * w + x, r * h + y) > 100) { g[y * gw + x] = 1; tot++; }
            let best = 0; const st = [];
            for (let i = 0; i < g.length; i++) if (g[i] === 1) { let n = 0; g[i] = 2; st.push(i); while (st.length) { const j = st.pop(); n++; const x = j % gw, y = (j / gw) | 0;
                for (const k of [x > 0 ? j - 1 : -1, x < gw - 1 ? j + 1 : -1, y > 0 ? j - gw : -1, y < gh - 1 ? j + gw : -1]) if (k >= 0 && g[k] === 1) { g[k] = 2; st.push(k); } }
              best = Math.max(best, n); }
            if (tot) worst = Math.min(worst, best / tot); }
          let ratio = null, nm = 0;
          if (m.kind === "quad" && m.stride) {   // track hoof blobs in the ground band of the side walk frames
            const op = (c, x, y) => al(c * w + x, y) > 128;
            let gy = 0; for (let c = 0; c < 12; c++) for (let y = h - 1; y > gy; y--) { let any = false; for (let x = 0; x < w; x++) if (op(c, x, y)) { any = true; break; } if (any) { gy = y; break; } }
            const band = Math.max(2, Math.round(0.045 * h)), E = m.stride * h / 12;
            const blobs = (c) => { const res = []; let st2 = -1, pv = -9; for (let x = 0; x < w; x++) { let on = false; for (let y = gy - band; y <= gy; y++) if (op(c, x, y)) { on = true; break; }
                if (on) { if (st2 < 0) st2 = x; else if (x - pv > 2) { res.push([st2, pv]); st2 = x; } pv = x; } } if (st2 >= 0) res.push([st2, pv]); return res; };
            const dx = [];
            for (let i = 0; i < 12; i++) { const B1 = blobs(i), B2 = blobs((i + 1) % 12);
              for (const a of B1) for (const b of B2) { const wa = a[1] - a[0], wb = b[1] - b[0], d = (b[0] + b[1] - a[0] - a[1]) / 2; if (Math.abs(wa - wb) <= 0.25 * Math.max(wa, wb) + 2 && Math.abs(d + E) < 1.6 * E) dx.push(d); } }
            dx.sort((a, b) => a - b); nm = dx.length; if (nm) ratio = -dx[nm >> 1] / E; }
          out.push({ id: m.id, kind: m.kind, worst: +worst.toFixed(4), ratio: ratio === null ? null : +ratio.toFixed(2), nm }); }
        return out; });
      const det = SH.filter((q) => q.worst < 0.995), slip = SH.filter((q) => q.kind === "quad" && (q.ratio === null || q.nm < 8 || q.ratio < 0.7 || q.ratio > 1.3));
      ok(SH.length === 8 && det.length === 0, `${tag}: v9.3 legs stay on: in all ${SH.length} served walk sheets (51 cells each) every leg is joined to its body (worst ${Math.min(...SH.map((q) => q.worst))})`);
      ok(slip.length === 0, `${tag}: v9.3 hooves plant: a hoof on the ground moves back exactly as the body moves forward, so it stays put (${SH.filter((q) => q.kind === "quad").map((q) => q.id + " " + q.ratio).join(", ")}; 1.00 = no slide)`); }
    { await D(() => __bvDebug.place(470, 760)); await sleep(900);
      await D(() => __bvDebug.walkTo(1000, 760)); await idle(20000); await sleep(2500);
      const pt = await D(() => { const all = [...document.querySelectorAll('.animal-at[data-id="ox"]'), ...document.querySelectorAll('.animal-at.walker')]; for (const e of all) { const r = (e.querySelector("img") || e).getBoundingClientRect();
          for (const [fx, fy] of [[0.5, 0.45], [0.4, 0.4], [0.6, 0.4], [0.5, 0.6], [0.35, 0.55], [0.65, 0.55]]) { const x = r.left + r.width * fx, y = r.top + r.height * fy; const h = document.elementFromPoint(x, y); if (h && h.closest('.animal-at') === e && x > 0 && y > 0 && x < innerWidth && y < innerHeight) return [x, y, "ok", e.dataset.id]; }
          const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height * 0.45); var miss = [r.left + r.width / 2, r.top + r.height * 0.45, h ? h.className + "/" + (h.dataset.id || "") : "none", Math.round(r.left), Math.round(r.top)]; } return miss; });
      const s0 = await D(() => __bvDebug.sounds); const m0 = await D(() => __bvDebug.hero.x);
      await press(pt[0], pt[1]); await sleep(150);
      const wg = await D(`[...document.querySelectorAll('.animal-at[data-id="${pt[3] || "ox"}"]')].some((e) => e.classList.contains("wiggle"))`); const s1 = await D(() => __bvDebug.sounds);
      ok(wg && s1 > s0, `${tag}: tapping a found animal makes it wiggle and play a sound (wiggle ${wg}, sounds ${s0}->${s1}${pt[2] === "ok" ? "" : ", tapped " + JSON.stringify(pt)})`); await sleep(600); }
    { const olive = await D(() => __bvDebug.world().props.map((p, i) => ({ ...p, i })).filter((p) => p.t === "olive" && p.y > 700 && p.y < 1100));
      let seen = null, which = null;
      for (const p of olive) { for (const dy of [30, 45, 60, 80]) { const y = p.y - dy; if (await D(`__bvDebug.blocked(${p.x}, ${y})`)) continue;
          await D(`__bvDebug.place(${p.x}, ${y})`); await sleep(400); seen = await D(`document.querySelector('.world2 .prop[data-i="${p.i}"]').classList.contains("see-through")`); which = p.i; break; }
        if (seen !== null) break; }
      ok(seen === true, `${tag}: a tree turns see-through while the explorer is behind it`);
      await D(() => __bvDebug.place(1300, 1180)); await sleep(500);
      const back = await D(`document.querySelector('.world2 .prop[data-i="${which}"]').classList.contains("see-through")`);
      ok(back === false, `${tag}: that tree turns solid again once nobody is behind it`); }
    // lead them home: the arrow and Hint point to the ark; Noah waits at the ramp
    { const ark = await D(() => __bvDebug.ark());
      await act("hint"); const hc = await D(() => __bvDebug.caption);
      ok(hc === "Lead the animals home to the ark. Follow the arrow.", `${tag}: Hint says to lead them home ("${hc}")`);
      const cmp = await D(() => !document.querySelector("#compass").classList.contains("hidden"));
      ok(cmp, `${tag}: the arrow shows the way home to the ark`);
      const nz = await D(() => { const n = document.querySelector("#noah"); return n ? { at: __bvDebug.noah, show: getComputedStyle(n).opacity } : null; });
      ok(nz && Math.abs(nz.at.x - ark.noah.x) < 2 && +nz.show > 0.9, `${tag}: Noah stands waiting by the ramp (${JSON.stringify(nz)})`);
      const stampSeen = () => D(() => [...document.querySelectorAll('img[src*="stamp.webp"]')].some((i) => i.getBoundingClientRect().width > 0));
      ok(!(await stampSeen()), `${tag}: no stamp (the only art with a rainbow) before the animals are in`);
      await D(() => __bvDebug.place(900, 520)); await sleep(1500);
      await D(`__bvDebug.walkTo(${ark.goal.x + 30}, ${ark.goal.y + 10})`);
      let t0 = Date.now(); while (Date.now() - t0 < 30000 && !(await D(() => __bvDebug.board))) await sleep(150);
      ok(!!(await D(() => __bvDebug.board)), `${tag}: walking up to the ark starts the boarding`);
      const tb = Date.now();
      await D(() => { window.__BD = []; window.__BDon = true; const f = () => { if (!window.__BDon) return; const d = window.__bvDebug; const P = d.parade; window.__BD.push({ ph: d.board && d.board.phase, lit: document.querySelectorAll(".ark-lamp.lit").length, st: P.map((m) => m.id + (m.mate ? "*" : "") + ":" + m.state).join(" "), cap: d.caption, hx: d.hero.x, noah: d.noah.state, noahVis: !!document.querySelector("#noah:not(.gone)"), ramp: P.filter((m) => m.state === "board" && m.y < d.ark().foot.y - 14).map((m) => [m.id + (m.mate ? "*" : ""), m.view, m.moving ? 1 : 0, m.col, m.walkN, m.kind]),
          op: d.paradeFx(),
          nz: (() => { const n = d.noah, e = document.querySelector("#noah"); return [n.state, n.y, n.row, n.col, n.ph, n.moving ? 1 : 0, e ? +getComputedStyle(e).opacity : -1, n.waveT]; })(), bt: d.boardT && d.boardT.T }); requestAnimationFrame(f); }; f(); });
      await sleep(1500); const hx0 = await D(() => __bvDebug.hero.x);
      if (mob) await page.touchscreen.tap(w * 0.8, h * 0.6); else await page.mouse.click(w * 0.8, h * 0.6);
      await sleep(1200); const lockOk = await D(`Math.abs(__bvDebug.hero.x - ${hx0}) < 40 && __bvDebug.walkTo(900, 900) === false`);
      ok(lockOk, `${tag}: during the boarding the explorer stands and watches (taps do not walk away)`);
      await shot("8d-boarding");
      t0 = Date.now(); let shotRamp = false;
      while (Date.now() - t0 < 70000 && (await D(() => __bvDebug.modal)) !== "done") { await sleep(250); if (!shotRamp && (await D(() => document.querySelectorAll(".ark-lamp.lit").length)) >= 3) { shotRamp = true; await shot("8e-ramp"); } }
      const BD = await D(() => { window.__BDon = false; return window.__BD; });
      const took = (Date.now() - tb) / 1000;
      // pairs: whenever an animal is on its way in, its mate is too
      const apart = BD.filter((q) => { const s3 = q.st.split(" ").map((x) => x.split(":")); return s3.some(([k, stt]) => (stt === "board" || stt === "in") && s3.find(([k2]) => k2 === (k.endsWith("*") ? k.slice(0, -1) : k + "*"))[1] === "follow"); }).length;
      ok(apart === 0 && BD.some((q) => /board/.test(q.st)), `${tag}: the animals go in two by two (a pair always together, ${BD.length} frames)`);
      { const rp = {}; for (const q of BD) for (const r of (q.ramp || [])) if (r[2]) (rp[r[0]] = rp[r[0]] || []).push(r);
        const badR = Object.entries(rp).filter(([k, R]) => { const back = R.filter((r) => r[1] === "back").length / R.length; const walk = R[0][5] === "bird" || new Set(R.map((r) => r[3])).size >= 4; return back < 0.75 || !walk; }).map(([k, R]) => `${k} back ${(R.filter((r) => r[1] === "back").length / R.length * 100).toFixed(0)}%`);
        ok(Object.keys(rp).length >= 12 && badR.length === 0, `${tag}: up the ramp every animal turns its back to us and walks in, legs stepping (${Object.keys(rp).length} seen on the ramp${badR.length ? "; " + badR.slice(0, 3).join(", ") : ""})`); }
      const firstIn = BD.findIndex((q) => / [a-z]+\*?:in/.test(" " + q.st)), allIn = BD.findIndex((q) => q.st.split(" ").every((x) => x.endsWith(":in")));
      const noahLast = BD.findIndex((q) => q.noah === "in");
      ok(firstIn >= 0 && allIn > firstIn && noahLast > allIn && BD[allIn].noahVis, `${tag}: Noah waits at the ramp until the last pair is in, then goes in himself`);
      const lits = BD.map((q) => q.lit); const steps = lits.every((v, i) => i === 0 || v >= lits[i - 1]);
      ok(steps && Math.max(...lits) === 8, `${tag}: a lamp lights on the ark for each pair (${Math.max(...lits)} of 8)`);
      const end = await D(() => ({ cap: __bvDebug.caption, door: document.querySelector(".ark-door").classList.contains("shut"), saved: JSON.parse(localStorage.getItem("bible-voyage-noah-sample")).boarded, modal: __bvDebug.modal, verseInModal: (document.querySelector(".modal.done") || {}).innerText || "" }));
      ok(end.cap === "And they that went in, went in male and female of all flesh, as God had commanded him: and the LORD shut him in.", `${tag}: the door shuts and the caption reads Genesis 7:16 exactly ("${end.cap}")`);
      ok(end.door && end.saved === true, `${tag}: the ark door is shut and the boarding is saved`);
      ok(end.modal === "done" && /Genesis 7:16/i.test(end.verseInModal) && /the LORD shut him in/i.test(end.verseInModal) && /Stamp your passport/i.test(end.verseInModal), `${tag}: then the stamp card opens, with Genesis 7:16 on it`);
      ok(await stampSeen(), `${tag}: the stamp shows only now, at the very end`);
      ok(took < 50, `${tag}: the walk-in takes ${took.toFixed(0)} s (not too long for little ones)`);
      // v9.3: no pops: every animal and Noah fade into the doorway (opacity falls to ~0 before it counts as in, never jumps)
      { const pops = [], ark = await D(() => __bvDebug.ark());
        const keys = BD[0].op.map((r) => r[0]);
        for (const k of keys) { const seq = BD.map((q) => q.op.find((r) => r[0] === k)).filter(Boolean);
          const iIn = seq.findIndex((r) => r[1] === "in"); if (iIn < 1) { pops.push(k + " never in"); continue; }
          const before = seq[iIn - 1][2]; let jump = 0; for (let i = 1; i <= iIn; i++) jump = Math.max(jump, seq[i - 1][2] - seq[i][2]);
          const dupl = Math.max(...seq.map((r) => r[4])), det = seq.some((r) => r[1] !== "in" && !r[3]);
          if (before > 0.2 || jump > 0.35 || dupl > 1 || det) pops.push(`${k} ${before.toFixed(2)} before in, biggest drop ${jump.toFixed(2)}${dupl > 1 ? ", " + dupl + " copies" : ""}${det ? ", detached" : ""}`); }
        const NZ = BD.map((q) => q.nz); const nIn = NZ.findIndex((r) => r[0] === "in");
        let nj = 0; for (let i = 1; i <= nIn; i++) nj = Math.max(nj, NZ[i - 1][6] - NZ[i][6]);
        if (nIn < 1 || NZ[nIn - 1][6] > 0.2 || nj > 0.35) pops.push(`Noah ${nIn < 1 ? "never in" : NZ[nIn - 1][6].toFixed(2) + " before in, drop " + nj.toFixed(2)}`);
        ok(pops.length === 0, `${tag}: v9.3 no pops at the door: all 16 animals and Noah fade into the doorway (${pops.slice(0, 3).join("; ") || "smooth"})`);
        // Noah: turns, walks up the ramp with his legs stepping (back view), waves at the top, fades in before the door shuts
        const ramp = NZ.filter((r) => r[0] === "board" && r[1] < ark.rampLow.y && r[5]);
        const cols = new Set(ramp.map((r) => r[3])), backs = ramp.filter((r) => r[2] === 2).length;
        let adv = 0; for (let i = 1; i < ramp.length; i++) { let dp = ramp[i][4] - ramp[i - 1][4]; if (dp < 0) dp += 1; adv += dp; }
        const waved = NZ.some((r) => r[0] === "board" && r[2] === 1 && r[3] >= 12 && r[7] > 0);
        const shutAt = BD.findIndex((q) => q.ph === "door");
        ok(ramp.length > 10 && cols.size >= 5 && adv > 0.8 && backs / ramp.length > 0.75 && waved && nIn >= 0 && nIn <= shutAt + 1, `${tag}: v9.3 Noah walks up the ramp on his own legs (${cols.size} walk frames, ${adv.toFixed(1)} stride cycles, back view ${(backs / Math.max(1, ramp.length) * 100).toFixed(0)}%), waves at the top (${waved}) and is in before the door shuts`);
        // v9.4: the door shuts about 0.3 s after the last walker is in; then the Genesis 7:16 voice is read before the
        // "all safe" card (up to 12 s), so measure the boarding itself up to the door phase, and the verse hold separately
        const bt = (BD.find((q) => q.ph === "door") || {}).bt || 0, btAll = Math.max(...BD.map((q) => q.bt || 0));
        ok(bt > 8 && bt < 17.5, `${tag}: v9.3 the whole boarding, first pair to the door shutting, runs about 13 s of game time to the door (${bt.toFixed(1)} s; the verse is then read for ${(btAll - bt).toFixed(1)} s before the card)`);
        ok(btAll - bt < 15, `${tag}: v9.4 the Genesis 7:16 voice hold at the shut door stays under 15 s (${(btAll - bt).toFixed(1)} s)`);
        const VL = await D(() => __bvDebug.voice); const LL = await D(() => __bvDebug.lines());
        const tt = (id) => ((LL.find((l) => l.id === id) || {}).text || "");
        const pi = VL.filter((e) => e.id === "pair-in").length, tat = VL.filter((e) => /two and two/i.test(tt(e.id))).length;
        const lit = Math.max(...BD.map((q) => q.lit || 0)), nl = await D(() => document.querySelectorAll(".ark-lamp").length);
        ok(pi === 1 && tat === 1 && lit >= Math.min(8, nl) && nl > 0, `${tag}: v9.5 "Two and two, in they go!" plays exactly once in the boarding (pair-in ${pi}, any "two and two" line ${tat}); the lamps still light per pair (${lit} of ${nl})`); }
      await shot("8f-door-shut");
      await page.keyboard.press("Escape"); await sleep(400); }
    await sleep(800); await shot("9-hunt-done");
    { const tl = await D(() => [...document.querySelectorAll("#hunt-tools [data-act]")].map((e) => e.dataset.act).join(","));
      ok(/hint/.test(tl) && /journal/.test(tl) && /to-stamp/.test(tl), `${tag}: Hint, Animals and Stamp buttons are there (${tl})`); }
    const sBefore = await D(() => __bvDebug.sounds);
    await act("to-stamp"); await sleep(1500); await shot("10-stamp");
    { const st = await D(() => ({ landed: document.querySelector("#stamp-wrap").classList.contains("landed"), verse: /Thus did Noah/.test(document.body.innerText) }));
      const sAfter = await D(() => __bvDebug.sounds);
      ok(st.landed && st.verse && sAfter >= sBefore + 2, `${tag}: stamp presses down with a thump and a cheer, Genesis 6:22 shown (landed ${st.landed}, sounds +${sAfter - sBefore})`); }
    // title after a full game: Continue is the big gold button, Play again asks first
    await act("title"); await sleep(300);
    { const t = await D(() => ({ gold: (document.querySelector(".title-actions .btn-gold") || {}).dataset?.act, ghost: (document.querySelector(".title-actions .btn-ghost") || {}).dataset?.act }));
      ok(t.gold === "continue" && t.ghost === "ask-restart", `${tag}: title shows gold Continue and a smaller Play again (${JSON.stringify(t)})`);
      await act("ask-restart"); const q = await D(() => __bvDebug.modal); await act("close-modal");
      const kept = await D(() => JSON.parse(localStorage.getItem("bible-voyage-noah-sample")).found.length);
      ok(q === "confirm" && kept === 8, `${tag}: Play again asks first; "No" keeps all ${kept} animals`); }
    // grown-ups gate: type the numbers; first touch after it opens is ignored
    { await act("parents"); await sleep(200);
      const want = await D(() => __bvDebug.gate); const wrong = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((n) => n !== want[0]);
      for (const n of [wrong, want[1], want[2]]) await act("gate-key", String(n));
      const msg = await D(() => document.querySelector("#gate-msg").textContent); await sleep(800);
      ok(await scr() === "gate" && /Not quite/.test(msg), `${tag}: wrong numbers keep the gate shut ("${msg}")`);
      const w2 = await D(() => __bvDebug.gate); ok(JSON.stringify(w2) !== JSON.stringify(want), `${tag}: the gate asks new numbers after a miss`);
      await shot("11-gate");
      for (const n of w2) await page.$eval(`[data-act="gate-key"][data-id="${n}"]`, (e) => e.click());
      await page.$eval('[data-set="reducedMotion"]', (e) => e.click());
      const rmEarly = await D(() => document.querySelector('[data-set="reducedMotion"]').checked);
      await sleep(650);
      ok(await scr() === "settings" && !rmEarly, `${tag}: typing the numbers opens grown-ups; a tap in the first 0.5 s is ignored (reduce motion stayed ${rmEarly ? "ON" : "off"})`);
      const txt = await D(() => document.querySelector(".settings").innerText);
      ok(/Needs the pastor/i.test(txt) && /Genesis 6:14/i.test(txt) && /by sevens/.test(txt), `${tag}: grown-ups area holds the boarding table (pastor's ruling) and the cubits verse`);
      const gs = await D(() => { const rows = [...document.querySelectorAll(".ledger tbody tr")].map((r) => r.innerText); return { goat: rows.find((r) => /^Goat/.test(r)) || "", swine: rows.find((r) => /^Swine/.test(r)) || "", flags: /⚑|For Aaron to decide/.test(document.querySelector(".settings").innerText) }; });
      ok(/Yes/.test(gs.goat) && gs.swine && !gs.flags, `${tag}: Goat stays in the hunt and Swine on the list, with no ⚑ flags (${JSON.stringify(gs)})`);
      await shot("12-settings");
      // v9.4: a line is really playing (real file, unlocked audio); flipping the Sound switch stops it at once
      await D(() => __bvDebug.say("verse-gen716")); await sleep(900);
      const spkOn = await D(() => __bvDebug.speaking);
      await page.$eval('[data-set="captions"]', (e) => e.click()); await page.$eval('[data-set="sound"]', (e) => e.click()); await sleep(150);
      const spkOff = await D(() => __bvDebug.speaking);
      ok(spkOn === true && spkOff === false, `${tag}: v9.4 the Genesis 7:16 line is playing, and the Sound switch silences it at once (playing ${spkOn} -> ${spkOff})`);
      const sv = await D(() => JSON.parse(localStorage.getItem("bible-voyage-noah-sample")));
      ok(sv.captions === false && sv.sound === false && sv.reducedMotion === false, `${tag}: captions and sound switch off on their own; reduce motion untouched`);
      await act("title"); await act("continue"); await sleep(400); await act("back"); await sleep(1200);
      const hs = await D(() => ({ scr: document.getElementById("stage").dataset.screen, cap: document.querySelector("#cap").hidden, tools: [...document.querySelectorAll("#hunt-tools [data-act]")].filter((e) => e.offsetWidth > 0).map((e) => e.dataset.act).join(",") }));
      ok(hs.scr === "hunt" && hs.cap && /hint/.test(hs.tools) && /journal/.test(hs.tools) && /to-stamp/.test(hs.tools), `${tag}: captions off hides only the words; buttons stay (${JSON.stringify(hs)})`);
      await shot("13-captions-off");
      await D(() => __bvDebug.place(470, 760)); await sleep(900);
      const pt = (await D(() => { const e = document.querySelector('.animal-at[data-id="ox"]'); if (!e) return null; const r = (e.querySelector("img") || e).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * 0.45]; })) || [w / 2, h / 2];
      const q0 = await D(() => __bvDebug.sounds); await press(pt[0], pt[1]); await sleep(150); const q1 = await D(() => __bvDebug.sounds);
      await D(() => __bvDebug.say("pair-in")); await sleep(300);
      const vm = await D(() => __bvDebug.voice.slice(-1)[0]);
      ok(q1 === q0 && vm && vm.id === "pair-in" && vm.result === "muted", `${tag}: Sound off = silent, narrator too (${q0}->${q1}, voice ${JSON.stringify(vm)})`); }
    // back button asks before leaving; no long-press menu or text selection
    { await page.goBack().catch(() => {}); await sleep(400);
      const m = await D(() => __bvDebug.modal); await shot("14-back-confirm");
      if (m) await act("close-modal");
      ok(m === "confirm" && (await D(() => location.href)).startsWith(BASE), `${tag}: browser back asks "Leave the game?" instead of leaving`);
      const lp = await D(() => { const img = document.querySelector(".party img"); const ev = new MouseEvent("contextmenu", { bubbles: true, cancelable: true }); return { blocked: !img.dispatchEvent(ev), sel: getComputedStyle(document.querySelector("#cap")).userSelect }; });
      ok(lp.blocked && lp.sel === "none", `${tag}: no long-press menu and no text selection (${JSON.stringify(lp)})`); }
    // v9 narrator: manifest, captions match it word for word, silent fallback, real playback, Sound switch
    { const L = await D(() => __bvDebug.lines());
      const idsU = new Set(L.map((l) => l.id)).size === L.length;
      const files = L.every((l) => l.file === `assets/voice/${l.id}.mp3` && l.text.length > 3);
      const need = ["story-intro", "verse-gen622", "hunt-start-tap", "hint-olive-grove", "find-ox", "find-lion", "mate-joins", "all-found", "at-ark", "pair-in", "noah-in", "verse-gen716", "all-safe", "stamp"];
      ok(idsU && files && need.every((id) => L.some((l) => l.id === id)), `${tag}: narrator manifest has ${L.length} lines, each with an id, its exact on-screen words and a file path`);
      const finds = L.filter((l) => /^find-/.test(l.id));
      const badFind = finds.filter((l) => /seven|by two|twos\b|verse says/i.test(l.text + " " + (l.speak || "")) || !/^You found the [a-z]+! [A-Z].*\.$/.test(l.text));
      // a find line that a newer line replaces before its file arrives is never logged, so also count the find captions shown
      const capSeen = [...(await D(() => [...window.__caps]))].filter((c) => /^You found the /.test(c));
      const heard = [...new Set([...(await D(() => __bvDebug.voice)).filter((e) => /^find-/.test(e.id)).map((e) => e.id), ...capSeen.map((c) => (L.find((l) => l.text === c) || { id: "find-?" + c }).id)])];
      const badHeard = heard.filter((id) => /seven|by two|twos\b/i.test((L.find((l) => l.id === id) || {}).text || "x seven"));
      const badCards = foundTexts.filter((t) => /seven|by two|twos\b|verse says|Genesis 7:3/i.test(t));
      ok(finds.length === 8 && badFind.length === 0 && heard.length >= 1 && badHeard.length === 0 && foundTexts.length >= 8 && badCards.length === 0 && !L.some((l) => l.id === "brave-fowl"),
        `${tag}: v9.5 no find caption, find voice line or find card says "seven" or "by two" (${finds.length} find lines, ${heard.length} find lines heard, ${foundTexts.length} cards read; brave-fowl line gone)${badFind.length ? " bad: " + badFind[0].text : ""}${badCards.length ? " card: " + badCards[0].slice(0, 60) : ""}`);
      const g716 = L.find((l) => l.id === "verse-gen716");
      ok(g716.text === "And they that went in, went in male and female of all flesh, as God had commanded him: and the LORD shut him in.", `${tag}: the Genesis 7:16 narrator line is exact KJV`);
      const caps = await D(() => { clearInterval(window.__capT); return [...window.__caps]; });
      const texts = new Set(L.map((l) => l.text)); const stray = caps.filter((c) => !texts.has(c));
      ok(caps.length >= 12 && stray.length === 0, `${tag}: all ${caps.length} captions shown in play are narrator lines, word for word${stray.length ? " (not in manifest: " + stray.slice(0, 2).join(" | ") + ")" : ""}`);
      const log = await D(() => __bvDebug.voice);
      ok(L.every((l) => l.ready === true), `${tag}: v9.4 all ${L.length} narrator lines are marked ready`);
      const played = log.filter((e) => e.result === "played").length, bad = log.filter((e) => e.result === "missing" || e.result === "not-ready");
      ok(log.length > 10 && played >= 5 && bad.length === 0, `${tag}: v9.4 voice plays in the hunt after the first tap (${played} of ${log.length} requests played; ${[...new Set(log.map((e) => e.result))].join(", ")}${bad.length ? "; bad: " + bad.slice(0, 3).map((e) => e.id).join(",") : ""})`);
      // every shipped file: served as audio, decodes to mono speech of a believable length for its words
      const vf = await D(`(async () => { const ctx = new (window.AudioContext || window.webkitAudioContext)(); const out = [];
        for (const l of __bvDebug.lines()) { try { const r = await fetch(l.file + "?v=" + __bvDebug.build); const ab = await r.arrayBuffer(); const b = await ctx.decodeAudioData(ab.slice(0));
          const d = b.getChannelData(0); let pk = 0; for (let i = 0; i < d.length; i += 7) pk = Math.max(pk, Math.abs(d[i]));
          out.push({ id: l.id, ok: r.ok, bytes: ab.byteLength, dur: b.duration, ch: b.numberOfChannels, pk, type: r.headers.get("content-type") }); } catch (e) { out.push({ id: l.id, ok: false, err: String(e) }); } }
        ctx.close(); return out; })()`);
      const words = (id) => (L.find((l) => l.id === id).speak || L.find((l) => l.id === id).text).split(/\s+/).length;
      const badF = vf.filter((f) => !f.ok || f.ch !== 1 || f.bytes < 8000 || f.bytes > 120000 || f.dur < 1.2 || f.dur > 11.5 || f.pk < 0.2 || f.pk > 1.01 || f.dur / words(f.id) < 0.25 || f.dur / words(f.id) > 1.0);
      ok(vf.length === L.length && badF.length === 0, `${tag}: v9.4 all ${vf.length} voice files decode as mono speech with sane size, length and level (total ${(vf.reduce((a, f) => a + (f.bytes || 0), 0) / 1024).toFixed(0)} KB${badF.length ? "; bad: " + badF.slice(0, 3).map((f) => f.id + " " + JSON.stringify(f)).join(" | ") : ""})`);
      // a fresh page with a pretend file for one line and a missing file for another
      const p3 = await browser.newPage(); const e3 = [];
      p3.on("pageerror", (e) => e3.push(String(e)));
      await p3.setBypassServiceWorker(true); await p3.setRequestInterception(true);
      const wav = (() => { const n = 1600, b = Buffer.alloc(44 + n * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 8) * 3000), 44 + i * 2); return b; })();
      p3.on("request", (r) => { if (r.url().includes("/assets/voice/at-ark.mp3")) r.respond({ status: 200, contentType: "audio/wav", body: wav }); else if (r.url().includes("/assets/voice/pair-in.mp3")) r.respond({ status: 404, body: "" }); else r.continue(); });
      await p3.setViewport({ width: w, height: h, isMobile: mob, hasTouch: mob });
      await p3.goto(BASE + "?test=1", { waitUntil: "networkidle0" });
      await p3.evaluate(() => { const k = "bible-voyage-noah-sample", v = JSON.parse(localStorage.getItem(k)); v.sound = true; v.captions = true; localStorage.setItem(k, JSON.stringify(v)); });
      await p3.reload({ waitUntil: "networkidle0" });
      await p3.$eval('[data-act="continue"]', (e) => e.click()); await sleep(600);
      await p3.$eval('[data-act="back"]', (e) => e.click()); await sleep(900);
      if (mob) await p3.touchscreen.tap(w / 2, h / 2); else await p3.mouse.click(w / 2, h / 2);
      await sleep(300);
      const v3 = await p3.evaluate(async () => {
        const d = window.__bvDebug, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        d.markReady("pair-in"); d.say("pair-in"); await sleep(900);
        const miss = d.voice.slice(-1)[0], capMiss = d.caption;
        d.markReady("at-ark"); d.say("at-ark"); await sleep(900);
        const play = d.voice.slice(-1)[0], capPlay = d.caption;
        return { miss, capMiss, play, capPlay, audio: d.audioState };
      });
      ok(v3.miss && v3.miss.id === "pair-in" && v3.miss.result === "missing" && v3.capMiss === "Two and two, in they go!" && e3.length === 0, `${tag}: a narrator file that is missing is skipped silently; the caption still shows (${JSON.stringify(v3.miss)})`);
      ok(v3.play && v3.play.id === "at-ark" && v3.play.result === "played" && v3.capPlay === "Noah is waiting at the ark. Here they come!", `${tag}: a narrator file that exists plays through the unlocked audio (${JSON.stringify(v3.play)}, audio ${v3.audio})`);
      const sw = await p3.evaluate(() => fetch("sw.js", { cache: "no-store" }).then((r) => r.text()));
      ok(/"\.\/js\/narration\.js"/.test(sw) && /const VOICE = /.test(sw) && /VOICE\.map/.test(sw), `${tag}: the offline cache saves the narrator script and every voice file marked ready`);
      ok(e3.length === 0, `${tag}: no page errors on the narrator page ${e3.join(" | ")}`);
      await p3.close(); }
    ok(ext.length === 0, `${tag}: no network calls outside the game (${ext.length})`);
    // players never get the test hook; everything is saved for offline on the first visit
    { const p2 = await browser.newPage(); await p2.setViewport({ width: w, height: h, isMobile: mob, hasTouch: mob });
      await p2.goto(BASE, { waitUntil: "networkidle0" });
      const hook = await p2.evaluate(() => typeof window.__bvDebug);
      ok(hook === "undefined", `${tag}: no window.__bvDebug for players (only on ?test=1)`);
      let n = 0; for (let i = 0; i < 40 && n < 111; i++) { await sleep(500); n = await p2.evaluate(async () => { if (!self.caches) return -1; const ks = await caches.keys(); const k = ks.find((q) => q.startsWith("bv-noah-sample-v")); if (!k) return 0; return (await (await caches.open(k)).keys()).length; }); }
      ok(n >= 111, `${tag}: service worker saved ${n} files for offline (all portraits, art, world, walk sheets and 28 voice lines)`);
      await p2.close(); }
    ok(errs.length === 0, `${tag}: no page errors ${errs.join(" | ")}`);
    await page.close();
  }
  await browser.close();
  console.log(fails ? `${fails} FAILED` : "ALL PASSED");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error("FAIL", e); process.exit(1); });
