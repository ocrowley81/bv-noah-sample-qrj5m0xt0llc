/* Bible Voyage · Noah sample data
   Verses: exact KJV, verified 28 Nov 2026 on Bible Gateway (and 27 Nov 2026 in the build plan).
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
 * Full 24-kind roster with true boarding counts.
 * Fowls board by sevens (14) per Genesis 7:3, including the raven.
 * Creeping things board two each (Aaron, 27 Nov 2026).
 */
export const ROSTER = [
  { id: "ox", name: "Ox", tag: "Clean beast", board: 14, inHunt: true, mark: "hoof", note: "A strong farm animal." },
  { id: "sheep", name: "Sheep", tag: "Clean beast", board: 14, inHunt: true, mark: "hoof", note: "Soft and woolly." },
  { id: "goat", name: "Goat", tag: "Clean beast", board: 14, inHunt: true, mark: "hoof", note: "An ark animal, not a sidekick." },
  { id: "hart", name: "Hart", tag: "Clean beast", board: 14, inHunt: true, mark: "hoof", note: "A deer." },
  { id: "dove", name: "Dove", tag: "Clean fowl", board: 14, inHunt: true, mark: "wing", note: "A story bird, not Pip." },
  { id: "turtledove", name: "Turtledove", tag: "Clean fowl", board: 14, inHunt: false, mark: "wing", note: "Not in this hunt." },
  { id: "camel", name: "Camel", tag: "Unclean beast", board: 2, inHunt: true, mark: "pad", note: "An ark animal, not Jasper." },
  { id: "coney", name: "Coney", tag: "Unclean beast", board: 2, inHunt: false, mark: "pad", note: "Not in this hunt." },
  { id: "hare", name: "Hare", tag: "Unclean beast", board: 2, inHunt: false, mark: "pad", note: "Not in this hunt." },
  { id: "swine", name: "Swine", tag: "Unclean beast", board: 2, inHunt: false, mark: "pad", note: "An ark animal, not a character. Not in this hunt." },
  { id: "lion", name: "Lion", tag: "Unclean beast", board: 2, inHunt: true, mark: "pad", note: "An ark animal, not Ari." },
  { id: "bear", name: "Bear", tag: "Unclean beast", board: 2, inHunt: false, mark: "pad", note: "Not in this hunt." },
  { id: "horse", name: "Horse", tag: "Unclean beast", board: 2, inHunt: false, mark: "pad", note: "Not in this hunt." },
  { id: "ass", name: "Ass", tag: "Unclean beast", board: 2, inHunt: false, mark: "pad", note: "Not in this hunt." },
  { id: "elephant", name: "Elephant", tag: "Unclean beast", board: 2, inHunt: false, mark: "pad", note: "Not in this hunt." },
  { id: "wolf", name: "Wolf", tag: "Unclean beast", board: 2, inHunt: false, mark: "pad", note: "Not in this hunt." },
  { id: "dog", name: "Dog", tag: "Unclean beast", board: 2, inHunt: false, mark: "pad", note: "Not in this hunt." },
  { id: "eagle", name: "Eagle", tag: "Unclean fowl", board: 14, inHunt: false, mark: "wing", note: "Not in this hunt." },
  { id: "raven", name: "Raven", tag: "Unclean fowl", board: 14, inHunt: true, mark: "wing", note: "A story bird, not Pip. Fowls board by sevens." },
  { id: "owl", name: "Owl", tag: "Unclean fowl", board: 14, inHunt: false, mark: "wing", note: "Not in this hunt." },
  { id: "vulture", name: "Vulture", tag: "Unclean fowl", board: 14, inHunt: false, mark: "wing", note: "Not in this hunt." },
  { id: "weasel", name: "Weasel", tag: "Creeping", board: 2, inHunt: false, mark: "pad", note: "Not in this hunt." },
  { id: "mouse", name: "Mouse", tag: "Creeping", board: 2, inHunt: false, mark: "pad", note: "Not in this hunt." },
  { id: "tortoise", name: "Tortoise", tag: "Creeping", board: 2, inHunt: false, mark: "pad", note: "Not in this hunt." }
];

export const TOTAL_KINDS = ROSTER.length;
export const TOTAL_ANIMALS = ROSTER.reduce((n, k) => n + k.board, 0);

export const HUNT_SPOTS = [
  { id: "ox", x: 13, y: 78, s: 1.02, track: "tracks-hoof.webp" },
  { id: "sheep", x: 27, y: 92, s: 1.0, track: "tracks-hoof.webp" },
  { id: "goat", x: 40, y: 74, s: 0.9, track: "tracks-hoof.webp" },
  { id: "hart", x: 52, y: 88, s: 1.08, track: "tracks-hoof.webp" },
  { id: "dove", x: 63, y: 66, s: 0.62, track: "tracks-bird.webp" },
  { id: "camel", x: 73, y: 80, s: 1.1, track: "tracks-hoof.webp" },
  { id: "lion", x: 85, y: 93, s: 1.04, track: "tracks-hoof.webp" },
  { id: "raven", x: 94, y: 70, s: 0.66, track: "tracks-bird.webp" }
];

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
  arrivalDone: false
});

/* Cutout-rig sprite sheets (assets/walk/<id>.webp), Build v7: rows = side / front / back views,
   cols = 12 walk (or flap) frames + 5 idle sway poses (col walkN+2 = neutral). Made by art/tools/rig4.py.
   ax/ay = feet anchor inside a frame; hw = height in world px at the front of the field.
   If an explorer has no rig yet, the game falls back to Juni and says so. */
