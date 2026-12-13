"use client";

import { InfoIcon } from "lucide-react";
import { useState, useTransition } from "react";

import { Notice, useFailureMessage, useProtectedAction } from "@/components/account/form-parts";
import { useTranslator } from "@/components/shell/locale-provider";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import { resendConfirmation } from "@/lib/customer/action";

/**
 * "Register · check your email" (the Account-checkemail board): after registering while Magento
 * asks for the address to be confirmed. The link in Magento's e-mail opens
 * `/customer/account/confirm`, which confirms the account and goes on to sign-in.
 */
export function CheckEmailView({ email }: { email: string }) {
  const t = useTranslator();
  const failureMessage = useFailureMessage();
  const protectedAction = useProtectedAction();
  const [pending, startTransition] = useTransition();
  const [outcome, setOutcome] = useState<{ ok: boolean; message: string } | null>(null);
  const resend = () => {
    if (pending) return;
    protectedAction.start();
    startTransition(async () => {
      const result = await protectedAction.send(() => resendConfirmation({ email }));
      startTransition(() =>
        setOutcome(
          result.ok
            ? { ok: true, message: t("account.sentAgain") }
            : { ok: false, message: failureMessage(result.reason) },
        ),
      );
    });
  };
  return (
    <section
      data-slot="check-email"
      className="mx-auto flex w-full max-w-120 flex-col items-start gap-4"
    >
      <InfoIcon aria-hidden="true" className="size-6" />
      <h1 className="heading m-0 text-[32px] leading-[38px] wrap-label">
        {t("account.checkEmailTitle")}
      </h1>
      <p className="m-0 wrap-label">{t("account.checkEmailBody", { email })}</p>
      <p className="m-0 text-muted-foreground">
        {t("account.checkEmailHelpBefore")}{" "}
        {/* A button that wraps with its sentence, as the board's link does: a <button> is an inline
            block and would move whole onto the next line. */}
        <span
          role="button"
          tabIndex={0}
          aria-disabled={pending || undefined}
          data-slot="resend-confirmation"
          className={textLinkVariants()}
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
      {outcome && <Notice tone={outcome.ok ? "success" : "error"}>{outcome.message}</Notice>}
    </section>
  );
}
