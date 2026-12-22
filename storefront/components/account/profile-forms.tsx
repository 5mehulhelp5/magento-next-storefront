"use client";

import { useState } from "react";
import { useWatch } from "react-hook-form";

import { signInAgain } from "@/components/account/account-actions";
import { Notice, useFailureMessage } from "@/components/account/form-parts";
import { TextField, useAccountForm } from "@/components/account/rhf-fields";
import { useTranslator } from "@/components/shell/locale-provider";
import { useNotify } from "@/components/ui/toaster";
import { buttonVariants } from "@/components/ui/button-variants";
import { changePassword, saveProfile } from "@/lib/customer/action";
import type { AccountSaveResult, ProfileSaveResult } from "@/lib/customer/types";
import type { ClientMessageKey } from "@/lib/i18n/translate";

// "Account · profile and password" (the Account-profile board; spec 05 section 5): the names and
// the e-mail address, which Magento changes only with the account's password, and the password
// itself, which Magento changes only with the current one. React Hook Form (D-121).

const SECTION = "flex flex-col gap-3.5 border p-5";
const TITLE = "heading m-0 text-[20px] leading-7";

const PASSWORD_MESSAGES: Readonly<Record<string, ClientMessageKey>> = {
  currentPassword: "account.passwordRequired",
  newPassword: "account.newPasswordRequired",
  password: "account.passwordRequired",
};

