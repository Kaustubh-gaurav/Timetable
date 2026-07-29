/* ============================================================
   Rendering and behaviour. You should not need to edit this.
   ============================================================ */

const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];

const $ = (sel) => document.querySelector(sel);

/* ---------------- time helpers ---------------- */
const toMin = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const isoDate = (d) =>
  d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const sameDay = (a, b) => isoDate(a) === isoDate(b);
const addDays = (d, n) => { const c = new Date(d); c.setDate(c.getDate() + n); return c; };

/* The source timetable uses a 12 hour clock, so the app does too. */
const bare12 = (hhmm) => {
  let [h, m] = hhmm.split(":").map(Number);
  h = h % 12 || 12;
  return h + ":" + String(m).padStart(2, "0");
};
const meridiem = (hhmm) => (Number(hhmm.split(":")[0]) >= 12 ? "pm" : "am");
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

function classesOn(date) {
  const list = TIMETABLE[DAY_KEYS[date.getDay()]] || [];
  return list.slice().sort((a, b) => toMin(a.start) - toMin(b.start));
}

const subjectOf = (cls) => SUBJECTS[cls.subject] || { name: cls.subject, teacher: "", color: "blue", icon: "book" };

function startOfWeek(d) {
  const c = new Date(d);
  const shift = (c.getDay() + 6) % 7; // week starts Monday
  c.setDate(c.getDate() - shift);
  c.setHours(0, 0, 0, 0);
  return c;
}

function tone(color) {
  return "background:var(--" + color + "-bg);color:var(--" + color + "-ink);";
}
const icon = (name, cls) => '<svg class="ic' + (cls ? " " + cls : "") + '"><use href="#ic-' + name + '"></use></svg>';

/* Each subject has a sticker at img/subjects/<key>.png, keyed by the same
   name used in TIMETABLE. Add a subject, add a sticker with that name. */
const art = (key) => '<img class="sticker" src="img/subjects/' + key + '.png" alt="" loading="lazy">';

/* ---------------- state ---------------- */
let selected = new Date();
let view = "home";
let avatarBroken = false;

/* A name set in data.js wins, otherwise the one typed on first open. */
const displayName = () => getName() || (CONFIG.studentName || "").trim() || "there";

/* ---------------- home ---------------- */
function renderHome() {
  const today = new Date();
  const list = classesOn(today);
  const n = nowMin();

  $("#student-name").textContent = displayName();
  if (avatarBroken) $("#avatar").textContent = displayName().charAt(0).toUpperCase();

  renderTiles(today, list, n);

  /* Upcoming today, else fall forward to the next day that has classes. */
  const upcoming = list.filter((c) => toMin(c.end) > n);
  const plural = (k) => k + (k === 1 ? " class" : " classes");

  let rows = upcoming, rowDate = today;
  let title = "Today";
  let sub = "Next " + plural(Math.min(3, upcoming.length));

  if (!upcoming.length) {
    let probe = today, found = [];
    for (let i = 1; i <= 7; i++) {
      probe = addDays(today, i);
      found = classesOn(probe);
      if (found.length) break;
    }
    /* Finishing the day is worth saying outright. A day that never had
       classes has not been finished, so it gets its own wording. */
    title = list.length ? "All done" : "Nothing today";

    rows = found;
    rowDate = probe;
    sub = found.length
      ? (sameDay(probe, addDays(today, 1)) ? "Tomorrow" : DAY_LONG[probe.getDay()]) + ", " + plural(found.length)
      : "Nothing coming up";
  }

  $("#today-title").textContent = title;
  $("#today-sub").textContent = sub;
  $("#mini-list").innerHTML = rows.length
    ? rows.slice(0, 3).map((c) => miniRow(c, rowDate)).join("")
    : '<div class="empty">Nothing scheduled. Take the day back.</div>';
}

