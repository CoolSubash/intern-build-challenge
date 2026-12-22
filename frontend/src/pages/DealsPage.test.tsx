import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { makeDeal, makeDealList } from "../test/fixtures";
import { mockApi, renderWithProviders } from "../test/render";
import { DealsPage, PAGE_SIZE } from "./DealsPage";

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("DealsPage", () => {
  it("puts the top 3 first and the rest below", async () => {
    mockApi(() => makeDealList());
    renderWithProviders(<DealsPage />);

    const top = (await screen.findByRole("heading", { name: "Look at these first" })).closest("section")!;
    expect(within(top).getByText("100 Test St")).toBeInTheDocument();
    expect(within(top).getByText("200 Second Ave")).toBeInTheDocument();
    expect(within(top).getByText("400 Fourth Ln")).toBeInTheDocument();
    expect(within(top).queryByText("300 Pending Rd")).not.toBeInTheDocument();

    const all = screen.getByRole("heading", { name: /All listings/ }).closest("section")!;
    expect(within(all).getByText("300 Pending Rd")).toBeInTheDocument();
    // A losing deal's data warning is visible on its card, not hidden behind a click.
    expect(within(all).getByText(/3 baths for 2 beds/)).toBeInTheDocument();
  });

  it("switches strategy and remembers it", async () => {
    const calls = mockApi(() => makeDealList());
    renderWithProviders(<DealsPage />);
    await screen.findByText("Look at these first");

    await userEvent.click(screen.getByRole("radio", { name: /Rental/ }));
    await waitFor(() => expect(calls.at(-1)!.url.searchParams.get("strategy")).toBe("rental"));
    expect(localStorage.getItem("dealdesk.strategy")).toBe("rental");
  });

  it("sends filters to the API", async () => {
    const calls = mockApi(() => makeDealList());
    renderWithProviders(<DealsPage />);
    await screen.findByText("Look at these first");

    await userEvent.selectOptions(screen.getByLabelText("City"), "Dallas");
    await userEvent.click(screen.getByLabelText("Hide pending"));
    await waitFor(() => {
      const last = calls.at(-1)!.url.searchParams;
      expect(last.get("city")).toBe("Dallas");
      expect(last.get("hide_pending")).toBe("true");
    });
    expect(screen.getByRole("button", { name: "Clear 2 filters" })).toBeInTheDocument();
  });

  it("saves a deal to the shortlist", async () => {
    const calls = mockApi((_url, init) => (init?.method === "POST" ? { property_id: "P021" } : makeDealList()));
    renderWithProviders(<DealsPage />);
    const top = (await screen.findByRole("heading", { name: "Look at these first" })).closest("section")!;

    await userEvent.click(within(top).getAllByRole("button", { name: "Add to shortlist" })[0]);
    await waitFor(() => {
      const post = calls.find((c) => c.init?.method === "POST");
      expect(post?.url.pathname).toBe("/api/shortlist");
      // The bookmark records the plan Maya was looking at when she saved it.
      expect(JSON.parse(String(post?.init?.body))).toEqual({ property_id: "P021", strategy: "flip", note: "" });
    });
  });

  it("asks before the star removes a saved deal", async () => {
    const list = makeDealList();
    const saved = { ...list.deals[0], shortlisted: true, shortlist_strategy: "flip" as const };
    list.deals[0] = saved;
    list.top_deals = list.top_deals.map((d) => (d.id === saved.id ? saved : d));
    const calls = mockApi((_url, init) => (init?.method === "DELETE" ? null : list));
    renderWithProviders(<DealsPage />);
    const top = (await screen.findByRole("heading", { name: "Look at these first" })).closest("section")!;

    await userEvent.click(within(top).getByRole("button", { name: "Remove from shortlist" }));
    const dialog = screen.getByRole("alertdialog", { name: `Remove ${saved.address} from your shortlist?` });
    expect(dialog).toHaveTextContent("It's saved as a flip.");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(calls.some((c) => c.init?.method === "DELETE")).toBe(false);

    await userEvent.click(within(top).getByRole("button", { name: "Remove from shortlist" }));
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(calls.find((c) => c.init?.method === "DELETE")?.url.pathname).toBe(`/api/shortlist/${saved.id}`));
  });

    it("saves as a rental when viewing rentals", async () => {
    const calls = mockApi((_url, init) => (init?.method === "POST" ? { property_id: "P021" } : makeDealList()));
    renderWithProviders(<DealsPage />);
    await screen.findByText("Look at these first");
    await userEvent.click(screen.getByRole("radio", { name: /Rental/ }));
    const top = screen.getByRole("heading", { name: "Look at these first" }).closest("section")!;
    await userEvent.click(within(top).getAllByRole("button", { name: "Add to shortlist" })[0]);
    await waitFor(() => {
      const post = calls.find((c) => c.init?.method === "POST");
      expect(JSON.parse(String(post?.init?.body)).strategy).toBe("rental");
    });
  });

  it("loads the next page with the cursor from the previous one", async () => {
    const page1 = { ...makeDealList(), count: 7, next_cursor: "CURSOR-1" };
    const page2 = {
      ...makeDealList(),
      count: 7,
      deals: [makeDeal({ id: "P030", rank: 6, address: "600 Page Two Rd" }), makeDeal({ id: "P031", rank: 7, address: "700 Last St" })],
      next_cursor: null,
    };
    const calls = mockApi((url) => (url.searchParams.get("cursor") === "CURSOR-1" ? page2 : page1));
    renderWithProviders(<DealsPage />);

    expect(await screen.findByText("Showing 5 of 7 ranked listings")).toBeInTheDocument();
    expect(calls[0].url.searchParams.get("limit")).toBe(String(PAGE_SIZE));
    expect(calls[0].url.searchParams.has("cursor")).toBe(false);

    await userEvent.click(screen.getByRole("button", { name: "Load 2 more" }));
    expect(await screen.findByText("600 Page Two Rd")).toBeInTheDocument();
    expect(screen.getByText("700 Last St")).toBeInTheDocument();
    expect(calls.at(-1)!.url.searchParams.get("cursor")).toBe("CURSOR-1");
    expect(screen.getByText("Showing 7 of 7 ranked listings")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Load .* more/ })).not.toBeInTheDocument();
  });

  it("shows a retryable error when the API is down", async () => {
    mockApi(() => new Response(JSON.stringify({ detail: "Database unavailable" }), { status: 500 }));
    renderWithProviders(<DealsPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Database unavailable");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
