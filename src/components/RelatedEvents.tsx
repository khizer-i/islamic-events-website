"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import EventCardView, { type EventCardData } from "./EventCardView";

const LIMIT = 6;

/**
 * Other upcoming events to cross-link from an event page, kept in two
 * buckets, each headed for what it is: upcoming events in the same city,
 * and events elsewhere to fill the list to six. (A city with two events
 * used to be padded with other cities under "More upcoming events in
 * <city>".)
 *
 * Loaded in the browser from /upcoming.json rather than rendered into the
 * page, so an event page only changes when its own event does. See the
 * note in app/upcoming.json/route.ts.
 */
export default function RelatedEvents({
  eventId,
  city,
}: {
  eventId: string;
  city: string | null;
}) {
  const [upcoming, setUpcoming] = useState<EventCardData[] | null>(null);

  useEffect(() => {
    let live = true;
    fetch("/upcoming.json")
      .then((r) => (r.ok ? r.json() : []))
      .then((data: EventCardData[]) => {
        if (live) setUpcoming(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (live) setUpcoming([]);
      });
    return () => {
      live = false;
    };
  }, []);

  if (!upcoming) return null;

  const others = upcoming.filter((e) => e.id !== eventId);
  const sameCity = city ? others.filter((e) => e.city === city).slice(0, LIMIT) : [];
  const elsewhere = others
    .filter((e) => !city || e.city !== city)
    .slice(0, Math.max(0, LIMIT - sameCity.length));

  if (sameCity.length === 0 && elsewhere.length === 0) return null;

  return (
    <section className="mt-16 border-t border-rule-strong pt-8">
      {sameCity.length > 0 ? (
        <>
          <h2 className="font-display text-[21px] font-medium tracking-[-0.3px]">
            More upcoming events in {city}
          </h2>
          <ul className="mt-3">
            {sameCity.map((card) => (
              <EventCardView key={card.id} card={card} />
            ))}
          </ul>
        </>
      ) : null}

      {elsewhere.length > 0 ? (
        <div className={sameCity.length > 0 ? "mt-10" : undefined}>
          <h2 className="font-display text-[21px] font-medium tracking-[-0.3px]">
            {city ? "Elsewhere in the UK" : "More upcoming events"}
          </h2>
          <ul className="mt-3">
            {elsewhere.map((card) => (
              <EventCardView key={card.id} card={card} />
            ))}
          </ul>
        </div>
      ) : null}

      <Link
        href="/events"
        className="mt-5 inline-block text-[13px] font-medium text-accent hover:underline"
      >
        Browse all upcoming events →
      </Link>
    </section>
  );
}
