/* ============================================================
   The timetable the app actually reads, plus the small helpers
   everything else shares.

   data.js holds the timetable the app ships with. On first open the app
   takes a copy of it into this device's storage, and from then on every
   read and every edit goes through that copy. data.js is never written
   to, so "Restore the original" is only ever throwing the copy away.
   ============================================================ */

const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEK_ORDER = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const MONTHS = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];

/* Each of these needs a matching --<name>-bg and --<name>-ink in the
   stylesheet. Adding one here without adding those leaves a class with
   no colour at all.                                                   */
const COLORS = ["violet", "blue", "green", "yellow", "peach", "mint",
  "pink", "lime", "cyan", "indigo", "sand"];

const $ = (sel) => document.querySelector(sel);

/* Class names, teachers and rooms are typed by the student now, so every
   one of them has to be escaped on the way into the page. */
function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/* ---------------- time helpers ---------------- */
const toMin = (hhmm) => {
  const [h, m] = String(hhmm || "0:00").split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};
const fromMin = (n) => String(Math.floor(n / 60) % 24).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0");
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const isoDate = (d) =>
  d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const parseISO = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
const sameDay = (a, b) => isoDate(a) === isoDate(b);
const addDays = (d, n) => { const c = new Date(d); c.setDate(c.getDate() + n); return c; };

/* The source timetable uses a 12 hour clock, so the app does too. */
const bare12 = (hhmm) => {
  let [h, m] = String(hhmm || "0:00").split(":").map(Number);
  h = h % 12 || 12;
  return h + ":" + String(m || 0).padStart(2, "0");
};
const meridiem = (hhmm) => (Number(String(hhmm || "0").split(":")[0]) >= 12 ? "pm" : "am");
const fmt12 = (hhmm) => bare12(hhmm) + " " + meridiem(hhmm);

function fmtRange(start, end) {
  return meridiem(start) === meridiem(end)
    ? bare12(start) + " to " + bare12(end) + " " + meridiem(end)
    : fmt12(start) + " to " + fmt12(end);
}

function humanDuration(mins) {
  const h = Math.floor(mins / 60), m = mins % 60;
  if (h && m) return h + "h " + m + "m";
  if (h) return h + (h === 1 ? " hour" : " hours");
  return m + " min";
}

function dateLabel(date) {
  const today = new Date();
  if (sameDay(date, today)) return "today";
  if (sameDay(date, addDays(today, -1))) return "yesterday";
  if (sameDay(date, addDays(today, 1))) return "tomorrow";
  return DAY_LONG[date.getDay()] + " " + date.getDate() + " " + MONTHS[date.getMonth()];
}

/* ---------------- drawing helpers ---------------- */
function tone(color) {
  return "background:var(--" + color + "-bg);color:var(--" + color + "-ink);";
}
const icon = (name, cls) => '<svg class="ic' + (cls ? " " + cls : "") + '"><use href="#ic-' + name + '"></use></svg>';

/* A sticker is one of three things: a file that ships with the app, a
   picture the student uploaded, or an emoji they picked. */
function art(sticker) {
  const s = String(sticker || "");
  if (!s) return "";
  if (/^(img\/|icons\/|data:)/.test(s)) return '<img class="sticker" src="' + esc(s) + '" alt="" loading="lazy">';
  return '<span class="sticker sticker-emoji">' + esc(s) + "</span>";
}

/* ---------------- the drawings that ship with the app ----------------
   One per paper in data.js, at img/subjects/<key>.png. internship has no
   drawing yet, so it is deliberately not in this list: naming a file that
   is not there would put a broken image on a card.                     */
const SHIPPED_STICKERS = ["psychotherapy", "dreams", "cultural", "research", "dissertation"]
  .map((k) => "img/subjects/" + k + ".png");

const normName = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");

/* An imported timetable writes its own subject names, and a department
   file tends to bury the real one in a line of section codes. Matching
   loosely means "Psychotherapeutic Interventions IB Sec-A:106" still
   finds the drawing that was made for it. */
function shippedStickerFor(name) {
  const want = normName(name);
  if (!want) return "";
  for (const key in SUBJECTS) {
    const path = "img/subjects/" + key + ".png";
    if (SHIPPED_STICKERS.indexOf(path) < 0) continue;
    const shipped = normName(SUBJECTS[key].name);
    if (!shipped) continue;
    if (want === shipped) return path;
    if (shipped.length >= 8 && (want.indexOf(shipped) >= 0 || shipped.indexOf(want) >= 0)) return path;
  }
  return "";
}

/* ---------------- this device's copy ---------------- */
function subjects() { return STORE.subjects || SUBJECTS; }
function grid() { return STORE.timetable || TIMETABLE; }

/* Takes this device's copy of the shipped timetable. Runs on a first
   open, and again whenever CONFIG.timetableVersion goes up, which is how
   a corrected timetable reaches phones that are already carrying one.
   Everything downstream can then assume every class has an id.

   A bump does overwrite whatever the student had, edits included. That is
   the point of it, and why it is a number somebody has to raise on
   purpose rather than something that happens on every deploy. What they
   cannot get back is protected: attendance, their name, their pictures
   and their sticker drawer all live elsewhere and are not touched. */
