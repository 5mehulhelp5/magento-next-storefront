"use client";

import { CircleAlertIcon, ClockIcon, TriangleAlertIcon } from "lucide-react";

import { useTranslator } from "@/components/shell/locale-provider";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "cn";

// The note above "Place order", by the placement's state (the board `Checkout-placement-states`;
// spec 06 section 5.2): an icon, a title and a line, in ink, or in the destructive or warning
// colour; while placing, the icon is the design system's spinner, turning (the owner, 2026-12-20,
// #69 point 7). Placing and confirming are statuses read as they change; a failure is an alert.

export type PlacementNoteState =
  | { readonly kind: "placing" }
  | { readonly kind: "unknown" }
  | { readonly kind: "failed"; readonly message: string | null }
  | { readonly kind: "busy" }
  | { readonly kind: "error"; readonly message: string };

export function PlacementNote({ state }: { state: PlacementNoteState }) {
  const t = useTranslator();
  const [Icon, title, body, tone] =
    state.kind === "placing"
      ? [Spinner, t("checkout.placing"), t("checkout.placingHelp"), "ink"]
      : state.kind === "unknown"
        ? [ClockIcon, t("checkout.confirming"), t("checkout.confirmingHelp"), "ink"]
        : state.kind === "busy"
          ? [TriangleAlertIcon, t("checkout.placeBusy"), t("checkout.placeBusyHelp"), "warning"]
          : state.kind === "failed"
            ? [
                CircleAlertIcon,
                t("checkout.placeFailed"),
                state.message ?? t("checkout.placeFailedHelp"),
                "destructive",
              ]
            : [CircleAlertIcon, t("checkout.placeFailed"), state.message, "destructive"];
  const alert = tone !== "ink";
  return (
    <div
      data-slot="checkout-placement-note"
      data-state={state.kind}
      role={alert ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2",
        tone === "destructive" && "text-destructive",
        tone === "warning" && "text-warning",
      )}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="m-0 font-semibold">{title}</p>
        <p className="m-0 text-muted-foreground">{body}</p>
      </div>
    </div>
  );
}
