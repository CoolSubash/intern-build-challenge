import { useMutation, useQuery } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { ShortlistEntry, Strategy } from "../api/types";
import { Card, CloseIconButton, ConfirmDialog, Container, ErrorState, Loading, RatingBadge, RemoveConfirmText } from "../components/ui";
import { money, pct } from "../lib/format";
import {
  PLAN_LABEL,
  useInvalidateAll,
  useMediaQuery,
  useStrategy,
  useUpdateShortlist,
} from "../lib/hooks";

type Row = {
  label: string;
  hint?: string;
  render: (e: ShortlistEntry) => React.ReactNode;
  /** Higher is better; used to mark the best house in the row. */
  best?: (e: ShortlistEntry) => number | null;
  /** The row that decides the ranking: shown larger. */
  headline?: boolean;
};

const neg = (v: number | null) => (v === null ? null : -v);
const other = (s: Strategy): Strategy => (s === "flip" ? "rental" : "flip");

/** Only the rows that matter for each plan. */
export const ROWS: Record<Strategy, { title: string; rows: Row[] }[]> = {
  flip: [
    {
      title: "Returns",
      rows: [
        {
          label: "Net profit",
          hint: "after all costs",
          headline: true,
          render: (e) => money(e.deal.metrics.net_profit),
          best: (e) => e.deal.metrics.net_profit,
        },
        {
          label: "ROI",
          render: (e) => pct(e.deal.metrics.roi),
          best: (e) => e.deal.metrics.roi,
        },
        {
          label: "Total investment",
          render: (e) => money(e.compare.total_investment),
          best: (e) => neg(e.compare.total_investment),
        },
        {
          label: "Repair cushion",
          hint: "repairs can rise by",
          render: (e) => pct(e.compare.repair_overrun_buffer, 0),
          best: (e) => e.compare.repair_overrun_buffer,
        },
      ],
    },
    {
      title: "Numbers behind it",
      rows: [
        {
          label: "Asking price",
          render: (e) => money(e.compare.list_price),
          best: (e) => neg(e.compare.list_price),
        },
        {
          label: "Max offer",
          hint: "70% rule",
          render: (e) => money(e.compare.max_offer_70),
        },
        {
          label: "Value after repair",
          hint: "estimate",
          render: (e) => money(e.compare.arv_estimate),
        },
        {
          label: "Repairs",
          hint: "estimate",
          render: (e) => money(e.compare.repair_estimate),
          best: (e) => neg(e.compare.repair_estimate),
        },
      ],
    },
  ],
  rental: [
    {
      title: "Returns",
      rows: [
        {
          label: "Cash-on-cash",
          hint: "yearly return on cash",
          headline: true,
          render: (e) => pct(e.deal.metrics.cash_on_cash),
          best: (e) => e.deal.metrics.cash_on_cash,
        },
        {
          label: "Cash flow",
          hint: "per month",
          render: (e) => money(e.deal.metrics.monthly_cash_flow),
          best: (e) => e.deal.metrics.monthly_cash_flow,
        },
        {
          label: "Cap rate",
          render: (e) => pct(e.deal.metrics.cap_rate),
          best: (e) => e.deal.metrics.cap_rate,
        },
        {
          label: "Cash needed",
          render: (e) => money(e.compare.cash_invested),
          best: (e) => neg(e.compare.cash_invested),
        },
      ],
    },
    {
      title: "Numbers behind it",
      rows: [
        {
          label: "Asking price",
          render: (e) => money(e.compare.list_price),
          best: (e) => neg(e.compare.list_price),
        },
        {
          label: "Rent",
          hint: "estimate, per month",
          render: (e) => money(e.compare.rent_estimate_monthly),
        },
        {
          label: "Repairs",
          hint: "estimate",
          render: (e) => money(e.compare.repair_estimate),
          best: (e) => neg(e.compare.repair_estimate),
        },
      ],
    },
  ],
};

const HOUSE_ROWS: Row[] = [
  { label: "Days listed", render: (e) => e.deal.days_listed ?? "—" },
  {
    label: "Data warnings",
    render: (e) =>
      e.deal.issue_count ? (
        <span className="font-semibold text-amber-700">
          ⚠ {e.deal.issue_count} to check
        </span>
      ) : (
        <span className="text-slate-400">None</span>
      ),
  },
  {
    label: "Your note",
    render: (e) =>
      e.note ? (
        <span className="text-slate-700">{e.note}</span>
      ) : (
        <span className="text-slate-300">—</span>
      ),
  },
];

