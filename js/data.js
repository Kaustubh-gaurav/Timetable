/* ============================================================
   THE TIMETABLE THE APP SHIPS WITH.

   This is the starting point, not the live data. On first open the app
   copies all of it into the device's own storage and reads only that
   copy afterwards, so a student can add, edit and delete classes, or
   upload a different timetable entirely, without touching this file.

   Editing here changes what a NEW install gets. A phone already using
   the app picks the change up through "Restore the original" in the
   profile sheet.

   Source: M.A. Psychology Semester III (2026), personal timetable,
   Department of Psychology, University of Delhi.
   Papers taken: DSE 303, DSE 308, DSC 301, DSC 302, plus
   Dissertation and Internship blocks.

   The source grid is in 55 minute columns. Consecutive columns with
   the same class are merged into one block here, so a double period
   reads as 9:00 to 10:50 rather than as two separate entries.
   ============================================================ */

const CONFIG = {
  // Leave this empty. The app asks for a name on the very first open
  // and remembers it. Filling it in here skips that prompt for everyone.
  studentName: "",

  // Used only to colour the attendance figure green or red.
  attendanceThreshold: 75,

  // Bump this when the timetable below changes and every phone should be
  // made to take the new one. Each device remembers which version it
  // copied, so raising this number replaces what it is carrying the next
  // time it opens, INCLUDING any classes the student added or edited and
  // any single dates they cancelled.
  //
  // Attendance, their name, their pictures and their stickers are kept.
  //
  // Leave it alone for a change only new installs need to see.
  timetableVersion: 2,
};

/* Every paper you take, once.
   color: violet, blue, green, yellow, peach, mint
   Each key also needs a sticker at img/subjects/<key>.png. Add a subject
   here, drop a matching png in that folder. */
const SUBJECTS = {
  psychotherapy: { name: "Psychotherapeutic Interventions", code: "DSE 303", color: "violet" },
  dreams:        { name: "Psychology of Dreams",            code: "DSE 308", color: "blue"   },
  cultural:      { name: "Cultural Psychology",             code: "DSC 302", color: "green"  },
  research:      { name: "Advanced Research Methods",       code: "DSC 301", color: "yellow" },
  dissertation:  { name: "Dissertation",                    code: "",        color: "peach"  },
  internship:    { name: "Internship",                      code: "",        color: "mint"   },
};

/* The weekly grid. Times are 24 hour "HH:MM".
   Add practicum: true to mark a session as a practical.
   Gaps of ten minutes or more turn into break pills automatically. */
const TIMETABLE = {
  mon: [
    { subject: "psychotherapy", start: "09:00", end: "10:50", teacher: "Manoj Kumar",       room: "105" },
    { subject: "psychotherapy", start: "11:00", end: "11:55", teacher: "Manoj Kumar",       room: "105", practicum: true },
    { subject: "psychotherapy", start: "11:55", end: "12:50", teacher: "Ishita Bharadwaj",  room: "109", practicum: true },
    { subject: "research",      start: "15:20", end: "17:10", teacher: "Shalini Chaudhary", room: "108" },
  ],
  tue: [
    { subject: "dreams",        start: "11:00", end: "12:50", teacher: "Eric Soreng",   room: "106", practicum: true },
    { subject: "dissertation",  start: "11:00", end: "12:50", teacher: "",              room: ""    },
    { subject: "cultural",      start: "13:30", end: "15:20", teacher: "Guest Faculty", room: "108" },
  ],
  wed: [
    { subject: "dreams",        start: "09:00", end: "10:50", teacher: "Suneet Varma",      room: "106", practicum: true },
    { subject: "dissertation",  start: "09:00", end: "10:50", teacher: "",                  room: ""    },
    { subject: "research",      start: "11:00", end: "11:55", teacher: "Subhash Meena",     room: "105", practicum: true },
    { subject: "research",      start: "11:55", end: "12:50", teacher: "Shalini Chaudhary", room: "106", practicum: true },
    { subject: "dreams",        start: "13:30", end: "15:20", teacher: "Eric Soreng",       room: "105" },
    { subject: "dissertation",  start: "13:30", end: "15:20", teacher: "",                  room: ""    },
    { subject: "psychotherapy", start: "15:20", end: "17:10", teacher: "Manoj Kumar",       room: "105", practicum: true },
  ],
  thu: [
    { subject: "dissertation",  start: "09:00", end: "10:50", teacher: "",                 room: ""    },
    { subject: "psychotherapy", start: "11:00", end: "12:50", teacher: "Ishita Bharadwaj", room: "108" },
    { subject: "cultural",      start: "13:30", end: "15:20", teacher: "Nandita Babu",     room: "109" },
    { subject: "cultural",      start: "15:20", end: "16:15", teacher: "Nandita Babu",     room: "109", practicum: true },
    { subject: "cultural",      start: "16:15", end: "17:10", teacher: "Guest Faculty",    room: "108", practicum: true },
  ],
  fri: [
    { subject: "research",      start: "09:00", end: "10:50", teacher: "Subhash Meena",     room: "108" },
    { subject: "dreams",        start: "11:00", end: "12:50", teacher: "Suneet Varma",      room: "124" },
    { subject: "research",      start: "13:30", end: "14:25", teacher: "Subhash Meena",     room: "108", practicum: true },
    { subject: "research",      start: "14:25", end: "15:20", teacher: "Shalini Chaudhary", room: "109", practicum: true },
    { subject: "cultural",      start: "15:20", end: "16:15", teacher: "Nandita Babu",      room: "109", practicum: true },
    { subject: "cultural",      start: "16:15", end: "17:10", teacher: "Guest Faculty",     room: "108", practicum: true },
  ],
  sat: [
    { subject: "internship",    start: "15:20", end: "17:10", teacher: "", room: "" },
  ],
  sun: [],
};