export const RIGS = {
 "juni": {
  "file": "juni.webp",
  "cols": 17,
  "rows": 3,
  "walkN": 12,
  "idleN": 5,
  "w": 206,
  "h": 413,
  "ax": 0.5,
  "ay": 0.9926,
  "kind": "biped",
  "hw": 235,
  "views": [
   "side",
   "front",
   "back"
  ]
 },
 "ezra": {
  "file": "ezra.webp",
  "cols": 17,
  "rows": 3,
  "walkN": 12,
  "idleN": 5,
  "w": 218,
  "h": 413,
  "ax": 0.5,
  "ay": 0.9925,
  "kind": "biped",
  "hw": 235,
  "views": [
   "side",
   "front",
   "back"
  ]
 },
 "eden": {
  "file": "eden.webp",
  "cols": 17,
  "rows": 3,
  "walkN": 12,
  "idleN": 5,
  "w": 211,
  "h": 412,
  "ax": 0.5,
  "ay": 0.995,
  "kind": "biped",
  "hw": 235,
  "views": [
   "side",
   "front",
   "back"
  ]
 },
 "caleb": {
  "file": "caleb.webp",
  "cols": 17,
  "rows": 3,
  "walkN": 12,
  "idleN": 5,
  "w": 225,
  "h": 413,
  "ax": 0.5,
  "ay": 0.992,
  "kind": "biped",
  "hw": 235,
  "views": [
   "side",
   "front",
   "back"
  ]
 },
 "clara": {
  "file": "clara.webp",
  "cols": 17,
  "rows": 3,
  "walkN": 12,
  "idleN": 5,
  "w": 214,
  "h": 413,
  "ax": 0.5,
  "ay": 0.9926,
  "kind": "biped",
  "hw": 235,
  "views": [
   "side",
   "front",
   "back"
  ]
 },
 "micah": {
  "file": "micah.webp",
  "cols": 17,
  "rows": 3,
  "walkN": 12,
  "idleN": 5,
  "w": 220,
  "h": 413,
  "ax": 0.5,
  "ay": 0.9921,
  "kind": "biped",
  "hw": 235,
  "views": [
   "side",
   "front",
   "back"
  ]
 },
 "mia": {
  "file": "mia.webp",
  "cols": 17,
  "rows": 3,
  "walkN": 12,
  "idleN": 5,
  "w": 220,
  "h": 413,
  "ax": 0.5,
  "ay": 0.9927,
  "kind": "biped",
  "hw": 235,
  "views": [
   "side",
   "front",
   "back"
  ]
 },
 "asher": {
  "file": "asher.webp",
  "cols": 17,
  "rows": 3,
  "walkN": 12,
  "idleN": 5,
  "w": 225,
  "h": 413,
  "ax": 0.5,
  "ay": 0.992,
  "kind": "biped",
  "hw": 235,
  "views": [
   "side",
   "front",
   "back"
  ]
 },
 "abigail": {
  "file": "abigail.webp",
  "cols": 17,
  "rows": 3,
  "walkN": 12,
  "idleN": 5,
  "w": 220,
  "h": 413,
  "ax": 0.5,
  "ay": 0.9923,
  "kind": "biped",
  "hw": 235,
  "views": [
   "side",
   "front",
   "back"
  ]
 },
 "clover": {
  "file": "clover.webp",
  "cols": 17,
  "rows": 3,
  "walkN": 12,
  "idleN": 5,
  "w": 224,
  "h": 308,
  "ax": 0.5,
  "ay": 0.9827,
  "kind": "quad",
  "hw": 125,
  "views": [
   "side",
   "front",
   "back"
  ]
 },
 "olive": {
  "file": "olive.webp",
  "cols": 17,
  "rows": 3,
  "walkN": 12,
  "idleN": 5,
  "w": 234,
  "h": 307,
  "ax": 0.5,
  "ay": 0.9938,
  "kind": "quad",
  "hw": 140,
  "views": [
   "side",
   "front",
   "back"
  ]
 },
 "jasper": {
  "file": "jasper.webp",
  "cols": 17,
  "rows": 3,
  "walkN": 12,
  "idleN": 5,
  "w": 269,
  "h": 337,
  "ax": 0.5,
  "ay": 0.9942,
  "kind": "quad",
  "hw": 165,
  "views": [
   "side",
   "front",
   "back"
  ]
 },
 "ari": {
  "file": "ari.webp",
  "cols": 17,
  "rows": 3,
  "walkN": 12,
  "idleN": 5,
  "w": 288,
  "h": 307,
  "ax": 0.5,
  "ay": 0.9937,
  "kind": "quad",
  "hw": 120,
  "views": [
   "side",
   "front",
   "back"
  ]
 },
 "bo": {
  "file": "bo.webp",
  "cols": 17,
  "rows": 3,
  "walkN": 12,
  "idleN": 5,
  "w": 284,
  "h": 267,
  "ax": 0.5,
  "ay": 0.991,
  "kind": "quad",
  "hw": 118,
  "views": [
   "side",
   "front",
   "back"
  ]
 },
 "pip": {
  "file": "pip.webp",
  "cols": 17,
  "rows": 3,
  "walkN": 12,
  "idleN": 5,
  "w": 268,
  "h": 208,
  "ax": 0.5,
  "ay": 0.9624,
  "kind": "bird",
  "hw": 78,
  "views": [
   "side",
   "front",
   "back"
  ]
 },
 "penny": {
  "file": "penny.webp",
  "cols": 17,
  "rows": 3,
  "walkN": 12,
  "idleN": 5,
  "w": 248,
  "h": 196,
  "ax": 0.5,
  "ay": 0.9576,
  "kind": "bird",
  "hw": 72,
  "views": [
   "side",
   "front",
   "back"
  ]
 }
};