/** A tab shows the houses saved for that plan, plus any saved before plans existed. */
export function inTab(
  e: Pick<ShortlistEntry, "strategy">,
  tab: Strategy,
): boolean {
  return e.strategy === tab || e.strategy === null;
}

function ratingFor(e: ShortlistEntry, tab: Strategy) {
  return tab === "flip" ? e.compare.flip_rating : e.compare.rental_rating;
}

function headlineValue(e: ShortlistEntry, tab: Strategy) {
  return tab === "flip"
    ? e.deal.metrics.net_profit
    : e.deal.metrics.cash_on_cash;
}

const facts = (e: ShortlistEntry) =>
  [
    e.deal.beds != null && `${e.deal.beds} bd`,
    e.deal.baths != null && `${e.deal.baths} ba`,
    e.deal.sqft != null && `${e.deal.sqft.toLocaleString()} sqft`,
  ]
    .filter(Boolean)
    .join(" · ");

/** Index of each house that has the best value in this row (none if fewer than two can be compared). */
function bestIn(row: Row, entries: ShortlistEntry[]): boolean[] {
  const scores = entries.map((e) => (row.best ? row.best(e) : null));
  const valid = scores.filter((v): v is number => v !== null);
  const top = valid.length > 1 ? Math.max(...valid) : null;
  return scores.map((v) => top !== null && v === top);
}

function BestPill() {
  return (
    <span className="ml-2 inline-block rounded-full bg-emerald-50 px-1.5 py-0.5 align-middle text-[10px] font-bold uppercase text-emerald-700">
      Best
    </span>
  );
}

type Actions = {
  onRemove: (e: ShortlistEntry) => void;
  onPlan: (e: ShortlistEntry, to: Strategy) => void;
  busy: boolean;
};

function RemoveButton({ e, onRemove }: { e: ShortlistEntry; onRemove: Actions["onRemove"] }) {
  return <CloseIconButton label={`Remove ${e.deal.address}`} onClick={() => onRemove(e)} />;
}

function PlanButton({
  e,
  tab,
  onPlan,
  busy,
}: { e: ShortlistEntry; tab: Strategy } & Omit<Actions, "onRemove">) {
  return e.strategy === null ? (
    <button
      onClick={() => onPlan(e, tab)}
      disabled={busy}
      className="rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-800 ring-1 ring-sky-200 hover:bg-sky-100 disabled:opacity-50"
    >
      Keep as a {tab}
    </button>
  ) : (
    <button
      onClick={() => onPlan(e, other(tab))}
      disabled={busy}
      className="rounded-full px-3 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 hover:text-blue-700 disabled:opacity-50"
    >
      Move to {PLAN_LABEL[other(tab)].toLowerCase()}s
    </button>
  );
}

