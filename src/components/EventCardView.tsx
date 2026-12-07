import Link from "next/link";

import PosterThumb from "./PosterThumb";

/**
 * What an event row shows, as plain strings. Kept apart from the data layer
 * so the same row can be drawn on the server (EventCard) and in the browser
 * (RelatedEvents, from /upcoming.json) without pulling Supabase into the
 * client bundle.
 */
export type EventCardData = {
  id: string;
  url: string;
  title: string;
  date: string;
  time: string | null;
  repeats: string | null;
  where: string;
  organiser: string | null;
  posterUrl: string | null;
  city: string | null;
};

export default function EventCardView({ card }: { card: EventCardData }) {
  return (
    <li>
      <Link
        href={card.url}
        className="group flex items-start gap-4 border-t border-rule py-5"
      >
        <PosterThumb
          id={card.id}
          title={card.title}
          organiser={card.organiser}
          posterUrl={card.posterUrl}
          rounded
          className="h-[76px] w-[60px] shrink-0"
        />

        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-accent">
            <span className="tnum">{card.date}</span>
            {card.time ? <span className="tnum"> · {card.time}</span> : null}
            {card.repeats ? <span> · {card.repeats}</span> : null}
          </p>

          <h3 className="font-display text-[19px] font-medium leading-[1.22] tracking-[-0.2px] text-pretty group-hover:text-accent">
            {card.title}
          </h3>

          {card.where ? (
            <p className="text-[13px] leading-[1.45] text-muted">{card.where}</p>
          ) : null}

          {card.organiser ? (
            <p className="text-[13px] leading-none text-faint">{card.organiser}</p>
          ) : null}
        </div>
      </Link>
    </li>
  );
}
