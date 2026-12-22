"use client";

import { ChevronRightIcon } from "lucide-react";
import { useId, useRef, useState } from "react";
import type { MouseEvent } from "react";

import { cn } from "cn";

import { SignOutButton } from "@/components/account/sign-out-button";
import { useTranslator } from "@/components/shell/locale-provider";
import { Wordmark } from "@/components/shell/wordmark";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { DisclosureIcon, disclosureTriggerVariants } from "@/components/ui/disclosure";
import { Link } from "@/components/ui/link";
import { Sheet, SheetCloseButton, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import type { ResolvedAction } from "@/blocks/shared/action-link";
import type { NavCategory } from "@/lib/catalog/types";
import { loadAccountSummary } from "@/lib/customer/action";
import type { AccountSummary } from "@/lib/customer/types";

/** A link inside an open entry: 20 px rows, 10 px apart. */
const SUBLINK =
  "wrap-label transition-colors outline-none hover:text-foreground hover:underline focus-visible:focus-ring";

/** The menu icon as the design system draws it (three 16 px lines, 6 px apart). */
function MenuIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-5"
    >
      <path d="M4 6h16" />
      <path d="M4 12h16" />
      <path d="M4 18h16" />
    </svg>
  );
}

/**
 * The links under a top category: each child, and after a child with children its own children,
 * so every category in the menu stays reachable on phones. The board draws a child with children
 * by its children alone; the link stays (#271, D-097; spec 11 section 1, item 4).
 */
export function drawerLinks(category: NavCategory): NavCategory[] {
  return category.children.flatMap((child) => [child, ...child.children]);
}

function Entry({
  category,
  extraLinks,
  close,
}: {
  category: NavCategory;
  extraLinks: readonly ResolvedAction[];
  close: (event: MouseEvent) => void;
}) {
  const t = useTranslator();
  const [open, setOpen] = useState(false);
  const panel = useId();
  return (
    <li className="border-b">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => setOpen((wasOpen) => !wasOpen)}
        // The Disclosure's row look on a button, for its aria-expanded (spec 07 section 4, Disclosure).
        className={disclosureTriggerVariants({ look: "row" })}
      >
        {category.name}
        <DisclosureIcon turn="down" />
      </button>
      <ul id={panel} hidden={!open} className="flex flex-col gap-2.5 pt-1 pr-4 pb-3 pl-7">
        <li>
          <Link
            href={category.path}
            prefetch="hover"
            onClick={close}
            className={cn(SUBLINK, "font-medium")}
          >
            {t("header.allIn", { category: category.name })}
          </Link>
        </li>
        {extraLinks.map((link, index) => (
          <li key={`extra-${index}`} data-slot="drawer-extra-link">
            <Link href={link.href} prefetch="hover" onClick={close} className={SUBLINK}>
              {link.label}
            </Link>
          </li>
        ))}
        {drawerLinks(category).map((link) => (
          <li
            key={link.uid}
            data-slot={link.children.length > 0 ? "drawer-parent-link" : undefined}
          >
            <Link
              href={link.path}
              prefetch="hover"
              onClick={close}
              className={cn(SUBLINK, "text-muted-foreground")}
            >
              {link.name}
            </Link>
          </li>
        ))}
      </ul>
    </li>
  );
}

/**
 * The drawer's foot: for a guest, Sign in, Create account and Find a guest order; signed in, the
 * customer's name and the account's links with Sign out ("Menu drawer · mobile · signed in"). The
 * name is customer data, so it is read by the browser (`loadAccountSummary`) when the menu is first
 * pointed at or opened, never rendered into the static page (spec 00 rule 1). Until it answers the
 * guest's foot holds its place, unseen.
 */
