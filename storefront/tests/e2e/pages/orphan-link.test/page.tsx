import { connection } from "next/server";
import { Suspense } from "react";

import { VanishingLink } from "./vanishing-link";

// tests/e2e/navigation-pending.spec.ts (#603): a link to the page it is on, gone 100 ms after its
// click, on a page with a request-time part, so the navigation asks the server and ends on the
// same address.
async function RenderedAt() {
  await connection();
  return <p data-testid="rendered-at">{Date.now()}</p>;
}

export default function OrphanLinkFixture() {
  return (
    <main>
      <h1>Orphan link</h1>
      <Suspense fallback={null}>
        <RenderedAt />
      </Suspense>
      <VanishingLink href="/default/e2e/orphan-link.test">This page again</VanishingLink>
    </main>
  );
}
