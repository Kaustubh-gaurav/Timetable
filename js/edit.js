/* ============================================================
   Everything the student can change: the classes, their own name and
   picture, and uploading a whole timetable at once.

   All of it lives in one sheet that swaps its contents, so there is a
   single thing to open, close and style rather than four.
   ============================================================ */

const EMOJI = [
  "📚", "🧠", "🧪", "🔬", "📐", "📊", "🧮", "💻", "🎨", "🎭",
  "🎵", "🎬", "📷", "✏️", "📝", "📖", "🗂️", "🔭", "🌍", "🌱",
  "⚗️", "🩺", "💊", "⚖️", "🏛️", "💰", "🗣️", "🧘", "🏃", "⚽",
  "🍳", "🔧", "⚙️", "🚀", "☕", "🌙", "⭐", "🔥", "🧩", "🕰️",
];

let formMode = null;   // class | profile | import | preview
let draft = null;      // the class being written, or the profile being edited
let pending = null;    // classes parsed from a file or a link, waiting to be confirmed
let pendingTitle = ""; // what the preview screen calls them
let formError = "";

/* ---------------- opening and closing ----------------
   Screens are looked up rather than listed in an if chain, so a file
   that is not loaded simply has no screen instead of breaking one. */
const FORM_DRAFTS = {
  class: (ctx) => classDraft(ctx),
  profile: () => ({ name: getName(), photo: getPhoto() }),
  tile: () => ({ tile: getTile() }),
  import: () => ({ text: "" }),
};

function showForm() {
  paintForm();
  $("#scrim").hidden = false;
  $("#form").hidden = false;
  requestAnimationFrame(() => { $("#scrim").classList.add("show"); $("#form").classList.add("show"); });
}

function openForm(mode, ctx) {
  formMode = mode;
  formError = "";
  const make = FORM_DRAFTS[mode];
  if (make) draft = make(ctx || {});
  showForm();
}

function closeForm() {
  if ($("#form").hidden) return;
  $("#form").classList.remove("show");
  $("#scrim").classList.remove("show");
  setTimeout(() => { $("#form").hidden = true; $("#scrim").hidden = true; }, 260);
  formMode = null; draft = null; pending = null;
}

/* ---------------- the class form ---------------- */
function classDraft(ctx) {
  const found = ctx.id ? findClass(ctx.id) : null;
  if (!found) {
    return {
      id: null, day: ctx.day || "mon", dateISO: ctx.dateISO || "",
      name: "", code: "", teacher: "", room: "",
      start: "09:00", end: "10:50", practicum: false,
      sticker: "", color: COLORS[Object.keys(subjects()).length % COLORS.length],
      scope: "week", isNew: true,
    };
  }
  const cls = found.cls;
  const sub = subjectOf(cls);
  const ex = ctx.dateISO ? getEx(ctx.dateISO, cls.id) : null;
  return {
    id: cls.id, day: found.day, dateISO: ctx.dateISO || "",
    name: sub.name, code: sub.code || "", subject: cls.subject,
    teacher: (ex && ex.teacher != null ? ex.teacher : cls.teacher) || "",
    room: (ex && ex.room != null ? ex.room : cls.room) || "",
    start: (ex && ex.start) || cls.start,
    end: (ex && ex.end) || cls.end,
    practicum: !!(ex && ex.practicum != null ? ex.practicum : cls.practicum),
    sticker: sub.sticker || "", color: sub.color || "blue",
    scope: "week", isNew: false,
  };
}

function field(label, key, opts) {
  const o = opts || {};
  return (
    '<label class="fld">' +
      '<span class="fld-k">' + esc(label) + "</span>" +
      '<input class="fld-v" data-ed-field="' + key + '" type="' + (o.type || "text") + '"' +
        ' value="' + esc(draft[key] || "") + '"' +
        (o.placeholder ? ' placeholder="' + esc(o.placeholder) + '"' : "") +
        (o.maxlength ? ' maxlength="' + o.maxlength + '"' : "") +
        ' autocapitalize="' + (o.caps || "words") + '" spellcheck="false">' +
    "</label>"
  );
}

