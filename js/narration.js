/* Bible Voyage · Noah sample · narration manifest (v9)
   One entry per narrated line:
     id    – stable line id (also the audio file name)
     text  – the exact words on screen when the line plays (captions never change for narration)
     speak – what the narrator reads, when it differs from the screen (verse references said aloud)
     file  – the audio file, same-origin, precached for offline play
     ready – true once the ElevenLabs file (Desiree, mono 64 kbps) is generated and checked; a line set to false stays silent
   Scripture is exact KJV. Everything else is warm, simple wording for ages 4–10.
   The full script for review lives in /workspace/bible-voyage/narration-script.md. */
import { VERSES, ROSTER, HUNT_ORDER } from "./data.js?v=10.4.3";
import { WORLD } from "./world-data.js?v=10.4.3";

const L = (id, text, speak, scene) => ({ id, text, speak: speak || text, file: `assets/voice/${id}.mp3`, ready: true, scene });
const ref = (r) => r.replace(/^Genesis (\d+):(\d+)$/, (_, c, v) => `Genesis ${NUM[c] || c}, verse ${NUM[v] || v}.`);
const NUM = { 3: "three", 6: "six", 7: "seven", 16: "sixteen", 22: "twenty-two" };
const kind = (id) => ROSTER.find((k) => k.id === id);
export const HINT_ZONE = (name) => `hint-${name.replace(/^the /, "").replace(/\s+/g, "-")}`;

export const NARRATION = [
  // story card (the first screen after picking a friend)
  L("story-intro", "God told Noah to build a big ark. Noah did everything God said.", null, "Story card"),
  L("verse-gen622", VERSES.gen622.text, `${ref(VERSES.gen622.ref)} ${VERSES.gen622.text}`, "Story card verse (also on the stamp page)"),
  // the hunt
  L("hunt-start-tap", "Follow the tracks to find each animal. Tap where you want to walk.", null, "Hunt opens (phones and tablets)"),
  L("hunt-start-click", "Follow the tracks to find each animal. Click where you want to walk.", null, "Hunt opens (computers)"),
  L("welcome-back", "Welcome back. Find the rest of the tracks.", null, "Continue a saved hunt"),
  ...WORLD.zones.map((z) => L(HINT_ZONE(z.name), `Your friend spotted tracks in ${z.name}. Follow the arrow, then the glowing prints.`, null, "Hint button")),
  // finds and the parade
  ...HUNT_ORDER.map((id) => { const k = kind(id); return L(`find-${id}`, `You found the ${k.name.toLowerCase()}! ${k.kid}`, null, `Find: ${k.name}`); }),   // v9.5: no verse wording on finds (Aaron); by sevens / by two stays in the grown-ups table
  L("mate-joins", "Here comes its mate! The male and the female.", null, "A mate joins after a find"),
  L("parade-tip", "Your animals will follow you. Find them all, then lead them home to the ark.", null, "After the first pair joins"),
  L("all-found", "You found every animal! Lead them home to the ark.", null, "Last animal found"),
  L("hint-home", "Lead the animals home to the ark. Follow the arrow.", null, "Hint button after all are found"),
  L("at-ark", "Noah is waiting at the ark. Here they come!", null, "Reaching the ark"),
  L("pair-in", "Two and two, in they go!", null, "The first pair starts up the ramp (once)"),
  L("noah-in", "Now Noah goes in too.", null, "Noah walks up last"),
  // v10.1: a silent caption (no recording yet): shown while Noah and his family climb the ramp together. Exact KJV, Genesis 7:7.
  { ...L("family-in", VERSES.gen77.text, `${ref(VERSES.gen77.ref)} ${VERSES.gen77.text}`, "Noah and his family go in together (silent caption, not recorded)"), ready: false },
  L("verse-gen716", VERSES.gen716.text, `${ref(VERSES.gen716.ref)} ${VERSES.gen716.text.replace("LORD", "Lord")}`, "The door shuts"),
  L("all-safe", "They are all safe in the ark! Stamp your passport.", null, "Stamp card"),
  // passport stamp
  L("stamp", "You did it! You found every animal in Noah’s land.", null, "Passport stamp page")
];
export const LINE = Object.fromEntries(NARRATION.map((l) => [l.id, l]));
