"use client";

import { SearchIcon } from "lucide-react";
import { useId, useState } from "react";

import {
  Notice,
  useFailureMessage,
  useProtectedAction,
  useQuery,
} from "@/components/account/form-parts";
import { CheckboxField, TextField, useAccountForm } from "@/components/account/rhf-fields";
import { CheckEmailView } from "@/components/account/check-email-view";
import { signedIn } from "@/components/wishlist/signed-in";
import { useTranslator } from "@/components/shell/locale-provider";
import { Link } from "@/components/ui/link";
import { buttonVariants } from "@/components/ui/button-variants";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import { register, signIn } from "@/lib/customer/action";
import { NEXT_MAX_LENGTH } from "@/lib/customer/limits";

// "Account · sign in or register" (the SignIn boards; spec 05 section 3): the sign-in card, the
// registration card and the guest-order lookup's pointer. Both forms run their actions through the
// bot check; a success is a hard navigation to the action's `next` (spec 00 rule 18). With account
// confirmation on, a registration shows "Check your email" in place of the page's content.

const CARD = "flex flex-col gap-4 border p-6";
const CARD_TITLE = "heading m-0 text-[24px] leading-[30px]";

/**
 * Where the page's link says to go after signing in, if the actions take it; a longer one is left
 * out (the action then goes to `/account`), so the form is never refused for a field it lacks.
 */
function nextFrom(query: URLSearchParams | null): string | undefined {
  const next = query?.get("next");
  return next && next.length <= NEXT_MAX_LENGTH ? next : undefined;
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

function SignInCard() {
  const t = useTranslator();
  const failureMessage = useFailureMessage();
  const protectedAction = useProtectedAction();
  const id = useId();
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
    <section aria-labelledby={`${id}-title`} data-slot="sign-in" className={`${CARD} bg-card`}>
      <h2 id={`${id}-title`} className={CARD_TITLE}>
        {t("account.signInTitle")}
      </h2>
      {error ? (
        <Notice tone="error" compact>
          {error}
        </Notice>
      ) : banner === "confirmed" ||
        banner === "created" ||
        banner === "passwordSet" ||
        banner === "emailChanged" ? (
        <Notice tone="success">{t(`account.${banner}`)}</Notice>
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
        <Link href="/forgot-password" prefetch="hover" className={textLinkVariants({ size: "sm" })}>
          {t("account.forgotLink")}
        </Link>
        <button
          type="submit"
          disabled={pending}
          className={buttonVariants({ size: "lg", className: "w-full" })}
        >
          {t("account.signIn")}
        </button>
      </form>
    </section>
  );
}

function RegisterCard({ onCheckEmail }: { onCheckEmail: (email: string) => void }) {
  const t = useTranslator();
  const query = useQuery();
  const failureMessage = useFailureMessage();
  const protectedAction = useProtectedAction();
  const id = useId();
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
    <section id="register" aria-labelledby={`${id}-title`} data-slot="register" className={CARD}>
      <h2 id={`${id}-title`} className={CARD_TITLE}>
        {t("account.registerTitle")}
      </h2>
      <p className="m-0 text-muted-foreground">{t("account.registerIntro")}</p>
      {error && (
        <Notice tone="error" compact>
          {error}
        </Notice>
      )}
      <form className="flex flex-col gap-4" action={submit} noValidate>
        <div className="grid gap-3 md:grid-cols-2">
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
          className={buttonVariants({ variant: "secondary", size: "lg", className: "w-full" })}
        >
          {t("account.createAccount")}
        </button>
      </form>
    </section>
  );
}

export function SignInView() {
  const t = useTranslator();
  const [checkEmail, setCheckEmail] = useState<string | null>(null);
  if (checkEmail !== null) return <CheckEmailView email={checkEmail} />;
  return (
    <div data-slot="account-sign-in" className="flex flex-col gap-6">
      <h1 className="heading m-0 text-[32px] leading-[38px] wrap-label md:text-[44px] md:leading-[48px]">
        {t("account.pageTitle")}
      </h1>
      <div className="grid items-start gap-6 md:grid-cols-2">
        <SignInCard />
        <RegisterCard onCheckEmail={setCheckEmail} />
      </div>
      <section
        data-slot="guest-order"
        className="flex flex-wrap items-center gap-x-4 gap-y-2 border px-5 py-4"
      >
        <SearchIcon aria-hidden="true" className="size-4 shrink-0" />
        <p className="m-0 flex-[1_1_280px]">
          <span className="font-medium">{t("account.guestTitle")}</span>{" "}
          <span className="text-muted-foreground">{t("account.guestBody")}</span>
        </p>
        <Link
          href="/sales/guest/view"
          prefetch="hover"
          className={buttonVariants({ variant: "outline" })}
        >
          {t("account.findGuestOrder")}
        </Link>
      </section>
    </div>
  );
}
