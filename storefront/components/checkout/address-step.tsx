"use client";

import { CircleAlertIcon, PlusIcon } from "lucide-react";
import { unstable_isUnrecognizedActionError, useRouter } from "next/navigation";
import { useId } from "react";
import { Controller, useWatch } from "react-hook-form";
import type { Path } from "react-hook-form";

import { CheckboxField } from "@/components/account/rhf-fields";
import {
  AddressFieldset,
  addressMessage,
  addressValues,
  toAddressFields,
} from "@/components/address/address-fields";
import type { AddressStart, AddressValues } from "@/components/address/address-fields";
import { savedAddressText, checkoutAddressLine } from "@/components/checkout/address-text";
import { SignInOffer } from "@/components/checkout/sign-in-offer";
import { StepHead } from "@/components/checkout/step-head";
import { useServerForm } from "@/components/forms/server-form";
import { useLocale, useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { textLinkVariants } from "@/components/ui/text-link-variants";
import { sameAddress } from "@/lib/checkout/address";
import { setCheckoutAddress } from "@/lib/checkout/action";
import type { CheckoutAddress } from "@/lib/checkout/types";
import { addressProblems } from "@/lib/address/rules";
import type { AddressField } from "@/lib/address/types";
import { isEmail } from "@/lib/customer/limits";
import type { AccountAddress } from "@/lib/customer/types";
import type { AddressFormConfig } from "@/lib/store/types";

// Step 1 of the checkout, "Contact and address" (the Checkout boards, "Checkout · step 1 states";
// spec 06 sections 2 and 3): a guest's e-mail, then the address form, or a signed-in customer's
// saved addresses with "Use a new address"; the billing address the shipping address unless the
// shopper unticks it. "Continue" sends it all to `setCheckoutAddress`, whose strict parse and the
// country's rules decide; the quote keeps it, so a reload shows the step done, as the delivery
// boards draw it, with "Change" to open the form again. React Hook Form, as every form with two or
// more fields (D-121).

/**
 * Reloads the page, which continues from the quote (spec 06 section 2): a step's action that the
 * deployment serving this tab no longer knows (no Skew Protection on Hobby, D-042), or a quote that
 * changed under the tab (another tab signed in or emptied the cart). Only an unsent draft is lost.
 */
export function continueFromQuote(): void {
  window.location.reload();
}

type Values = {
  email: string;
  /** The chosen saved address's `uid`; empty for a new address. */
  savedUid: string;
  shipping: AddressValues;
  /** Save a signed-in customer's new address in the address book. */
  save: boolean;
  billingSame: boolean;
  billing: AddressValues;
};

const ADDRESS_FIELDS: readonly string[] = [
  "firstName",
  "lastName",
  "company",
  "countryCode",
  "street",
  "streetMore",
  "postcode",
  "city",
  "regionId",
  "region",
  "telephone",
  "vatId",
];

function start(address: CheckoutAddress | AccountAddress | null): AddressStart | null {
  return address && { ...address, region: address.region };
}

/** The step's quote: what step 1 has set on it. */
export type AddressStepQuote = {
  readonly email: string | null;
  readonly isVirtual: boolean;
  readonly shippingAddress: CheckoutAddress | null;
  readonly billingAddress: CheckoutAddress | null;
};

/** Step 1 is done when the quote holds what it sets: the e-mail and the addresses. */
export function done(quote: AddressStepQuote): boolean {
  return (
    quote.email !== null &&
    quote.billingAddress !== null &&
    (quote.isVirtual || quote.shippingAddress !== null)
  );
}

export function AddressStep({
  quote,
  signedIn,
  addresses,
  config,
  botCheck,
  open,
  busy,
  onChange,
  onDone,
}: {
  quote: AddressStepQuote;
  signedIn: boolean;
  /** A signed-in customer's address book. */
  addresses: readonly AccountAddress[];
  config: AddressFormConfig;
  botCheck: boolean;
  /** Whether the step is open: always while the quote lacks what it sets, else after Change. */
  open: boolean;
  /** The quote took the step and the page is reading it again: the form waits, Continue busy. */
  busy: boolean;
  /** "Change" on the done step. */
  onChange: () => void;
  /** Called when the quote took the step: the checkout opens the next step and reads the quote. */
  onDone: () => void;
}) {
  const t = useTranslator();
  const locale = useLocale();
  // A cart with only virtual or downloadable items asks for the billing address alone (#67).
  const title = t(quote.isVirtual ? "checkout.stepContactVirtual" : "checkout.stepContact");
  if (done(quote) && !open) {
    const address = quote.isVirtual ? quote.billingAddress : quote.shippingAddress;
    return (
      <>
        <StepHead
          number={
            <>
              <span aria-hidden="true">{t("checkout.stepDoneMark")}</span>
              <span className="sr-only">{t("checkout.stepDone")}</span>
            </>
          }
          title={title}
          state="done"
          action={
            <button
              type="button"
              className={textLinkVariants({ size: "sm", className: "ml-auto" })}
              onClick={onChange}
            >
              {t("checkout.change")}
            </button>
          }
        />
        <div
          data-slot="checkout-contact-done"
          className="flex flex-col gap-0.5 pr-5 pb-4 pl-14 text-muted-foreground"
        >
          <span>{quote.email}</span>
          {address && <span>{checkoutAddressLine(address, locale)}</span>}
        </div>
      </>
    );
  }
  const form = (
    <AddressStepForm
      quote={quote}
      signedIn={signedIn}
      addresses={addresses}
      config={config}
      onDone={onDone}
      busy={busy}
    />
  );
  return (
    <>
      <StepHead number={1} title={title} state="active" />
      <div className="flex flex-col gap-5 p-5">
        {signedIn ? form : <SignInOffer botCheck={botCheck}>{form}</SignInOffer>}
      </div>
    </>
  );
}

/** Step 1's form on its own: the step draws it under its head, the placeholder inert. */
export function AddressStepForm({
  quote,
  signedIn,
  addresses,
  config,
  onDone,
  waiting = false,
  busy = false,
}: {
  quote: AddressStepQuote;
  signedIn: boolean;
  addresses: readonly AccountAddress[];
  config: AddressFormConfig;
  /** Called when the quote took the step; it reads the quote again (without it, the form does). */
  onDone?: () => void;
  /** The placeholder: the guest's form, empty and inert, while the quote is read. */
  waiting?: boolean;
  /** The step was taken and the page is reading the quote: Continue stays busy. */
  busy?: boolean;
}) {
  const t = useTranslator();
  const locale = useLocale();
  const router = useRouter();
  const id = useId();
  const country = config.defaultCountry ?? config.countries[0]?.code ?? "";
  // A cart with only virtual items has no shipping address: the form's address is its billing.
  const first = quote.isVirtual ? quote.billingAddress : quote.shippingAddress;
  const billing = quote.isVirtual ? null : quote.billingAddress;
  const lines = (address: CheckoutAddress | null) =>
    Math.max(config.streetLines, address?.street.length ?? 0, 1);
  // A quote address typed in, not from the address book, opens in the new address's form.
  const chosen =
    first && !first.customerAddressUid
      ? ""
      : (first?.customerAddressUid &&
          addresses.find((entry) => entry.uid === first.customerAddressUid)?.uid) ||
        addresses.find((entry) => entry.defaultShipping)?.uid ||
        addresses[0]?.uid ||
        "";
  const billingSame = !billing || !first || sameAddress(first, billing);
  const { form, pending, formError, action, refuse } = useServerForm<Values>({
    defaultValues: {
      email: quote.email ?? "",
      savedUid: signedIn ? chosen : "",
      shipping: addressValues(
        first?.customerAddressUid ? null : start(first),
        country,
        lines(first),
      ),
      // A signed-in customer's new address goes into the address book unless they untick it.
      save: true,
      billingSame,
      billing: addressValues(billingSame ? null : start(billing), country, lines(billing)),
    },
    message: () => t("checkout.unavailable"),
  });
  const savedUid = useWatch({ control: form.control, name: "savedUid" });
  const sameChecked = useWatch({ control: form.control, name: "billingSame" });
  const newAddress = !signedIn || savedUid === "";

  const refuseField = (path: string) => {
    // `billing.*` of a virtual cart is the form's own address.
    const [prefix, field] = path.split(".");
    const at = quote.isVirtual && prefix === "billing" ? "shipping" : prefix;
    if (path === "email") {
      form.setError("email", { type: "server", message: t("checkout.emailInvalid") });
      return true;
    }
    if ((at === "shipping" || at === "billing") && field && ADDRESS_FIELDS.includes(field)) {
      const values = toAddressFields(form.getValues(at), config);
      form.setError(`${at}.${field}` as Path<Values>, {
        type: "server",
        message: addressMessage(
          t,
          locale,
          field as AddressField,
          addressProblems(values, config)[field as AddressField] ?? "invalid",
          values.countryCode,
          config,
        ),
      });
      return true;
    }
    return false;
  };

  const submit = action(async (values) => {
    const fresh = {
      kind: "new" as const,
      address: toAddressFields(values.shipping, config),
      save: signedIn && values.save,
    };
    const address =
      signedIn && values.savedUid ? { kind: "saved" as const, uid: values.savedUid } : fresh;
    try {
      const result = await setCheckoutAddress({
        email: signedIn ? null : values.email.trim(),
        shipping: quote.isVirtual ? null : address,
        billing: quote.isVirtual
          ? address
          : values.billingSame
            ? "shipping"
            : { kind: "new", address: toAddressFields(values.billing, config), save: false },
      });
      if (result.ok) {
        if (onDone) onDone();
        else router.refresh();
        return;
      }
      if (result.reason === "gone" || result.reason === "customer") return continueFromQuote();
      if (result.reason === "invalid") {
        const shown = result.fields.map(refuseField);
        if (shown.every(Boolean)) return;
      }
      if (result.reason === "refused" && result.field === "email" && result.message) {
        form.setError("email", { type: "server", message: result.message });
      } else if (result.reason === "refused" && result.message) refuse(result.message);
      else refuse(t("checkout.unavailable"));
    } catch (error) {
      if (unstable_isUnrecognizedActionError(error)) return continueFromQuote();
      refuse(t("checkout.unavailable"));
    }
  });

  const email = !signedIn && (
    <Controller
      control={form.control}
      name="email"
      rules={{ validate: (value: string) => isEmail(value.trim()) || t("checkout.emailInvalid") }}
      render={({ field, fieldState }) => (
        <Field
          data-slot="checkout-email"
          data-invalid={fieldState.error ? true : undefined}
          className="max-w-90 md:col-span-2"
        >
          <FieldLabel htmlFor={`${id}-email`}>{t("checkout.email")}</FieldLabel>
          <Input
            {...field}
            id={`${id}-email`}
            type="email"
            autoComplete="email"
            required
            aria-invalid={fieldState.error ? true : undefined}
            aria-describedby={[`${id}-help`, fieldState.error && `${id}-error`]
              .filter(Boolean)
              .join(" ")}
          />
          <FieldDescription id={`${id}-help`}>{t("checkout.emailHelp")}</FieldDescription>
          {fieldState.error && (
            <FieldError id={`${id}-error`}>
              <CircleAlertIcon aria-hidden="true" />
              <span>{fieldState.error.message}</span>
            </FieldError>
          )}
        </Field>
      )}
    />
  );

  const fields = (
    <AddressFieldset
      form={form}
      name="shipping"
      config={config}
      streetLines={lines(first)}
      optional={false}
      telephoneHelp={quote.isVirtual ? undefined : t("checkout.telephoneHelp")}
      when={(all) => !signedIn || all.savedUid === ""}
      className="contents"
    />
  );

  return (
    <form
      data-slot="checkout-contact"
      aria-busy={waiting || undefined}
      inert={waiting}
      className="flex flex-col gap-5"
      action={submit}
      noValidate
    >
      {signedIn && addresses.length > 0 ? (
        <div data-slot="checkout-saved-addresses" className="flex flex-col gap-3">
          <h3 id={`${id}-ship-to`} className="m-0 text-base leading-6 font-semibold">
            {t("checkout.shipTo")}
          </h3>
          <Controller
            control={form.control}
            name="savedUid"
            render={({ field }) => (
              <RadioGroup aria-labelledby={`${id}-ship-to`} className="gap-3">
                {addresses.map((entry) => (
                  <Label key={entry.uid} variant="card">
                    <RadioGroupItem
                      name={field.name}
                      value={entry.uid}
                      checked={field.value === entry.uid}
                      onChange={() => field.onChange(entry.uid)}
                      onBlur={field.onBlur}
                    />
                    <span className="min-w-0 flex-1 whitespace-pre-line">
                      {savedAddressText(entry, locale)}
                    </span>
                  </Label>
                ))}
              </RadioGroup>
            )}
          />
          {newAddress ? (
            <div data-slot="checkout-address" className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {fields}
              <div className="md:col-span-2">
                <CheckboxField
                  control={form.control}
                  name="save"
                  label={t("checkout.saveAddress")}
                />
              </div>
            </div>
          ) : (
            <div>
              <button
                type="button"
                className={buttonVariants({ variant: "outline" })}
                onClick={() => form.setValue("savedUid", "")}
              >
                <PlusIcon aria-hidden="true" />
                {t("checkout.newAddress")}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div data-slot="checkout-address" className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {email}
          {fields}
          {/* A signed-in customer with no saved address yet: the same choice as a new one's. */}
          {signedIn && (
            <div className="md:col-span-2">
              <CheckboxField control={form.control} name="save" label={t("checkout.saveAddress")} />
            </div>
          )}
        </div>
      )}
      {!quote.isVirtual && (
        <div className="flex flex-col gap-3">
          <CheckboxField
            control={form.control}
            name="billingSame"
            label={t("checkout.billingSame")}
          />
          {/* The billing address's fields 12 px apart, as "Checkout · step 1 states" draws them. */}
          {!sameChecked && (
            <div
              data-slot="checkout-billing"
              className="grid grid-cols-1 gap-x-4 gap-y-3 md:grid-cols-2"
            >
              <AddressFieldset
                form={form}
                name="billing"
                config={config}
                streetLines={lines(billing)}
                optional={false}
                when={(all) => !all.billingSame}
                className="contents"
              />
            </div>
          )}
        </div>
      )}
      {formError && (
        <FieldError data-slot="checkout-contact-error">
          <CircleAlertIcon aria-hidden="true" />
          <span>{formError.message}</span>
        </FieldError>
      )}
      <div>
        <button
          type="submit"
          disabled={pending || busy || waiting}
          aria-busy={pending || busy || undefined}
          className={buttonVariants({ variant: "secondary", size: "lg", busy: pending || busy })}
        >
          {t(quote.isVirtual ? "checkout.continuePayment" : "checkout.continue")}
        </button>
      </div>
    </form>
  );
}

const NO_QUOTE: AddressStepQuote = {
  email: null,
  isVirtual: false,
  shippingAddress: null,
  billingAddress: null,
};

/**
 * Step 1 while Magento reads the quote, drawn as a guest's step so nothing moves when it arrives:
 * the head, the sign-in offer as text and the guest's form, empty and inert.
 */
export function AddressStepPlaceholder({ config }: { config: AddressFormConfig }) {
  const t = useTranslator();
  return (
    <>
      <StepHead number={1} title={t("checkout.stepContact")} state="active" />
      <div className="flex flex-col gap-5 p-5">
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted px-3 py-2.5">
          <span>{t("checkout.haveAccount")}</span>
          <span className="underline underline-offset-3">{t("checkout.signIn")}</span>
          <span className="text-muted-foreground">{t("checkout.signInAfter")}</span>
        </div>
        <AddressStepForm quote={NO_QUOTE} signedIn={false} addresses={[]} config={config} waiting />
      </div>
    </>
  );
}
