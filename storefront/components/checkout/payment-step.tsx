"use client";

import { CircleAlertIcon } from "lucide-react";
import { unstable_isUnrecognizedActionError } from "next/navigation";
import { useEffect, useEffectEvent, useId, useState, useTransition } from "react";
import type { ReactNode } from "react";

import { continueFromQuote } from "@/components/checkout/address-step";
import { PlacementNote } from "@/components/checkout/placement-note";
import type { PlacementNoteState } from "@/components/checkout/placement-note";
import { StepHead } from "@/components/checkout/step-head";
import { leave } from "@/components/forms/server-form";
import { botIdGuard } from "@/components/shell/bot-id";
import { useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldError } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { RadioGroupItem } from "@/components/ui/radio-group";
import { checkoutPlacementStatus, placeCheckoutOrder } from "@/lib/checkout/action";
import type { PlacementResult } from "@/lib/checkout/types";
import { useKeepFocus } from "@/lib/hooks/use-keep-focus";

// Step 3 of the checkout, "Payment and review" (the boards `Checkout-payment` and
// `Checkout-payment-mobile`, and `Checkout-placement-states`; spec 06 sections 5 and 5.2): the
// payment methods Magento offers for the quote, each a card drawn by the server; the agreements to
// tick; "Place order"; and what Magento will take. Place order goes to the placement action, which
// sends `placeOrder` once under the cart's lock; while an attempt is in progress, or its outcome is
// unknown, the step shows its state with the button disabled, and asks the action where it stands
// every few seconds until the order is found (spec 06 section 5.2), never placing it again.

/** One of Magento's methods for the quote, its label drawn by the server. */
export type PaymentOption = { readonly code: string; readonly label: ReactNode };

/** An agreement to tick: its ID, and its words drawn by the server (`AgreementText`). */
export type PaymentAgreement = { readonly id: number; readonly label: ReactNode };

/** How often the page asks where a placement stands while it is in progress or unknown. */
export const PLACEMENT_POLL_MS = 3_000;

/** The step's placement: a note's state, or `leaving` for the confirmation once it is placed. */
type Placement = PlacementNoteState | { readonly kind: "leaving" } | null;

/** The note a placement shows: leaving keeps "Placing your order…" until the page goes. */
const noteOf = (placement: Placement): PlacementNoteState | null =>
  placement?.kind === "leaving" ? { kind: "placing" } : placement;

/** The placement's answer as the step shows it; `next` once the order is placed. */
function shown(result: PlacementResult, t: ReturnType<typeof useTranslator>): Placement {
  if (result.ok) return { kind: "leaving" };
  switch (result.reason) {
    case "pending":
      return { kind: result.state };
    case "failed":
      return { kind: "failed", message: result.message };
    case "refused":
      return { kind: "failed", message: result.message || null };
    case "busy":
      return { kind: "busy" };
    case "bot":
      return { kind: "error", message: t("checkout.placeBot") };
    case "unavailable":
      return { kind: "error", message: t("checkout.placeUnavailable") };
    default:
      return null;
  }
}

/**
 * Asks where the placement stands while it is in progress or unknown, and leaves for the
 * confirmation once the order is found. Shared by the step and the page that resumes a placement.
 */
