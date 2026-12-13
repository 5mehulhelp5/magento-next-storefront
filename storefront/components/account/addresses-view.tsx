import { PlusIcon } from "lucide-react";

import { DeleteAddressButton } from "@/components/account/account-actions";
import { addressLines, addressName } from "@/components/account/address-text";
import { badgeVariants } from "@/components/ui/badge-variants";
import { buttonVariants } from "@/components/ui/button-variants";
import { Link } from "@/components/ui/link";
import { Placeholder } from "@/components/ui/placeholder";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import type { AccountAddress } from "@/lib/customer/types";
import type { Translate } from "@/lib/i18n/messages";

// "Account · addresses" (the AccountPages boards; spec 05 section 5): the address book as cards,
// the defaults marked, Edit, and Delete on every address that is not a default (Magento refuses to
// delete one). `addresses` null draws the hole's placeholder: three cards, its fixed count (D-123).

/** The placeholder's three cards, as the board draws a book: the two defaults, then another. */
const PLACEHOLDER: readonly (AccountAddress | null)[] = [null, null, null];
const PLACEHOLDER_BADGES = 2;

/** The default shipping address, then the default billing one, then the rest in Magento's order. */
function defaultsFirst(addresses: readonly AccountAddress[]): AccountAddress[] {
  const rank = (address: AccountAddress) =>
    address.defaultShipping ? 0 : address.defaultBilling ? 1 : 2;
  return [...addresses].sort((a, b) => rank(a) - rank(b));
}

/** The page's heading row: its title and Add an address (static, outside the hole). */
export function AddressesHeading({ t }: { t: Translate }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
      <h1 className="heading m-0 text-[32px] leading-[38px] wrap-label md:text-[44px] md:leading-[48px]">
        {t("accountPages.addresses")}
      </h1>
      <Link
        href="/account/addresses/new"
        prefetch="hover"
        className={buttonVariants({ variant: "secondary" })}
      >
        <PlusIcon aria-hidden="true" />
        {t("accountPages.addAddress")}
      </Link>
    </div>
  );
}

function Card({
  address,
  badge,
  t,
  locale,
}: {
  address: AccountAddress | null;
  /** The placeholder's badge row: a default's place. */
  badge: boolean;
  t: Translate;
  locale: string;
}) {
  const badges = address
    ? [
        address.defaultShipping && t("accountPages.defaultShippingBadge"),
        address.defaultBilling && t("accountPages.defaultBillingBadge"),
      ].filter((badge): badge is string => Boolean(badge))
    : [];
  const name = address ? addressName(address) : "";
  return (
    <div data-slot="address-card" className="flex flex-col gap-2 border bg-card p-4">
      <div className="flex flex-wrap gap-1.5">
        {badges.map((text) => (
          <span key={text} className={badgeVariants({ variant: "secondary" })}>
            {text}
          </span>
        ))}
        {!address && badge && (
          <span className={badgeVariants({ variant: "secondary" })}>
            <Placeholder chars={14} />
          </span>
        )}
      </div>
      <p className="m-0">
        {address ? (
          addressLines(address, locale).map((line, row) => (
            <span key={row} className="block wrap-label">
              {line}
            </span>
          ))
        ) : (
          <Placeholder chars={16} lines={4} />
        )}
      </p>
      <div className="mt-auto flex flex-wrap gap-x-4">
        {address ? (
          <>
            <Link
              href={`/account/addresses/${address.id}`}
              prefetch="hover"
              aria-label={t("accountPages.editLabel", { name })}
              className={textLinkVariants({ size: "sm" })}
            >
              {t("accountPages.edit")}
            </Link>
            {!address.defaultShipping && !address.defaultBilling && (
              <DeleteAddressButton uid={address.uid} name={name} />
            )}
          </>
        ) : (
          <span className="text-[13px]">
            <Placeholder chars={4} />
          </span>
        )}
      </div>
    </div>
  );
}

export function AddressesView({
  addresses,
  t,
  locale,
}: {
  addresses: readonly AccountAddress[] | null;
  t: Translate;
  locale: string;
}) {
  if (addresses && addresses.length === 0) {
    return (
      <div
        data-slot="addresses-empty"
        className="flex flex-col items-start gap-3 border bg-card px-6 py-8"
      >
        <h2 className="heading m-0 text-[20px] leading-7 wrap-label">
          {t("accountPages.addressesEmptyTitle")}
        </h2>
        <p className="m-0 text-muted-foreground">{t("accountPages.addressesEmptyBody")}</p>
      </div>
    );
  }
  const cards = addresses ? defaultsFirst(addresses) : PLACEHOLDER;
  return (
    <div
      data-slot="addresses"
      aria-busy={addresses ? undefined : true}
      className="grid grid-cols-1 gap-4 md:grid-cols-3"
    >
      {cards.map((address, index) => (
        <Card
          key={address?.id ?? index}
          address={address}
          badge={index < PLACEHOLDER_BADGES}
          t={t}
          locale={locale}
        />
      ))}
    </div>
  );
}
