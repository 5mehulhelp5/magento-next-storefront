/**
 * What a form control holds in the browser, as the form's state keeps it: a checkbox's tick, the
 * chosen radio's value, else the text or the option. Null for a control with no value of its own (a
 * button, a fieldset, a radio that is not chosen).
 */
export function heldValue(control: Element): { name: string; value: string | boolean } | null {
  if (control instanceof HTMLInputElement) {
    if (control.type === "checkbox") return { name: control.name, value: control.checked };
    if (control.type === "radio" && !control.checked) return null;
    return { name: control.name, value: control.value };
  }
  if (control instanceof HTMLTextAreaElement || control instanceof HTMLSelectElement) {
    return { name: control.name, value: control.value };
  }
  return null;
}