function stickerPicker() {
  const cell = (value) =>
    '<button class="pick' + (draft.sticker === value ? " is-on" : "") + '" data-ed-sticker="' + esc(value) + '">' +
      art(value) + "</button>";

  /* An uploaded picture is kept in the drawer, so it can go on a second
     class without being uploaded again, and carries an x to throw it out. */
  const mine = getStickers().map((s) =>
    '<span class="pick-wrap">' + cell(s) +
      '<span class="pick-x" role="button" tabindex="0" aria-label="Delete this sticker" ' +
        'data-ed-stickerdel="' + esc(s) + '">' + icon("cross", "ic-sm") + "</span>" +
    "</span>").join("");

  /* A picture that arrived on a shared timetable is worn by the class but
     is not in the drawer, so it still needs somewhere to show as chosen. */
  const orphan = draft.sticker && draft.sticker.indexOf("data:") === 0 &&
    getStickers().indexOf(draft.sticker) < 0 ? cell(draft.sticker) : "";

  return (
    '<div class="fld-k">Sticker</div>' +
    '<div class="picks">' +
      '<button class="pick pick-none' + (!draft.sticker ? " is-on" : "") + '" data-ed-sticker="">None</button>' +
      '<button class="pick pick-up" data-ed-upload="sticker" aria-label="Upload a picture">' + icon("upload") + "</button>" +
      orphan + mine +
      SHIPPED_STICKERS.map(cell).join("") +
      EMOJI.map(cell).join("") +
    "</div>"
  );
}

function colorPicker() {
  return (
    '<div class="fld-k">Colour</div>' +
    '<div class="swatches">' +
      COLORS.map((c) =>
        '<button class="swatch' + (draft.color === c ? " is-on" : "") + '" data-ed-color="' + c + '"' +
        ' style="background:var(--' + c + '-bg)" aria-label="' + c + '"></button>').join("") +
    "</div>"
  );
}

function dayPicker() {
  return (
    '<div class="fld-k">Day</div>' +
    '<div class="days">' +
      WEEK_ORDER.map((d) =>
        '<button class="day-btn' + (draft.day === d ? " is-on" : "") + '" data-ed-day="' + d + '">' +
        DAY_SHORT[DAY_KEYS.indexOf(d)] + "</button>").join("") +
    "</div>"
  );
}

function paintClassForm() {
  const onDate = !!draft.dateISO && !draft.isNew;
  const dateWord = draft.dateISO ? dateLabel(parseISO(draft.dateISO)) : "";
  const justDate = onDate && draft.scope === "date";

  return (
    '<h2 class="form-title">' + (draft.isNew ? "Add a class" : "Edit class") + "</h2>" +

    (onDate
      ? '<div class="scope">' +
          '<button class="scope-btn' + (draft.scope === "week" ? " is-on" : "") + '" data-ed-scope="week">Every week</button>' +
          '<button class="scope-btn' + (draft.scope === "date" ? " is-on" : "") + '" data-ed-scope="date">Just ' + esc(dateWord) + "</button>" +
        "</div>" +
        '<p class="form-note">' +
          (justDate
            ? "Changes here apply to " + esc(dateWord) + " only. Every other week stays as it is."
            : "Changes here apply to this class every week.") +
        "</p>"
      : "") +

    field("Class name", "name", { placeholder: "Cultural Psychology", maxlength: 60 }) +
    field("Teacher", "teacher", { placeholder: "Nandita Babu", maxlength: 48 }) +

    '<div class="fld-row">' +
      field("Room", "room", { placeholder: "109", maxlength: 16, caps: "characters" }) +
      field("Class code", "code", { placeholder: "DSC 302", maxlength: 16, caps: "characters" }) +
    "</div>" +

    '<div class="fld-row">' +
      field("Starts", "start", { type: "time" }) +
      field("Ends", "end", { type: "time" }) +
    "</div>" +

    (justDate ? "" : dayPicker()) +

    '<button class="toggle' + (draft.practicum ? " is-on" : "") + '" data-ed-toggle="practicum">' +
      '<span class="toggle-box">' + icon("check", "ic-sm") + "</span>" +
      "<span>This is a practical</span>" +
    "</button>" +

    (justDate
      ? '<p class="form-note">The name, code, sticker and colour belong to the paper itself, so they are only editable for every week.</p>'
      : stickerPicker() + colorPicker()) +

    (formError ? '<p class="form-err">' + esc(formError) + "</p>" : "") +

    '<button class="btn-primary" data-ed-save="class">Save</button>' +

    (draft.isNew ? "" :
      '<button class="btn-danger" data-ed-delete="1">' +
        (justDate ? "Cancel this class on " + esc(dateWord) : "Delete from every week") +
      "</button>")
  );
}

