# Timetable - https://kaustubh-gaurav.github.io/Timetable/

Class schedule and attendance for M.A. Psychology Semester III, Section B,
Department of Psychology, University of Delhi.

A static site. No build step, no server, no account. It installs to a phone
home screen and works with no signal.

## Editing your timetable, in the app

Nobody has to touch the code. On the Schedule screen, **+** adds a class and
tapping any class opens it, where **Edit this class** changes the name, teacher,
sticker, room, start and end time, class code, colour, and whether it is a
practical.

Every edit asks what it applies to:

- **Every week**, which changes the weekly slot itself.
- **Just that date**, which moves or cancels one occurrence and leaves the rest
  of the term alone. A cancelled class still shows on that day, struck through,
  so you can see it was cancelled and put it back.

Two classes with the same name are treated as the same paper, so they share a
colour, a code and a sticker, and their attendance adds up together.

Tapping your profile picture opens your name, your picture, and the upload
option below. Tapping the picture tile on the home screen swaps that picture for
anything off the camera roll, and offers the frog back afterwards.

A class can be any of eleven colours. Adding one to `COLORS` in
`js/schedule.js` also needs a matching `--<name>-bg` and `--<name>-ink` in the
stylesheet, or the class comes out with no colour at all.

## Uploading a timetable

Profile picture, then **Upload a timetable**. The file is read on the phone
itself and nothing is uploaded anywhere.

| Works | Notes |
| --- | --- |
| `.xlsx` | Excel. Google Sheets and Numbers both export to it. |
| `.docx` | Word, where the timetable is a table rather than typed out as lines. |
| `.csv` `.txt` `.tsv` | One class per line, or a pasted week grid. |

Either shape is understood: a week grid with days down one side and times along
the other, either way round, or one class per row under a header naming the
columns. Merged cells are handled, so a double period comes through as one block
rather than two. A bare `1:30` is read as half one in the afternoon, because
college days run 8am to 8pm.

**A photo, a screenshot or a PDF cannot be read.** That needs text recognition,
which an app with no backend has nowhere to run. Use the file the timetable came
from, or paste it as text.

An import always stops at a preview first, and never writes anything until you
confirm. Real timetable files are messy, so expect to fix a couple of entries
afterwards by tapping them. Attendance you have already marked is always kept.

An import replaces the whole week and there is no undo, on purpose: a "restore
the original" button sitting next to it is a one tap way to lose a term of
edits. To start over, clear the site data for the app in browser settings.

## Sharing a timetable (temporary)

Profile picture, then **Share my timetable**. It produces a link with the whole
timetable packed into the URL itself, since there is no server to put it on.
Whoever opens it sees the same preview an upload gets and is asked before
anything is replaced.

The classes, their colours and their stickers all travel. Attendance, names and
profile pictures never do. The current 26 class timetable makes a **715
character** link.

Pictures uploaded as stickers travel too, redrawn to 64px first, but they are
almost all of the link's length: roughly **1500 characters each**, against 715
for an entire timetable. The share sheet has a switch to leave them out, on by
default, and shows the character count either way. Nothing breaks at these
sizes, since a hash is never sent to the server, but a very long link can get
shortened by whatever app it is pasted into.

**This feature is meant to be removed.** It lives entirely in `js/share.js`.
Deleting it means deleting three things:

1. `js/share.js`
2. its `<script>` tag in `index.html`
3. its line in `SHELL` in `sw.js`

Everything else degrades on its own: the row in the profile sheet and the check
on startup both test `typeof` first, so they render nothing once the file is
gone. The leftovers are two guard lines, one CSS block and one icon, all marked
`share link:`. Bump `CACHE` afterwards.

Anything arriving through a link is treated as hostile. Lengths are capped, days
and times must be in range, and the colour has to be one the stylesheet defines,
because it is written straight into a `style` attribute. An incoming picture has
to be webp, png or jpeg; **svg is refused**, since an svg can carry script and
the string goes straight into an `img src`.

## Editing the shipped timetable, in the code

`js/data.js` is the timetable new installs start from. The app copies it into
the device on first open and reads only the copy afterwards, so editing
`data.js` on its own changes what a *new* phone gets, not what an existing one
shows.

To push a corrected timetable onto phones that already have one, raise
**`CONFIG.timetableVersion`**. Each device records which version it copied, so a
higher number makes it take the shipped timetable again the next time it opens.

Be deliberate about it. A bump overwrites whatever that student was carrying,
including classes they added or edited and single dates they cancelled. What
they cannot recreate is kept: attendance, their name, their pictures and their
sticker drawer all live elsewhere and are not touched. Do not raise it for a
change only new installs need.

- `CONFIG.studentName` should stay empty. The app asks for a name on the very
  first open and remembers it on that device.
