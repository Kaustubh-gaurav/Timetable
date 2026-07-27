/* Everything the student marks lives in this device's browser storage.
   No account, no server, nothing leaves the phone.                    */

const STORE_KEY = "timetable.v1";

function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const s = raw ? JSON.parse(raw) : {};
    return { marks: s.marks || {}, quoteSeen: s.quoteSeen || "", name: s.name || "", noInstall: !!s.noInstall };
  } catch (e) {
    return { marks: {}, quoteSeen: "", name: "", noInstall: false };
  }
}

function saveStore(s) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(s));
  } catch (e) {
    /* private mode or storage full. The app still works, it just forgets. */
  }
}

let STORE = loadStore();

/* One class on one date. Subject plus start time keeps it unique even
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

/* Asked on the very first open, then kept forever. */
function getName() { return STORE.name; }
function setName(n) { STORE.name = String(n || "").trim().slice(0, 24); saveStore(STORE); }

function getNoInstall() { return STORE.noInstall; }
function setNoInstall() { STORE.noInstall = true; saveStore(STORE); }

function getQuoteSeen() { return STORE.quoteSeen; }
function setQuoteSeen(dateISO) { STORE.quoteSeen = dateISO; saveStore(STORE); }