function ownTimetable() {
  const version = CONFIG.timetableVersion || 1;
  if (STORE.timetable && STORE.subjects && STORE.builtFrom === version) return;
  const subs = {};
  for (const k in SUBJECTS) {
    subs[k] = Object.assign({ sticker: "img/subjects/" + k + ".png" }, SUBJECTS[k]);
  }
  const week = {};
  DAY_KEYS.forEach((d) => {
    week[d] = (TIMETABLE[d] || []).map((c) => Object.assign({ id: nextId() }, c));
  });
  STORE.subjects = subs;
  STORE.timetable = week;
  /* Every class just got a new id, so any one off change still stored is
     pointing at a class that no longer exists. */
  STORE.except = {};
  STORE.builtFrom = version;
  saveStore(STORE);
}

function subjectOf(cls) {
  return subjects()[cls.subject] ||
    { name: cls.subject, code: "", color: "blue", sticker: "" };
}

/* ---------------- reading the week ----------------
   A one off change is folded in here, so nothing else has to know that
   exceptions exist. A cancelled class is still returned, flagged off,
   because a student needs to see that it was cancelled.               */
function classesOn(date) {
  const iso = isoDate(date);
  const list = (grid()[DAY_KEYS[date.getDay()]] || []).map((c) => {
    const ex = getEx(iso, c.id);
    return ex ? Object.assign({}, c, ex) : c;
  });
  return list.sort((a, b) => toMin(a.start) - toMin(b.start) || (a.id > b.id ? 1 : -1));
}

/* What is actually on: cancellations do not count as classes. */
const liveClasses = (list) => list.filter((c) => !c.off);

function findClass(id) {
  const week = grid();
  for (const d of DAY_KEYS) {
    const i = (week[d] || []).findIndex((c) => c.id === id);
    if (i >= 0) return { day: d, index: i, cls: week[d][i] };
  }
  return null;
}

/* ---------------- subjects ---------------- */
function slugify(name) {
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32) || "class";
}

/* Two classes with the same name are the same paper, so they share a
   colour, a code and a sticker, and their attendance adds up together. */
function subjectKeyFor(name) {
  const subs = subjects();
  const wanted = String(name).trim().toLowerCase();
  for (const k in subs) if (String(subs[k].name).trim().toLowerCase() === wanted) return k;

  let key = slugify(name), n = 2;
  while (subs[key]) key = slugify(name) + "-" + n++;
  const used = Object.keys(subs).length;
  subs[key] = { name: String(name).trim(), code: "", color: COLORS[used % COLORS.length], sticker: "" };
  return key;
}

function updateSubject(key, patch) {
  const subs = subjects();
  if (subs[key]) Object.assign(subs[key], patch);
  return saveStore(STORE);
}

/* ---------------- editing the week ---------------- */
function addClass(dayKey, fields) {
  ownTimetable();
  const cls = Object.assign({ id: nextId() }, fields);
  const week = grid();
  week[dayKey] = week[dayKey] || [];
  week[dayKey].push(cls);
  saveStore(STORE);
  return cls;
}

/* Changing the day moves the class rather than copying it. */
function updateClass(id, dayKey, fields) {
  ownTimetable();
  const found = findClass(id);
  if (!found) return null;
  const week = grid();
  const cls = Object.assign(found.cls, fields);
  if (dayKey && dayKey !== found.day) {
    week[found.day].splice(found.index, 1);
    week[dayKey] = week[dayKey] || [];
    week[dayKey].push(cls);
  }
  saveStore(STORE);
  return cls;
}

function removeClass(id) {
  ownTimetable();
  const found = findClass(id);
  if (!found) return false;
  grid()[found.day].splice(found.index, 1);
  dropExceptionsFor(id);
  saveStore(STORE);
  return true;
}

/* ---------------- replacing the lot ----------------
   Used by the importer. A paper that already exists by name keeps its
   colour and its sticker, so a re-import does not scramble the look. */
function replaceTimetable(entries) {
  const old = subjects();
  const subs = {};
  const week = {};
  DAY_KEYS.forEach((d) => { week[d] = []; });

  STORE.seq = STORE.seq || 1;

  entries.forEach((e) => {
    const name = String(e.name || "").trim();
    if (!name || !e.start || !e.end || !week[e.day]) return;

    let key = null;
    for (const k in subs) if (subs[k].name.toLowerCase() === name.toLowerCase()) { key = k; break; }
    if (!key) {
      let prev = null;
      for (const k in old) if (String(old[k].name).toLowerCase() === name.toLowerCase()) { prev = old[k]; key = k; break; }
      if (!key) { key = slugify(name); let n = 2; while (subs[key]) key = slugify(name) + "-" + n++; }
      /* A shared timetable brings its own colours and stickers. A file
         never does, so those fall back to whatever this device already
         used for a paper of that name, then to the next colour along. */
      subs[key] = {
        name,
        code: e.code || (prev && prev.code) || "",
        color: e.color || (prev && prev.color) || COLORS[Object.keys(subs).length % COLORS.length],
        sticker: e.sticker || (prev && prev.sticker) || shippedStickerFor(name),
      };
    }
    if (e.code && !subs[key].code) subs[key].code = e.code;

    week[e.day].push({
      id: nextId(),
      subject: key,
      start: e.start,
      end: e.end,
      teacher: e.teacher || "",
      room: e.room || "",
      practicum: !!e.practicum,
    });
  });

  STORE.subjects = subs;
  STORE.timetable = week;
  STORE.except = {};

  /* A picture that arrived on a shared timetable goes into the drawer too,
     so it can be reused on other classes like any uploaded one. */
  for (const k in subs) addSticker(subs[k].sticker);

  return saveStore(STORE);
}
