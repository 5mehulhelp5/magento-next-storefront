"use client";

import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import { useTranslator } from "@/components/shell/locale-provider";
import { Link } from "@/components/ui/link";
import { textLinkVariants } from "@/components/ui/text-link-variants";

// The sign-in form's code (React Hook Form) loads only when the shopper opens it (spec 00 section
// 3.1, lazy loading).
const CheckoutSignIn = lazy(() => import("@/components/checkout/checkout-sign-in"));

const SIGN_IN_PAGE = "/sign-in?next=%2Fcheckout";

/**
 * The step's sign-in offer (the Checkout boards: "Have an account? Sign in for saved addresses. Not
 * required.") above the guest's form (`children`). Signing in is offered, never required (spec 06
 * section 2): the link opens the sign-in card in the step in place of the offer and the guest's form
 * ("Checkout · step 1 states", sign in from checkout), and "Continue as a guest" brings them back,
 * focus on the link. Without the app's code the link is the sign-in page, which comes back here.
 */
export function SignInOffer({ botCheck, children }: { botCheck: boolean; children: ReactNode }) {
  const t = useTranslator();
  const [open, setOpen] = useState(false);
  const returning = useRef(false);
  const link = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (open || !returning.current) return;
    returning.current = false;
    link.current?.focus();
  }, [open]);
  if (open) {
    return (
      <Suspense fallback={null}>
        <CheckoutSignIn
          botCheck={botCheck}
          onGuest={() => {
            returning.current = true;
            setOpen(false);
          }}
        />
      </Suspense>
    );
  }
  return (
    <>
      <div
        data-slot="checkout-sign-in-offer"
        className="flex flex-wrap items-center gap-2 rounded-lg bg-muted px-3 py-2.5"
      >
        <span>{t("checkout.haveAccount")}</span>
        <Link
          ref={link}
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
      {children}
    </>
  );
}
