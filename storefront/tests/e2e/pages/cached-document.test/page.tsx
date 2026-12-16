import { connection } from "next/server";
import { Suspense } from "react";

import { getProduct } from "@/lib/catalog/server";
import { NotFoundError } from "@/lib/magento/not-found";
import { storeFromRootParams } from "@/lib/store/root";

// tests/e2e/fixture-origin/cached-document.spec.ts (spec 01 check 2): the product of `?key=` read
// at request time, after `connection()`. A product page is built in advance since the warm-up lists
// every product (#553, D-198), so its own render reads nothing when it is asked for; this page reads
// the same cached `getProduct` on each request instead.
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

async function ProductRead({ searchParams }: Props) {
  await connection();
  const key = (await searchParams).key;
  if (typeof key !== "string") return <p data-state="no-key" />;
  const store = await storeFromRootParams();
  const state = await getProduct(store, key).then(
    (product) => product.name,
    (error: unknown) => (error instanceof NotFoundError ? null : error),
  );
  if (typeof state === "string") return <p data-state="found">{state}</p>;
  return <p data-state={state === null ? "none" : "failed"} />;
}

export default function CachedDocumentFixture({ searchParams }: Props) {
  return (
    <main>
      <h1>Cached document</h1>
      <Suspense fallback={null}>
        <ProductRead searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
