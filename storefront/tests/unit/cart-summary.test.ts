import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  MagentoGraphQLError,
  MagentoUnauthenticated,
  MagentoUnavailable,
} from "@/lib/magento/magento";
import { cartKey } from "@/lib/cart/cart-key";
import { storeFromCode } from "@/lib/store/request";

const readCartCookie = vi.hoisted(() => vi.fn());
const readSession = vi.hoisted(() => vi.fn());
const fetchCart = vi.hoisted(() => vi.fn());
vi.mock("@/lib/session/cookies", () => ({ readCartCookie, readSession }));
vi.mock("@/lib/cart/operations", () => ({ fetchCart }));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  cache: <T>(fn: T) => fn,
}));

const { cartSummary } = await import("@/lib/cart/summary");

const store = storeFromCode("default");
const guestCart = { cartId: "masked", owner: "guest", store: "default", writtenAt: 0 };

/** A cart as `fetchCart` answers it, with `lines` lines and `quantity` items. */
function cartOf(quantity: number, lines: number) {
  return {
    quantity,
    lines: Array.from({ length: lines }, (_, index) => ({ uid: `line-${index}` })),
    coupons: [],
    subtotal: null,
    discounts: [],
    total: null,
  };
}

beforeEach(() => {
  // The cart key (#562) is keyed with the session seal's secret.
  vi.stubEnv("SESSION_SEAL_SECRET", "test-secret-for-the-cart-key-0123456789");
  readCartCookie.mockReset();
  readSession.mockReset().mockResolvedValue(null);
  fetchCart.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("cartSummary", () => {
  it("is empty without a cart cookie, and Magento is not called", async () => {
    readCartCookie.mockResolvedValue(null);
    await expect(cartSummary(store)).resolves.toEqual({ itemCount: 0, lineCount: 0 });
    expect(fetchCart).not.toHaveBeenCalled();
  });

  it("is Magento's cart of the cookie, with its counts, read as a guest (#584)", async () => {
    readCartCookie.mockResolvedValue(guestCart);
    fetchCart.mockResolvedValue(cartOf(4, 2));
    await expect(cartSummary(store)).resolves.toEqual({
      itemCount: 4,
      lineCount: 2,
      cart: true,
      contents: cartOf(4, 2),
      cartKey: cartKey("masked"),
    });
    expect(fetchCart).toHaveBeenCalledWith({ store }, "masked");
  });

  it("says a cart exists when the cookie's cart is empty (D-181)", async () => {
    readCartCookie.mockResolvedValue(guestCart);
    fetchCart.mockResolvedValue(cartOf(0, 0));
    await expect(cartSummary(store)).resolves.toEqual({
      itemCount: 0,
      lineCount: 0,
      cart: true,
      contents: cartOf(0, 0),
      cartKey: cartKey("masked"),
    });
  });

  it("reads a customer's cart with the session's token", async () => {
    readCartCookie.mockResolvedValue({ ...guestCart, owner: "customer" });
    readSession.mockResolvedValue({ token: "t", expiresAt: 1, customerId: 7 });
    fetchCart.mockResolvedValue(cartOf(1, 1));
    await expect(cartSummary(store)).resolves.toEqual({
      itemCount: 1,
      lineCount: 1,
      cart: true,
      contents: cartOf(1, 1),
      cartKey: cartKey("masked"),
    });
    expect(fetchCart).toHaveBeenCalledWith({ store, token: "t" }, "masked");
  });

  it("is stale for a customer's cart without a session, without calling Magento", async () => {
    readCartCookie.mockResolvedValue({ ...guestCart, owner: "customer" });
    await expect(cartSummary(store)).resolves.toEqual({ itemCount: 0, lineCount: 0, stale: true });
    expect(fetchCart).not.toHaveBeenCalled();
  });

  it("is stale when Magento answers no cart", async () => {
    readCartCookie.mockResolvedValue(guestCart);
    fetchCart.mockResolvedValue(null);
    await expect(cartSummary(store)).resolves.toEqual({ itemCount: 0, lineCount: 0, stale: true });
  });

  it("is stale when Magento no longer has the cart", async () => {
    readCartCookie.mockResolvedValue(guestCart);
    fetchCart.mockRejectedValue(
      new MagentoGraphQLError("no cart", { operation: "Cart" }, [
        { message: "Could not find a cart", category: "graphql-no-such-entity" },
      ]),
    );
    await expect(cartSummary(store)).resolves.toEqual({ itemCount: 0, lineCount: 0, stale: true });
  });

  it("is stale when Magento refuses the session's token, so the provider's repair ends the session (P5-3)", async () => {
    readCartCookie.mockResolvedValue({ ...guestCart, owner: "customer" });
    readSession.mockResolvedValue({ token: "t", expiresAt: 1, customerId: 7 });
    fetchCart.mockRejectedValue(
      new MagentoUnauthenticated("Magento answered 401", {
        operation: "Cart",
        status: 401,
      }),
    );
    await expect(cartSummary(store)).resolves.toEqual({ itemCount: 0, lineCount: 0, stale: true });
    expect(console.error).not.toHaveBeenCalled();
  });

  it("resolves to empty, not stale, when Magento cannot be reached", async () => {
    readCartCookie.mockResolvedValue(guestCart);
    fetchCart.mockRejectedValue(new MagentoUnavailable("down", { operation: "Cart" }));
    await expect(cartSummary(store)).resolves.toEqual({ itemCount: 0, lineCount: 0, failed: true });
    expect(console.error).toHaveBeenCalled();
  });

  it("resolves to empty, never throws, when the cookie cannot be read", async () => {
    readCartCookie.mockRejectedValue(new Error("boom"));
    await expect(cartSummary(store)).resolves.toEqual({ itemCount: 0, lineCount: 0, failed: true });
    expect(console.error).toHaveBeenCalled();
  });
});
