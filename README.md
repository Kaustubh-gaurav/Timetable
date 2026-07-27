# Timetable

Class schedule and attendance for M.A. Psychology Semester III, Section B,
Department of Psychology, University of Delhi.

A static site. No build step, no server, no account. It installs to a phone
home screen and works with no signal.

## Editing your timetable

Everything you would ever want to change lives in `js/data.js`:

- `CONFIG.studentName` should stay empty. The app asks for a name on the very
  first open and remembers it on that device. Filling this in skips the prompt.
- `SUBJECTS` is each paper once, with its colour and icon.
- `TIMETABLE` is the weekly grid. Times are 24 hour `"HH:MM"`.
  Gaps of ten minutes or more become break pills on their own.

Nothing else needs touching. After editing, bump `CACHE` in `sw.js` so phones
that already installed the app pick up the change instead of serving the old copy.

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

`img/avatar.png` is the fixed profile picture and there is no way to change it
in the app. `icons/` holds the home screen icons. Both were cut from source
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
