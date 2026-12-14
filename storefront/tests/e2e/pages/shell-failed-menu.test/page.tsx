import { connection } from "next/server";

import { Footer } from "@/components/footer/footer";
import { Header } from "@/components/header/header";
import type { NavCategory } from "@/lib/catalog/types";
import { MagentoUnavailable } from "@/lib/magento/magento";

// The shop header with a menu read that fails at request time (#270's review; rule 21), for
// tests/e2e/shell-variants.spec.ts: the two holes on that one read show one error box at any width,
// and the footer, whose in-place read failed too (#571), falls back to its hole and shows its own.

async function failingNavigation(): Promise<NavCategory[]> {
  await connection();
  throw new MagentoUnavailable("Fixture: the menu is unavailable", { operation: "fixture" });
}

const CHROME = {
  locale: "en",
  name: "North Loom",
  seo: {
    defaultTitle: null,
    titlePrefix: null,
    titleSuffix: null,
    defaultDescription: null,
  },
};

export default function FailedMenuFixture() {
  const navigation = failingNavigation();
  // The holes handle the rejection; this keeps the runtime from reporting it before they do.
  navigation.catch(() => {});
  return (
    <main data-testid="failed-menu">
      <Header navigation={navigation} extras={Promise.resolve([])} chrome={CHROME} />
      <Footer
        navigation={navigation}
        categories={Promise.resolve(null)}
        columns={Promise.resolve([])}
        chrome={CHROME}
      />
    </main>
  );
}
