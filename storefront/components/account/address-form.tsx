"use client";

import { useRouter } from "next/navigation";

import { signInAgain } from "@/components/account/account-actions";
import { Notice, useFailureMessage } from "@/components/account/form-parts";
import { CheckboxField, useAccountForm } from "@/components/account/rhf-fields";
import {
  AddressFieldset,
  addressMessage,
  addressValues,
  toAddressFields,
} from "@/components/address/address-fields";
import type { AddressValues } from "@/components/address/address-fields";
import { useLocale, useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import { Link } from "@/components/ui/link";
import { addressProblems } from "@/lib/address/rules";
import type { AddressField } from "@/lib/address/types";
import { createAddress, updateAddress } from "@/lib/customer/action";
import type { AccountAddress } from "@/lib/customer/types";
import type { AddressFormConfig } from "@/lib/store/types";

// The address book's form (spec 05 section 5): the checkout's address fields (spec 06 section 3,
// `AddressFieldset`) with the company and the two defaults. React Hook Form, as every form with two
// or more fields (D-121); `createAddress` or `updateAddress` decides, against the country's rules.

type Values = {
  address: AddressValues;
  defaultShipping: boolean;
  defaultBilling: boolean;
};

const ADDRESS_FIELDS: readonly AddressField[] = [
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
];

/** An edited address shows the street lines it has; a new one as many as Magento takes. */
function streetLinesOf(address: AccountAddress | null, config: AddressFormConfig): number {
  return address ? Math.max(address.street.length, 1) : config.streetLines;
}

function initial(address: AccountAddress | null, country: string, lines: number): Values {
  return {
    address: addressValues(
      address && {
        ...address,
        region: address.region && { id: address.region.id, name: address.region.name },
      },
      country,
      lines,
    ),
    defaultShipping: address?.defaultShipping ?? false,
    defaultBilling: address?.defaultBilling ?? false,
  };
}

export function AddressForm({
  address,
  config,
  country,
  waiting = false,
}: {
  address: AccountAddress | null;
  config: AddressFormConfig;
  /** The country a new address starts with. */
  country: string;
  /** The hole's placeholder: the form itself, empty and inert, while the address is read. */
  waiting?: boolean;
}) {
  const t = useTranslator();
  const locale = useLocale();
  const router = useRouter();
  const failureMessage = useFailureMessage();
  const lines = streetLinesOf(address, config);
  const { form, pending, formError, action, refuse } = useAccountForm<Values>(
    initial(address, country, lines),
  );
  const submit = action(async (values) => {
    const fields = toAddressFields(values.address, config);
    const input = {
      ...fields,
      streetMore: [...fields.streetMore],
      defaultShipping: values.defaultShipping,
      defaultBilling: values.defaultBilling,
    };
    let result;
    try {
      result = address
        ? await updateAddress({ uid: address.uid, address: input })
        : await createAddress({ address: input });
    } catch {
      result = { ok: false, reason: "unavailable" } as const;
    }
    if (result.ok) {
      // Next.js keeps this page mounted for a later visit: a new address starts empty again.
      form.reset(initial(address, country, lines));
      router.push("/account/addresses");
      router.refresh();
      return;
    }
    if (result.reason === "expired") return signInAgain();
    if (result.reason === "invalid") {
      const problems = addressProblems(fields, config);
      const refused = result.fields.filter((field): field is AddressField =>
        ADDRESS_FIELDS.includes(field as AddressField),
      );
      for (const field of refused) {
        form.setError(`address.${field}`, {
          type: "server",
          message: addressMessage(
            t,
            locale,
            field,
            problems[field] ?? "invalid",
            fields.countryCode,
            config,
          ),
        });
      }
      if (refused.length === result.fields.length) return;
    }
    refuse(
      result.reason === "refused"
        ? result.message
        : result.reason === "credentials"
          ? failureMessage("unavailable")
          : failureMessage(result.reason === "invalid" ? "invalid" : result.reason),
    );
  });
  const error = formError?.message;
  return (
    <form
      data-slot="address-form"
      aria-busy={waiting || undefined}
      inert={waiting}
      className="flex flex-col gap-6"
      action={submit}
      noValidate
    >
      {error && <Notice tone="error">{error}</Notice>}
      <div data-slot="address-fields" className="grid max-w-190 grid-cols-1 gap-4 md:grid-cols-2">
        <AddressFieldset
          form={form}
          name="address"
          config={config}
          streetLines={lines}
          company
          className="contents"
        />
        <div className="flex flex-col gap-2 md:col-span-2">
          <CheckboxField
            control={form.control}
            name="defaultShipping"
            label={t("account.defaultShippingCheck")}
          />
          <CheckboxField
            control={form.control}
            name="defaultBilling"
            label={t("account.defaultBillingCheck")}
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={pending}
          className={buttonVariants({ variant: "secondary" })}
        >
          {t("account.saveAddress")}
        </button>
        <Link
          href="/account/addresses"
          prefetch="hover"
          className={buttonVariants({ variant: "ghost" })}
        >
          {t("account.cancel")}
        </Link>
      </div>
    </form>
  );
}
