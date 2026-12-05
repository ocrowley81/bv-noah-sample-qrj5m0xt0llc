// v10 prototype side-by-side capture (390x844 phone). Same script for v9.3 art (main) and ?proto=1 (bone rigs).
// segments: walk right, walk left, walk down (front), walk up (back), Noah waves the animals in, Noah's ramp walk and wave.
// args: outDir baseUrl [query]
const puppeteer = require("puppeteer-core"); const fs = require("fs");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const dir = process.argv[2], BASE = process.argv[3], Q = process.argv[4] || "";
  const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox", "--disable-gpu"] });
  const page = await b.newPage(); await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errs = []; page.on("pageerror", (e) => errs.push(String(e)));
  await page.goto(BASE + "?test=1" + Q, { waitUntil: "networkidle0" }); await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: "networkidle0" });
  await page.evaluate(() => { const k = "bible-voyage-noah-sample"; const v = JSON.parse(localStorage.getItem(k) || "{}"); v.sound = false; localStorage.setItem(k, JSON.stringify(v)); });
  console.log("build", await page.evaluate(() => __bvDebug.build), "proto", await page.evaluate(() => __bvDebug.proto));
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await page.target().createCDPSession(); let seg = null; const segs = {};
  cdp.on("Page.screencastFrame", async (f) => { if (seg) { const S = segs[seg]; const n = S.times.length; fs.writeFileSync(`${dir}/${seg}/f${String(n).padStart(4, "0")}.jpg`, Buffer.from(f.data, "base64")); S.times.push(f.metadata.timestamp); } await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); });
  const rec = async (name) => { seg = name; segs[name] = { times: [], probes: [] }; fs.mkdirSync(`${dir}/${name}`, { recursive: true });
    await page.evaluate(() => { window.__P = []; window.__Pon = true; const f = () => { if (!window.__Pon) return; const d = __bvDebug; const pr = (o, el) => (el ? { x: o.x, y: o.y, left: parseFloat(el.style.left), top: parseFloat(el.style.top), w: parseFloat(el.style.width), h: parseFloat(el.style.height), col: o.col, row: o.row, face: o.face, moving: o.moving, view: o.view, tr: el.style.transform, bp: el.style.backgroundPosition, r: (() => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; })() } : null);
      window.__P.push({ t: performance.now(), wall: Date.now(), cs: d.cam.s, hero: pr(d.hero, document.querySelector("#hero")), noah: pr(d.noah, document.querySelector("#noah")) }); requestAnimationFrame(f); }; f(); });
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 85, everyNthFrame: 1, maxWidth: 780, maxHeight: 1688 }); };
  const cut = async () => { await sleep(100); await cdp.send("Page.stopScreencast"); const P = await page.evaluate(() => { window.__Pon = false; return window.__P; }); segs[seg].probes = P; fs.writeFileSync(`${dir}/${seg}/times.json`, JSON.stringify(segs[seg].times)); seg = null; };
  const tap = async (sel) => { const el = await page.waitForSelector(sel); const r = await el.boundingBox(); await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); };
  const E = (f, ...a) => page.evaluate(f, ...a);
  const idle = async (ms) => { const t = Date.now(); await sleep(250); while (Date.now() - t < ms) { await sleep(100); if (!(await E(() => __bvDebug.hero.moving))) return; } };
  await tap('[data-act="play"]'); await sleep(700);
  await tap('[data-act="pick-explorer"][data-id="caleb"]'); await sleep(900);
  await tap('[data-act="pick-sidekick"][data-id="clover"]'); await sleep(900);
  await tap('[data-act="to-hunt"]'); await sleep(1200);
  const X0 = 2560, X1 = 2880, Y0 = 940;
  await E(() => { __bvDebug.zoom(2.3); }); await E((x, y) => __bvDebug.place(x, y), X0, Y0); await sleep(2200);
  const walk = async (name, x, y, hold = 1400) => { await rec(name); await sleep(500); await E((x, y) => __bvDebug.walkTo(x, y), x, y); await idle(8000); await sleep(hold); await cut(); };
  await walk("1-right", X1, Y0);
  await walk("2-left", X0, Y0);
  await walk("3-down", X0, Y0 + 230);
  await walk("4-up", X0, Y0);
  // Noah: everything found, walk to the ark; he waves the animals in, they board, he walks up the ramp, waves, goes in
  await E(() => __bvDebug.giveAll()); await sleep(900);
  await E(() => { __bvDebug.zoom(1.5); __bvDebug.place(700, 470); }); await sleep(2500);
  await rec("5-noah-wave");
  await E(() => { const a = __bvDebug.ark(); __bvDebug.walkTo(a.goal.x + 30, a.goal.y + 10); });
  for (let i = 0; i < 60; i++) { await sleep(200); if (await E(() => __bvDebug.board && __bvDebug.board.phase === "pairs")) break; }
  await sleep(3500); await cut();
  for (let i = 0; i < 300; i++) { await sleep(100); if (await E(() => __bvDebug.board && __bvDebug.board.phase === "noah")) break; }
  await rec("6-noah-ramp");
  for (let i = 0; i < 200; i++) { await sleep(100); if (await E(() => __bvDebug.board && __bvDebug.board.phase !== "noah")) break; }
  await sleep(1000); await cut();
  fs.writeFileSync(`${dir}/probes.json`, JSON.stringify(Object.fromEntries(Object.entries(segs).map(([k, v]) => [k, v.probes]))));
  console.log("segs", Object.entries(segs).map(([k, v]) => k + ":" + v.times.length).join(" "), "errors", errs.length, errs.slice(0, 2).join(" | "));
  await b.close();
})().catch((e) => { console.error("FAIL", e); process.exit(1); });
