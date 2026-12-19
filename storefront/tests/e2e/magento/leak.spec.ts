import { randomBytes } from "node:crypto";

import { expect, test } from "@playwright/test";
import type { Browser, Page } from "@playwright/test";

import { unseal } from "@/lib/session/seal";
import { en } from "@/messages/en";

import { register, uniqueEmail } from "../support/account";
import { cartCount, readCartCookieOf } from "../support/cart";
import { requiredTestEnv } from "../support/env";
import { Visitor, describeHit, expectNoLeak, sweep } from "../support/leak";
import { fixtures } from "../support/magento";

// The two-visitor test (P5-6, spec 10 section 4 item 1, D-181) against local Magento, with real
// sessions. Visitor A is a customer with a cart, a wishlist, an address, an order and a purchased
// download; visitor B another customer with a cart and a wishlist of their own, on a phone (the
// menu drawer reads the name); the guest has no cookie. In separate browser contexts they load the
// same URLs one after the other, each URL started by the next visitor in turn (so each reads what
// another has just warmed), then press Back. Nothing that identifies one of them (names, e-mail,
// street, order numbers, the download's key, the token, the cart's masked ID, the sealed cookies)
// is in any response another received: documents, RSC payloads, prefetches and Server Action
// answers. Every response that holds a visitor's own data is `no-store` and never `public` or
// `s-maxage`; each badge shows its own count, each cart page its own lines and each heart its own
// wishlist, on every page; the order, the address and the file of A are refused to B and the guest.

const account = en.account;

const PAGES = [
  "/",
  "/e2e-cms",
  "/e2e-cms-blocks",
  "/e2e",
  "/e2e/paging?color=4",
  "/e2e-simple",
  "/e2e-config",
  "/e2e-bundle",
  "/e2e-grouped",
  "/e2e-virtual",
  "/e2e-download",
  "/e2e-custom",
  "/search?q=e2e",
  "/contact",
  "/cart",
  "/sign-in",
  "/register",
  "/forgot-password",
  "/signed-out",
  "/account",
  "/account/orders",
  "/account/addresses",
  "/account/addresses/new",
  "/account/profile",
  "/account/newsletter",
  "/account/wishlist",
  "/account/downloads",
];

const heart = (page: Page) =>
  page
    .locator('[data-slot="buy-box"]:visible')
    .getByRole("button", { name: en.product.addToWishlist });

/** Adds the product at `path` from its buy box and waits for the drawer's answer. */
async function addToCart(page: Page, path: string) {
  await page.goto(path);
  const button = page.locator('[data-slot="add-to-cart"]:visible');
  await expect(button).toBeEnabled();
  await button.click();
  await expect(
    page.locator('[data-slot="cart-drawer"] [data-slot="cart-announcement"]'),
  ).toBeVisible();
  await page.keyboard.press("Escape");
}

async function keep(page: Page, path: string) {
  await page.goto(path);
  await expect(heart(page)).toHaveAttribute("aria-pressed", "false");
  await heart(page).click();
  await expect(heart(page)).toHaveAttribute("aria-pressed", "true");
}

/** Adds an address with a street only this visitor has; answers its ID. */
async function addAddress(page: Page, names: { first: string; last: string }, street: string) {
  await page.goto("/account/addresses/new");
  const form = page.locator('form[data-slot="address-form"]:visible:not([inert])');
  await form.getByLabel(en.address.country, { exact: true }).selectOption("US");
  await form.getByLabel(en.address.firstName, { exact: true }).fill(names.first);
  await form.getByLabel(en.address.lastName, { exact: true }).fill(names.last);
  await form.getByLabel(en.address.street, { exact: true }).fill(street);
  await form.getByLabel(en.address.city, { exact: true }).fill("Portland");
  await form.getByLabel(en.address.state, { exact: true }).selectOption({ label: "Oregon" });
  await form.getByLabel(en.address.zip, { exact: true }).fill("97204");
  await form.getByLabel(en.address.telephone, { exact: true }).fill("503 555 0100");
  await form.getByRole("button", { name: account.saveAddress }).click();
  await expect(page).toHaveURL(/\/account\/addresses$/);
  const card = page
    .locator('[data-slot="addresses"]:visible [data-slot="address-card"]')
    .filter({ hasText: street });
  const href = await card.getByRole("link", { name: /^Edit / }).getAttribute("href");
  const id = /\/account\/addresses\/(\d+)$/.exec(href ?? "")?.[1];
  expect(id, "the address's ID").toBeTruthy();
  return id!;
}

