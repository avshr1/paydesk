import { cookies } from "next/headers";
import { parseTimeZone, TIME_ZONE_COOKIE } from "@/lib/timezone";

// The logged-in user's time zone, or UTC before their browser has sent it.
export async function getUserTimeZone(): Promise<string> {
  return parseTimeZone((await cookies()).get(TIME_ZONE_COOKIE)?.value);
}
