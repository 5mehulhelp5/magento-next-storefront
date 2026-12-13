import { describe, expect, it } from "vitest";

import { toOrderDetail } from "@/lib/customer/account";
import { cancellationOutcome } from "@/lib/customer/cancellation";

// What the order's page says after a cancellation request (#401, spec 05 section 5), from the order
// Magento gives: the mapping of `available_actions` and the reasons, and the outcome for each of the
// shapes Magento's `cancelOrder` leaves an order in.

type Detail = Parameters<typeof toOrderDetail>[0];

function magentoOrder(
  actions: ("CANCEL" | "REORDER")[],
  state: { canceled?: boolean; refunded?: boolean; shipped?: boolean } = {},
): Detail {
  return {
    number: "000000031",
    order_date: "2026-12-01 10:00:00",
    status: "Pending",
    available_actions: actions,
    total: { grand_total: { value: 60, currency: "USD" } },
    shipping_address: null,
    shipments: state.shipped ? [{ number: "1", tracking: [] }] : [],
    credit_memos: state.refunded ? [{ number: "1" }] : [],
    items: [
      {
        id: "1",
        product_name: "E2E Simple",
        product_sku: "E2E-SIMPLE",
        product_url_key: null,
        quantity_ordered: 2,
        quantity_canceled: state.canceled ? 2 : 0,
        selected_options: [],
        prices: null,
        product: null,
      },
    ],
    shipping_method: null,
    payment_methods: [],
  } as unknown as Detail;
}

const REASONS = ["Other"];

describe("the order's cancellation (#401)", () => {
  it("is offered only when Magento offers it and the store has a reason", () => {
    expect(toOrderDetail(magentoOrder(["REORDER", "CANCEL"]), REASONS)).toMatchObject({
      canCancel: true,
      cancellationReasons: REASONS,
    });
    expect(toOrderDetail(magentoOrder(["REORDER"]), REASONS)).toMatchObject({
      canCancel: false,
      cancellationReasons: [],
    });
    expect(toOrderDetail(magentoOrder(["CANCEL"]), [])).toMatchObject({ canCancel: false });
  });

  it("is done once Magento canceled the items of an unpaid order", () => {
    expect(
      cancellationOutcome(toOrderDetail(magentoOrder(["REORDER"], { canceled: true }), REASONS)),
    ).toBe("done");
  });

  it("is done once Magento refunded a paid order instead (a credit memo, nothing canceled)", () => {
    expect(
      cancellationOutcome(toOrderDetail(magentoOrder(["REORDER"], { refunded: true }), REASONS)),
    ).toBe("done");
  });

  it("is unknown while Magento still offers it, or the order is open or shipped", () => {
    expect(cancellationOutcome(toOrderDetail(magentoOrder(["REORDER", "CANCEL"]), REASONS))).toBe(
      "unknown",
    );
    expect(cancellationOutcome(toOrderDetail(magentoOrder(["REORDER"]), REASONS))).toBe("unknown");
    expect(
      cancellationOutcome(toOrderDetail(magentoOrder(["REORDER"], { shipped: true }), REASONS)),
    ).toBe("unknown");
    // Canceled items while Magento still offers the action: not settled, as Magento says.
    expect(
      cancellationOutcome(toOrderDetail(magentoOrder(["CANCEL"], { canceled: true }), REASONS)),
    ).toBe("unknown");
  });
});
