"use client";

import { useEffect } from "react";
import { TIME_ZONE_COOKIE } from "@/lib/timezone";

const YEAR_SECONDS = 365 * 24 * 60 * 60;

// Tells the server the browser's time zone, for "today" and for times. It's
// a preference, not a secret, so a plain cookie is fine.
export function TimeZoneCookie() {
  useEffect(() => {
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
    document.cookie = `${TIME_ZONE_COOKIE}=${timeZone}; path=/; max-age=${YEAR_SECONDS}; samesite=lax`;
  }, []);
  return null;
}
