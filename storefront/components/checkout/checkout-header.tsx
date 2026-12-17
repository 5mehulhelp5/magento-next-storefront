import { ChevronLeftIcon } from "lucide-react";

import { Wordmark } from "@/components/shell/wordmark";
import { buttonVariants } from "@/components/ui/button-variants";
import { Link } from "@/components/ui/link";
import { translator } from "@/lib/i18n/messages";
import type { StoreChrome } from "@/lib/store/root";

/**
 * The checkout's reduced header (the Header board's `checkout` variant): the shop's name, linking
 * home, and "Back to cart"; no menu, search, account or cart badge, and no announcement bar. Static,
 * with the shop header's frame: 60 px over a hairline, the page's gutter.
 */
export function CheckoutHeader({ chrome }: { chrome: StoreChrome }) {
  const t = translator(chrome.locale);
  return (
    <header className="border-b" data-slot="header">
      <div className="mx-auto flex min-h-15 max-w-360 items-center gap-4 px-4 md:px-8">
        <Link
          href="/"
          aria-label={chrome.name ? t("header.homeLink", { name: chrome.name }) : undefined}
          className="max-w-[50%] min-w-0 truncate py-2 outline-none focus-visible:focus-ring"
        >
          <Wordmark>{chrome.name ?? t("header.home")}</Wordmark>
        </Link>
        <Link
          href="/cart"
          prefetch="hover"
          className={buttonVariants({ variant: "ghost", size: "sm", className: "ml-auto" })}
        >
          <ChevronLeftIcon aria-hidden="true" />
          {t("checkout.backToCart")}
        </Link>
      </div>
    </header>
  );
}
