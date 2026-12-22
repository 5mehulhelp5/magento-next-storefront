import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { heldValue } from "@/components/forms/held-value";
import { keepValues } from "@/components/forms/keep-values";
import { useSend } from "@/components/forms/use-send";

// A one-field form sent to a Server Action (D-121: React Hook Form only from two fields; it would
// add about 14 KB and give one field nothing). The same parts as `useServerForm`'s forms: the
// field's rule written from the action's shared limits, the catalogue's message under the field
// (shadcn's `Field` and `FieldError`), the action's strict parse deciding (rule 13), its refusal on
// the field or as the form's error, and a `useTransition` around the send as the pending state.
// The form element takes `action` (a function, so the browser cannot send it before hydration)
// and `noValidate`.

/** The text in the field, which is not yet in the state while the page hydrates; null for none. */
function textIn(input: HTMLInputElement | null): string | null {
  const held = input && heldValue(input)?.value;
  return typeof held === "string" && held !== "" ? held : null;
}

export function useFieldForm({
  validate,
  initial = "",
}: {
  /** The field's rule: true when it passes, else its message. */
  validate: (value: string) => true | string;
  /** The value the field starts with (what Magento already holds, such as a quote's address). */
  initial?: string;
}) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const { pending, start } = useSend();
  const ref = useRef<HTMLInputElement>(null);
  // After every render: a dialog mounts its form later than this hook.
  useEffect(() => keepValues(ref.current?.form));
  // What was typed or filled in before hydration: React leaves it in the field and calls no
  // `onChange`, so the state takes it over (D-218).
  const taken = useRef(false);
  useLayoutEffect(() => {
    // Once only: the effect runs again when Next.js shows a kept page.
    if (taken.current) return;
    taken.current = true;
    const held = textIn(ref.current);
    // oxlint-disable-next-line react/set-state-in-effect -- the text the browser gave the field before hydration; read in render, the client's first render would differ from the server's
    if (held !== null) setValue(held);
  }, []);
  return {
    value,
    pending,
    /** The field's message while it is refused, by its rule or by the action. */
    error,
    /** The action's refusal of the form as a whole. */
    formError,
    /** The input's props: its value, its ref (focused when refused) and its change. */
    input: {
      ref,
      value,
      onChange: (event: { target: { value: string } }) => {
        const next = event.target.value;
        setValue(next);
        // A refused field is checked again as it changes, as React Hook Form does after a send.
        if (error !== null) {
          const checked = validate(next);
          setError(checked === true ? null : checked);
        }
      },
    },
    /**
     * The form element's `action`: checks the field (focusing it when refused) and, when it passes,
     * calls `send` with its value inside the transition.
     */
    action: (send: (value: string) => Promise<void>) => () => {
      // Every send clears the last one's answer, as React Hook Form's does its root error: a notice
      // from an earlier send never stays beside a field refused by its own rule.
      setFormError(null);
      // React replays a press made before hydration ahead of the render with the taken-over state.
      const sent = textIn(ref.current) ?? value;
      const checked = validate(sent);
      if (checked !== true) {
        setError(checked);
        ref.current?.focus();
        return;
      }
      setError(null);
      start(() => send(sent));
    },
    /** Shows the action's refusal on the field. */
    refuse: (message: string) => setError(message),
    /** Shows the action's refusal as the form's own error. */
    refuseForm: (message: string) => setFormError(message),
    /** Empties the field (after a send it no longer needs). */
    clear: () => {
      setValue("");
      setError(null);
    },
  };
}
