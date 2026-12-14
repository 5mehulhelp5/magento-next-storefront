import { SearchIcon } from "lucide-react";
import type { ReactNode } from "react";

import { useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import { Link } from "@/components/ui/link";
import { Spinner } from "@/components/ui/spinner";
import { textLinkVariants } from "@/components/ui/text-link-variants";

// The account forms' frame (the AuthCard boards; #555, D-195): one card, 442 px wide, holding the
// 360 px form (the design system's Field width, so every field and button shares one edge), and
// the guest order link under it. Below `md` the card's frame goes and the form sits on the page.

/** The card and the guest order line; `slot` names the card for the tests and the boards. */
export function AccountCard({ slot, children }: { slot: string; children: ReactNode }) {
  const t = useTranslator();
  return (
    <div className="flex flex-col items-center gap-6">
      <section
        data-slot={slot}
        className="flex w-full max-w-[442px] justify-center pt-2 md:border md:bg-card md:p-10"
      >
        <div className="flex w-full max-w-90 flex-col gap-5">{children}</div>
      </section>
      <p
        data-slot="guest-order"
        className="m-0 flex w-full max-w-[442px] flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[13px] leading-[18px]"
      >
        <SearchIcon aria-hidden="true" className="size-4 shrink-0" />
        <span className="text-muted-foreground">{t("account.guestTitle")}</span>
        <Link href="/sales/guest/view" prefetch="hover" className={textLinkVariants()}>
          {t("account.findGuestOrder")}
        </Link>
      </p>
    </div>
  );
}

/** The heading block: the page's `<h1>` and the line under it, 8 px apart. */
export function AccountHeading({ title, intro }: { title: string; intro: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="heading m-0 text-[32px] leading-[38px] wrap-label">{title}</h1>
      <p className="m-0 text-muted-foreground">{intro}</p>
    </div>
  );
}

/** The other page's way in, under a rule: its question and an outline button (sign-in ↔ register). */
export function AccountSwitch({
  question,
  href,
  label,
}: {
  question: string;
  href: string;
  label: string;
}) {
  return (
    <div data-slot="account-switch" className="flex flex-col gap-3 border-t pt-5">
      <p className="m-0 font-medium">{question}</p>
      <Link
        href={href}
        prefetch="hover"
        className={buttonVariants({ variant: "outline", size: "lg", className: "w-full" })}
      >
        {label}
      </Link>
    </div>
  );
}

/**
 * A submit's words, and while it sends its spinner before them: inline, on the text's baseline and
 * a space apart, as the AuthForm board draws the icon inside the button's label.
 */
export function SubmitLabel({ pending, label }: { pending: boolean; label: string }) {
  if (!pending) return label;
  return (
    <span>
      <Spinner className="inline align-baseline" /> {label}
    </span>
  );
}
