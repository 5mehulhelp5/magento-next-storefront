import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";
import type { ReactNode } from "react";

import { BackGuard } from "@/components/account/back-guard";
import { SignOutButton } from "@/components/account/sign-out-button";
import { BreadcrumbTrail } from "@/components/ui/breadcrumb";
import { Disclosure, DisclosureTrigger } from "@/components/ui/disclosure";
import { Link } from "@/components/ui/link";
import type { Translate } from "@/lib/i18n/messages";

// The account's frame (the Account boards, D-087): the account menu beside the page, as a list from
// `md` and, on phones, one full-width row that expands, collapsed by default and naming the current
// page. Its pages are static; what they read is in their holes.

export type AccountSection =
  | "overview"
  | "orders"
  | "downloads"
  | "addresses"
  | "profile"
  | "savedCards"
  | "wishlist"
  | "newsletter";

/** The menu's entries; saved cards (P6-8) and the wishlist (P5-7) are built by later tasks. */
const SECTIONS: readonly { readonly id: AccountSection; readonly href: string }[] = [
  { id: "overview", href: "/account" },
  { id: "orders", href: "/account/orders" },
  // Not on the boards (D-178): the manifest omits it from the menu regions.
  { id: "downloads", href: "/account/downloads" },
  { id: "addresses", href: "/account/addresses" },
  { id: "profile", href: "/account/profile" },
  { id: "savedCards", href: "/account/cards" },
  { id: "wishlist", href: "/account/wishlist" },
  { id: "newsletter", href: "/account/newsletter" },
];

const ENTRY =
  "flex items-center justify-between gap-2 border-b px-3 text-inherit no-underline outline-none focus-visible:focus-ring aria-[current=page]:bg-foreground aria-[current=page]:font-medium aria-[current=page]:text-background not-aria-[current=page]:hover:bg-accent";

function Entries({
  current,
  t,
  entry,
  signOut,
}: {
  current: AccountSection;
  t: Translate;
  entry: string;
  signOut: boolean;
}) {
  return (
    <>
      {SECTIONS.map((section) => (
        <li key={section.id} data-account-entry={section.id}>
          <Link
            href={section.href}
            prefetch="hover"
            aria-current={section.id === current ? "page" : undefined}
            className={`${ENTRY} ${entry}`}
          >
            {t(`accountPages.${section.id}`)}
            <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0" />
          </Link>
        </li>
      ))}
      {signOut && (
        <li>
          <SignOutButton className="block w-full cursor-pointer px-3 py-2.5 text-left text-muted-foreground outline-none hover:text-foreground focus-visible:focus-ring" />
        </li>
      )}
    </>
  );
}

/**
 * The account menu: on phones a row that expands (`<details>`, so it works before the bundle
 * loads), from `md` the list. `signOut` adds Sign out at the list's end (every page but the
 * overview, which has it beside its heading).
 */
export function AccountNav({
  current,
  t,
  signOut,
}: {
  current: AccountSection;
  t: Translate;
  signOut: boolean;
}) {
  return (
    <>
      <nav
        aria-label={t("accountPages.menu")}
        data-slot="account-menu-narrow"
        className="min-w-0 flex-[1_1_100%] md:hidden"
      >
        <Disclosure className="border-y">
          <DisclosureTrigger className="flex min-h-12 items-center gap-2 px-3">
            <span className="text-xs leading-4 text-muted-foreground">
              {t("accountPages.menuButton")}
            </span>
            <span className="font-semibold">{t(`accountPages.${current}`)}</span>
            <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0" />
          </DisclosureTrigger>
          <ul className="m-0 flex list-none flex-col border-t p-0">
            <Entries current={current} t={t} entry="py-3" signOut={signOut} />
          </ul>
        </Disclosure>
      </nav>
      <nav
        aria-label={t("accountPages.menu")}
        data-slot="account-menu"
        className="hidden w-full min-w-0 flex-[0_1_240px] md:block"
      >
        <ul className={`m-0 flex list-none flex-col border-t p-0 ${signOut ? "" : "gap-0.5"}`}>
          <Entries current={current} t={t} entry="py-2.5" signOut={signOut} />
        </ul>
      </nav>
    </>
  );
}

const MAIN = "mx-auto flex w-full max-w-360 flex-col gap-6 px-4 pt-8 pb-16 md:px-8";
const ROW = "flex flex-wrap items-start gap-x-12 gap-y-6";

/**
 * An account page under the overview (the AccountPages boards): its trail, the menu, and the page
 * beside it. `crumb` is the page's own name in the trail (a hole's for an order's number).
 */
export function AccountPageFrame({
  section,
  crumb,
  t,
  children,
}: {
  section: AccountSection;
  crumb: ReactNode;
  t: Translate;
  children: ReactNode;
}) {
  return (
    <main data-template="account" data-account={section} className={MAIN}>
      <BackGuard />
      <BreadcrumbTrail
        label={t("accountPages.breadcrumb")}
        home={t("header.home")}
        crumbs={[{ key: "account", name: t("accountPages.account"), path: "/account" }]}
        current={crumb}
      />
      <div className={ROW}>
        <AccountNav current={section} t={t} signOut />
        <div data-slot="account-page" className="flex min-w-0 flex-[1_1_640px] flex-col gap-6">
          {children}
        </div>
      </div>
    </main>
  );
}

/** The overview's frame (the Account boards): no trail; its heading row comes from its hole. */
export function AccountOverviewFrame({ children }: { children: ReactNode }) {
  return (
    <main data-template="account" data-account="overview" className={MAIN}>
      <BackGuard />
      {children}
    </main>
  );
}

export const ACCOUNT_ROW = ROW;
