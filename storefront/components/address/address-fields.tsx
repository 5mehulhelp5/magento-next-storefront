import { CircleAlertIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Controller, get, useWatch } from "react-hook-form";
import type { FieldValues, Path, PathValue, UseFormReturn } from "react-hook-form";

import { FieldView } from "@/components/account/form-parts";
import { useLocale, useTranslator } from "@/components/shell/locale-provider";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { addressLayout } from "@/lib/address/layout";
import type { LocalityField } from "@/lib/address/layout";
import { addressProblems, showsRegion } from "@/lib/address/rules";
import type { AddressField, AddressFields as Fields, AddressProblem } from "@/lib/address/types";
import {
  ADDRESS_LINE_LENGTH,
  NAME_LENGTH,
  POSTCODE_LENGTH,
  TELEPHONE_LENGTH,
} from "@/lib/customer/limits";
import { formatNumber } from "@/lib/format/number";
import type { ClientTranslate } from "@/lib/i18n/translate";
import type { AddressFormConfig } from "@/lib/store/types";

// The address form's fields (spec 06 section 3), one component for the checkout's addresses and the
// account's address book. They follow Magento's directory data and address configuration: the
// store's countries, a region select where Magento lists the country's regions (else a text field),
// the region and postcode required where Magento requires them, as many street lines as it takes,
// the phone required or optional as it says. The country's rules (`lib/address/rules.ts`) are the
// actions' own: the browser only shows their refusals sooner; the action's check decides.

/** An address as the form holds it: every field a string, the region's ID too. */
export type AddressValues = {
  firstName: string;
  lastName: string;
  company: string;
  countryCode: string;
  street: string;
  streetMore: string[];
  postcode: string;
  city: string;
  regionId: string;
  region: string;
  telephone: string;
  vatId: string;
};

/** An address the form starts from; its region is Magento's (an ID where Magento lists them). */
export type AddressStart = {
  readonly firstName: string;
  readonly lastName: string;
  readonly company: string | null;
  readonly countryCode: string;
  readonly street: readonly string[];
  readonly postcode: string | null;
  readonly city: string;
  readonly region: { readonly id: number | null; readonly name: string | null } | null;
  readonly telephone: string | null;
  readonly vatId?: string | null;
};

/** The form's values for `address`, or an empty address in `country` with `streetLines` lines. */
export function addressValues(
  address: AddressStart | null,
  country: string,
  streetLines: number,
): AddressValues {
  const more = Math.max(streetLines, address?.street.length ?? 0, 1) - 1;
  return {
    firstName: address?.firstName ?? "",
    lastName: address?.lastName ?? "",
    company: address?.company ?? "",
    countryCode: address?.countryCode || country,
    street: address?.street[0] ?? "",
    streetMore: Array.from({ length: more }, (_, index) => address?.street[index + 1] ?? ""),
    postcode: address?.postcode ?? "",
    city: address?.city ?? "",
    regionId: address?.region?.id ? String(address.region.id) : "",
    region: address?.region?.id ? "" : (address?.region?.name ?? ""),
    telephone: address?.telephone ?? "",
    vatId: address?.vatId ?? "",
  };
}

/** The values as the actions take them, trimmed: the region's ID only where Magento lists them. */
export function toAddressFields(values: AddressValues, config: AddressFormConfig): Fields {
  const country = config.countries.find((entry) => entry.code === values.countryCode);
  const listed = (country?.regions.length ?? 0) > 0;
  return {
    firstName: values.firstName.trim(),
    lastName: values.lastName.trim(),
    company: values.company.trim(),
    countryCode: values.countryCode,
    street: values.street.trim(),
    streetMore: values.streetMore.map((line) => line.trim()),
    postcode: values.postcode.trim(),
    city: values.city.trim(),
    regionId: listed && values.regionId ? Number(values.regionId) : null,
    region: listed ? "" : values.region.trim(),
    telephone: values.telephone.trim(),
    vatId: values.vatId.trim(),
  };
}

const NO_REGION = { regionId: null, region: "" } as const;

const MAX: Partial<Record<AddressField, number>> = {
  firstName: NAME_LENGTH.max,
  lastName: NAME_LENGTH.max,
  company: ADDRESS_LINE_LENGTH.max,
  vatId: ADDRESS_LINE_LENGTH.max,
  street: ADDRESS_LINE_LENGTH.max,
  streetMore: ADDRESS_LINE_LENGTH.max,
  city: ADDRESS_LINE_LENGTH.max,
  region: ADDRESS_LINE_LENGTH.max,
  postcode: POSTCODE_LENGTH.max,
  telephone: TELEPHONE_LENGTH.max,
};

