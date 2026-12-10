export const UK_TZ = "Europe/London";

export const HIJRI_MONTHS = [
  "Muharram",
  "Safar",
  "Rabi al-Awwal",
  "Rabi al-Thani",
  "Jumada al-Awwal",
  "Jumada al-Thani",
  "Rajab",
  "Sha'ban",
  "Ramadan",
  "Shawwal",
  "Dhu al-Qa'dah",
  "Dhu al-Hijjah",
];

/* ------------------------------------------------------------------ */
/* How Hijri dates are worked out (changed 10 Dec 2026)                */
/*                                                                     */
/* The site follows the global sighting opinion: a month starts on the */
/* first day any country declares the crescent seen.                   */
/*                                                                     */
/* Until Dec 2026 it followed UK sighting (Wifaqul Ulama), from a      */
/* table that had to be updated by hand every month, and it fell three */
/* months behind. Now the default is Intl's "islamic-umalqura", the    */
/* Saudi calendar, which needs no upkeep and in practice starts the    */
/* month on the same day as the earliest declared sighting (Rajab      */
/* 1448: Saudi Arabia, the UAE and Egypt all declared 10 Dec, and so   */
/* does Umm al-Qura).                                                  */
/*                                                                     */
/* Umm al-Qura is a calculation, not a sighting: it opens a month when */
/* the moon sets after the sun at Mecca. If, some month, no country    */
/* declares a sighting until the day after, add that month's real      */
/* start to HIJRI_OVERRIDES below. That should be rare, and only that  */
/* month needs a row; every month without one follows Umm al-Qura.     */
/* ------------------------------------------------------------------ */

type MonthStart = {
  /** First Gregorian day of the Hijri month, as a UK calendar day. */
  gregorian: string;
  /** 1 = Muharram ... 12 = Dhu al-Hijjah. */
  month: number;
  year: number;
};

/**
 * Months whose declared start differed from Umm al-Qura, one row each.
 * Example: Ramadan 1448 declared on 9 Feb 2027 rather than Umm al-Qura's
 * 8 Feb would be { gregorian: "2027-02-09", month: 9, year: 1448 }.
 * The month before then runs a day longer, and the month after starts on
 * Umm al-Qura's date again unless it has a row of its own.
 */
export const HIJRI_OVERRIDES: MonthStart[] = [];

const MAX_MONTH_LENGTH = 30;

