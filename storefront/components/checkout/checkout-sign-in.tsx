import { useEffect, useRef } from "react";

import { TextField, useAccountForm } from "@/components/account/rhf-fields";
import { useFailureMessage } from "@/components/account/form-parts";
import { botIdGuard } from "@/components/shell/bot-id";
import { useTranslator } from "@/components/shell/locale-provider";
import { signedIn } from "@/components/wishlist/signed-in";
import { buttonVariants } from "@/components/ui/button-variants";
import { Link } from "@/components/ui/link";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import { signIn } from "@/lib/customer/action";

const NO_ANSWER = { ok: false, reason: "unavailable" } as const;

/**
 * Sign-in inside the contact step ("Checkout · step 1 states", sign in from checkout): the account's
 * sign-in action with `next` set to the checkout, so a success merges the guest cart into the
 * customer's (spec 05 section 4.3) and loads the checkout again on that quote (spec 00 rule 18). A
 * wrong address or password shows under the password, as the board draws it. "Continue as a guest"
 * closes it; the guest's quote is unchanged.
 */
export default function CheckoutSignIn({
  botCheck,
  onGuest,
}: {
  botCheck: boolean;
  onGuest: () => void;
}) {
  const t = useTranslator();
  const failureMessage = useFailureMessage();
  const first = useRef<HTMLDivElement>(null);
  const { form, rules, pending, formError, action, refuseFields, refuse } = useAccountForm({
    email: "",
    password: "",
  });
  useEffect(() => {
    first.current?.querySelector("input")?.focus();
  }, []);
  const start = () => {
    if (botCheck) void botIdGuard().start();
  };
  const submit = action(async (values) => {
    const request = () =>
      signIn({ email: values.email.trim(), password: values.password, next: "/checkout" });
    let result;
    try {
      result = await (botCheck ? botIdGuard().send(request) : request());
    } catch {
      result = NO_ANSWER;
    }
    if (result.ok) return signedIn(result.next);
    if (result.reason === "invalid") {
      refuseFields(result.fields);
      return;
    }
    if (result.reason === "credentials") {
      form.setError("password", { type: "server", message: t("checkout.credentials") });
      return;
    }
    refuse(failureMessage(result.reason));
  });
  const error = formError?.message;
  return (
    <form data-slot="checkout-sign-in" className="flex flex-col gap-3" action={submit} noValidate>
      <div ref={first}>
        <TextField
          control={form.control}
          onFocus={start}
          name="email"
          rules={rules.email}
          type="email"
          autoComplete="email"
          required
          label={t("checkout.email")}
        />
      </div>
      <TextField
        control={form.control}
        onFocus={start}
        name="password"
        rules={rules.password}
        type="password"
        autoComplete="current-password"
        required
        label={t("checkout.password")}
      />
      {error && (
        <p role="alert" className="m-0 text-xs leading-4 font-medium text-destructive">
          {error}
        </p>
      )}
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          className={buttonVariants({ variant: "secondary", busy: pending })}
        >
          {t("checkout.signIn")}
        </button>
        <Link
          href="/checkout"
          className={textLinkVariants()}
          onClick={(event) => {
            event.preventDefault();
            onGuest();
          }}
        >
          {t("checkout.continueAsGuest")}
        </Link>
      </div>
    </form>
  );
}
