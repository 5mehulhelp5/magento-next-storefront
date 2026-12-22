"use client";

import { useState } from "react";

import { SubmitLabel } from "@/components/account/account-card";
import { Notice, useFailureMessage, useProtectedAction } from "@/components/account/form-parts";
import { TextField, useAccountForm } from "@/components/account/rhf-fields";
import { leave } from "@/components/forms/server-form";
import { useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import { Link } from "@/components/ui/link";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import { ORDER_NUMBER } from "@/lib/customer/limits";
import type { ClientMessageKey } from "@/lib/i18n/translate";
import { findGuestOrder } from "@/lib/order/action";

// "Find a guest order" (the Account-lookup boards; spec 05 section 3): the order number, the
// e-mail and the billing last name, sent to `findGuestOrder` through the bot check's client half.
// Found, the browser goes to the order (a hard navigation, which carries the new cookie). Whichever
// detail was wrong, the board's one message says so; an order placed signed in, with all three
// right, says it belongs to an account and links to sign-in (the owner, #71 point 9), which comes
// back to that order. React Hook Form, as every shop form with two
// or more fields (D-121).

type Values = { number: string; email: string; lastName: string };

const EMPTY: Values = { number: "", email: "", lastName: "" };

const MESSAGES: Readonly<Record<string, ClientMessageKey>> = {
  number: "account.orderNumberRequired",
  email: "account.emailInvalid",
  lastName: "account.billingLastNameRequired",
};

/** The line for an order of an account, "Sign in" its link, back to the order in the account. */
function AccountOrder({ number }: { number: string }) {
  const t = useTranslator();
  const next = encodeURIComponent(`/account/orders/${encodeURIComponent(number)}`);
  const [before, after] = t("account.lookupAccountOrder", { signIn: "\u0000" }).split("\u0000");
  return (
    <>
      {before}
      <Link href={`/sign-in?next=${next}`} prefetch="hover" className={textLinkVariants()}>
        {t("account.signIn")}
      </Link>
      {after}
    </>
  );
}

export function GuestOrderLookup({
  waiting = false,
}: {
  /** The hole's placeholder: the form itself, inert, while the request is read. */
  waiting?: boolean;
}) {
  const t = useTranslator();
  const failureMessage = useFailureMessage();
  const protectedAction = useProtectedAction();
  const { form, pending, formError, action, refuseFields, refuse, rules } = useAccountForm<Values>(
    EMPTY,
    MESSAGES,
  );
  const numberRule = {
    validate: (value: string) => ORDER_NUMBER.test(value.trim()) || rules.message("number"),
  };
  // The number sent, for the account order's link; the field may have been edited since.
  const [sent, setSent] = useState("");
  const submit = action(async (values) => {
    const result = await protectedAction.send(() =>
      findGuestOrder({
        number: values.number.trim(),
        email: values.email.trim(),
        lastName: values.lastName.trim(),
      }),
    );
    if (result.ok) return leave(result.next);
    if (result.reason === "invalid") {
      refuseFields(result.fields);
      return;
    }
    if (result.reason === "account") {
      setSent(values.number.trim());
      refuse(t("account.lookupAccountOrder", { signIn: t("account.signIn") }), "account");
      return;
    }
    refuse(
      result.reason === "notFound"
        ? t("account.lookupNotFound")
        : result.reason === "unavailable"
          ? t("account.lookupUnavailable")
          : failureMessage(result.reason),
    );
  });
  const start = protectedAction.start;
  return (
    <section
      data-slot="guest-order-lookup"
      className="mx-auto flex w-full max-w-120 flex-col gap-4"
    >
      <h1 className="heading m-0 text-[32px] leading-[38px] wrap-label">
        {t("account.findGuestOrder")}
      </h1>
      <p className="m-0 text-muted-foreground">{t("account.lookupIntro")}</p>
      {formError?.message && (
        <Notice tone="error">
          {formError.type === "account" ? <AccountOrder number={sent} /> : formError.message}
        </Notice>
      )}
      <form
        aria-busy={waiting || undefined}
        inert={waiting}
        className="flex flex-col gap-4"
        {...submit}
      >
        <TextField
          control={form.control}
          onFocus={start}
          name="number"
          rules={numberRule}
          autoComplete="off"
          required
          label={t("account.lookupNumber")}
        />
        <TextField
          control={form.control}
          onFocus={start}
          name="email"
          rules={rules.email}
          type="email"
          autoComplete="email"
          required
          label={t("account.email")}
        />
        <TextField
          control={form.control}
          onFocus={start}
          name="lastName"
          rules={rules.lastName}
          autoComplete="family-name"
          required
          label={t("account.lookupLastName")}
        />
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          className={buttonVariants({ variant: "secondary", size: "lg", busy: pending })}
        >
          <SubmitLabel
            pending={pending}
            label={pending ? t("account.lookupSubmitting") : t("account.lookupSubmit")}
          />
        </button>
      </form>
    </section>
  );
}