- `SUBJECTS` is each paper once, with its colour and code.
- `TIMETABLE` is the weekly grid. Times are 24 hour `"HH:MM"`.
  Gaps of ten minutes or more become break pills on their own.

After editing any file, bump `CACHE` in `sw.js` so phones that already installed
the app pick up the change instead of serving the old copy.

## How the code is laid out

| File | Holds |
| --- | --- |
| `js/data.js` | the timetable shipped with the app |
| `js/store.js` | this device's storage: attendance, edits, name, picture |
| `js/schedule.js` | shared helpers, and the one place that answers "what is on this date" |
| `js/import.js` | reading `.xlsx`, `.docx` and `.csv`, including the zip and xml |
| `js/edit.js` | the class form, the profile, and the upload flow |
| `js/app.js` | drawing the two screens |

Nothing outside `schedule.js` reads `data.js` directly, because by the time the
app draws anything the student may have replaced the timetable entirely.

## Adding quotes

`js/quotes.js` holds 500. One appears per day, picked by date, in a fixed shuffled
order, so the same day always shows the same quote and none repeats for 500 days.
Add more to the list and the cycle simply gets longer.

## Attendance

Tap any class to mark yourself present or absent. Marks are keyed by date, subject
and start time, so the same paper twice in a week counts separately. They are saved
in the browser on that device only. Nothing is uploaded and there is no account, so
clearing browser data clears the record.

A class you never marked counts as unknown, not as an absence.

## Images

`img/avatar.png` is the profile picture new installs start with. Tapping it in
the app replaces it with one off the camera roll, redrawn to 192px and kept on
the device.

Class stickers are one of three things: a drawing from `img/subjects/`, an
emoji, or a picture you upload, which is redrawn to 128px. An uploaded one is
kept in a drawer of up to 24, so it can go on a second class without uploading
it again, and each carries an **x** in the picker to throw it out. Deleting one
takes it off every class wearing it, since otherwise it would sit there with no
way left to change it.

`img/subjects/<key>.png` is keyed to the subject of the same name in `data.js`.
`internship` deliberately has no file. Because an import writes its own subject
names, a replaced timetable used to come back with no artwork at all; names are
now matched loosely against the shipped ones, so
`": Psychotherapeutic Interventions IB Sec-A:106"` still finds its drawing.
**Put the original stickers back** in the profile sheet does the same pass over
an existing timetable, leaving emoji and uploaded pictures alone.

## The background pattern

The page sits on `img/cats.webp`, a hand drawn cat print, tiled over the cream
by `body::before`. It is anchored to the document, so **it scrolls with the
page**. A pattern that stays put while the cards slide over it reads as a
backdrop rather than as the surface the app is on.

**`opacity` in that rule is the whole dial**, and it wants to stay low. The
drawing is pure black line on white, so at full strength it stops being a
background and starts being content. Useful range:

| | |
| --- | --- |
| `.06` | barely there |
| `.07` | shipped. Noticeable only if you look for it |
| `.1` | reads as surface rather than drawing |
| `.16` | clearly a cat print |
| `.24`+ | competes with the cards |

It tiles at 300px rather than using `cover`, which would scale the cats with
the length of the page and give a busy Wednesday visibly bigger cats than a
quiet Monday.

**The drawing is not a seamless tile, and this is accepted rather than
overlooked.** Cats bleed off all four edges and the halves do not line up, so a
cat is cut every 300px across and every 463px down. Measured, not guessed: the
wrapping edges score about 46 where genuinely neighbouring strips score 17. At
`.07` it does not read. Two fixes were tried and rejected: cropping to the
cleanest lines in the drawing shrinks the tile to 315px, tightening the repeat
far more than the seam costs, and the emptiest column still holds ink; deleting
every cat that touches the border tiles perfectly but leaves an empty lane at
each join, and a regular lattice looks worse than a cut cat. **If the opacity
ever goes above about `.16`, rebuild the tile properly rather than nudging
these numbers.**

Rebuild the asset from `img/cats-source.png` by resizing to 600px wide and
saving as WebP at quality 80. The source is kept only so the tile can be
re-cut; nothing fetches it and it is not in the service worker shell.

`icons/` holds the home screen icons. Both were cut from source
images with `System.Drawing` rather than by hand, so to swap either one, replace
the source and regenerate at 192, 512 and 180, plus a maskable 512 whose artwork
sits inside the middle 70 percent so phones can crop the edge safely.

## Running it locally

    python -m http.server 8123

Then open http://127.0.0.1:8123

## Deploying

Push to GitHub and turn on Pages (Settings, Pages, deploy from branch, root).
Pages serves over HTTPS, which is what makes the install and the offline mode work.

On Android, Chrome offers "Install app". On iPhone, open it in Safari and use
Share, then "Add to Home Screen".
