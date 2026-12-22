import { useMutation, useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import type { Assumptions } from "../api/types";
import { Card, ConfirmDialog, ErrorState, Loading } from "../components/ui";
import { money, pct } from "../lib/format";
import { useInvalidateAll } from "../lib/hooks";

type Kind = "pct" | "money" | "number";
type FieldDef = { key: keyof Assumptions; label: string; kind: Kind; help: string };

const GROUPS: { title: string; blurb: string; fields: FieldDef[] }[] = [
  {
    title: "Buying",
    blurb: "Applies to both strategies.",
    fields: [
      { key: "purchase_closing_pct", label: "Closing costs", kind: "pct", help: "Share of the purchase price" },
      { key: "repair_contingency_pct", label: "Repair contingency", kind: "pct", help: "Added on top of every repair estimate" },
    ],
  },
  {
    title: "Flip",
    blurb: "Renovate and resell.",
    fields: [
      { key: "flip_holding_months", label: "Months to sell", kind: "number", help: "Purchase to closing of the resale" },
      { key: "flip_holding_monthly_pct", label: "Holding cost per month", kind: "pct", help: "Interest, tax, insurance, utilities, as a share of price" },
      { key: "flip_selling_pct", label: "Selling costs", kind: "pct", help: "Agent commission and closing, as a share of ARV" },
    ],
  },
  {
    title: "Rental",
    blurb: "Buy and hold with a mortgage.",
    fields: [
      { key: "rental_vacancy_pct", label: "Vacancy", kind: "pct", help: "Share of rent lost to empty months" },
      { key: "rental_opex_pct", label: "Operating expenses", kind: "pct", help: "Tax, insurance, upkeep, management, as a share of rent" },
      { key: "down_payment_pct", label: "Down payment", kind: "pct", help: "Share of price paid in cash" },
      { key: "interest_rate", label: "Interest rate", kind: "pct", help: "Annual, fixed" },
      { key: "loan_years", label: "Loan term (years)", kind: "number", help: "" },
    ],
  },
  {
    title: "Your buy box",
    blurb: "What counts as a great or okay deal.",
    fields: [
      { key: "flip_great_profit", label: "Great flip: profit at least", kind: "money", help: "" },
      { key: "flip_great_roi", label: "Great flip: ROI at least", kind: "pct", help: "" },
      { key: "flip_ok_profit", label: "OK flip: profit at least", kind: "money", help: "" },
      { key: "flip_ok_roi", label: "OK flip: ROI at least", kind: "pct", help: "" },
      { key: "rental_great_coc", label: "Great rental: cash-on-cash at least", kind: "pct", help: "" },
      { key: "rental_great_cap", label: "Great rental: cap rate at least", kind: "pct", help: "" },
      { key: "rental_ok_coc", label: "OK rental: cash-on-cash at least", kind: "pct", help: "Also needs positive cash flow" },
    ],
  },
];

// The form edits percentages as people write them (8 for 8%); the API stores fractions (0.08).
export const toDisplay = (v: number, kind: Kind) => (kind === "pct" ? String(+(v * 100).toFixed(4)) : String(v));
export const fromDisplay = (s: string, kind: Kind) => {
  const n = Number(s.replace(/[$,%\s]/g, ""));
  return kind === "pct" ? n / 100 : n;
};
const showDefault = (v: number, kind: Kind) => (kind === "pct" ? pct(v, 2).replace(/\.?0+%$/, "%") : kind === "money" ? money(v) : String(v));

export function AssumptionsPage() {
  const invalidate = useInvalidateAll();
  const query = useQuery({ queryKey: ["assumptions"], queryFn: api.getAssumptions });
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!query.data) return;
    const all = GROUPS.flatMap((g) => g.fields);
    setDraft(Object.fromEntries(all.map((f) => [f.key, toDisplay(query.data.values[f.key], f.kind)])));
  }, [query.data]);

  const save = useMutation({
    mutationFn: api.saveAssumptions,
    onSuccess: () => {
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
      invalidate();
    },
  });
  const [confirmReset, setConfirmReset] = useState(false);
  const closeReset = useCallback(() => setConfirmReset(false), []);
  const reset = useMutation({
    mutationFn: api.resetAssumptions,
    onSuccess: () => {
      setConfirmReset(false);
      invalidate();
    },
  });

  if (query.isPending) return <Loading label="Loading assumptions" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const { values, defaults } = query.data;

  const fields = GROUPS.flatMap((g) => g.fields);
  const dirty = fields.some((f) => draft[f.key] !== undefined && draft[f.key] !== toDisplay(values[f.key], f.kind));
  // Saved settings that differ from the defaults: what a reset would undo.
  const changed = fields.filter((f) => values[f.key] !== defaults[f.key]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = { ...values };
    for (const f of GROUPS.flatMap((g) => g.fields)) {
      (next[f.key] as number) = fromDisplay(draft[f.key] ?? "", f.kind);
    }
    save.mutate(next);
  };

  return (
    <form onSubmit={submit} className="mx-auto w-full max-w-6xl space-y-6 px-4 pt-8">
      <section>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Assumptions</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-600">
          Every rating comes from these numbers. They are rules of thumb, not market data. Change them to match your
          lender, your market and your contractor, and every listing is re-scored.
        </p>
      </section>

      <AssumptionsExplainer />

      <div className="grid gap-4 lg:grid-cols-2">
        {GROUPS.map((g) => (
          <Card key={g.title} className="p-5">
            <h2 className="font-semibold text-slate-900">{g.title}</h2>
            <p className="mb-4 text-xs text-slate-500">{g.blurb}</p>
            <div className="space-y-3">
              {g.fields.map((f) => {
                const changed = values[f.key] !== defaults[f.key];
                return (
                  <label key={f.key} className="grid grid-cols-[minmax(0,1fr)_6rem] items-center gap-3 text-sm sm:grid-cols-[minmax(0,1fr)_7.5rem]">
                    <span>
                      <span className="text-slate-800">{f.label}</span>
                      <span className="block text-xs text-slate-500">
                        {f.help}
                        {f.help && " · "}default {showDefault(defaults[f.key], f.kind)}
                        {changed && <span className="ml-1 font-medium text-sky-700">(changed)</span>}
                      </span>
                    </span>
                    <span className="relative">
                      {f.kind === "money" && <span className="absolute left-2.5 top-2 text-slate-400">$</span>}
                      <input
                        inputMode="decimal"
                        aria-label={f.label}
                        value={draft[f.key] ?? ""}
                        onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
                        className={`w-full rounded-lg border border-slate-300 py-1.5 text-right tabular-nums ${
                          f.kind === "money" ? "pl-6 pr-2" : f.kind === "pct" ? "pl-2 pr-7" : "px-2"
                        }`}
                      />
                      {f.kind === "pct" && <span className="absolute right-2.5 top-2 text-slate-400">%</span>}
                    </span>
                  </label>
                );
              })}
            </div>
          </Card>
        ))}
      </div>

      {save.isError && (
        <p role="alert" className="text-sm text-rose-700">
          Not saved: {(save.error as Error).message}
        </p>
      )}
      <div className="sticky bottom-3 flex items-center gap-2 rounded-2xl border border-slate-200 bg-white/95 p-2.5 shadow-lg backdrop-blur sm:bottom-4 sm:p-3">
        <button
          type="submit"
          aria-label="Save and re-score"
          disabled={save.isPending}
          className="shrink-0 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-50 sm:px-5"
        >
          {save.isPending ? (
            "Saving…"
          ) : (
            <>
              Save<span className="hidden sm:inline"> and re-score</span>
            </>
          )}
        </button>
        <button
          type="button"
          aria-label="Reset to defaults"
          onClick={() => setConfirmReset(true)}
          disabled={changed.length === 0 && !dirty}
          title={changed.length === 0 && !dirty ? "Already using the defaults" : undefined}
          className="shrink-0 rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 disabled:opacity-40 sm:px-4"
        >
          Reset<span className="hidden sm:inline"> to defaults</span>
        </button>
        <span role="status" className="min-w-0 text-xs font-medium sm:text-sm">
          {saved ? (
            <span className="text-emerald-700">Saved. Listings re-scored.</span>
          ) : dirty ? (
            <span className="text-amber-700">Unsaved changes</span>
          ) : null}
        </span>
      </div>
      <ConfirmDialog
        open={confirmReset}
        icon="reset"
        title="Reset all assumptions to the defaults?"
        confirmLabel="Reset"
        busyLabel="Resetting…"
        busy={reset.isPending}
        onConfirm={() => reset.mutate()}
        onCancel={closeReset}
      >
        {changed.length > 0 ? (
          <>
            <p>
              {changed.length === 1 ? "This setting goes" : `These ${changed.length} settings go`} back to the default, and every listing is
              re-scored:
            </p>
            <ul className="mt-2 space-y-0.5 rounded-lg bg-slate-50 px-3 py-2 text-xs ring-1 ring-slate-200">
              {changed.slice(0, 5).map((f) => (
                <li key={f.key} className="flex justify-between gap-3">
                  <span>{f.label}</span>
                  <span className="tabular-nums">
                    {showDefault(values[f.key], f.kind)} → <b>{showDefault(defaults[f.key], f.kind)}</b>
                  </span>
                </li>
              ))}
              {changed.length > 5 && <li className="text-slate-500">and {changed.length - 5} more</li>}
            </ul>
          </>
        ) : (
          <p>Your saved settings already match the defaults.</p>
        )}
        {dirty && <p className="mt-2 font-medium text-amber-800">Your unsaved edits on this page will be lost too.</p>}
      </ConfirmDialog>
    </form>
  );
}

