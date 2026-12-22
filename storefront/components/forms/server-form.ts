import { useTransition } from "react";
import { useForm } from "react-hook-form";
import type { DefaultValues, FieldValues, Path } from "react-hook-form";

import { useKeepFocus } from "@/lib/hooks/use-keep-focus";

// A form sent to a Server Action, the one way the shop builds one (D-121; spec 00 section 3.1):
// React Hook Form with shadcn's Field, each field a `Controller` in a `Field`. The browser checks
// the fields with React Hook Form's own rules, written from the limits the action's strict Zod
// schema uses (no Zod in the browser); they only show errors sooner. The action's strict parse
// always runs and decides, and what it refuses goes back into the form with `setError`: on a field
// it names, or on `root.server` for the form as a whole, which the next submit clears.
//
// The form element takes `action` (a function, so before hydration React keeps the browser from
// sending the form itself, which would put its fields in the URL) and `noValidate` (the messages
// are the catalogue's, under each field). Its pending state is `pending`, a `useTransition` around
// the send; a send that leaves the page awaits `leave`, so the form stays pending until it goes,
// and never longer.

export function useServerForm<Values extends FieldValues>({
  defaultValues,
  message,
}: {
  defaultValues: DefaultValues<Values>;
  /** A refused field's message, from the message catalogue. */
  message: (field: string) => string;
}) {
  const form = useForm<Values>({ defaultValues });
  const [pending, startTransition] = useTransition();
  useKeepFocus(pending);
  return {
    form,
    pending,
    /** The form's own error from the last send (`errors.root.server`). */
    formError: form.formState.errors.root?.server,
    /**
     * The form element's `action`: checks the fields (focusing the first refused one) and, when
     * they pass, calls `send` with the values inside the transition.
     */
    action: (send: (values: Values) => Promise<void>) => (): Promise<void> =>
      form.handleSubmit((values) => {
        startTransition(() => send(values));
      })(),
    /**
     * Marks the fields an action's `invalid` answer names, each with its message, and answers the
     * names that are not this form's fields (the reset link's token, the page's `next`). Only a
     * field of the form is marked: React Hook Form checks only its own fields again, so an error on
     * any other name would never clear and would keep the form from being sent again.
     */
    refuseFields: (fields: readonly string[]): string[] => {
      const others: string[] = [];
      for (const field of fields) {
        if (Object.hasOwn(defaultValues, field)) {
          form.setError(field as Path<Values>, { type: "server", message: message(field) });
        } else {
          others.push(field);
        }
      }
      return others;
    },
    /** Shows the action's refusal as the form's own error; `type` tells a caller's kinds apart. */
    refuse: (text: string, type = "server") => {
      form.setError("root.server", { type, message: text });
    },
  };
}

/**
 * A hard navigation (spec 00 rule 18) that keeps the form's transition pending until the page goes
 * (`pagehide`), so the button stays disabled meanwhile. The transition always ends: on `pagehide`,
 * so a page the back button restores from the back-forward cache is usable again, or after
 * `LEAVE_TIMEOUT_MS` if the navigation never happens (cancelled, or answered with no new page).
 */
export function leave(next: string): Promise<void> {
  return new Promise<void>((resolve) => {
    const done = () => {
      window.removeEventListener("pagehide", done);
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(done, LEAVE_TIMEOUT_MS);
    window.addEventListener("pagehide", done);
    window.location.assign(next);
  });
}

export const LEAVE_TIMEOUT_MS = 10_000;