const UK_DAY_KEY = new Intl.DateTimeFormat("en-CA", {
  timeZone: UK_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Which UK calendar day an instant falls on, as "YYYY-MM-DD". */
function ukDayKeyLocal(date: Date): string {
  return UK_DAY_KEY.format(date);
}

/** Whole days between two "YYYY-MM-DD" keys, anchored at noon to dodge DST. */
function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T12:00:00Z`);
  const b = Date.parse(`${to}T12:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

export type HijriDate = {
  day: number;
  month: number;
  year: number;
  monthName: string;
  /** True when the date falls in a month listed in HIJRI_OVERRIDES. */
  sighted: boolean;
};

const INTL_HIJRI = new Intl.DateTimeFormat("en-GB-u-ca-islamic-umalqura", {
  timeZone: UK_TZ,
  day: "numeric",
  month: "numeric",
  year: "numeric",
});

function fromIntl(date: Date): HijriDate | null {
  try {
    const parts = INTL_HIJRI.formatToParts(date);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";

    const day = Number(get("day"));
    const month = Number(get("month"));
    const year = Number(get("year").replace(/[^0-9]/g, ""));
    const monthName = HIJRI_MONTHS[month - 1];
    if (!day || !month || !year || !monthName) return null;

    return { day, month, year, monthName, sighted: false };
  } catch {
    return null;
  }
}

const DAY_MS = 86_400_000;

/** "YYYY-MM-DD" plus a number of days. */
function addDays(key: string, days: number): string {
  return new Date(Date.parse(`${key}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

function intlOn(key: string): HijriDate | null {
  return fromIntl(new Date(`${key}T12:00:00Z`));
}

/** Months as one running number, so Muharram follows Dhu al-Hijjah. */
const monthIndex = (year: number, month: number) => year * 12 + (month - 1);

/**
 * When a month starts: the declared date from HIJRI_OVERRIDES if there is
 * one, otherwise Umm al-Qura's. Working month by month (not by shifting
 * days) keeps every month 29 or 30 days long either side of an override.
 */
function monthStartKey(index: number, intlStart: string): string {
  const override = HIJRI_OVERRIDES.find((o) => monthIndex(o.year, o.month) === index);
  return override ? override.gregorian : intlStart;
}

export function toHijri(date: Date): HijriDate | null {
  const key = ukDayKeyLocal(date);
  const here = intlOn(key);
  if (!here) return null;
  if (HIJRI_OVERRIDES.length === 0) return here;

  // Umm al-Qura's start of this month and its neighbours.
  const thisStart = addDays(key, 1 - here.day);
  const before = intlOn(addDays(thisStart, -1));
  const prevStart = before ? addDays(thisStart, -before.day) : addDays(thisStart, -30);
  const nextStart = intlOn(addDays(thisStart, 29))?.day === 1
    ? addDays(thisStart, 29)
    : addDays(thisStart, 30);

  const i = monthIndex(here.year, here.month);
  const candidates = [
    { index: i - 1, start: monthStartKey(i - 1, prevStart) },
    { index: i, start: monthStartKey(i, thisStart) },
    { index: i + 1, start: monthStartKey(i + 1, nextStart) },
  ];
  // No month is shorter than 29 days: after a late declared start, the next
  // month cannot begin on Umm al-Qura's date if that comes too soon.
  for (let k = 1; k < candidates.length; k++) {
    const earliest = addDays(candidates[k - 1].start, 29);
    if (candidates[k].start < earliest) candidates[k].start = earliest;
  }

  // The latest month that has started by this day.
  const found = candidates.filter((c) => c.start <= key).pop();
  if (!found) return here;

  const day = daysBetween(found.start, key) + 1;
  if (day < 1 || day > MAX_MONTH_LENGTH) return here;

  const year = Math.floor(found.index / 12);
  const month = (found.index % 12) + 1;
  return {
    day,
    month,
    year,
    monthName: HIJRI_MONTHS[month - 1],
    sighted: HIJRI_OVERRIDES.some((o) => monthIndex(o.year, o.month) === found.index),
  };
}

export type HijriMonthRange = {
  year: number;
  month: number;
  monthName: string;
  /** First and last Gregorian days of the month, as UK "YYYY-MM-DD" keys. */
  start: string;
  end: string;
};

/**
 * The given Hijri month (1-12): the one running now, or else the next one.
 * Used by the month pages (/rajab and the like), so the page moves on to
 * next year's month once this one is over.
 */
export function hijriMonthRange(month: number, now: Date = new Date()): HijriMonthRange | null {
  const monthOn = (key: string) => toHijri(new Date(`${key}T12:00:00Z`));
  const today = ukDayKeyLocal(now);

  let key = today;
  let found: HijriDate | null = null;
  for (let i = 0; i < 400; i++, key = addDays(key, 1)) {
    const h = monthOn(key);
    if (h?.month === month) {
      found = h;
      break;
    }
  }
  if (!found) return null;

  let start = key;
  while (monthOn(addDays(start, -1))?.month === month) start = addDays(start, -1);
  let end = key;
  while (monthOn(addDays(end, 1))?.month === month) end = addDays(end, 1);

  return { year: found.year, month, monthName: found.monthName, start, end };
}

/** The UK date of a given day of a month range, as a "YYYY-MM-DD" key. */
export function hijriDayKey(range: HijriMonthRange, day: number): string {
  return addDays(range.start, day - 1);
}

/** "Rabi al-Awwal" is too long for a day cell; keep the distinguishing part. */
const SHORT_MONTHS = [
  "Muharram",
  "Safar",
  "Rabi I",
  "Rabi II",
  "Jumada I",
  "Jumada II",
  "Rajab",
  "Sha'ban",
  "Ramadan",
  "Shawwal",
  "Dhu Qa'dah",
  "Dhu Hijjah",
];

/** "2 Rabi II" — short enough for a day cell. */
export function hijriShort(date: Date): string {
  const h = toHijri(date);
  if (!h) return "";
  return `${h.day} ${SHORT_MONTHS[h.month - 1]}`;
}

/** "2 Rabi al-Thani 1448 AH" — the long form used on event pages. */
export function hijriLong(date: Date): string | null {
  const h = toHijri(date);
  if (!h) return null;
  return `${h.day} ${h.monthName} ${h.year} AH`;
}