/** What identifies a signed-in visitor's session: the token, the cart's ID, the sealed cookies. */
async function sessionMarkers(page: Page): Promise<Record<string, string>> {
  const cookies = await page.context().cookies();
  const sealed = cookies.filter((c) => c.name === "sf_session" || c.name === "sf_cart");
  const session = sealed.find((c) => c.name === "sf_session");
  expect(session, "the session cookie").toBeTruthy();
  const data = (await unseal("sf_session", session!.value, {
    secrets: [requiredTestEnv("SESSION_SEAL_SECRET")],
  })) as { token: string } | null;
  expect(data?.token, "the session's token").toBeTruthy();
  const cart = await readCartCookieOf(page.context());
  expect(cart?.cartId, "the cart's ID").toBeTruthy();
  return {
    token: data!.token,
    "cart ID": cart!.cartId,
    ...Object.fromEntries(sealed.map((c) => [`${c.name} cookie`, c.value])),
  };
}

type Customer = {
  readonly names: { first: string; last: string };
  readonly email: string;
};

function customer(flow: string): Customer {
  const tag = randomBytes(4).toString("hex");
  // Letters only: the names Magento takes; the tag makes them appear nowhere else.
  const letters = tag.replace(/\d/g, (d) => "abcdefghij"[Number(d)]!);
  return {
    names: { first: `Leak${letters}`, last: `Visitor${letters}` },
    email: uniqueEmail(`leak-${flow}`),
  };
}

async function newPage(browser: Browser, baseURL: string, phone = false) {
  const context = await browser.newContext({
    baseURL,
    ...(phone && { viewport: { width: 390, height: 844 } }),
  });
  return context.newPage();
}

/** The heart on a product page shows `kept`'s products as kept, and no other. */
function hearts(page: Page, kept: string[]) {
  return async (url: string) => {
    if (!["/e2e-simple", "/e2e-virtual"].includes(url)) return;
    await expect(heart(page), `heart on ${url}`).toHaveAttribute(
      "aria-pressed",
      String(kept.includes(url)),
    );
  };
}

/** The cart page's line names, once the cart is read. */
async function cartLineNames(page: Page): Promise<string[]> {
  const cart = page.locator('main [data-slot="cart-page"]:visible:not([aria-busy="true"])');
  await expect(cart).toBeVisible();
  return cart.locator('[data-slot="cart-line-name"]').allInnerTexts();
}

/** The cart page shows exactly these lines (none: the empty cart). */
async function expectCartLines(page: Page, names: string[], label: string) {
  if (names.length === 0) {
    await expect(page.locator('[data-slot="cart-empty"]:visible'), label).toBeVisible();
    return;
  }
  const read = await cartLineNames(page);
  expect(read, `${label}: ${JSON.stringify(read)}`).toEqual(names);
}

