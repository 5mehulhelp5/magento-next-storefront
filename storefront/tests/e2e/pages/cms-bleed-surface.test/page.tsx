import { Suspense } from "react";

import { CmsContent } from "@/lib/cms/render";
import { storeFromRootParams } from "@/lib/store/root";
import { ACCEPTANCE_TREE } from "@/tests/fixtures/cms/acceptance-tree";

// The acceptance blocks on a full-width page as the home page draws its tree, as on cms-bleed.test,
// with the carousel right under the BrandStrip (the demo home page's order) on a muted background
// (#331, D-137; #415's review): it keeps its space above, as every carousel there does since D-199
// (tests/e2e/cms-options.spec.ts).

const content = {
  json: JSON.stringify({
    ...ACCEPTANCE_TREE,
    content: ACCEPTANCE_TREE.content.map((block) =>
      block.props.id === "acc-carousel"
        ? { ...block, props: { ...block.props, background: "muted" } }
        : block,
    ),
  }),
  schemaVersion: 1,
};

async function Blocks() {
  const store = await storeFromRootParams();
  return (
    <CmsContent
      content={content}
      source="e2e-bleed-surface"
      store={store}
      heading="Bleed"
      page="home"
    />
  );
}

export default function CmsBleedSurfaceFixture() {
  return (
    <main data-template="home" data-bleed="" className="flex w-full flex-col">
      <Suspense fallback={null}>
        <Blocks />
      </Suspense>
    </main>
  );
}
