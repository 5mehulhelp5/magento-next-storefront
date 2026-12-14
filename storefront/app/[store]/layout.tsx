import "../styles/tokens.css";

import type { Metadata } from "next";

import { fontVariables } from "@/app/styles/fonts";
import { LocaleProvider } from "@/components/shell/locale-provider";
import { NavigationPendingLine } from "@/components/ui/link";
import { clientMessages } from "@/lib/i18n/messages";
import { siteMetadata } from "@/lib/seo/metadata";
import { siteSeo } from "@/lib/seo/site";
import { storeCodes } from "@/lib/store/request";
import { storeFromRootParams, storeLocale } from "@/lib/store/root";

export const ensureStatic = "prefetch";

export function generateStaticParams() {
  return storeCodes.map((store) => ({ store }));
}

/** The store's title and description defaults and Open Graph site tags (spec 03, section 6). */
export async function generateMetadata(): Promise<Metadata> {
  return siteMetadata(await siteSeo(await storeFromRootParams()));
}

export default async function RootLayout({ children }: LayoutProps<"/[store]">) {
  const locale = await storeLocale(await storeFromRootParams());
  return (
    <html lang={locale} className={fontVariables}>
      <body>
        {/* Its own stacking context, so portalled popups always sit above the page. */}
        <div className="isolate">
          <LocaleProvider locale={locale} messages={clientMessages(locale)}>
            {children}
          </LocaleProvider>
        </div>
        <NavigationPendingLine />
      </body>
    </html>
  );
}
