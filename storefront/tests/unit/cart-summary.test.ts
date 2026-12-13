import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  MagentoGraphQLError,
  MagentoUnauthenticated,
  MagentoUnavailable,
} from "@/lib/magento/magento";
import { storeFromCode } from "@/lib/store/request";

const readCartCookie = vi.hoisted(() => vi.fn());
const readSession = vi.hoisted(() => vi.fn());
const fetchCartQuantity = vi.hoisted(() => vi.fn());
vi.mock("@/lib/session/cookies", () => ({ readCartCookie, readSession }));
vi.mock("@/lib/cart/operations", () => ({ fetchCartQuantity }));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  cache: <T>(fn: T) => fn,
}));

const { cartSummary } = await import("@/lib/cart/summary");

const store = storeFromCode("default");
const guestCart = { cartId: "masked", owner: "guest", store: "default", writtenAt: 0 };

beforeEach(() => {
  readCartCookie.mockReset();
  readSession.mockReset().mockResolvedValue(null);
  fetchCartQuantity.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("cartSummary", () => {
  it("is empty without a cart cookie, and Magento is not called", async () => {
    readCartCookie.mockResolvedValue(null);
    await expect(cartSummary(store)).resolves.toEqual({ itemCount: 0, lineCount: 0 });
    expect(fetchCartQuantity).not.toHaveBeenCalled();
  });

  it("is Magento's quantity of the cookie's cart, read as a guest", async () => {
    readCartCookie.mockResolvedValue(guestCart);
    fetchCartQuantity.mockResolvedValue({ quantity: 4, lines: 2 });
    await expect(cartSummary(store)).resolves.toEqual({ itemCount: 4, lineCount: 2, cart: true });
    expect(fetchCartQuantity).toHaveBeenCalledWith({ store }, "masked");
  });

  it("says a cart exists when the cookie's cart is empty (D-181)", async () => {
    readCartCookie.mockResolvedValue(guestCart);
    fetchCartQuantity.mockResolvedValue({ quantity: 0, lines: 0 });
    await expect(cartSummary(store)).resolves.toEqual({ itemCount: 0, lineCount: 0, cart: true });
  });

  it("reads a customer's cart with the session's token", async () => {
    readCartCookie.mockResolvedValue({ ...guestCart, owner: "customer" });
    readSession.mockResolvedValue({ token: "t", expiresAt: 1, customerId: 7 });
    fetchCartQuantity.mockResolvedValue({ quantity: 1, lines: 1 });
    await expect(cartSummary(store)).resolves.toEqual({ itemCount: 1, lineCount: 1, cart: true });
    expect(fetchCartQuantity).toHaveBeenCalledWith({ store, token: "t" }, "masked");
  });

  it("is stale for a customer's cart without a session, without calling Magento", async () => {
    readCartCookie.mockResolvedValue({ ...guestCart, owner: "customer" });
    await expect(cartSummary(store)).resolves.toEqual({ itemCount: 0, lineCount: 0, stale: true });
    expect(fetchCartQuantity).not.toHaveBeenCalled();
  });

  it("is stale when Magento no longer has the cart", async () => {
    readCartCookie.mockResolvedValue(guestCart);
    fetchCartQuantity.mockRejectedValue(
      new MagentoGraphQLError("no cart", { operation: "CartQuantity" }, [
        { message: "Could not find a cart", category: "graphql-no-such-entity" },
      ]),
    );
    await expect(cartSummary(store)).resolves.toEqual({ itemCount: 0, lineCount: 0, stale: true });
  });

  it("is stale when Magento refuses the session's token, so the provider's repair ends the session (P5-3)", async () => {
    readCartCookie.mockResolvedValue({ ...guestCart, owner: "customer" });
    readSession.mockResolvedValue({ token: "t", expiresAt: 1, customerId: 7 });
    fetchCartQuantity.mockRejectedValue(
      new MagentoUnauthenticated("Magento answered 401", {
        operation: "CartQuantity",
        status: 401,
      }),
    );
    await expect(cartSummary(store)).resolves.toEqual({ itemCount: 0, lineCount: 0, stale: true });
    expect(console.error).not.toHaveBeenCalled();
  });

  it("resolves to empty, not stale, when Magento cannot be reached", async () => {
    readCartCookie.mockResolvedValue(guestCart);
    fetchCartQuantity.mockRejectedValue(
      new MagentoUnavailable("down", { operation: "CartQuantity" }),
    );
    await expect(cartSummary(store)).resolves.toEqual({ itemCount: 0, lineCount: 0, failed: true });
    expect(console.error).toHaveBeenCalled();
  });

  it("resolves to empty, never throws, when the cookie cannot be read", async () => {
    readCartCookie.mockRejectedValue(new Error("boom"));
    await expect(cartSummary(store)).resolves.toEqual({ itemCount: 0, lineCount: 0, failed: true });
    expect(console.error).toHaveBeenCalled();
  });
});
