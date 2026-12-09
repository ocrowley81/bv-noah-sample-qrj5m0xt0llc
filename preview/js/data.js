/* Bible Voyage · Noah sample data
   Verses: exact KJV, verified 28 Nov 2026 on Bible Gateway (and 27 Nov 2026 in the build plan); v9 adds Genesis 7:16, checked 4 Dec 2026 on Bible Gateway.
   The 24-kind roster is a playable stand-in, not a list named in Genesis. */

export const SAVE_KEY = "bible-voyage-noah-sample";

export const VERSES = {
  gen614_16: {
    ref: "Genesis 6:14–16",
    text: "Make thee an ark of gopher wood; rooms shalt thou make in the ark, and shalt pitch it within and without with pitch. And this is the fashion which thou shalt make it of: The length of the ark shall be three hundred cubits, the breadth of it fifty cubits, and the height of it thirty cubits. A window shalt thou make to the ark, and in a cubit shalt thou finish it above; and the door of the ark shalt thou set in the side thereof; with lower, second, and third stories shalt thou make it."
  },
  gen622: {
    ref: "Genesis 6:22",
    text: "Thus did Noah; according to all that God commanded him, so did he."
  },
  gen77: {
    ref: "Genesis 7:7",
    text: "And Noah went in, and his sons, and his wife, and his sons’ wives with him, into the ark, because of the waters of the flood."
  },
  gen716: {
    ref: "Genesis 7:16",
    text: "And they that went in, went in male and female of all flesh, as God had commanded him: and the LORD shut him in."
  },
  gen72_3: {
    ref: "Genesis 7:2–3",
    text: "Of every clean beast thou shalt take to thee by sevens, the male and his female: and of beasts that are not clean by two, the male and his female. Of fowls also of the air by sevens, the male and the female; to keep seed alive upon the face of all the earth."
  },
  ps119105: {
    ref: "Psalm 119:105",
    text: "Thy word is a lamp unto my feet, and a light unto my path."
  }
};

export const EXPLORERS = [
  { id: "juni", name: "Juni", file: "explorer_juni.jpg", line: "The pathfinder who found the Lamplight Compass." },
  { id: "ezra", name: "Ezra", file: "explorer_ezra.jpg", line: "The careful map-keeper." },
  { id: "eden", name: "Eden", file: "explorer_eden.jpg", line: "The animal friend." },
  { id: "caleb", name: "Caleb", file: "explorer_caleb.jpg", line: "The brave heart." },
  { id: "clara", name: "Clara", file: "explorer_clara.jpg", line: "The light-bearer." },
  { id: "micah", name: "Micah", file: "explorer_micah.jpg", line: "The curious scout." },
  { id: "mia", name: "Mia", file: "explorer_mia.jpg", line: "The kind helper." },
  { id: "asher", name: "Asher", file: "explorer_asher.jpg", line: "The joyful spark." },
  { id: "abigail", name: "Abigail", file: "explorer_abigail.jpg", line: "The wise planner." }
];

export const SIDEKICKS = [
  { id: "pip", name: "Pip", kind: "dove", file: "sidekick_pip.jpg", line: "Hint helper who flies ahead." },
  { id: "clover", name: "Clover", kind: "lamb", file: "sidekick_clover.jpg", line: "Brave but shy." },
  { id: "olive", name: "Olive", kind: "colt", file: "sidekick_olive.jpg", line: "A patient, eager young colt." },
  { id: "penny", name: "Penny", kind: "sparrow", file: "sidekick_penny.jpg", line: "Tiny and brave." },
  { id: "jasper", name: "Jasper", kind: "camel calf", file: "sidekick_jasper.jpg", line: "A long-walk pal." },
  { id: "ari", name: "Ari", kind: "lion cub", file: "sidekick_lion.jpg", line: "Brave and loyal." },
  { id: "bo", name: "Bo", kind: "bear cub", file: "sidekick_bear.jpg", line: "A gentle little protector." }
];

/** First hunt (locked): eight kinds on screen. */
export const HUNT_ORDER = ["ox", "sheep", "goat", "hart", "dove", "camel", "lion", "raven"];

/**
 * 24-kind play roster (names are for play; Genesis does not list them).
 * v8: children see only the verse's own words ("by sevens" / "by two", Genesis 7:2-3; creeping things
 * "two and two", Genesis 7:8-9). The "draft" clean / not clean column and any pair counts wait on the
 * pastor's ruling and appear only in the grown-ups area.
 */
