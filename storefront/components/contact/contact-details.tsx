import { contactDetails } from "@/lib/cms/slots";
import type { CmsBlock } from "@/lib/cms/types";
import { SanitizedHtml } from "@/lib/html/sanitized-html";

/**
 * "Other ways to reach us" beside the contact form (the Contact board; spec 05 section 7, D-139):
 * the shop's own words from the global slot `storefront-contact`, its RichText blocks, in the static
 * shell. The page reads the block with `getSlotBlock` and renders this inline, with no hole, so the
 * box is in place at first paint and the footer below it does not move (#577). No block, or an empty
 * one, shows no box; a failed read is no block, as for every global slot (spec 04 section 4.6), so
 * the form is never lost to it (spec 00 rule 21).
 */
export function ContactDetails({ block, title }: { block: CmsBlock | null; title: string }) {
  const details = contactDetails(block);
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
