/* Everything the student marks, edits or uploads lives in this device's
   browser storage. No account, no server, nothing leaves the phone.    */

const STORE_KEY = "timetable.v1";

function blankStore() {
  return {
    marks: {},        // attendance, one entry per class you marked
    quoteSeen: "",
    name: "",
    noInstall: false,
    photo: "",        // profile picture, a data url. Empty means the shipped one.
    tile: "",         // the picture tile on the home screen. Empty means the frog.
    stickers: [],     // pictures uploaded as stickers, kept so they can be reused
    subjects: null,   // this device's copy of the papers. Null until taken.
    timetable: null,  // this device's copy of the weekly grid. Null until taken.
    except: {},       // one off changes to a single date
    builtFrom: 0,     // which CONFIG.timetableVersion this copy was taken from
    seq: 1,           // counter behind class ids
  };
}

function loadStore() {
  const b = blankStore();
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const s = raw ? JSON.parse(raw) : {};
    return {
      marks: s.marks || b.marks,
      quoteSeen: s.quoteSeen || "",
      name: s.name || "",
      noInstall: !!s.noInstall,
      photo: s.photo || "",
      tile: s.tile || "",
      stickers: Array.isArray(s.stickers) ? s.stickers : [],
      subjects: s.subjects || null,
      timetable: s.timetable || null,
      except: s.except || {},
      builtFrom: s.builtFrom || 0,
      seq: s.seq || 1,
    };
  } catch (e) {
    return b;
  }
}

/* Stickers and profile pictures are stored inline, so a save can now
   genuinely run out of room. Callers that write pictures check this. */
function saveStore(s) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(s || STORE));
    return true;
  } catch (e) {
    /* private mode, or storage full. The app still works, it just forgets. */
    return false;
  }
}

let STORE = loadStore();

/* Ids only have to be unique on this device and never leave it. */
function nextId() {
  STORE.seq = (STORE.seq || 1) + 1;
  return "c" + STORE.seq;
}

/* ---------------- attendance ----------------
   One class on one date. Subject plus start time keeps it unique even
   when the same subject appears twice in a day.                       */
function markKey(dateISO, cls) {
  return dateISO + "|" + cls.subject + "|" + cls.start;
}

function getMark(dateISO, cls) {
  return STORE.marks[markKey(dateISO, cls)] || null;
}

function setMark(dateISO, cls, value) {
  const k = markKey(dateISO, cls);
  if (value) STORE.marks[k] = value;
  else delete STORE.marks[k];
  saveStore(STORE);
}

/* Attendance is counted only from classes you actually marked.
   An unmarked class is unknown, not an absence.                       */
function statsForSubject(subjectKey) {
  let present = 0, total = 0;
  for (const k in STORE.marks) {
    if (k.split("|")[1] !== subjectKey) continue;
    total++;
    if (STORE.marks[k] === "present") present++;
  }
  return { present, total, pct: total ? Math.round((present / total) * 100) : null };
}

function overallStats() {
  let present = 0, total = 0;
  for (const k in STORE.marks) {
    total++;
    if (STORE.marks[k] === "present") present++;
  }
  return { present, total, pct: total ? Math.round((present / total) * 100) : null };
}

/* ---------------- one off changes ----------------
   A class that was cancelled, moved or shifted rooms on one date only.
   The weekly grid is left alone, so next week is unaffected.          */
function exKey(dateISO, id) { return dateISO + "|" + id; }

function getEx(dateISO, id) { return STORE.except[exKey(dateISO, id)] || null; }

function setEx(dateISO, id, patch) {
  const k = exKey(dateISO, id);
  if (patch) STORE.except[k] = patch;
  else delete STORE.except[k];
  return saveStore(STORE);
}

/* When a weekly slot is deleted its one off changes are dead weight. */
function dropExceptionsFor(id) {
  for (const k in STORE.except) {
    if (k.slice(k.indexOf("|") + 1) === id) delete STORE.except[k];
  }
}

/* ---------------- profile ---------------- */
function getName() { return STORE.name; }
function setName(n) { STORE.name = String(n || "").trim().slice(0, 24); return saveStore(STORE); }

function getPhoto() { return STORE.photo; }
function setPhoto(dataUrl) { STORE.photo = dataUrl || ""; return saveStore(STORE); }

function getTile() { return STORE.tile; }
function setTile(dataUrl) { STORE.tile = dataUrl || ""; return saveStore(STORE); }

/* ---------------- the sticker drawer ----------------
   A picture uploaded as a sticker is kept, so it can be put on a second
   class without being uploaded again. Bounded, because these are the
   biggest thing in storage by far.                                   */
const STICKER_LIMIT = 24;

function getStickers() { return STORE.stickers; }

function addSticker(dataUrl) {
  if (!dataUrl || String(dataUrl).indexOf("data:") !== 0) return true;
  if (STORE.stickers.indexOf(dataUrl) >= 0) return true;
  STORE.stickers.unshift(dataUrl);
  /* The oldest ones fall off the end rather than filling the device up.
     Any class still wearing one keeps it, since the class holds its own
     copy of the string. */
  if (STORE.stickers.length > STICKER_LIMIT) STORE.stickers.length = STICKER_LIMIT;
  return saveStore(STORE);
}

/* Deleting takes it off every class using it too, otherwise it would sit
   there on screen with no way left to change it. */
function removeSticker(dataUrl) {
  const i = STORE.stickers.indexOf(dataUrl);
  if (i >= 0) STORE.stickers.splice(i, 1);
  const subs = STORE.subjects || {};
  for (const k in subs) if (subs[k].sticker === dataUrl) subs[k].sticker = "";
  if (STORE.tile === dataUrl) STORE.tile = "";
  return saveStore(STORE);
}

function getNoInstall() { return STORE.noInstall; }
function setNoInstall() { STORE.noInstall = true; saveStore(STORE); }

function getQuoteSeen() { return STORE.quoteSeen; }
function setQuoteSeen(dateISO) { STORE.quoteSeen = dateISO; saveStore(STORE); }
