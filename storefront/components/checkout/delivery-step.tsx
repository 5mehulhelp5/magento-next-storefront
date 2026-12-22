"use client";

import { CircleAlertIcon, InfoIcon } from "lucide-react";
import { unstable_isUnrecognizedActionError, useRouter } from "next/navigation";
import { useEffect, useId, useOptimistic, useRef, useState, useTransition } from "react";
import type { ReactNode } from "react";

import { continueFromQuote } from "@/components/checkout/address-step";
import { StepHead } from "@/components/checkout/step-head";
import { useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import { FieldError } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { Link } from "@/components/ui/link";
import { RadioGroupItem } from "@/components/ui/radio-group";
import { Placeholder } from "@/components/ui/placeholder";
import { Spinner } from "@/components/ui/spinner";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import { setCheckoutShippingMethod } from "@/lib/checkout/action";
import { useKeepFocus } from "@/lib/hooks/use-keep-focus";

// Step 2 of the checkout, "Delivery" (the boards `Checkout-delivery` and `Checkout-delivery-mobile`,
// and "delivery options loading" of "Checkout · steps 2 and 3 states"; spec 06 section 4): the
// methods Magento offers for the quote's shipping address, each a card with Magento's titles and
// amount, the chosen one set on the quote so the summary's shipping and total are Magento's;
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

/** The done step's line: the chosen method's title and its price, both drawn by the server. */
export type DeliveryDone = { readonly title: string; readonly price: string };

export type DeliveryState = "todo" | "loading" | "open" | "done";

/** Where the help's link goes in its sentence. */
const CONTACT = "{contact}";

/**
 * A choice made with the arrow keys is sent once the keys rest this long, so moving through the
 * methods sends one request for the method the shopper stops on; a pointer's choice is sent at once.
 */
export const KEYBOARD_CHOICE_MS = 600;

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
  /** Magento's methods; while loading, those of the address before (drawn dimmed), if any. */
  options: readonly DeliveryOption[];
  /** The quote's chosen method (`carrier_method`), or null. */
  selected: string | null;
  /** The done step's line, or null while no method is chosen. */
  done: DeliveryDone | null;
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
          {done && (
            <>
              {done.title} · <span className="figure">{done.price}</span>
            </>
          )}
        </div>
      </>
    );
  }
  return (
    <>
      <StepHead number={2} title={t("checkout.stepDelivery")} state="active" />
      {state === "loading" ? (
        options.length > 0 ? (
          <DeliveryReloading options={options} selected={selected} />
        ) : (
          <DeliveryLoading />
        )
      ) : (
        <DeliveryMethods options={options} selected={selected} onDone={onDone} />
      )}
    </>
  );
}

/** The loading line: the design system's spinner, a status whose words are read, and the text. */
function LoadingLine() {
  const t = useTranslator();
  return (
    <p className="m-0 flex items-center gap-2">
      <span role="status" className="inline-flex text-muted-foreground">
        <Spinner />
        <span className="sr-only">{t("checkout.deliveryLoading")}</span>
      </span>
      {t("checkout.deliveryFinding")}
    </p>
  );
}

/** The two placeholder methods' text widths, in characters: title, method name, price (D-192). */
const LOADING_CARDS = [
  { title: 9, sub: 11, price: 5 },
  { title: 7, sub: 6, price: 5 },
] as const;

/**
 * While Magento runs the carriers for the address and the page reads them: the spinner's line and
 * two methods' cards, each its card's own view with its text not yet known (D-192), as "Checkout ·
 * steps 2 and 3 states" draws them (the owner, #68 point 3).
 */
export function DeliveryLoading() {
  return (
    <div
      data-slot="checkout-delivery-loading"
      aria-busy="true"
      className="flex flex-col gap-2.5 px-5 pb-5"
    >
      <LoadingLine />
      <div inert className="flex flex-col gap-2">
        {LOADING_CARDS.map((card) => (
          // The board draws these radios disabled but not dimmed: the design system dims a disabled
          // radio's label only when it asks to (`nl-check.is-disabled`), so both dims are undone.
          <Label
            key={card.title}
            variant="option"
            className="has-disabled:cursor-default has-disabled:opacity-100"
          >
            <RadioGroupItem disabled className="*:peer-disabled:opacity-100" />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="font-medium">
                <Placeholder chars={card.title} />
              </span>
              <span className="text-xs leading-4 text-muted-foreground">
                <Placeholder chars={card.sub} />
              </span>
            </span>
            <span className="figure font-medium">
              <Placeholder chars={card.price} />
            </span>
          </Label>
        ))}
      </div>
    </div>
  );
}

