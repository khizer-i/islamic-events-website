import Link from "next/link";

import EventCalendar from "@/components/EventCalendar";
import SubscribeForm from "@/components/SubscribeForm";
import { JsonLd, eventListJsonLd, websiteJsonLd } from "@/lib/structured-data";
import { toCalendarEvent, ukDayKey } from "@/lib/calendar";
import { hijriMonthRange } from "@/lib/hijri";
import { RAJAB } from "@/lib/hijri-months";
import {
  cityUrl,
  getCalendarSessions,
  getCitySummaries,
  getUpcomingEvents,
} from "@/lib/events";

// Hourly: each regeneration downloads the events table from Supabase, so a
// new event can take up to an hour to appear here.
export const revalidate = 3600;

export default async function HomePage() {
  const upcoming = await getUpcomingEvents();
  const citySummaries = await getCitySummaries();

  // Every session of a series, so a weekly class shows on each date it runs.
  const calendarEvents = (await getCalendarSessions()).map(toCalendarEvent);
  const cities = citySummaries
    .filter((c) => c.upcoming > 0)
    .map((c) => c.name)
    .sort((a, b) => a.localeCompare(b));

  const activeCities = citySummaries.filter((c) => c.upcoming > 0);

  // While Rajab is on, point to its page.
  const rajab = hijriMonthRange(RAJAB.month);
  const today = ukDayKey(new Date());
  const rajabNow = rajab && today >= rajab.start && today <= rajab.end ? rajab : null;

  return (
    <main className="mx-auto max-w-[1440px] px-5 pb-12 md:px-10">
      <JsonLd
        data={[
          websiteJsonLd(),
          eventListJsonLd(
            upcoming.slice(0, 12),
            "Upcoming Islamic events in the UK"
          ),
        ]}
      />

      <div className="max-w-2xl py-8 md:py-10">
        <h1 className="font-display text-[30px] font-medium leading-[1.1] tracking-[-0.6px] md:text-[38px]">
          Islamic events across the UK
        </h1>
        <p className="mt-3 text-[14px] leading-[1.6] text-muted md:text-[15px]">
          Lectures, halaqas, classes, conferences and community gatherings,
          collected from posters shared by the community and listed here for
          free.
        </p>
        {rajabNow ? (
          <p className="mt-3 text-[14px]">
            <Link href="/rajab" className="font-medium text-accent hover:underline">
              {rajabNow.monthName} {rajabNow.year} has begun: see events during the month →
            </Link>
          </p>
        ) : null}
      </div>

      <EventCalendar
        events={calendarEvents}
        cities={cities}
        serverToday={ukDayKey(new Date())}
      />

      {activeCities.length > 0 ? (
        <section className="mt-14 border-t border-rule pt-8">
          <h2 className="font-display text-[19px] font-medium tracking-[-0.2px]">
            Islamic events by city
          </h2>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {activeCities.map((c) => (
              <Link
                key={c.slug}
                href={cityUrl(c.name)}
                className="border border-rule px-3 py-1.5 text-[12px] text-muted transition-colors hover:border-rule-strong hover:text-ink"
              >
                {c.name}
                <span className="ml-1.5 text-faint">{c.upcoming}</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <div className="mt-14">
        <SubscribeForm cities={cities} source="home" />
      </div>
    </main>
  );
}
