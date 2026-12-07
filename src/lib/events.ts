import { cache } from "react";
import { supabase } from "./supabaseClient";
import { UK_TZ } from "./hijri";
import {
  type EventRow,
  citySlug,
  eventLocationLine,
  eventSlug,
  eventTitle,
  eventUrl,
  formatDateLong,
  formatTime,
  monthKey,
  toDate,
} from "./event-format";
import {
  calendarRrule,
  describeRule,
  occurrenceInstants,
  parseRule,
} from "./recurrence";

import { SITE_URL } from "./brand";
import { buildIcs } from "./ics";
import { LONDON, londonArea } from "./london";

// Kept here as well as in ./brand, as most pages import it from here.
export { SITE_URL };

// Re-exported so existing imports from "@/lib/events" keep working.
export { UK_TZ } from "./hijri";
export * from "./event-format";

/* ------------------------------------------------------------------ */
/* Queries                                                             */
/* ------------------------------------------------------------------ */

/**
 * The extraction model sometimes emits the STRING "null" (or "N/A", "unknown")
 * rather than a JSON null, and those land in the database as real text — which
 * is why an unknown organiser rendered as the word "null" on the page. Cleaned
 * here at the single point every route reads through, so no template has to
 * defend against it individually.
 */
const NOT_A_VALUE = new Set([
  "null",
  "none",
  "nil",
  "n/a",
  "na",
  "unknown",
  "not specified",
  "not stated",
  "tbc",
  "tbd",
  "-",
  "--",
  "undefined",
]);

function cleanText(value: string | null): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  if (trimmed === "") return null;
  return NOT_A_VALUE.has(trimmed.toLowerCase()) ? null : trimmed;
}

const SMALL_WORDS = new Set(["on", "upon", "under", "in", "le", "the", "of", "by", "and"]);

/**
 * "BRADFORD" and "bradford" to "Bradford", so a shouted city cannot make a
 * second /cities/bradford entry. Mixed case is kept as typed. The bot does
 * the same (and maps neighbourhoods to their town) when it saves an event;
 * this is the safety net for rows saved before that.
 */
function tidyCity(value: string | null): string | null {
  const city = cleanText(value)?.replace(/\s+/g, " ") ?? null;
  if (!city || (city !== city.toUpperCase() && city !== city.toLowerCase())) {
    return city;
  }
  return city
    .toLowerCase()
    .split(/([\s-]+)/)
    .map((part, i) =>
      i > 0 && SMALL_WORDS.has(part) ? part : part.charAt(0).toUpperCase() + part.slice(1)
    )
    .join("");
}

function cleanRow(ev: EventRow): EventRow {
  const city = tidyCity(ev.city);
  // Every London area is filed under London; the area is kept for display.
  const area = londonArea(city);
  return {
    ...ev,
    title: cleanText(ev.title),
    organiser: cleanText(ev.organiser),
    venue_name: cleanText(ev.venue_name),
    city: area === null ? city : LONDON,
    area: area || null,
    notes: cleanText(ev.notes),
    source_caption: cleanText(ev.source_caption),
    tags:
      ev.tags
        ?.map((t) => cleanText(t))
        .filter((t): t is string => Boolean(t)) ?? null,
  };
}

/**
 * All published events. Cached per-request by React, and the routes that use
 * it set their own `revalidate`, so this hits Supabase rarely.
 *
 * A failed read THROWS at runtime. Next then keeps serving the last good
 * version of the page and retries on the next request, whereas returning []
 * used to cache an empty calendar, and "not found" event pages that Google
 * recorded, until the next revalidation. During `next build` it still
 * returns [], so a Supabase outage cannot stop a deploy.
 */
const BUILDING = process.env.NEXT_PHASE === "phase-production-build";

/**
 * Only the columns the site shows. "*" also pulled source_ocr (the poster's
 * raw OCR text) and confidence, which no page uses: about a fifth of every
 * download, and this read runs on every page regeneration. It used up the
 * free Supabase egress allowance in December 2026.
 */