function renderTiles(today, list, n) {
  const left = list.filter((c) => toMin(c.end) > n);
  const latest = list.reduce((acc, c) => (toMin(c.end) > toMin(acc) ? c.end : acc), list.length ? list[0].end : "00:00");

  let subA;
  if (!list.length) subA = "Nothing scheduled";
  else if (!left.length) subA = "All done for today";
  else subA = "Ends at " + fmt12(latest);

  /* One dot per class today. Filled means it has finished. */
  const dots = list.map((c) => '<span class="dot' + (toMin(c.end) <= n ? " on" : "") + '"></span>').join("");

  $("#tiles").innerHTML =
    tile("today", "clock", "Today", left.length, "left", subA, '<div class="dots">' + dots + "</div>") +
    '<div class="tile tile-frog"><img src="img/frog.jpg" alt="Poof! u are now untired and very happy"></div>';
}

function tile(variant, badge, label, value, unit, sub, graphic) {
  return (
    '<div class="tile tile-' + variant + '">' +
      '<div class="tile-top">' + icon(badge, "ic-sm") + "<span>" + label + "</span></div>" +
      '<div class="tile-value">' + value + '<small>' + unit + "</small></div>" +
      '<div class="tile-sub">' + sub + "</div>" +
      graphic +
    "</div>"
  );
}

function miniRow(cls, date) {
  const s = subjectOf(cls);
  const isToday = sameDay(date, new Date());
  const n = nowMin();
  const live = isToday && toMin(cls.start) <= n && n < toMin(cls.end);
  const done = isToday && toMin(cls.end) <= n;
  const mark = getMark(isoDate(date), cls);

  let right = "";
  if (live) right = '<span class="chip-now">Now</span>';
  else if (mark) right = '<span class="chip-done">' + icon(mark === "present" ? "check" : "cross", "ic-sm") + "</span>";
  else if (done) right = '<span class="chip-done">' + icon("check", "ic-sm") + "</span>";

  return (
    '<div class="mini-row">' +
      '<div class="mini-time">' + bare12(cls.start) + "</div>" +
      '<button class="mini-card" style="' + tone(s.color) + '" data-date="' + isoDate(date) + '" data-start="' + cls.start + '" data-subject="' + cls.subject + '">' +
        '<span class="mini-icon">' + art(cls.subject) + "</span>" +
        '<span class="mini-txt">' +
          '<div class="mini-name">' + s.name + "</div>" +
          '<div class="mini-teacher">' +
            (cls.practicum ? "Practicum · " : "") + (cls.teacher || "No teacher listed") + "</div>" +
        "</span>" + right +
      "</button>" +
    "</div>"
  );
}

/* ---------------- the date strip ----------------
   Built once as a long scrollable run of days, so you can swipe sideways
   to any date instead of being stuck on the current week. Rebuilding it
   on every render would throw away the scroll position, so it is built
   once and only the selection is updated afterwards.                    */
const STRIP_BACK = 120;   // days available behind today
const STRIP_AHEAD = 240;  // and ahead of it
let stripBuilt = false;
/* Only centre when the screen is opened. Doing it on every tap would yank
   the strip out from under your thumb while you are swiping through dates. */
let centreStripNext = true;

function buildStrip() {
  if (stripBuilt) return;
  const first = addDays(new Date(), -STRIP_BACK);
  let html = "";
  for (let i = 0; i <= STRIP_BACK + STRIP_AHEAD; i++) {
    const d = addDays(first, i);
    html +=
      '<button class="wd" data-date="' + isoDate(d) + '">' +
        '<span class="wd-name">' + DAY_SHORT[d.getDay()] + "</span>" +
        '<span class="wd-num">' + d.getDate() + "</span>" +
      "</button>";
  }
  $("#weekstrip").innerHTML = html;
  stripBuilt = true;
}

function syncStrip() {
  const strip = $("#weekstrip");
  const iso = isoDate(selected);
  let target = null;
  strip.querySelectorAll(".wd").forEach((b) => {
    const on = b.dataset.date === iso;
    b.classList.toggle("is-sel", on);
    if (on) target = b;
  });
  if (!centreStripNext) return;
  if (!target || !strip.clientWidth) return;
  centreStripNext = false;
  strip.scrollLeft = Math.max(0, target.offsetLeft - (strip.clientWidth - target.offsetWidth) / 2);
}

