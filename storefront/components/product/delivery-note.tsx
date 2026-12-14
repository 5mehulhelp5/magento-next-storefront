import { InfoIcon } from "lucide-react";
import { unstable_rethrow } from "next/navigation";

import { NoticeText } from "@/blocks/Notice/view";
import { getSlotBlock } from "@/lib/cms/server";
import { SLOTS, slotNotice } from "@/lib/cms/slots";
import type { SlotNotice } from "@/lib/cms/slots";
import type { StoreContext } from "@/lib/store/request";

/**
 * The note's text and action. Never rejects: the note is optional (spec 04, section 4.6), so a read
 * that fails, the block's or its link's, shows no note and leaves the product as it is (rule 21).
 * The product page starts it with the product's own read, so on a cold cache the product waits for
 * the slower of the two rather than both in turn.
 */
export async function readDeliveryNote(store: StoreContext): Promise<SlotNotice | null> {
  try {
    return await slotNotice(store, await getSlotBlock(store, SLOTS.deliveryNote));
  } catch (error) {
    // Next.js's own signals (a read that must leave the static shell) are not failures.
    unstable_rethrow(error);
    console.error("The delivery note could not be read", { error });
    return null;
  }
}

/**
 * The delivery note near the buy box (spec 03, section 4): the global CMS block
 * `storefront-delivery-note`, beside an information icon, in the static shell. Rendered with the
 * product, with no hole of its own, so it is in place at first paint and moves nothing when the page
 * is revealed (#577). Exact delivery prices need an address and are shown only in checkout. No
 * block, or an empty one, shows nothing.
 */
export async function DeliveryNote({ notice: read }: { notice: Promise<SlotNotice | null> }) {
  const notice = await read;
  if (!notice) return null;
  return (
    <div data-slot="delivery-note" className="flex items-start gap-2.5 rounded-md border p-3">
      <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <p>
        <NoticeText text={notice.text} action={notice.action} />
      </p>
    </div>
  );
}
