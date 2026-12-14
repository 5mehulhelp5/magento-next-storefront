import { unstable_rethrow } from "next/navigation";

import { getSlotBlock } from "@/lib/cms/server";
import { contactDetails, SLOTS } from "@/lib/cms/slots";
import type { SafeHtml } from "@/lib/html/sanitize";
import { SanitizedHtml } from "@/lib/html/sanitized-html";
import type { StoreContext } from "@/lib/store/request";

/**
 * The details' sanitised paragraphs. Never rejects: a read or a sanitising that fails shows no box,
 * and the contact form is never lost to it (spec 00 rule 21), as when the details had a hole of
 * their own.
 */
export async function readContactDetails(store: StoreContext): Promise<SafeHtml[]> {
  try {
    return contactDetails(await getSlotBlock(store, SLOTS.contact));
  } catch (error) {
    // Next.js's own signals (a read that must leave the static shell) are not failures.
    unstable_rethrow(error);
    console.error("The contact details could not be read", { error });
    return [];
  }
}

/**
 * "Other ways to reach us" beside the contact form (the Contact board; spec 05 section 7, D-139):
 * the shop's own words from the global slot `storefront-contact`, its RichText blocks, in the static
 * shell. The page reads them with `readContactDetails` and renders this inline, with no hole, so the
 * box is in place at first paint and the footer below it does not move (#577). No block, or an empty
 * one, shows no box; a failed read shows none either, as for every global slot (spec 04 section 4.6).
 */
export function ContactDetails({ details, title }: { details: SafeHtml[]; title: string }) {
  if (details.length === 0) return null;
  return (
    <aside
      data-slot="contact-details"
      aria-label={title}
      className="flex min-w-0 flex-[0_1_320px] flex-col gap-3 border bg-card p-5"
    >
      <h2 className="m-0 text-base font-semibold">{title}</h2>
      {details.map((html, index) => (
        <SanitizedHtml
          key={index}
          html={html}
          paragraph
          className="text-muted-foreground [&_a]:underline [&_a]:underline-offset-3 [&_a]:focus-visible:focus-ring [&_p]:m-0"
        />
      ))}
    </aside>
  );
}
