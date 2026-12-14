"use client";

import { ChevronDownIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";

import { cn } from "cn";

import { useTranslator } from "@/components/shell/locale-provider";
import { MENU_PLACEHOLDERS } from "@/components/header/menu-placeholders";
import { buttonVariants } from "@/components/ui/button-variants";
import { Placeholder, placeholderWidth } from "@/components/ui/placeholder";
import { Link } from "@/components/ui/link";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu";
import type { NavCategory } from "@/lib/catalog/types";
import type { ResolvedAction } from "@/blocks/shared/action-link";

/** A panel link: 20 px rows; headings in ink at weight 600, the rest in `muted-foreground`. */
const PANEL_LINK =
  "wrap-label transition-colors outline-none hover:text-foreground hover:underline focus-visible:focus-ring";

function Column({ children }: { children: ReactNode }) {
  return (
    <div data-slot="mega-column" className="flex min-w-0 flex-col gap-2.5">
      {children}
    </div>
  );
}

/**
 * One top category's panel ("Header · desktop · mega menu open"): the page frame's four columns,
 * "All {category}" first with the extra links of `storefront-nav-extra` under it, then one column per
 * child with its children under it, then the panel's promotion (P3-9; spec 04, section 2).
 */
function Panel({
  category,
  links,
  promo,
}: {
  category: NavCategory;
  links: readonly ResolvedAction[];
  promo: ReactNode;
}) {
  const t = useTranslator();
  return (
    <div className="mx-auto grid w-full max-w-360 grid-cols-4 gap-6 px-8 pt-6 pb-8">
      <Column>
        <NavigationMenuLink
          closeOnClick
          render={<Link href={category.path} prefetch="hover" />}
          className={cn(PANEL_LINK, "font-semibold")}
        >
          {t("header.allIn", { category: category.name })}
        </NavigationMenuLink>
        {links.map((link, index) => (
          <NavigationMenuLink
            key={index}
            closeOnClick
            render={<Link href={link.href} prefetch="hover" />}
            className={PANEL_LINK}
          >
            {link.label}
          </NavigationMenuLink>
        ))}
      </Column>
      {category.children.map((child) => (
        <Column key={child.uid}>
          <NavigationMenuLink
            closeOnClick
            render={<Link href={child.path} prefetch="hover" />}
            className={cn(PANEL_LINK, "font-semibold")}
          >
            {child.name}
          </NavigationMenuLink>
          {child.children.map((grandchild) => (
            <NavigationMenuLink
              key={grandchild.uid}
              closeOnClick
              render={<Link href={grandchild.path} prefetch="hover" />}
              className={cn(PANEL_LINK, "text-muted-foreground")}
            >
              {grandchild.name}
            </NavigationMenuLink>
          ))}
        </Column>
      ))}
      {promo}
    </div>
  );
}

/**
 * The desktop menu: a top category with menu children opens its panel across the header's width
 * with the overlay behind it; one without is a plain link. Base UI's navigation menu gives it the
 * disclosure pattern: Tab moves between entries, Enter, Space or the arrow keys open a panel,
 * Escape closes it and returns focus to its entry. Panels mount when opened, from the tree the page
 * already holds, so opening one sends no request.
 */
export function MegaMenu({
  categories,
  extraLinks,
  promos,
  className,
}: {
  /** Null while the menu is read: the row of entries, their names placeholders (D-113). */
  categories: readonly NavCategory[] | null;
  /** Each top category's extra links (`storefront-nav-extra`), by its uid. */
  extraLinks: Readonly<Record<string, readonly ResolvedAction[]>>;
  /** Each top category's promotion, rendered on the server (`MegaPromo`), by its uid. */
  promos: Readonly<Record<string, ReactNode>>;
  className?: string;
}) {
  const t = useTranslator();
  const root = useRef<HTMLElement>(null);
  // The shop frame's header layer (shop-frame.tsx), above the page; the body elsewhere.
  const layer = useRef<HTMLElement | null>(null);
  useEffect(() => {
    layer.current =
      root.current?.closest<HTMLElement>('[data-slot="header-layer"]') ?? document.body;
  }, []);
  if (categories === null) {
    return (
      <nav
        aria-label={t("header.navigation")}
        aria-busy="true"
        data-slot="mega-menu"
        className={className}
      >
        <ul aria-hidden="true" className="flex list-none flex-wrap items-center gap-x-1">
          {Array.from({ length: MENU_PLACEHOLDERS }, (_, index) => (
            <li key={index} className="min-w-0">
              <span className={buttonVariants({ variant: "ghost", size: "sm" })}>
                <Placeholder chars={placeholderWidth(index)} />
              </span>
            </li>
          ))}
        </ul>
      </nav>
    );
  }
  return (
    <NavigationMenu
      ref={root}
      anchor={() => root.current?.closest("header") ?? null}
      container={layer}
      aria-label={t("header.navigation")}
      data-slot="mega-menu"
      className={className}
    >
      <NavigationMenuList className="flex flex-wrap items-center gap-x-1">
        {categories.map((category) => (
          <NavigationMenuItem key={category.uid}>
            {category.children.length > 0 ? (
              <>
                <NavigationMenuTrigger className={buttonVariants({ variant: "ghost", size: "sm" })}>
                  {category.name}
                  <ChevronDownIcon aria-hidden="true" className="size-3.5" />
                </NavigationMenuTrigger>
                <NavigationMenuContent>
                  <Panel
                    category={category}
                    links={extraLinks[category.uid] ?? []}
                    promo={promos[category.uid] ?? null}
                  />
                </NavigationMenuContent>
              </>
            ) : (
              <NavigationMenuLink
                render={<Link href={category.path} />}
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                {category.name}
              </NavigationMenuLink>
            )}
          </NavigationMenuItem>
        ))}
      </NavigationMenuList>
    </NavigationMenu>
  );
}