/** Plain-language explanation with one worked example, so the numbers below make sense. */
function AssumptionsExplainer() {
  return (
    <details className="group rounded-2xl border border-blue-100 bg-blue-50/60 p-4 sm:p-5" open>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold text-blue-950">
        What is an assumption?
        <span aria-hidden className="text-blue-700 transition group-open:rotate-180">
          ▾
        </span>
      </summary>
      <div className="mt-3 grid gap-4 text-sm text-slate-700 md:grid-cols-3">
        <p>
          A listing tells you the <b>price</b>, the <b>value after repairs</b>, the <b>repair estimate</b> and the{" "}
          <b>rent</b>. It does <i>not</i> tell you your closing costs, how long a flip takes, your loan rate or how many
          months a rental sits empty. Those gaps are filled with <b>assumptions</b>: your best guesses.
        </p>
        <div className="rounded-xl bg-white p-3 shadow-sm">
          <p className="font-semibold text-slate-900">Example: months to sell</p>
          <p className="mt-1">
            A $189,000 house held 6 months at 1% a month costs <b>$11,340</b> to hold. If you think it takes 9 months,
            that becomes <b>$17,010</b>, and the profit on every flip drops by the difference.
          </p>
        </div>
        <p>
          <b>Your buy box</b> is different: it is not a cost but your bar for a good deal. Raise &ldquo;Great flip:
          profit at least&rdquo; and fewer houses earn a <i>Great deal</i> badge. Saving re-scores every listing, so
          the Top 3 can change.
        </p>
      </div>
    </details>
  );
}
