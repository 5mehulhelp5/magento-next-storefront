import { execFileSync } from "node:child_process";
import path from "node:path";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { en } from "@/messages/en";

import { PASSWORD, registerCard, uniqueEmail } from "../support/account";
import { MAGENTO_EMAILS, setStoreSettings } from "../support/emails";
import { requiredTestEnv } from "../support/env";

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

/** One GraphQL POST: how long it took, its status, and what a page that is not JSON says. */
async function post(query: string, variables: unknown = {}) {
  const start = Date.now();
  const response = await fetch(requiredTestEnv("MAGENTO_GRAPHQL_URL"), {
    method: "POST",
    headers: {
      Store: "default",
      "Content-Type": "application/json",
      "X-Origin-Secret": requiredTestEnv("ORIGIN_SECRET"),
    },
    body: JSON.stringify({ query, variables }),
  });
  const body = await response.text();
  const ms = Date.now() - start;
  if (body.startsWith("{"))
    return `${response.status} ${ms} ms${body.includes('"errors"') ? ` ${body.slice(0, 200)}` : ""}`;
  const text = body
    .replaceAll(/<(style|script)[\s\S]*?<\/\1>/g, "")
    .replaceAll(/<[^>]+>/g, " ")
    .replaceAll(/\s+/g, " ");
  return `${response.status} ${ms} ms, server ${response.headers.get("server")}, via ${response.headers.get("via")}: ${text.slice(0, 200)}`;
}

/** The newest error reports' messages and call sites, without arguments: the job's log is public. */
function reports(): string {
  const script = `
$files = [];
if (is_dir("var/report")) foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator("var/report", FilesystemIterator::SKIP_DOTS)) as $f) $files[$f->getPathname()] = $f->getMTime();
arsort($files);
foreach (array_slice(array_keys($files), 0, 4) as $f) {
  $r = json_decode(file_get_contents($f), true) ?: [];
  echo date("H:i:s", $files[$f]), " ", substr((string) ($r[0] ?? "?"), 0, 400), "\n";
  foreach (array_slice(explode("\n", (string) ($r[1] ?? "")), 0, 14) as $line) echo "   ", preg_replace("/\\(.*\\)/", "()", $line), "\n";
}
echo count($files), " reports";`;
  try {
    return execFileSync(
      path.join(process.cwd(), "../magento/cli/docker/shell"),
      ["-c", 'exec php -r "$0"', script],
      { encoding: "utf8" },
    );
  } catch (error) {
    return String(error).slice(0, 300);
  }
}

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
  const before = await setStoreSettings({ "design/theme/theme_id": "Shubo/north-loom" });
  try {
    for (let round = 0; round < 12; round++) {
      const change = await timed(() => setStoreSettings(MAGENTO_EMAILS));
      const first = await post(CREATE, customer());
      say(`${round} raw`, { change, first, second: await post(CREATE, customer()) });
    }
    for (let round = 0; round < 6; round++) {
      say(`${round} form, warm`, await send(page));
      await setStoreSettings(MAGENTO_EMAILS);
      say(`${round} form, cold`, await send(page));
      await setStoreSettings(MAGENTO_EMAILS);
      const config = await post("{ storeConfig { store_code } }");
      say(`${round} form, after storeConfig`, { config, ...(await send(page)) });
    }
  } finally {
    await setStoreSettings(before);
    say("end", 0);
    rows.push(reports());
  }
  expect(rows.join("\n"), "measured").toBe("");
});
