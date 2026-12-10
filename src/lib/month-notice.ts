/**
 * "Rajab has begun" for the weekly email: during the first seven days of a
 * month that has its own page (lib/hijri-months.ts), the email opens with a
 * short factual note on the month's dates and a link to that page.
 */
import { SITE_URL } from "./brand";
import { ukDayKey } from "./calendar";
import { UK_TZ, hijriDayKey, hijriMonthRange } from "./hijri";
import { RAJAB, type HijriMonthConfig } from "./hijri-months";

/** Every month that has a page. Add Sha'ban and Ramadan here when built. */
const MONTH_PAGES: HijriMonthConfig[] = [RAJAB];

const SHOW_FOR_DAYS = 7;

export type MonthNotice = {
  heading: string;
  body: string;
  url: string;
  linkText: string;
};

const DAY = new Intl.DateTimeFormat("en-GB", {
  timeZone: UK_TZ,
  weekday: "long",
  day: "numeric",
  month: "long",
});
const fmt = (key: string) => DAY.format(new Date(`${key}T12:00:00Z`)).replace(",", "");

export function monthNotice(now: Date = new Date()): MonthNotice | null {
  const today = ukDayKey(now);
  for (const config of MONTH_PAGES) {
    const range = hijriMonthRange(config.month, now);
    if (!range || today < range.start) continue;
    const lastShown = new Date(Date.parse(`${range.start}T12:00:00Z`) + (SHOW_FOR_DAYS - 1) * 86_400_000)
      .toISOString()
      .slice(0, 10);
    if (today > lastShown) continue;

    const sentences = [`${range.monthName} began on ${fmt(range.start)}.`];
    for (const kd of config.keyDates) {
      if (kd.day === 1) continue;
      const night = kd.nightBefore
        ? `, with the night beginning at sunset on ${fmt(hijriDayKey(range, kd.day - 1))}`
        : "";
      sentences.push(`${kd.label} falls on ${fmt(hijriDayKey(range, kd.day))}${night}.`);
    }
    sentences.push(
      `We've put the talks, classes and gatherings happening during ${range.monthName} on one page.`
    );

    return {
      heading: `${range.monthName} ${range.year} has begun`,
      body: sentences.join(" "),
      url: `${SITE_URL}/${config.slug}`,
      linkText: `See ${range.monthName} events`,
    };
  }
  return null;
}
