import { addressInLines, addressOnOneLine } from "@/components/account/address-text";
import type { CheckoutAddress } from "@/lib/checkout/types";
import type { AccountAddress } from "@/lib/customer/types";

// The checkout's addresses in words (the Checkout boards): a done step's one line, and a saved
// address's lines in its choice. The region by its code where it has one ("Portland, OR 97204").

/** "Anna Berg, 24 Harbour Street, Portland, OR 97204, United States". */
export function checkoutAddressLine(address: CheckoutAddress, locale: string): string {
  return addressOnOneLine(
    { ...address, region: address.region?.code || address.region?.name || null },
    locale,
  );
}

/** "Anna Berg", "24 Harbour Street", "Portland, OR 97204, United States", one per line. */
export function savedAddressText(address: AccountAddress, locale: string): string {
  return addressInLines(
    { ...address, region: address.region?.code || address.region?.name || null },
    locale,
  );
}
