import { eventCardData } from "@/components/EventCard";
import { getUpcomingEvents } from "@/lib/events";

export const revalidate = 900;

/**
 * Every upcoming event as the strings an event row shows. Event pages read
 * this in the browser for their "more upcoming events" lists.
 *
 * Those lists used to be rendered into each event page. As they show the
 * soonest upcoming events, every new or finished event changed all ~340
 * event pages, and Vercel stored each one again: that used up the free ISR
 * write allowance in December 2026. Now only this one small file changes.
 */
export async function GET() {
  const upcoming = await getUpcomingEvents();
  return Response.json(upcoming.map(eventCardData), {
    headers: { "Cache-Control": "public, max-age=300, s-maxage=900" },
  });
}
