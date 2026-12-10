import type { Metadata } from "next";
import Link from "next/link";

import EventCard from "@/components/EventCard";
import SubscribeForm from "@/components/SubscribeForm";
import { WHATSAPP_CHANNEL_URL } from "@/lib/brand";
import { ukDayKey } from "@/lib/calendar";
import {
  SITE_URL,
  getCitySummaries,
  getUpcomingEvents,
  toDate,
  type EventRow,
} from "@/lib/events";
import { UK_TZ, hijriDayKey, hijriMonthRange, toHijri, type HijriMonthRange } from "@/lib/hijri";
import type { HijriMonthConfig } from "@/lib/hijri-months";
import { amiri, amiriQuran } from "@/lib/arabic-fonts";
import { JsonLd, breadcrumbJsonLd, eventListJsonLd } from "@/lib/structured-data";

const DAY_LONG = new Intl.DateTimeFormat("en-GB", {
  timeZone: UK_TZ,
  weekday: "long",
  day: "numeric",
  month: "long",
});
const DAY_WITH_YEAR = new Intl.DateTimeFormat("en-GB", {
  timeZone: UK_TZ,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const keyToDate = (key: string) => new Date(`${key}T12:00:00Z`);
// "Thursday 10 December 2026": Intl adds a comma after the weekday when the
// year is included, which reads oddly next to the dates without one.
const formatKey = (key: string, withYear = false) =>
  (withYear ? DAY_WITH_YEAR : DAY_LONG).format(keyToDate(key)).replace(",", "");

/** Whole days from one "YYYY-MM-DD" key to another. */
function daysFrom(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

function addKeyDays(key: string, days: number): string {
  return new Date(Date.parse(`${key}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** 1st, 2nd, 3rd, 11th, 27th. */
function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
}

/** "Today", "Tomorrow", "In 26 days", "Yesterday", "26 days ago". */
function relative(today: string, key: string): string {
  const d = daysFrom(today, key);
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  if (d === -1) return "Yesterday";
  return d > 0 ? `In ${d} days` : `${-d} days ago`;
}

function pageTitle(range: HijriMonthRange): string {
  return `${range.monthName} ${range.year} events in the UK`;
}

/** Shared metadata for a month page. */
export function hijriMonthMetadata(config: HijriMonthConfig): Metadata {
  const range = hijriMonthRange(config.month);
  const title = range ? pageTitle(range) : "Islamic events in the UK";
  const description = range
    ? `Islamic talks, classes and gatherings across the UK during ${range.monthName} ${range.year}, from ${formatKey(range.start, true)} to ${formatKey(range.end, true)}.`
    : config.intro;
  return {
    title,
    description,
    alternates: { canonical: `${SITE_URL}/${config.slug}` },
    openGraph: {
      title,
      description,
      images: ["/opengraph-image"],
      url: `${SITE_URL}/${config.slug}`,
    },
  };
}

/** Upcoming events that take place during the month, by UK day. */
function eventsInRange(events: EventRow[], range: HijriMonthRange): EventRow[] {
  return events.filter((ev) => {
    const start = toDate(ev.start_datetime_utc);
    if (!start) return false;
    const key = ukDayKey(start);
    return key >= range.start && key <= range.end;
  });
}

function matches(ev: EventRow, pattern: RegExp): boolean {
  const text = [ev.title, ev.source_caption, ev.notes, ...(ev.tags ?? [])]
    .filter(Boolean)
    .join(" ");
  return pattern.test(text);
}

/** Events grouped under one heading per UK day, in date order. */
function byDay(events: EventRow[]): [string, EventRow[]][] {
  const days = new Map<string, EventRow[]>();
  for (const ev of events) {
    const start = toDate(ev.start_datetime_utc);
    if (!start) continue;
    const key = ukDayKey(start);
    const list = days.get(key);
    if (list) list.push(ev);
    else days.set(key, [ev]);
  }
  return Array.from(days.entries());
}

/**
 * Where we are in the month, then its key dates as a list of date tiles:
 * the Hijri day on the left, the UK date, what it is and how far off on the
 * right. Laid out to be read at a glance on a phone.
 */
function MonthDates({ config, range }: { config: HijriMonthConfig; range: HijriMonthRange }) {
  const today = ukDayKey(new Date());
  const length = daysFrom(range.start, range.end) + 1;
  const during = today >= range.start && today <= range.end;
  const dayOfMonth = daysFrom(range.start, today) + 1;
  const next = toHijri(keyToDate(addKeyDays(range.end, 1)));
  const ramadan = config.month < 9 ? hijriMonthRange(9) : null;

  const items = [
    ...config.keyDates.map((kd) => ({
      day: kd.day,
      key: hijriDayKey(range, kd.day),
      label: kd.label,
      note: kd.nightBefore
        ? `The night of the ${ordinal(kd.day)} begins at sunset on ${formatKey(hijriDayKey(range, kd.day - 1))}.`
        : undefined,
    })),
    {
      day: length,
      key: range.end,
      label: `Last day of ${range.monthName}`,
      note: next ? `${next.monthName} is expected to begin the next day.` : undefined,
    },
  ].sort((x, y) => x.day - y.day);

  // The first date that has not passed yet gets the accent.
  const upcoming = items.find((it) => it.key >= today)?.key;

  return (
    <section className="mt-10 border-t border-rule pt-6" aria-labelledby="month-dates">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="month-dates" className="label">
          Key dates
        </h2>
        <span className="text-[12px] text-faint">
          {range.monthName} {range.year} AH
        </span>
      </div>

      {during ? (
        <div className="mt-4 bg-paper-sunk px-4 py-3.5">
          <p className="flex items-baseline justify-between gap-3 text-[14px]">
            <span>
              Today is{" "}
              <span className="font-medium">
                {dayOfMonth} {range.monthName}
              </span>
            </span>
            <span className="text-[12px] text-muted">
              Day {dayOfMonth} of {length}
            </span>
          </p>
          <div className="mt-2.5 h-1 bg-rule" aria-hidden>
            <div className="h-1 bg-accent" style={{ width: `${(dayOfMonth / length) * 100}%` }} />
          </div>
        </div>
      ) : today < range.start ? (
        <p className="mt-4 bg-paper-sunk px-4 py-3.5 text-[14px]">
          {range.monthName} is expected to begin{" "}
          <span className="font-medium">{relative(today, range.start).toLowerCase()}</span>, on{" "}
          {formatKey(range.start)}.
        </p>
      ) : null}

      <ol className="mt-2">
        {items.map((it) => {
          const isNext = it.key === upcoming;
          const past = it.key < today;
          return (
            <li key={it.key} className="flex gap-4 border-b border-rule py-4 last:border-b-0">
              <div
                className={`flex h-[64px] w-[64px] shrink-0 flex-col items-center justify-center ${
                  isNext ? "bg-accent text-accent-contrast" : "border border-rule text-ink"
                } ${past ? "opacity-50" : ""}`}
              >
                <span className="font-display text-[26px] leading-none">{it.day}</span>
                <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.08em]">
                  {range.monthName}
                </span>
              </div>
              <div className={`min-w-0 flex-1 ${past ? "opacity-60" : ""}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                  <p className="text-[15px] font-medium leading-snug">{it.label}</p>
                  <p
                    className={`text-[12px] font-medium uppercase tracking-[0.06em] ${
                      isNext ? "text-accent" : "text-faint"
                    }`}
                  >
                    {relative(today, it.key)}
                  </p>
                </div>
                <p className="mt-0.5 text-[14px] text-muted">{formatKey(it.key, true)}</p>
                {it.note ? (
                  <p className="mt-1.5 text-[13px] leading-[1.5] text-faint">{it.note}</p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>

      {ramadan ? (
        <p className="mt-2 border-t border-rule pt-4 text-[14px] leading-[1.6]">
          <span className="font-medium">Ramadan {ramadan.year}</span>{" "}
          <span className="text-muted">
            is expected to begin on {formatKey(ramadan.start, true)}, {relative(today, ramadan.start).toLowerCase()}.
          </span>
        </p>
      ) : null}

      <p className="mt-4 text-[12px] leading-[1.6] text-faint">
        Dates follow the first sighting of the new moon declared anywhere in the world. Some UK
        mosques follow local sighting, which can be a day later, so please check times with the
        organiser.
      </p>
    </section>
  );
}

/**
 * A page for one Islamic month: its dates, the events organisers are
 * running during it, and a prompt to follow the WhatsApp channel. Server
 * rendered; it changes at most once a day plus when events are published.
 */
export default async function HijriMonthPage({ config }: { config: HijriMonthConfig }) {
  const range = hijriMonthRange(config.month);
  if (!range) return null;

  const title = pageTitle(range);
  const inMonth = eventsInRange(await getUpcomingEvents(), range);
  const highlighted = inMonth.filter((ev) => matches(ev, config.keywords));
  const rest = inMonth.filter((ev) => !matches(ev, config.keywords));
  const cities = (await getCitySummaries()).filter((c) => c.upcoming > 0);

  return (
    <main className="mx-auto max-w-[860px] px-5 py-10 md:px-10 md:py-12">
      <JsonLd
        data={[
          eventListJsonLd(inMonth, title),
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: `${range.monthName} ${range.year}`, path: `/${config.slug}` },
          ]),
        ]}
      />

      <nav aria-label="Breadcrumb" className="mb-6 text-[12px] text-faint">
        <Link href="/" className="hover:text-ink">
          Home
        </Link>
        <span aria-hidden> / </span>
        <span>
          {range.monthName} {range.year}
        </span>
      </nav>

      <h1 className="font-display text-[30px] font-medium leading-[1.1] tracking-[-0.6px] md:text-[38px]">
        {title}
      </h1>
      <p className="mt-3 max-w-xl text-[14px] leading-[1.6] text-muted md:text-[15px]">
        {config.intro}
      </p>

      {config.texts?.length ? (
        <section className="mt-10 flex flex-col gap-10">
          {config.texts.map((text) => (
            <figure key={text.source} className="border-t border-rule pt-6">
              {text.arabic ? (
                <p
                  lang="ar"
                  dir="rtl"
                  className={`${text.kind === "quran" ? amiriQuran.className : amiri.className} text-center text-[24px] leading-[2.1] text-ink md:text-[30px]`}
                >
                  {text.arabic}
                </p>
              ) : null}
              <blockquote className="mx-auto mt-4 max-w-[600px] text-center font-display text-[17px] leading-[1.6] text-ink-soft md:text-[18px]">
                {text.english}
              </blockquote>
              <figcaption className="mt-3 text-center text-[12px] tracking-[0.02em] text-faint">
                {text.source}
                {text.translator ? ` · Translation: ${text.translator}` : ""}
              </figcaption>
            </figure>
          ))}
        </section>
      ) : null}

      <MonthDates config={config} range={range} />

      <section className="mt-8 border border-rule px-5 py-4 text-[14px] leading-[1.6]">
        {config.followText}{" "}
        <a
          href={WHATSAPP_CHANNEL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-accent underline underline-offset-2 hover:text-accent-hover"
          data-track="whatsapp_channel_click"
          data-track-location={`${config.slug}_page`}
        >
          our WhatsApp channel
        </a>
        .
      </section>

      {highlighted.length > 0 ? (
        <section className="mt-12">
          <h2 className="font-display text-[21px] font-medium tracking-[-0.3px]">
            {config.highlightHeading}
          </h2>
          <ul className="mt-3">
            {highlighted.map((ev) => (
              <EventCard key={ev.id} event={ev} />
            ))}
          </ul>
        </section>
      ) : null}

      {rest.length > 0 ? (
        byDay(rest).map(([key, dayEvents], i) => (
          <section key={key} className={i === 0 ? "mt-12" : "mt-10"}>
            {i === 0 ? (
              <p className="label mb-4">
                {highlighted.length > 0 ? "Also on" : "On"} during {range.monthName}
              </p>
            ) : null}
            <h2 className="font-display text-[19px] font-medium tracking-[-0.2px]">
              {formatKey(key)}
            </h2>
            <ul className="mt-2">
              {dayEvents.map((ev) => (
                <EventCard key={ev.id} event={ev} />
              ))}
            </ul>
          </section>
        ))
      ) : highlighted.length === 0 ? (
        <p className="mt-12 border-t border-rule py-16 text-center text-[14px] text-faint">
          No events listed for {range.monthName} yet. Organisers can{" "}
          <Link href="/submit" className="text-accent hover:underline">
            add theirs here
          </Link>
          .
        </p>
      ) : null}

      <div className="mt-14">
        <SubscribeForm cities={cities.map((c) => c.name)} source={config.slug} />
      </div>
    </main>
  );
}
