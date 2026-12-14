import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cn } from "cn";

import { buttonVariants, type ButtonVariantProps } from "@/components/ui/button-variants";

// The shop's button (spec 07 section 4): Base UI's button with the one set of button classes
// (`button-variants.ts`, #347). Base UI's button defaults to `type="button"`; a form's submit
// button says `type="submit"`.
function Button({
  className,
  variant,
  size,
  busy,
  ...props
}: Omit<ButtonPrimitive.Props, "className"> & ButtonVariantProps & { className?: string }) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, busy }), className)}
      aria-busy={busy || undefined}
      {...props}
    />
  );
}

export { Button };
