"use client";

import { InfoIcon } from "lucide-react";
import { useTransition } from "react";

import { AccountCard, AccountHeading } from "@/components/account/account-card";
import { useFailureMessage, useProtectedAction } from "@/components/account/form-parts";
import { useTranslator } from "@/components/shell/locale-provider";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import { useNotify } from "@/components/ui/toaster";
import { resendConfirmation } from "@/lib/customer/action";

/**
 * "Register · check your email" (the Account-checkemail board, in the account card: #555, D-195): after registering while Magento
 * asks for the address to be confirmed. The link in Magento's e-mail opens
 * `/customer/account/confirm`, which confirms the account and goes on to sign-in.
 */
export function CheckEmailView({ email }: { email: string }) {
  const t = useTranslator();
  const failureMessage = useFailureMessage();
  const protectedAction = useProtectedAction();
  const [pending, startTransition] = useTransition();
  const notify = useNotify();
  const resend = () => {
    if (pending) return;
    protectedAction.start();
    startTransition(async () => {
      const result = await protectedAction.send(() => resendConfirmation({ email }));
      // Send again changes nothing on the page: its outcome is a toast (#546) that stays until closed.
      notify(
        result.ok
          ? {
              tone: "success",
              title: t("account.sentAgain", { email }),
              id: "sent-again",
              confirms: "only",
            }
          : { tone: "error", title: failureMessage(result.reason), id: "sent-again" },
      );
    });
  };
  return (
    <AccountCard slot="check-email">
      <InfoIcon aria-hidden="true" className="size-6" />
      <AccountHeading
        title={t("account.checkEmailTitle")}
        intro={t("account.checkEmailBody", { email })}
      />
      <p className="m-0 text-muted-foreground">
        {t("account.checkEmailHelpBefore")}{" "}
        {/* A button that wraps with its sentence, as the board's link does: a <button> is an inline
            block and would move whole onto the next line. */}
        <span
          role="button"
          tabIndex={0}
          aria-disabled={pending || undefined}
          data-slot="resend-confirmation"
          className={textLinkVariants({ className: "text-foreground" })}
          onClick={() => resend()}
          onKeyDown={(event) => {
            if (event.key !== "Enter" && event.key !== " ") return;
            event.preventDefault();
            resend();
          }}
        >
          {t("account.sendAgain")}
        </span>
        {t("account.checkEmailHelpAfter")}
      </p>
    </AccountCard>
  );
}
