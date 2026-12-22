import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { DealDetail, Scenario } from "../api/types";
import { mockApi, renderWithProviders } from "../test/render";
import { describeChange, formatField, OverridesForm, SLIDERS, WhatIfPanel } from "./DealDetailParts";

const BASE = { repair_estimate: 27000, arv_estimate: 360000, rent_estimate_monthly: 3840 };
const ZERO: Scenario = { arv_adj: 0, repair_adj: 0, rent_adj: 0 };

describe("describeChange", () => {
  it("says in words what a slider position means, and whether it hurts", () => {
    expect(describeChange(0, "up")).toEqual({ text: "Same as the estimate", tone: "same" });
    expect(describeChange(0.2, "up")).toEqual({ text: "20% more than estimated", tone: "worse" }); // repairs up: worse
    expect(describeChange(-0.1, "up")).toEqual({ text: "10% less than estimated", tone: "better" }); // repairs down: better
    expect(describeChange(-0.3, "down")).toEqual({ text: "30% less than estimated", tone: "worse" }); // rent down: worse
  });
});

describe("SLIDERS", () => {
  it("never lets a dollar amount reach zero or below", () => {
    for (const s of SLIDERS) expect(1 + s.min).toBeGreaterThan(0);
  });
});

describe("WhatIfPanel", () => {
  it("shows the dollar amount each slider leads to, not just a percentage", () => {
    const onChange = vi.fn();
    const { rerender } = render(<WhatIfPanel scenario={ZERO} onChange={onChange} base={BASE} />);
    expect(screen.getByText("$27,000")).toBeInTheDocument();
    expect(screen.getAllByText("Same as the estimate")).toHaveLength(3);

    fireEvent.change(screen.getByRole("slider", { name: "Repairs change" }), { target: { value: "20" } });
    expect(onChange).toHaveBeenCalledWith({ ...ZERO, repair_adj: 0.2 });

    rerender(<WhatIfPanel scenario={{ ...ZERO, repair_adj: 0.2, rent_adj: -0.1 }} onChange={onChange} base={BASE} />);
    expect(screen.getByText("$32,400")).toBeInTheDocument(); // 27,000 × 1.2
    expect(screen.getByText("20% more than estimated")).toHaveClass("text-rose-700");
    expect(screen.getByText("$3,456")).toBeInTheDocument(); // 3,840 × 0.9
    expect(screen.getByText("10% less than estimated")).toHaveClass("text-rose-700");
    expect(screen.getByRole("button", { name: "Reset" })).toBeInTheDocument();
  });
});

describe("formatField", () => {
  it("formats listing values for the Your numbers table", () => {
    expect(formatField("arv_estimate", 360000)).toBe("$360,000");
    expect(formatField("rent_estimate_monthly", 3840)).toBe("$3,840/mo");
    expect(formatField("sqft", 3113)).toBe("3,113");
    expect(formatField("beds", null)).toBe("missing");
  });
});

describe("OverridesForm", () => {
  it("asks before 'Use listing values' deletes Maya's own numbers", async () => {
    const d = {
      property: { id: "P021", arv_estimate: 360000, repair_estimate: 27000, rent_estimate_monthly: 3840, sqft: 3113, beds: 5, baths: 2 },
      overrides: { repair_estimate: 40000 },
    } as unknown as DealDetail;
    const calls = mockApi(() => d);
    renderWithProviders(<OverridesForm detail={d} />);
    const patches = () => calls.filter((c) => c.init?.method === "PATCH");

    await userEvent.click(screen.getByRole("button", { name: "Use listing values" }));
    const dialog = screen.getByRole("alertdialog", { name: "Go back to the listing's numbers?" });
    expect(within(dialog).getByText("Repairs").parentElement).toHaveTextContent("$40,000 → $27,000");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(patches()).toHaveLength(0);

    await userEvent.click(screen.getByRole("button", { name: "Use listing values" }));
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Use listing values" }));
    await waitFor(() => expect(patches()).toHaveLength(1));
    expect(JSON.parse(String(patches()[0].init?.body))).toEqual({
      arv_estimate: null, repair_estimate: null, rent_estimate_monthly: null, sqft: null, beds: null, baths: null,
    });
  });
});
