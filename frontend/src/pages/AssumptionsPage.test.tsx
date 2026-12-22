import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Assumptions } from "../api/types";
import { mockApi, renderWithProviders } from "../test/render";
import { AssumptionsPage, fromDisplay, toDisplay } from "./AssumptionsPage";

const DEFAULTS: Assumptions = {
  purchase_closing_pct: 0.02,
  repair_contingency_pct: 0.1,
  flip_holding_months: 6,
  flip_holding_monthly_pct: 0.01,
  flip_selling_pct: 0.08,
  rental_vacancy_pct: 0.08,
  rental_opex_pct: 0.35,
  down_payment_pct: 0.25,
  interest_rate: 0.07,
  loan_years: 30,
  flip_great_profit: 30000,
  flip_great_roi: 0.15,
  flip_ok_profit: 15000,
  flip_ok_roi: 0.08,
  rental_great_coc: 0.1,
  rental_great_cap: 0.08,
  rental_ok_coc: 0.05,
};

afterEach(() => vi.unstubAllGlobals());

describe("percent conversion", () => {
  it("round-trips without float noise", () => {
    expect(toDisplay(0.07, "pct")).toBe("7");
    expect(toDisplay(0.0725, "pct")).toBe("7.25");
    expect(fromDisplay("7.25", "pct")).toBeCloseTo(0.0725);
    expect(fromDisplay("$30,000", "money")).toBe(30000);
    expect(toDisplay(30, "number")).toBe("30");
  });
});

describe("AssumptionsPage", () => {
  it("shows percentages as people write them and saves fractions", async () => {
    const calls = mockApi((_url, init) =>
      init?.method === "PUT"
        ? { values: JSON.parse(String(init.body)), defaults: DEFAULTS }
        : { values: DEFAULTS, defaults: DEFAULTS },
    );
    renderWithProviders(<AssumptionsPage />);

    const rate = await screen.findByLabelText("Interest rate");
    expect(rate).toHaveValue("7");
    await userEvent.clear(rate);
    await userEvent.type(rate, "6.5");
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save and re-score" }));

    await waitFor(() => {
      const put = calls.find((c) => c.init?.method === "PUT");
      expect(put).toBeDefined();
      const body = JSON.parse(String(put!.init!.body));
      expect(body.interest_rate).toBeCloseTo(0.065);
      expect(body.loan_years).toBe(30);
    });
    expect(await screen.findByText(/Saved\. Listings re-scored/)).toBeInTheDocument();
  });

  it("explains what an assumption is, with a worked example", async () => {
    mockApi(() => ({ values: DEFAULTS, defaults: DEFAULTS }));
    renderWithProviders(<AssumptionsPage />);
    expect(await screen.findByText("What is an assumption?")).toBeInTheDocument();
    expect(screen.getByText("$17,010")).toBeInTheDocument();
    expect(screen.queryByText("Unsaved changes")).not.toBeInTheDocument();
  });

  it("asks before resetting, listing exactly what goes back to the default", async () => {
    const mine = { ...DEFAULTS, interest_rate: 0.065, flip_holding_months: 9 };
    const calls = mockApi((url) => (url.pathname.endsWith("/reset") ? { values: DEFAULTS, defaults: DEFAULTS } : { values: mine, defaults: DEFAULTS }));
    renderWithProviders(<AssumptionsPage />);
    const resets = () => calls.filter((c) => c.url.pathname === "/api/assumptions/reset");

    await userEvent.click(await screen.findByRole("button", { name: "Reset to defaults" }));
    const dialog = screen.getByRole("alertdialog", { name: "Reset all assumptions to the defaults?" });
    expect(dialog).toHaveTextContent("These 2 settings go back to the default");
    expect(within(dialog).getByText("Interest rate").parentElement).toHaveTextContent("6.5% → 7%");
    expect(within(dialog).getByText("Months to sell").parentElement).toHaveTextContent("9 → 6");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(resets()).toHaveLength(0);

    await userEvent.click(screen.getByRole("button", { name: "Reset to defaults" }));
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Reset" }));
    await waitFor(() => expect(resets()).toHaveLength(1));
  });

  it("greys out Reset when already on the defaults", async () => {
    mockApi(() => ({ values: DEFAULTS, defaults: DEFAULTS }));
    renderWithProviders(<AssumptionsPage />);
    expect(await screen.findByRole("button", { name: "Reset to defaults" })).toBeDisabled();
  });
});
