"use client";

import { useState } from "react";

import {
  Notice,
  useFailureMessage,
  useProtectedAction,
  useQuery,
} from "@/components/account/form-parts";
import {
  AccountCard,
  AccountHeading,
  AccountSwitch,
  SubmitLabel,
} from "@/components/account/account-card";
import { CheckboxField, TextField, useAccountForm } from "@/components/account/rhf-fields";
import { CheckEmailView } from "@/components/account/check-email-view";
import { signedIn } from "@/components/wishlist/signed-in";
import { useTranslator } from "@/components/shell/locale-provider";
import { Link } from "@/components/ui/link";
import { buttonVariants } from "@/components/ui/button-variants";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import { register, signIn } from "@/lib/customer/action";
import { NEXT_MAX_LENGTH } from "@/lib/customer/limits";

// Sign-in (the SignIn boards) and registration (the Register boards) as two pages, each in the
// account card and each linking to the other with the page's `next` (spec 05 section 3; #555,
// D-195). Both forms run their actions through the bot check; a success is a hard navigation to the
// action's `next` (spec 00 rule 18). With account confirmation on, a registration shows "Check your
// email" in the card in place of the form.

/**
 * Where the page's link says to go after signing in, if the actions take it; a longer one is left
 * out (the action then goes to `/account`), so the form is never refused for a field it lacks.
 */
function nextFrom(query: URLSearchParams | null): string | undefined {
  const next = query?.get("next");
  return next && next.length <= NEXT_MAX_LENGTH ? next : undefined;
}

/** The other page's address, carrying the page's `next` on. */
function withNext(path: string, query: URLSearchParams | null): string {
  const next = nextFrom(query);
  return next ? `${path}?${new URLSearchParams({ next }).toString()}` : path;
}

type Banner =
  | "confirmed"
  | "confirmFailed"
  | "created"
  | "passwordSet"
  | "emailChanged"
  | "expired"
  | null;

/**
 * What sign-in says on arrival: the confirmation link's outcome (`/customer/account/confirm`), an
 * account created whose sign-in failed, a new password whose sign-in failed, or a session that
 * ended under a cart action (spec 05 section 3).
 */
function bannerFrom(query: URLSearchParams | null): Banner {
  if (query?.get("expired") === "1") return "expired";
  const confirmed = query?.get("confirmed");
  if (confirmed === "1") return "confirmed";
  if (confirmed === "0") return "confirmFailed";
  if (query?.get("created") === "1") return "created";
  if (query?.get("password") === "1") return "passwordSet";
  if (query?.get("email") === "1") return "emailChanged";
  return null;
}

export function SignInView() {
  const t = useTranslator();
  const failureMessage = useFailureMessage();
  const protectedAction = useProtectedAction();
  const query = useQuery();
  const banner = bannerFrom(query);
  const { form, rules, pending, formError, action, refuseFields, refuse } = useAccountForm({
    email: "",
    password: "",
  });
  const submit = action(async (values) => {
    const result = await protectedAction.send(() =>
      signIn({
        email: values.email.trim(),
        password: values.password,
        next: nextFrom(query),
      }),
    );
    // A guest's wishlist in this browser joins the account's before the page goes (spec 05 §5).
    if (result.ok) return signedIn(result.next);
    if (result.reason === "invalid") refuseFields(result.fields);
    refuse(
      result.reason === "credentials" ? t("account.credentials") : failureMessage(result.reason),
    );
  });
  const error = formError?.message;
  return (
    <AccountCard slot="sign-in">
      <AccountHeading title={t("account.signInTitle")} intro={t("account.signInIntro")} />
      {error ? (
        <Notice tone="error" compact>
          {error}
        </Notice>
      ) : banner === "confirmed" ||
        banner === "created" ||
        banner === "passwordSet" ||
        banner === "emailChanged" ? (
        <Notice tone="success" compact>
          {t(`account.${banner}`)}
        </Notice>
      ) : banner === "confirmFailed" || banner === "expired" ? (
        <Notice tone="error" compact>
          {t(banner === "expired" ? "account.sessionExpired" : "account.confirmFailed")}
        </Notice>
      ) : null}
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
        />
        <TextField
          control={form.control}
          onFocus={protectedAction.start}
          name="password"
          rules={rules.password}
          type="password"
          autoComplete="current-password"
          required
          label={t("account.password")}
        />
        <Link
          href="/forgot-password"
          prefetch="hover"
          className={textLinkVariants({ size: "sm", className: "w-fit leading-[18px]" })}
        >
          {t("account.forgotLink")}
        </Link>
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          className={buttonVariants({ size: "lg", busy: pending, className: "w-full" })}
        >
          <SubmitLabel
            pending={pending}
            label={t(pending ? "account.signingIn" : "account.signIn")}
          />
        </button>
      </form>
      <AccountSwitch
        question={t("account.newHere")}
        href={withNext("/register", query)}
        label={t("account.registerTitle")}
      />
    </AccountCard>
  );
}

