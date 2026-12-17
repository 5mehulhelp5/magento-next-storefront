import { ShoppingBagIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "cn";

import { ContactForm } from "@/components/checkout/contact-form";
import { SummaryLines, SummaryTotals } from "@/components/checkout/order-summary";
import { SignInOffer } from "@/components/checkout/sign-in-offer";
import { Disclosure, DisclosureIcon, DisclosureTrigger } from "@/components/ui/disclosure";
import { buttonVariants } from "@/components/ui/button-variants";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Placeholder } from "@/components/ui/placeholder";
import type { CheckoutCart } from "@/lib/checkout/types";
import { formatMoney } from "@/lib/format/money";
import type { MoneyFormat } from "@/lib/format/money";
import type { Translate } from "@/lib/i18n/messages";

// The checkout's steps and order summary (the Checkout boards, spec 06 section 2): three steps that
// open in order, each a card with its number and title, and Magento's cart beside them (below the
// heading on phones, as a summary bar that opens). Every state is the quote's: this view is drawn
// from what Magento answers, at request time.

type StepState = "active" | "done" | "todo";

/**
 * The step's number in its 24 px circle: ink while active, outlined while still to come. Read with
 * its step ("2 Delivery"), as the boards name each step.
 */
function StepMark({ state, children }: { state: StepState; children: ReactNode }) {
  return (
    <span
      className={cn(
        "figure inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs",
        state === "active" && "bg-foreground text-background",
        state === "done" && "border border-foreground bg-background text-foreground",
        state === "todo" && "border border-input text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

function StepHead({ number, title, state }: { number: number; title: string; state: StepState }) {
  return (
    <div className="flex items-center gap-3 px-5 py-4">
      <StepMark state={state}>{number}</StepMark>
      <h2
        className={cn("heading m-0 text-lg leading-7", state === "todo" && "text-muted-foreground")}
      >
        {title}
      </h2>
    </div>
  );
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
  signedIn,
  botCheck,
  money,
  t,
}: {
  quote: CheckoutCart;
  signedIn: boolean;
  botCheck: boolean;
  money: MoneyFormat;
  t: Translate;
}) {
  return (
    <div data-slot="checkout" className="flex flex-col gap-6">
      <SummaryBar quote={quote} money={money} t={t} />
      <div className="flex flex-wrap items-start gap-x-12 gap-y-8">
        <ol
          data-slot="checkout-steps"
          className="m-0 flex min-w-0 flex-[1_1_560px] list-none flex-col gap-4 p-0"
        >
          <li data-slot="checkout-step" data-step="contact" className="border bg-card">
            <StepHead number={1} title={t("checkout.stepContact")} state="active" />
            {/* A customer's quote carries the account's address; the saved addresses are P6-5's. */}
            {!signedIn && (
              <div className="flex flex-col gap-5 p-5">
                <SignInOffer botCheck={botCheck}>
                  <ContactForm email={quote.email} />
                </SignInOffer>
              </div>
            )}
          </li>
          <li data-slot="checkout-step" data-step="delivery" className="border bg-card">
            <StepHead number={2} title={t("checkout.stepDelivery")} state="todo" />
          </li>
          <li data-slot="checkout-step" data-step="payment" className="border bg-card">
            <StepHead number={3} title={t("checkout.stepPayment")} state="todo" />
          </li>
        </ol>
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
 * the contact step's offer, e-mail field and Continue (disabled until the quote is read), and the
 * summary's heading; the lines follow with the quote (their count is not known).
 */
export function CheckoutFallback({ t }: { t: Translate }) {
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
