import EventCardView, { type EventCardData } from "./EventCardView";
import {
  eventLocationLine,
  eventTitle,
  eventUrl,
  formatDateShort,
  formatTime,
  type EventRow,
} from "@/lib/events";
import { repeatLabel } from "@/lib/recurrence";

/** The strings an event row shows. Also what /upcoming.json serves. */
export function eventCardData(event: EventRow): EventCardData {
  return {
    id: event.id,
    url: eventUrl(event),
    title: eventTitle(event),
    date: formatDateShort(event.start_datetime_utc),
    time: formatTime(event.start_datetime_utc),
    repeats: repeatLabel(event.recurrence_rule),
    where: eventLocationLine(event),
    organiser: event.organiser,
    posterUrl: event.poster_url,
    city: event.city,
  };
}

/**
 * A server-rendered event row for the index and city pages. Real HTML in the
 * initial response, which is what a client-rendered calendar never gave us.
 */
export default function EventCard({ event }: { event: EventRow }) {
  return <EventCardView card={eventCardData(event)} />;
}