const EVENT_COLUMNS = [
  "id",
  "created_at",
  "title",
  "organiser",
  "start_datetime_utc",
  "end_datetime_utc",
  "venue_name",
  "city",
  "tags",
  "notes",
  "poster_url",
  "source_caption",
  "status",
  "recurrence_rule",
  "recurrence_text",
  "recurrence_open",
].join(",");

export const getAllEvents = cache(async (): Promise<EventRow[]> => {
  let failure: string;
  try {
    const { data, error } = await supabase
      .from("events")
      .select(EVENT_COLUMNS)
      .eq("status", "published")
      .order("start_datetime_utc", { ascending: true });

    if (!error) return ((data ?? []) as unknown as EventRow[]).map(cleanRow);
    failure = error.message;
  } catch (err) {
    failure = err instanceof Error ? err.message : String(err);
  }
  console.error("Loading events from Supabase failed:", failure);
  if (BUILDING) return [];
  throw new Error(`Could not load events: ${failure}`);
});

/* ------------------------------------------------------------------ */
/* Repeating events                                                    */
/* ------------------------------------------------------------------ */

/** True when the row repeats (has a rule the site understands). */
export function isSeries(ev: EventRow): boolean {
  return parseRule(ev.recurrence_rule) !== null;
}

/**
 * A copy of the row moved to one session of its series, keeping the
 * session's length. Every helper that reads start/end (times, the 2-hour
 * estimate, markup, cards) then works on a session unchanged.
 */
export function atSession(ev: EventRow, startMs: number): EventRow {
  const start = toDate(ev.start_datetime_utc);
  // occurrenceEnd, not the raw column: older rows stored the SERIES end there.
  const end = occurrenceEnd(ev);
  const length = start && end ? end.getTime() - start.getTime() : null;
  return {
    ...ev,
    start_datetime_utc: new Date(startMs).toISOString(),
    end_datetime_utc: length !== null ? new Date(startMs + length).toISOString() : null,
    series_start_utc: ev.series_start_utc ?? ev.start_datetime_utc,
  };
}

/** Every session of a series, first to last (a one-off gives itself). */
export function eventSessions(ev: EventRow): EventRow[] {
  if (!isSeries(ev)) return [ev];
  return occurrenceInstants(ev.start_datetime_utc, ev.recurrence_rule).map((t) =>
    atSession(ev, t)
  );
}

/**
 * When an event drops off the upcoming lists, as ms since the epoch: the end
 * of the UK day on which it finishes.
 *
 * It used to be 12 hours after the end, which meant the upcoming list changed
 * at odd times all through the day. Every page shows part of that list (the
 * related events on each event page, the city counts, the calendar), so each
 * change made all ~400 pages different and Vercel stored every one again,
 * which used up the free ISR write allowance in December 2026. Ending the
 * listing at midnight means the lists change once a day, not dozens of times.
 *
 * Reads the end through occurrenceEnd(), never end_datetime_utc directly:
 * older rows for a recurring class stored the LAST DATE OF THE SERIES there,
 * which kept a talk from 21 September listed as "upcoming" until 21 November.
 * A timed event with no end uses the same two-hour estimate as eventEnd().
 * An event with no time printed (midnight) counts as ending on its own day.
 */
function listedUntil(ev: EventRow): number | null {
  const start = toDate(ev.start_datetime_utc);
  if (!start) return null;
  const end = occurrenceEnd(ev);
  let finishes: Date;
  if (end) {
    finishes = end;
  } else if (formatTime(ev.start_datetime_utc)) {
    finishes = new Date(start.getTime() + ESTIMATED_DURATION_MS);
  } else {
    finishes = start;
  }
  return endOfUkDay(finishes);
}

/** 23:59 UK time on the day of the given instant, as ms since the epoch. */
function endOfUkDay(d: Date): number {
  const p = ukParts(d);
  return ukWallToDate(p.y, p.mo, p.day, 23, 59).getTime();
}

