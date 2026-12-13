"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { useFailureMessage } from "@/components/account/form-parts";
import { useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import { deleteAddress, reorder, saveNewsletter } from "@/lib/customer/action";
import type { AccountFailure } from "@/lib/customer/types";

// The account pages' one-press controls (spec 05 section 5): reorder, the newsletter switch and an
// address's Delete. Each sends its Server Action in a transition; a session that ended under it goes
// to sign-in, which says so and comes back (spec 05 section 3, Expiry).

/** What an action that did nothing answers besides the failures every account action has. */
type Refusal = {
  ok: false;
  reason: AccountFailure | "expired" | "credentials" | "refused";
  message?: string;
};

/** A request that did not come back reads as `unavailable`. */
async function sent<T>(
  request: () => Promise<T>,
): Promise<T | { ok: false; reason: "unavailable" }> {
  try {
    return await request();
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

/**
 * An action drawn as the boards' text link inside a line of text (the order list's Reorder, an
 * address's Delete): a `<button>` is an inline block with a border box and would not sit in the line
 * as the board's link does, so it is a span with the button role and its keys (as the check-email
 * page's "send the link again").
 */
function InlineAction({
  onPress,
  pending,
  label,
  slot,
  className,
  children,
}: {
  onPress: () => void;
  pending: boolean;
  label: string;
  slot: string;
  className?: string;
  children: string;
}) {
  const press = () => {
    if (!pending) onPress();
  };
  return (
    <span
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-disabled={pending || undefined}
      data-slot={slot}
      className={textLinkVariants({ size: "sm", className })}
      onClick={press}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        press();
      }}
    >
      {children}
    </span>
  );
}

/** Sign-in, saying the session ended, then back to this page (a hard navigation). */
export function signInAgain(): void {
  const next = window.location.pathname + window.location.search;
  window.location.assign(`/sign-in?expired=1&next=${encodeURIComponent(next)}`);
}

function useRefusalMessage() {
  const t = useTranslator();
  const failure = useFailureMessage();
  return (result: Refusal): string =>
    result.reason === "refused" && result.message
      ? result.message
      : result.reason === "invalid" || result.reason === "bot" || result.reason === "unavailable"
        ? failure(result.reason)
        : t("account.unavailable");
}

/**
 * Reorder: the order's items into the cart, then a hard navigation to the cart, so the badge and the
 * drawer read it again. `look` is the button's place: the order list's text link or a button.
 */
export function ReorderButton({
  number,
  look,
}: {
  number: string;
  look: "outline" | "secondary" | "link";
}) {
  const t = useTranslator();
  const message = useRefusalMessage();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const press = () =>
    startTransition(async () => {
      const result = await sent(() => reorder({ number }));
      if (result.ok) {
        window.location.assign(result.next);
        await new Promise(() => {});
      }
      if (!result.ok && result.reason === "expired") return signInAgain();
      if (!result.ok) startTransition(() => setError(message(result)));
    });
  const label = t("account.reorderLabel", { number });
  return (
    <>
      {look === "link" ? (
        <InlineAction onPress={press} pending={pending} label={label} slot="reorder">
          {t("account.reorder")}
        </InlineAction>
      ) : (
        <button
          type="button"
          data-slot="reorder"
          disabled={pending}
          aria-label={label}
          className={buttonVariants({ variant: look, size: look === "outline" ? "sm" : "default" })}
          onClick={press}
        >
          {t("account.reorder")}
        </button>
      )}
      {error && (
        <span role="alert" className="basis-full text-[13px] leading-[18px] text-destructive">
          {error}
        </span>
      )}
    </>
  );
}

/** The newsletter switch: saved as it is pressed; put back, with a message, when the save fails. */
export function NewsletterSwitch({
  subscribed,
  waiting = false,
}: {
  subscribed: boolean;
  /** The hole's placeholder: the switch itself, off and inert, while the choice is read. */
  waiting?: boolean;
}) {
  const t = useTranslator();
  const message = useRefusalMessage();
  const id = useId();
  const [checked, setChecked] = useState(subscribed);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div
      data-slot="newsletter"
      aria-busy={waiting || undefined}
      inert={waiting}
      className="flex flex-col gap-2"
    >
      <div className="flex max-w-90 items-start gap-2.5">
        <Switch
          id={id}
          checked={checked}
          disabled={pending}
          onCheckedChange={(next) => {
            setChecked(next);
            setError(null);
            startTransition(async () => {
              const result = await sent(() => saveNewsletter({ subscribed: next }));
              if (result.ok) return;
              if (result.reason === "expired") return signInAgain();
              startTransition(() => {
                setChecked(!next);
                setError(message(result));
              });
            });
          }}
        />
        <Label htmlFor={id} variant="switch">
          {t("account.newsletter")}
        </Label>
      </div>
      {error && (
        <p role="alert" className="m-0 text-[13px] leading-[18px] text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** An address's Delete; Magento refuses a default address with its own message. */
export function DeleteAddressButton({ uid, name }: { uid: string; name: string }) {
  const t = useTranslator();
  const message = useRefusalMessage();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const press = () =>
    startTransition(async () => {
      const result = await sent(() => deleteAddress({ uid }));
      if (result.ok) return router.refresh();
      if (result.reason === "expired") return signInAgain();
      startTransition(() => setError(message(result)));
    });
  return (
    <>
      <InlineAction
        onPress={press}
        pending={pending}
        label={t("account.deleteAddressLabel", { name })}
        slot="delete-address"
        className="text-destructive"
      >
        {t("account.deleteAddress")}
      </InlineAction>
      {error && (
        <span role="alert" className="basis-full text-[13px] leading-[18px] text-destructive">
          {error}
        </span>
      )}
    </>
  );
}
