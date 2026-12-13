// Small enough for the shell's menu drawer, which every shop route loads: no imports.

/** A hard navigation after sign-in, registration or sign-out (spec 05 section 3, spec 00 rule 18). */
export function navigate(next: string): void {
  window.location.assign(next);
}
