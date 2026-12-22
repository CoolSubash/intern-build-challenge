import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, useSyncExternalStore } from "react";
import { api } from "../api/client";
import type { Strategy } from "../api/types";

const STRATEGY_KEY = "dealdesk.strategy";

/** Flip vs rental, remembered on this device so Maya's phone opens the way she left it. */
export function useStrategy(): [Strategy, (s: Strategy) => void] {
  const [strategy, setStrategy] = useState<Strategy>(() => {
    const saved = typeof localStorage !== "undefined" ? localStorage.getItem(STRATEGY_KEY) : null;
    return saved === "rental" ? "rental" : "flip";
  });
  useEffect(() => {
    localStorage.setItem(STRATEGY_KEY, strategy);
  }, [strategy]);
  return [strategy, setStrategy];
}

export function useDebounced<T>(value: T, delayMs = 250): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

export function useUpdateShortlist() {
  const invalidate = useInvalidateAll();
  return useMutation({
    mutationFn: ({ id, ...changes }: { id: string; note?: string; strategy?: Strategy }) => api.updateShortlist(id, changes),
    onSuccess: invalidate,
  });
}

export const PLAN_LABEL: Record<Strategy, string> = { flip: "Flip", rental: "Rental" };

/** Everything that depends on listings, shortlist or assumptions is refetched after a change. */
export function useInvalidateAll() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}

export function useToggleShortlist() {
  const invalidate = useInvalidateAll();
  return useMutation({
    /** Saving records the plan Maya is looking at (the Flip/Rental view she saved it from). */
    mutationFn: async ({ id, shortlisted, strategy }: { id: string; shortlisted: boolean; strategy: Strategy }): Promise<void> => {
      if (shortlisted) await api.removeFromShortlist(id);
      else await api.addToShortlist(id, strategy);
    },
    onSuccess: invalidate,
  });
}

/** True while the CSS media query matches. False where matchMedia is missing (tests, old browsers). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window === "undefined" || !window.matchMedia) return () => {};
      const mq = window.matchMedia(query);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia(query).matches : false),
    () => false,
  );
}