test("two customers and a guest never receive each other's data, on any page or after Back", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(600_000);
  const origin = new URL(baseURL!).origin;
  await fixtures.reset();

  // Visitor A: a cart, a wishlist, an address, an order and a purchased download.
  const aCustomer = customer("a");
  const aPage = await newPage(browser, baseURL!);
  await register(aPage, aCustomer.email, undefined, aCustomer.names);
  const street = `${aCustomer.names.first} Lane 7`;
  const addressId = await addAddress(aPage, aCustomer.names, street);
  const order = await fixtures.placeOrder(aCustomer.email);
  const downloadOrder = await fixtures.placeDownloadOrder(aCustomer.email, true, 0);
  await addToCart(aPage, "/e2e-simple");
  await keep(aPage, "/e2e-simple");
  await aPage.goto("/account/downloads");
  const fileForm = aPage
    .locator('[data-slot="downloads"]:not([aria-busy]):visible [data-slot="download-row"]')
    .filter({ hasText: downloadOrder })
    .locator('[data-slot="download-form"]');
  const filePath = (await fileForm.getAttribute("action")) ?? "";
  expect(filePath).toMatch(/^\/account\/downloads\/file\/[A-Za-z0-9_,-]+$/);
  const fileKey = filePath.slice(filePath.lastIndexOf("/") + 1);
  await aPage.goto("/account/orders");
  await aPage.waitForLoadState("networkidle");
  const aCount = (await cartCount(aPage).first().textContent()) ?? "";
  // The lines every later visit of A's cart page must show, exactly (newest first, as Magento
  // sorts them, lib/cart/types.ts); the received list is in the message.
  const aLines = ["E2E Simple"];
  await aPage.goto("/cart");
  const aRead = await cartLineNames(aPage);
  expect(aRead, `A's cart page at setup: ${JSON.stringify(aRead)}`).toEqual(aLines);

  // Visitor B: another customer, with a cart and a wishlist of their own, on a phone.
  const bCustomer = customer("b");
  const bPage = await newPage(browser, baseURL!, true);
  await register(bPage, bCustomer.email, undefined, bCustomer.names);
  await addToCart(bPage, "/e2e-virtual");
  await addToCart(bPage, "/e2e-download");
  await keep(bPage, "/e2e-virtual");
  await bPage.goto("/account");
  await bPage.waitForLoadState("networkidle");
  const bCount = (await cartCount(bPage).first().textContent()) ?? "";
  const bLines = ["E2E Downloadable", "E2E Virtual"];
  await bPage.goto("/cart");
  const bRead = await cartLineNames(bPage);
  expect(bRead, `B's cart page at setup: ${JSON.stringify(bRead)}`).toEqual(bLines);
  // No line name in common, so a line of the other's on a cart page fails the exact comparison.
  expect(bLines.filter((line) => aLines.includes(line))).toEqual([]);
  expect(bCount).not.toBe(aCount);

  const gPage = await newPage(browser, baseURL!);

  const a = new Visitor(
    "visitor A",
    aPage,
    origin,
    {
      "first name": aCustomer.names.first,
      "last name": aCustomer.names.last,
      "e-mail": aCustomer.email,
      street,
      "order number": order,
      "download order number": downloadOrder,
      "download key": fileKey,
      ...(await sessionMarkers(aPage)),
    },
    aCount,
    async (url) => {
      await hearts(aPage, ["/e2e-simple"])(url);
      if (url === "/cart") await expectCartLines(aPage, aLines, "A's cart page");
    },
  );
  const b = new Visitor(
    "visitor B",
    bPage,
    origin,
    {
      "first name": bCustomer.names.first,
      "last name": bCustomer.names.last,
      "e-mail": bCustomer.email,
      ...(await sessionMarkers(bPage)),
    },
    bCount,
    async (url) => {
      await hearts(bPage, ["/e2e-virtual"])(url);
      if (url === "/cart") {
        await expectCartLines(bPage, bLines, "B's cart page");
      }
      if (url === `/account/orders/${order}`) {
        await expect(
          bPage.locator('[data-slot="order-missing"]:visible'),
          "A's order for B",
        ).toBeVisible();
      }
      if (url === `/account/addresses/${addressId}`) {
        await expect(
          bPage.getByText(en.accountPages.addressMissing).filter({ visible: true }),
          "A's address for B",
        ).toBeVisible();
      }
      if (url === "/") {
        // The menu drawer's foot reads the name (`loadAccountSummary`).
        await bPage.locator('[data-slot="mobile-nav-trigger"]').click();
        await expect(
          bPage
            .locator('[data-slot="drawer-foot"]')
            .getByText(`${bCustomer.names.first} ${bCustomer.names.last}`),
        ).toBeVisible();
        await b.flush();
        await bPage.keyboard.press("Escape");
      }
    },
  );
  const guest = new Visitor("the guest", gPage, origin, {}, "0", async (url) => {
    await hearts(gPage, [])(url);
    if (url === "/cart") await expectCartLines(gPage, [], "the guest's cart page");
  });

  const visitors = [a, b, guest];
  await sweep(visitors, [...PAGES, `/account/orders/${order}`, `/account/addresses/${addressId}`]);

  // A's order number is on A's own order pages, so its absence everywhere else means something.
  for (const visit of ["/account/orders", `/account/orders/${order}`]) {
    expect(
      a.received.some((entry) => entry.visit === visit && entry.text.includes(order)),
      `A's order number in A's ${visit}`,
    ).toBe(true);
  }
  expectNoLeak(
    visitors,
    new Map([
      [
        a,
        [
          "/account",
          "/account/orders",
          "/account/addresses",
          "/account/downloads",
          "/account/profile",
        ],
      ],
      [b, ["/", "/account", "/account/profile"]],
    ]),
  );

  // The excused hits (a marker the response's own URL named), printed and then asserted exactly:
  // only A's order number, only in B's and the guest's responses to A's order URL (B's page echoes
  // it in its trail) or the sign-in page that URL redirects the guest to (`next`). Anything else is
  // a failure, with its line in the report.
  const orderPath = `/account/orders/${order}`;
  const echoOfOrder = (url: string) => {
    const parsed = new URL(url, origin);
    return (
      parsed.pathname === orderPath ||
      (parsed.pathname === "/sign-in" && parsed.searchParams.get("next") === orderPath)
    );
  };
  const excused: string[] = [];
  const unexpected: string[] = [];
  for (const visitor of visitors) {
    for (const other of visitors) {
      if (other === visitor) continue;
      for (const hit of visitor.found(other.markers).excused) {
        const line = describeHit(visitor, other, hit);
        excused.push(line);
        const expected =
          other === a &&
          visitor !== a &&
          hit.labels.length === 1 &&
          hit.labels[0] === "order number" &&
          echoOfOrder(hit.url);
        if (!expected) unexpected.push(line);
      }
    }
  }
  console.log(`leak test: excused hits (own URL echoed back):\n${excused.join("\n") || "none"}`);
  expect(unexpected, `excused hits beyond A's order URL:\n${unexpected.join("\n")}\n`).toEqual([]);
  // B's page for A's order URL echoes the number in its trail: the explanation, seen in this run.
  expect(
    b.found(a.markers).excused.some((hit) => new URL(hit.url, origin).pathname === orderPath),
    `B's response to A's order URL echoes the number:\n${excused.join("\n")}\n`,
  ).toBe(true);

  // A's order and address, asked for by B: the page's own "not found" view (a request-time page
  // answers 200 before its hole reads Magento), and nothing of A's in the answer but what B's own
  // URL named (the order number, which the page's trail shows from it).
  for (const [path, missing] of [
    [`/account/orders/${order}`, 'data-slot="order-missing"'],
    [`/account/addresses/${addressId}`, en.accountPages.addressMissing],
  ] as const) {
    const answer = await bPage.request.get(path);
    expect(answer.status(), `${path} for B`).toBe(200);
    const text = await answer.text();
    expect(text, `${path} for B`).toContain(missing);
    for (const [label, value] of Object.entries(a.markers)) {
      if (path.includes(value)) continue;
      expect(text.includes(value), `A's ${label} in ${path} for B`).toBe(false);
    }
    // A's order content (the fixture order's tracking number and its address) is not in it either.
    expect(text.includes("1Z999AA10123456784"), `A's tracking number in ${path} for B`).toBe(false);
    expect(text.includes("Harbour Street"), `A's order address in ${path} for B`).toBe(false);
  }
  // The guest asking for A's order URL: the proxy's redirect to sign-in, with no body of the order's.
  {
    const answer = await gPage.request.get(`/account/orders/${order}`, { maxRedirects: 0 });
    expect(answer.status(), "A's order URL for the guest").toBe(302);
    const location = `/sign-in?next=${encodeURIComponent(`/account/orders/${order}`)}`;
    expect(answer.headers()["location"]).toBe(location);
    // The proxy's redirect carries its own URL as the body, and nothing else.
    expect(["", location]).toContain(await answer.text());
  }
  const foreign = await bPage.request.post(filePath, {
    headers: { Origin: origin },
    maxRedirects: 0,
  });
  expect(foreign.status()).toBe(303);
  expect(foreign.headers()["location"]).toBe("/account/downloads?download=missing");
  const asGuest = await gPage.request.post(filePath, {
    headers: { Origin: origin },
    maxRedirects: 0,
  });
  expect(asGuest.status()).toBe(302);
  expect(asGuest.headers()["location"]).toBe(
    `/sign-in?next=${encodeURIComponent("/account/downloads")}`,
  );

  // The guest received no Set-Cookie and holds no cookie (spec 05 check 1, across every page).
  expect(guest.setCookies).toEqual([]);
  expect(await gPage.context().cookies()).toEqual([]);

  for (const visitor of visitors) await visitor.page.context().close();
});

test("a page a shared cache keeps is the same bytes for a customer and for a request with no cookie", async ({
  browser,
  baseURL,
  request,
}) => {
  const someone = customer("shared");
  const page = await newPage(browser, baseURL!);
  await register(page, someone.email, undefined, someone.names);
  await addToCart(page, "/e2e-simple");
  for (const path of ["/", "/e2e-cms", "/contact", "/sign-in", "/register", "/forgot-password"]) {
    const signedIn = await page.request.get(path);
    const bare = await request.get(path);
    expect(signedIn.headers()["cache-control"], path).toMatch(/s-maxage=/);
    expect(signedIn.headers()["cache-control"], path).toBe(bare.headers()["cache-control"]);
    expect((await signedIn.body()).equals(await bare.body()), `${path}: bytes`).toBe(true);
    expect(await signedIn.text(), path).not.toContain(someone.names.first);
  }
  await page.context().close();
});