/* ---------------- schedule ---------------- */
function renderSchedule() {
  const today = new Date();
  $("#datestamp").textContent = selected.getDate() + " " + MONTHS[selected.getMonth()];
  $("#daytitle").textContent = sameDay(selected, today) ? "Today"
    : sameDay(selected, addDays(today, 1)) ? "Tomorrow"
    : sameDay(selected, addDays(today, -1)) ? "Yesterday"
    : DAY_LONG[selected.getDay()];

  buildStrip();
  syncStrip();

  const list = classesOn(selected);
  if (!list.length) {
    $("#timeline").innerHTML = '<div class="empty">No classes on this day.</div>';
    return;
  }

  const isToday = sameDay(selected, today);
  const isPastDay = selected < today && !isToday;
  const n = nowMin();
  let html = "";
  let runningEnd = null; // furthest end seen, so parallel classes do not fake a break

  list.forEach((cls, i) => {
    if (runningEnd !== null) {
      const gap = toMin(cls.start) - runningEnd;
      if (gap >= 10) {
        html +=
          '<div class="break-row">' +
            '<div class="rail"></div>' +
            '<div><span class="break-pill">' + icon("cup") + (gap >= 60 ? "Free" : "Break") + " · " + humanDuration(gap) + "</span></div>" +
          "</div>";
      }
    }
    runningEnd = runningEnd === null ? toMin(cls.end) : Math.max(runningEnd, toMin(cls.end));

    const s = subjectOf(cls);
    const live = isToday && toMin(cls.start) <= n && n < toMin(cls.end);
    const past = isPastDay || (isToday && toMin(cls.end) <= n);
    const mark = getMark(isoDate(selected), cls);
    const last = i === list.length - 1;

    let badge = "";
    if (mark === "present") badge = '<span class="cc-mark present">' + icon("check") + "Present</span>";
    else if (mark === "absent") badge = '<span class="cc-mark absent">' + icon("cross") + "Absent</span>";
    else if (live) badge = '<span class="cc-mark">Now</span>';

    /* The card carries exactly three things: the time range,
       the subject, and the teacher's full name.              */
    html +=
      '<div class="slot' + (live ? " is-now" : "") + (past ? " is-past" : "") + '">' +
        '<div class="slot-rail"><span class="rail-dot"></span>' + (last ? "" : '<span class="rail-line"></span>') + "</div>" +
        '<button class="class-card' + (past ? " is-past" : "") + '" style="' + tone(s.color) + '"' +
          ' data-date="' + isoDate(selected) + '" data-start="' + cls.start + '" data-subject="' + cls.subject + '">' +
          '<span class="cc-sticker">' + art(cls.subject) + "</span>" + badge +
          '<div class="cc-time">' + fmtRange(cls.start, cls.end) +
            (cls.practicum ? '<span class="cc-tag">Practicum</span>' : "") + "</div>" +
          '<div class="cc-name">' + s.name + "</div>" +
          '<div class="cc-teacher">' + (cls.teacher || "No teacher listed") + "</div>" +
        "</button>" +
      "</div>";
  });

  $("#timeline").innerHTML = html;
}

/* ---------------- class sheet ---------------- */
let sheetCtx = null;

function openSheet(dateISO, start, subject) {
  const [y, m, d] = dateISO.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const cls = classesOn(date).find((c) => c.start === start && c.subject === subject);
  if (!cls) return;

  sheetCtx = { dateISO, cls, date };
  paintSheet();
  $("#scrim").hidden = false;
  $("#sheet").hidden = false;
  requestAnimationFrame(() => { $("#scrim").classList.add("show"); $("#sheet").classList.add("show"); });
}

