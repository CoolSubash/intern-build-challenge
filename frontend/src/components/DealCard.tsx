import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import type { DealSummary, Reason, ShortlistEntry, Strategy } from "../api/types";
import { money, moneyShort, pct } from "../lib/format";
import { PLAN_LABEL, useToggleShortlist } from "../lib/hooks";
import { HouseArt } from "./HouseArt";
import { ConfirmDialog, RatingBadge, ReasonList, RemoveConfirmText, SaveIconButton } from "./ui";

export function headlineMetric(deal: DealSummary, strategy: Strategy): { label: string; value: string; positive: boolean | null } {
  const m = deal.metrics;
  if (strategy === "flip") {
    return { label: "Net profit", value: money(m.net_profit), positive: m.net_profit === null ? null : m.net_profit > 0 };
  }
  return { label: "Cash-on-cash", value: pct(m.cash_on_cash), positive: m.cash_on_cash === null ? null : m.cash_on_cash > 0 };
}

/** Cards have limited room: the top deal reasons, then every warning (data problems are never cut). */
export function cardReasons(deal: Pick<DealSummary, "reasons" | "notes">, reasonCount: number): Reason[] {
  const warnings = deal.notes.filter((n) => n.kind === "warn");
  const others = deal.notes.filter((n) => n.kind !== "warn");
  return [...deal.reasons.slice(0, reasonCount), ...warnings, ...others.slice(0, 1)];
}

/** "Saved · Flip" tells Maya at a glance which plan she bookmarked it for. */
export function savedLabel(deal: Pick<DealSummary, "shortlisted" | "shortlist_strategy">): string {
  if (!deal.shortlisted) return "Save";
  return deal.shortlist_strategy ? `Saved · ${PLAN_LABEL[deal.shortlist_strategy]}` : "Saved";
}

function secondaryMetric(deal: DealSummary, strategy: Strategy): string {
  const m = deal.metrics;
  return strategy === "flip" ? `ROI ${pct(m.roi)}` : `${moneyShort(m.monthly_cash_flow)}/mo cash flow`;
}

function facts(deal: DealSummary): string[] {
  return [
    deal.beds !== null ? `${deal.beds} bd` : null,
    deal.baths !== null ? `${deal.baths} ba` : null,
    deal.sqft !== null ? `${deal.sqft.toLocaleString()} sqft` : null,
    deal.property_type,
  ].filter((f): f is string => Boolean(f));
}

function metricColor(positive: boolean | null): string {
  return positive === null ? "text-slate-400" : positive ? "text-emerald-700" : "text-rose-700";
}

function ImageOverlay({ deal, strategy, label }: { deal: DealSummary; strategy: Strategy; label?: string }) {
  const toggle = useToggleShortlist();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const closeConfirm = useCallback(() => setConfirming(false), []);
  const pending = (deal.status ?? "").toLowerCase() === "pending";
  // The header already loads the shortlist; read the note from that cache to warn before it is lost.
  const note = confirming
    ? (queryClient.getQueryData<ShortlistEntry[]>(["shortlist", "all"])?.find((e) => e.property_id === deal.id)?.note ?? "")
    : "";
  // Saving is one tap. Removing asks first, the same way as on the Shortlist and deal pages.
  const onStar = () => (deal.shortlisted ? setConfirming(true) : toggle.mutate({ id: deal.id, shortlisted: false, strategy }));
  return (
    <>
      <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
        {label && <span className="rounded-md bg-blue-700 px-2 py-0.5 text-xs font-bold text-white shadow">{label}</span>}
        {pending && <span className="rounded-md bg-slate-900/80 px-2 py-0.5 text-xs font-semibold text-white">Pending</span>}
        {deal.has_overrides && <span className="rounded-md bg-white/90 px-2 py-0.5 text-xs font-semibold text-sky-700">Your numbers</span>}
      </div>
      <div className="absolute right-3 top-3 flex items-center gap-1.5">
        {deal.shortlisted && (
          <span className="rounded-full bg-white/90 px-2 py-0.5 text-xs font-semibold text-amber-800 shadow-sm">{savedLabel(deal)}</span>
        )}
        <SaveIconButton
          active={deal.shortlisted}
          busy={toggle.isPending}
          onClick={onStar}
          title={deal.shortlisted ? "Remove from shortlist" : `Save as a ${PLAN_LABEL[strategy].toLowerCase()}`}
        />
      </div>
      <ConfirmDialog
        open={confirming}
        title={`Remove ${deal.address} from your shortlist?`}
        confirmLabel="Remove"
        busy={toggle.isPending}
        onConfirm={() => toggle.mutate({ id: deal.id, shortlisted: true, strategy }, { onSuccess: closeConfirm })}
        onCancel={closeConfirm}
      >
        <RemoveConfirmText plan={deal.shortlist_strategy} note={note} />
      </ConfirmDialog>
    </>
  );
}

