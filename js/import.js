/* ============================================================
   Reading somebody else's timetable file.

   Accepted: .xlsx, .docx, .csv, .txt. Everything is parsed here in the
   browser, so the file never leaves the phone and the whole thing still
   works with no signal. A photo or a PDF cannot be read: that needs OCR,
   which cannot run in an app with no backend, so the picker refuses them
   and says so rather than failing quietly.

   A real timetable is a mess. Nothing here is trusted blindly, which is
   why an import always stops at a preview before it writes anything.
   ============================================================ */

/* ---------------- zip ----------------
   Both .xlsx and .docx are zip files with xml inside. That is a few
   dozen lines to read, so it is read here rather than pulling in a
   library that would then have to be cached offline too.            */
function unzip(buf) {
  const dv = new DataView(buf);
  const u8 = new Uint8Array(buf);

  let eocd = -1;
  const floor = Math.max(0, u8.length - 22 - 65535);
  for (let i = u8.length - 22; i >= floor; i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("That file is not a valid .xlsx or .docx.");

  const count = dv.getUint16(eocd + 10, true);
  let off = dv.getUint32(eocd + 16, true);
  const files = {};

  for (let i = 0; i < count; i++) {
    if (off + 46 > u8.length || dv.getUint32(off, true) !== 0x02014b50) break;
    const method = dv.getUint16(off + 10, true);
    const csize = dv.getUint32(off + 20, true);
    const nameLen = dv.getUint16(off + 28, true);
    const extraLen = dv.getUint16(off + 30, true);
    const cmtLen = dv.getUint16(off + 32, true);
    const local = dv.getUint32(off + 42, true);
    const name = new TextDecoder().decode(u8.subarray(off + 46, off + 46 + nameLen));

    const lNameLen = dv.getUint16(local + 26, true);
    const lExtraLen = dv.getUint16(local + 28, true);
    const start = local + 30 + lNameLen + lExtraLen;

    files[name] = { method, data: u8.subarray(start, start + csize) };
    off += 46 + nameLen + extraLen + cmtLen;
  }
  return files;
}

async function unzipText(files, name) {
  const e = files[name];
  if (!e) return "";
  if (e.method === 0) return new TextDecoder().decode(e.data);
  if (e.method !== 8) throw new Error("That file uses a compression this app cannot read.");
  if (typeof DecompressionStream === "undefined") {
    throw new Error("This browser cannot open zipped files. Paste the timetable as text instead.");
  }
  const stream = new Blob([e.data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return await new Response(stream).text();
}

/* ---------------- xml odds and ends ---------------- */
function unesc(s) {
  return String(s)
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&amp;/g, "&");
}

/* ---------------- xlsx ---------------- */
function colNumber(letters) {
  let n = 0;
  for (let i = 0; i < letters.length; i++) n = n * 26 + (letters.charCodeAt(i) - 64);
  return n - 1;
}

function sharedStrings(xml) {
  const out = [];
  const re = /<si[^>]*>([\s\S]*?)<\/si>/g;
  let m;
  while ((m = re.exec(xml))) {
    let s = "", t, tRe = /<t[^>]*>([\s\S]*?)<\/t>/g;
    while ((t = tRe.exec(m[1]))) s += t[1];
    out.push(unesc(s));
  }
  return out;
}

/* Excel keeps 9:00 as the fraction 0.375 of a day. */
function serialTime(f) {
  const mins = Math.round((f % 1) * 24 * 60);
  return fromMin(((mins % 1440) + 1440) % 1440);
}

function xlsxCell(attrs, body, shared) {
  const type = (/t="([^"]+)"/.exec(attrs) || [])[1];
  if (type === "inlineStr") {
    let s = "", t, tRe = /<t[^>]*>([\s\S]*?)<\/t>/g;
    while ((t = tRe.exec(body))) s += t[1];
    return unesc(s).trim();
  }
  const v = (/<v>([\s\S]*?)<\/v>/.exec(body) || [])[1];
  if (v == null) return "";
  if (type === "s") return (shared[+v] || "").trim();
  if (/^0?\.\d+$/.test(v)) return serialTime(+v);
  return unesc(v).trim();
}

function xlsxRows(xml, shared) {
  const rows = [];
  const rowRe = /<row([^>]*)>([\s\S]*?)<\/row>/g;
  let r, auto = -1;
  while ((r = rowRe.exec(xml))) {
    const rAttr = /r="(\d+)"/.exec(r[1]);
    const y = rAttr ? +rAttr[1] - 1 : auto + 1;
    auto = y;
    const cells = [];
    let x = -1, c;
    const cRe = /<c([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    while ((c = cRe.exec(r[2]))) {
      const ref = /r="([A-Z]+)\d+"/.exec(c[1] || "");
      x = ref ? colNumber(ref[1]) : x + 1;
      cells[x] = xlsxCell(c[1] || "", c[2] || "", shared);
    }
    rows[y] = cells;
  }

  /* A class that runs two periods is one merged cell, and only its top
     left corner holds the text. Spread it across the whole block or the
     second period reads as empty.                                      */
  const mRe = /<mergeCell[^>]*ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g;
  let m;
  while ((m = mRe.exec(xml))) {
    const c1 = colNumber(m[1]), r1 = +m[2] - 1, c2 = colNumber(m[3]), r2 = +m[4] - 1;
    const val = (rows[r1] || [])[c1];
    if (!val) continue;
    for (let y = r1; y <= r2; y++) {
      rows[y] = rows[y] || [];
      for (let x = c1; x <= c2; x++) if (!rows[y][x]) rows[y][x] = val;
    }
  }

  for (let i = 0; i < rows.length; i++) rows[i] = rows[i] || [];
  return rows;
}

async function readXlsx(buf) {
  const files = unzip(buf);
  const shared = sharedStrings(await unzipText(files, "xl/sharedStrings.xml"));

  let sheet = "xl/worksheets/sheet1.xml";
  if (!files[sheet]) {
    sheet = Object.keys(files).filter((n) => /^xl\/worksheets\/.*\.xml$/.test(n)).sort()[0];
  }
  if (!sheet) throw new Error("That .xlsx has no sheets in it.");
  return xlsxRows(await unzipText(files, sheet), shared);
}

/* ---------------- docx ---------------- */
function docxText(frag) {
  const parts = [];
  const pRe = /<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g;
  let p;
  while ((p = pRe.exec(frag))) {
    let s = "", t, tRe = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
    while ((t = tRe.exec(p[1]))) s += t[1];
    s = unesc(s).trim();
    if (s) parts.push(s);
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

function docxTables(xml) {
  const tables = [];
  const tblRe = /<w:tbl>([\s\S]*?)<\/w:tbl>/g;
  let t;
  while ((t = tblRe.exec(xml))) {
    const rows = [];
    const trRe = /<w:tr(?:\s[^>]*)?>([\s\S]*?)<\/w:tr>/g;
    let r;
    while ((r = trRe.exec(t[1]))) {
      const cells = [];
      const tcRe = /<w:tc(?:\s[^>]*)?>([\s\S]*?)<\/w:tc>/g;
      let c;
      while ((c = tcRe.exec(r[1]))) {
        /* A cell spanning two periods is one cell with a gridSpan, so it
           is repeated to keep the columns lined up with the time header. */
        const span = +((/<w:gridSpan\s+w:val="(\d+)"/.exec(c[1]) || [])[1] || 1);
        const text = docxText(c[1]);
        for (let i = 0; i < Math.min(span, 24); i++) cells.push(text);
      }
      if (cells.length) rows.push(cells);
    }
    if (rows.length) tables.push(rows);
  }
  return tables;
}

async function readDocx(buf) {
  const files = unzip(buf);
  const xml = await unzipText(files, "word/document.xml");
  if (!xml) throw new Error("That .docx has no readable document inside it.");

  const tables = docxTables(xml);
  if (!tables.length) throw new Error("No table found in that .docx. The timetable has to be a table, not a list of lines.");

  /* A department document usually holds several tables. The timetable is
     almost always the biggest one.                                      */
  return tables.sort((a, b) =>
    b.reduce((n, r) => n + r.length, 0) - a.reduce((n, r) => n + r.length, 0))[0];
}

/* ---------------- csv and plain text ---------------- */
function readDelimited(text) {
  const body = text.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  const firstLine = body.split("\n")[0] || "";
  const sep = (firstLine.match(/\t/g) || []).length > (firstLine.match(/,/g) || []).length ? "\t" : ",";

  const rows = [];
  let row = [], field = "", quoted = false;

  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (quoted) {
      if (ch === '"') {
        if (body[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') { quoted = true; continue; }
    if (ch === sep) { row.push(field.trim()); field = ""; continue; }
    if (ch === "\n") { row.push(field.trim()); rows.push(row); row = []; field = ""; continue; }
    field += ch;
  }
  row.push(field.trim());
  if (row.some((c) => c !== "")) rows.push(row);

  return rows.filter((r) => r.some((c) => c !== ""));
}

/* ============================================================
   Making sense of the grid
   ============================================================ */

const DAY_WORDS = {
  sun: ["sun", "sunday"], mon: ["mon", "monday"], tue: ["tue", "tues", "tuesday"],
  wed: ["wed", "weds", "wednesday"], thu: ["thu", "thur", "thurs", "thursday"],
  fri: ["fri", "friday"], sat: ["sat", "saturday"],
};

function dayKeyOf(text) {
  const s = String(text || "").toLowerCase().replace(/[^a-z]/g, "");
  if (!s) return null;
  for (const k in DAY_WORDS) {
    const words = DAY_WORDS[k];
    if (words.includes(s)) return k;
    if (s.startsWith(words[words.length - 1])) return k;
  }
  return null;
}

/* College runs roughly eight in the morning to eight at night, so a bare
   "1:30" is half one in the afternoon and a bare "9" is nine in the
   morning. An explicit am or pm always wins.                           */
function toHHMM(raw, assumePM) {
  const m = /(\d{1,2})\s*[:.]?\s*(\d{2})?\s*(a\.?m?\.?|p\.?m?\.?)?/i.exec(String(raw));
  if (!m) return null;
  let h = +m[1];
  const mins = m[2] ? +m[2] : 0;
  const ap = (m[3] || "").toLowerCase()[0];
  if (h > 23 || mins > 59) return null;
  if (ap === "p" && h < 12) h += 12;
  else if (ap === "a" && h === 12) h = 0;
  else if (!ap && (assumePM || h <= 7)) h = (h % 12) + 12;
  return String(h % 24).padStart(2, "0") + ":" + String(mins).padStart(2, "0");
}

const RANGE_RE = /(\d{1,2}(?:[:.]\d{2})?\s*(?:[ap]\.?m\.?)?)\s*(?:-|–|—|to\b|till\b|until\b)\s*(\d{1,2}(?:[:.]\d{2})?\s*(?:[ap]\.?m\.?)?)/i;

function parseRange(text) {
  const m = RANGE_RE.exec(String(text || ""));
  if (!m) return null;
  const start = toHHMM(m[1]);
  if (!start) return null;
  /* An end before its start means the range crossed noon without saying
     so, as in "11:00 - 12:50" against "1:30 - 3:20".                  */
  let end = toHHMM(m[2], toMin(start) >= 12 * 60);
  if (!end) return null;
  if (toMin(end) <= toMin(start)) {
    const bumped = toHHMM(m[2], true);
    if (bumped && toMin(bumped) > toMin(start)) end = bumped;
    else end = fromMin(Math.min(toMin(start) + 55, 23 * 60 + 59));
  }
  return { start, end };
}

function parseSingle(text) {
  const s = String(text || "").trim();
  if (!/^\d{1,2}([:.]\d{2})?\s*([ap]\.?m\.?)?$/i.test(s)) return null;
  return toHHMM(s);
}

const SKIP_CELL = /^(lunch|lunch break|break|free|recess|nil|na|n\/a|none|x+|-+|—+|holiday|no class|off)$/i;

/* One cell of a grid, turned into a class. The name is whatever is left
   after the recognisable bits are pulled out, which is imperfect on
   purpose: the preview screen exists so nothing lands unseen.        */
function readCellText(text) {
  const flat = String(text || "").replace(/\s+/g, " ").trim();
  if (!flat || SKIP_CELL.test(flat)) return null;

  /* A line break inside a cell nearly always separates the subject from
     the teacher, so it is kept as a separator rather than flattened. */
  let s = String(text || "").replace(/[\r\n]+/g, " · ").replace(/[ \t]+/g, " ").trim();

  let code = "";
  s = s.replace(/\b([A-Z]{2,5})\s?-?\s?(\d{3}[A-Z]?)\b/, (full) => { code = full.replace(/\s+/g, " ").trim(); return " "; });

  let room = "";
  s = s.replace(/\b(?:room|rm|hall|venue)\.?\s*[:#-]?\s*([A-Za-z]?-?\d{1,4}[A-Za-z]?)\b/i, (_, v) => { room = v; return " "; });

  let practicum = false;
  s = s.replace(/\b(practicals?|practicum|prac|lab|tutorial|tut)\b/i, () => { practicum = true; return " "; });

  s = s.replace(/\s*[,;/|]\s*/g, " · ").replace(/\s+-\s+/g, " · ").replace(/[()]/g, " · ");
  const trim = (p) => p.replace(/^[\s:.·\-]+/, "").replace(/[\s:.·\-]+$/, "").replace(/\s+/g, " ").trim();
  const parts = s.split("·").map(trim).filter(Boolean);
  if (!parts.length) return null;

  /* A short capitalised fragment sitting after the subject is nearly
     always the teacher. Anything less certain is left in the name, where
     it is obviously wrong and one tap away from being fixed. Text with no
     separator at all is never guessed apart.                            */
  let name = parts[0], teacher = "";
  for (let i = 1; i < parts.length; i++) {
    const p = parts[i];
    if (!teacher && /^(dr|prof|mr|mrs|ms|shri|smt)\b/i.test(p)) { teacher = p; continue; }
    if (!teacher && /^[A-Z][a-z]+(\s+[A-Z][a-z.]+){0,3}$/.test(p) && p.length <= 34) { teacher = p; continue; }
    name += " " + p;
  }

  name = trim(name);
  return name ? { name, teacher: trim(teacher), room, code, practicum } : null;
}

/* ---------------- shape one: a week grid ---------------- */
function scanFor(rows, test, onlyAxis) {
  const width = rows.reduce((n, r) => Math.max(n, r.length), 0);
  let best = null;
  if (onlyAxis !== "col") {
    for (let y = 0; y < rows.length; y++) {
      let n = 0;
      for (let x = 0; x < width; x++) if (test((rows[y] || [])[x])) n++;
      if (!best || n > best.n) best = { axis: "row", index: y, n };
    }
  }
  if (onlyAxis !== "row") {
    for (let x = 0; x < width; x++) {
      let n = 0;
      for (let y = 0; y < rows.length; y++) if (test((rows[y] || [])[x])) n++;
      if (!best || n > best.n) best = { axis: "col", index: x, n };
    }
  }
  return best;
}

function readGrid(rows) {
  const days = scanFor(rows, (v) => !!dayKeyOf(v));
  if (!days || days.n < 2) return null;

  /* Times run across the axis the days do not, so only that one is
     searched. A day column full of dates would otherwise win here. */
  const timeTest = (v) => !!(parseRange(v) || parseSingle(v));
  const times = scanFor(rows, timeTest, days.axis === "col" ? "row" : "col");
  if (!times || times.n < 2) return null;

  const at = (y, x) => ((rows[y] || [])[x] || "").trim();
  const width = rows.reduce((n, r) => Math.max(n, r.length), 0);

  /* Days down the side and times across the top, or the other way up. */
  const daysAreColumn = days.axis === "col";
  const dayLine = days.index;
  const timeLine = times.index;

  const slots = [];
  const span = daysAreColumn ? width : rows.length;
  for (let i = 0; i < span; i++) {
    const cell = daysAreColumn ? at(timeLine, i) : at(i, timeLine);
    const r = parseRange(cell);
    if (r) slots[i] = r;
    else {
      const single = parseSingle(cell);
      if (single) slots[i] = { start: single, end: null };
    }
  }
  /* A header of bare start times only says when each period begins. The
     next one along says when it ends.                                 */
  for (let i = 0; i < slots.length; i++) {
    if (!slots[i] || slots[i].end) continue;
    let next = null;
    for (let j = i + 1; j < slots.length; j++) if (slots[j]) { next = slots[j].start; break; }
    slots[i].end = next && toMin(next) > toMin(slots[i].start)
      ? next : fromMin(toMin(slots[i].start) + 55);
  }

  const out = [];
  const outer = daysAreColumn ? rows.length : width;
  for (let a = 0; a < outer; a++) {
    const day = dayKeyOf(daysAreColumn ? at(a, dayLine) : at(dayLine, a));
    if (!day) continue;
    for (let b = 0; b < slots.length; b++) {
      const slot = slots[b];
      if (!slot) continue;
      if (b === dayLine || a === timeLine) continue;
      const parsed = readCellText(daysAreColumn ? at(a, b) : at(b, a));
      if (!parsed) continue;
      out.push(Object.assign({ day, start: slot.start, end: slot.end }, parsed));
    }
  }

  return mergeRuns(out);
}

/* The source grid is in single period columns, so a double period lands
   as the same class twice in a row. Glue those back into one block, the
   way the shipped timetable already reads.                            */
function mergeRuns(list) {
  const out = [];
  const key = (c) => [c.day, c.name, c.teacher, c.room, c.code, !!c.practicum].join(" ");
  list.sort((a, b) => WEEK_ORDER.indexOf(a.day) - WEEK_ORDER.indexOf(b.day) || toMin(a.start) - toMin(b.start));
  list.forEach((c) => {
    const prev = out[out.length - 1];
    if (prev && key(prev) === key(c) && toMin(prev.end) === toMin(c.start)) prev.end = c.end;
    else if (prev && key(prev) === key(c) && toMin(prev.start) === toMin(c.start)) { /* duplicate */ }
    else out.push(Object.assign({}, c));
  });
  return out;
}

/* ---------------- shape two: one class per row ---------------- */
const COLUMN_WORDS = {
  day: ["day", "weekday"],
  name: ["subject", "class", "course", "paper", "title", "name"],
  code: ["code", "coursecode", "papercode", "subjectcode"],
  teacher: ["teacher", "faculty", "professor", "instructor", "tutor", "lecturer"],
  room: ["room", "venue", "hall", "location", "roomno"],
  start: ["start", "starttime", "from", "begins"],
  end: ["end", "endtime", "to", "finish", "until"],
  time: ["time", "timing", "timings", "slot", "period", "hours"],
  practicum: ["practical", "practicum", "prac", "type", "lab"],
};

function headerMap(row) {
  const map = {};
  (row || []).forEach((cell, i) => {
    const s = String(cell || "").toLowerCase().replace(/[^a-z]/g, "");
    if (!s) return;
    for (const field in COLUMN_WORDS) {
      if (map[field] != null) continue;
      if (COLUMN_WORDS[field].includes(s)) { map[field] = i; return; }
    }
  });
  return map;
}

function readList(rows) {
  let head = -1, map = null;
  for (let i = 0; i < Math.min(rows.length, 12); i++) {
    const m = headerMap(rows[i]);
    const enough = m.day != null && m.name != null && (m.start != null || m.time != null);
    if (enough) { head = i; map = m; break; }
  }
  if (head < 0) return null;

  const out = [];
  for (let i = head + 1; i < rows.length; i++) {
    const row = rows[i] || [];
    const get = (f) => (map[f] == null ? "" : String(row[map[f]] || "").trim());

    const day = dayKeyOf(get("day"));
    const name = get("name");
    if (!day || !name || SKIP_CELL.test(name)) continue;

    let start = null, end = null;
    if (map.start != null) {
      start = parseSingle(get("start")) || (parseRange(get("start")) || {}).start || null;
      end = parseSingle(get("end")) || (parseRange(get("end")) || {}).end || null;
      if (start && !end) end = fromMin(toMin(start) + 55);
    }
    if (!start && map.time != null) {
      const r = parseRange(get("time"));
      if (r) { start = r.start; end = r.end; }
    }
    if (!start || !end) continue;

    const typed = get("practicum");
    out.push({
      day, start, end, name,
      code: get("code"),
      teacher: get("teacher"),
      room: get("room"),
      practicum: /prac|lab|tut/i.test(typed),
    });
  }
  return out.length ? mergeRuns(out) : null;
}

/* ---------------- the way in ---------------- */
const IMPORT_EXT = /\.(xlsx|docx|csv|txt|tsv)$/i;

function rowsToEntries(rows) {
  return readList(rows) || readGrid(rows);
}

async function parseTimetableFile(file) {
  const name = (file.name || "").toLowerCase();
  if (/\.(jpg|jpeg|png|heic|webp|gif|pdf)$/.test(name)) {
    throw new Error("A photo or a PDF cannot be read. Upload the .xlsx, .docx or .csv the timetable came from, or paste it as text.");
  }
  if (/\.(xls|doc)$/.test(name)) {
    throw new Error("The old " + name.slice(name.lastIndexOf(".")) + " format cannot be read. Open it and save it as .xlsx or .docx first.");
  }
  if (!IMPORT_EXT.test(name)) {
    throw new Error("Unsupported file. Use .xlsx, .docx, .csv or .txt.");
  }

  let rows;
  if (/\.xlsx$/.test(name)) rows = await readXlsx(await file.arrayBuffer());
  else if (/\.docx$/.test(name)) rows = await readDocx(await file.arrayBuffer());
  else rows = readDelimited(await file.text());

  const entries = rowsToEntries(rows);
  if (!entries || !entries.length) {
    throw new Error("Nothing in that file looked like a timetable. It needs day names and times, either as a week grid or as one class per row.");
  }
  return entries;
}

function parseTimetableText(text) {
  const rows = readDelimited(text);
  const entries = rowsToEntries(rows);
  if (!entries || !entries.length) {
    throw new Error("That did not look like a timetable. Each line needs a day, a time and a class name.");
  }
  return entries;
}