function stillOn(ev: EventRow, now: number): boolean {
  const until = listedUntil(ev);
  return until !== null && until >= now;
}

/** The next session that has not finished, or null once the series is over. */
export function nextSession(ev: EventRow, now = Date.now()): EventRow | null {
  return eventSessions(ev).find((s) => stillOn(s, now)) ?? null;
}

const byStart = (a: EventRow, b: EventRow) =>
  (a.start_datetime_utc ?? "").localeCompare(b.start_datetime_utc ?? "");

/**
 * Events that have not finished yet. A series appears ONCE, moved to its
 * next session, so a weekly class does not fill a list with copies of
 * itself; it stays upcoming until its last session has passed.
 */
export const getUpcomingEvents = cache(async (): Promise<EventRow[]> => {
  const all = await getAllEvents();
  const now = Date.now();
  const out: EventRow[] = [];
  for (const ev of all) {
    if (isSeries(ev)) {
      const next = nextSession(ev, now);
      if (next) out.push(next);
    } else if (stillOn(ev, now)) {
      out.push(ev);
    }
  }
  return out.sort(byStart);
});

/**
 * For the calendar grid: every session in the next `days` days, so a weekly
 * class shows on each date it runs. Lists use getUpcomingEvents instead.
 */
export const getCalendarSessions = cache(
  async (days = 49): Promise<EventRow[]> => {
    const all = await getAllEvents();
    const now = Date.now();
    // Whole UK days, so the window moves at midnight and not every minute
    // (a moving edge would change the homepage on every regeneration).
    const horizon = endOfUkDay(new Date(now + days * 86_400_000));
    const out: EventRow[] = [];
    for (const ev of all) {
      for (const s of eventSessions(ev)) {
        const start = toDate(s.start_datetime_utc)?.getTime();
        if (start !== undefined && start <= horizon && stillOn(s, now)) out.push(s);
      }
    }
    return out.sort(byStart);
  }
);

export const getEventBySlug = cache(
  async (slug: string): Promise<EventRow | null> => {
    const all = await getAllEvents();
    return all.find((ev) => eventSlug(ev) === slug) ?? null;
  }
);

export type CitySummary = {
  name: string;
  slug: string;
  upcoming: number;
  total: number;
};

export const getCitySummaries = cache(async (): Promise<CitySummary[]> => {
  const [all, upcoming] = await Promise.all([
    getAllEvents(),
    getUpcomingEvents(),
  ]);

  const totals = new Map<string, number>();
  for (const ev of all) {
    if (!ev.city) continue;
    totals.set(ev.city, (totals.get(ev.city) ?? 0) + 1);
  }

  const upcomingCounts = new Map<string, number>();
  for (const ev of upcoming) {
    if (!ev.city) continue;
    upcomingCounts.set(ev.city, (upcomingCounts.get(ev.city) ?? 0) + 1);
  }

  return Array.from(totals.entries())
    .map(([name, total]) => ({
      name,
      slug: citySlug(name),
      total,
      upcoming: upcomingCounts.get(name) ?? 0,
    }))
    .sort(
      (a, b) => b.upcoming - a.upcoming || a.name.localeCompare(b.name)
    );
});

export const getCityBySlug = cache(
  async (slug: string): Promise<CitySummary | null> => {
    const cities = await getCitySummaries();
    return cities.find((c) => c.slug === slug) ?? null;
  }
);

export const getEventsInCity = cache(
  async (cityName: string): Promise<{ upcoming: EventRow[]; past: EventRow[] }> => {
    const all = await getAllEvents();
    const upcomingAll = await getUpcomingEvents();
    const upcomingIds = new Set(upcomingAll.map((e) => e.id));
    const inCity = all.filter((ev) => ev.city === cityName);
    return {
      // From the upcoming list, not the raw rows, so a series shows at its
      // next session rather than its first.
      upcoming: upcomingAll.filter((ev) => ev.city === cityName),
      past: inCity
        .filter((ev) => !upcomingIds.has(ev.id))
        .sort((a, b) =>
          (b.start_datetime_utc ?? "").localeCompare(a.start_datetime_utc ?? "")
        ),
    };
  }
);

