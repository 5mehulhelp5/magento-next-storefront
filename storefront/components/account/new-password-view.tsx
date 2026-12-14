"use client";

import { useEffect } from "react";

import { AccountCard, AccountHeading, SubmitLabel } from "@/components/account/account-card";
import {
  Notice,
  useFailureMessage,
  useProtectedAction,
  useQuery,
} from "@/components/account/form-parts";
import { TextField, useAccountForm } from "@/components/account/rhf-fields";
import { FIELD_ERRORS } from "@/components/account/rules";
import { signedIn } from "@/components/wishlist/signed-in";
import { useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import { Link } from "@/components/ui/link";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import { setNewPassword } from "@/lib/customer/action";

type Failure = { kind: "expired" } | { kind: "message"; message: string };

/**
 * "Password · new password" (the Account-newpassword board, in the account card: #555, D-195), the page Magento's e-mail links open
 * at `/customer/account/createPassword` with the reset token, and the address when the e-mail is
 * the reset e-mail (the welcome e-mail's link has none, so the form asks for it). Both are read
 * from the link in the browser: the page itself stays static. "Save and sign in" sets the password
 * and signs in, then navigates.
 */
export function NewPasswordView() {
  const t = useTranslator();
  const failureMessage = useFailureMessage();
  const protectedAction = useProtectedAction();
  const query = useQuery();
  const link = query && { token: query.get("token") ?? "", email: query.get("email") ?? "" };
  const { form, rules, pending, formError, action, refuseFields, refuse } = useAccountForm(
    { email: "", password: "" },
    { ...FIELD_ERRORS, password: "account.newPasswordRequired" },
  );
  // The reset e-mail's link carries the address, read once the page has hydrated; a typed one wins.
  const linkEmail = link?.email ?? "";
  useEffect(() => {
    if (linkEmail && !form.getFieldState("email").isDirty) form.setValue("email", linkEmail);
  }, [form, linkEmail]);
  const submit = action(async (values) => {
    if (!link?.token) return refuse(t("account.linkExpired"), "expired");
    const token = link.token;
    const result = await protectedAction.send(() =>
      setNewPassword({ email: values.email.trim(), password: values.password, token }),
    );
    // A guest's wishlist in this browser joins the account's before the page goes (spec 05 §5).
    if (result.ok) return signedIn(result.next);
    if (result.reason === "expired") return refuse(t("account.linkExpired"), "expired");
    // A token the action refuses is a link that cannot work: as expired, with the way to a new one.
    if (result.reason === "invalid" && refuseFields(result.fields).includes("token")) {
      return refuse(t("account.linkExpired"), "expired");
    }
    refuse(result.reason === "refused" ? result.message : failureMessage(result.reason));
  });
  // A link without a token cannot set a password: it reads as expired at once.
  const failure: Failure | null =
    formError?.type === "expired" || (link && !link.token)
      ? { kind: "expired" }
      : formError?.message
        ? { kind: "message", message: formError.message }
        : null;
  return (
    <AccountCard slot="new-password">
      <AccountHeading title={t("account.newPasswordTitle")} intro={t("account.newPasswordIntro")} />
      {failure?.kind === "expired" && (
        <Notice tone="error" compact>
          {t("account.linkExpired")}{" "}
          <Link href="/forgot-password" prefetch="hover" className={textLinkVariants()}>
            {t("account.sendNewLink")}
          </Link>
          {t("account.linkExpiredAfter")}
        </Notice>
      )}
      {failure?.kind === "message" && (
        <Notice tone="error" compact>
          {failure.message}
        </Notice>
      )}
      <form className="flex flex-col gap-4" action={submit} noValidate>
        <TextField
          control={form.control}
          onFocus={protectedAction.start}
          name="email"
          rules={rules.email}
          type="email"
          autoComplete="email"
          required
          label={t("account.email")}
          description={t("account.newPasswordEmailHelp")}
        />
        <TextField
          control={form.control}
          onFocus={protectedAction.start}
          name="password"
          rules={rules.password}
          type="password"
          autoComplete="new-password"
          required
          label={t("account.newPassword")}
          description={t("account.passwordRule")}
        />
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          className={buttonVariants({ size: "lg", busy: pending, className: "w-full" })}
        >
          <SubmitLabel
            pending={pending}
            label={t(pending ? "account.saving" : "account.saveAndSignIn")}
          />
        </button>
      </form>
    </AccountCard>
  );
}
