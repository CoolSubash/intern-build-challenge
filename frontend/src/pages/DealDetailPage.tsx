import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api/client";
import type { DealDetail, Scenario, Strategy } from "../api/types";
import {
  OverridesForm,
  SensitivityGrid,
  StepsTable,
  strategyHeadline,
  VerdictPanel,
  WhatIfPanel,
} from "../components/DealDetailParts";
import { HouseArt } from "../components/HouseArt";
import { Card, ConfirmDialog, Container, ErrorState, Loading, RatingBadge, ReasonList, RemoveConfirmText, SaveIconButton } from "../components/ui";
import { money, pct, signedPct } from "../lib/format";
import { PLAN_LABEL, useDebounced, useMediaQuery, useStrategy, useToggleShortlist, useUpdateShortlist } from "../lib/hooks";

const BASELINE: Scenario = { arv_adj: 0, repair_adj: 0, rent_adj: 0 };
const other = (s: Strategy): Strategy => (s === "flip" ? "rental" : "flip");

/** Flip / Rental switch, same pill style as the Shortlist tabs. */
function PlanSwitch({ strategy, onStrategy }: { strategy: Strategy; onStrategy: (s: Strategy) => void }) {
  return (
    <div role="radiogroup" aria-label="View as" className="grid grid-cols-2 rounded-full bg-slate-100 p-1">
      {(["flip", "rental"] as Strategy[]).map((s) => (
        <button
          key={s}
          role="radio"
          aria-checked={strategy === s}
          onClick={() => onStrategy(s)}
          className={`rounded-full py-1.5 text-sm font-semibold transition ${
            strategy === s ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
          }`}
        >
          {PLAN_LABEL[s]}
        </button>
      ))}
    </div>
  );
}

/** The verdict for the current strategy, its two supporting numbers, and the save action. */
export function SummaryBox({ d, strategy, onStrategy }: { d: DealDetail; strategy: Strategy; onStrategy: (s: Strategy) => void }) {
  const toggle = useToggleShortlist();
  const updatePlan = useUpdateShortlist();
  const head = strategyHeadline(d, strategy);
  const rating = strategy === "flip" ? d.flip_rating : d.rental_rating;
  const plan = d.shortlist?.strategy ?? null;
  const id = d.property.id;
  const [confirming, setConfirming] = useState(false);
  const closeConfirm = useCallback(() => setConfirming(false), []);
  const support: [string, string][] =
    strategy === "flip"
      ? [
          ["ROI", pct(d.flip?.result.roi ?? null)],
          ["Total investment", money(d.flip?.result.total_investment ?? null)],
        ]
      : [
          ["Cash flow", `${money(d.rental?.result.monthly_cash_flow ?? null)}/mo`],
          ["Cash needed", money(d.rental?.result.cash_invested ?? null)],
        ];

  return (
    <Card className="p-5">
      <PlanSwitch strategy={strategy} onStrategy={onStrategy} />
      <div className="mt-5 flex items-center justify-between gap-2">
        <span className="text-sm text-slate-500">{strategy === "flip" ? "Net profit" : "Cash-on-cash return"}</span>
        <RatingBadge rating={rating} />
      </div>
      <div className={`mt-1 text-4xl font-extrabold tabular-nums ${head.positive ? "text-emerald-700" : "text-rose-700"}`}>{head.value}</div>
      <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-sm">
        {support.map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-slate-500">{k}</dt>
            <dd className="font-bold tabular-nums text-slate-900">{v}</dd>
          </div>
        ))}
      </dl>

      {d.shortlist === null ? (
        <button
          onClick={() => toggle.mutate({ id, shortlisted: false, strategy })}
          disabled={toggle.isPending}
          className="mt-5 w-full rounded-full bg-blue-700 py-2.5 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-50"
        >
          ☆ Save as a {PLAN_LABEL[strategy].toLowerCase()}
        </button>
      ) : (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2.5 ring-1 ring-amber-200">
          <span className="flex items-center gap-2 text-sm font-bold text-amber-900">
            {/* Same star as the Deals cards: tapping the filled star asks before removing. */}
            <SaveIconButton active onClick={() => setConfirming(true)} title="Remove from shortlist" />
            {plan ? `Saved as a ${PLAN_LABEL[plan].toLowerCase()}` : "Saved · no plan yet"}
          </span>
          <span className="flex gap-3 text-xs font-semibold">
            <button
              onClick={() => updatePlan.mutate({ id, strategy: plan ? other(plan) : strategy })}
              disabled={updatePlan.isPending}
              className="text-blue-700 hover:underline disabled:opacity-50"
            >
              {plan ? `Move to ${PLAN_LABEL[other(plan)].toLowerCase()}` : `Plan as a ${PLAN_LABEL[strategy].toLowerCase()}`}
            </button>
            <button onClick={() => setConfirming(true)} className="text-rose-600 hover:underline">
              Remove
            </button>
          </span>
        </div>
      )}

      <ConfirmDialog
        open={confirming}
        title={`Remove ${d.property.address} from your shortlist?`}
        confirmLabel="Remove"
        busy={toggle.isPending}
        onConfirm={() => toggle.mutate({ id, shortlisted: true, strategy }, { onSuccess: closeConfirm })}
        onCancel={closeConfirm}
      >
        <RemoveConfirmText plan={plan} note={d.shortlist?.note ?? ""} />
      </ConfirmDialog>
    </Card>
  );
}

