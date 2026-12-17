"use client";

import * as React from "react";
import { Toast as ToastPrimitive } from "@base-ui/react/toast";
import { cn } from "cn";
import { CircleAlertIcon, CircleCheckIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  TOAST_LIMIT,
  createToastRouter,
  type NotifyInput,
  type ToastSink,
} from "@/components/ui/toast-policy";

/**
 * Toasts as the design system's Toast and ToastRegion draw them (#546; research 20): the page's
 * region is fixed to the bottom of the window, outside every container, so nothing on the page
 * moves; while a modal (the cart drawer, a dialog) has a `ModalToastRegion`, toasts go into it,
 * below its title row, where the modal lets them be pressed and reached by keyboard. Callers raise
 * one only through `notify()`; the timing and routing rules are `toast-policy.ts`'s.
 */

const pageToasts = ToastPrimitive.createToastManager();
const router = createToastRouter(pageToasts as unknown as ToastSink);

/** Raises a toast in the region on top; returns its id. */
function notify(input: NotifyInput): string {
  return router.notify(input);
}

const ACTION_RENDER = <Button variant="outline" size="sm" />;
const CLOSE_RENDER = <Button variant="ghost" size="icon-sm" />;

function ToastList({ closeLabel, swipe }: { closeLabel: string; swipe: "down" | "up" }) {
  const { toasts } = ToastPrimitive.useToastManager();
  return toasts.map((item) => {
    const error = item.type === "error";
    return (
      <ToastPrimitive.Root
        key={item.id}
        toast={item}
        swipeDirection={[swipe, "right"]}
        // Escape closes the focused toast (Base UI's own handler) and goes no further, so the
        // drawer or dialog around it stays open.
        onKeyDown={(event) => {
          if (event.key === "Escape") event.stopPropagation();
        }}
        data-slot="toast"
        data-tone={item.type}
        className={cn(
          "pointer-events-auto flex w-full items-start gap-2.5 rounded-lg border bg-popover p-3 text-popover-foreground shadow-md outline-none focus-visible:focus-ring",
          "[transform:translate(var(--toast-swipe-movement-x),var(--toast-swipe-movement-y))]",
          "transition-[opacity,transform] duration-(--duration-slow) ease-standard",
          swipe === "down"
            ? "data-starting-style:[transform:translateY(8px)]"
            : "data-starting-style:[transform:translateY(-8px)]",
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
            className={cn("m-0 text-sm font-semibold wrap-anywhere", error && "text-destructive")}
          />
          <ToastPrimitive.Description
            data-slot="toast-description"
            className="m-0 text-[13px] leading-[18px] text-muted-foreground"
          />
        </div>
        {item.actionProps && (
          <ToastPrimitive.Action
            data-slot="toast-action"
            render={ACTION_RENDER}
            className="shrink-0"
          />
        )}
        <ToastPrimitive.Close data-slot="toast-close" aria-label={closeLabel} render={CLOSE_RENDER}>
          <XIcon aria-hidden="true" />
        </ToastPrimitive.Close>
      </ToastPrimitive.Root>
    );
  });
}

/**
 * The page's region, mounted once by the shop frame at hydration, empty, so it is a live region
 * before its first toast. On phones 8 px above the bottom edge with 16 px gutters; from `md` 32 px
 * from the bottom and right edges, 380 px wide. The newest toast is nearest the edge.
 */
function PageToaster({
  closeLabel,
  regionLabel,
  children,
}: {
  /** The close button's accessible name on every toast (from the message catalogue). */
  closeLabel: string;
  /** The region's accessible name (from the message catalogue). */
  regionLabel: string;
  children?: React.ReactNode;
}) {
  return (
    <ToastPrimitive.Provider toastManager={pageToasts} limit={TOAST_LIMIT} timeout={0}>
      {children}
      <ToastPrimitive.Portal data-slot="toast-portal">
        <ToastPrimitive.Viewport
          data-slot="toast-region"
          aria-label={regionLabel}
          className={cn(
            "pointer-events-none fixed right-4 bottom-[calc(8px+env(safe-area-inset-bottom,0px))] left-4 z-40 flex flex-col-reverse gap-2 outline-none",
            "md:right-8 md:bottom-[calc(32px+env(safe-area-inset-bottom,0px))] md:left-auto md:w-95",
          )}
        >
          <ToastList closeLabel={closeLabel} swipe="down" />
        </ToastPrimitive.Viewport>
      </ToastPrimitive.Portal>
    </ToastPrimitive.Provider>
  );
}

/**
 * A modal's region: inside its popup, below its title row (61 px with its 36 px close button), over
 * its content, 8 px from its edges; the newest toast at the top. While it is mounted, `notify()`
 * sends here; when it unmounts, its open toasts move to the region below with their time left.
 */
function ModalToastRegion({
  closeLabel,
  regionLabel,
  className,
}: {
  closeLabel: string;
  regionLabel: string;
  className?: string;
}) {
  const [manager] = React.useState(ToastPrimitive.createToastManager);
  React.useLayoutEffect(() => {
    const sink = manager as unknown as ToastSink;
    router.register(sink);
    return () => router.release(sink);
  }, [manager]);
  return (
    <ToastPrimitive.Provider toastManager={manager} limit={TOAST_LIMIT} timeout={0}>
      <ToastPrimitive.Viewport
        data-slot="toast-region"
        data-modal=""
        aria-label={regionLabel}
        className={cn(
          "pointer-events-none absolute inset-x-2 top-[69px] z-10 flex flex-col gap-2 outline-none",
          className,
        )}
      >
        <ToastList closeLabel={closeLabel} swipe="up" />
      </ToastPrimitive.Viewport>
    </ToastPrimitive.Provider>
  );
}

export { ModalToastRegion, PageToaster, notify };
