import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { DealFilters, Rating } from "../api/types";
import { DealCard, PickCard } from "../components/DealCard";
import { Chip, Container, ErrorState, Loading, StrategyToggle } from "../components/ui";
import { plural, RATING_LABEL } from "../lib/format";
import { useDebounced, useStrategy } from "../lib/hooks";

const PRICE_OPTIONS = [100_000, 150_000, 200_000, 250_000, 300_000, 400_000];
const RATINGS: Rating[] = ["great", "ok", "pass", "check_data"];
export const PAGE_SIZE = 12;

type SetFilter = <K extends keyof DealFilters>(key: K, value: DealFilters[K]) => void;

/** Rating, beds and availability. Shown as a sidebar on desktop and a sheet on phones. */
function FilterPanel({ filters, set, onClear, activeCount }: { filters: DealFilters; set: SetFilter; onClear: () => void; activeCount: number }) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-slate-900">Filter by</h2>
        {activeCount > 0 && (
          <button onClick={onClear} className="text-sm font-semibold text-blue-700 hover:underline">
            Clear {plural(activeCount, "filter")}
          </button>
        )}
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-slate-800">Rating</legend>
        <div className="space-y-1.5">
          {[undefined, ...RATINGS].map((r) => (
            <label key={r ?? "any"} className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
              <input
                type="radio"
                name="rating"
                checked={filters.rating === r}
                onChange={() => set("rating", r)}
                className="h-4 w-4 accent-blue-700"
              />
              {r ? RATING_LABEL[r] : "Any rating"}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-slate-800">Bedrooms</legend>
        <div className="flex flex-wrap gap-2">
          <Chip active={filters.min_beds === undefined} onClick={() => set("min_beds", undefined)}>
            Any
          </Chip>
          {[2, 3, 4, 5].map((b) => (
            <Chip key={b} active={filters.min_beds === b} onClick={() => set("min_beds", b)} label={`${b} or more beds`}>
              {b}+
            </Chip>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-slate-800">Availability</legend>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={filters.hide_pending ?? false}
            onChange={(e) => set("hide_pending", e.target.checked || undefined)}
            className="h-4 w-4 rounded accent-blue-700"
          />
          Hide pending
        </label>
        <p className="mt-1 text-xs text-slate-500">Pending listings are already under contract.</p>
      </fieldset>
    </div>
  );
}

export function DealsPage() {
  const [strategy, setStrategy] = useStrategy();
  const [filters, setFilters] = useState<DealFilters>({});
  const [sheetOpen, setSheetOpen] = useState(false);
  const debouncedFilters = useDebounced(filters, 250);

  // Cursor pagination: each page asks for "the next PAGE_SIZE after the last one I have".
  const query = useInfiniteQuery({
    queryKey: ["deals", strategy, debouncedFilters],
    queryFn: ({ pageParam }) => api.listDeals(strategy, debouncedFilters, pageParam, PAGE_SIZE),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor,
    placeholderData: keepPreviousData,
  });

  const set: SetFilter = (key, value) => setFilters((f) => ({ ...f, [key]: value }));
  const clear = () => setFilters({});
  const sidebarCount = [filters.rating, filters.min_beds, filters.hide_pending].filter((v) => v !== undefined && v !== false).length;
  const activeFilterCount = Object.values(filters).filter((v) => v !== undefined && v !== "" && v !== false).length;

  const pages = query.data?.pages ?? [];
  const data = pages[0]; // counts, cities and the Top 3 cover the whole list, so page 1 has them
  const topDeals = data?.top_deals ?? [];
  const topIds = new Set(data?.top_picks ?? []);
  const loaded = pages.flatMap((p) => p.deals);
  const rest = loaded.filter((d) => !topIds.has(d.id));

  return (
    <div>
      {/* Search banner */}
      <section className="bg-linear-to-br from-blue-950 via-blue-900 to-blue-700 pb-16 pt-8 text-white">
        <Container>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-4xl">Find this week's best deals</h1>
          <p className="mt-1 max-w-2xl text-sm text-blue-100 sm:text-base">
            {data ? `${plural(data.total, "listing")} ` : "Listings "}
            rated against{" "}
            <Link to="/assumptions" className="font-semibold text-white underline decoration-blue-300 underline-offset-2">
              your assumptions
            </Link>
            . Every number is an estimate until you verify it.
          </p>
        </Container>
      </section>

      <Container className="-mt-12">
        <div className="grid gap-3 rounded-2xl bg-white p-3 shadow-xl ring-1 ring-black/5 md:grid-cols-[1fr_auto] md:items-center md:p-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-[2fr_1fr_1fr]">
            <label className="col-span-2 block sm:col-span-1">
              <span className="text-xs font-semibold text-slate-500">Where</span>
              <input
                type="search"
                placeholder="Address, ZIP or listing ID"
                aria-label="Search"
                value={filters.q ?? ""}
                onChange={(e) => set("q", e.target.value || undefined)}
                className="mt-0.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-slate-500">City</span>
              <select
                aria-label="City"
                value={filters.city ?? ""}
                onChange={(e) => set("city", e.target.value || undefined)}
                className="mt-0.5 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
              >
                <option value="">All cities</option>
                {data?.cities.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-slate-500">Budget</span>
              <select
                aria-label="Max price"
                value={filters.max_price ?? ""}
                onChange={(e) => set("max_price", e.target.value ? Number(e.target.value) : undefined)}
                className="mt-0.5 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
              >
                <option value="">Any price</option>
                {PRICE_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    Up to ${p / 1000}k
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex items-center justify-between gap-3 md:justify-end">
            <span className="text-xs font-semibold text-slate-500 md:hidden">Strategy</span>
            <StrategyToggle value={strategy} onChange={setStrategy} />
          </div>
        </div>
      </Container>

      <Container className="mt-8">
        {query.isPending && <Loading label="Ranking listings" />}
        {query.isError && <ErrorState error={query.error} onRetry={() => query.refetch()} />}

        {data && (
          <div className="space-y-10">
            <section aria-labelledby="top-picks">
              <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 id="top-picks" className="text-xl font-extrabold text-slate-900">
                    Look at these first
                  </h2>
                  <p className="text-sm text-slate-500">{data.ranking_explanation} Pending listings are skipped.</p>
                </div>
              </div>
              {topDeals.length > 0 ? (
                <div className="grid gap-5 md:grid-cols-3">
                  {topDeals.map((d, i) => (
                    <PickCard key={d.id} deal={d} strategy={strategy} position={i + 1} />
                  ))}
                </div>
              ) : (
                <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
                  Nothing in this view meets your buy box. Loosen a filter or adjust your thresholds.
                </p>
              )}
            </section>

            <div className="grid gap-6 lg:grid-cols-[250px_1fr]">
              <aside className="hidden lg:block">
                <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <FilterPanel filters={filters} set={set} onClear={clear} activeCount={sidebarCount} />
                </div>
              </aside>

              <section aria-labelledby="all-deals" className="min-w-0 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id="all-deals" className="text-xl font-extrabold text-slate-900">
                    All listings <span className="text-base font-medium text-slate-500">({data.count} found)</span>
                  </h2>
                  <div className="flex items-center gap-2">
                    {activeFilterCount > 0 && (
                      <button onClick={clear} className="text-sm font-semibold text-blue-700 hover:underline">
                        Clear {plural(activeFilterCount, "filter")}
                      </button>
                    )}
                    <button
                      onClick={() => setSheetOpen(true)}
                      className="rounded-lg bg-white px-3 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-300 lg:hidden"
                    >
                      Filters{sidebarCount ? ` (${sidebarCount})` : ""}
                    </button>
                  </div>
                </div>
                <p className="-mt-2 text-xs text-slate-500">Sorted by best deal for a {strategy === "flip" ? "flip" : "rental"}.</p>

                {rest.length === 0 && topDeals.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500">No listings match these filters.</p>
                ) : (
                  <div className={`space-y-4 ${query.isFetching && !query.isFetchingNextPage ? "opacity-60" : ""}`}>
                    {rest.map((d) => (
                      <DealCard key={d.id} deal={d} strategy={strategy} />
                    ))}
                  </div>
                )}

                {data.count > 0 && (
                  <div className="flex flex-col items-center gap-2 pt-2">
                    <p className="text-xs text-slate-500" aria-live="polite">
                      Showing {loaded.length} of {data.count} ranked listings
                    </p>
                    {query.hasNextPage && (
                      <button
                        onClick={() => query.fetchNextPage()}
                        disabled={query.isFetchingNextPage}
                        className="rounded-xl bg-white px-6 py-2.5 text-sm font-bold text-blue-700 ring-2 ring-blue-700 hover:bg-blue-50 disabled:opacity-50"
                      >
                        {query.isFetchingNextPage ? "Loading…" : `Load ${Math.min(PAGE_SIZE, data.count - loaded.length)} more`}
                      </button>
                    )}
                    {query.isFetchNextPageError && (
                      <p role="alert" className="text-sm text-rose-700">
                        Couldn't load more. {(query.error as Error).message}
                      </p>
                    )}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </Container>

      {sheetOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <button className="absolute inset-0 bg-slate-900/40" aria-label="Close filters" onClick={() => setSheetOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl">
            <FilterPanel filters={filters} set={set} onClear={clear} activeCount={sidebarCount} />
            <button
              onClick={() => setSheetOpen(false)}
              className="mt-6 w-full rounded-xl bg-blue-700 py-3 text-sm font-bold text-white hover:bg-blue-800"
            >
              Show {data ? plural(data.count, "listing") : "listings"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
