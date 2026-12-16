// The browser stores its time zone in this cookie (see TimeZoneCookie), so
// the server can tell what day it is for the user.
export const TIME_ZONE_COOKIE = "tz";

// The cookie comes from the browser, so it could hold anything.
export function parseTimeZone(value: string | undefined): string {
  if (!value) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return "UTC";
  }
}

// The calendar day, as YYYY-MM-DD, in a time zone. At 8 PM in New York it's
// already tomorrow in UTC.
export function dayInTimeZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
