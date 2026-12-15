"use client";

import { ChevronLeftIcon } from "lucide-react";
import { useState } from "react";

import { AccountCard, AccountHeading, SubmitLabel } from "@/components/account/account-card";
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
 * "Password · forgot password" (the Account-forgot boards), in the account card (#555, D-195): the
 * way back to sign-in, the address, "Send the link", and the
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
  return (
    <AccountCard slot="forgot-password">
      <Link
        href="/sign-in"
        prefetch="hover"
        className={textLinkVariants({
          size: "sm",
          className: "inline-flex w-fit items-center gap-1 leading-[18px]",
        })}
      >
        <ChevronLeftIcon aria-hidden="true" className="size-4" />
        {t("account.backToSignIn")}
      </Link>
      <AccountHeading title={t("account.forgotTitle")} intro={t("account.forgotIntro")} />
      {field.formError && (
        <Notice tone="error" compact>
          {field.formError}
        </Notice>
      )}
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
          aria-busy={field.pending || undefined}
          className={buttonVariants({ size: "lg", busy: field.pending, className: "w-full" })}
        >
          <SubmitLabel
            pending={field.pending}
            label={t(field.pending ? "account.sendingLink" : "account.sendLink")}
          />
        </button>
        {sentTo !== null && !field.formError && (
          <Notice tone="success" compact>
            {t("account.linkSent", { email: sentTo })}
          </Notice>
        )}
      </form>
    </AccountCard>
  );
}
