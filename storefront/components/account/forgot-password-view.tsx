"use client";

import { useState } from "react";

import {
  FieldView,
  Notice,
  useFailureMessage,
  useProtectedAction,
} from "@/components/account/form-parts";
import { accountRules } from "@/components/account/rules";
import { useFieldForm } from "@/components/forms/field-form";
import { useLocale, useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import { Link } from "@/components/ui/link";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import { requestPasswordReset } from "@/lib/customer/action";

/**
 * "Password · forgot password" (the Account-forgot board): the address, "Send the link", and the
 * same answer whether or not an account has that address (spec 05 section 3). One field, so no
 * form library (`useFieldForm`, D-121).
 */
export function ForgotPasswordView() {
  const t = useTranslator();
  const failureMessage = useFailureMessage();
  const protectedAction = useProtectedAction();
  const rules = accountRules(t, useLocale());
  const field = useFieldForm({ validate: rules.email.validate });
  // The answer to a sent link (a success is not an error, so it is not the form's to hold).
  const [sentTo, setSentTo] = useState<string | null>(null);
  const submit = field.action(async (value) => {
    const email = value.trim();
    setSentTo(null);
    const result = await protectedAction.send(() => requestPasswordReset({ email }));
    if (result.ok) return setSentTo(email);
    if (result.reason === "invalid") field.refuse(rules.message("email"));
    field.refuseForm(failureMessage(result.reason));
  });
  const outcome = field.formError
    ? { ok: false, message: field.formError }
    : sentTo !== null
      ? { ok: true, message: t("account.linkSent", { email: sentTo }) }
      : null;
  return (
    <section data-slot="forgot-password" className="mx-auto flex w-full max-w-120 flex-col gap-4">
      <h1 className="heading m-0 text-[32px] leading-[38px] wrap-label">
        {t("account.forgotTitle")}
      </h1>
      <p className="m-0 text-muted-foreground">{t("account.forgotIntro")}</p>
      <form className="flex flex-col gap-4" action={submit} noValidate>
        <FieldView
          {...field.input}
          name="email"
          error={field.error}
          onFocus={protectedAction.start}
          type="email"
          autoComplete="email"
          required
          label={t("account.email")}
        />
        <button
          type="submit"
          disabled={field.pending}
          className={buttonVariants({ variant: "secondary", size: "lg", className: "w-full" })}
        >
          {t("account.sendLink")}
        </button>
      </form>
      {outcome && <Notice tone={outcome.ok ? "success" : "error"}>{outcome.message}</Notice>}
      <Link href="/sign-in" prefetch="hover" className={textLinkVariants()}>
        {t("account.backToSignIn")}
      </Link>
    </section>
  );
}
