"use client";

import { lazy, Suspense, useState } from "react";

import { useTranslator } from "@/components/shell/locale-provider";
import { Link } from "@/components/ui/link";
import { textLinkVariants } from "@/components/ui/text-link-variants";

// The sign-in form's code (React Hook Form) loads only when the shopper opens it (spec 00 section
// 3.1, lazy loading).
const CheckoutSignIn = lazy(() => import("@/components/checkout/checkout-sign-in"));

const SIGN_IN_PAGE = "/sign-in?next=%2Fcheckout";

/**
 * The step's sign-in offer (the Checkout boards: "Have an account? Sign in for saved addresses. Not
 * required."). Signing in is offered, never required (spec 06 section 2): the link opens the form in
 * the step ("Checkout · step 1 states", sign in from checkout); without the app's code it is the
 * sign-in page, which comes back to checkout.
 */
export function SignInOffer({ botCheck }: { botCheck: boolean }) {
  const t = useTranslator();
  const [open, setOpen] = useState(false);
  if (open) {
    return (
      <Suspense fallback={null}>
        <CheckoutSignIn botCheck={botCheck} onGuest={() => setOpen(false)} />
      </Suspense>
    );
  }
  return (
    <div
      data-slot="checkout-sign-in-offer"
      className="flex flex-wrap items-center gap-2 rounded-lg bg-muted px-3 py-2.5"
    >
      <span>{t("checkout.haveAccount")}</span>
      <Link
        href={SIGN_IN_PAGE}
        prefetch="hover"
        className={textLinkVariants()}
        onClick={(event) => {
          event.preventDefault();
          setOpen(true);
        }}
      >
        {t("checkout.signIn")}
      </Link>
      <span className="text-muted-foreground">{t("checkout.signInAfter")}</span>
    </div>
  );
}
