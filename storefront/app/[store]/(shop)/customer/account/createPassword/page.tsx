import type { Metadata } from "next";

import { NewPasswordView } from "@/components/account/new-password-view";
import { translator } from "@/lib/i18n/messages";
import { pageMetadata } from "@/lib/seo/metadata";
import { siteSeo } from "@/lib/seo/site";
import { storeFromRootParams } from "@/lib/store/root";

// Magento's reset and welcome e-mail links (spec 05 section 3, E-mail links; the Account-newpassword
// board). The token and the address are read from the link in the browser, so the page is static;
// `next.config.ts` sends it with `Referrer-Policy: no-referrer`, so the token does not leave in a
// Referer header.

export async function generateMetadata(): Promise<Metadata> {
  const site = await siteSeo(await storeFromRootParams());
  return pageMetadata(site, {
    title: translator(site.locale)("account.newPasswordTitle"),
    description: "",
    path: null,
    noindex: true,
  });
}

export default function CreatePasswordPage() {
  return (
    <main data-template="password" className="mx-auto w-full max-w-360 px-4 pt-12 pb-16 md:px-8">
      <NewPasswordView />
    </main>
  );
}