export const ROSTER = [
  { id: "ox", name: "Ox", group: "Beast", draft: "Clean", verse: "by sevens", inHunt: true, mark: "hoof", note: "A strong farm animal.", kid: "A strong farm animal." },
  { id: "sheep", name: "Sheep", group: "Beast", draft: "Clean", verse: "by sevens", inHunt: true, mark: "hoof", note: "Soft and woolly.", kid: "Soft and woolly." },
  { id: "goat", name: "Goat", group: "Beast", draft: "Clean", verse: "by sevens", inHunt: true, mark: "hoof", note: "An ark animal, not a sidekick.", kid: "It loves to climb the rocky hills." },
  { id: "hart", name: "Hart", group: "Beast", draft: "Clean", verse: "by sevens", inHunt: true, mark: "hoof", note: "A deer.", kid: "A hart is a deer, quick and gentle." },
  { id: "dove", name: "Dove", group: "Fowl", draft: "Clean", verse: "by sevens", inHunt: true, mark: "wing", note: "A story bird, not Pip.", kid: "A gentle white bird." },
  { id: "turtledove", name: "Turtledove", group: "Fowl", draft: "Clean", verse: "by sevens", inHunt: false, mark: "wing", note: "Not in this hunt." },
  { id: "camel", name: "Camel", group: "Beast", draft: "Not clean", verse: "by two", inHunt: true, mark: "pad", note: "An ark animal, not Jasper.", kid: "Tall, with a hump on its back." },
  { id: "coney", name: "Coney", group: "Beast", draft: "Not clean", verse: "by two", inHunt: false, mark: "pad", note: "Not in this hunt." },
  { id: "hare", name: "Hare", group: "Beast", draft: "Not clean", verse: "by two", inHunt: false, mark: "pad", note: "Not in this hunt." },
  { id: "swine", name: "Swine", group: "Beast", draft: "Not clean", verse: "by two", inHunt: false, mark: "pad", note: "An ark animal, not a character. Not in this hunt." },
  { id: "lion", name: "Lion", group: "Beast", draft: "Not clean", verse: "by two", inHunt: true, mark: "pad", note: "An ark animal, not Ari.", kid: "Big and brave, with a golden mane." },
  { id: "bear", name: "Bear", group: "Beast", draft: "Not clean", verse: "by two", inHunt: false, mark: "pad", note: "Not in this hunt." },
  { id: "horse", name: "Horse", group: "Beast", draft: "Not clean", verse: "by two", inHunt: false, mark: "pad", note: "Not in this hunt." },
  { id: "ass", name: "Ass", group: "Beast", draft: "Not clean", verse: "by two", inHunt: false, mark: "pad", note: "Not in this hunt." },
  { id: "elephant", name: "Elephant", group: "Beast", draft: "Not clean", verse: "by two", inHunt: false, mark: "pad", note: "Not in this hunt." },
  { id: "wolf", name: "Wolf", group: "Beast", draft: "Not clean", verse: "by two", inHunt: false, mark: "pad", note: "Not in this hunt." },
  { id: "dog", name: "Dog", group: "Beast", draft: "Not clean", verse: "by two", inHunt: false, mark: "pad", note: "Not in this hunt." },
  { id: "eagle", name: "Eagle", group: "Fowl", draft: "Not clean", verse: "by sevens", inHunt: false, mark: "wing", note: "Not in this hunt." },
  { id: "raven", name: "Raven", group: "Fowl", draft: "Not clean", verse: "by sevens", inHunt: true, mark: "wing", note: "A story bird, not Pip.", kid: "A clever black bird." },
  { id: "owl", name: "Owl", group: "Fowl", draft: "Not clean", verse: "by sevens", inHunt: false, mark: "wing", note: "Not in this hunt." },
  { id: "vulture", name: "Vulture", group: "Fowl", draft: "Not clean", verse: "by sevens", inHunt: false, mark: "wing", note: "Not in this hunt." },
  { id: "weasel", name: "Weasel", group: "Creeping thing", draft: "—", verse: "two and two", inHunt: false, mark: "pad", note: "Not in this hunt." },
  { id: "mouse", name: "Mouse", group: "Creeping thing", draft: "—", verse: "two and two", inHunt: false, mark: "pad", note: "Not in this hunt." },
  { id: "tortoise", name: "Tortoise", group: "Creeping thing", draft: "—", verse: "two and two", inHunt: false, mark: "pad", note: "Not in this hunt." }
];

/** Items that conflict with Aaron's Nov 27 plan. Listed for him in the grown-ups area; not changed. */
export function kindById(id) {
  return ROSTER.find((k) => k.id === id);
}

export function explorerById(id) {
  return EXPLORERS.find((e) => e.id === id) || EXPLORERS[0];
}

export function sidekickById(id) {
  return SIDEKICKS.find((s) => s.id === id) || SIDEKICKS[0];
}

export const defaultSave = () => ({
  v: 1,
  explorer: null,
  sidekick: null,
  found: [],
  stamp: false,
  ageBand: "little",
  captions: true,
  reducedMotion: false,
  sound: true,
  arrivalDone: false,
  boarded: false   // v9: the pairs and Noah are in the ark (the stamp comes next)
});

