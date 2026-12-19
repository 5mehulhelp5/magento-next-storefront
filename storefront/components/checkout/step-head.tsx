import type { ReactNode } from "react";

import { cn } from "cn";

// A checkout step's head (the Checkout boards): its number in a 24 px circle and its title; a done
// step's number is a tick in an outlined circle, with "Change" at the end of the row (`action`).

export type StepState = "active" | "done" | "todo";

/**
 * The step's number in its 24 px circle: ink while active, outlined while still to come or done.
 * Read with its step ("2 Delivery"), as the boards name each step.
 */
export function StepMark({ state, children }: { state: StepState; children: ReactNode }) {
  return (
    <span
      className={cn(
        "figure inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs",
        state === "active" && "bg-foreground text-background",
        state === "done" && "border border-foreground bg-background text-foreground",
        state === "todo" && "border border-input text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

export function StepHead({
  number,
  title,
  state,
  action,
}: {
  number: ReactNode;
  title: string;
  state: StepState;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 px-5 py-4">
      <StepMark state={state}>{number}</StepMark>
      <h2
        className={cn("heading m-0 text-lg leading-7", state === "todo" && "text-muted-foreground")}
      >
        {title}
      </h2>
      {action}
    </div>
  );
}
