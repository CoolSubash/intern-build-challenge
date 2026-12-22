import { screen } from "@testing-library/react";
import { makeDeal } from "../test/fixtures";
import { renderWithProviders } from "../test/render";
import { cardReasons, DealCard, headlineMetric, PickCard, savedLabel } from "./DealCard";

describe("headlineMetric", () => {
  it("shows profit for flips and cash-on-cash for rentals", () => {
    const deal = makeDeal();
    expect(headlineMetric(deal, "flip")).toEqual({ label: "Net profit", value: "$97,380", positive: true });
    expect(headlineMetric(deal, "rental")).toEqual({ label: "Cash-on-cash", value: "18.5%", positive: true });
  });

  it("handles missing numbers", () => {
    const deal = makeDeal({ metrics: { ...makeDeal().metrics, net_profit: null } });
    expect(headlineMetric(deal, "flip").positive).toBeNull();
  });
});

describe("cardReasons", () => {
  const good = (text: string) => ({ kind: "good" as const, text });
  it("shows the top reasons and never cuts a warning", () => {
    const deal = {
      reasons: [good("a"), good("b"), good("c")],
      notes: [
        { kind: "info" as const, text: "listed 74 days" },
        { kind: "warn" as const, text: "data looks wrong" },
        { kind: "warn" as const, text: "pending" },
      ],
    };
    expect(cardReasons(deal, 2).map((r) => r.text)).toEqual(["a", "b", "data looks wrong", "pending", "listed 74 days"]);
  });

  it("works with no notes", () => {
    expect(cardReasons({ reasons: [good("a")], notes: [] }, 2)).toEqual([good("a")]);
  });
});

describe("PickCard", () => {
  it("shows the pick number, rating, headline number and links to the deal", () => {
    renderWithProviders(<PickCard deal={makeDeal({ status: "Pending" })} strategy="flip" position={1} />);
    expect(screen.getByText("#1 pick")).toBeInTheDocument();
    expect(screen.getByText("Great deal")).toBeInTheDocument();
    expect(screen.getByText("$97,380")).toBeInTheDocument();
    expect(screen.getByText("Pending")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View deal" })).toHaveAttribute("href", "/deals/P021");
    // The picture repeats the "View deal" link, so it is hidden from screen readers.
    expect(screen.queryByRole("img", { name: /Illustration/ })).not.toBeInTheDocument();
  });
});

describe("DealCard", () => {
  it("shows rank, facts, the metric for the strategy and the saved plan", () => {
    const deal = makeDeal({ rank: 7, shortlisted: true, shortlist_strategy: "rental" });
    renderWithProviders(<DealCard deal={deal} strategy="rental" />);
    expect(screen.getByText("#7")).toBeInTheDocument();
    expect(screen.getByText("3 bd")).toBeInTheDocument();
    expect(screen.getByText("Cash-on-cash")).toBeInTheDocument();
    expect(screen.getByText("18.5%")).toBeInTheDocument();
    expect(screen.getByText("Saved · Rental")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove from shortlist" })).toHaveAttribute("aria-pressed", "true");
  });
});

describe("savedLabel", () => {
  it("says which plan a bookmark is for", () => {
    expect(savedLabel({ shortlisted: false, shortlist_strategy: null })).toBe("Save");
    expect(savedLabel({ shortlisted: true, shortlist_strategy: "flip" })).toBe("Saved · Flip");
    expect(savedLabel({ shortlisted: true, shortlist_strategy: "rental" })).toBe("Saved · Rental");
    expect(savedLabel({ shortlisted: true, shortlist_strategy: null })).toBe("Saved");
  });
});