/* Cutout-rig sprite sheets (assets/walk/<id>.webp), Build v7: rows = side / front / back views,
   cols = 12 walk (or flap) frames + 5 idle sway poses (col walkN+2 = neutral). Made by art/tools/rig4.py.
   ax/ay = feet anchor inside a frame; hw = height in world px at the front of the field.
   If an explorer has no rig yet, the game falls back to Juni and says so. */
export const RIGS = {"juni":{"file":"juni.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":220,"h":426,"ax":0.5,"ay":0.9771,"kind":"biped","hw":235,"views":["side","front","back"]},"ezra":{"file":"ezra.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":262,"h":425,"ax":0.5,"ay":0.9786,"kind":"biped","hw":235,"views":["side","front","back"]},"eden":{"file":"eden.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":264,"h":429,"ax":0.5,"ay":0.9704,"kind":"biped","hw":235,"views":["side","front","back"]},"caleb":{"file":"caleb.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":269,"h":425,"ax":0.5,"ay":0.9781,"kind":"biped","hw":235,"views":["side","front","back"]},"clara":{"file":"clara.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":235,"h":428,"ax":0.5,"ay":0.9739,"kind":"biped","hw":235,"views":["side","front","back"]},"micah":{"file":"micah.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":264,"h":425,"ax":0.5,"ay":0.9782,"kind":"biped","hw":235,"views":["side","front","back"]},"mia":{"file":"mia.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":218,"h":428,"ax":0.5,"ay":0.9731,"kind":"biped","hw":235,"views":["side","front","back"]},"asher":{"file":"asher.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":269,"h":425,"ax":0.5,"ay":0.9781,"kind":"biped","hw":235,"views":["side","front","back"]},"abigail":{"file":"abigail.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":222,"h":429,"ax":0.5,"ay":0.9715,"kind":"biped","hw":235,"views":["side","front","back"]},"clover":{"file":"clover.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":268,"h":320,"ax":0.5,"ay":0.9646,"kind":"quad","hw":125,"views":["side","front","back"]},"olive":{"file":"olive.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":280,"h":319,"ax":0.5,"ay":0.9752,"kind":"quad","hw":140,"views":["side","front","back"]},"jasper":{"file":"jasper.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":321,"h":349,"ax":0.5,"ay":0.9772,"kind":"quad","hw":165,"views":["side","front","back"]},"ari":{"file":"ari.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":344,"h":319,"ax":0.5,"ay":0.9751,"kind":"quad","hw":120,"views":["side","front","back"]},"bo":{"file":"bo.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":338,"h":279,"ax":0.5,"ay":0.9699,"kind":"quad","hw":118,"views":["side","front","back"]},"pip":{"file":"pip.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":320,"h":220,"ax":0.5,"ay":0.9371,"kind":"bird","hw":78,"views":["side","front","back"]},"penny":{"file":"penny.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":296,"h":208,"ax":0.5,"ay":0.9312,"kind":"bird","hw":72,"views":["side","front","back"]},"ox":{"file":"ox.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":303,"h":242,"ax":0.5,"ay":0.956,"kind":"quad","hw":150,"views":["side","front","back"],"stride":0.3086},"sheep":{"file":"sheep.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":226,"h":241,"ax":0.5,"ay":0.9629,"kind":"quad","hw":125,"views":["side","front","back"],"stride":0.2573},"goat":{"file":"goat.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":265,"h":242,"ax":0.5,"ay":0.959,"kind":"quad","hw":130,"views":["side","front","back"],"stride":0.2731},"hart":{"file":"hart.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":230,"h":254,"ax":0.5,"ay":0.9709,"kind":"quad","hw":150,"views":["side","front","back"],"stride":0.2836},"camel":{"file":"camel.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":261,"h":266,"ax":0.5,"ay":0.9551,"kind":"quad","hw":165,"views":["side","front","back"],"stride":0.3286},"lion":{"file":"lion.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":264,"h":240,"ax":0.5,"ay":0.9657,"kind":"quad","hw":135,"views":["side","front","back"],"stride":0.2881},"dove":{"file":"dove.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":232,"h":163,"ax":0.5,"ay":0.9314,"kind":"bird","hw":78,"views":["side","front","back"]},"raven":{"file":"raven.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":227,"h":160,"ax":0.5,"ay":0.9348,"kind":"bird","hw":80,"views":["side","front","back"]},"noah":{"file":"noah.webp","cols":17,"rows":3,"walkN":12,"idleN":5,"w":303,"h":434,"ax":0.5,"ay":0.9595,"kind":"biped","hw":235,"views":["side","front","back"],"stride":0.3046}};