/** "Create an account"; with account confirmation on, "Check your email" takes the form's place. */
export function RegisterView() {
  const [checkEmail, setCheckEmail] = useState<string | null>(null);
  if (checkEmail !== null) return <CheckEmailView email={checkEmail} />;
  return <RegisterForm onCheckEmail={setCheckEmail} />;
}

function RegisterForm({ onCheckEmail }: { onCheckEmail: (email: string) => void }) {
  const t = useTranslator();
  const query = useQuery();
  const failureMessage = useFailureMessage();
  const protectedAction = useProtectedAction();
  const { form, rules, pending, formError, action, refuseFields, refuse } = useAccountForm({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    newsletter: false,
  });
  const submit = action(async (values) => {
    const result = await protectedAction.send(() =>
      register({
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        email: values.email.trim(),
        password: values.password,
        newsletter: values.newsletter,
        next: nextFrom(query),
      }),
    );
    if (result.ok && result.checkEmail) return onCheckEmail(values.email.trim());
    // A guest's wishlist in this browser joins the account's before the page goes (spec 05 §5).
    if (result.ok) return signedIn(result.next);
    if (result.reason === "invalid") refuseFields(result.fields);
    refuse(result.reason === "refused" ? result.message : failureMessage(result.reason));
  });
  const error = formError?.message;
  return (
    <AccountCard slot="register">
      <AccountHeading title={t("account.registerTitle")} intro={t("account.registerIntro")} />
      {error && (
        <Notice tone="error" compact>
          {error}
        </Notice>
      )}
      <form className="flex flex-col gap-4" action={submit} noValidate>
        <div className="grid grid-cols-2 items-start gap-3">
          <TextField
            control={form.control}
            onFocus={protectedAction.start}
            name="firstName"
            rules={rules.firstName}
            autoComplete="given-name"
            required
            label={t("account.firstName")}
          />
          <TextField
            control={form.control}
            onFocus={protectedAction.start}
            name="lastName"
            rules={rules.lastName}
            autoComplete="family-name"
            required
            label={t("account.lastName")}
          />
        </div>
        <TextField
          control={form.control}
          onFocus={protectedAction.start}
          name="email"
          rules={rules.email}
          type="email"
          autoComplete="email"
          required
          label={t("account.email")}
        />
        <TextField
          control={form.control}
          onFocus={protectedAction.start}
          name="password"
          rules={rules.password}
          type="password"
          autoComplete="new-password"
          required
          label={t("account.password")}
          description={t("account.passwordRule")}
        />
        <CheckboxField control={form.control} name="newsletter" label={t("account.newsletter")} />
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          className={buttonVariants({ size: "lg", busy: pending, className: "w-full" })}
        >
          <SubmitLabel
            pending={pending}
            label={t(pending ? "account.creatingAccount" : "account.createAccount")}
          />
        </button>
      </form>
      <AccountSwitch
        question={t("account.haveAccount")}
        href={withNext("/sign-in", query)}
        label={t("account.signIn")}
      />
    </AccountCard>
  );
}
