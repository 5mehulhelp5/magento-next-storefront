import { Link } from "@/components/ui/link";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import { headingAnchor } from "@/lib/html/anchor";
import type { CheckoutAgreement } from "@/lib/settings/types";

// An agreement's checkbox words (the board `Checkout-payment`; the owner, 2026-12-20, #69 point 2):
// Magento's checkbox text, with the agreement's name in it a link to the shop's page of that name,
// the CMS page whose URL key is the name in lower case with its words joined by hyphens ("Terms and
// conditions" → `/terms-and-conditions`), in the same tab. Text without the name stays plain.

export function AgreementText({ agreement }: { agreement: CheckoutAgreement }) {
  const text = agreement.checkboxText;
  const at = agreement.name
    ? text.toLocaleLowerCase().indexOf(agreement.name.toLocaleLowerCase())
    : -1;
  const path = headingAnchor(agreement.name);
  if (at < 0 || !path) return text;
  const end = at + agreement.name.length;
  return (
    <>
      {text.slice(0, at)}
      <Link href={`/${path}`} className={textLinkVariants()}>
        {text.slice(at, end)}
      </Link>
      {text.slice(end)}
    </>
  );
}
