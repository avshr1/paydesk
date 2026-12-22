// Page numbers for long lists. Pages start at 1.
export const PAGE_SIZE = 25;

// Reads ?page= from the URL. Anything that isn't a whole number from 1 up
// means page 1.
export function parsePage(value: unknown): number {
  if (typeof value !== "string" || !/^\d{1,6}$/.test(value)) return 1;
  return Math.max(1, Number(value));
}

// Which rows to load for a page, once the total is known. A page past the end
// (say, after deleting invoices) shows the last page instead of nothing.
export function pageWindow(requested: number, total: number, size = PAGE_SIZE) {
  const pageCount = Math.max(1, Math.ceil(total / size));
  const page = Math.min(requested, pageCount);
  return { page, pageCount, skip: (page - 1) * size, take: size };
}
