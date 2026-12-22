import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { PASSWORD, registerCard, uniqueEmail } from "../support/account";
import { MAGENTO_EMAILS, setStoreSettings } from "../support/emails";
import { graphqlPost } from "../support/magento";

// Temporary (#662): measures, does not check. It goes before the pull request is final. It fails on
// purpose at the end, because only a failure's message reaches the job's log.

const CREATE = `mutation E2eCreateCustomer($input: CustomerCreateInput!) {
  createCustomerV2(input: $input) { customer { email } }
}`;
const customer = () => ({
  input: {
    email: uniqueEmail("measure"),
    firstname: "Anna",
    lastname: "Berg",
    password: PASSWORD,
  },
});

async function timed(run: () => Promise<unknown>): Promise<number> {
  const start = Date.now();
  await run();
  return Date.now() - start;
}

/** Registers as `register` does, and says how long each step took and what the form showed at 5 s. */
async function send(page: Page) {
  await page.context().clearCookies();
  const load = await timed(() => page.goto("/register"));
  const card = registerCard(page);
  await card.getByLabel(en.account.firstName, { exact: true }).fill("Anna");
  await card.getByLabel(en.account.lastName, { exact: true }).fill("Berg");
  await card.getByLabel(en.account.email, { exact: true }).fill(uniqueEmail("measure"));
  await card.getByLabel(en.account.password, { exact: true }).fill(PASSWORD);
  const start = Date.now();
  let posted = -1;
  let answered = -1;
  const isSend = (r: {
    method(): string;
    headers(): Record<string, string>;
    postData(): string | null;
  }) =>
    r.method() === "POST" && !!r.headers()["next-action"] && !!r.postData()?.includes("firstName");
  page.on("request", (r) => {
    if (posted < 0 && isSend(r)) posted = Date.now() - start;
  });
  page.on("response", (r) => {
    if (answered < 0 && isSend(r.request())) answered = Date.now() - start;
  });
  await card.getByRole("button", { name: en.account.createAccount }).click();
  let at5s = "gone";
  let left = -1;
  const deadline = start + 40_000;
  let looked = false;
  while (Date.now() < deadline) {
    if (page.url().endsWith("/account")) {
      left = Date.now() - start;
      break;
    }
    if (!looked && Date.now() - start >= 5000) {
      looked = true;
      at5s = await page
        .evaluate(() => {
          const form = document.querySelector('[data-slot="register"]');
          const button = form?.querySelector('button[type="submit"]') as HTMLButtonElement | null;
          const alert = form?.querySelector('[role="alert"]')?.textContent ?? "none";
          return `alert: ${alert}; button disabled: ${button?.disabled}`;
        })
        .catch(() => "leaving");
    }
    await page.waitForTimeout(50);
  }
  page.removeAllListeners("request");
  page.removeAllListeners("response");
  return { load, posted, answered, left, at5s };
}

test("measure the send after a settings change", async ({ page }) => {
  test.setTimeout(1_200_000);
  const rows: string[] = [];
  const say = (name: string, value: unknown) => rows.push(`M662 ${name} ${JSON.stringify(value)}`);
  const settle = { "design/theme/theme_id": "Shubo/north-loom" };
  const before = await setStoreSettings(settle);
  try {
    await graphqlPost(CREATE, customer());
    for (let round = 0; round < 5; round++) {
      say(`${round} warm`, await send(page));

      const change = await timed(() => setStoreSettings(MAGENTO_EMAILS));
      say(`${round} cold`, { change, ...(await send(page)) });

      await setStoreSettings(MAGENTO_EMAILS);
      const config = await timed(() => graphqlPost("{ storeConfig { store_code } }"));
      say(`${round} after a storeConfig POST`, { config, ...(await send(page)) });

      await setStoreSettings(MAGENTO_EMAILS);
      const first = await timed(() => graphqlPost(CREATE, customer()));
      const second = await timed(() => graphqlPost(CREATE, customer()));
      say(`${round} after createCustomer`, { first, second, ...(await send(page)) });
    }
  } finally {
    await setStoreSettings(before);
  }
  expect(rows.join("\n"), "measured").toBe("");
});
