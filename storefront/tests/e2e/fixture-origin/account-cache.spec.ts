import { expect, test } from "@playwright/test";

import { failOnCspViolations } from "../support/csp";
import { injectData as inject, removeOwnedInjections } from "../support/fixture-origin";
import { setSessionCookie } from "../support/session";

failOnCspViolations(test);

// The account pages hold one customer's data (P5-4, D-132): no shared cache may keep them. Each
// route, with a session cookie, as a document and as the RSC payload of a client navigation, must
// answer `Cache-Control` with `private` and `no-store`, and nothing a CDN would cache (`s-maxage`,
// `public`). Against `next start` of the fixture-origin build; the fixture origin answers the
// customer's reads (Magento's answers to a token are never recorded, D-057).

const ROUTES = [
  "/account",
  "/account/orders",
  "/account/orders?page=2",
  "/account/orders/000000031",
  "/account/addresses",
  "/account/addresses/new",
  "/account/addresses/1",
  "/account/profile",
  "/account/newsletter",
];

const customer = { firstname: "Anna", lastname: "Berg", email: "anna.berg@example.com" };
const noOrders = {
  customer: { orders: { items: [], page_info: { current_page: 1, total_pages: 0 } } },
};

const OWNER = "account-cache";
const injectData = (
  operation: string,
  variables: Record<string, unknown>,
  data: unknown,
  times: number,
) => inject(operation, variables, data, times, OWNER);

// The origin keeps an unused answer for whichever spec asks next: none of these is left behind.
test.afterEach(() => removeOwnedInjections(OWNER));

async function answerReads(times = 6) {
  await injectData("CustomerProfile", {}, { customer }, times);
  await injectData(
    "AccountCustomer",
    {},
    { customer: { ...customer, is_subscribed: false, addresses: [] } },
    times * 3,
  );
  for (const variables of [
    { pageSize: 3, currentPage: 1 },
    { pageSize: 10, currentPage: 1 },
    { pageSize: 10, currentPage: 2 },
  ]) {
    await injectData("AccountOrders", variables, noOrders, times);
  }
  await injectData(
    "AccountOrder",
    { number: "000000031" },
    { customer: { orders: { items: [] } } },
    times,
  );
  await injectData(
    "AddressForm",
    {},
    {
      storeConfig: {
        default_country: "US",
        locale: "en_US",
        countries_with_required_region: "",
        optional_zip_countries: "",
        storefront_address_fields: { company: "OPTIONAL", vat_id: "HIDDEN" },
      },
      countries: [{ id: "US", full_name_locale: "United States", available_regions: [] }],
      customAttributeMetadataV2: {
        items: [
          { code: "street", is_required: true, multiline_count: 2 },
          { code: "telephone", is_required: true, multiline_count: 0 },
        ],
      },
    },
    times,
  );
}

test("every account route is private and never stored", async ({ page, baseURL }) => {
  await answerReads();
  await setSessionCookie(page.context(), baseURL);
  for (const route of ROUTES) {
    for (const headers of [{}, { RSC: "1" }] as Record<string, string>[]) {
      // A bare RSC request is sent to the same URL with Next.js's `_rsc` parameter (307): followed.
      const response = await page.request.get(route, {
        headers,
        maxRedirects: headers.RSC ? 2 : 0,
      });
      const label = `${route} ${Object.keys(headers).join("") || "document"}`;
      expect(response.status(), label).toBe(200);
      const cacheControl = response.headers()["cache-control"] ?? "";
      expect(cacheControl, label).toContain("private");
      expect(cacheControl, label).toContain("no-store");
      expect(cacheControl, label).not.toMatch(/s-maxage|public/);
    }
  }
});

// The policy over the signed-in pages (#78): `failOnCspViolations` above fails a test on a report.
for (const route of ROUTES) {
  test(`${route} violates no Content Security Policy`, async ({ page, baseURL }) => {
    // Enough for the page and for the account's other pages it prefetches, which read the customer.
    await answerReads(20);
    await setSessionCookie(page.context(), baseURL);
    await page.goto(route);
    await expect(page.locator("main h1:visible").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
  });
}
