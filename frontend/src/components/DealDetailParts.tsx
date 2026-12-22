import { useMutation } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import type {
  DealDetail,
  OverridableField,
  Overrides,
  Rating,
  Reason,
  Scenario,
  SensitivityTable as Sensitivity,
  Step,
  Strategy,
} from "../api/types";
import { money, pct, signedPct } from "../lib/format";
import { useInvalidateAll } from "../lib/hooks";
import { Card, ConfirmDialog, RatingBadge, ReasonList } from "./ui";

export function VerdictPanel({
  title,
  subtitle,
  rating,
  headline,
  headlineLabel,
  positive,
  reasons,
  active,
  onSelect,
}: {
  title: string;
  subtitle: string;
  rating: Rating;
  headline: string;
  headlineLabel: string;
  positive: boolean;
  reasons: Reason[];
  active: boolean;
  onSelect?: () => void;
}) {
  return (
    <Card className={`p-5 transition ${active ? "border-blue-300 ring-1 ring-blue-300" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-slate-900">
            {title}
            {active && <span className="ml-2 rounded-full bg-blue-50 px-2 py-0.5 align-middle text-[11px] font-semibold text-blue-700">your view</span>}
          </h3>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
        <RatingBadge rating={rating} />
      </div>
      <div className="mt-3">
        <div className="text-xs text-slate-500">{headlineLabel}</div>
        <div className={`text-3xl font-extrabold tabular-nums ${positive ? "text-emerald-700" : "text-rose-700"}`}>{headline}</div>
      </div>
      <div className="mt-3 border-t border-slate-100 pt-3">
        <ReasonList reasons={reasons} />
      </div>
      {!active && onSelect && (
        <button onClick={onSelect} className="mt-3 text-xs font-semibold text-blue-700 hover:underline">
          View the numbers as {title.replace(/^As /, "")}
        </button>
      )}
    </Card>
  );
}

type SliderBase = Pick<DealDetail["effective"], "repair_estimate" | "arv_estimate" | "rent_estimate_monthly">;

/**
 * Each slider moves one estimate up or down from what the listing says, as a percentage.
 * "Worse" is the direction that hurts the deal: repairs going up, value or rent going down.
 */
export const SLIDERS: {
  key: keyof Scenario;
  base: keyof SliderBase;
  label: string;
  min: number;
  max: number;
  worse: "up" | "down";
  unit?: string;
}[] = [
  { key: "repair_adj", base: "repair_estimate", label: "Repairs", min: -0.2, max: 1, worse: "up" },
  { key: "arv_adj", base: "arv_estimate", label: "Value after repair", min: -0.3, max: 0.2, worse: "down" },
  { key: "rent_adj", base: "rent_estimate_monthly", label: "Rent", min: -0.3, max: 0.2, worse: "down", unit: "/mo" },
];

/** "20% over the estimate" etc., and whether that helps or hurts. */
export function describeChange(adj: number, worse: "up" | "down"): { text: string; tone: "same" | "worse" | "better" } {
  if (adj === 0) return { text: "Same as the estimate", tone: "same" };
  const n = Math.round(Math.abs(adj) * 100);
  const up = adj > 0;
  return { text: `${n}% ${up ? "more" : "less"} than estimated`, tone: up === (worse === "up") ? "worse" : "better" };
}

/** Where 0% (the listing's estimate) sits on the slider track, in percent from the left. */
const estimateAt = (s: { min: number; max: number }) => (-s.min / (s.max - s.min)) * 100;

const TONE = { same: "text-slate-500", worse: "text-rose-700", better: "text-emerald-700" } as const;

export function WhatIfPanel({ scenario, onChange, base }: { scenario: Scenario; onChange: (s: Scenario) => void; base: SliderBase }) {
  const active = scenario.arv_adj !== 0 || scenario.repair_adj !== 0 || scenario.rent_adj !== 0;
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-slate-900">What if the estimates are off?</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Slide to change an estimate. Left is lower, right is higher. Every number on the page updates; nothing is saved.
          </p>
        </div>
        {active && (
          <button
            onClick={() => onChange({ arv_adj: 0, repair_adj: 0, rent_adj: 0 })}
            className="shrink-0 rounded-full px-3 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
          >
            Reset
          </button>
        )}
      </div>
      <div className="mt-4 space-y-5">
        {SLIDERS.map((s) => {
          const adj = scenario[s.key];
          const start = base[s.base];
          const now = start === null ? null : start * (1 + adj);
          const change = describeChange(adj, s.worse);
          return (
            <label key={s.key} className="block">
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium text-slate-700">{s.label}</span>
                <span className="font-bold tabular-nums text-slate-900">
                  {money(now)}
                  {s.unit && <span className="text-xs font-normal text-slate-500">{s.unit}</span>}
                </span>
              </div>
              <div className={`text-xs ${TONE[change.tone]}`}>
                {change.text}
                {adj !== 0 && start !== null && <span className="text-slate-400"> (listing: {money(start)})</span>}
              </div>
              <input
                type="range"
                aria-label={`${s.label} change`}
                aria-valuetext={`${change.text}: ${money(now)}`}
                min={s.min * 100}
                max={s.max * 100}
                step={5}
                value={Math.round(adj * 100)}
                onChange={(e) => onChange({ ...scenario, [s.key]: Number(e.target.value) / 100 })}
                className="mt-2 w-full accent-blue-700"
              />
              <div className="relative h-4 text-[10px] text-slate-400">
                {estimateAt(s) > 25 && <span className="absolute left-0">{signedPct(s.min)}</span>}
                {/* the listing's estimate (0%) sits where it really is on the track, not in the middle */}
                <span className="absolute -translate-x-1/2 font-semibold text-slate-500" style={{ left: `${estimateAt(s)}%` }}>
                  ▲ estimate
                </span>
                <span className="absolute right-0">{signedPct(s.max)}</span>
              </div>
            </label>
          );
        })}
      </div>
    </Card>
  );
}

export function StepsTable({ steps }: { steps: Step[] }) {
  return (
    <table className="w-full text-sm">
      <tbody>
        {steps.map((s) => {
          const emphasize = /net profit|cash-on-cash|^roi|cap rate|yearly cash flow/i.test(s.label);
          return (
            <tr key={s.label} className="border-b border-slate-100 last:border-0">
              <td className="py-2 pr-3 align-top">
                <div className={emphasize ? "font-semibold text-slate-900" : "text-slate-700"}>{s.label}</div>
                <div className="text-xs text-slate-500">{s.formula}</div>
              </td>
              <td
                className={`py-2 text-right align-top tabular-nums ${emphasize ? "font-bold" : ""} ${
                  s.value < 0 ? "text-rose-700" : "text-slate-900"
                }`}
              >
                {s.format === "percent" ? pct(s.value) : money(s.value)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function SensitivityGrid({ table, repairSteps }: { table: Sensitivity; repairSteps: number[] }) {
  const fmt = (v: number | null) => (v === null ? "—" : table.metric === "net_profit" ? money(v) : pct(v));
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px] tabular-nums sm:text-sm">
        <thead>
          <tr className="text-xs text-slate-500">
            <th className="py-1 pr-2 text-left font-medium leading-tight">
              <span className="block">Repairs →</span>
              <span className="block">{table.row_label.replace(/ change$/i, "")} ↓</span>
            </th>
            {repairSteps.map((r) => (
              <th key={r} className="whitespace-nowrap py-1 pl-2 text-right align-bottom font-medium">
                {signedPct(r)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.grid.map((row, i) => (
            <tr key={i} className="border-t border-slate-100">
              <th className="py-1.5 pr-2 text-left font-medium text-slate-600">{signedPct(table.rows[i])}</th>
              {row.map((v, j) => (
                <td
                  key={j}
                  className={`whitespace-nowrap py-1.5 pl-2 text-right font-semibold ${v === null ? "text-slate-400" : v > 0 ? "text-emerald-700" : "text-rose-700"}`}
                >
                  {fmt(v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const OVERRIDE_LABELS: Record<OverridableField, { label: string; kind: "money" | "rent" | "number" }> = {
  arv_estimate: { label: "Value after repair", kind: "money" },
  repair_estimate: { label: "Repairs", kind: "money" },
  rent_estimate_monthly: { label: "Rent", kind: "rent" },
  sqft: { label: "Square feet", kind: "number" },
  beds: { label: "Beds", kind: "number" },
  baths: { label: "Baths", kind: "number" },
};

export function formatField(field: OverridableField, v: number | null): string {
  if (v === null) return "missing";
  const kind = OVERRIDE_LABELS[field].kind;
  return kind === "money" ? money(v) : kind === "rent" ? `${money(v)}/mo` : v.toLocaleString();
}

/** Maya's corrections. The listing's own value is always shown next to hers. */
export function OverridesForm({ detail }: { detail: DealDetail }) {
  const invalidate = useInvalidateAll();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const closeClear = useCallback(() => setConfirmClear(false), []);
  useEffect(() => {
    setDraft(Object.fromEntries(Object.entries(detail.overrides).map(([k, v]) => [k, String(v)])));
  }, [detail.overrides]);

  const save = useMutation({
    mutationFn: (o: Overrides) => api.saveOverrides(detail.property.id, o),
    onSuccess: () => {
      setConfirmClear(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
      invalidate();
    },
  });

  const fields = Object.keys(OVERRIDE_LABELS) as OverridableField[];
  const clean = (v: string | undefined) => (v ?? "").replace(/[$,\s]/g, "");
  const dirty = fields.some((f) => clean(draft[f]) !== (f in detail.overrides ? String(detail.overrides[f]) : ""));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Overrides = {};
    for (const field of fields) {
      const raw = clean(draft[field]);
      payload[field] = raw === "" ? null : Number(raw);
    }
    save.mutate(payload);
  };

  return (
    <form onSubmit={submit}>
      <div className="hidden grid-cols-[minmax(0,1fr)_8rem_9rem] gap-3 px-1 pb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 sm:grid">
        <span />
        <span className="text-right">Listing says</span>
        <span>Your value</span>
      </div>
      <div className="divide-y divide-slate-100 border-y border-slate-100">
        {fields.map((field) => {
          const meta = OVERRIDE_LABELS[field];
          const original = detail.property[field];
          const overridden = field in detail.overrides;
          return (
            <label key={field} className="grid grid-cols-[minmax(0,1fr)_9rem] items-center gap-x-3 gap-y-0.5 px-1 py-2.5 text-sm sm:grid-cols-[minmax(0,1fr)_8rem_9rem]">
              <span className="font-medium text-slate-700">
                {meta.label}
                {overridden && <span className="ml-2 rounded-full bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-sky-700">yours</span>}
              </span>
              <span className={`col-start-1 row-start-2 text-xs tabular-nums text-slate-500 sm:col-start-auto sm:row-start-auto sm:text-right sm:text-sm ${overridden ? "line-through decoration-slate-300" : ""}`}>
                <span className="sm:hidden">Listing: </span>
                {formatField(field, original)}
              </span>
              <span className="relative col-start-2 row-span-2 row-start-1 sm:col-start-auto sm:row-span-1 sm:row-start-auto">
                {meta.kind !== "number" && <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400">$</span>}
                <input
                  inputMode="decimal"
                  aria-label={`Your ${meta.label.toLowerCase()}`}
                  placeholder="Same"
                  value={draft[field] ?? ""}
                  onChange={(e) => setDraft((d) => ({ ...d, [field]: e.target.value }))}
                  className={`w-full rounded-lg border py-1.5 text-right tabular-nums placeholder:text-slate-300 ${
                    meta.kind !== "number" ? "pl-6 pr-2.5" : "px-2.5"
                  } ${overridden ? "border-sky-300 bg-sky-50/60" : "border-slate-200"}`}
                />
              </span>
            </label>
          );
        })}
      </div>
      {save.isError && (
        <p role="alert" className="mt-3 text-sm text-rose-700">
          {(save.error as Error).message}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={save.isPending || !dirty}
          className="rounded-full bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-40"
        >
          {save.isPending ? "Saving…" : "Save my numbers"}
        </button>
        {Object.keys(detail.overrides).length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="rounded-full px-4 py-2 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
          >
            Use listing values
          </button>
        )}
        <span role="status" className="text-xs text-slate-500">
          {saved ? <span className="font-medium text-emerald-700">Saved. Ratings updated everywhere.</span> : "Leave blank to keep the listing's value."}
        </span>
      </div>

      <ConfirmDialog
        open={confirmClear}
        icon="reset"
        title="Go back to the listing's numbers?"
        confirmLabel="Use listing values"
        busyLabel="Resetting…"
        busy={save.isPending}
        onConfirm={() => save.mutate(Object.fromEntries(fields.map((k) => [k, null])))}
        onCancel={closeClear}
      >
        <p>Your numbers for this house are deleted and its rating is recalculated:</p>
        <ul className="mt-2 space-y-0.5 rounded-lg bg-slate-50 px-3 py-2 text-xs ring-1 ring-slate-200">
          {(Object.keys(detail.overrides) as OverridableField[]).map((f) => (
            <li key={f} className="flex justify-between gap-3">
              <span>{OVERRIDE_LABELS[f].label}</span>
              <span className="tabular-nums">
                {formatField(f, detail.overrides[f] ?? null)} → <b>{formatField(f, detail.property[f])}</b>
              </span>
            </li>
          ))}
        </ul>
      </ConfirmDialog>
    </form>
  );
}

export function strategyHeadline(detail: DealDetail, strategy: Strategy): { value: string; positive: boolean } {
  if (strategy === "flip") {
    const p = detail.flip?.result.net_profit ?? null;
    return { value: money(p), positive: (p ?? 0) > 0 };
  }
  const c = detail.rental?.result.cash_on_cash ?? null;
  return { value: pct(c), positive: (c ?? 0) > 0 };
}