/** Phones: one card per house, rows listed inside it, "Best" still compares across houses. */
function ShortlistCards({
  entries,
  tab,
  sections,
  ...actions
}: {
  entries: ShortlistEntry[];
  tab: Strategy;
  sections: { title: string; rows: Row[] }[];
} & Actions) {
  const best = new Map(
    sections.flatMap((sec) =>
      sec.rows.map((row) => [row, bestIn(row, entries)] as const),
    ),
  );
  return (
    <ul className="space-y-4">
      {entries.map((e, i) => (
        <li key={e.property_id}>
          <Card className="overflow-hidden">
            <div className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <RatingBadge rating={ratingFor(e, tab)} />
                  <Link to={`/deals/${e.property_id}`} className="mt-1.5 block font-bold leading-snug text-slate-900 hover:text-blue-700">
                    {e.deal.address}
                  </Link>
                </div>
                <RemoveButton e={e} onRemove={actions.onRemove} />
              </div>
              <div className="mt-0.5 text-xs text-slate-500">
                {e.deal.city}, {e.deal.state} · {facts(e)}
              </div>
              {sections.map((sec) => (
                <dl key={sec.title} className="mt-4">
                  <dt className="mb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {sec.title}
                  </dt>
                  {sec.rows.map((row) => {
                    const isBest = best.get(row)![i];
                    return (
                      <div
                        key={row.label}
                        className="flex items-baseline justify-between gap-3 border-t border-slate-100 py-2 text-sm"
                      >
                        <dt className="text-slate-600">
                          {row.label}
                          {row.hint && (
                            <span className="ml-1 text-xs text-slate-400">
                              {row.hint}
                            </span>
                          )}
                        </dt>
                        <dd
                          className={`text-right tabular-nums ${row.headline ? "text-lg font-extrabold" : ""} ${
                            isBest
                              ? "font-bold text-emerald-700"
                              : "text-slate-800"
                          }`}
                        >
                          {row.render(e)}
                          {isBest && <BestPill />}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              ))}
              <div className="mt-4 flex flex-wrap items-center gap-1">
                <PlanButton
                  e={e}
                  tab={tab}
                  onPlan={actions.onPlan}
                  busy={actions.busy}
                />
              </div>
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}

export function ShortlistPage() {
  const [strategy] = useStrategy();
  const [tab, setTab] = useState<Strategy>(strategy);
  const invalidate = useInvalidateAll();
  const query = useQuery({
    queryKey: ["shortlist", "all"],
    queryFn: () => api.listShortlist(),
  });
  const [confirming, setConfirming] = useState<ShortlistEntry | null>(null);
  const closeConfirm = useCallback(() => setConfirming(null), []);
  const remove = useMutation({
    mutationFn: api.removeFromShortlist,
    onSuccess: () => {
      setConfirming(null);
      invalidate();
    },
  });
  const updatePlan = useUpdateShortlist();
  const phone = useMediaQuery("(max-width: 639px)");
  const actions: Actions = {
    onRemove: (e) => setConfirming(e),
    onPlan: (e, to) => updatePlan.mutate({ id: e.property_id, strategy: to }),
    busy: updatePlan.isPending,
  };

  const all = query.data ?? [];
  const entries = all.filter((e) => inTab(e, tab));
  const count = (s: Strategy) => all.filter((e) => inTab(e, s)).length;
  const unplanned = all.filter((e) => e.strategy === null).length;
  const sections = [...ROWS[tab], { title: "The house", rows: HOUSE_ROWS }];

  const leader = entries.reduce<ShortlistEntry | null>((top, e) => {
    const v = headlineValue(e, tab);
    if (v === null) return top;
    return top === null || v > (headlineValue(top, tab) ?? -Infinity) ? e : top;
  }, null);

  return (
    <Container className="space-y-5 pt-8">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Your shortlist
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Compare saved houses side by side.
          </p>
        </div>
        {all.length > 0 && (
          <div
            role="tablist"
            aria-label="Plan"
            className="inline-flex self-start rounded-full bg-slate-100 p-1 sm:self-auto"
          >
            {(["flip", "rental"] as Strategy[]).map((s) => (
              <button
                key={s}
                role="tab"
                aria-selected={tab === s}
                onClick={() => setTab(s)}
                className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
                  tab === s
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {s === "flip" ? "Flips" : "Rentals"}
                <span
                  className={`rounded-full px-1.5 text-xs tabular-nums ${tab === s ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-600"}`}
                >
                  {count(s)}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {query.isPending && <Loading label="Loading shortlist" />}
      {query.isError && (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      )}

      {query.data && all.length === 0 && (
        <Card className="px-6 py-14 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-2xl text-amber-500">
            ☆
          </div>
          <p className="mt-3 font-semibold text-slate-800">Nothing saved yet</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
            Tap ☆ on a listing. It's saved for the plan you're viewing (Flip or
            Rental).
          </p>
          <Link
            to="/"
            className="mt-5 inline-block rounded-full bg-blue-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-800"
          >
            Browse listings
          </Link>
        </Card>
      )}

      {all.length > 0 && entries.length === 0 && (
        <Card className="px-6 py-12 text-center text-sm text-slate-500">
          No houses saved as {tab === "flip" ? "flips" : "rentals"} yet. Switch
          the Deals page to {PLAN_LABEL[tab]} and tap ☆ to save one.
        </Card>
      )}

      {entries.length > 0 && (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            {leader && entries.length > 1 ? (
              <p className="text-sm text-slate-600">
                <span className="mr-1.5 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
                  Best so far
                </span>
                <Link
                  to={`/deals/${leader.property_id}`}
                  className="font-semibold text-slate-900 hover:text-blue-700"
                >
                  {leader.deal.address}
                </Link>{" "}
                with{" "}
                {tab === "flip"
                  ? `${money(leader.deal.metrics.net_profit)} profit`
                  : `${pct(leader.deal.metrics.cash_on_cash)} cash-on-cash`}
              </p>
            ) : (
              <span />
            )}
            {unplanned > 0 && (
              <p className="text-xs text-slate-500">
                <span className="mr-1 inline-block h-2 w-2 rounded-full bg-sky-400 align-middle" />
                {unplanned === 1
                  ? "1 saved house has"
                  : `${unplanned} saved houses have`}{" "}
                no plan yet and {unplanned === 1 ? "shows" : "show"} in both
                tabs.
              </p>
            )}
          </div>

          {phone ? (
            <ShortlistCards
              entries={entries}
              tab={tab}
              sections={sections}
              {...actions}
            />
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className="sticky left-0 z-10 w-32 bg-white p-4 text-left align-bottom text-xs font-medium text-slate-400 sm:w-48">
                        {entries.length}{" "}
                        {entries.length === 1 ? "house" : "houses"}
                      </th>
                      {entries.map((e) => (
                        <th
                          key={e.property_id}
                          className="min-w-[200px] p-4 text-left align-top font-normal"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <RatingBadge rating={ratingFor(e, tab)} />
                            <RemoveButton e={e} onRemove={actions.onRemove} />
                          </div>
                          <Link to={`/deals/${e.property_id}`} className="mt-1.5 block font-bold leading-snug text-slate-900 hover:text-blue-700">
                            {e.deal.address}
                          </Link>
                          <div className="mt-0.5 text-xs text-slate-500">
                            {e.deal.city}, {e.deal.state}
                          </div>
                          <div className="text-xs text-slate-400">
                            {facts(e)}
                          </div>
                          <div className="mt-3 flex flex-wrap items-center gap-1">
                            <PlanButton
                              e={e}
                              tab={tab}
                              onPlan={actions.onPlan}
                              busy={actions.busy}
                            />
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  {sections.map((section) => (
                    <tbody key={section.title}>
                      <tr>
                        <th
                          colSpan={entries.length + 1}
                          className="sticky left-0 bg-white px-4 pb-1 pt-5 text-left text-[11px] font-bold uppercase tracking-wider text-slate-400"
                        >
                          {section.title}
                        </th>
                      </tr>
                      {section.rows.map((row) => {
                        const bests = bestIn(row, entries);
                        return (
                          <tr
                            key={row.label}
                            className="border-t border-slate-100"
                          >
                            <th
                              scope="row"
                              className="sticky left-0 z-10 bg-white px-4 py-3 text-left align-top font-medium text-slate-700"
                            >
                              {row.label}
                              {row.hint && (
                                <span className="block text-xs font-normal text-slate-400">
                                  {row.hint}
                                </span>
                              )}
                            </th>
                            {entries.map((e, i) => {
                              const best = bests[i];
                              return (
                                <td
                                  key={e.property_id}
                                  data-best={best || undefined}
                                  className={`px-4 py-3 align-top ${row.headline ? "text-lg font-extrabold" : ""} ${
                                    best
                                      ? "font-bold text-emerald-700"
                                      : "text-slate-800"
                                  }`}
                                >
                                  {row.render(e)}
                                  {best && <BestPill />}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  ))}
                </table>
              </div>
            </Card>
          )}
          <p className="pb-2 text-xs text-slate-400">
            “Best” marks the strongest value in each row. Estimates come from
            the listing and your assumptions; verify before you offer.
          </p>
        </>
      )}

      <ConfirmDialog
        open={confirming !== null}
        title={`Remove ${confirming?.deal.address ?? "this house"} from your shortlist?`}
        confirmLabel="Remove"
        busy={remove.isPending}
        onConfirm={() => confirming && remove.mutate(confirming.property_id)}
        onCancel={closeConfirm}
      >
        {confirming && <RemoveConfirmText plan={confirming.strategy} note={confirming.note} />}
      </ConfirmDialog>
    </Container>
  );
}
