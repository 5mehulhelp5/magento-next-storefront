"use client";

import { ErrorView } from "@/components/shell/error-view";
import { isUnavailableError } from "@/components/shell/unavailable-digest";
import { UnavailableView } from "@/components/shell/unavailable-view";

// An error outside every hole of the checkout. Holes have their own boundary (components/shell/hole.tsx).
export default function CheckoutError({ error, retry }: { error: unknown; retry: () => void }) {
  if (isUnavailableError(error)) return <UnavailableView retry={retry} />;
  return <ErrorView retry={retry} />;
}
