"use client";

import * as React from "react";
import { Toast as ToastPrimitive } from "@base-ui/react/toast";
import { cn } from "cn";
import { CircleAlertIcon, CircleCheckIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { TOAST_LIMIT, toastOptions, type NotifyInput } from "@/components/ui/toast-policy";

/**
 * Toasts as the design system's Toast and ToastRegion draw them (#546; research 20): one region,
 * fixed to the bottom of the window, outside every container, so nothing on the page moves. The
 * cart drawer has no toasts and a dialog keeps its messages inside it (the owner's second round,
 * #546). This module is loaded lazily by `toaster.tsx`, whose `useNotify()` callers use; the timing
 * rules are `toast-policy.ts`'s.
 */

const ACTION_RENDER = <Button variant="outline" size="sm" />;
const CLOSE_RENDER = <Button variant="ghost" size="icon-sm" />;
/** A paragraph, as the design system's Toast draws it (Base UI's default is an `h2`). */
const TITLE_RENDER = <p />;

function ToastList({ closeLabel }: { closeLabel: string }) {
  const { toasts } = ToastPrimitive.useToastManager();
  return toasts.map((item) => {
    const error = item.type === "error";
    return (
      <ToastPrimitive.Root
        key={item.id}
        toast={item}
        swipeDirection={["down", "left", "right"]}
        data-slot="toast"
        data-tone={item.type}
        className={cn(
          "pointer-events-auto flex w-full items-start gap-2.5 rounded-lg border bg-popover p-3 text-popover-foreground shadow-md outline-none focus-visible:focus-ring",
          "[transform:translate(var(--toast-swipe-movement-x),var(--toast-swipe-movement-y))]",
          "transition-[opacity,transform] duration-(--duration-slow) ease-standard",
          "data-starting-style:[transform:translateY(8px)]",
          "data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-(--duration-fast)",
          "data-limited:hidden",
          error && "border-destructive",
        )}
      >
        {error ? (
          <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
        ) : (
          <CircleCheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
        )}
        <div className="grid min-w-0 flex-1 gap-0.5">
          <ToastPrimitive.Title
            data-slot="toast-title"
            render={TITLE_RENDER}
            className={cn("m-0 text-sm font-semibold wrap-anywhere", error && "text-destructive")}
          />
          {item.description && (
            <ToastPrimitive.Description
              data-slot="toast-description"
              className="m-0 text-[13px] leading-[18px] text-muted-foreground"
            />
          )}
        </div>
        {item.actionProps && (
          <ToastPrimitive.Action
            data-slot="toast-action"
            render={ACTION_RENDER}
            className="shrink-0"
          />
        )}
        {/* Base UI hides Close from assistive technology while its stack is collapsed; this stack is
            never collapsed, so Close stays reachable in a screen reader's browse mode. */}
        <ToastPrimitive.Close
          data-slot="toast-close"
          aria-label={closeLabel}
          aria-hidden={false}
          render={CLOSE_RENDER}
        >
          <XIcon aria-hidden="true" />
        </ToastPrimitive.Close>
      </ToastPrimitive.Root>
    );
  });
}

/**
 * The page's region, mounted by the shop frame's `Toasts` with the first toast; the shop frame's
 * own live region, in the page from its load, announces each toast. Above the overlays of sheets and dialogs (`z-50`), so a
 * toast raised while one is open is never hidden under its scrim. On phones 8 px above the bottom
 * edge with 16 px gutters; from `md` 32 px from the bottom and right edges, 380 px wide. The newest
 * toast is nearest the edge.
 */
export default function PageToaster({
  closeLabel,
  regionLabel,
  onReady,
}: {
  /** The close button's accessible name on every toast (from the message catalogue). */
  closeLabel: string;
  /** The region's accessible name (from the message catalogue). */
  regionLabel: string;
  /** Receives the function that adds a toast, once Base UI's provider listens. */
  onReady: (add: (input: NotifyInput) => void) => void;
}) {
  const [manager] = React.useState(ToastPrimitive.createToastManager);
  // The open toast of each id: a toast raised again with its id closes that one and comes in anew,
  // so it visibly restarts (the Toast README's "the same message replaces itself").
  const open = React.useRef(new Map<string, string>());
  const raised = React.useRef(0);
  // After the provider's own effect (a child's effects run first), so nothing added is missed.
  React.useEffect(() => {
    onReady((input) => {
      const options = toastOptions(input);
      if (options.id === undefined) {
        manager.add(options);
        return;
      }
      const previous = open.current.get(options.id);
      if (previous !== undefined) manager.close(previous);
      raised.current += 1;
      const id = `${options.id}:${raised.current}`;
      open.current.set(options.id, id);
      manager.add({ ...options, id });
    });
  }, [manager, onReady]);
  return (
    <ToastPrimitive.Provider toastManager={manager} limit={TOAST_LIMIT} timeout={0}>
      <ToastPrimitive.Portal data-slot="toast-portal">
        <ToastPrimitive.Viewport
          data-slot="toast-region"
          aria-label={regionLabel}
          // Announced by the shop frame's own live region (`toaster.tsx`), mounted with the page.
          aria-live="off"
          className={cn(
            "pointer-events-none fixed right-4 bottom-[calc(8px+env(safe-area-inset-bottom,0px))] left-4 z-[60] flex flex-col-reverse gap-2 outline-none",
            "md:right-8 md:bottom-[calc(32px+env(safe-area-inset-bottom,0px))] md:left-auto md:w-95",
          )}
        >
          <ToastList closeLabel={closeLabel} />
        </ToastPrimitive.Viewport>
      </ToastPrimitive.Portal>
    </ToastPrimitive.Provider>
  );
}
