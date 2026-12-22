import { MAX_QUERY_LENGTH } from "@/lib/search";

// A plain GET form: works without JavaScript, and results are linkable.
// `keep` carries other URL parameters over to the results.
export function SearchForm({
  action,
  query,
  label,
  placeholder,
  keep = {},
}: {
  action: string;
  query?: string;
  label: string;
  placeholder: string;
  keep?: Record<string, string | undefined>;
}) {
  return (
    <form action={action} role="search" className="flex gap-2">
      {Object.entries(keep).map(
        ([name, value]) =>
          value && <input key={name} type="hidden" name={name} value={value} />,
      )}
      <input
        key={query}
        type="search"
        name="q"
        defaultValue={query}
        maxLength={MAX_QUERY_LENGTH}
        aria-label={label}
        placeholder={placeholder}
        className="w-full max-w-sm rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 dark:border-zinc-700 dark:focus:border-zinc-100 dark:focus:ring-zinc-100/10"
      />
      <button
        type="submit"
        className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
      >
        Search
      </button>
    </form>
  );
}
