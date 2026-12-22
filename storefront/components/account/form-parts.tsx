"use client";

import { CircleAlertIcon } from "lucide-react";
import { useId, useMemo, useSyncExternalStore } from "react";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "cn";

import { useCart } from "@/components/cart/cart-provider";
import { botIdGuard } from "@/components/shell/bot-id";
import { useTranslator } from "@/components/shell/locale-provider";
import { CircleCheckIcon } from "@/components/ui/circle-check-icon";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { AccountFailure } from "@/lib/customer/types";
import type { ClientMessageKey } from "@/lib/i18n/translate";

// The account forms' parts, as the design system draws them (`nl-field`, `nl-input`, the boards'
// notices), with no form library, so a one-field form (the reset link) loads none (D-121). The
// React Hook Form parts of the forms with two or more fields are in `rhf-fields.tsx`.

/**
 * `nl-field`: its label, a 36 px input and its description, 6 px apart; its message under it
 * (`FieldError`), the input `aria-invalid` and described by it while it is refused. With no form
 * library: React Hook Form's `TextField` (`rhf-fields.tsx`) and the one-field forms draw it alike.
 */
export function FieldView({
  label,
  description,
  error,
  className,
  id: givenId,
  ...input
}: {
  label: string;
  description?: string;
  /** The field's message while it is refused. */
  error?: string | null;
} & Omit<ComponentProps<"input">, "size">) {
  const generated = useId();
  const id = givenId ?? generated;
  const described = [description && `${id}-description`, error && `${id}-error`].filter(Boolean);
  return (
    <Field
      data-slot="account-field"
      data-invalid={error ? true : undefined}
      className={cn("max-w-90", className)}
    >
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        {...input}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={described.length > 0 ? described.join(" ") : undefined}
      />
      {description && <FieldDescription id={`${id}-description`}>{description}</FieldDescription>}
      {error && (
        <FieldError id={`${id}-error`}>
          <CircleAlertIcon aria-hidden="true" />
          <span>{error}</span>
        </FieldError>
      )}
    </Field>
  );
}

/**
 * A notice above or under a form: the boards' tinted box with its icon. `compact` is the account
 * card's (AuthForm: 13 px text, 10 px by 12 px), the rest are the account pages' (14 px, 12 px all
 * round). Both tint the page's background, as the boards do.
 */
export function Notice({
  tone,
  compact = false,
  children,
}: {
  tone: "error" | "success";
  compact?: boolean;
  children: ReactNode;
}) {
  const Icon = tone === "error" ? CircleAlertIcon : CircleCheckIcon;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      data-slot="account-notice"
      className={cn(
        "flex items-start gap-2 rounded-lg",
        tone === "error"
          ? "bg-[color-mix(in_oklab,var(--destructive)_10%,var(--background))] text-destructive"
          : "bg-[color-mix(in_oklab,var(--success)_10%,var(--background))] text-success",
        compact ? "px-3 py-2.5 text-[13px] leading-[18px]" : "p-3",
      )}
    >
      <Icon aria-hidden="true" className={cn("shrink-0", compact ? "size-4" : "mt-0.5 size-4")} />
      <span className="min-w-0 wrap-label">{children}</span>
    </div>
  );
}

const FAILURE_MESSAGE: Record<AccountFailure, ClientMessageKey> = {
  invalid: "account.invalid",
  bot: "account.bot",
  unavailable: "account.unavailable",
};

/** The message for an action that did nothing. */
export function useFailureMessage(): (reason: AccountFailure) => string {
  const t = useTranslator();
  return (reason) => t(FAILURE_MESSAGE[reason]);
}

/** What a form shows when the request did not come back at all (the network dropped). */
const NO_ANSWER = { ok: false, reason: "unavailable" } as const;

/**
 * Sends a protected action through the bot check's client half where it runs (Vercel only), and
 * starts that half on a form's first focus, so no route carries it on load (D-111). A request that
 * fails before the action answers reads as `unavailable`, so the form shows a message instead of
 * falling to the error boundary.
 */
export function useProtectedAction() {
  const { botCheck } = useCart();
  return {
    start: () => {
      if (botCheck) void botIdGuard().start();
    },
    send: async <T,>(request: () => Promise<T>): Promise<T | typeof NO_ANSWER> => {
      try {
        return await (botCheck ? botIdGuard().send(request) : request());
      } catch {
        return NO_ANSWER;
      }
    },
  };
}

const unchanging = () => () => {};

/**
 * The page's query string as the browser has it; null while the static page hydrates. A static
 * page reads its link's parameters here, never on the server.
 */
export function useQuery(): URLSearchParams | null {
  const search = useSyncExternalStore<string | null>(
    unchanging,
    () => window.location.search,
    () => null,
  );
  return useMemo(() => (search === null ? null : new URLSearchParams(search)), [search]);
}
