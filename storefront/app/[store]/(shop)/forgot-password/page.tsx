import type { Metadata } from "next";

import { ForgotPasswordView } from "@/components/account/forgot-password-view";
import { translator } from "@/lib/i18n/messages";
import { pageMetadata } from "@/lib/seo/metadata";
import { siteSeo } from "@/lib/seo/site";
import { storeFromRootParams } from "@/lib/store/root";

// Request a reset link (spec 05 section 3; the Account-forgot board).

export async function generateMetadata(): Promise<Metadata> {
  const site = await siteSeo(await storeFromRootParams());
  return pageMetadata(site, {
    title: translator(site.locale)("account.forgotTitle"),
    description: "",
    path: null,
    noindex: true,
  });
}

export default function ForgotPasswordPage() {
  return (
    <main data-template="password" className="mx-auto w-full max-w-360 px-4 pt-12 pb-16 md:px-8">
      <ForgotPasswordView />
    </main>
  );
}
