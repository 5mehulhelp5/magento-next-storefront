/**
 * Keeps React from resetting `form` after its action (#667): the fields are controlled, so a reset
 * only makes a checkbox, a radio or a select show its starting choice while the form's state still
 * holds, and sends, the shopper's. Answers the clean-up of an effect.
 */
export function keepValues(form: HTMLFormElement | null | undefined): () => void {
  const keep = (event: Event) => event.preventDefault();
  form?.addEventListener("reset", keep);
  return () => form?.removeEventListener("reset", keep);
}
