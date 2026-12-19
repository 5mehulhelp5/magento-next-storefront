"use client";

import { CircleAlertIcon } from "lucide-react";
import { unstable_isUnrecognizedActionError } from "next/navigation";
import { useId } from "react";
import type { ReactNode } from "react";

import { useFieldForm } from "@/components/forms/field-form";
import { useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { setCheckoutEmail } from "@/lib/checkout/action";
import { isEmail } from "@/lib/customer/limits";

/**
 * Reloads the page, which continues from the quote (spec 06 section 2): a step's action that the
 * deployment serving this tab no longer knows (no Skew Protection on Hobby, D-042), or a quote that
 * changed under the tab (another tab signed in or emptied the cart). Only an unsent draft is lost.
 */
export function continueFromQuote(): void {
  window.location.reload();
}

/**
 * The contact step (the Checkout boards' step 1, its e-mail field): a guest's address goes onto the
 * quote with `setGuestEmailOnCart`, so a reload shows it again. One field, so no form library
 * (`useFieldForm`, D-121); the action's strict parse decides (rule 13), Magento's refusal shows on
 * the field. The address fields between the e-mail and Continue are P6-5's (`children`).
 */
export function ContactForm({ email, children }: { email: string | null; children?: ReactNode }) {
  const t = useTranslator();
  const id = useId();
  const field = useFieldForm({
    initial: email ?? "",
    validate: (value) => isEmail(value.trim()) || t("checkout.emailInvalid"),
  });
  const submit = field.action(async (value) => {
    try {
      const result = await setCheckoutEmail({ email: value.trim() });
      if (result.ok) return;
      if (result.reason === "gone" || result.reason === "customer") return continueFromQuote();
      if (result.reason === "invalid") field.refuse(t("checkout.emailInvalid"));
      else if (result.reason === "refused" && result.message) field.refuse(result.message);
      else field.refuseForm(t("checkout.unavailable"));
    } catch (error) {
      if (unstable_isUnrecognizedActionError(error)) return continueFromQuote();
      field.refuseForm(t("checkout.unavailable"));
    }
  });
  const described = [`${id}-help`, field.error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <form data-slot="checkout-contact" className="flex flex-col gap-5" action={submit} noValidate>
      <Field
        data-slot="checkout-email"
        data-invalid={field.error ? true : undefined}
        className="max-w-90"
      >
        <FieldLabel htmlFor={`${id}-email`}>{t("checkout.email")}</FieldLabel>
        <Input
          {...field.input}
          id={`${id}-email`}
          name="email"
          type="email"
          autoComplete="email"
          required
          aria-invalid={field.error ? true : undefined}
          aria-describedby={described}
        />
        <FieldDescription id={`${id}-help`}>{t("checkout.emailHelp")}</FieldDescription>
        {field.error && (
          <FieldError id={`${id}-error`}>
            <CircleAlertIcon aria-hidden="true" />
            <span>{field.error}</span>
          </FieldError>
        )}
      </Field>
      {children}
      {field.formError && (
        <FieldError data-slot="checkout-contact-error">
          <CircleAlertIcon aria-hidden="true" />
          <span>{field.formError}</span>
        </FieldError>
      )}
      <div>
        <button
          type="submit"
          disabled={field.pending}
          aria-busy={field.pending || undefined}
          className={buttonVariants({ variant: "secondary", size: "lg", busy: field.pending })}
        >
          {t("checkout.continue")}
        </button>
      </div>
    </form>
  );
}