function paintSheet() {
  const { dateISO, cls, date } = sheetCtx;
  const s = subjectOf(cls);
  const st = statsForSubject(cls.subject);
  const mark = getMark(dateISO, cls);

  const todayMid = new Date(); todayMid.setHours(0, 0, 0, 0);
  const future = date > todayMid;

  const pctLine = st.pct === null
    ? '<div class="sh-att-pct">Not marked yet</div><div class="sh-att-label">Your record for this subject starts with the first mark</div>'
    : '<div class="sh-att-top"><span class="sh-att-pct">' + st.pct + '%</span>' +
      '<span class="sh-att-of">' + st.present + " of " + st.total + " classes</span></div>" +
      '<div class="sh-att-label">Attendance in ' + s.name + "</div>" +
      '<div class="sh-att-bar"><div class="sh-att-fill" style="width:' + st.pct + '%"></div></div>';

  const dayLabel = sameDay(date, new Date()) ? "today"
    : sameDay(date, addDays(new Date(), -1)) ? "yesterday"
    : DAY_LONG[date.getDay()] + " " + date.getDate() + " " + MONTHS[date.getMonth()];

  $("#sheet-body").innerHTML =
    '<div class="sh-head">' +
      '<span class="sh-icon" style="' + tone(s.color) + '">' + art(cls.subject) + "</span>" +
      "<div><h2 class=\"sh-title\">" + s.name + "</h2>" +
      '<p class="sh-topic">' + fmtRange(cls.start, cls.end) + (s.code ? " · " + s.code : "") +
        (cls.practicum ? " · Practicum" : "") + "</p></div>" +
    "</div>" +

    '<div class="sh-facts">' +
      '<div class="fact"><div class="fact-k">' + icon("user") + "Teacher</div><div class=\"fact-v\">" + (cls.teacher || "None listed") + "</div></div>" +
      '<div class="fact"><div class="fact-k">' + icon("pin") + "Room</div><div class=\"fact-v\">" + (cls.room || "Not listed") + "</div></div>" +
      '<div class="fact"><div class="fact-k">' + icon("hourglass") + "Length</div><div class=\"fact-v\">" + humanDuration(toMin(cls.end) - toMin(cls.start)) + "</div></div>" +
    "</div>" +

    '<div class="sh-att" style="' + tone(s.color) + '">' + pctLine + "</div>" +

    (future
      ? '<p class="sh-ask">You can mark this once the class has happened.</p>'
      : '<p class="sh-ask">Were you in this class ' + dayLabel + "?</p>" +
        '<div class="sh-btns">' +
          '<button class="mark' + (mark === "present" ? " on-present" : "") + '" data-mark="present">' + icon("check") + "Present</button>" +
          '<button class="mark' + (mark === "absent" ? " on-absent" : "") + '" data-mark="absent">' + icon("cross") + "Absent</button>" +
        "</div>" +
        (mark ? '<button class="sh-clear" data-mark="clear">Remove this mark</button>' : "")
    );
}

function closeSheet() {
  $("#scrim").classList.remove("show");
  $("#sheet").classList.remove("show");
  setTimeout(() => { $("#scrim").hidden = true; $("#sheet").hidden = true; }, 260);
}

/* ---------------- quote panel ---------------- */
function openPanel() {
  const today = new Date();
  const q = quoteForDate(today);
  $("#quote-text").textContent = q.t;
  $("#quote-author").textContent = q.a || "";
  setQuoteSeen(isoDate(today));
  $("#bell-dot").hidden = true;

  $("#scrim").hidden = false;
  $("#panel").hidden = false;
  requestAnimationFrame(() => { $("#scrim").classList.add("show"); $("#panel").classList.add("show"); });
}

function closePanel() {
  $("#scrim").classList.remove("show");
  $("#panel").classList.remove("show");
  setTimeout(() => { $("#scrim").hidden = true; $("#panel").hidden = true; }, 300);
}

/* ---------------- add to home screen ----------------
   Chrome stopped showing its own banner, and iOS never had one, so the
   app has to offer this itself or nobody ever finds it.               */
let deferredInstall = null;

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function showInstall(mode) {
  if (isStandalone() || getNoInstall()) return;
  if (mode === "ios") {
    $("#install-hint").textContent = "Tap Share, then Add to Home Screen";
    $("#install-btn").hidden = true;
  }
  $("#install").hidden = false;
}

function hideInstall() { $("#install").hidden = true; }

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstall = e;
  showInstall("prompt");
});

window.addEventListener("appinstalled", () => { deferredInstall = null; hideInstall(); });

async function runInstall() {
  if (!deferredInstall) return;
  deferredInstall.prompt();
  await deferredInstall.userChoice;
  deferredInstall = null;
  hideInstall();
}

/* ---------------- first run name prompt ---------------- */
function maybeAskName() {
  if (getName() || (CONFIG.studentName || "").trim()) return;
  const ask = $("#ask");
  ask.hidden = false;
  requestAnimationFrame(() => ask.classList.add("show"));
  setTimeout(() => { const i = $("#ask-input"); if (i && i.focus) i.focus(); }, 340);
}