function usePlacementWatch(
  placement: Placement,
  /** The cart the page was drawn from, sealed (D-207). */
  tab: string,
  onAnswer: (result: PlacementResult) => Promise<void> | void,
  /** Ask at once, not after the usual pause (an order the page knows is placed). */
  immediate = false,
) {
  const answered = useEffectEvent(onAnswer);
  // The latest render's: a new seal of the same cart must not start the wait again.
  const status = useEffectEvent(() => checkoutPlacementStatus({ tab }));
  const waiting = placement?.kind === "placing" || placement?.kind === "unknown";
  useEffect(() => {
    if (!waiting) return;
    let stopped = false;
    let timer = 0;
    const ask = async () => {
      try {
        const result = await status();
        if (!stopped) await answered(result);
      } catch (error) {
        if (unstable_isUnrecognizedActionError(error)) return continueFromQuote();
      }
      if (!stopped) timer = window.setTimeout(ask, PLACEMENT_POLL_MS);
    };
    timer = window.setTimeout(ask, immediate ? 0 : PLACEMENT_POLL_MS);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [waiting, immediate]);
}

/**
 * "Place order" (the boards): disabled and reading "Placing order…" while an attempt is sent or
 * placing, disabled as "Place order" while its outcome is confirmed.
 */
export function PlaceOrderButton({
  state,
  onClick,
}: {
  state: "idle" | "placing" | "confirming";
  onClick?: () => void;
}) {
  const t = useTranslator();
  return (
    <button
      type="button"
      data-slot="checkout-place-order"
      disabled={state !== "idle"}
      aria-busy={state === "placing" || undefined}
      className={buttonVariants({ size: "lg" })}
      onClick={onClick}
    >
      {state === "placing" ? t("checkout.placingOrder") : t("checkout.placeOrder")}
    </button>
  );
}

/** The button's state for a placement (and an attempt being sent). */
function buttonState(placement: Placement, sending: boolean): "idle" | "placing" | "confirming" {
  if (sending || placement?.kind === "placing" || placement?.kind === "leaving") return "placing";
  return placement?.kind === "unknown" ? "confirming" : "idle";
}

export function PaymentStep({
  state,
  number,
  options,
  selected,
  agreements,
  total,
  tab,
  botCheck,
}: {
  state: "todo" | "open";
  number: number;
  options: readonly PaymentOption[];
  /** The method chosen when the step opens: the quote's, else Magento's first. */
  selected: string | null;
  agreements: readonly PaymentAgreement[];
  /** Magento's grand total, formatted; null when Magento gave none. */
  total: string | null;
  /** The cart the page was drawn from, sealed (D-207). */
  tab: string;
  botCheck: boolean;
}) {
  const t = useTranslator();
  // One tree for both states, so the heading the focus moves to stays the same element.
  return (
    <>
      <StepHead
        number={number}
        title={t("checkout.stepPayment")}
        state={state === "open" ? "active" : "todo"}
      />
      {state === "open" && (
        <PaymentBody
          options={options}
          selected={selected}
          agreements={agreements}
          total={total}
          tab={tab}
          botCheck={botCheck}
        />
      )}
    </>
  );
}

function PaymentBody({
  options,
  selected,
  agreements,
  total,
  tab,
  botCheck,
}: {
  options: readonly PaymentOption[];
  selected: string | null;
  agreements: readonly PaymentAgreement[];
  total: string | null;
  /** The cart the page was drawn from, sealed (D-207). */
  tab: string;
  botCheck: boolean;
}) {
  const t = useTranslator();
  const id = useId();
  const [method, setMethod] = useState(selected);
  const [ticked, setTicked] = useState<ReadonlySet<number>>(() => new Set());
  const [methodError, setMethodError] = useState(false);
  const [agreementError, setAgreementError] = useState(false);
  const [placement, setPlacement] = useState<Placement>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (botCheck) void botIdGuard().start();
  }, [botCheck]);

  const answer = async (result: PlacementResult) => {
    if (result.ok) {
      setPlacement({ kind: "leaving" });
      return leave(result.next);
    }
    if (result.reason === "gone" || (result.reason === "invalid" && result.field === "steps")) {
      return continueFromQuote();
    }
    if (result.reason === "invalid") {
      if (result.field === "agreements") setAgreementError(true);
      else setMethodError(true);
      setPlacement(null);
      return;
    }
    setPlacement(shown(result, t));
  };

  usePlacementWatch(placement, tab, answer);

  const place = () => {
    const missingMethod = method === null || !options.some((option) => option.code === method);
    const missingAgreement = agreements.some((agreement) => !ticked.has(agreement.id));
    setMethodError(missingMethod);
    setAgreementError(missingAgreement);
    if (missingMethod || missingAgreement || method === null) return;
    setPlacement(null);
    startTransition(async () => {
      const request = () =>
        placeCheckoutOrder({ payment: { code: method }, agreements: [...ticked], tab });
      try {
        await answer(await (botCheck ? botIdGuard().send(request) : request()));
      } catch (error) {
        if (unstable_isUnrecognizedActionError(error)) return continueFromQuote();
        // The answer was lost on its way back: where the placement stands is asked next.
        setPlacement({ kind: "unknown" });
      }
    });
  };

  // While the attempt is sent, the board's "placing" state: its note and the disabled button.
  const note = pending && placement === null ? ({ kind: "placing" } as const) : noteOf(placement);
  const locked =
    pending ||
    placement?.kind === "placing" ||
    placement?.kind === "unknown" ||
    placement?.kind === "leaving";
  useKeepFocus(locked);

  return (
    <div data-slot="checkout-payment-body" className="flex flex-col gap-4 px-5 pb-5">
      {options.length === 0 ? (
        <p data-slot="checkout-no-payment" className="m-0">
          {t("checkout.noPayment")}
        </p>
      ) : (
        <fieldset
          data-slot="checkout-payment-methods"
          disabled={locked}
          aria-describedby={methodError ? `${id}-method-error` : undefined}
          aria-invalid={methodError || undefined}
          className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0"
        >
          <legend className="sr-only">{t("checkout.paymentMethod")}</legend>
          {options.map((option) => (
            <Label key={option.code} variant="option" data-slot="checkout-payment-method">
              <RadioGroupItem
                name={`${id}-method`}
                value={option.code}
                checked={method === option.code}
                onChange={() => {
                  setMethod(option.code);
                  setMethodError(false);
                }}
              />
              {option.label}
            </Label>
          ))}
        </fieldset>
      )}
      {methodError && (
        <FieldError id={`${id}-method-error`}>
          <CircleAlertIcon aria-hidden="true" />
          <span>{t("checkout.paymentRequired")}</span>
        </FieldError>
      )}
      {agreements.length > 0 && (
        <div
          data-slot="checkout-agreements"
          className="flex flex-col gap-2 border-t pt-3"
          aria-describedby={agreementError ? `${id}-agreement-error` : undefined}
        >
          {agreements.map((agreement) => (
            <Label key={agreement.id} variant="choice">
              <Checkbox
                checked={ticked.has(agreement.id)}
                disabled={locked}
                aria-invalid={(agreementError && !ticked.has(agreement.id)) || undefined}
                onChange={(event) => {
                  const next = new Set(ticked);
                  if (event.target.checked) next.add(agreement.id);
                  else next.delete(agreement.id);
                  setTicked(next);
                  if (agreements.every((each) => next.has(each.id))) setAgreementError(false);
                }}
              />
              {/* The design system's `nl-check-text`: a flex box, 8 px between its parts. */}
              <span className="flex min-w-0 flex-1 justify-between gap-2">{agreement.label}</span>
            </Label>
          ))}
          {agreementError && (
            <FieldError id={`${id}-agreement-error`}>
              <CircleAlertIcon aria-hidden="true" />
              <span>{t("checkout.agreementRequired")}</span>
            </FieldError>
          )}
        </div>
      )}
      {note && <PlacementNote state={note} />}
      <PlaceOrderButton state={buttonState(placement, pending)} onClick={place} />
      {total && (
        <p data-slot="checkout-you-pay" className="m-0 text-xs leading-4 text-muted-foreground">
          {t("checkout.youPay", { total: "\u0000" })
            .split("\u0000")
            .flatMap((part, index) =>
              index === 0
                ? [part]
                : [
                    <span key="total" className="figure">
                      {total}
                    </span>,
                    part,
                  ],
            )}
        </p>
      )}
    </div>
  );
}

