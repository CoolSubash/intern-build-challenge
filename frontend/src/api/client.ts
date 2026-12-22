import type {
  Assumptions,
  AssumptionsResponse,
  DealDetail,
  DealFilters,
  DealList,
  Overrides,
  PlanFilter,
  Scenario,
  ShortlistEntry,
  Strategy,
} from "./types";

// Empty in local dev (Vite proxies /api). In production set VITE_API_URL to the backend's URL.
const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection and try again.");
  }
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body.detail === "string") message = body.detail;
      else if (Array.isArray(body.detail)) message = body.detail.map((d: { msg: string }) => d.msg).join("; ");
    } catch {
      /* keep default message */
    }
    throw new ApiError(res.status, message);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export function toQuery(params: object): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "" || v === false) continue;
    q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `?${s}` : "";
}

export const api = {
  listDeals: (strategy: Strategy, filters: DealFilters, cursor?: string | null, limit?: number) =>
    request<DealList>(`/api/deals${toQuery({ strategy, ...filters, limit, cursor })}`),

  getDeal: (id: string, scenario: Scenario) =>
    request<DealDetail>(`/api/deals/${encodeURIComponent(id)}${toQuery(scenario)}`),

  saveOverrides: (id: string, overrides: Overrides) =>
    request<DealDetail>(`/api/properties/${encodeURIComponent(id)}/overrides`, {
      method: "PATCH",
      body: JSON.stringify(overrides),
    }),

  listShortlist: (plan?: PlanFilter) => request<ShortlistEntry[]>(`/api/shortlist${toQuery({ plan })}`),

  addToShortlist: (propertyId: string, strategy: Strategy, note = "") =>
    request<ShortlistEntry>("/api/shortlist", {
      method: "POST",
      body: JSON.stringify({ property_id: propertyId, strategy, note }),
    }),

  updateShortlist: (propertyId: string, changes: { note?: string; strategy?: Strategy }) =>
    request<ShortlistEntry>(`/api/shortlist/${encodeURIComponent(propertyId)}`, {
      method: "PATCH",
      body: JSON.stringify(changes),
    }),

  removeFromShortlist: (propertyId: string) =>
    request<void>(`/api/shortlist/${encodeURIComponent(propertyId)}`, { method: "DELETE" }),

  getAssumptions: () => request<AssumptionsResponse>("/api/assumptions"),

  saveAssumptions: (values: Assumptions) =>
    request<AssumptionsResponse>("/api/assumptions", { method: "PUT", body: JSON.stringify(values) }),

  resetAssumptions: () => request<AssumptionsResponse>("/api/assumptions/reset", { method: "POST" }),
};