function saveName() {
  const input = $("#ask-input");
  const value = (input.value || "").trim();
  if (!value) return;
  setName(value);
  const ask = $("#ask");
  ask.classList.remove("show");
  setTimeout(() => { ask.hidden = true; }, 260);
  render();
}

function refreshBell() {
  $("#bell-dot").hidden = getQuoteSeen() === isoDate(new Date());
}

/* ---------------- navigation ---------------- */
function go(next) {
  view = next;
  ["home", "schedule"].forEach((v) => { $("#view-" + v).hidden = v !== next; });
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("is-active", t.dataset.goto === next));
  /* Both the Schedule tab and View all land here, always on today. */
  if (next === "schedule") { selected = new Date(); centreStripNext = true; }
  render();
  window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
}

function render() {
  if (view === "home") renderHome();
  else renderSchedule();
  refreshBell();
}

/* ---------------- events ---------------- */
document.addEventListener("click", (e) => {
  const goto = e.target.closest("[data-goto]");
  if (goto) { go(goto.dataset.goto); return; }

  const day = e.target.closest(".wd");
  if (day) {
    const [y, m, d] = day.dataset.date.split("-").map(Number);
    selected = new Date(y, m - 1, d);
    renderSchedule();
    return;
  }

  const card = e.target.closest(".class-card, .mini-card");
  if (card) { openSheet(card.dataset.date, card.dataset.start, card.dataset.subject); return; }

  const mk = e.target.closest("[data-mark]");
  if (mk && sheetCtx) {
    const v = mk.dataset.mark;
    setMark(sheetCtx.dateISO, sheetCtx.cls, v === "clear" ? null : v);
    paintSheet();
    render();
    return;
  }

  if (e.target.closest("#install-btn")) { runInstall(); return; }
  if (e.target.closest("#install-x")) { setNoInstall(); hideInstall(); return; }
  if (e.target.closest("#ask-save")) { saveName(); return; }
  if (e.target.closest("#bell-btn")) { openPanel(); return; }
  if (e.target.closest("#panel-close")) { closePanel(); return; }
  if (e.target.id === "scrim") { closeSheet(); closePanel(); return; }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { closeSheet(); closePanel(); }
  if (e.key === "Enter" && e.target && e.target.id === "ask-input") { e.preventDefault(); saveName(); }
});

document.addEventListener("input", (e) => {
  if (e.target && e.target.id === "ask-input") {
    $("#ask-save").disabled = !e.target.value.trim();
  }
});

/* Subject stickers are rendered long after this runs, and error events do
   not bubble, so catch them on the way down. A subject with no sticker yet
   shows nothing rather than a broken image icon. */
document.addEventListener("error", (e) => {
  const t = e.target;
  if (t && t.classList && t.classList.contains("sticker")) t.style.visibility = "hidden";
}, true);

/* The profile picture is fixed. If it ever fails to load, fall back
   to the first letter of the name rather than a broken image.      */
document.querySelectorAll(".avatar img, .ask-avatar img").forEach((img) => {
  const fallBack = () => {
    if (img.parentElement && img.parentElement.classList.contains("avatar")) {
      avatarBroken = true; img.remove(); renderHome();
    } else {
      img.style.display = "none";
    }
  };
  img.addEventListener("error", fallBack);
  // It may have already failed before this listener existed.
  if (img.complete && img.naturalWidth === 0) fallBack();
});

/* Keep the Now badge and the classes left count honest without a reload. */
setInterval(() => { if (!sheetCtx || $("#sheet").hidden) render(); }, 60000);

document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });

/* ---------------- boot ---------------- */
selected = new Date();
go("home");
maybeAskName();

/* iOS fires no install event, so offer the manual route there. */
if (isIOS()) showInstall("ios");

/* Updates. An installed app does not re-fetch when you switch back to it, and
   GitHub Pages caches every file for ten minutes, so a new version could sit
   unseen for a long time. Check for one on every launch, and when a new worker
   takes over, reload once so the fresh CSS and JS actually apply. */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("sw.js", { updateViaCache: "none" })
      .then((reg) => {
        reg.update().catch(() => {});
        setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
      })
      .catch(() => {});
  });

  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading) return;      // controllerchange can fire more than once
    reloading = true;
    window.location.reload();
  });
}
