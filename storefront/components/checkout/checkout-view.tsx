import { ShoppingBagIcon } from "lucide-react";
import type { ReactNode } from "react";

import { AddressStepPlaceholder } from "@/components/checkout/address-step";
import { CheckoutSteps } from "@/components/checkout/checkout-steps";
import type { DeliveryQuote, PaymentQuote } from "@/components/checkout/checkout-steps";
import { AgreementText } from "@/components/checkout/agreement-text";
import { PaymentMethodLabel } from "@/components/checkout/payment-method-label";
import { ShippingMethodLabel } from "@/components/checkout/shipping-method-label";
import { SummaryLines, SummaryTotals } from "@/components/checkout/order-summary";
import { StepHead } from "@/components/checkout/step-head";
import { Disclosure, DisclosureIcon, DisclosureTrigger } from "@/components/ui/disclosure";
import { buttonVariants } from "@/components/ui/button-variants";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Placeholder } from "@/components/ui/placeholder";
import { paymentAdapterFor } from "@/lib/checkout/payment/registry";
import type { CheckoutCart } from "@/lib/checkout/types";
import type { AccountAddress } from "@/lib/customer/types";
import { formatMoney } from "@/lib/format/money";
import type { MoneyFormat } from "@/lib/format/money";
import type { Translate } from "@/lib/i18n/messages";
import type { PaymentSettings } from "@/lib/settings/types";
import type { AddressFormConfig } from "@/lib/store/types";

// The checkout's steps and order summary (the Checkout boards, spec 06 section 2): three steps that
// open in order, each a card with its number and title, and Magento's cart beside them (below the
// heading on phones, as a summary bar that opens). Every state is the quote's: this view is drawn
// from what Magento answers, at request time.

/**
 * The delivery step's methods with their labels and prices drawn here, on the server: a shipping
 * adapter's `MethodLabel` is a server component (spec 06 section 4.1), and every amount is
 * Magento's, formatted in the cart's currency.
 */
function deliveryQuote(quote: CheckoutCart, money: MoneyFormat, t: Translate): DeliveryQuote {
  const chosen = quote.shippingMethod;
  return {
    options: quote.shippingMethods.map((method) => ({
      carrierCode: method.carrierCode,
      methodCode: method.methodCode,
      label: <ShippingMethodLabel method={method} />,
      price: formatMoney(method.amount.value, money),
    })),
    selected: chosen && `${chosen.carrierCode}_${chosen.methodCode}`,
    done: chosen && {
      // The carrier's title, as the boards draw it; with its method's where the carrier offers two.
      title:
        quote.shippingMethods.filter((method) => method.carrierCode === chosen.carrierCode).length >
          1 && chosen.methodTitle
          ? t("checkout.deliveryMethodTitle", {
              carrier: chosen.carrierTitle,
              method: chosen.methodTitle,
            })
          : chosen.carrierTitle,
      price: formatMoney(chosen.amount.value, money),
    },
  };
}

/**
 * The payment step's methods (Magento's for the quote, those a registered adapter renders: spec 06
 * section 5), their labels drawn here on the server, the method chosen when the step opens (the
 * quote's, else Magento's first, as the boards draw the first chosen), the store's agreements and
 * Magento's grand total.
 */
function paymentQuote(
  quote: CheckoutCart,
  settings: PaymentSettings,
  money: MoneyFormat,
  t: Translate,
): PaymentQuote {
  const methods = quote.paymentMethods.filter((method) => {
    // Purchase order needs its PO number field, which no board draws yet (put to the owner, #69).
    if (method.code === "purchaseorder") return false;
    if (paymentAdapterFor(method.code)) return true;
    console.error("checkout: Magento offers a payment method no adapter renders", {
      code: method.code,
    });
    return false;
  });
  const chosen = methods.find((method) => method.code === quote.paymentMethod) ?? methods[0];
  return {
    options: methods.map((method) => ({
      code: method.code,
      label: <PaymentMethodLabel method={method} settings={settings} t={t} />,
    })),
    selected: chosen?.code ?? null,
    agreements: settings.agreements.map((agreement) => ({
      id: agreement.id,
      label: <AgreementText agreement={agreement} />,
    })),
    total: quote.cart.total === null ? null : formatMoney(quote.cart.total, money),
  };
}

function itemCount(t: Translate, quantity: number): string {
  return t(quantity === 1 ? "cart.countOne" : "cart.countOther", { count: quantity });
}

/** The phone's summary bar: "Order summary · 4 items" and the total; opened, the lines and totals. */
function SummaryBar({
  quote,
  money,
  t,
}: {
  quote: CheckoutCart;
  money: MoneyFormat;
  t: Translate;
}) {
  const { cart } = quote;
  return (
    <Disclosure
      data-slot="checkout-summary-bar"
      closed="hidden"
      className="border bg-card md:hidden"
    >
      <DisclosureTrigger className="flex items-center gap-2 px-3.5 py-3 font-medium">
        <ShoppingBagIcon aria-hidden="true" className="size-4 shrink-0" />
        <span>{t("checkout.summaryBar", { count: itemCount(t, cart.quantity) })}</span>
        <span className="figure ml-auto">
          {cart.total === null ? null : formatMoney(cart.total, money)}
        </span>
        <DisclosureIcon />
      </DisclosureTrigger>
      <div className="flex flex-col gap-2.5 px-3.5 pb-3.5">
        <SummaryLines cart={cart} compact money={money} t={t} />
        <SummaryTotals cart={cart} shipping={quote.shipping} compact money={money} t={t} />
      </div>
    </Disclosure>
  );
}

