"use client";

import { useTransition } from "react";

import { navigate } from "@/components/account/styles";
import { useTranslator } from "@/components/shell/locale-provider";
import { writeKnown } from "@/lib/cart/known-lines";
import { signOut } from "@/lib/customer/action";

/** Signs out on every device, then a hard navigation to `/signed-out` (spec 05 section 3). */
export function SignOutButton({ className }: { className: string }) {
  const t = useTranslator();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      data-slot="sign-out"
      disabled={pending}
      className={className}
      onClick={() =>
        startTransition(async () => {
          try {
            const { next } = await signOut();
            // The browser's memory of the cart's lines (#562) goes with the session's cart.
            writeKnown(null);
            navigate(next);
            // Pending until the new page loads.
            await new Promise(() => {});
          } catch {
            // The request did not come back (the network dropped): nothing was signed out, and
            // the button can be pressed again once the transition ends.
          }
        })
      }
    >
      {t("account.signOut")}
    </button>
  );
}