/** A send that did not come back reads as `unavailable`. */
async function sent<T extends AccountSaveResult | ProfileSaveResult>(
  request: () => Promise<T>,
): Promise<T | { ok: false; reason: "unavailable" }> {
  try {
    return await request();
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

export function ProfileForm({
  firstName,
  lastName,
  email,
  waiting = false,
}: {
  firstName: string;
  lastName: string;
  email: string;
  /** The hole's placeholder: the form itself, empty and inert, while the customer is read. */
  waiting?: boolean;
}) {
  const t = useTranslator();
  const failureMessage = useFailureMessage();
  const notify = useNotify();
  // The address Magento has now: the prop until a save changes it (the page is not read again).
  const [savedEmail, setSavedEmail] = useState(email);
  const { form, rules, pending, formError, action, refuseFields, refuse } = useAccountForm(
    { firstName, lastName, email, password: "" },
    {
      firstName: "account.firstNameRequired",
      lastName: "account.lastNameRequired",
      email: "account.emailInvalid",
      ...PASSWORD_MESSAGES,
    },
  );
  const typed = useWatch({ control: form.control, name: "email" });
  const changing = typed.trim().toLowerCase() !== savedEmail.toLowerCase();
  const submit = action(async (values) => {
    const result = await sent(() =>
      saveProfile({
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        email: values.email.trim(),
        password: changing ? values.password : "",
      }),
    );
    if (result.ok) {
      const saved = { ...values, email: values.email.trim(), password: "" };
      form.reset(saved);
      setSavedEmail(saved.email);
      // The form shows the saved values, so the toast closes after its time (#546).
      notify({
        tone: "success",
        title: t("account.detailsSaved"),
        id: "profile-saved",
        confirms: "elsewhere",
      });
      return;
    }
    if (result.reason === "expired") return signInAgain();
    if (result.reason === "signInAgain") {
      window.location.assign("/sign-in?email=1&next=%2Faccount%2Fprofile");
      return;
    }
    if (result.reason === "invalid") refuseFields(result.fields);
    if (result.reason === "credentials") {
      form.setError("password", { type: "server", message: t("account.currentPasswordWrong") });
      return;
    }
    if (result.reason === "partial") {
      refuse([t("account.namesSavedOnly"), result.message].filter(Boolean).join(" "));
      return;
    }
    refuse(result.reason === "refused" ? result.message : failureMessage(result.reason));
  });
  const error = formError?.message;
  return (
    <section
      aria-labelledby="profile-details"
      aria-busy={waiting || undefined}
      inert={waiting}
      data-slot="profile-details"
      className={`${SECTION} bg-card`}
    >
      <h2 id="profile-details" className={TITLE}>
        {t("account.detailsTitle")}
      </h2>
      {error && <Notice tone="error">{error}</Notice>}
      <form className="flex flex-col gap-3.5" {...submit}>
        <TextField
          control={form.control}
          name="firstName"
          rules={rules.firstName}
          autoComplete="given-name"
          required
          label={t("account.firstName")}
        />
        <TextField
          control={form.control}
          name="lastName"
          rules={rules.lastName}
          autoComplete="family-name"
          required
          label={t("account.lastName")}
        />
        <TextField
          control={form.control}
          name="email"
          rules={rules.email}
          type="email"
          autoComplete="email"
          required
          label={t("account.email")}
          description={t("account.emailChangeHelp")}
        />
        {changing && (
          <TextField
            control={form.control}
            name="password"
            rules={rules.password}
            type="password"
            autoComplete="current-password"
            required
            label={t("account.currentPassword")}
          />
        )}
        <div>
          <button
            type="submit"
            disabled={pending}
            className={buttonVariants({ variant: "secondary" })}
          >
            {t("account.saveDetails")}
          </button>
        </div>
      </form>
    </section>
  );
}

export function PasswordForm({
  waiting = false,
}: {
  /** The hole's placeholder: the form itself, inert, while the customer is read. */
  waiting?: boolean;
}) {
  const t = useTranslator();
  const failureMessage = useFailureMessage();
  const notify = useNotify();
  const { form, rules, pending, formError, action, refuseFields, refuse } = useAccountForm(
    { currentPassword: "", newPassword: "" },
    PASSWORD_MESSAGES,
  );
  const newPassword = {
    validate: (value: string) =>
      value.length === 0 ? t("account.newPasswordRequired") : rules.password.validate(value),
  };
  const submit = action(async (values) => {
    const result = await sent(() =>
      changePassword({ currentPassword: values.currentPassword, newPassword: values.newPassword }),
    );
    if (result.ok) {
      form.reset({ currentPassword: "", newPassword: "" });
      // The fields are emptied, so the toast is the only confirmation and stays until closed.
      notify({
        tone: "success",
        title: t("account.passwordChanged"),
        id: "password-changed",
        confirms: "only",
      });
      return;
    }
    if (result.reason === "expired") return signInAgain();
    if (result.reason === "invalid") refuseFields(result.fields);
    if (result.reason === "credentials") {
      // The new password is typed again with the right current one.
      form.resetField("newPassword");
      form.setError("currentPassword", {
        type: "server",
        message: t("account.currentPasswordWrong"),
      });
      return;
    }
    if (result.reason === "refused") {
      form.setError("newPassword", { type: "server", message: result.message });
      return;
    }
    refuse(failureMessage(result.reason));
  });
  const error = formError?.message;
  return (
    <section
      id="password"
      aria-labelledby="profile-password"
      aria-busy={waiting || undefined}
      inert={waiting}
      data-slot="profile-password"
      className={SECTION}
    >
      <h2 id="profile-password" className={TITLE}>
        {t("account.changePassword")}
      </h2>
      {error && <Notice tone="error">{error}</Notice>}
      <form className="flex flex-col gap-3.5" {...submit}>
        <TextField
          control={form.control}
          name="currentPassword"
          rules={rules.password}
          type="password"
          autoComplete="current-password"
          required
          label={t("account.currentPassword")}
        />
        <TextField
          control={form.control}
          name="newPassword"
          rules={newPassword}
          type="password"
          autoComplete="new-password"
          required
          label={t("account.newPassword")}
          description={t("account.passwordRule")}
        />
        <div>
          <button
            type="submit"
            disabled={pending}
            className={buttonVariants({ variant: "secondary" })}
          >
            {t("account.changePassword")}
          </button>
        </div>
      </form>
    </section>
  );
}
