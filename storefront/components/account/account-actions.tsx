"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { useFailureMessage } from "@/components/account/form-parts";
import { useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import { Label } from "@/components/ui/label";
import { PlaceholderSwitch } from "@/components/ui/placeholder";
import { Switch } from "@/components/ui/switch";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import { useNotify } from "@/components/ui/toaster";
import { deleteAddress, reorder, saveNewsletter } from "@/lib/customer/action";
import type { AccountFailure } from "@/lib/customer/types";
import { useKeepFocus } from "@/lib/hooks/use-keep-focus";

// The account pages' one-press controls (spec 05 section 5): reorder, the newsletter switch and an
// address's Delete. Each sends its Server Action in a transition; a session that ended under it goes
// to sign-in, which says so and comes back (spec 05 section 3, Expiry). A refusal is an error toast
// (#546), so the row or the section does not grow.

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

/** Raises the error toast for a refusal; the same control's next refusal replaces it. */
function useRefusal(id: string) {
  const t = useTranslator();
  const failure = useFailureMessage();
  const notify = useNotify();
  return (result: Refusal): void =>
    void notify({
      tone: "error",
      id,
      title:
        result.reason === "refused" && result.message
          ? result.message
          : result.reason === "invalid" ||
              result.reason === "bot" ||
              result.reason === "unavailable"
            ? failure(result.reason)
            : t("account.unavailable"),
    });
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
  const refuse = useRefusal(`reorder-${number}`);
  const [pending, startTransition] = useTransition();
  useKeepFocus(pending);
  const press = () =>
    startTransition(async () => {
      const result = await sent(() => reorder({ number }));
      if (result.ok) {
        window.location.assign(result.next);
        await new Promise(() => {});
      }
      if (!result.ok && result.reason === "expired") return signInAgain();
      if (!result.ok) refuse(result);
    });
  const label = t("account.reorderLabel", { number });
  return look === "link" ? (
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
  );
}

/** The newsletter switch: saved as it is pressed; put back, with an error toast, when the save fails. */
export function NewsletterSwitch({
  subscribed,
  waiting = false,
}: {
  subscribed: boolean;
  /** The hole's placeholder while the choice is read: neither on nor off, and inert (D-209). */
  waiting?: boolean;
}) {
  const t = useTranslator();
  const refuse = useRefusal("newsletter");
  const id = useId();
  const [checked, setChecked] = useState(subscribed);
  const [pending, startTransition] = useTransition();
  useKeepFocus(pending);
  return (
    <div
      data-slot="newsletter"
      aria-busy={waiting || undefined}
      inert={waiting}
      className="flex flex-col gap-2"
    >
      <div className="flex max-w-90 items-start gap-2.5">
        {waiting ? (
          <PlaceholderSwitch />
        ) : (
          <Switch
            id={id}
            checked={checked}
            disabled={pending}
            onCheckedChange={(next) => {
              setChecked(next);
              startTransition(async () => {
                const result = await sent(() => saveNewsletter({ subscribed: next }));
                if (result.ok) return;
                if (result.reason === "expired") return signInAgain();
                startTransition(() => setChecked(!next));
                refuse(result);
              });
            }}
          />
        )}
        <Label htmlFor={waiting ? undefined : id} variant="switch">
          {t("account.newsletter")}
        </Label>
      </div>
    </div>
  );
}

/** An address's Delete; Magento refuses a default address with its own message. */
export function DeleteAddressButton({ uid, name }: { uid: string; name: string }) {
  const t = useTranslator();
  const refuse = useRefusal(`delete-address-${uid}`);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  useKeepFocus(pending);
  const press = () =>
    startTransition(async () => {
      const result = await sent(() => deleteAddress({ uid }));
      if (result.ok) return router.refresh();
      if (result.reason === "expired") return signInAgain();
      refuse(result);
    });
  return (
    <InlineAction
      onPress={press}
      pending={pending}
      label={t("account.deleteAddressLabel", { name })}
      slot="delete-address"
      className="text-destructive"
    >
      {t("account.deleteAddress")}
    </InlineAction>
  );
}
