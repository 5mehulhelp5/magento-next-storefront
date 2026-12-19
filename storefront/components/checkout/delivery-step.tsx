"use client";

import { CircleAlertIcon, InfoIcon } from "lucide-react";
import { unstable_isUnrecognizedActionError, useRouter } from "next/navigation";
import { useId, useOptimistic, useState, useTransition } from "react";
import type { ReactNode } from "react";

import { continueFromQuote } from "@/components/checkout/address-step";
import { StepHead } from "@/components/checkout/step-head";
import { useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import { FieldError } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { Link } from "@/components/ui/link";
import { Placeholder } from "@/components/ui/placeholder";
import { RadioGroupItem } from "@/components/ui/radio-group";
import { Spinner } from "@/components/ui/spinner";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import { setCheckoutShippingMethod } from "@/lib/checkout/action";

// Step 2 of the checkout, "Delivery" (the boards `Checkout-delivery` and `Checkout-delivery-mobile`,
// and "delivery options loading" of "Checkout · steps 2 and 3 states"; spec 06 section 4): the
// methods Magento offers for the quote's shipping address, each a card with Magento's titles and
// amount, the chosen one set on the quote at once so the summary's shipping and total are Magento's;
// "No delivery to this address." when Magento offers none, with step 1's Change above it (spec 06
// section 8, case 6); and "Continue to payment", which closes the step. Done, it is one line, the
// method and its price, with Change. The labels are drawn on the server (a shipping adapter's
// `MethodLabel`, or Magento's titles), so this file only lays them out.

/** One of Magento's methods for the quote, its label and its price already drawn by the server. */
export type DeliveryOption = {
  readonly carrierCode: string;
  readonly methodCode: string;
  readonly label: ReactNode;
  readonly price: string;
};

export type DeliveryState = "todo" | "loading" | "open" | "done";

/** Where the help's link goes in its sentence. */
const CONTACT = "{contact}";

const keyOf = (method: { carrierCode: string; methodCode: string }) =>
  `${method.carrierCode}_${method.methodCode}`;

function DoneMark() {
  const t = useTranslator();
  return (
    <>
      <span aria-hidden="true">{t("checkout.stepDoneMark")}</span>
      <span className="sr-only">{t("checkout.stepDone")}</span>
    </>
  );
}

export function DeliveryStep({
  state,
  options,
  selected,
  done,
  onChange,
  onDone,
}: {
  state: DeliveryState;
  options: readonly DeliveryOption[];
  /** The quote's chosen method (`carrier_method`), or null. */
  selected: string | null;
  /** The done step's line: the chosen method's title and price. */
  done: string | null;
  /** "Change" on the done step. */
  onChange: () => void;
  /** "Continue to payment". */
  onDone: () => void;
}) {
  const t = useTranslator();
  if (state === "todo") {
    return <StepHead number={2} title={t("checkout.stepDelivery")} state="todo" />;
  }
  if (state === "done") {
    return (
      <>
        <StepHead
          number={<DoneMark />}
          title={t("checkout.stepDelivery")}
          state="done"
          action={
            <button
              type="button"
              className={textLinkVariants({ size: "sm", className: "ml-auto" })}
              onClick={onChange}
            >
              {t("checkout.change")}
            </button>
          }
        />
        <div data-slot="checkout-delivery-done" className="pr-5 pb-4 pl-14 text-muted-foreground">
          {done}
        </div>
      </>
    );
  }
  return (
    <>
      <StepHead number={2} title={t("checkout.stepDelivery")} state="active" />
      {state === "loading" ? (
        <DeliveryLoading />
      ) : (
        <DeliveryMethods options={options} selected={selected} onDone={onDone} />
      )}
    </>
  );
}

/**
 * While Magento runs the carriers for the address and the page reads them: the spinner's line and
 * two methods' cards, each its card's own view with its text not yet known (D-192).
 */
export function DeliveryLoading() {
  const t = useTranslator();
  return (
    <div
      data-slot="checkout-delivery-loading"
      aria-busy="true"
      className="flex flex-col gap-4 px-5 pb-5"
    >
      <p className="m-0 flex items-center gap-2">
        {/* The design system's spinner: a status whose words are read, beside the line's text. */}
        <span role="status" className="inline-flex text-muted-foreground">
          <Spinner />
          <span className="sr-only">{t("checkout.deliveryLoading")}</span>
        </span>
        {t("checkout.deliveryFinding")}
      </p>
      <div inert className="flex flex-col gap-2">
        {[13, 9].map((chars) => (
          <Label key={chars} variant="option">
            <RadioGroupItem />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="font-medium">
                <Placeholder chars={chars} />
              </span>
              <span className="text-xs leading-4 text-muted-foreground">
                <Placeholder chars={16} />
              </span>
            </span>
            <span className="figure font-medium">
              <Placeholder chars={5} />
            </span>
          </Label>
        ))}
      </div>
    </div>
  );
}

function DeliveryMethods({
  options,
  selected,
  onDone,
}: {
  options: readonly DeliveryOption[];
  selected: string | null;
  onDone: () => void;
}) {
  const t = useTranslator();
  const router = useRouter();
  const id = useId();
  const [pending, startTransition] = useTransition();
  const [chosen, choose] = useOptimistic(selected);
  const [error, setError] = useState<string | null>(null);

  if (options.length === 0) {
    return (
      <div data-slot="checkout-delivery-body" className="flex flex-col gap-4 px-5 pb-5">
        <div
          data-slot="checkout-no-delivery"
          className="flex items-start gap-2 rounded-lg border p-3"
        >
          <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <p className="m-0">
            <span className="font-medium">{t("checkout.noDelivery")}</span>{" "}
            <span className="text-muted-foreground">
              {t("checkout.noDeliveryHelp", { contact: CONTACT })
                .split(CONTACT)
                .flatMap((part, index) =>
                  index === 0
                    ? [part]
                    : [
                        <Link
                          key="contact"
                          href="/contact"
                          className={textLinkVariants({ className: "text-muted-foreground" })}
                        >
                          {t("checkout.contactUs")}
                        </Link>,
                        part,
                      ],
                )}
            </span>
          </p>
        </div>
      </div>
    );
  }

  const pick = (option: DeliveryOption) => {
    const key = keyOf(option);
    if (key === chosen) return;
    setError(null);
    startTransition(async () => {
      choose(key);
      try {
        const result = await setCheckoutShippingMethod({
          carrierCode: option.carrierCode,
          methodCode: option.methodCode,
        });
        if (result.ok) {
          startTransition(() => router.refresh());
          return;
        }
        if (result.reason === "gone") return continueFromQuote();
        if (result.reason === "invalid") {
          setError(t("checkout.methodGone"));
          startTransition(() => router.refresh());
          return;
        }
        setError(
          result.reason === "refused" && result.message
            ? result.message
            : t("checkout.methodUnavailable"),
        );
      } catch (caught) {
        if (unstable_isUnrecognizedActionError(caught)) return continueFromQuote();
        setError(t("checkout.methodUnavailable"));
      }
    });
  };

  return (
    <div data-slot="checkout-delivery-body" className="flex flex-col gap-4 px-5 pb-5">
      <fieldset
        data-slot="checkout-methods"
        aria-describedby={error ? `${id}-error` : undefined}
        className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0"
      >
        <legend className="sr-only">{t("checkout.shippingMethod")}</legend>
        {options.map((option) => {
          const key = keyOf(option);
          return (
            <Label key={key} variant="option" data-slot="checkout-method">
              <RadioGroupItem
                name={`${id}-method`}
                value={key}
                checked={chosen === key}
                onChange={() => pick(option)}
              />
              {option.label}
              <span className="figure font-medium">{option.price}</span>
            </Label>
          );
        })}
      </fieldset>
      {error && (
        <FieldError id={`${id}-error`} data-slot="checkout-delivery-error">
          <CircleAlertIcon aria-hidden="true" />
          <span>{error}</span>
        </FieldError>
      )}
      <div>
        <button
          type="button"
          disabled={pending || chosen === null}
          aria-busy={pending || undefined}
          className={buttonVariants({ variant: "secondary", size: "lg", busy: pending })}
          onClick={onDone}
        >
          {t("checkout.continuePayment")}
        </button>
      </div>
    </div>
  );
}