/**
 * The checkout after a reload while the cart's order is being placed, or was placed without the
 * page hearing of it (spec 06 section 5.2): the placement's note and the disabled button, asking
 * where it stands until the order is found.
 */
export function PlacementResume({
  state,
  tab,
}: {
  state: "placing" | "unknown" | "placed";
  /** The cart whose placement it is, sealed (D-207). */
  tab: string;
}) {
  const [placement, setPlacement] = useState<Placement>({
    kind: state === "unknown" ? "unknown" : "placing",
  });
  const answer = async (result: PlacementResult) => {
    if (result.ok) {
      setPlacement({ kind: "leaving" });
      return leave(result.next);
    }
    if (result.reason === "pending") return setPlacement({ kind: result.state });
    // No placement now (a failed one, or none): the steps again, from the quote.
    if (result.reason === "none" || result.reason === "failed" || result.reason === "gone") {
      return continueFromQuote();
    }
    // Redis or Magento cannot be asked just now: the placement is still open, so it is asked again.
  };
  // A placed order leaves at once; the others are asked after the usual pause.
  usePlacementWatch(placement, tab, answer, state === "placed");
  const note = noteOf(placement);
  const shownState = buttonState(placement, false);
  const resumeButton = shownState === "idle" ? "confirming" : shownState;
  return (
    <div data-slot="checkout-placement" className="flex flex-col gap-4 border bg-card p-5">
      {note && <PlacementNote state={note} />}
      {/* Never enabled here: nothing is placed from this view. */}
      <PlaceOrderButton state={resumeButton} />
    </div>
  );
}
