export const MAX_QUERY_LENGTH = 100;

// Reads ?q= from the URL. Undefined when there's nothing to search for.
export function parseQuery(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return value.trim().slice(0, MAX_QUERY_LENGTH) || undefined;
}

// Prisma passes % and _ through to SQL LIKE as wildcards, so searching for
// "50%" would match far too much. Escape them to search for the characters.
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

// A database filter for text containing `query`, in upper or lower case.
export function containsText(query: string) {
  return { contains: escapeLike(query), mode: "insensitive" as const };
}