/* ------------------------------------------------------------------ */
/* Presentation helpers                                                */
/* ------------------------------------------------------------------ */




/** Short human description used for meta descriptions and cards. */
export function eventDescription(ev: EventRow): string {
  const pattern = describeRule(ev.recurrence_rule, ev.start_datetime_utc);
  const firstStart = ev.series_start_utc ?? ev.start_datetime_utc;
  const when = pattern
    ? `${pattern[0].toLowerCase()}${pattern.slice(1)}, from ${formatDateLong(firstStart)}`
    : formatDateLong(ev.start_datetime_utc);
  const time = formatTime(ev.start_datetime_utc);
  const where = eventLocationLine(ev);

  const bits = [
    `${eventTitle(ev)}${pattern ? ", " : " on "}${when}${time ? ` at ${time}` : ""}${
      where ? `, ${where}` : ""
    }.`,
    ev.organiser ? `Organised by ${ev.organiser}.` : "",
  ].filter(Boolean);

  const caption = ev.source_caption?.replace(/\s+/g, " ").trim();
  const base = bits.join(" ").replace(/\s+/g, " ").trim();
  const full = caption ? `${base} ${caption}` : base;
  return full.length > 300 ? `${full.slice(0, 297).trimEnd()}...` : full;
}

/**
 * Most posters give a start time but no finish, so a timed event with no
 * recorded end is assumed to run for two hours. The assumption lives here
 * so the event page, the JSON-LD and the Google Calendar link all agree,
 * and the page labels it as an estimate. Events with no start time (the
 * midnight convention) get no estimate: they are treated as all-day.
 */
export const ESTIMATED_DURATION_MS = 2 * 60 * 60 * 1000;

export type EventEnd = { iso: string; estimated: boolean };

/**
 * The longest a single occurrence can plausibly run (a weekend retreat or a
 * three-day conference). A recorded end further out than this is the end of
 * a recurring series ("every second Wednesday until 21 November"), not of
 * the event on this page.
 */
export const MAX_EVENT_SPAN_MS = 3 * 24 * 60 * 60 * 1000;

const ukClockFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: UK_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function ukParts(d: Date) {
  const p = Object.fromEntries(
    ukClockFormat.formatToParts(d).map((x) => [x.type, Number(x.value)])
  );
  return { y: p.year, mo: p.month, day: p.day, h: p.hour, mi: p.minute };
}

/** UK wall-clock time to an instant, correct either side of a clock change. */
function ukWallToDate(y: number, mo: number, day: number, h: number, mi: number): Date {
  const wallAsUtc = Date.UTC(y, mo - 1, day, h, mi);
  const seen = ukParts(new Date(wallAsUtc));
  const offset = Date.UTC(seen.y, seen.mo - 1, seen.day, seen.h, seen.mi) - wallAsUtc;
  return new Date(wallAsUtc - offset);
}

/**
 * The recorded end of THIS occurrence, or null if there isn't a usable one.
 * When the stored end is a series end, its clock time is moved onto the
 * start's day, so "19:30, ends 21:00 on 21 Nov" becomes 19:30 to 21:00.
 */
export function occurrenceEnd(ev: EventRow): Date | null {
  const start = toDate(ev.start_datetime_utc);
  const end = toDate(ev.end_datetime_utc);
  if (!start || !end || end.getTime() <= start.getTime()) return null;
  if (end.getTime() - start.getTime() <= MAX_EVENT_SPAN_MS) return end;

  const s = ukParts(start);
  const e = ukParts(end);
  const sameDay = ukWallToDate(s.y, s.mo, s.day, e.h, e.mi);
  return sameDay.getTime() > start.getTime() ? sameDay : null;
}