function saveClassForm() {
  const name = String(draft.name || "").trim();
  if (!name) { formError = "Give the class a name."; return paintForm(); }
  if (!draft.start || !draft.end) { formError = "Set a start and an end time."; return paintForm(); }
  if (toMin(draft.end) <= toMin(draft.start)) { formError = "The class has to end after it starts."; return paintForm(); }

  ownTimetable();
  const perDate = draft.dateISO && draft.scope === "date" && !draft.isNew;

  if (perDate) {
    setEx(draft.dateISO, draft.id, {
      start: draft.start, end: draft.end,
      teacher: draft.teacher || "", room: draft.room || "",
      practicum: !!draft.practicum,
    });
  } else {
    const key = draft.subject && subjects()[draft.subject] &&
      subjects()[draft.subject].name.trim().toLowerCase() === name.toLowerCase()
      ? draft.subject
      : subjectKeyFor(name);

    updateSubject(key, {
      name, code: draft.code || "", sticker: draft.sticker || "", color: draft.color,
    });

    const fields = {
      subject: key, start: draft.start, end: draft.end,
      teacher: draft.teacher || "", room: draft.room || "", practicum: !!draft.practicum,
    };
    if (draft.isNew) addClass(draft.day, fields);
    else updateClass(draft.id, draft.day, fields);
  }

  if (!saveStore(STORE)) { formError = "This device is out of storage. Try a smaller sticker."; return paintForm(); }
  closeForm();
  closeSheet();
  render();
}

function deleteFromForm() {
  const perDate = draft.dateISO && draft.scope === "date";
  const word = perDate
    ? "Cancel this class on " + dateLabel(parseISO(draft.dateISO)) + "?"
    : "Delete " + (draft.name || "this class") + " from every week? Your attendance record is kept.";
  if (!confirm(word)) return;

  if (perDate) setEx(draft.dateISO, draft.id, { off: true });
  else removeClass(draft.id);

  closeForm();
  closeSheet();
  render();
}

/* ---------------- profile ---------------- */
function paintProfile() {
  const photo = draft.photo || "img/avatar.png";
  return (
    '<h2 class="form-title">You</h2>' +
    '<div class="prof">' +
      '<button class="prof-pic" data-ed-upload="photo">' +
        '<img src="' + esc(photo) + '" alt="">' +
        '<span class="prof-cam">' + icon("camera", "ic-sm") + "</span>" +
      "</button>" +
      '<p class="form-note">Tap the picture to change it.</p>' +
    "</div>" +

    field("Your name", "name", { placeholder: "Your first name", maxlength: 24, caps: "words" }) +

    (formError ? '<p class="form-err">' + esc(formError) + "</p>" : "") +
    '<button class="btn-primary" data-ed-save="profile">Save</button>' +

    '<div class="form-sep">Your timetable</div>' +
    '<button class="row-btn" data-ed-open="import">' +
      icon("upload") + "<span><strong>Upload a timetable</strong>" +
      "<small>Excel, Word, CSV or text</small></span>" + icon("chevron", "ic-sm") +
    "</button>" +
    '<button class="row-btn" data-ed-restoreart="1">' +
      icon("undo") + "<span><strong>Put the original stickers back</strong>" +
      "<small>Reattaches the drawings to classes whose names match</small></span>" +
      icon("chevron", "ic-sm") +
    "</button>" +
    /* share link: supplied by js/share.js, absent if that file is gone */
    (typeof shareRow === "function" ? shareRow() : "")
  );
}

/* An import writes its own subject names, so before the names were matched
   loosely a replaced timetable came back with no artwork on it at all.
   This walks the papers and puts the shipped drawings back wherever a name
   matches. An emoji or a picture chosen on purpose is left alone. */
