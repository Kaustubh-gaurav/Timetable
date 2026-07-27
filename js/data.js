/* ============================================================
   YOUR DATA LIVES HERE. Edit this file, nothing else.

   Source: M.A. Psychology Semester III (2026), Section B,
   Department of Psychology, University of Delhi.
   Teacher initials from the master timetable are expanded to
   full names here (MK = Manoj Kumar, SC = Shalini Chaudhary,
   ES = Eric Soreng, IB = Ishita Bharadwaj, NB = Nandita Babu,
   SM = Subhash Meena, GF = Guest Faculty).
   ============================================================ */

const CONFIG = {
  // Leave this empty. The app asks for a name on the very first open
  // and remembers it. Filling it in here skips that prompt for everyone.
  studentName: "",

  // Used only to colour the attendance ring green or red.
  attendanceThreshold: 75,

  offDayMessage: "No classes today. Enjoy it.",
};

/* Every paper you take, once.
   color: violet, blue, green, yellow, peach, mint
   icon:  user, moon, globe, chart, book, flask, code, sigma, chip, pen */
const SUBJECTS = {
  psychotherapy: { name: "Psychotherapeutic Interventions", code: "DSE 303", color: "violet", icon: "user"  },
  dreams:        { name: "Psychology of Dreams",            code: "DSE 308", color: "blue",   icon: "moon"  },
  cultural:      { name: "Cultural Psychology",             code: "DSC 302", color: "green",  icon: "globe" },
  research:      { name: "Advanced Research Methods",       code: "DSC 301", color: "yellow", icon: "chart" },
  dissertation:  { name: "Dissertation",                    code: "",        color: "peach",  icon: "book"  },
};

/* The weekly grid. Times are 24 hour "HH:MM".
   Gaps of ten minutes or more turn into break pills automatically. */
const TIMETABLE = {
  mon: [
    { subject: "psychotherapy", start: "09:00", end: "10:50", teacher: "Manoj Kumar",       room: "105" },
    { subject: "research",      start: "15:20", end: "17:10", teacher: "Shalini Chaudhary", room: "108" },
  ],
  tue: [
    { subject: "dreams",        start: "11:00", end: "12:50", teacher: "Eric Soreng",   room: "106" },
    { subject: "dissertation",  start: "11:00", end: "12:50", teacher: "",              room: "106" },
    { subject: "cultural",      start: "13:30", end: "15:20", teacher: "Guest Faculty", room: "108" },
  ],
  wed: [
    { subject: "dissertation",  start: "09:00", end: "10:50", teacher: "",            room: "105/106" },
    { subject: "dreams",        start: "13:30", end: "15:20", teacher: "Eric Soreng", room: "105" },
    { subject: "dissertation",  start: "13:30", end: "15:20", teacher: "",            room: "105/106" },
  ],
  thu: [
    { subject: "dissertation",  start: "09:00", end: "10:50", teacher: "",                  room: "106" },
    { subject: "psychotherapy", start: "11:00", end: "12:50", teacher: "Ishita Bharadwaj",  room: "108" },
    { subject: "cultural",      start: "13:30", end: "15:20", teacher: "Nandita Babu",      room: "109" },
  ],
  fri: [
    { subject: "research",      start: "09:00", end: "10:50", teacher: "Subhash Meena", room: "108" },
  ],
  sat: [],
  sun: [],
};
