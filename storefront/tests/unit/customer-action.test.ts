import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { safeNext } from "@/lib/customer/input";
import { sessionFromToken } from "@/lib/customer/token";
import { readCartCookie, readSession, writeCartCookie, writeSession } from "@/lib/session/cookies";

// The customer's Server Actions (P5-2, spec 05 section 3) against a stubbed Magento (fetch), a
// stubbed Redis lock and an in-memory cookie jar: the strict schemas, `next`, the session cookie's
// life, the bot check, the answers that must not tell whether an account exists, and the cart at
// sign-in (P5-3, spec 05 section 4.3).

type Options = Record<string, unknown>;
const sales = vi.hoisted(() => ({ paused: false }));
vi.mock("@/lib/platform/maintenance", () => ({ salesPaused: async () => sales.paused }));
const jar = vi.hoisted(() => new Map<string, { value: string; options?: Options }>());
const checkBotId = vi.hoisted(() => vi.fn());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const entry = jar.get(name);
      return entry?.value ? { name, value: entry.value } : undefined;
    },
    set: (name: string, value: string, options?: Options) => jar.set(name, { value, options }),
  }),
  headers: async () => new Headers({ host: "shop.test:3000", "user-agent": "UA" }),
}));
vi.mock("botid/server", () => ({ checkBotId }));
const withLock = vi.hoisted(() => vi.fn());
const notes = vi.hoisted(() => new Map<string, string>());
vi.mock("@/lib/platform/redis", () => ({
  withLock,
  read: async (key: string) => notes.get(key) ?? null,
  setEx: async (key: string, value: string) => void notes.set(key, value),
  del: async (key: string) => notes.delete(key),
}));
/** The placements the checkout keeps in Redis, by key (`lib/checkout/placement.ts`). */
const placements = vi.hoisted(() => new Map<string, string>());
vi.mock("@/lib/checkout/placement-store", () => ({
  redisPlacementStore: {
    read: async (key: string) => placements.get(key) ?? null,
    write: async (key: string, value: string) => void placements.set(key, value),
    withLock: async () => ({ acquired: false }),
  },
}));
vi.mock("@/lib/store/server", async () => {
  const { ADDRESS_FORM } = await import("./support/address-form");
  return { getAddressForm: async () => ADDRESS_FORM };
});

const {
  cancelOrder,
  changePassword,
  createAddress,
  loadAccountSummary,
  reorder,
  saveProfile,
  register,
  repairSession,
  requestPasswordReset,
  setNewPassword,
  signIn,
  signOut,
  updateAddress,
} = await import("@/lib/customer/action");

const NOW = Date.UTC(2026, 10, 26, 12);
const DAY = 86_400;
const EXP = NOW / 1000 + 30 * DAY;

