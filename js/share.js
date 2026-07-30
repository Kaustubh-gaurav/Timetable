/* ============================================================
   Sharing a timetable as a link.

   TEMPORARY FEATURE. To remove it completely, delete this file, its
   <script> tag in index.html, and its line in the SHELL list in sw.js.
   Nothing else refers to it by name: the row in the profile sheet and
   the check on startup both test for these functions first, so they
   quietly do nothing once the file is gone.

   The whole timetable is packed into the link itself. There is no
   server to put it on, and there is not going to be one, so the URL is
   the transport. Attendance, names and pictures are never included.
   ============================================================ */

const SHARE_PREFIX = "#t=";
const SHARE_MAX_CLASSES = 300;
const SHARE_MAX_SUBJECTS = 60;
const SHARE_MAX_DECODED = 1 << 20;   // a link should never expand past a megabyte

/* ---------------- bytes to url text and back ---------------- */
function b64url(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function unb64url(text) {
  const s = String(text).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(s + "===".slice((s.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/* Deflate roughly thirds the link. Where it is missing the payload goes
   in raw, which still works, so the first character says which it is. */
async function packText(text) {
  const bytes = new TextEncoder().encode(text);
  if (typeof CompressionStream === "undefined") return "0" + b64url(bytes);
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return "1" + b64url(new Uint8Array(await new Response(stream).arrayBuffer()));
}

async function unpackText(payload) {
  const flag = payload[0];
  const bytes = unb64url(payload.slice(1));
  if (flag === "0") return new TextDecoder().decode(bytes);
  if (flag !== "1") throw new Error("This link is not a timetable link.");
  if (typeof DecompressionStream === "undefined") {
    throw new Error("This browser cannot open a shared link. Ask for the timetable as a file instead.");
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const buf = await new Response(stream).arrayBuffer();
  if (buf.byteLength > SHARE_MAX_DECODED) throw new Error("That link is far too big to be a timetable.");
  return new TextDecoder().decode(buf);
}

/* ---------------- building the link ----------------
   Short keys and numbers, because every character is a character of
   URL somebody has to send over WhatsApp.                          */
function shareHasUploadedStickers() {
  const subs = subjects();
  for (const k in subs) if (String(subs[k].sticker || "").indexOf("data:") === 0) return true;
  return false;
}

function sharePayload() {
  const subs = subjects();
  const keys = [];
  const s = [];
  for (const k in subs) {
    if (keys.length >= SHARE_MAX_SUBJECTS) break;
    const sub = subs[k];
    keys.push(k);
    /* A picture someone uploaded is thousands of characters on its own,
       which would make the link unsendable. Emoji and the stickers that
       ship with the app cost almost nothing, so those travel. */
    const sticker = String(sub.sticker || "").indexOf("data:") === 0 ? "" : (sub.sticker || "");
    s.push([sub.name || "", sub.code || "", sub.color || "", sticker]);
  }

  const c = [];
  const week = grid();
  DAY_KEYS.forEach((day, dayIdx) => {
    (week[day] || []).forEach((cls) => {
      if (c.length >= SHARE_MAX_CLASSES) return;
      const subIdx = keys.indexOf(cls.subject);
      if (subIdx < 0) return;
      c.push([dayIdx, subIdx, toMin(cls.start), toMin(cls.end),
        cls.teacher || "", cls.room || "", cls.practicum ? 1 : 0]);
    });
  });

  return JSON.stringify({ v: 1, s, c });
}

async function buildShareLink() {
  const packed = await packText(sharePayload());
  const base = location.origin + location.pathname;
  return base + SHARE_PREFIX + packed;
}

/* ---------------- reading a link ----------------
   Everything below this line came off the internet from someone else,
   so none of it is trusted. Lengths are capped, days and times have to
   be in range, and the colour has to be one the stylesheet actually
   defines, because it is written straight into a style attribute.  */
const clip = (v, n) => String(v == null ? "" : v).slice(0, n);

function shareDecode(json) {
  let data;
  try { data = JSON.parse(json); } catch (e) { throw new Error("This link is damaged. Ask for a fresh one."); }
  if (!data || data.v !== 1 || !Array.isArray(data.s) || !Array.isArray(data.c)) {
    throw new Error("This link is not a timetable link.");
  }

  const subs = data.s.slice(0, SHARE_MAX_SUBJECTS).map((row) => {
    const r = Array.isArray(row) ? row : [];
    const sticker = clip(r[3], 300);
    const safeSticker =
      /^img\/subjects\/[a-z0-9_-]+\.png$/.test(sticker) ? sticker
      : (sticker && sticker.length <= 8 && sticker.indexOf("data:") !== 0) ? sticker
      : "";
    return {
      name: clip(r[0], 60).trim(),
      code: clip(r[1], 16).trim(),
      color: COLORS.indexOf(clip(r[2], 12)) >= 0 ? clip(r[2], 12) : "",
      sticker: safeSticker,
    };
  });

  const out = [];
  data.c.slice(0, SHARE_MAX_CLASSES).forEach((row) => {
    const r = Array.isArray(row) ? row : [];
    const day = DAY_KEYS[r[0]];
    const sub = subs[r[1]];
    const start = Number(r[2]), end = Number(r[3]);
    if (!day || !sub || !sub.name) return;
    if (!Number.isFinite(start) || !Number.isFinite(end)) return;
    if (start < 0 || end > 1439 || end <= start) return;
    out.push({
      day, name: sub.name, code: sub.code, color: sub.color, sticker: sub.sticker,
      start: fromMin(start), end: fromMin(end),
      teacher: clip(r[4], 48).trim(), room: clip(r[5], 16).trim(),
      practicum: r[6] === 1 || r[6] === true,
    });
  });

  if (!out.length) throw new Error("There was no timetable in that link.");
  return out;
}

/* Called once on startup. A link is dropped from the address bar as soon
   as it is read, so refusing it, or reloading later, does not ask again. */
function maybeOpenSharedLink() {
  const hash = location.hash || "";
  if (hash.indexOf(SHARE_PREFIX) !== 0) return;
  const payload = hash.slice(SHARE_PREFIX.length);

  try { history.replaceState(null, "", location.pathname + location.search); }
  catch (e) { location.hash = ""; }

  unpackText(payload)
    .then((json) => {
      const entries = shareDecode(json);
      showForm();
      acceptParsed(entries, "Someone shared this timetable");
    })
    .catch((err) => {
      formMode = "linkfail";
      draft = {};
      formError = (err && err.message) || "This link could not be read.";
      showForm();
    });
}

FORM_PAINTS.linkfail = () => (
  '<h2 class="form-title">That link did not work</h2>' +
  '<p class="form-err">' + esc(formError) + "</p>" +
  '<p class="form-note">Your own timetable has not been touched.</p>' +
  '<button class="btn-primary" data-ed-close="1">Close</button>'
);

/* ---------------- the screen ---------------- */
function shareRow() {
  return (
    '<button class="row-btn" data-share-open="1">' +
      icon("send") + "<span><strong>Share my timetable</strong>" +
      "<small>A link that sets it up on someone else's phone</small></span>" +
      icon("chevron", "ic-sm") +
    "</button>"
  );
}

function paintShare() {
  if (!draft.link) {
    return '<h2 class="form-title">Share my timetable</h2>' +
      (formError
        ? '<p class="form-err">' + esc(formError) + "</p>"
        : '<p class="form-note">Building the link...</p>');
  }

  const canSend = typeof navigator.share === "function";
  return (
    '<h2 class="form-title">Share my timetable</h2>' +
    '<p class="form-note">Whoever opens this link is shown your timetable and asked before it replaces theirs. ' +
      "The classes, their colours and their stickers travel with it. Your attendance, your name and your pictures stay on this phone.</p>" +

    (draft.dropped
      ? '<p class="form-note">Stickers you uploaded as pictures are not included. They would make the link far too long to send. Emoji and the stickers that came with the app are.</p>'
      : "") +

    '<div class="share-link">' + esc(draft.link) + "</div>" +
    '<p class="form-note">' + draft.link.length + " characters" +
      (draft.link.length > 2000 ? ". That is long enough that some apps may cut it short. Sending the timetable as a file is safer at this size." : "") +
    "</p>" +

    (formError ? '<p class="form-err">' + esc(formError) + "</p>" : "") +
    '<button class="btn-primary" data-share-copy="1">' + esc(draft.copied ? "Copied" : "Copy link") + "</button>" +
    (canSend ? '<button class="btn-secondary" data-share-send="1">Send it</button>' : "")
  );
}

function openShare() {
  formMode = "share";
  formError = "";
  draft = { link: "", dropped: shareHasUploadedStickers(), copied: false };
  showForm();

  buildShareLink()
    .then((link) => { draft.link = link; paintForm(); })
    .catch((err) => { formError = (err && err.message) || "The link could not be built."; paintForm(); });
}

FORM_PAINTS.share = () => paintShare();

/* Its own listener, on its own attributes, so edit.js never has to know
   this file exists. */
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-share-open]")) { openShare(); return; }

  if (e.target.closest("[data-share-copy]") && draft && draft.link) {
    const link = draft.link;
    const done = () => { draft.copied = true; paintForm(); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link).then(done).catch(() => {
        formError = "Copying was blocked. Select the link above and copy it by hand.";
        paintForm();
      });
    } else {
      formError = "This browser will not copy for us. Select the link above and copy it by hand.";
      paintForm();
    }
    return;
  }

  if (e.target.closest("[data-share-send]") && draft && draft.link) {
    try {
      navigator.share({ title: "My timetable", text: "Here is my timetable", url: draft.link })
        .catch(() => {});
    } catch (err) { /* the share sheet was dismissed, which is not a failure */ }
  }
});