function restoreShippedStickers() {
  const subs = subjects();
  let n = 0;
  for (const key in subs) {
    const chosen = String(subs[key].sticker || "");
    const deliberate = chosen && chosen.indexOf("img/subjects/") !== 0;
    if (deliberate) continue;
    const match = shippedStickerFor(subs[key].name);
    if (match && match !== chosen) { subs[key].sticker = match; n++; }
  }
  saveStore(STORE);
  return n;
}

function saveProfile() {
  const name = String(draft.name || "").trim();
  if (!name) { formError = "Type a name."; return paintForm(); }
  setName(name);
  if (draft.photo !== getPhoto() && !setPhoto(draft.photo)) {
    formError = "That picture was too big to keep. The name was saved.";
    draft.photo = getPhoto();
    return paintForm();
  }
  closeForm();
  applyPhoto();
  render();
}

/* ---------------- the picture tile on the home screen ---------------- */
function paintTile() {
  return (
    '<h2 class="form-title">Your picture</h2>' +
    '<p class="form-note">The square on the home screen. It is yours, so make it anything.</p>' +
    '<button class="tile-preview' + (draft.tile ? " is-custom" : "") + '" data-ed-upload="tile">' +
      '<img src="' + esc(draft.tile || "img/frog.jpg") + '" alt="">' +
    "</button>" +
    (formError ? '<p class="form-err">' + esc(formError) + "</p>" : "") +
    '<button class="btn-secondary" data-ed-upload="tile">Choose a picture</button>' +
    (draft.tile ? '<button class="btn-secondary" data-ed-tileclear="1">Put the frog back</button>' : "") +
    '<button class="btn-primary" data-ed-save="tile">Save</button>'
  );
}

function saveTile() {
  if (!setTile(draft.tile)) {
    formError = "That picture was too big for this device to keep.";
    return paintForm();
  }
  closeForm();
  render();
}

/* ---------------- import ---------------- */
function paintImport() {
  return (
    '<h2 class="form-title">Upload a timetable</h2>' +
    '<p class="form-note">The file is read on this phone. Nothing is uploaded anywhere.</p>' +

    '<div class="fmt">' +
      '<div class="fmt-k">Files that work</div>' +
      '<ul class="fmt-list">' +
        "<li><b>.xlsx</b> Excel, Google Sheets or Numbers, exported as Excel</li>" +
        "<li><b>.docx</b> Word, where the timetable is a table</li>" +
        "<li><b>.csv</b> or <b>.txt</b> one class per line, or a week grid</li>" +
      "</ul>" +
      '<div class="fmt-k">Files that do not</div>' +
      '<p class="fmt-no">A photo, a screenshot or a PDF. Reading those needs text recognition, which this app has no server to run. Use the file the timetable came from, or paste it below.</p>' +
    "</div>" +

    '<button class="btn-primary" data-ed-upload="timetable">Choose a file</button>' +

    '<div class="form-sep">Or paste it</div>' +
    '<p class="form-note">One class per line: day, class, teacher, room, start, end. A pasted week grid works too.</p>' +
    '<textarea class="fld-area" data-ed-field="text" rows="6" spellcheck="false" ' +
      'placeholder="Mon, Cultural Psychology, Nandita Babu, 109, 9:00, 10:50">' + esc(draft.text || "") + "</textarea>" +

    (formError ? '<p class="form-err">' + esc(formError) + "</p>" : "") +
    '<button class="btn-secondary" data-ed-parse="text">Read what I pasted</button>'
  );
}