/** Section card with the same small heading style as the Shortlist. */
function Section({ title, hint, action, children }: { title: string; hint?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card className="p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold text-slate-900">{title}</h2>
          {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

function ShortlistNote({ id, note }: { id: string; note: string }) {
  const [value, setValue] = useState(note);
  useEffect(() => setValue(note), [note]);
  const save = useUpdateShortlist();
  return (
    <Card className="p-5">
      <label htmlFor="note" className="font-semibold text-slate-900">
        Your note
      </label>
      <textarea
        id="note"
        rows={3}
        value={value}
        maxLength={2000}
        onChange={(e) => setValue(e.target.value)}
        placeholder="e.g. Ask agent about roof age"
        className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
      />
      <button
        onClick={() => save.mutate({ id, note: value })}
        disabled={save.isPending || value === note}
        className="mt-2 rounded-full px-4 py-1.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 disabled:opacity-40"
      >
        {save.isPending ? "Saving…" : "Save note"}
      </button>
    </Card>
  );
}

export function DealDetailPage() {
  const { id = "" } = useParams();
  const [strategy, setStrategy] = useStrategy();
  const [scenario, setScenario] = useState<Scenario>(BASELINE);
  const debouncedScenario = useDebounced(scenario, 200);
  const wide = useMediaQuery("(min-width: 1024px)");

  const query = useQuery({
    queryKey: ["deal", id, debouncedScenario],
    queryFn: () => api.getDeal(id, debouncedScenario),
    placeholderData: keepPreviousData,
  });

  if (query.isPending) return <Loading label="Loading deal" />;
  if (query.isError)
    return (
      <Container className="pt-8">
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      </Container>
    );

  const d = query.data;
  const p = d.property;
  const isWhatIf = d.scenario.arv_adj !== 0 || d.scenario.repair_adj !== 0 || d.scenario.rent_adj !== 0;
  const flipHead = strategyHeadline(d, "flip");
  const rentalHead = strategyHeadline(d, "rental");
  const pending = (p.status ?? "").toLowerCase() === "pending";
  const facts = [
    p.property_type,
    d.effective.beds != null && `${d.effective.beds} bd`,
    d.effective.baths != null && `${d.effective.baths} ba`,
    d.effective.sqft != null && `${d.effective.sqft.toLocaleString()} sqft`,
    p.year_built && `built ${p.year_built}`,
  ].filter(Boolean);
  const keyNumbers: { label: string; field: "list_price" | "arv_estimate" | "repair_estimate" | "rent_estimate_monthly"; unit?: string }[] = [
    { label: "Asking price", field: "list_price" },
    { label: "Value after repair", field: "arv_estimate" },
    { label: "Repairs", field: "repair_estimate" },
    { label: "Rent", field: "rent_estimate_monthly", unit: "/mo" },
  ];

  const summary = <SummaryBox d={d} strategy={strategy} onStrategy={setStrategy} />;
  const sidePanels = (
    <>
      <WhatIfPanel scenario={scenario} onChange={setScenario} base={d.effective} />
      {d.shortlist && <ShortlistNote id={p.id} note={d.shortlist.note} />}
    </>
  );

  return (
    <Container className="space-y-5 pt-6">
      <nav aria-label="Breadcrumb" className="text-sm text-slate-500">
        <Link to="/" className="font-semibold text-blue-700 hover:underline">
          ← All listings
        </Link>
        <span className="mx-2 text-slate-300">/</span>
        {p.city}
        <span className="mx-2 text-slate-300">/</span>
        {p.id}
      </nav>

      <header>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">{p.address}</h1>
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${pending ? "bg-slate-800 text-white" : "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"}`}
          >
            {p.status}
          </span>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          {p.city}, {p.state} {p.zip} · {facts.join(" · ")}
        </p>
        <p className="text-xs text-slate-400">
          Listed {p.days_listed} days · source: {p.source}
        </p>
      </header>

      <div className="relative h-44 overflow-hidden rounded-2xl sm:h-60">
        <HouseArt id={p.id} type={p.property_type} className="h-full w-full" label={`Illustration of ${p.address}`} wide />
        <span className="absolute bottom-3 right-3 rounded-md bg-white/85 px-2 py-0.5 text-[11px] text-slate-500">
          Illustration (synthetic listing)
        </span>
      </div>

      <Card className="grid grid-cols-2 divide-slate-100 sm:grid-cols-4 sm:divide-x">
        {keyNumbers.map((k, i) => {
          const yours = k.field !== "list_price" && k.field in d.overrides;
          return (
            <div key={k.field} className={`p-4 ${i >= 2 ? "border-t border-slate-100 sm:border-t-0" : ""} ${i % 2 === 1 ? "border-l border-slate-100 sm:border-l-0" : ""}`}>
              <div className="text-xs text-slate-500">{k.label}</div>
              <div className="text-lg font-bold tabular-nums text-slate-900">
                {money(d.effective[k.field])}
                {k.unit && <span className="text-xs font-normal text-slate-500">{k.unit}</span>}
              </div>
              <div className={`text-[11px] ${yours ? "font-semibold text-sky-700" : "text-slate-400"}`}>
                {k.field === "list_price" ? "from the listing" : yours ? "your value" : "estimate"}
              </div>
            </div>
          );
        })}
      </Card>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          {!wide && summary}

          {isWhatIf && (
            <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200">
              <span>
                <b>What-if view:</b> repairs {signedPct(d.scenario.repair_adj)}, value {signedPct(d.scenario.arv_adj)}, rent{" "}
                {signedPct(d.scenario.rent_adj)}. Nothing is saved.
              </span>
              <button onClick={() => setScenario(BASELINE)} className="text-xs font-semibold text-amber-900 underline">
                Back to the estimates
              </button>
            </div>
          )}

          {d.flip && d.rental ? (
            <section className="grid gap-4 sm:grid-cols-2">
              <VerdictPanel
                title="As a flip"
                subtitle="Renovate and resell"
                rating={d.flip_rating}
                headline={flipHead.value}
                headlineLabel="Net profit"
                positive={flipHead.positive}
                reasons={d.flip.reasons}
                active={strategy === "flip"}
                onSelect={() => setStrategy("flip")}
              />
              <VerdictPanel
                title="As a rental"
                subtitle="Buy and hold"
                rating={d.rental_rating}
                headline={rentalHead.value}
                headlineLabel="Cash-on-cash return"
                positive={rentalHead.positive}
                reasons={d.rental.reasons}
                active={strategy === "rental"}
                onSelect={() => setStrategy("rental")}
              />
            </section>
          ) : (
            <Section title="Returns can't be calculated" hint={'A required number is missing or invalid. Fix it under "Your numbers" below.'}>
              <span />
            </Section>
          )}

          {d.context.length > 0 && (
            <div className="rounded-2xl bg-amber-50/70 p-5 ring-1 ring-amber-200">
              <h2 className="font-semibold text-slate-900">Check before you trust these numbers</h2>
              <div className="mt-2">
                <ReasonList reasons={d.context} />
              </div>
            </div>
          )}

          {!wide && sidePanels}

          <Section
            title={`How the ${strategy === "flip" ? "flip" : "rental"} numbers are calculated`}
            hint="Each line shows its formula. Rates come from your assumptions."
            action={
              <Link to="/assumptions" className="text-xs font-semibold text-blue-700 hover:underline">
                Edit assumptions →
              </Link>
            }
          >
            <div className={query.isFetching ? "opacity-60" : ""}>
              {strategy === "flip" && d.flip && <StepsTable steps={d.flip.steps} />}
              {strategy === "rental" && d.rental && <StepsTable steps={d.rental.steps} />}
            </div>
          </Section>

          {d.sensitivity && (
            <Section
              title={strategy === "flip" ? "Profit if things go wrong" : "Cash-on-cash if things go wrong"}
              hint={`Rows change ${strategy === "flip" ? "the value after repair" : "the rent"}, columns change repairs. Green still makes money.`}
            >
              <SensitivityGrid table={strategy === "flip" ? d.sensitivity.flip : d.sensitivity.rental} repairSteps={d.sensitivity.repair_steps} />
            </Section>
          )}

          <Section title="Your numbers" hint="Know better than the listing? Type your own estimate. The listing's value stays on record.">
            <OverridesForm detail={d} />
          </Section>
        </div>

        {wide && (
          <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
            {summary}
            {sidePanels}
          </aside>
        )}
      </div>
    </Container>
  );
}
