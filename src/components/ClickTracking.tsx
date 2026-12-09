"use client";

import { useEffect } from "react";

import { track } from "@/lib/analytics";

/**
 * Sends a GA event when anything marked with data-track is clicked, so
 * server-rendered links can be tracked without becoming client components:
 *
 *   <a data-track="add_to_calendar" data-track-method="google">
 *
 * Every data-track-* attribute becomes an event parameter (method, location
 * and so on). gtag sends events with sendBeacon, so a link that leaves the
 * page still gets counted.
 */
export default function ClickTracking() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest<HTMLElement>("[data-track]");
      if (!el) return;
      const params: Record<string, string> = {};
      for (const [key, value] of Object.entries(el.dataset)) {
        // dataset turns data-track-method into trackMethod.
        if (key.startsWith("track") && key !== "track" && value) {
          params[key.charAt(5).toLowerCase() + key.slice(6)] = value;
        }
      }
      track(el.dataset.track!, params);
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  return null;
}