function paintPreview() {
  const byDay = {};
  pending.forEach((c) => { (byDay[c.day] = byDay[c.day] || []).push(c); });
  const names = {};
  pending.forEach((c) => { names[c.name] = 1; });

  const days = WEEK_ORDER.filter((d) => byDay[d]);

  return (
    '<h2 class="form-title">' + esc(pendingTitle || "Does this look right?") + "</h2>" +
    '<p class="form-note">' + pending.length + (pending.length === 1 ? " class" : " classes") +
      " across " + days.length + (days.length === 1 ? " day" : " days") + ", " +
      Object.keys(names).length + " papers. Anything the file got wrong can be fixed afterwards by tapping the class." +
    "</p>" +

    '<div class="prev">' +
      days.map((d) =>
        '<div class="prev-day">' +
          '<div class="prev-k">' + DAY_LONG[DAY_KEYS.indexOf(d)] + "</div>" +
          byDay[d].sort((a, b) => toMin(a.start) - toMin(b.start)).map((c) =>
            '<div class="prev-row">' +
              '<span class="prev-t">' + esc(bare12(c.start)) + "</span>" +
              "<span><b>" + esc(c.name) + "</b>" +
                (c.practicum ? '<span class="prev-tag">Prac</span>' : "") +
                "<small>" + esc([c.teacher, c.room && "Room " + c.room, c.code].filter(Boolean).join(" · ") || "No teacher listed") + "</small>" +
              "</span>" +
            "</div>").join("") +
        "</div>").join("") +
    "</div>" +

    '<p class="form-note">This replaces your whole timetable. Attendance you have already marked is kept.</p>' +
    (formError ? '<p class="form-err">' + esc(formError) + "</p>" : "") +
    '<button class="btn-primary" data-ed-commit="1">Use this timetable</button>' +
    (pendingTitle
      ? '<button class="btn-secondary" data-ed-close="1">No thanks</button>'
      : '<button class="btn-secondary" data-ed-open="import">Back</button>')
  );
}

function acceptParsed(entries, title) {
  pending = entries;
  pendingTitle = title || "";
  formMode = "preview";
  formError = "";
  paintForm();
}

function failParsed(err) {
  formError = (err && err.message) || "That file could not be read.";
  paintForm();
}

function commitImport() {
  if (!replaceTimetable(pending)) {
    formError = "This device is out of storage, so the timetable was not saved.";
    return paintForm();
  }
  closeForm();
  render();
}

/* ---------------- pictures ----------------
   Whatever comes off the camera roll is far too big to sit in browser
   storage, so it is redrawn small before it is ever saved.           */
function shrinkImage(file, size, crop) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (crop) {
        const side = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      } else {
        const scale = Math.min(size / img.width, size / img.height);
        const w = img.width * scale, h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      }
      let out = canvas.toDataURL("image/webp", 0.82);
      if (out.indexOf("data:image/webp") !== 0) out = canvas.toDataURL("image/png");
      resolve(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That image could not be opened.")); };
    img.src = url;
  });
}

function pickFile(accept, onFile) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = accept;
  input.style.display = "none";
  document.body.appendChild(input);
  input.addEventListener("change", () => {
    const file = input.files && input.files[0];
    input.remove();
    if (file) onFile(file);
  });
  input.click();
}

/* The picture on the home screen and on the first run card. */
function applyPhoto() {
  const src = getPhoto() || "img/avatar.png";
  document.querySelectorAll("#avatar-img, .ask-avatar img").forEach((img) => { img.src = src; });
}

/* Move the selected state to one button in a row without touching the
   rest of the form. Cheaper than a repaint, and it leaves the pressed
   button on screen long enough for its press animation to be seen. */
function selectOne(el, attr) {
  /* Not the parent: an uploaded sticker sits inside a wrapper so it can
     carry a delete x, so the row itself has to be found. */
  const group = (el.closest && el.closest(".picks, .swatches, .days")) || el.parentElement;
  if (group) group.querySelectorAll("[data-ed-" + attr + "]").forEach((b) => b.classList.remove("is-on"));
  el.classList.add("is-on");
}

/* ---------------- paint ---------------- */
const FORM_PAINTS = {
  class: () => paintClassForm(),
  profile: () => paintProfile(),
  tile: () => paintTile(),
  import: () => paintImport(),
  preview: () => paintPreview(),
};

function paintForm() {
  const paint = FORM_PAINTS[formMode];
  $("#form-body").innerHTML = paint ? paint() : "";
}

/* ---------------- events ---------------- */
document.addEventListener("input", (e) => {
  const f = e.target.closest && e.target.closest("[data-ed-field]");
  if (f && draft) draft[f.dataset.edField] = f.value;
});