/** The aside beside the steps from md: the heading, the lines and Magento's totals. */
function SummaryAside({ children, t }: { children: ReactNode; t: Translate }) {
  return (
    <aside
      aria-labelledby="checkout-summary-title"
      data-slot="checkout-summary"
      className="hidden min-w-0 flex-[0_1_400px] flex-col gap-3 border bg-card p-5 md:flex"
    >
      <h2 id="checkout-summary-title" className="heading m-0 text-lg leading-7">
        {t("checkout.summary")}
      </h2>
      {children}
    </aside>
  );
}

export function CheckoutView({
  quote,
  tab,
  signedIn,
  addresses,
  addressForm,
  paymentSettings,
  botCheck,
  money,
  t,
}: {
  quote: CheckoutCart;
  /** The cart the page is drawn from, sealed, for the placement's actions (D-207). */
  tab: string;
  signedIn: boolean;
  addresses: readonly AccountAddress[];
  addressForm: AddressFormConfig;
  paymentSettings: PaymentSettings;
  botCheck: boolean;
  money: MoneyFormat;
  t: Translate;
}) {
  return (
    <div data-slot="checkout" className="flex flex-col gap-6">
      <SummaryBar quote={quote} money={money} t={t} />
      <div className="flex flex-wrap items-start gap-x-12 gap-y-8">
        <CheckoutSteps
          quote={{
            email: quote.email,
            isVirtual: quote.isVirtual,
            shippingAddress: quote.shippingAddress,
            billingAddress: quote.billingAddress,
          }}
          delivery={deliveryQuote(quote, money, t)}
          payment={paymentQuote(quote, paymentSettings, money, t)}
          tab={tab}
          signedIn={signedIn}
          addresses={addresses}
          config={addressForm}
          botCheck={botCheck}
        />
        <SummaryAside t={t}>
          <SummaryLines cart={quote.cart} compact={false} money={money} t={t} />
          <SummaryTotals
            cart={quote.cart}
            shipping={quote.shipping}
            compact={false}
            money={money}
            t={t}
          />
        </SummaryAside>
      </div>
    </div>
  );
}

/**
 * The checkout's placeholder while Magento reads the quote, drawn as a guest's checkout looks so
 * nothing moves when it arrives: the summary bar (its count and total unknown), the three steps with
 * the contact step's offer and the guest's form, inert until the quote is read (with no directory
 * data, the e-mail field and Continue alone), and the summary's heading; the lines follow with the
 * quote (their count is not known).
 */
export function CheckoutFallback({
  addressForm,
  t,
}: {
  addressForm: AddressFormConfig | null;
  t: Translate;
}) {
  return (
    <div data-slot="checkout" aria-busy="true" className="flex flex-col gap-6">
      <div className="border bg-card md:hidden">
        <div className="flex items-center gap-2 px-3.5 py-3 font-medium">
          <ShoppingBagIcon aria-hidden="true" className="size-4 shrink-0" />
          <span>{t("checkout.summary")}</span>
          <span className="figure ml-auto">
            <Placeholder chars={7} />
          </span>
          <DisclosureIcon />
        </div>
      </div>
      <div className="flex flex-wrap items-start gap-x-12 gap-y-8">
        <ol className="m-0 flex min-w-0 flex-[1_1_560px] list-none flex-col gap-4 p-0">
          <li className="border bg-card">
            {addressForm ? (
              <AddressStepPlaceholder config={addressForm} />
            ) : (
              <>
                <StepHead number={1} title={t("checkout.stepContact")} state="active" />
                <div className="flex flex-col gap-5 p-5">
                  <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted px-3 py-2.5">
                    <span>{t("checkout.haveAccount")}</span>
                    <span className="underline underline-offset-3">{t("checkout.signIn")}</span>
                    <span className="text-muted-foreground">{t("checkout.signInAfter")}</span>
                  </div>
                  <div className="flex flex-col gap-5">
                    <Field className="max-w-90">
                      <FieldLabel htmlFor="checkout-email-placeholder">
                        {t("checkout.email")}
                      </FieldLabel>
                      <Input id="checkout-email-placeholder" type="email" disabled />
                      <FieldDescription>{t("checkout.emailHelp")}</FieldDescription>
                    </Field>
                    <div>
                      <button
                        type="button"
                        disabled
                        className={buttonVariants({ variant: "secondary", size: "lg" })}
                      >
                        {t("checkout.continue")}
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </li>
          <li className="border bg-card">
            <StepHead number={2} title={t("checkout.stepDelivery")} state="todo" />
          </li>
          <li className="border bg-card">
            <StepHead number={3} title={t("checkout.stepPayment")} state="todo" />
          </li>
        </ol>
        <SummaryAside t={t}>
          <Placeholder chars={20} />
        </SummaryAside>
      </div>
    </div>
  );
}
