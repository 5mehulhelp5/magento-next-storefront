"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";

import { AddressStep, done as contactDone } from "@/components/checkout/address-step";
import type { AddressStepQuote } from "@/components/checkout/address-step";
import { DeliveryStep } from "@/components/checkout/delivery-step";
import type {
  DeliveryDone,
  DeliveryOption,
  DeliveryState,
} from "@/components/checkout/delivery-step";
import { PaymentStep } from "@/components/checkout/payment-step";
import type { PaymentAgreement, PaymentOption } from "@/components/checkout/payment-step";
import { useTranslator } from "@/components/shell/locale-provider";
import type { AccountAddress } from "@/lib/customer/types";
import type { AddressFormConfig } from "@/lib/store/types";

// The checkout's steps, which open in order (the Checkout boards; spec 06 section 2): the step open
// is the first the quote has not done, or one the shopper reopened with Change. Continue on step 1
// opens the delivery step (the owner, #67 point 6) while the page reads the quote again, which then
// holds Magento's methods for the address; a cart with only virtual or downloadable items has no
// delivery step, so its steps are "Contact and billing address" and "Payment and review" (#67
// point 5). The payment step opens once the steps before it are done (P6-7, #69).

type Open = "contact" | "delivery" | null;

/** The delivery part of the quote, as the server drew it. */
export type DeliveryQuote = {
  readonly options: readonly DeliveryOption[];
  /** The chosen method (`carrier_method`), or null. */
  readonly selected: string | null;
  /** The done step's line, or null while no method is chosen. */
  readonly done: DeliveryDone | null;
};

/** The payment part of the quote, as the server drew it. */
export type PaymentQuote = {
  readonly options: readonly PaymentOption[];
  /** The method chosen when the step opens. */
  readonly selected: string | null;
  readonly agreements: readonly PaymentAgreement[];
  /** Magento's grand total, formatted; null when Magento gave none. */
  readonly total: string | null;
};

/** Moves the keyboard focus to a step's heading (the owner, #68 point 14). */
function focusHeading(step: "contact" | "delivery" | "payment") {
  const heading = document.querySelector<HTMLElement>(
    `[data-slot="checkout-step"][data-step="${step}"] h2`,
  );
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus();
}

export function CheckoutSteps({
  quote,
  delivery,
  payment,
  tab,
  signedIn,
  addresses,
  config,
  botCheck,
}: {
  quote: AddressStepQuote;
  delivery: DeliveryQuote;
  payment: PaymentQuote;
  /** The cart the page is drawn from, sealed, for the placement's actions (D-207). */
  tab: string;
  signedIn: boolean;
  addresses: readonly AccountAddress[];
  config: AddressFormConfig;
  botCheck: boolean;
}) {
  const t = useTranslator();
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const deliveryDone = quote.isVirtual || delivery.selected !== null;
  const [open, setOpen] = useState<Open>(() =>
    !contactDone(quote) ? "contact" : deliveryDone ? null : "delivery",
  );
  // The step whose heading takes the focus once the page has read the quote after step 1.
  const focusNext = useRef<"delivery" | "payment" | null>(null);
  // After step 1's Continue, until the page has read the quote again, step 1 keeps its form with
  // Continue busy (the quote in hand is the one before the step), and the delivery step loads.
  const contactOpen = refreshing || open === "contact" || !contactDone(quote);
  const deliveryState: DeliveryState =
    refreshing && open === "delivery"
      ? "loading"
      : contactOpen
        ? "todo"
        : open === "delivery" || !deliveryDone
          ? "open"
          : "done";
  const paymentOpen = !contactOpen && (quote.isVirtual || deliveryState === "done");

  useEffect(() => {
    if (refreshing || !focusNext.current) return;
    focusHeading(focusNext.current);
    focusNext.current = null;
  }, [refreshing]);

  const advance = () => {
    const next = quote.isVirtual ? null : "delivery";
    focusNext.current = next ?? "payment";
    setOpen(next);
    startRefresh(() => router.refresh());
  };

  /** Change opens a step again: the button goes, so the focus moves to the step's heading. */
  const reopen = (step: "contact" | "delivery") => {
    flushSync(() => setOpen(step));
    focusHeading(step);
  };

  return (
    <>
      <ol
        data-slot="checkout-steps"
        className="m-0 flex min-w-0 flex-[1_1_560px] list-none flex-col gap-4 p-0"
      >
        <li data-slot="checkout-step" data-step="contact" className="border bg-card">
          <AddressStep
            quote={quote}
            signedIn={signedIn}
            addresses={addresses}
            config={config}
            botCheck={botCheck}
            open={contactOpen}
            busy={refreshing}
            onChange={() => reopen("contact")}
            onDone={advance}
          />
        </li>
        {!quote.isVirtual && (
          <li
            data-slot="checkout-step"
            data-step="delivery"
            data-state={deliveryState}
            className="border bg-card"
          >
            <DeliveryStep
              state={deliveryState}
              options={delivery.options}
              selected={delivery.selected}
              done={delivery.done}
              onChange={() => reopen("delivery")}
              onDone={() => {
                setOpen(null);
                focusHeading("payment");
              }}
            />
          </li>
        )}
        <li
          data-slot="checkout-step"
          data-step="payment"
          data-state={paymentOpen ? "open" : "todo"}
          className="border bg-card"
        >
          <PaymentStep
            state={paymentOpen ? "open" : "todo"}
            number={quote.isVirtual ? 2 : 3}
            options={payment.options}
            selected={payment.selected}
            agreements={payment.agreements}
            total={payment.total}
            tab={tab}
            botCheck={botCheck}
          />
        </li>
      </ol>
      {/* Read out when the delivery step starts loading: a live region there before its words,
          beside the list (out of the flow), which the boards draw without it. */}
      <p role="status" data-slot="checkout-status" className="sr-only">
        {deliveryState === "loading" ? t("checkout.deliveryFinding") : ""}
      </p>
    </>
  );
}
