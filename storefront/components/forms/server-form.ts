import { useEffect, useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";
import { useForm } from "react-hook-form";
import type { DefaultValues, FieldValues, Path, PathValue } from "react-hook-form";

import { heldValue } from "@/components/forms/held-value";
import { keepValues } from "@/components/forms/keep-values";
import { useSend } from "@/components/forms/use-send";

// A form sent to a Server Action, the one way the shop builds one (D-121; spec 00 section 3.1):
// React Hook Form with shadcn's Field, each field a `Controller` in a `Field`. The browser checks
// the fields with React Hook Form's own rules, written from the limits the action's strict Zod
// schema uses (no Zod in the browser); they only show errors sooner. The action's strict parse
// always runs and decides, and what it refuses goes back into the form with `setError`: on a field
// it names, or on `root.server` for the form as a whole, which the next submit clears.
//
// The form element is spread with what `action(send)` answers: `action` (a function, so before
// hydration React keeps the browser from sending the form itself, which would put its fields in the
// URL), `noValidate` (the messages are the catalogue's, under each field) and `ref`, from which the
// form takes over what its fields hold when the page hydrates (D-218). Its pending state is
// `pending`, a `useTransition` around the send; a send that leaves the page awaits `leave`, so the
// form stays pending until it goes, and never longer.

/** What the form element is spread with. Its `action` is not in the type, so none is used alone. */
type FormProps = { ref: RefObject<HTMLFormElement | null>; noValidate: true };

export function useServerForm<Values extends FieldValues>({
  defaultValues,
  message,
}: {
  defaultValues: DefaultValues<Values>;
  /** A refused field's message, from the message catalogue. */
  message: (field: string) => string;
}) {
  const form = useForm<Values>({ defaultValues });
  const { pending, start } = useSend();
  const element = useRef<HTMLFormElement>(null);
  useEffect(() => keepValues(element.current), []);
  // What was typed, chosen or filled in before hydration: React leaves it in the field and calls no
  // `onChange`, and React Hook Form's own first render would write the starting value over it. So it
  // is taken over in the layout effect, before that render. A `useWatch` beside this hook subscribes
  // only after it, so the values are set once more when every effect of the commit has run.
  // Once only: the effects run again when Next.js shows a kept page, whose fields are the state's.
  const taken = useRef(false);
  const early = useRef<[Path<Values>, PathValue<Values, Path<Values>>][]>([]);
  useLayoutEffect(() => {
    if (taken.current) return;
    taken.current = true;
    for (const control of element.current?.elements ?? []) {
      const held = heldValue(control);
      // An empty field never replaces a value the form starts with (an address Magento holds).
      if (!held?.name || held.value === "") continue;
      const name = held.name as Path<Values>;
      const current: unknown = form.getValues(name);
      if (typeof current !== typeof held.value || current === held.value) continue;
      early.current.push([name, held.value as PathValue<Values, Path<Values>>]);
    }
    for (const [name, value] of early.current) form.setValue(name, value, { shouldDirty: true });
  }, [form]);
  useEffect(() => {
    for (const [name, value] of early.current) form.setValue(name, value, { shouldDirty: true });
    early.current = [];
  }, [form]);
  return {
    form,
    pending,
    /** The form's own error from the last send (`errors.root.server`). */
    formError: form.formState.errors.root?.server,
    /**
     * The form element's props, spread on it. Its `action` checks the fields (focusing the first
     * refused one) and, when they pass, calls `send` with the values inside the transition.
     */
    action: (send: (values: Values) => Promise<void>): FormProps => {
      const props: FormProps & { action: () => Promise<void> } = {
        ref: element,
        action: () => form.handleSubmit((values) => start(() => send(values)))(),
        noValidate: true,
      };
      return props;
    },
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
