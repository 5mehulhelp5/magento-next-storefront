import { CheckoutHeader } from "@/components/checkout/checkout-header";
import { storeChrome, storeFromRootParams } from "@/lib/store/root";

// The checkout's frame (spec 06 section 2; the Checkout boards): the reduced header and no footer,
// so the shopper's way out is "Back to cart". Nothing here reads the request: the page's static
// shell holds it.
export default async function CheckoutLayout({ children }: LayoutProps<"/[store]">) {
  const chrome = await storeChrome(await storeFromRootParams());
  return (
    <div className="flex min-h-dvh flex-col">
      <CheckoutHeader chrome={chrome} />
      <div className="flex-1">{children}</div>
    </div>
  );
}