function jwt(claims: Record<string, unknown>): string {
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "HS256", typ: "JWT" })}.${part(claims)}.signature`;
}
const TOKEN = jwt({ uid: 42, utypid: 3, iat: NOW / 1000, exp: EXP });

type Call = { operation: string; variables: Record<string, unknown>; headers: Headers };
const calls: Call[] = [];
type Answer = (variables: Record<string, unknown>) => Response | object;
let answers: Record<string, Answer>;

const unauthenticated = () =>
  Response.json(
    {
      errors: [
        { message: "sign-in incorrect", extensions: { category: "graphql-authentication" } },
      ],
    },
    { status: 401 },
  );
const inputRefusal = (message: string) => (field: string) => ({
  errors: [{ message, extensions: { category: "graphql-input" } }],
  data: { [field]: null },
});

beforeEach(() => {
  jar.clear();
  calls.length = 0;
  checkBotId.mockReset();
  withLock.mockReset();
  withLock.mockImplementation(async (_key: string, _ttl: number, fn: () => Promise<unknown>) => ({
    acquired: true,
    result: await fn(),
  }));
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  vi.stubEnv("VERCEL_TARGET_ENV", undefined);
  vi.stubEnv("VERCEL_ENV", undefined);
  vi.stubEnv("CI", undefined);
  vi.stubEnv("STOREFRONT_ORIGIN", "http://shop.test:3000");
  vi.stubEnv("STORE_CURRENCY", "USD");
  vi.stubEnv("SESSION_SEAL_SECRET", "s".repeat(40));
  vi.stubEnv("MAGENTO_GRAPHQL_URL", "http://api.shop.test:8180/graphql");
  vi.stubEnv("MAGENTO_ORIGIN", "http://api.shop.test:8180");
  vi.stubEnv("MAGENTO_MEDIA_ORIGIN", "http://api.shop.test:8180");
  vi.stubEnv("ORIGIN_SECRET", "a".repeat(64));
  vi.stubEnv("REDIS_URL", "redis://127.0.0.1:6380");
  answers = {
    GenerateCustomerToken: () => ({ data: { generateCustomerToken: { token: TOKEN } } }),
    RevokeCustomerToken: () => ({ data: { revokeCustomerToken: { result: true } } }),
    CreateCustomer: () => ({
      data: { createCustomerV2: { customer: { email: "a@example.com" } } },
    }),
    RequestPasswordReset: () => ({ data: { requestPasswordResetEmail: true } }),
    ResetPassword: () => ({ data: { resetPassword: true } }),
    CustomerProfile: () => ({
      data: { customer: { firstname: "Anna", lastname: "Berg", email: "a@example.com" } },
    }),
    CustomerCartId: () => ({ data: { customerCart: { id: "customer-cart" } } }),
    MergeCarts: () => ({ data: { mergeCarts: { id: "customer-cart" } } }),
  };
  vi.stubGlobal("fetch", async (_url: URL, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as {
      operationName: string;
      variables: Record<string, unknown>;
    };
    calls.push({
      operation: body.operationName,
      variables: body.variables,
      headers: new Headers(init.headers),
    });
    const answer = answers[body.operationName];
    if (!answer) throw new Error(`unexpected ${body.operationName}`);
    const result = answer(body.variables);
    return result instanceof Response ? result : Response.json(result);
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("safeNext (spec 05 section 3)", () => {
  it.each([
    ["/cart", "/cart"],
    ["/women/clothing?color=4#top", "/women/clothing?color=4#top"],
    [undefined, "/account"],
    ["", "/account"],
    ["cart", "/account"],
    ["//evil.example/", "/account"],
    ["/\\evil.example", "/account"],
    ["https://evil.example/", "/account"],
    ["/ok\nSet-Cookie: x", "/account"],
    ["/a\\b", "/account"],
    // Paths that resolve to another host once their dot segments and escapes are read (#358's review).
    ["/.//evil.example/", "/account"],
    ["/..//evil.example/", "/account"],
    ["/%2e//evil.example/", "/account"],
    ["/%2E%2E//evil.example/", "/account"],
    ["/a/../..//evil.example", "/account"],
    ["/./\\evil.example", "/account"],
    ["/.%2f/evil.example", "/.%2f/evil.example"],
    ["/a/./b/../cart", "/a/cart"],
  ])("%j becomes %j", (value, expected) => {
    expect(safeNext(value)).toBe(expected);
  });
});

describe("sessionFromToken", () => {
  it("reads the token's expiry and customer ID", () => {
    expect(sessionFromToken(TOKEN, NOW)).toEqual({ token: TOKEN, expiresAt: EXP, customerId: 42 });
  });

  it.each([
    ["not a JWT", "abc"],
    ["no exp", jwt({ uid: 42 })],
    ["an expired token", jwt({ uid: 42, exp: NOW / 1000 - 1 })],
    ["no customer", jwt({ uid: 0, exp: EXP })],
  ])("refuses %s", (_name, token) => {
    expect(sessionFromToken(token, NOW)).toBeNull();
  });
});

describe("signIn", () => {
  it("writes the session for exactly the token's life and answers `next`", async () => {
    await expect(
      signIn({ email: "a@example.com", password: "pw", next: "/cart" }),
    ).resolves.toEqual({ ok: true, next: "/cart" });
    expect(jar.get("sf_session")?.options).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 30 * DAY,
    });
    await expect(readSession()).resolves.toEqual({ token: TOKEN, expiresAt: EXP, customerId: 42 });
    expect(calls[0]?.headers.get("user-agent")).toBe("UA");
  });

  it("goes to the account for a `next` that leaves the site", async () => {
    await expect(
      signIn({ email: "a@example.com", password: "pw", next: "//evil.example" }),
    ).resolves.toEqual({ ok: true, next: "/account" });
  });

  it("answers a wrong password without a cookie", async () => {
    answers.GenerateCustomerToken = unauthenticated;
    await expect(signIn({ email: "a@example.com", password: "bad" })).resolves.toEqual({
      ok: false,
      reason: "credentials",
    });
    expect(jar.has("sf_session")).toBe(false);
  });

  it("refuses extra fields and calls nothing", async () => {
    await expect(
      signIn({ email: "a@example.com", password: "pw", customerId: 7 }),
    ).resolves.toEqual({ ok: false, reason: "invalid", fields: [] });
    expect(calls).toEqual([]);
  });

  it("names the fields it refuses, and takes an address the browser takes", async () => {
    await expect(signIn({ email: "not-an-address", password: "" })).resolves.toEqual({
      ok: false,
      reason: "invalid",
      fields: ["email", "password"],
    });
    // `type="email"` accepts an address without a dot in its domain; so does the action, and
    // Magento answers for it.
    await expect(signIn({ email: "anna@shop", password: "pw" })).resolves.toMatchObject({
      ok: true,
    });
    expect(calls[0]?.variables).toMatchObject({ email: "anna@shop" });
  });

  it("refuses a request BotID calls a bot, on Vercel", async () => {
    vi.stubEnv("VERCEL_TARGET_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("REVALIDATE_HMAC_SECRET", "r".repeat(64));
    vi.stubEnv("OPS_TOKEN", "o".repeat(64));
    vi.stubEnv("STOREFRONT_ORIGIN", "https://shop.example");
    checkBotId.mockResolvedValue({ isBot: true });
    const inputs = { email: "a@example.com", password: "pw" };
    await expect(signIn(inputs)).resolves.toMatchObject({ reason: "bot" });
    await expect(
      register({ ...inputs, firstName: "A", lastName: "B", newsletter: false }),
    ).resolves.toMatchObject({ reason: "bot" });
    await expect(requestPasswordReset({ email: "a@example.com" })).resolves.toMatchObject({
      reason: "bot",
    });
    expect(calls).toEqual([]);
  });
});

describe("register", () => {
  const customer = {
    firstName: "Anna",
    lastName: "Berg",
    email: "a@example.com",
    password: "E2e-Pass-1234",
    newsletter: true,
  };

  it("creates the account and signs in", async () => {
    await expect(register(customer)).resolves.toEqual({
      ok: true,
      next: "/account",
      checkEmail: false,
    });
    expect(calls.map((call) => call.operation)).toEqual([
      "CreateCustomer",
      "GenerateCustomerToken",
      "CustomerCartId",
    ]);
    expect(calls[0]?.variables.input).toMatchObject({ is_subscribed: true, firstname: "Anna" });
    expect(jar.has("sf_session")).toBe(true);
  });

  it("goes to `next` when it is on the site", async () => {
    await expect(register({ ...customer, next: "/cart" })).resolves.toMatchObject({
      next: "/cart",
    });
    await expect(register({ ...customer, next: "/.//evil.example" })).resolves.toMatchObject({
      next: "/account",
    });
  });

  it("sends a created account whose sign-in failed to sign-in, which says it was created", async () => {
    answers.GenerateCustomerToken = () => new Response("down", { status: 503 });
    await expect(register(customer)).resolves.toEqual({
      ok: true,
      next: "/sign-in?created=1",
      checkEmail: false,
    });
    expect(jar.has("sf_session")).toBe(false);
  });

  it("answers check-your-email when Magento wants the address confirmed first", async () => {
    answers.GenerateCustomerToken = unauthenticated;
    await expect(register(customer)).resolves.toEqual({ ok: true, next: null, checkEmail: true });
    expect(jar.has("sf_session")).toBe(false);
  });

  it("passes Magento's refusal on", async () => {
    answers.CreateCustomer = () =>
      inputRefusal("A customer with the same email address already exists.")("createCustomerV2");
    await expect(register(customer)).resolves.toEqual({
      ok: false,
      reason: "refused",
      message: "A customer with the same email address already exists.",
    });
  });
});

describe("requestPasswordReset", () => {
  it("answers the same whether or not the account exists", async () => {
    await expect(requestPasswordReset({ email: "a@example.com" })).resolves.toEqual({ ok: true });
    answers.RequestPasswordReset = () =>
      inputRefusal("Cannot reset the customer's password")("requestPasswordResetEmail");
    await expect(requestPasswordReset({ email: "nobody@example.com" })).resolves.toEqual({
      ok: true,
    });
  });
});

describe("setNewPassword", () => {
  const input = { email: "a@example.com", token: "abc123", password: "E2e-New-5678" };

  it("sets the password and signs in with it", async () => {
    await expect(setNewPassword(input)).resolves.toEqual({ ok: true, next: "/account" });
    expect(calls.map((call) => call.operation)).toEqual([
      "ResetPassword",
      "GenerateCustomerToken",
      "CustomerCartId",
    ]);
    expect(calls[1]?.variables).toEqual({ email: "a@example.com", password: "E2e-New-5678" });
    expect(jar.has("sf_session")).toBe(true);
  });

  it("issues another token when the first falls in the second the reset revoked", async () => {
    let carts = 0;
    answers.CustomerCartId = () =>
      ++carts === 1 ? unauthenticated() : { data: { customerCart: { id: "customer-cart" } } };
    await expect(setNewPassword(input)).resolves.toEqual({ ok: true, next: "/account" });
    expect(calls.map((call) => call.operation)).toEqual([
      "ResetPassword",
      "GenerateCustomerToken",
      "CustomerCartId",
      "GenerateCustomerToken",
      "CustomerCartId",
    ]);
  });

  it("sends a set password whose sign-in Magento refuses to sign-in, which says it is set", async () => {
    answers.GenerateCustomerToken = unauthenticated;
    await expect(setNewPassword(input)).resolves.toEqual({
      ok: true,
      next: "/sign-in?password=1",
    });
    answers.GenerateCustomerToken = () => new Response("down", { status: 503 });
    await expect(setNewPassword(input)).resolves.toEqual({
      ok: true,
      next: "/sign-in?password=1",
    });
  });

  it("reads a token Magento will not take as an expired link", async () => {
    answers.ResetPassword = () =>
      inputRefusal("The password token is expired. Reset and try again.")("resetPassword");
    await expect(setNewPassword(input)).resolves.toEqual({ ok: false, reason: "expired" });
  });

  it("passes a password rule on", async () => {
    answers.ResetPassword = () =>
      inputRefusal("Minimum of different classes of characters in password is 3.")("resetPassword");
    await expect(setNewPassword(input)).resolves.toMatchObject({ reason: "refused" });
  });

  it("refuses a token that is not Magento's shape", async () => {
    await expect(setNewPassword({ ...input, token: "../x" })).resolves.toEqual({
      ok: false,
      reason: "invalid",
      fields: ["token"],
    });
  });
});

describe("the cart at sign-in (P5-3, spec 05 section 4.3)", () => {
  const credentials = { email: "a@example.com", password: "pw" };
  const operations = () => calls.map((call) => call.operation);

  async function guestCart(cartId = "guest-cart", store = "default") {
    await writeCartCookie({ cartId, owner: "guest", store });
  }

  it("merges the guest cart once, under the customer's lock, and the cookie names the customer's cart", async () => {
    await guestCart();
    await expect(signIn(credentials)).resolves.toMatchObject({ ok: true });
    expect(withLock).toHaveBeenCalledTimes(1);
    expect(withLock.mock.calls[0]?.slice(0, 2)).toEqual(["cart-merge:42", 30_000]);
    expect(operations()).toEqual(["GenerateCustomerToken", "CustomerCartId", "MergeCarts"]);
    const merge = calls.find((call) => call.operation === "MergeCarts");
    expect(merge?.variables).toEqual({ source: "guest-cart", destination: "customer-cart" });
    expect(merge?.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
    await expect(readCartCookie()).resolves.toMatchObject({
      cartId: "customer-cart",
      owner: "customer",
      store: "default",
    });
  });

  it("does not merge a guest cart whose order is being placed or may have been (D-205)", async () => {
    for (const state of ["placing", "unknown", "placed"] as const) {
      calls.length = 0;
      jar.clear();
      placements.clear();
      placements.set(
        "checkout:placement:default:guest-cart",
        JSON.stringify(
          state === "placed"
            ? { state, at: 1, order: { number: "000000101", token: null } }
            : state === "unknown"
              ? { state, at: 1, since: 1 }
              : { state, at: 1 },
        ),
      );
      await guestCart();
      await expect(signIn(credentials)).resolves.toMatchObject({ ok: true });
      expect(operations()).not.toContain("MergeCarts");
      await expect(readCartCookie()).resolves.toMatchObject({ cartId: "customer-cart" });
    }
    // An attempt still running its checks holds the placement's lock: not merged either.
    calls.length = 0;
    jar.clear();
    placements.clear();
    placements.set("checkout:placement-lock:default:guest-cart", "token");
    await guestCart();
    await signIn(credentials);
    expect(operations()).not.toContain("MergeCarts");
    // A failed placement: the shopper may go on, so the cart is merged.
    calls.length = 0;
    jar.clear();
    placements.clear();
    placements.set(
      "checkout:placement:default:guest-cart",
      JSON.stringify({ state: "failed", at: 1, message: null }),
    );
    await guestCart();
    await signIn(credentials);
    expect(operations()).toContain("MergeCarts");
    placements.clear();
  });

  it("waits while another sign-in of the customer holds the lock, then merges its own guest cart", async () => {
    await guestCart();
    withLock.mockResolvedValueOnce({ acquired: false });
    await expect(signIn(credentials)).resolves.toMatchObject({ ok: true });
    expect(withLock).toHaveBeenCalledTimes(2);
    expect(operations()).toContain("MergeCarts");
    await expect(readCartCookie()).resolves.toMatchObject({ cartId: "customer-cart" });
  });

  it("gives up, and logs it, when the lock stays held", async () => {
    await guestCart();
    withLock.mockResolvedValue({ acquired: false });
    await expect(signIn(credentials)).resolves.toMatchObject({ ok: true });
    expect(withLock).toHaveBeenCalledTimes(5);
    expect(operations()).not.toContain("MergeCarts");
    await expect(readCartCookie()).resolves.toMatchObject({ cartId: "customer-cart" });
    expect(console.error).toHaveBeenCalledWith(
      "cart: the guest cart was not merged: another sign-in held the lock throughout",
    );
  });

  it("signs in with the customer's cart, and logs it, when Redis cannot be reached", async () => {
    await guestCart();
    withLock.mockRejectedValue(new Error("Redis could not be reached"));
    await expect(signIn(credentials)).resolves.toMatchObject({ ok: true });
    await expect(readCartCookie()).resolves.toMatchObject({
      cartId: "customer-cart",
      owner: "customer",
    });
    expect(console.error).toHaveBeenCalledWith(
      "cart: the guest cart could not be merged at sign-in",
      expect.anything(),
    );
  });

  it("signs in with the customer's cart, and logs it, when the merge fails", async () => {
    await guestCart();
    answers.MergeCarts = () => new Response("down", { status: 503 });
    await expect(signIn(credentials)).resolves.toMatchObject({ ok: true });
    await expect(readCartCookie()).resolves.toMatchObject({ cartId: "customer-cart" });
    expect(console.error).toHaveBeenCalled();
  });

  it("takes a guest cart Magento no longer has (merged by another tab) quietly", async () => {
    await guestCart();
    answers.MergeCarts = () => ({
      errors: [
        {
          message: 'The cart "guest-cart" is not active.',
          extensions: { category: "graphql-no-such-entity" },
        },
      ],
    });
    await expect(signIn(credentials)).resolves.toMatchObject({ ok: true });
    await expect(readCartCookie()).resolves.toMatchObject({ cartId: "customer-cart" });
    expect(console.error).not.toHaveBeenCalled();
  });

  it("without a guest cart, points the cookie at the customer's cart, replacing an old session's", async () => {
    await writeCartCookie({ cartId: "old-session-cart", owner: "customer", store: "default" });
    await expect(signIn(credentials)).resolves.toMatchObject({ ok: true });
    expect(withLock).not.toHaveBeenCalled();
    expect(operations()).toEqual(["GenerateCustomerToken", "CustomerCartId"]);
    await expect(readCartCookie()).resolves.toMatchObject({
      cartId: "customer-cart",
      owner: "customer",
    });
  });

  it("signs in with a second token when Magento refuses the first at once (a revocation's second)", async () => {
    await guestCart();
    let carts = 0;
    answers.CustomerCartId = () =>
      ++carts === 1 ? unauthenticated() : { data: { customerCart: { id: "customer-cart" } } };
    await expect(signIn(credentials)).resolves.toMatchObject({ ok: true });
    expect(operations()).toEqual([
      "GenerateCustomerToken",
      "CustomerCartId",
      "GenerateCustomerToken",
      "CustomerCartId",
      "MergeCarts",
    ]);
    await expect(readSession()).resolves.toMatchObject({ customerId: 42 });
    await expect(readCartCookie()).resolves.toMatchObject({ cartId: "customer-cart" });
  });

  it("answers `unavailable`, without a session, when Magento refuses the second token too", async () => {
    answers.CustomerCartId = unauthenticated;
    await expect(signIn(credentials)).resolves.toEqual({ ok: false, reason: "unavailable" });
    expect(jar.has("sf_session")).toBe(false);
  });

  it("does not merge a guest cart of another store view", async () => {
    await guestCart("other-store-cart", "fr");
    await expect(signIn(credentials)).resolves.toMatchObject({ ok: true });
    expect(operations()).not.toContain("MergeCarts");
  });

  it("signs in when Magento cannot answer the customer's cart, keeping the guest cart to merge later", async () => {
    await guestCart();
    answers.CustomerCartId = () => new Response("down", { status: 503 });
    await expect(signIn(credentials)).resolves.toMatchObject({ ok: true });
    await expect(readSession()).resolves.toMatchObject({ customerId: 42 });
    await expect(readCartCookie()).resolves.toMatchObject({ cartId: "guest-cart", owner: "guest" });
    expect(withLock).not.toHaveBeenCalled();
  });

  it("clears an old session's customer cart cookie when Magento cannot answer the customer's cart", async () => {
    await writeCartCookie({ cartId: "old-session-cart", owner: "customer", store: "default" });
    answers.CustomerCartId = () => new Response("down", { status: 503 });
    await expect(signIn(credentials)).resolves.toMatchObject({ ok: true });
    expect(jar.get("sf_cart")).toMatchObject({ value: "", options: { maxAge: 0 } });
  });

  it("merges at registration too", async () => {
    await guestCart();
    await expect(
      register({
        firstName: "A",
        lastName: "B",
        email: "a@example.com",
        password: "E2e-Pass-1234",
        newsletter: false,
      }),
    ).resolves.toMatchObject({ ok: true });
    expect(operations()).toContain("MergeCarts");
  });
});

describe("signOut", () => {
  it("revokes the token, deletes the session and cart cookies, and answers /signed-out", async () => {
    await writeSession({ token: TOKEN, expiresAt: EXP, customerId: 42 });
    await writeCartCookie({ cartId: "c", owner: "customer", store: "default" });
    await expect(signOut()).resolves.toEqual({ ok: true, next: "/signed-out" });
    expect(calls[0]?.operation).toBe("RevokeCustomerToken");
    expect(calls[0]?.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
    expect(jar.get("sf_session")).toMatchObject({ value: "", options: { maxAge: 0, path: "/" } });
    expect(jar.get("sf_cart")).toMatchObject({ value: "", options: { maxAge: 0 } });
  });

  it("deletes the cookies when Magento cannot be reached", async () => {
    await writeSession({ token: TOKEN, expiresAt: EXP, customerId: 42 });
    answers.RevokeCustomerToken = () => new Response("down", { status: 503 });
    await expect(signOut()).resolves.toEqual({ ok: true, next: "/signed-out" });
    expect(jar.get("sf_session")?.value).toBe("");
  });
});

describe("loadAccountSummary and repairSession", () => {
  it("answers a guest without calling Magento", async () => {
    await expect(loadAccountSummary()).resolves.toEqual({ signedIn: false });
    expect(calls).toEqual([]);
  });

  it("answers the signed-in customer's name", async () => {
    await writeSession({ token: TOKEN, expiresAt: EXP, customerId: 42 });
    await expect(loadAccountSummary()).resolves.toEqual({ signedIn: true, name: "Anna Berg" });
  });

  it("clears a session Magento refuses, and keeps one it takes", async () => {
    await writeSession({ token: TOKEN, expiresAt: EXP, customerId: 42 });
    await repairSession();
    expect(jar.get("sf_session")?.value).not.toBe("");
    answers.CustomerProfile = unauthenticated;
    await repairSession();
    expect(jar.get("sf_session")?.value).toBe("");
  });
});

// ---- The account pages' actions (P5-4, spec 05 section 5, D-132) ------------------------------

describe("the account pages' actions", () => {
  const signedIn = () => writeSession({ token: TOKEN, expiresAt: EXP, customerId: 42 });
  const ADDRESS = {
    firstName: "Anna",
    lastName: "Berg",
    company: "",
    street: "24 Harbour Street",
    streetMore: [""],
    city: "Portland",
    postcode: "97204",
    countryCode: "US",
    regionId: 49,
    region: "",
    telephone: "503 555 0100",
    vatId: "",
    defaultShipping: true,
    defaultBilling: false,
  };

  it("refuse an input with a field the schema does not name, such as a customer", async () => {
    await signedIn();
    await expect(createAddress({ address: { ...ADDRESS, customerId: 7 } })).resolves.toMatchObject({
      ok: false,
      reason: "invalid",
    });
    expect(calls).toEqual([]);
  });

  it("name a refused address field by its own name", async () => {
    await signedIn();
    await expect(
      createAddress({ address: { ...ADDRESS, street: " ", telephone: "call me" } }),
    ).resolves.toEqual({ ok: false, reason: "invalid", fields: ["street", "telephone"] });
  });

  it("refuse an address missing what its country requires, whatever the browser checked", async () => {
    await signedIn();
    await expect(
      createAddress({ address: { ...ADDRESS, postcode: "", regionId: null } }),
    ).resolves.toEqual({ ok: false, reason: "invalid", fields: ["postcode", "regionId"] });
    await expect(
      createAddress({ address: { ...ADDRESS, countryCode: "DE", regionId: 49 } }),
    ).resolves.toEqual({ ok: false, reason: "invalid", fields: ["regionId"] });
    await expect(
      updateAddress({ uid: "MQ==", address: { ...ADDRESS, countryCode: "FR" } }),
    ).resolves.toEqual({ ok: false, reason: "invalid", fields: ["countryCode", "regionId"] });
    expect(calls).toEqual([]);
  });

  it("take an address its country's rules allow: no postcode where it is optional", async () => {
    await signedIn();
    answers.CreateAccountAddress = () => ({ data: { createCustomerAddress: { uid: "MQ==" } } });
    await expect(
      createAddress({
        address: { ...ADDRESS, countryCode: "GB", postcode: "", regionId: null, region: "" },
      }),
    ).resolves.toEqual({ ok: true });
  });

  it("send the address to Magento with the session's token", async () => {
    await signedIn();
    answers.CreateAccountAddress = () => ({ data: { createCustomerAddress: { uid: "MQ==" } } });
    await expect(createAddress({ address: ADDRESS })).resolves.toEqual({ ok: true });
    const call = calls.find((entry) => entry.operation === "CreateAccountAddress")!;
    expect(call.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
    expect(call.variables.input).toMatchObject({
      street: ["24 Harbour Street"],
      region: { region_id: 49 },
      country_code: "US",
    });
  });

  it("end the session when there is none, or Magento refuses its token", async () => {
    await expect(createAddress({ address: ADDRESS })).resolves.toEqual({
      ok: false,
      reason: "expired",
    });
    await signedIn();
    answers.CreateAccountAddress = unauthenticated;
    await expect(createAddress({ address: ADDRESS })).resolves.toEqual({
      ok: false,
      reason: "expired",
    });
    expect(await readSession()).toBeNull();
  });

  it("tell a wrong password from a refused token: Magento answers both with 401", async () => {
    await signedIn();
    answers.ChangeAccountPassword = unauthenticated;
    await expect(
      changePassword({ currentPassword: "wrong", newPassword: "New-Pass-1234" }),
    ).resolves.toEqual({ ok: false, reason: "credentials" });
    expect(await readSession()).not.toBeNull();
    answers.CustomerProfile = unauthenticated;
    await expect(
      changePassword({ currentPassword: "wrong", newPassword: "New-Pass-1234" }),
    ).resolves.toEqual({ ok: false, reason: "expired" });
    expect(await readSession()).toBeNull();
  });

  it("sign this device in again when a new password revokes its token", async () => {
    await signedIn();
    let revoked = false;
    answers.ChangeAccountPassword = () => {
      revoked = true;
      return { data: { changeCustomerPassword: { email: "a@example.com" } } };
    };
    const profile = answers.CustomerProfile!;
    answers.CustomerProfile = (variables) =>
      revoked && calls.filter((entry) => entry.operation === "CustomerProfile").length === 2
        ? unauthenticated()
        : profile(variables);
    await expect(
      changePassword({ currentPassword: "Old-Pass-1234", newPassword: "New-Pass-1234" }),
    ).resolves.toEqual({ ok: true });
    expect(calls.map((entry) => entry.operation)).toContain("GenerateCustomerToken");
    const token = calls.find((entry) => entry.operation === "GenerateCustomerToken")!;
    expect(token.variables).toEqual({ email: "a@example.com", password: "New-Pass-1234" });
    expect(await readSession()).not.toBeNull();
  });

  it("save the names first, and say so when the new address then fails", async () => {
    await signedIn();
    answers.UpdateAccountCustomer = () => ({
      data: { updateCustomerV2: { customer: { email: "a@example.com" } } },
    });
    answers.UpdateAccountEmail = () =>
      inputRefusal("A customer with the same email address already exists.")("updateCustomerEmail");
    await expect(
      saveProfile({
        firstName: "Annika",
        lastName: "Berg",
        email: "b@example.com",
        password: "pw",
      }),
    ).resolves.toEqual({
      ok: false,
      reason: "partial",
      message: "A customer with the same email address already exists.",
    });
    expect(calls.map((entry) => entry.operation)).toEqual([
      "CustomerProfile",
      "UpdateAccountCustomer",
      "UpdateAccountEmail",
    ]);
  });

  it("ask for the password before a new e-mail address", async () => {
    await signedIn();
    await expect(
      saveProfile({ firstName: "Anna", lastName: "Berg", email: "new@example.com", password: "" }),
    ).resolves.toEqual({ ok: false, reason: "invalid", fields: ["password"] });
    expect(calls.map((entry) => entry.operation)).toEqual(["CustomerProfile"]);
  });

  it("adds nothing to the cart while sales are paused (P7-7)", async () => {
    sales.paused = true;
    await expect(reorder({ number: "000000031" })).resolves.toEqual({
      ok: false,
      reason: "unavailable",
    });
    sales.paused = false;
  });

  it("point the cart cookie at the cart Magento reorders into", async () => {
    await signedIn();
    let refused: { message: string }[] = [];
    answers.ReorderAccountOrder = () => ({
      data: { reorderItems: { cart: { id: "reordered" }, userInputErrors: refused } },
    });
    await expect(reorder({ number: "000000031" })).resolves.toEqual({ ok: true, next: "/cart" });
    expect(await readCartCookie()).toMatchObject({ cartId: "reordered", owner: "customer" });
    // Items Magento could not add: the cart says so (the review of #404).
    refused = [{ message: "Product that you are trying to add is not available." }];
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(reorder({ number: "000000031" })).resolves.toEqual({
      ok: true,
      next: "/cart?reorder=partial",
    });
    await expect(reorder({ number: "../000000031" })).resolves.toMatchObject({ reason: "invalid" });
  });

  describe("cancelOrder (#401)", () => {
    const REASONS = ["The order was placed by mistake", "Other"];
    let orders: { id: string; number: string }[];
    let canceled: Record<string, unknown>;
    beforeEach(() => {
      notes.clear();
      orders = [{ id: "MzE=", number: "000000031" }];
      canceled = {
        data: { cancelOrder: { error: null, errorV2: null, order: { number: "000000031" } } },
      };
      answers.AccountOrderCancellation = () => ({
        data: {
          storeConfig: {
            order_cancellation_reasons: REASONS.map((description) => ({ description })),
          },
          customer: { orders: { items: orders } },
        },
      });
      answers.CancelAccountOrder = () => canceled;
    });

    it("cancel the order Magento's ID names, read again by the URL's number with the token", async () => {
      await signedIn();
      await expect(cancelOrder({ number: "000000031", reason: "Other" })).resolves.toEqual({
        ok: true,
        next: "/account/orders/000000031?cancel=sent",
      });
      expect(calls.map((entry) => entry.operation)).toEqual([
        "AccountOrderCancellation",
        "CancelAccountOrder",
      ]);
      expect(calls[0]?.variables).toEqual({ number: "000000031" });
      expect(calls[1]?.variables).toEqual({ input: { order_id: "MzE=", reason: "Other" } });
      expect(calls.every((call) => call.headers.get("authorization") === `Bearer ${TOKEN}`)).toBe(
        true,
      );
    });

    it("show Magento's refusal in its own words", async () => {
      await signedIn();
      canceled = {
        data: {
          cancelOrder: {
            error: "Order with one or more items shipped cannot be cancelled",
            errorV2: {
              code: "PARTIAL_ORDER_ITEM_SHIPPED",
              message: "Order with one or more items shipped cannot be cancelled",
            },
            order: null,
          },
        },
      };
      await expect(cancelOrder({ number: "000000031", reason: "Other" })).resolves.toEqual({
        ok: false,
        reason: "refused",
        message: "Order with one or more items shipped cannot be cancelled",
      });
    });

    it("send nothing again while the first request may still be running in Magento", async () => {
      await signedIn();
      const sent = () => calls.filter((entry) => entry.operation === "CancelAccountOrder").length;
      const unknown = { ok: false, reason: "unavailable" };
      answers.CancelAccountOrder = () => {
        throw new DOMException("timed out", "TimeoutError");
      };
      await expect(cancelOrder({ number: "000000031", reason: "Other" })).resolves.toEqual(unknown);
      answers.CancelAccountOrder = () => canceled;
      await expect(cancelOrder({ number: "000000031", reason: "Other" })).resolves.toEqual(unknown);
      expect(sent()).toBe(1);
      // The note expires: Magento can no longer be working on the first.
      notes.clear();
      await expect(cancelOrder({ number: "000000031", reason: "Other" })).resolves.toMatchObject({
        ok: true,
      });
      expect(sent()).toBe(2);
    });

    it("send nothing when Redis cannot keep the note", async () => {
      await signedIn();
      withLock.mockRejectedValue(new Error("Redis is down"));
      await expect(cancelOrder({ number: "000000031", reason: "Other" })).resolves.toEqual({
        ok: false,
        reason: "unavailable",
      });
      expect(calls.map((entry) => entry.operation)).not.toContain("CancelAccountOrder");
    });

    it("send nothing for a reason the store does not offer, or an order not the customer's", async () => {
      await signedIn();
      await expect(cancelOrder({ number: "000000031", reason: "Because" })).resolves.toEqual({
        ok: false,
        reason: "invalid",
        fields: ["reason"],
      });
      orders = [];
      await expect(cancelOrder({ number: "000000099", reason: "Other" })).resolves.toEqual({
        ok: false,
        reason: "invalid",
        fields: ["number"],
      });
      expect(calls.map((entry) => entry.operation)).not.toContain("CancelAccountOrder");
    });

    it("refuse an order ID, a customer or an empty reason sent by the browser", async () => {
      await signedIn();
      for (const input of [
        { number: "000000031", reason: "Other", orderId: "MzE=" },
        { number: "000000031", reason: "Other", customerId: 7 },
        { number: "000000031", reason: "" },
        { number: "../000000031", reason: "Other" },
        { number: "000000031" },
      ]) {
        await expect(cancelOrder(input)).resolves.toMatchObject({ ok: false, reason: "invalid" });
      }
      expect(calls).toEqual([]);
    });

    it("end a session Magento refuses, and send nothing signed out", async () => {
      await expect(cancelOrder({ number: "000000031", reason: "Other" })).resolves.toEqual({
        ok: false,
        reason: "expired",
      });
      expect(calls).toEqual([]);
      await signedIn();
      answers.AccountOrderCancellation = unauthenticated;
      await expect(cancelOrder({ number: "000000031", reason: "Other" })).resolves.toEqual({
        ok: false,
        reason: "expired",
      });
      expect(await readSession()).toBeNull();
    });
  });
});
