import { shippingAdapterFor } from "@/lib/checkout/shipping/registry";
import type { ShippingMethod } from "@/lib/checkout/shipping/types";

// One delivery method's label (spec 06 section 4.1): its shipping adapter's `MethodLabel` where the
// adapter has one, else Magento's carrier title above its method title, as the built-in adapter
// draws every method (the Checkout boards: "Free shipping", "Orders over $100").

export function ShippingMethodLabel({ method }: { method: ShippingMethod }) {
  const { MethodLabel } = shippingAdapterFor(method.carrierCode);
  if (MethodLabel) return <MethodLabel method={method} />;
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="font-medium">{method.carrierTitle}</span>
      {method.methodTitle && (
        <span className="text-xs leading-4 text-muted-foreground">{method.methodTitle}</span>
      )}
    </span>
  );
}
