import type { PaymentMethod } from "@/lib/checkout/types";
import type { MessageKey, Translate } from "@/lib/i18n/messages";
import type { PaymentSettings } from "@/lib/settings/types";

// One payment method's label in step 3 (the boards `Checkout-payment` and `Checkout-payment-mobile`):
// Magento's title, and under it the line the boards draw for the demo's offline methods. The check /
// money order's instructions are Magento's own (spec 06 section 5.1); bank transfer and cash on
// delivery have none that GraphQL exposes, so none are shown.

/** The boards' line under a method, by Magento's code. */
const NOTES: Readonly<Record<string, MessageKey>> = {
  banktransfer: "checkout.paymentNoteBanktransfer",
  cashondelivery: "checkout.paymentNoteCashondelivery",
};

/** The boards' line under a method of that code, if it has one (the confirmation repeats it). */
export function paymentNote(code: string | null): MessageKey | null {
  return (code && NOTES[code]) || null;
}

export function PaymentMethodLabel({
  method,
  settings,
  t,
}: {
  method: PaymentMethod;
  settings: PaymentSettings;
  t: Translate;
}) {
  const note = NOTES[method.code];
  const instructions =
    method.code === "checkmo"
      ? [
          settings.checkPayableTo &&
            t("checkout.checkPayableTo", { name: settings.checkPayableTo }),
          settings.checkSendTo && t("checkout.checkSendTo", { address: settings.checkSendTo }),
        ].filter((line): line is string => Boolean(line))
      : [];
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="font-medium">{method.title}</span>
      {note && <span className="text-xs leading-4 text-muted-foreground">{t(note)}</span>}
      {instructions.map((line) => (
        <span key={line} className="whitespace-pre-line text-muted-foreground">
          {line}
        </span>
      ))}
    </span>
  );
}
