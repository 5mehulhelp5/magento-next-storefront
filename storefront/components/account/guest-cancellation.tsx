"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { ReactNode } from "react";

import { SubmitLabel } from "@/components/account/account-card";
import { Notice } from "@/components/account/form-parts";
import { useTranslator } from "@/components/shell/locale-provider";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { Link } from "@/components/ui/link";
import { Placeholder } from "@/components/ui/placeholder";
import { useKeepFocus } from "@/lib/hooks/use-keep-focus";
import { confirmGuestCancellation } from "@/lib/order/action";
import { GUEST_ORDER_PAGE } from "@/lib/order/paths";
import type { CancellationLink, CancellationRead } from "@/lib/order/types";

// The page Magento's cancellation e-mail opens (the Account-cancel boards; spec 05 section 3,
// D-208): it asks, and only "Cancel order …" cancels, through `confirmGuestCancellation` with what
// the link carried. Then it says what came of it: canceled, a link that no longer works, or no
// answer, where the same button tries again.

/** The message around the order's number, which is set in the figures' font. */
function WithNumber({ text, number }: { text: string; number: string }) {
  const [before, after] = text.split("\u0000");
  return (
    <>
      {before}
      <span className="figure">{number}</span>
      {after}
    </>
  );
}

function Frame({
  title,
  busy,
  answered = false,
  children,
}: {
  title: ReactNode;
  busy?: true;
  /** The answer has replaced the question and its focused button: the heading takes the focus. */
  answered?: boolean;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (answered) heading.current?.focus();
  }, [answered]);
  return (
    <section
      data-slot="guest-cancellation"
      aria-busy={busy}
      data-footer-waits={busy && ""}
      className="mx-auto flex w-full max-w-120 flex-col gap-4"
    >
      <h1
        ref={heading}
        tabIndex={-1}
        className="heading m-0 text-[32px] leading-[38px] wrap-label outline-none"
      >
        {title}
      </h1>
      {children}
    </section>
  );
}

function Ask({
  number,
  link,
  onAnswer,
}: {
  number: string;
  link: CancellationLink;
  onAnswer: (read: CancellationRead) => void;
}) {
  const t = useTranslator();
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  useKeepFocus(pending);
  const cancel = () =>
    startTransition(async () => {
      setFailed(false);
      let result: Awaited<ReturnType<typeof confirmGuestCancellation>>;
      try {
        result = await confirmGuestCancellation(link);
      } catch {
        // No answer: Magento may have canceled it. The same press again finds out: the action then
        // reads the order, and sends nothing while the first press may still be running.
        result = { ok: false, reason: "unavailable" };
      }
      if (result.ok) onAnswer({ kind: "canceled", number: result.number });
      else if (result.reason === "refused") onAnswer({ kind: "invalid" });
      else setFailed(true);
    });
  return (
    <>
      {failed && <Notice tone="error">{t("account.guestCancelFailed")}</Notice>}
      <p className="m-0 text-muted-foreground">{t("account.guestCancelText")}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          size="lg"
          variant="destructive"
          disabled={pending}
          aria-busy={pending || undefined}
          onClick={cancel}
        >
          <SubmitLabel
            pending={pending}
            label={
              pending
                ? t("account.guestCancelSending")
                : t("account.guestCancelConfirm", { number })
            }
          />
        </Button>
        <Link
          href={GUEST_ORDER_PAGE}
          prefetch="hover"
          aria-disabled={pending || undefined}
          tabIndex={pending ? -1 : undefined}
          className={buttonVariants({ size: "lg", variant: "outline" })}
        >
          {t("account.cancelOrderKeep")}
        </Link>
      </div>
    </>
  );
}

export function GuestCancellation({ read }: { read: CancellationRead }) {
  const t = useTranslator();
  const [answer, setAnswer] = useState<CancellationRead | null>(null);
  const shown = answer ?? read;
  if (shown.kind === "open") {
    return (
      <Frame
        title={
          <WithNumber
            text={t("account.cancelOrderTitle", { number: "\u0000" })}
            number={shown.number}
          />
        }
      >
        <Ask number={shown.number} link={shown.link} onAnswer={setAnswer} />
      </Frame>
    );
  }
  if (shown.kind === "canceled") {
    return (
      <Frame title={t("account.guestCancelDoneTitle")} answered={answer !== null}>
        <Notice tone="success">
          <WithNumber
            text={t("account.guestCancelDone", { number: "\u0000" })}
            number={shown.number}
          />
        </Notice>
        <div>
          <Link href="/" className={buttonVariants({ size: "lg", variant: "secondary" })}>
            {t("account.continueShopping")}
          </Link>
        </div>
      </Frame>
    );
  }
  return (
    <Frame title={t("account.guestCancelPageTitle")} answered={answer !== null}>
      <Notice tone="error">{t("account.guestCancelRefused")}</Notice>
      <div>
        <Link
          href={GUEST_ORDER_PAGE}
          prefetch="hover"
          className={buttonVariants({ size: "lg", variant: "secondary" })}
        >
          {t("account.findGuestOrder")}
        </Link>
      </div>
    </Frame>
  );
}

/**
 * While the order is read: the question with its number and its line unknown, and its two buttons'
 * boxes without their words. The line keeps its own wrapping, so nothing moves when it arrives.
 */
export function GuestCancellationFallback() {
  const t = useTranslator();
  const [before, after] = t("account.cancelOrderTitle", { number: "\u0000" }).split("\u0000");
  return (
    <Frame
      busy
      title={
        <>
          {before}
          <span className="figure">
            <Placeholder chars={9} />
          </span>
          {after}
        </>
      }
    >
      <p className="relative m-0 text-muted-foreground">
        <span className="invisible">{t("account.guestCancelText")}</span>
        <span className="absolute inset-x-0 top-0">
          <Placeholder chars={40} />
        </span>
      </p>
      <div aria-hidden="true" className="flex flex-wrap gap-2">
        <span data-slot="button" className={buttonVariants({ size: "lg", variant: "destructive" })}>
          <span className="invisible">
            {t("account.guestCancelConfirm", { number: "000000000" })}
          </span>
        </span>
        <span className={buttonVariants({ size: "lg", variant: "outline" })}>
          <span className="invisible">{t("account.cancelOrderKeep")}</span>
        </span>
      </div>
    </Frame>
  );
}
