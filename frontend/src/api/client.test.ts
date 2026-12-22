import { mockApi } from "../test/render";
import { api, ApiError, toQuery } from "./client";

afterEach(() => vi.unstubAllGlobals());

describe("toQuery", () => {
  it("drops empty values and keeps the rest", () => {
    expect(toQuery({ strategy: "flip", city: "", max_price: 150000, hide_pending: false, q: undefined })).toBe(
      "?strategy=flip&max_price=150000",
    );
    expect(toQuery({})).toBe("");
  });

  it("keeps zero, which is a real what-if value", () => {
    expect(toQuery({ repair_adj: 0.2, arv_adj: 0 })).toBe("?repair_adj=0.2&arv_adj=0");
  });
});

describe("api client", () => {
  it("sends filters as query parameters", async () => {
    const calls = mockApi(() => ({ deals: [] }));
    await api.listDeals("rental", { city: "Dallas", min_beds: 3 });
    expect(calls[0].url.pathname).toBe("/api/deals");
    expect(calls[0].url.searchParams.get("strategy")).toBe("rental");
    expect(calls[0].url.searchParams.get("city")).toBe("Dallas");
    expect(calls[0].url.searchParams.get("min_beds")).toBe("3");
  });

  it("surfaces the server's error message", async () => {
    mockApi(() => new Response(JSON.stringify({ detail: "Property NOPE not found" }), { status: 404 }));
    await expect(api.getDeal("NOPE", { arv_adj: 0, repair_adj: 0, rent_adj: 0 })).rejects.toMatchObject({
      status: 404,
      message: "Property NOPE not found",
    });
  });

  it("joins validation errors", async () => {
    mockApi(() => new Response(JSON.stringify({ detail: [{ msg: "too big" }, { msg: "too small" }] }), { status: 422 }));
    await expect(api.saveOverrides("P1", { sqft: -1 })).rejects.toThrow("too big; too small");
  });

  it("explains network failures in plain words", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const err = await api.getAssumptions().catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.message).toMatch(/can't reach the server/i);
  });

  it("handles 204 No Content", async () => {
    mockApi(() => undefined);
    await expect(api.removeFromShortlist("P021")).resolves.toBeUndefined();
  });
});
