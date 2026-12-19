import { DeliveryLoading } from "@/components/checkout/delivery-step";

// The canvas's "Checkout · steps 2 and 3 states" (design/manifest.ts, spec 11; P6-6): its first
// panel, "delivery options loading", the real delivery step's loading body (`DeliveryLoading`) in
// the board's frame and with its note's words. The step's own side padding is the panel's here
// (stripped: the panel draws the body alone). The other panels are the payment step's (P6-7, #69)
// and are not drawn here.

export const ensureStatic = "navigation";

export default function CheckoutDeliveryStatesFixture() {
  return (
    <main data-template="checkout-delivery-states" className="flex w-full flex-col gap-4 p-4">
      <h1 className="heading m-0 text-[20px] leading-7">
        Steps 2 and 3 states: loading, payment errors, summary
      </h1>
      <section
        data-slot="states-delivery-loading"
        className="flex flex-col gap-2.5 border bg-card p-4 [&>[data-slot=checkout-delivery-loading]]:p-0"
      >
        <p className="figure m-0 text-xs leading-5 text-muted-foreground">
          delivery options loading
        </p>
        <DeliveryLoading />
      </section>
    </main>
  );
}