/** A refused field's message, in the words of the country's layout. */
export function addressMessage(
  t: ClientTranslate,
  locale: string,
  field: AddressField,
  problem: AddressProblem,
  countryCode: string,
  config: AddressFormConfig,
): string {
  const max = MAX[field];
  if (problem === "tooLong" && max) {
    return t("address.tooLong", { max: formatNumber(max, locale) });
  }
  const country = config.countries.find((entry) => entry.code === countryCode)?.name ?? countryCode;
  const us = addressLayout(countryCode).names === "us";
  switch (field) {
    case "firstName":
      return t("address.firstNameRequired");
    case "lastName":
      return t("address.lastNameRequired");
    case "countryCode":
      return t("address.countryRequired");
    case "street":
      return t("address.streetRequired");
    case "streetMore":
      return t("address.streetInvalid");
    case "company":
      return t(problem === "required" ? "address.companyRequired" : "address.companyInvalid");
    case "vatId":
      return t(problem === "required" ? "address.vatIdRequired" : "address.vatIdInvalid");
    case "city":
      return t("address.cityRequired");
    case "postcode":
      return us ? t("address.zipRequired") : t("address.postcodeRequired", { country });
    case "regionId":
      return problem === "invalid"
        ? t("address.regionInvalid", { country })
        : us
          ? t("address.stateRequired")
          : t("address.regionRequired", { country });
    case "region":
      return t("address.regionTextRequired", { country });
    case "telephone":
      return t(problem === "required" ? "address.telephoneRequired" : "address.telephoneInvalid");
  }
}

/**
 * The address's fields in a form, at `name` in its values. `optional` shows the optional company
 * and VAT number fields the store shows (the address book's; the checkout shows only required
 * ones); `streetLines` is how many street fields show; `telephoneHelp` is the phone's
 * description (the checkout's). `className` is the grid's; `contents` puts the fields in the
 * caller's grid.
 */
