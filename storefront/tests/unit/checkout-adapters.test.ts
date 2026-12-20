import { readdirSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { callbackPrefixes, checkoutCspHosts } from "@/lib/checkout/adapters";
import { PAYMENT_MANIFESTS, SHIPPING_MANIFESTS } from "@/lib/checkout/manifests";
import { OFFLINE_RESULT } from "@/lib/checkout/payment/offline/adapter";
import { PAYMENT_ADAPTERS, paymentAdapterFor } from "@/lib/checkout/payment/registry";
import type { RegisteredPaymentAdapter } from "@/lib/checkout/payment/registry";
import type { PaymentAdapterManifest } from "@/lib/checkout/payment/types";
import {
  rateTimeoutMs,
  SHIPPING_ADAPTERS,
  shippingAdapterFor,
} from "@/lib/checkout/shipping/registry";
import type { ShippingAdapter, ShippingAdapterManifest } from "@/lib/checkout/shipping/types";

// The adapter registries of spec 06, sections 4.1 and 5.1 (P6-15): the built-in adapters are
// registered, every adapter folder is, a code belongs to one adapter, and the offline result maps to
// Magento's payment input through its strict schema.

const CHECKOUT = path.resolve(import.meta.dirname, "../../lib/checkout");

function adapterFolders(kind: "payment" | "shipping"): string[] {
  return readdirSync(path.join(CHECKOUT, kind), { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
}

describe("the registries", () => {
  it("register every adapter folder, by its id", () => {
    expect(PAYMENT_ADAPTERS.map((a) => a.manifest.id).sort()).toEqual(adapterFolders("payment"));
    expect(SHIPPING_ADAPTERS.map((a) => a.manifest.id).sort()).toEqual(adapterFolders("shipping"));
  });

  it("list the same manifests as the manifests-only list build-time readers import", () => {
    expect(PAYMENT_ADAPTERS.map((a) => a.manifest)).toEqual(PAYMENT_MANIFESTS);
    expect(SHIPPING_ADAPTERS.map((a) => a.manifest)).toEqual(SHIPPING_MANIFESTS);
  });

  it("give each payment method and carrier code to one adapter", () => {
    const methods = PAYMENT_ADAPTERS.flatMap((a) => a.manifest.methodCodes);
    const carriers = SHIPPING_ADAPTERS.flatMap((a) => a.manifest.carrierCodes);
    expect(new Set(methods).size).toBe(methods.length);
    expect(new Set(carriers).size).toBe(carriers.length);
  });

  it("route Magento's offline methods to the offline adapter and hide unknown codes", () => {
    for (const code of ["checkmo", "banktransfer", "cashondelivery", "purchaseorder", "free"]) {
      expect(paymentAdapterFor(code)?.manifest.id).toBe("offline");
    }
    expect(paymentAdapterFor("psp_card")).toBeNull();
  });

  it("route the built-in carriers, and any unknown carrier, to the built-in adapter", () => {
    for (const code of ["flatrate", "tablerate", "freeshipping", "some_courier"]) {
      expect(shippingAdapterFor(code).manifest.id).toBe("builtin");
    }
  });

  it("declare no callback prefix and no host for the built-in adapters", () => {
    expect(callbackPrefixes()).toEqual([]);
    for (const d of ["script-src", "frame-src", "connect-src", "img-src"] as const) {
      expect(checkoutCspHosts(d)).toEqual([]);
    }
  });
});

describe("the lookups with a second adapter registered", () => {
  const offline = PAYMENT_ADAPTERS[0];
  const psp: RegisteredPaymentAdapter = {
    ...offline,
    manifest: { ...offline.manifest, id: "psp", methodCodes: ["psp_card", "psp_wallet"] },
  };
  const courier: ShippingAdapter = {
    manifest: { id: "courier", carrierCodes: ["courier"], imageHosts: [], webhookPrefixes: [] },
  };

  it("find each payment method's own adapter", () => {
    const adapters = [offline, psp];
    expect(paymentAdapterFor("psp_wallet", adapters)?.manifest.id).toBe("psp");
    expect(paymentAdapterFor("cashondelivery", adapters)?.manifest.id).toBe("offline");
    expect(paymentAdapterFor("other", adapters)).toBeNull();
  });

  it("find a carrier's own adapter, and fall back to the built-in one", () => {
    const adapters = [...SHIPPING_ADAPTERS, courier];
    expect(shippingAdapterFor("courier", adapters)).toBe(courier);
    expect(shippingAdapterFor("flatrate", adapters).manifest.id).toBe("builtin");
    expect(shippingAdapterFor("other", adapters).manifest.id).toBe("builtin");
  });
});

describe("the unions over the manifests", () => {
  const payment: PaymentAdapterManifest[] = [
    {
      id: "a",
      methodCodes: ["a"],
      kind: "pay-first",
      cspHosts: {
        "frame-src": ["https://b.example", "https://a.example"],
        "img-src": ["https://i"],
      },
      callbackPrefixes: ["/psp/notify/", "/psp/return/"],
    },
  ];
  const shipping: ShippingAdapterManifest[] = [
    {
      id: "c",
      carrierCodes: ["c"],
      imageHosts: ["https://i", "https://logo"],
      webhookPrefixes: ["/c/hook/"],
    },
  ];

  it("join the payment and shipping prefixes, sorted and once each", () => {
    expect(callbackPrefixes({ payment, shipping })).toEqual([
      "/c/hook/",
      "/psp/notify/",
      "/psp/return/",
    ]);
  });

  it("add the carriers' image hosts to img-src only", () => {
    expect(checkoutCspHosts("img-src", { payment, shipping })).toEqual([
      "https://i",
      "https://logo",
    ]);
    expect(checkoutCspHosts("frame-src", { payment, shipping })).toEqual([
      "https://a.example",
      "https://b.example",
    ]);
    expect(checkoutCspHosts("connect-src", { payment, shipping })).toEqual([]);
  });
});

describe("the offline adapter's result", () => {
  const offline = paymentAdapterFor("purchaseorder");

  it("maps a method to Magento's payment input", () => {
    expect(offline?.toPaymentInput({ code: "banktransfer" })).toEqual({ code: "banktransfer" });
    expect(
      offline?.toPaymentInput({ code: "purchaseorder", purchaseOrderNumber: " PO-17 " }),
    ).toEqual({ code: "purchaseorder", purchase_order_number: "PO-17" });
  });

  it("takes a PO number of up to 32 characters", () => {
    const longest = "P".repeat(32);
    expect(
      offline?.toPaymentInput({ code: "purchaseorder", purchaseOrderNumber: longest }),
    ).toEqual({ code: "purchaseorder", purchase_order_number: longest });
  });

  it("is strict: no unknown code, no extra field, a PO number only for purchaseorder", () => {
    for (const bad of [
      { code: "psp_card" },
      { code: "banktransfer", purchaseOrderNumber: "PO-1" },
      { code: "checkmo", extra: true },
      { code: "purchaseorder" },
      { code: "purchaseorder", purchaseOrderNumber: "   " },
      { code: "purchaseorder", purchaseOrderNumber: "x".repeat(33) },
    ]) {
      expect(OFFLINE_RESULT.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
      expect(() => offline?.toPaymentInput(bad)).toThrow();
    }
  });
});

describe("the rate calls' timeout (spec 06 section 4.1, P6-6)", () => {
  const adapter = (rateTimeoutMs?: number): ShippingAdapter => ({
    manifest: { id: "x", carrierCodes: ["x"], imageHosts: [], webhookPrefixes: [] },
    ...(rateTimeoutMs !== undefined && { rateTimeoutMs }),
  });

  it("is none of its own while no adapter asks: the built-in carriers price at once", () => {
    expect(rateTimeoutMs()).toBeUndefined();
    expect(rateTimeoutMs([adapter()])).toBeUndefined();
  });

  it("is the longest an adapter asks for, within the route's 60 s", () => {
    expect(rateTimeoutMs([adapter(20_000), adapter(), adapter(30_000)])).toBe(30_000);
    expect(rateTimeoutMs([adapter(90_000)])).toBe(55_000);
  });
});
