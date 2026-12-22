import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Rating, Reason, Strategy } from "../api/types";
import { RATING_LABEL } from "../lib/format";

const RATING_STYLE: Record<Rating, string> = {
  great: "bg-emerald-100 text-emerald-800 ring-emerald-600/20",
  ok: "bg-amber-100 text-amber-800 ring-amber-600/20",
  pass: "bg-slate-100 text-slate-600 ring-slate-500/20",
  check_data: "bg-rose-100 text-rose-700 ring-rose-600/20",
};

export function RatingBadge({ rating, size = "sm" }: { rating: Rating; size?: "sm" | "lg" }) {
  const pad = size === "lg" ? "px-3 py-1 text-sm" : "px-2 py-0.5 text-xs";
  return (
    <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full font-semibold ring-1 ring-inset ${pad} ${RATING_STYLE[rating]}`}>
      {RATING_LABEL[rating]}
    </span>
  );
}

const REASON_ICON: Record<Reason["kind"], { icon: string; color: string; label: string }> = {
  good: { icon: "✓", color: "text-emerald-600", label: "Good" },
  bad: { icon: "✕", color: "text-rose-600", label: "Problem" },
  warn: { icon: "!", color: "text-amber-600", label: "Warning" },
  info: { icon: "i", color: "text-sky-600", label: "Note" },
};

export function ReasonList({ reasons, limit }: { reasons: Reason[]; limit?: number }) {
  const shown = limit ? reasons.slice(0, limit) : reasons;
  return (
    <ul className="space-y-1">
      {shown.map((r, i) => {
        const s = REASON_ICON[r.kind];
        return (
          <li key={i} className="flex gap-2 text-sm leading-snug text-slate-700">
            <span
              aria-label={s.label}
              className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-current/10 text-[10px] font-bold ${s.color}`}
            >
              {s.icon}
            </span>
            <span>{r.text}</span>
          </li>
        );
      })}
      {limit && reasons.length > limit && (
        <li className="pl-6 text-xs text-slate-500">+{reasons.length - limit} more</li>
      )}
    </ul>
  );
}

export function StrategyToggle({ value, onChange }: { value: Strategy; onChange: (s: Strategy) => void }) {
  const options: { value: Strategy; label: string; hint: string }[] = [
    { value: "flip", label: "Flip", hint: "Renovate & resell" },
    { value: "rental", label: "Rental", hint: "Buy & hold" },
  ];
  return (
    <div role="radiogroup" aria-label="Investment strategy" className="inline-flex rounded-xl bg-slate-100 p-1 ring-1 ring-slate-200">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-lg px-4 py-1.5 text-left transition ${
            value === o.value ? "bg-blue-700 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <span className="block text-sm font-semibold">{o.label}</span>
          <span className={`block text-[11px] ${value === o.value ? "text-blue-100" : "text-slate-500"}`}>{o.hint}</span>
        </button>
      ))}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`}>{children}</div>;
}

/** Spinner that explains free-tier cold starts if loading takes a while. */
export function Loading({ label = "Loading" }: { label?: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div role="status" className="flex flex-col items-center gap-3 py-16 text-slate-500">
      <span className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-blue-600" />
      <span className="text-sm">{label}…</span>
      {slow && (
        <span className="max-w-xs text-center text-xs text-slate-400">
          The free server sleeps when idle. The first load can take up to a minute.
        </span>
      )}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : "Something went wrong.";
  return (
    <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
      <p className="font-medium text-rose-800">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-3 rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700">
          Try again
        </button>
      )}
    </div>
  );
}

export function Stat({ label, value, tone = "default", hint }: { label: string; value: string; tone?: "good" | "bad" | "default"; hint?: string }) {
  const color = tone === "good" ? "text-emerald-700" : tone === "bad" ? "text-rose-700" : "text-slate-900";
  return (
    <div>
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`text-lg font-bold tabular-nums ${color}`}>{value}</div>
      {hint && <div className="text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

/** Round heart-style save button that sits on a card's picture. */
export function SaveIconButton({
  active,
  onClick,
  busy,
  title,
}: {
  active: boolean;
  onClick: () => void;
  busy?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClick();
      }}
      disabled={busy}
      title={title}
      aria-pressed={active}
      aria-label={active ? "Remove from shortlist" : "Add to shortlist"}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-lg shadow-md ring-1 ring-black/5 transition hover:scale-105 disabled:opacity-50 ${
        active ? "text-amber-500" : "text-slate-500 hover:text-amber-500"
      }`}
    >
      <span aria-hidden>{active ? "★" : "☆"}</span>
    </button>
  );
}

/** Standard page width. */
export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-6xl px-4 ${className}`}>{children}</div>;
}

/** Small pill button used for quick filters. */
export function Chip({ active, onClick, children, label }: { active: boolean; onClick: () => void; children: ReactNode; label?: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      onClick={onClick}
      className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${
        active ? "bg-blue-700 text-white" : "bg-white text-slate-700 ring-1 ring-slate-300 hover:ring-blue-400"
      }`}
    >
      {children}
    </button>
  );
}

/**
 * Asks before something is deleted. Cancel has focus first, so pressing Enter by accident is safe.
 * Escape or a click outside cancels; focus goes back to the button that opened it.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  busyLabel = "Removing…",
  icon = "trash",
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  busyLabel?: string;
  /** trash for deleting something, reset for going back to defaults. */
  icon?: "trash" | "reset";
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
      if (e.key === "Tab") {
        // keep focus inside the two buttons
        e.preventDefault();
        (document.activeElement === cancelRef.current ? confirmRef : cancelRef).current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      opener?.focus?.();
    };
  }, [open, onCancel]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 backdrop-blur-[2px] sm:items-center" onMouseDown={onCancel}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
              {icon === "trash" ? (
                <path d="M3.5 5.5h13M8 5.5V4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5M5.5 5.5l.8 10.6a1.5 1.5 0 0 0 1.5 1.4h4.4a1.5 1.5 0 0 0 1.5-1.4l.8-10.6M8.5 9v5M11.5 9v5" />
              ) : (
                <path d="M4 10a6 6 0 1 0 1.8-4.3M4 3.5v3h3" />
              )}
            </svg>
          </span>
          <div className="min-w-0">
            <h2 id={titleId} className="font-bold text-slate-900">
              {title}
            </h2>
            {children && <div className="mt-1 text-sm text-slate-600">{children}</div>}
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="rounded-full px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="rounded-full bg-rose-600 px-4 py-2 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-50"
          >
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Round ✕ button. */
export function CloseIconButton({ label, onClick, className = "" }: { label: string; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 ring-1 ring-slate-200 transition hover:bg-rose-50 hover:text-rose-600 hover:ring-rose-200 ${className}`}
    >
      <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
        <path d="M5 5l10 10M15 5L5 15" />
      </svg>
    </button>
  );
}

/** Shared wording for "remove this house from the shortlist?" so every page asks the same way. */
export function RemoveConfirmText({ plan, note }: { plan: Strategy | null; note: string }) {
  return (
    <>
      <p>
        {plan ? `It's saved as a ${plan}. ` : ""}You can save it again later from the Deals page.
      </p>
      {note && (
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-amber-900 ring-1 ring-amber-200">
          Your note will be deleted too: “{note.length > 80 ? `${note.slice(0, 80)}…` : note}”
        </p>
      )}
    </>
  );
}
