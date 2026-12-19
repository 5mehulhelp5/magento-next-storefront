import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { orderDate, toOrderSummary } = await import("@/lib/customer/account");
const { addressLines } = await import("@/components/account/address-text");

// The account pages' mapping of Magento's answers (P5-4, D-132): dates, the status badge's tone
// from facts in the answer, and addresses written in their country's order. Amounts are passed
// through as Magento gives them (spec 00 rule 17).

type Summary = Parameters<typeof toOrderSummary>[0];

function order(overrides: Partial<Summary> = {}): Summary {
  return {
    number: "000000031",
    order_date: "12/11/2026 10:00:00",
    status: "Complete",
    available_actions: ["REORDER"],
    total: { grand_total: { value: 60, currency: "USD" } },
    shipping_address: { firstname: "Anna", lastname: "Berg" },
    shipments: [],
    credit_memos: [],
    items: [
      {
        id: "1",
        product_name: "E2E Simple",
        quantity_ordered: 1,
        quantity_canceled: 0,
        product: { sku: "E2E-SIMPLE", thumbnail: null },
      },
    ],
    ...overrides,
  } as Summary;
}

describe("orderDate", () => {
  it.each([
    ["12/11/2026 10:00:00", "2026-11-12"],
    ["2026-11-12 10:00:00", "2026-11-12"],
    ["[12 Nov 2026]", "[12 Nov 2026]"],
  ])("%j is %j", (value, expected) => {
    expect(orderDate(value)).toBe(expected);
  });
});

describe("toOrderSummary", () => {
  it("passes Magento's total and status through, with a box per item", () => {
    const summary = toOrderSummary(order());
    expect(summary).toMatchObject({
      number: "000000031",
      date: "2026-11-12",
      status: "Complete",
      tone: "open",
      total: { value: 60, currency: "USD" },
      shipTo: "Anna Berg",
      images: [null],
      canReorder: true,
    });
  });

  it.each([
    ["shipped", { shipments: [{ number: "1", tracking: [{ title: "Post", number: "1Z" }] }] }],
    ["refunded", { credit_memos: [{ number: "1" }] }],
    [
      "canceled",
      {
        items: [
          {
            id: "1",
            product_name: "E2E Simple",
            quantity_ordered: 2,
            quantity_canceled: 2,
            product: null,
          },
        ],
      },
    ],
  ] as [string, unknown][])("reads %s from the answer", (tone, overrides) => {
    expect(toOrderSummary(order(overrides as Partial<Summary>)).tone).toBe(tone);
  });

  it("takes the first shipment's tracking number", () => {
    const summary = toOrderSummary(
      order({ shipments: [{ number: "1", tracking: [{ title: "Post", number: "1Z" }] }] }),
    );
    expect(summary.tracking).toEqual({ title: "Post", number: "1Z" });
  });
});

describe("addressLines", () => {
  const base = {
    id: 1,
    uid: "MQ==",
    firstName: "Anna",
    lastName: "Berg",
    company: null,
    street: ["24 Harbour Street"],
    telephone: null,
    defaultShipping: false,
    defaultBilling: false,
    vatId: null,
  };

  it("writes a US address with its state's code", () => {
    expect(
      addressLines(
        {
          ...base,
          city: "Portland",
          region: { code: "OR", name: "Oregon", id: 49 },
          postcode: "97204",
          countryCode: "US",
        },
        "en-US",
      ),
    ).toEqual(["Anna Berg", "24 Harbour Street", "Portland, OR 97204", "United States"]);
  });

  it("writes a German address postcode first", () => {
    expect(
      addressLines(
        { ...base, city: "Berlin", region: null, postcode: "10969", countryCode: "DE" },
        "en-US",
      ),
    ).toEqual(["Anna Berg", "24 Harbour Street", "10969 Berlin", "Germany"]);
  });
});
