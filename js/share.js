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
const SHARE_STICKER_PX = 64;         // uploaded pictures are redrawn this small to travel
const SHARE_MAX_STICKER = 24000;     // and refused outright past this, in or out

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

/* A sticker is stored at 128px for the screen. That is a kilobyte or two
   each, and every one of those bytes becomes link, so pictures are redrawn
   much smaller before they travel. If the canvas will not cooperate the
   original goes instead, which is bigger but still correct. */
function shrinkForLink(dataUrl) {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = SHARE_STICKER_PX;
          const ctx = canvas.getContext("2d");
          const scale = Math.min(SHARE_STICKER_PX / img.width, SHARE_STICKER_PX / img.height);
          const w = img.width * scale, h = img.height * scale;
          ctx.drawImage(img, (SHARE_STICKER_PX - w) / 2, (SHARE_STICKER_PX - h) / 2, w, h);
          const out = canvas.toDataURL("image/webp", 0.5);
          resolve(out.indexOf("data:image/webp") === 0 && out.length < dataUrl.length ? out : dataUrl);
        } catch (e) { resolve(dataUrl); }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    } catch (e) { resolve(dataUrl); }
  });
}

async function sharePayload(withPictures) {
  const subs = subjects();
  const keys = [];
  const s = [];
  for (const k in subs) {
    if (keys.length >= SHARE_MAX_SUBJECTS) break;
    const sub = subs[k];
    keys.push(k);
    let sticker = sub.sticker || "";
    if (sticker.indexOf("data:") === 0) {
      /* An uploaded picture is by far the biggest thing in a link, so it
         travels only when asked for, and shrunk hard when it does. */
      sticker = withPictures ? await shrinkForLink(sticker) : "";
      if (sticker.length > SHARE_MAX_STICKER) sticker = "";
    }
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

async function buildShareLink(withPictures) {
  const packed = await packText(await sharePayload(withPictures));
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
    /* Not clipped: half a picture is a broken picture, so one that is
       over the limit is refused outright rather than cut down. */
    const raw = String(r[3] == null ? "" : r[3]);
    const sticker = raw.length <= SHARE_MAX_STICKER ? raw : "";
    const safeSticker =
      /^img\/subjects\/[a-z0-9_-]+\.png$/.test(sticker) ? sticker
      /* A picture is allowed in, but only as one of three raster types.
         svg is refused on purpose: an svg can carry script, and this
         string goes straight into an img src. */
      : /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(sticker) ? sticker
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
  const head =
    '<h2 class="form-title">Share my timetable</h2>' +
    '<p class="form-note">Whoever opens this link is shown your timetable and asked before it replaces theirs. ' +
      "The classes, their colours and their stickers travel with it. Your attendance, your name and your profile picture stay on this phone.</p>" +

    (draft.hasPictures
      ? '<button class="toggle' + (draft.pictures ? " is-on" : "") + '" data-share-pics="1">' +
          '<span class="toggle-box">' + icon("check", "ic-sm") + "</span>" +
          "<span>Include the pictures I uploaded as stickers</span>" +
        "</button>" +
        '<p class="form-note">' +
          (draft.pictures
            ? "They are redrawn small to travel, so they will look a little softer on the other phone. They are also most of the link's length."
            : "Emoji and the drawings that came with the app still travel. Only your uploaded pictures are being left out.") +
        "</p>"
      : "");

  if (!draft.link) {
    return head + (formError
      ? '<p class="form-err">' + esc(formError) + "</p>"
      : '<p class="form-note">Building the link...</p>');
  }

  const long = draft.link.length > 4000;
  const canSend = typeof navigator.share === "function";
  return (
    head +
    '<div class="share-link">' + esc(draft.link) + "</div>" +
    '<p class="form-note">' + draft.link.length + " characters" +
      (long ? ". That is long. It will still work, but some apps shorten a link that size, so check it arrived whole." : "") +
    "</p>" +

    (formError ? '<p class="form-err">' + esc(formError) + "</p>" : "") +
    '<button class="btn-primary" data-share-copy="1">' + esc(draft.copied ? "Copied" : "Copy link") + "</button>" +
    (canSend ? '<button class="btn-secondary" data-share-send="1">Send it</button>' : "")
  );
}

function refreshShareLink() {
  draft.link = "";
  draft.copied = false;
  formError = "";
  paintForm();
  const wanted = draft.pictures;
  buildShareLink(wanted)
    .then((link) => {
      if (!draft || formMode !== "share" || draft.pictures !== wanted) return;  // toggled again meanwhile
      draft.link = link;
      paintForm();
    })
    .catch((err) => { formError = (err && err.message) || "The link could not be built."; paintForm(); });
}

function openShare() {
  formMode = "share";
  formError = "";
  draft = { link: "", hasPictures: shareHasUploadedStickers(), pictures: true, copied: false };
  showForm();
  refreshShareLink();
}

FORM_PAINTS.share = () => paintShare();

/* Its own listener, on its own attributes, so edit.js never has to know
   this file exists. */
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-share-open]")) { openShare(); return; }

  const pics = e.target.closest("[data-share-pics]");
  if (pics && draft && formMode === "share") {
    draft.pictures = !draft.pictures;
    pics.classList.toggle("is-on", draft.pictures);
    refreshShareLink();
    return;
  }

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
