import { Footer } from "@/components/footer/footer";
import { Header } from "@/components/header/header";
import type { NavCategory } from "@/lib/catalog/types";

// The shop header and footer with a very long shop name (#270's review; spec 07 check 1), for
// tests/e2e/shell-variants.spec.ts. The menu links to test pages, so nothing asks Magento.

const NAME = "Kundenzufriedenheitsgarantieversicherungsgesellschaft Nordwest";

const NAVIGATION: NavCategory[] = [
  {
    uid: "a",
    name: "Women",
    path: "/default/e2e/item/1.test",
    children: [{ uid: "b", name: "Dresses", path: "/default/e2e/item/2.test", children: [] }],
  },
  { uid: "c", name: "Sale", path: "/default/e2e/item/3.test", children: [] },
];

export default function LongNameFixture() {
  const navigation = Promise.resolve(NAVIGATION);
  const chrome = {
    locale: "en",
    name: NAME,
    seo: { defaultTitle: null, titlePrefix: null, titleSuffix: null, defaultDescription: null },
  };
  return (
    <div data-testid="long-name">
      <Header navigation={navigation} extras={Promise.resolve([])} chrome={chrome} />
      <Footer
        navigation={navigation}
        categories={navigation}
        columns={Promise.resolve([])}
        chrome={chrome}
      />
    </div>
  );
}
