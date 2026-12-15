import type { Metadata } from "next";

import { RegisterView } from "@/components/account/sign-in-view";
import { translator } from "@/lib/i18n/messages";
import { pageMetadata } from "@/lib/seo/metadata";
import { siteSeo } from "@/lib/seo/site";
import { storeFromRootParams } from "@/lib/store/root";

// Create an account (spec 05 section 3; the Register boards; #555, D-195): a page of its own, which
// links to sign-in, as sign-in links here. Static, as sign-in is.

export async function generateMetadata(): Promise<Metadata> {
  const site = await siteSeo(await storeFromRootParams());
  return pageMetadata(site, {
    title: translator(site.locale)("account.registerPageTitle"),
    description: "",
    path: null,
    noindex: true,
  });
}

export default function RegisterPage() {
  return (
    <main data-template="register" className="mx-auto w-full max-w-360 px-4 pt-12 pb-16 md:px-8">
      <RegisterView />
    </main>
  );
}