/**
 * After a changed address, while Magento runs the carriers for it: the methods of the address
 * before stay, dimmed and out of reach ("the old rows stay dimmed if the address changes", the
 * loading panel's note), under the spinner's line.
 */
function DeliveryReloading({
  options,
  selected,
}: {
  options: readonly DeliveryOption[];
  selected: string | null;
}) {
  return (
    <div
      data-slot="checkout-delivery-loading"
      aria-busy="true"
      className="flex flex-col gap-2.5 px-5 pb-5"
    >
      <LoadingLine />
      <div inert className="flex flex-col gap-2 opacity-50">
        {options.map((option) => (
          <Label key={keyOf(option)} variant="option">
            <RadioGroupItem checked={selected === keyOf(option)} readOnly />
            {option.label}
            <span className="figure font-medium">{option.price}</span>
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
  useKeepFocus(pending);
  const [sent, choose] = useOptimistic(selected);
  // A choice made with the keys, not sent yet (`KEYBOARD_CHOICE_MS`).
  const [draft, setDraft] = useState<DeliveryOption | null>(null);
  const timer = useRef<number | null>(null);
  const pointer = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const chosen = draft ? keyOf(draft) : sent;

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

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
              {t("checkout.noDeliveryHelp")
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

  /** Sets the method on the quote; `then` runs once Magento has it. */
  const send = (option: DeliveryOption, then?: () => void) => {
    setError(null);
    startTransition(async () => {
      setDraft(null);
      choose(keyOf(option));
      try {
        const result = await setCheckoutShippingMethod({
          carrierCode: option.carrierCode,
          methodCode: option.methodCode,
        });
        if (result.ok) {
          // Closing the step waits for the quote it shows, read in the same transition.
          startTransition(() => {
            router.refresh();
            then?.();
          });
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

  const cancelTimer = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };

  const pick = (option: DeliveryOption) => {
    const key = keyOf(option);
    cancelTimer();
    const byPointer = pointer.current;
    pointer.current = false;
    if (byPointer) {
      setDraft(null);
      if (key !== sent) send(option);
      return;
    }
    // The arrow keys: the radio moves at once, the quote once the keys rest.
    if (key === sent) {
      setDraft(null);
      return;
    }
    setDraft(option);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      send(option);
    }, KEYBOARD_CHOICE_MS);
  };

  const proceed = () => {
    if (draft) {
      // A keyboard choice not sent yet goes first; the step closes once Magento has it.
      cancelTimer();
      send(draft, onDone);
      return;
    }
    if (chosen === null) {
      setError(t("checkout.methodRequired"));
      return;
    }
    onDone();
  };

  return (
    <div data-slot="checkout-delivery-body" className="flex flex-col gap-4 px-5 pb-5">
      <fieldset
        data-slot="checkout-methods"
        aria-describedby={error ? `${id}-error` : undefined}
        aria-invalid={error ? true : undefined}
        className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0"
      >
        <legend className="sr-only">{t("checkout.shippingMethod")}</legend>
        {options.map((option) => {
          const key = keyOf(option);
          return (
            <Label
              key={key}
              variant="option"
              data-slot="checkout-method"
              onPointerDown={() => {
                pointer.current = true;
              }}
            >
              <RadioGroupItem
                name={`${id}-method`}
                value={key}
                checked={chosen === key}
                onChange={() => pick(option)}
                onKeyDown={() => {
                  // A key after a pointer that changed nothing (the chosen card, a drag off).
                  pointer.current = false;
                }}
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
          disabled={pending}
          aria-busy={pending || undefined}
          className={buttonVariants({ variant: "secondary", size: "lg", busy: pending })}
          onClick={proceed}
        >
          {t("checkout.continuePayment")}
        </button>
      </div>
    </div>
  );
}
