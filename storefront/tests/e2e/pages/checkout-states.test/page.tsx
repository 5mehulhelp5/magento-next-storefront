import type { ReactNode } from "react";

import { cn } from "cn";

import { AddressStepForm } from "@/components/checkout/address-step";
import { SignInOffer } from "@/components/checkout/sign-in-offer";
import type { AddressStepQuote } from "@/components/checkout/address-step";
import type { CheckoutAddress } from "@/lib/checkout/types";
import type { AccountAddress } from "@/lib/customer/types";
import type { AddressFormConfig } from "@/lib/store/types";

// The canvas's "Checkout · step 1 states" (design/manifest.ts, spec 11; P6-5): the board's panels,
// each the real step 1's form in the state the panel draws (what a panel leaves out is omitted in
// the manifest), in the board's frame and with its notes'
// words: a signed-in customer's saved addresses, a billing address that differs from the shipping
// one, and the sign-in card (opened by the board's setup). Static data: Anna Berg's two addresses
// of the Account boards, and the directory's countries the panels show.

export const ensureStatic = "navigation";

const CONFIG: AddressFormConfig = {
  countries: [
    {
      code: "DE",
      name: "Germany",
      regionRequired: false,
      postcodeRequired: true,
      regions: [{ id: 82, code: "BER", name: "Berlin" }],
    },
    {
      code: "GB",
      name: "United Kingdom",
      regionRequired: false,
      postcodeRequired: false,
      regions: [],
    },
    {
      code: "US",
      name: "United States",
      regionRequired: true,
      postcodeRequired: true,
      regions: [{ id: 49, code: "OR", name: "Oregon" }],
    },
  ],
  defaultCountry: "US",
  streetLines: 2,
  telephoneRequired: true,
  company: "optional",
  vatId: "hidden",
};

const anna = { firstName: "Anna", lastName: "Berg", company: null } as const;

const SAVED: readonly AccountAddress[] = [
  {
    ...anna,
    id: 1,
    uid: "MQ==",
    street: ["24 Harbour Street"],
    city: "Portland",
    region: { code: "OR", name: "Oregon", id: 49 },
    postcode: "97204",
    countryCode: "US",
    telephone: "5035550100",
    defaultShipping: true,
    defaultBilling: false,
    vatId: null,
  },
  {
    ...anna,
    id: 2,
    uid: "Mg==",
    street: ["Lindenstraße 12"],
    city: "Berlin",
    region: null,
    postcode: "10969",
    countryCode: "DE",
    telephone: "030123456",
    defaultShipping: false,
    defaultBilling: false,
    vatId: null,
  },
];

const quoteAddress = (address: AccountAddress): CheckoutAddress => ({
  ...address,
  countryName: address.countryCode,
  customerAddressUid: null,
});

const NOTHING: AddressStepQuote = {
  email: null,
  isVirtual: false,
  shippingAddress: null,
  billingAddress: null,
};

/** Shipping to Portland, billed to Berlin: the step opens with the billing address's fields. */
const BILLED_ELSEWHERE: AddressStepQuote = {
  ...NOTHING,
  shippingAddress: quoteAddress(SAVED[0]!),
  billingAddress: quoteAddress(SAVED[1]!),
};

function Panel({
  slot,
  note,
  className,
  children,
}: {
  slot: string;
  note: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section data-slot={slot} className={cn("flex flex-col gap-3 border bg-card p-4", className)}>
      <p className="figure m-0 text-xs leading-5 text-muted-foreground">{note}</p>
      {children}
    </section>
  );
}

export default function CheckoutStatesFixture() {
  return (
    <main data-template="checkout-states" className="flex w-full flex-col gap-4 p-4">
      <h1 className="heading m-0 text-[20px] leading-7">
        Step 1 states: address, billing, sign-in
      </h1>
      <Panel slot="states-saved" note="signed in · saved addresses">
        <AddressStepForm quote={NOTHING} signedIn addresses={SAVED} config={CONFIG} />
      </Panel>
      <Panel slot="states-billing" note="billing differs from shipping">
        <AddressStepForm quote={BILLED_ELSEWHERE} signedIn={false} addresses={[]} config={CONFIG} />
      </Panel>
      {/* The sign-in card is the panel itself: its own edge and padding are the panel's. */}
      <Panel
        slot="states-sign-in"
        note="sign in from checkout"
        className="[&>[data-slot=checkout-sign-in]]:border-0 [&>[data-slot=checkout-sign-in]]:bg-transparent [&>[data-slot=checkout-sign-in]]:p-0"
      >
        <SignInOffer botCheck={false}>
          <AddressStepForm quote={NOTHING} signedIn={false} addresses={[]} config={CONFIG} />
        </SignInOffer>
      </Panel>
    </main>
  );
}