/** Tall card for the Top 3. */
export function PickCard({ deal, strategy, position }: { deal: DealSummary; strategy: Strategy; position: number }) {
  const headline = headlineMetric(deal, strategy);
  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-lg">
      <div className="relative h-40">
        <Link to={`/deals/${deal.id}`} tabIndex={-1} aria-hidden>
          <HouseArt id={deal.id} type={deal.property_type} className="h-full w-full" />
        </Link>
        <ImageOverlay deal={deal} strategy={strategy} label={`#${position} pick`} />
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <Link to={`/deals/${deal.id}`} className="block truncate text-base font-bold text-slate-900 hover:text-blue-700">
              {deal.address}
            </Link>
            <p className="truncate text-sm text-slate-500">
              {deal.city}, {deal.state} · {facts(deal).slice(0, 3).join(" · ")}
            </p>
          </div>
          <RatingBadge rating={deal.rating} />
        </div>
        <div className="mt-3 flex items-baseline justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
          <div>
            <div className="text-xs text-slate-500">{headline.label}</div>
            <div className={`text-2xl font-extrabold tabular-nums ${metricColor(headline.positive)}`}>{headline.value}</div>
          </div>
          <div className="text-right text-xs text-slate-500 tabular-nums">
            <div className="font-semibold text-slate-800">{money(deal.list_price)}</div>
            <div>{secondaryMetric(deal, strategy)}</div>
          </div>
        </div>
        <div className="mt-3 flex-1">
          <ReasonList reasons={cardReasons(deal, 3)} />
        </div>
        <Link
          to={`/deals/${deal.id}`}
          className="mt-4 rounded-xl bg-blue-700 px-4 py-2 text-center text-sm font-semibold text-white hover:bg-blue-800"
        >
          View deal
        </Link>
      </div>
    </article>
  );
}

/** Wide result row: picture, details, the number that matters. Stacks on phones. */
export function DealCard({ deal, strategy }: { deal: DealSummary; strategy: Strategy }) {
  const headline = headlineMetric(deal, strategy);
  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-lg sm:flex-row">
      <div className="relative h-40 shrink-0 sm:h-auto sm:w-56">
        <Link to={`/deals/${deal.id}`} tabIndex={-1} aria-hidden>
          <HouseArt id={deal.id} type={deal.property_type} className="h-full w-full" />
        </Link>
        <ImageOverlay deal={deal} strategy={strategy} label={`#${deal.rank}`} />
      </div>

      <div className="min-w-0 flex-1 p-4">
        <div className="flex items-center gap-2">
          <RatingBadge rating={deal.rating} />
          <span className="text-xs text-slate-400">{deal.id}</span>
        </div>
        <Link to={`/deals/${deal.id}`} className="mt-1 block truncate text-lg font-bold text-slate-900 hover:text-blue-700">
          {deal.address}
        </Link>
        <p className="text-sm text-slate-500">
          {deal.city}, {deal.state} {deal.zip}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {facts(deal).map((f) => (
            <span key={f} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
              {f}
            </span>
          ))}
        </div>
        <div className="mt-3">
          <ReasonList reasons={cardReasons(deal, 2)} />
        </div>
      </div>

      <div className="flex shrink-0 flex-row items-end justify-between gap-3 border-t border-slate-100 p-4 sm:w-48 sm:flex-col sm:border-l sm:border-t-0">
        <div className="sm:text-right">
          <div className="text-xs text-slate-500">{headline.label}</div>
          <div className={`text-2xl font-extrabold tabular-nums ${metricColor(headline.positive)}`}>{headline.value}</div>
          <div className="text-xs text-slate-500 tabular-nums">{secondaryMetric(deal, strategy)}</div>
          <div className="mt-1 text-sm font-semibold text-slate-800 tabular-nums">{money(deal.list_price)}</div>
          <div className="text-[11px] text-slate-400">asking price</div>
        </div>
        <Link to={`/deals/${deal.id}`} className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">
          View deal
        </Link>
      </div>
    </article>
  );
}
