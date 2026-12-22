import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ShortlistEntry, Strategy } from "../api/types";
import { makeDeal } from "../test/fixtures";
import { mockApi, renderWithProviders } from "../test/render";
import { inTab, ShortlistPage } from "./ShortlistPage";

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function entry(id: string, address: string, strategy: Strategy | null, profit: number, coc: number): ShortlistEntry {
  return {
    property_id: id,
    note: "",
    strategy,
    created_at: "2026-12-21T00:00:00Z",
    deal: makeDeal({ id, address, metrics: { ...makeDeal().metrics, net_profit: profit, cash_on_cash: coc } }),
    compare: {
      list_price: 150000,
      arv_estimate: 250000,
      repair_estimate: 20000,
      rent_estimate_monthly: 2000,
      flip_rating: "great",
      rental_rating: "ok",
      total_investment: 180000,
      max_offer_70: 155000,
      repair_overrun_buffer: 1.2,
      noi: 15000,
      cash_invested: 60000,
    },
  };
}

const ENTRIES = [
  entry("P021", "1 Flip St", "flip", 90000, 0.05),
  entry("P004", "2 Rent Ave", "rental", 40000, 0.15),
  entry("P024", "3 Old Rd", null, 30000, 0.08),
];

const headers = () => screen.getAllByRole("columnheader").map((h) => h.textContent ?? "");
const rowLabels = () => screen.getAllByRole("rowheader").map((h) => h.firstChild?.textContent);

describe("inTab", () => {
  it("puts each house in its plan's tab, and unplanned houses in both", () => {
    expect(ENTRIES.filter((e) => inTab(e, "flip")).map((e) => e.property_id)).toEqual(["P021", "P024"]);
    expect(ENTRIES.filter((e) => inTab(e, "rental")).map((e) => e.property_id)).toEqual(["P004", "P024"]);
  });
});

describe("ShortlistPage", () => {
  it("shows only flip rows in the Flips tab and only rental rows in the Rentals tab", async () => {
    mockApi(() => ENTRIES);
    renderWithProviders(<ShortlistPage />);

    expect(await screen.findByRole("tab", { name: /Flips\s*2/ })).toHaveAttribute("aria-selected", "true");
    expect(headers().some((h) => h.includes("1 Flip St"))).toBe(true);
    expect(headers().some((h) => h.includes("2 Rent Ave"))).toBe(false);
    expect(rowLabels()).toContain("Net profit");
    expect(rowLabels()).not.toContain("Cash-on-cash");

    await userEvent.click(screen.getByRole("tab", { name: /Rentals\s*2/ }));
    expect(headers().some((h) => h.includes("2 Rent Ave"))).toBe(true);
    expect(headers().some((h) => h.includes("1 Flip St"))).toBe(false);
    expect(rowLabels()).toContain("Cash-on-cash");
    expect(rowLabels()).not.toContain("Net profit");
  });

  it("highlights the best value in a row", async () => {
    mockApi(() => ENTRIES);
    renderWithProviders(<ShortlistPage />);
    const row = (await screen.findByRole("rowheader", { name: /^Net profit/ })).closest("tr")!;
    const cells = within(row).getAllByRole("cell");
    expect(cells[0]).toHaveAttribute("data-best"); // $90,000 beats the unplanned house's $30,000
    expect(cells[0]).toHaveTextContent("Best");
    expect(cells[1]).not.toHaveAttribute("data-best");
    expect(screen.getByText("Best so far").parentElement).toHaveTextContent("1 Flip St with $90,000 profit");
  });

  it("files an unplanned house, or moves a planned one, with a single link", async () => {
    const calls = mockApi((_url, init) => (init?.method === "PATCH" ? ENTRIES[0] : ENTRIES));
    renderWithProviders(<ShortlistPage />);
    expect(await screen.findByText(/1 saved house has no plan yet/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Keep as a flip" }));
    await waitFor(() => {
      const patch = calls.find((c) => c.init?.method === "PATCH");
      expect(patch?.url.pathname).toBe("/api/shortlist/P024");
      expect(JSON.parse(String(patch?.init?.body))).toEqual({ strategy: "flip" });
    });

    await userEvent.click(screen.getByRole("button", { name: "Move to rentals" }));
    await waitFor(() => {
      const patches = calls.filter((c) => c.init?.method === "PATCH");
      expect(patches.at(-1)?.url.pathname).toBe("/api/shortlist/P021");
      expect(JSON.parse(String(patches.at(-1)?.init?.body))).toEqual({ strategy: "rental" });
    });
  });

  it("asks before removing a house, and only deletes after Remove is pressed", async () => {
    const withNote = ENTRIES.map((e, i) => (i === 0 ? { ...e, note: "Call agent Monday" } : e));
    const calls = mockApi((_url, init) => (init?.method === "DELETE" ? null : withNote));
    renderWithProviders(<ShortlistPage />);
    const deletes = () => calls.filter((c) => c.init?.method === "DELETE");

    // The x opens a popup; Cancel deletes nothing.
    await userEvent.click(await screen.findByRole("button", { name: "Remove 1 Flip St" }));
    let dialog = screen.getByRole("alertdialog", { name: "Remove 1 Flip St from your shortlist?" });
    expect(dialog).toHaveTextContent("It's saved as a flip.");
    expect(dialog).toHaveTextContent("Your note will be deleted too: “Call agent Monday”");
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus(); // Enter by accident is safe
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    // Escape cancels too.
    await userEvent.click(screen.getByRole("button", { name: "Remove 1 Flip St" }));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(deletes()).toHaveLength(0);

    // Only the red Remove button deletes.
    await userEvent.click(screen.getByRole("button", { name: "Remove 1 Flip St" }));
    dialog = screen.getByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(deletes().map((c) => c.url.pathname)).toEqual(["/api/shortlist/P021"]));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("shows one card per house on phones, still marking the best value", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("max-width"), addEventListener() {}, removeEventListener() {} }));
    mockApi(() => ENTRIES);
    renderWithProviders(<ShortlistPage />);
    const cards = await screen.findAllByRole("listitem");
    expect(cards).toHaveLength(2);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(within(cards[0]).getByText("1 Flip St")).toBeInTheDocument();
    expect(within(cards[0]).getByText("$90,000").parentElement).toHaveTextContent("Best");
    expect(within(cards[1]).getByRole("button", { name: "Keep as a flip" })).toBeInTheDocument();
  });

  it("opens on the tab for the strategy Maya was browsing", async () => {
    localStorage.setItem("dealdesk.strategy", "rental");
    mockApi(() => ENTRIES);
    renderWithProviders(<ShortlistPage />);
    expect(await screen.findByRole("tab", { name: /Rentals/ })).toHaveAttribute("aria-selected", "true");
  });

  it("explains how saving works when empty", async () => {
    mockApi(() => []);
    renderWithProviders(<ShortlistPage />);
    expect(await screen.findByText(/saved for the plan you're viewing/)).toBeInTheDocument();
  });
});