function DrawerFoot({
  account,
  close,
}: {
  account: AccountSummary | null;
  close: (event: MouseEvent) => void;
}) {
  const t = useTranslator();
  return (
    <div
      data-slot="drawer-foot"
      aria-busy={account === null ? "true" : undefined}
      className="flex flex-col gap-2 border-t bg-muted px-4 py-3.5"
    >
      {account?.signedIn ? (
        <>
          <span className="font-semibold wrap-label">{account.name}</span>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            <Link href="/account" prefetch="hover" onClick={close} className={textLinkVariants()}>
              {t("account.menuAccount")}
            </Link>
            <Link
              href="/account/orders"
              prefetch="hover"
              onClick={close}
              className={textLinkVariants()}
            >
              {t("account.menuOrders")}
            </Link>
            <Link
              href="/account/wishlist"
              prefetch="hover"
              onClick={close}
              className={textLinkVariants()}
            >
              {t("account.menuWishlist")}
            </Link>
            <SignOutButton className={textLinkVariants()} />
          </div>
        </>
      ) : (
        <div className={cn("contents", account === null && "invisible")}>
          <div className="flex gap-2">
            <Link
              href="/sign-in"
              prefetch="hover"
              onClick={close}
              className={buttonVariants({ variant: "secondary" })}
            >
              {t("account.signIn")}
            </Link>
            <Link
              href="/register"
              prefetch="hover"
              onClick={close}
              className={buttonVariants({ variant: "outline" })}
            >
              {t("account.createAccount")}
            </Link>
          </div>
          <Link
            href="/sales/guest/view"
            prefetch="hover"
            onClick={close}
            className={textLinkVariants()}
          >
            {t("account.findGuestOrder")}
          </Link>
        </div>
      )}
    </div>
  );
}

/**
 * The menu below the desktop breakpoint ("Menu drawer · mobile · guest"): a drawer from the start
 * edge with the shop's name, one row per top category (a category with children opens its links in
 * place, one without is a link), and its foot (`DrawerFoot`). The drawer traps focus while open and returns it to its button
 * when closed; following a link closes it, because a client navigation keeps the layout mounted.
 */
export function MobileNav({
  categories,
  extraLinks,
  shopName,
  className,
}: {
  /** Null while the menu is read: the menu button, which opens nothing until it arrives (D-113). */
  categories: readonly NavCategory[] | null;
  /** Each top category's extra links (`storefront-nav-extra`), shown after "All {category}". */
  extraLinks: Readonly<Record<string, readonly ResolvedAction[]>>;
  shopName: string | null;
  className?: string;
}) {
  const t = useTranslator();
  const [open, setOpen] = useState(false);
  const [account, setAccount] = useState<AccountSummary | null>(null);
  const loading = useRef(false);
  const loadAccount = () => {
    if (loading.current) return;
    loading.current = true;
    loadAccountSummary()
      .then(setAccount)
      .catch(() => setAccount({ signedIn: false }));
  };
  // A modified or middle click opens a new tab and leaves this page where it is.
  const close = (event: MouseEvent) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    setOpen(false);
  };
  if (categories === null) {
    return (
      <Button
        variant="ghost"
        size="icon"
        disabled
        aria-busy="true"
        data-slot="mobile-nav-trigger-placeholder"
        className={className}
      >
        <MenuIcon />
        <span className="sr-only">{t("header.menu")}</span>
      </Button>
    );
  }
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={<Button variant="ghost" size="icon" className={className} />}
        data-slot="mobile-nav-trigger"
        onPointerEnter={loadAccount}
        onFocus={loadAccount}
        onClick={loadAccount}
      >
        <MenuIcon />
        <span className="sr-only">{t("header.menu")}</span>
      </SheetTrigger>
      <SheetContent
        side="left"
        aria-label={t("header.menu")}
        className="gap-0 data-[side=left]:w-[88%] data-[side=left]:max-w-90 data-[side=left]:border-r-0 data-[side=left]:sm:max-w-90"
      >
        <div className="flex items-center gap-2 border-b py-2.5 pr-3 pl-4">
          {shopName && (
            <span className="min-w-0 truncate">
              <Wordmark>{shopName}</Wordmark>
            </span>
          )}
          <SheetCloseButton label={t("header.closeMenu")} />
        </div>
        <nav
          aria-label={t("header.navigation")}
          className="min-h-0 flex-1 overflow-y-auto"
          data-slot="mobile-nav"
        >
          <ul>
            {categories.map((category) =>
              category.children.length > 0 ? (
                <Entry
                  key={category.uid}
                  category={category}
                  extraLinks={extraLinks[category.uid] ?? []}
                  close={close}
                />
              ) : (
                <li key={category.uid} className="border-b">
                  {/* A category without children: a link drawn as the same row as the others. */}
                  <Link
                    href={category.path}
                    prefetch="hover"
                    onClick={close}
                    className={disclosureTriggerVariants({ look: "row" })}
                  >
                    {category.name}
                    <ChevronRightIcon aria-hidden="true" />
                  </Link>
                </li>
              ),
            )}
          </ul>
        </nav>
        <DrawerFoot account={account} close={close} />
      </SheetContent>
    </Sheet>
  );
}