document.addEventListener("click", (e) => {
  const hit = (attr) => {
    const el = e.target.closest("[data-ed-" + attr + "]");
    return el ? el.dataset["ed" + attr[0].toUpperCase() + attr.slice(1)] : null;
  };

  const opens = hit("open");
  if (opens) { formError = ""; openForm(opens, {}); return; }

  /* Picking one of a row does not need the whole form repainted, and
     repainting would swap the button out from under the finger, killing
     its press animation and dropping the caret out of any text field. */
  const dayBtn = e.target.closest("[data-ed-day]");
  if (dayBtn && draft) { draft.day = dayBtn.dataset.edDay; selectOne(dayBtn, "day"); return; }

  const colorBtn = e.target.closest("[data-ed-color]");
  if (colorBtn && draft) { draft.color = colorBtn.dataset.edColor; selectOne(colorBtn, "color"); return; }

  const sticker = e.target.closest("[data-ed-sticker]");
  if (sticker && draft) { draft.sticker = sticker.dataset.edSticker; selectOne(sticker, "sticker"); return; }

  const toggleBtn = e.target.closest("[data-ed-toggle]");
  if (toggleBtn && draft) {
    const key = toggleBtn.dataset.edToggle;
    draft[key] = !draft[key];
    toggleBtn.classList.toggle("is-on", draft[key]);
    return;
  }

  /* Scope is the exception: it changes which fields are on screen. */
  const scope = hit("scope");
  if (scope && draft) { draft.scope = scope; paintForm(); return; }

  const upload = hit("upload");
  if (upload === "sticker") {
    pickFile("image/*", (file) => {
      shrinkImage(file, 128, false)
        .then((url) => {
          draft.sticker = url;
          formError = addSticker(url) ? "" : "This device is out of storage, so the sticker was not kept for reuse.";
          paintForm();
        })
        .catch((err) => { formError = err.message; paintForm(); });
    });
    return;
  }

  const del = e.target.closest("[data-ed-stickerdel]");
  if (del && draft) {
    const url = del.dataset.edStickerdel;
    if (!confirm("Delete this sticker? It comes off any class using it.")) return;
    removeSticker(url);
    if (draft.sticker === url) draft.sticker = "";
    paintForm();
    render();
    return;
  }
  if (upload === "photo") {
    pickFile("image/*", (file) => {
      shrinkImage(file, 192, true)
        .then((url) => { draft.photo = url; formError = ""; paintForm(); })
        .catch((err) => { formError = err.message; paintForm(); });
    });
    return;
  }
  if (upload === "tile") {
    pickFile("image/*", (file) => {
      shrinkImage(file, 512, true)
        .then((url) => { draft.tile = url; formError = ""; paintForm(); })
        .catch((err) => { formError = err.message; paintForm(); });
    });
    return;
  }
  if (upload === "timetable") {
    pickFile(".xlsx,.docx,.csv,.txt,.tsv", (file) => {
      formError = "";
      parseTimetableFile(file).then(acceptParsed).catch(failParsed);
    });
    return;
  }

  if (hit("parse")) {
    try { acceptParsed(parseTimetableText(draft.text || "")); }
    catch (err) { failParsed(err); }
    return;
  }

  if (hit("commit")) { commitImport(); return; }
  if (hit("close")) { closeForm(); return; }

  if (hit("tileclear") && draft) { draft.tile = ""; formError = ""; paintForm(); return; }

  const save = hit("save");
  if (save === "class") { saveClassForm(); return; }
  if (save === "profile") { saveProfile(); return; }
  if (save === "tile") { saveTile(); return; }

  if (hit("delete")) { deleteFromForm(); return; }

  if (hit("restoreart")) {
    const n = restoreShippedStickers();
    formError = n
      ? ""
      : "Nothing to put back. No paper's name matched one of the drawings that ship with the app.";
    if (n) closeForm();
    else paintForm();
    render();
    return;
  }

  /* ways in from the rest of the app */
  if (e.target.closest("#avatar")) { openForm("profile", {}); return; }
  if (e.target.closest("#tile-pic")) { openForm("tile", {}); return; }
  if (e.target.closest("#add-class")) {
    openForm("class", { day: DAY_KEYS[selected.getDay()], dateISO: isoDate(selected) });
    return;
  }
  /* The detail sheet slides out while the form slides in, so the scrim
     is left alone rather than being torn down and put straight back. */
  const edit = e.target.closest("[data-edit-id]");
  if (edit) {
    $("#sheet").classList.remove("show");
    setTimeout(() => { $("#sheet").hidden = true; }, 260);
    sheetCtx = null;
    openForm("class", { id: edit.dataset.editId, dateISO: edit.dataset.editDate });
  }
});