export function AddressFieldset<Values extends FieldValues>({
  form,
  name,
  config,
  streetLines,
  optional,
  telephoneHelp,
  when,
  className,
}: {
  form: UseFormReturn<Values>;
  name: Path<Values>;
  config: AddressFormConfig;
  streetLines: number;
  optional: boolean;
  telephoneHelp?: string;
  /** Whether the form sends this address now; its fields are not checked otherwise. */
  when?: (values: Values) => boolean;
  className?: string;
}) {
  const t = useTranslator();
  const locale = useLocale();
  const id = useId();
  const path = (field: string) => `${name}.${field}` as Path<Values>;
  const values = useWatch({ control: form.control, name }) as AddressValues;
  const countryCode = values.countryCode;
  const country = config.countries.find((entry) => entry.code === countryCode);
  const regions = country?.regions ?? [];
  const layout = addressLayout(countryCode);
  const us = layout.names === "us";
  // The address the form started with: an optional region it had stays shown while it is edited,
  // even emptied; a country chosen since shows one only where Magento requires it.
  const [started] = useState(() => {
    const first = toAddressFields(form.getValues(name) as AddressValues, config);
    return { countryCode: first.countryCode, fields: first };
  });
  const had = started.countryCode === countryCode ? started.fields : NO_REGION;
  const regionShown = showsRegion(country, had);

  // A country chosen before hydration never ran the select's `onChange`: the region taken over with
  // it can be the first country's (D-218).
  const lastCountry = useRef(countryCode);
  useEffect(() => {
    if (lastCountry.current === countryCode) return;
    lastCountry.current = countryCode;
    const { regionId, region } = form.getValues(name) as AddressValues;
    const empty = "" as PathValue<Values, Path<Values>>;
    if (regionId && !regions.some((entry) => String(entry.id) === regionId)) {
      form.setValue(`${name}.regionId` as Path<Values>, empty);
    }
    // The text of the address the form started with is its own country's; text typed since stays.
    const old = countryCode !== started.countryCode && region.trim() === started.fields.region;
    if (region && (regions.length > 0 || !regionShown || old)) {
      form.setValue(`${name}.region` as Path<Values>, empty);
    }
  });

  /** The field's rule: the country's rules on the whole address, this field's refusal. */
  const rule = (field: AddressField, line?: number) => ({
    validate: (value: unknown, all: Values) => {
      if (when && !when(all)) return true;
      const current = toAddressFields(get(all, name) as AddressValues, config);
      let problem = addressProblems(current, config)[field];
      // A street line from 2 on: its own length, and the lines' count on the first of them only.
      if (line !== undefined && problem) {
        const tooLong = String(value).trim().length > ADDRESS_LINE_LENGTH.max;
        problem = tooLong ? "tooLong" : problem === "invalid" && line === 0 ? "invalid" : undefined;
      }
      return problem
        ? addressMessage(t, locale, field, problem, current.countryCode, config)
        : true;
    },
  });

  const select = (
    field: "countryCode" | "regionId",
    label: string,
    autoComplete: string,
    options: readonly { value: string; label: string }[],
    choose: string | null,
    span: boolean,
  ) => (
    <Controller
      key={field}
      control={form.control}
      name={path(field)}
      rules={rule(field)}
      render={({ field: control, fieldState }) => (
        <Field
          data-invalid={fieldState.error ? true : undefined}
          className={span ? "max-w-90 md:col-span-2" : "max-w-90"}
        >
          <FieldLabel htmlFor={`${id}-${field}`}>{label}</FieldLabel>
          <NativeSelect
            {...control}
            id={`${id}-${field}`}
            autoComplete={autoComplete}
            aria-invalid={fieldState.error ? true : undefined}
            aria-describedby={fieldState.error ? `${id}-${field}-error` : undefined}
            onChange={(event) => {
              control.onChange(event.target.value);
              if (field === "countryCode") {
                form.setValue(path("regionId"), "" as PathValue<Values, Path<Values>>);
                form.setValue(path("region"), "" as PathValue<Values, Path<Values>>);
              }
            }}
          >
            {choose !== null && <NativeSelectOption value="">{choose}</NativeSelectOption>}
            {options.map((option) => (
              <NativeSelectOption key={option.value} value={option.value}>
                {option.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          {fieldState.error && (
            <FieldError id={`${id}-${field}-error`}>
              <CircleAlertIcon aria-hidden="true" />
              <span>{fieldState.error.message}</span>
            </FieldError>
          )}
        </Field>
      )}
    />
  );

  const text = (
    field: AddressField,
    at: string,
    label: string,
    props: { autoComplete: string; span?: boolean; type?: string; description?: string },
  ) => (
    <Controller
      key={at}
      control={form.control}
      name={path(at)}
      rules={rule(field, field === "streetMore" ? Number(at.split(".")[1]) : undefined)}
      render={({ field: control, fieldState }) => (
        <FieldView
          {...control}
          value={control.value as string}
          label={label}
          type={props.type}
          autoComplete={props.autoComplete}
          description={props.description}
          error={fieldState.error?.message}
          className={props.span ? "md:col-span-2" : undefined}
        />
      )}
    />
  );

  const locality = (field: LocalityField) => {
    if (field === "city")
      return text("city", "city", t("address.city"), { autoComplete: "address-level2" });
    if (field === "postcode") {
      const label = us
        ? t("address.zip")
        : country && !country.postcodeRequired
          ? t("address.postcodeOptional")
          : t("address.postcode");
      return text("postcode", "postcode", label, { autoComplete: "postal-code" });
    }
    if (!regionShown) return null;
    if (regions.length > 0) {
      const label = us
        ? t("address.state")
        : country?.regionRequired
          ? t("address.region")
          : t("address.regionOptional");
      return select(
        "regionId",
        label,
        "address-level1",
        regions.map((region) => ({ value: String(region.id), label: region.name })),
        us ? t("address.stateChoose") : t("address.regionChoose"),
        false,
      );
    }
    return text("region", "region", t("address.region"), { autoComplete: "address-level1" });
  };

  return (
    <div className={className ?? "grid grid-cols-1 gap-4 md:grid-cols-2"}>
      {text("firstName", "firstName", t("address.firstName"), { autoComplete: "given-name" })}
      {text("lastName", "lastName", t("address.lastName"), { autoComplete: "family-name" })}
      {(config.company === "required" || (optional && config.company === "optional")) &&
        text(
          "company",
          "company",
          config.company === "required" ? t("address.companyLabel") : t("address.company"),
          { autoComplete: "organization", span: true },
        )}
      {/* A store that allows one country asks for none (spec 06 section 3). */}
      {(config.countries.length !== 1 || !country) &&
        select(
          "countryCode",
          t("address.country"),
          "country",
          config.countries.map((entry) => ({ value: entry.code, label: entry.name })),
          // An address in a country the store no longer allows: nothing valid is chosen.
          country ? null : t("address.countryChoose"),
          true,
        )}
      {text("street", "street", t("address.street"), { autoComplete: "address-line1", span: true })}
      {Array.from({ length: Math.max(streetLines, 1) - 1 }, (_, index) =>
        text(
          "streetMore",
          `streetMore.${index}`,
          index === 0 ? t("address.streetLine2") : t("address.streetLine", { line: index + 2 }),
          {
            autoComplete: index === 0 ? "address-line2" : index === 1 ? "address-line3" : "off",
            span: true,
          },
        ),
      )}
      {layout.locality.map(locality)}
      {text(
        "telephone",
        "telephone",
        config.telephoneRequired ? t("address.telephone") : t("address.telephoneOptional"),
        { autoComplete: "tel", type: "tel", description: telephoneHelp },
      )}
      {(config.vatId === "required" || (optional && config.vatId === "optional")) &&
        text(
          "vatId",
          "vatId",
          config.vatId === "required" ? t("address.vatId") : t("address.vatIdOptional"),
          { autoComplete: "off" },
        )}
    </div>
  );
}
