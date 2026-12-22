import { PasswordForm, ProfileForm } from "@/components/account/profile-forms";
import type { CustomerProfile } from "@/lib/customer/types";

// "Account · profile and password" (the Account-profile board): the details form beside the
// password form. `customer` null draws the hole's placeholder: both forms, empty and inert.

export function ProfileView({ customer }: { customer: CustomerProfile | null }) {
  return (
    <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
      <ProfileForm
        firstName={customer?.firstName ?? ""}
        lastName={customer?.lastName ?? ""}
        email={customer?.email ?? ""}
        waiting={!customer}
      />
      <PasswordForm waiting={!customer} />
    </div>
  );
}
