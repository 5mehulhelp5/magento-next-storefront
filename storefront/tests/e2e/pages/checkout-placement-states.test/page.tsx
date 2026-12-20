import { PlaceOrderButton } from "@/components/checkout/payment-step";
import { PlacementNote } from "@/components/checkout/placement-note";
import type { PlacementNoteState } from "@/components/checkout/placement-note";

// The canvas's "Checkout · placing the order: states" (design/manifest.ts, spec 11; P6-7, #69): the
// Place order area by state, each the real note (`PlacementNote`) and button (`PlaceOrderButton`) in
// the board's frame, with the board's state code above. The failed panel's message stands in for
// Magento's refusal: it is the board's whole line, whose second sentence ("Your payment is safe…")
// the provider's payment state adds (part 2 of #69); an offline method's refusal is Magento's words
// alone. The board's fourth panel, "failed, payment released", needs that payment state too and is
// not drawn here.

export const ensureStatic = "navigation";

const STATES: readonly {
  code: string;
  slot: string;
  note: PlacementNoteState;
  button: "idle" | "placing" | "confirming";
}[] = [
  { code: "placing", slot: "placing", note: { kind: "placing" }, button: "placing" },
  { code: "unknown", slot: "unknown", note: { kind: "unknown" }, button: "confirming" },
  {
    code: "failed",
    slot: "failed",
    note: {
      kind: "failed",
      message:
        "Linen Wrap Dress, Olive, S is no longer in stock. Your payment is safe; it will be released if the order cannot be completed.",
    },
    button: "idle",
  },
  { code: "no lock (Redis down)", slot: "busy", note: { kind: "busy" }, button: "idle" },
];

export default function CheckoutPlacementStatesFixture() {
  return (
    <main data-template="checkout-placement-states" className="flex w-full flex-col gap-4 p-4">
      <h1 className="heading m-0 text-[20px] leading-7">The Place order area, by state</h1>
      {STATES.map((state) => (
        <section
          key={state.slot}
          data-slot={`states-placement-${state.slot}`}
          className="flex flex-col gap-2.5 border bg-card p-4"
        >
          <p className="figure m-0 text-xs leading-[14px] text-muted-foreground">{state.code}</p>
          <PlacementNote state={state.note} />
          <PlaceOrderButton state={state.button} />
        </section>
      ))}
    </main>
  );
}
