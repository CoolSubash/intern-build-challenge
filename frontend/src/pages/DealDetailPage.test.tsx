import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { DealDetail } from "../api/types";
import { mockApi, renderWithProviders } from "../test/render";
import { SummaryBox } from "./DealDetailPage";

/** Only the parts of a deal the summary box reads. */
function detail(shortlist: DealDetail["shortlist"]): DealDetail {
  return {
    property: { id: "P021", address: "754 Mesquite Dr" },
    flip: { result: { net_profit: 97380, roi: 0.416, total_investment: 233820 } },
    rental: { result: { cash_on_cash: 0.185, monthly_cash_flow: 1246, cash_invested: 62790 } },
    flip_rating: "great",
    rental_rating: "great",
    shortlist,
  } as unknown as DealDetail;
}

const SAVED = { note: "Call agent Monday", strategy: "flip" as const, created_at: "" };

describe("SummaryBox", () => {
  it("saves in one tap with no popup", async () => {
    const calls = mockApi(() => ({ property_id: "P021" }));
    renderWithProviders(<SummaryBox d={detail(null)} strategy="flip" onStrategy={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: "☆ Save as a flip" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await waitFor(() => expect(calls.find((c) => c.init?.method === "POST")).toBeDefined());
  });

  it("asks before the filled star removes the house, and Cancel keeps it", async () => {
    const calls = mockApi(() => null);
    renderWithProviders(<SummaryBox d={detail(SAVED)} strategy="flip" onStrategy={() => {}} />);

    await userEvent.click(screen.getByRole("button", { name: "Remove from shortlist" })); // the ★
    const dialog = screen.getByRole("alertdialog", { name: "Remove 754 Mesquite Dr from your shortlist?" });
    expect(dialog).toHaveTextContent("It's saved as a flip.");
    expect(dialog).toHaveTextContent("Your note will be deleted too: “Call agent Monday”");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(calls.some((c) => c.init?.method === "DELETE")).toBe(false);
  });

  it("the Remove link asks the same way, and only Remove deletes", async () => {
    const calls = mockApi(() => null);
    renderWithProviders(<SummaryBox d={detail(SAVED)} strategy="flip" onStrategy={() => {}} />);

    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(calls.find((c) => c.init?.method === "DELETE")?.url.pathname).toBe("/api/shortlist/P021"));
  });
});