export function eventEnd(ev: EventRow): EventEnd | null {
  const start = toDate(ev.start_datetime_utc);
  if (!start) return null;

  const end = occurrenceEnd(ev);
  if (end) {
    return { iso: end.toISOString(), estimated: false };
  }
  if (!formatTime(ev.start_datetime_utc)) return null;

  return {
    iso: new Date(start.getTime() + ESTIMATED_DURATION_MS).toISOString(),
    estimated: true,
  };
}

const UK_STAMP = new Intl.DateTimeFormat("en-GB", {
  timeZone: UK_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** UK wall-clock as YYYYMMDDTHHMMSS, no zone (paired with ctz). */
function ukStamp(d: Date): string {
  const p = Object.fromEntries(UK_STAMP.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}${p.month}${p.day}T${p.hour}${p.minute}${p.second}`;
}

function gcalStamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/**
 * "Add to Google Calendar" link. Getting an event into someone's own calendar
 * is the strongest signal of intent we can capture without an account system.
 */
export function googleCalendarUrl(ev: EventRow): string | null {
  const start = toDate(ev.start_datetime_utc);
  if (!start) return null;
  const end =
    toDate(eventEnd(ev)?.iso) ?? new Date(start.getTime() + ESTIMATED_DURATION_MS);

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: eventTitle(ev),
    dates: `${gcalStamp(start)}/${gcalStamp(end)}`,
    details: `${ev.source_caption?.trim() || ""}\n\n${SITE_URL}${eventUrl(ev)}`.trim(),
    location: eventLocationLine(ev) || "United Kingdom",
  });

  // A series goes in as a repeating calendar entry from this session to the
  // last. Times are then given as UK wall-clock with ctz, so the calendar
  // repeats it at 19:00 UK rather than at a fixed UTC time that would slip
  // an hour at the clock change.
  const rrule = isSeries(ev)
    ? calendarRrule(ev.series_start_utc ?? ev.start_datetime_utc, ev.recurrence_rule)
    : null;
  if (rrule) {
    params.set("dates", `${ukStamp(start)}/${ukStamp(end)}`);
    params.set("ctz", UK_TZ);
    params.set("recur", rrule);
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * The same event as googleCalendarUrl, as an .ics file for Apple Calendar,
 * Outlook and anything else that is not Google. A series repeats in UK time.
 */
export function icsCalendar(ev: EventRow): string | null {
  const start = toDate(ev.start_datetime_utc);
  if (!start) return null;
  const end =
    toDate(eventEnd(ev)?.iso) ?? new Date(start.getTime() + ESTIMATED_DURATION_MS);
  const rrule = isSeries(ev)
    ? calendarRrule(ev.series_start_utc ?? ev.start_datetime_utc, ev.recurrence_rule)
    : null;
  const url = `${SITE_URL}${eventUrl(ev)}`;
  return buildIcs({
    uid: `${ev.id}@islamiceventscalendar.co.uk`,
    title: eventTitle(ev),
    description: `${ev.source_caption?.trim() || ""}\n\n${url}`.trim(),
    location: eventLocationLine(ev) || "United Kingdom",
    url,
    start,
    end,
    repeat: rrule ? { rrule, ukStamp } : null,
    // A fixed stamp, so the file is the same on every regeneration and
    // Vercel does not store a new copy every 15 minutes.
    now: toDate(ev.created_at) ?? start,
  });
}

/** Group events by month for readable, crawlable listings. */
export function groupByMonth(events: EventRow[]): [string, EventRow[]][] {
  const groups = new Map<string, EventRow[]>();
  for (const ev of events) {
    const key = monthKey(ev.start_datetime_utc);
    const bucket = groups.get(key);
    if (bucket) bucket.push(ev);
    else groups.set(key, [ev]);
  }
  return Array.from(groups.entries());
}
