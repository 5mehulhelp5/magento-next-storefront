"use client";

import { ShoppingBagIcon } from "lucide-react";
import { useState } from "react";

import {
  preloadCartDrawer,
  useOptionalCart,
  useOptionalCartSnapshot,
} from "@/components/cart/cart-provider";
import { QuantityStepper } from "@/components/cart/quantity-stepper";
import { useCustomOptions } from "@/components/product/custom-options-context";
import { useLocale, useTranslator } from "@/components/shell/locale-provider";
import { buttonVariants } from "@/components/ui/button-variants";
import { Spinner } from "@/components/ui/spinner";
import { withCustomOptions, withQuantity } from "@/lib/cart/buy-item";
import { MAX_LINE_QUANTITY } from "@/lib/cart/types";
import type { BuyItem } from "@/lib/cart/types";

/**
 * The buy box's row as the Product boards draw it: the quantity stepper, then Add to cart as wide
 * as its label (the wishlist button follows it, `BuyBoxView`). Pressing it sends the add and opens
 * the cart drawer at once with the cart's lines and the new line in it (D-087), from the cart the
 * page read once it showed (#584). A press before that read has answered opens the drawer once it
 * has; the button shows its spinner while the add is on its way. The drawer's code starts loading
 * when the button is pointed at or focused. `disabled` while stock is not read yet or an option is
 * still to choose. `max` is the stock's "only n left", when Magento reports one. `stepper` false
 * leaves the stepper out (a grouped or downloadable product, P5-8); `label` replaces "Add to cart".
 * A product's custom options join the add when they can be sent; otherwise pressing it shows what
 * is missing on their form and adds nothing (D-150).
 */
export function AddToCart({
  item,
  disabled,
  max,
  stepper = true,
  label,
}: {
  item: BuyItem | null;
  disabled: boolean;
  max: number | null;
  stepper?: boolean;
  label?: string;
}) {
  const t = useTranslator();
  const locale = useLocale();
  const cart = useOptionalCart();
  const custom = useCustomOptions();
  // One add at a time: the button waits for the add on its way.
  const adding = useOptionalCartSnapshot().adding !== null;
  const [quantity, setQuantity] = useState(1);
  const limit = Math.max(1, Math.min(max ?? MAX_LINE_QUANTITY, MAX_LINE_QUANTITY));
  // Without the stepper, one: a downloadable product is bought once, a grouped product's children
  // carry their own quantities.
  const shown = stepper ? Math.min(quantity, limit) : 1;
  return (
    <>
      {stepper && (
        <QuantityStepper
          value={shown}
          onChange={setQuantity}
          label={t("product.quantity")}
          decreaseLabel={t("cart.decrease")}
          increaseLabel={t("cart.increase")}
          max={limit}
          disabled={disabled}
        />
      )}
      <button
        type="button"
        data-slot="add-to-cart"
        disabled={disabled}
        // Not `disabled`: that would take the keyboard's focus away, and the drawer gives it back to
        // the button that opened it.
        aria-disabled={adding || undefined}
        aria-busy={adding || undefined}
        onPointerEnter={preloadCartDrawer}
        onFocus={preloadCartDrawer}
        onClick={() => {
          if (!item || !cart || adding) return;
          const input = withQuantity(item.input, shown);
          if (!custom) {
            void cart.store.add(input, item.product, { waitForCart: true });
            return;
          }
          const options = custom.check(locale);
          if (!options) return;
          const added = withCustomOptions(input, item.product, options);
          void cart.store.add(added.input, added.product, { waitForCart: true });
        }}
        className={buttonVariants({ size: "lg" })}
      >
        {/* While the add is on its way (and the drawer waits for the cart, #584): the design
            system's Spinner, "a button that is submitting". */}
        {adding ? (
          // Decorative: a button's children are presentational, so the button is `aria-busy`.
          <Spinner />
        ) : (
          <ShoppingBagIcon aria-hidden="true" className="size-4" />
        )}
        {label ?? t("product.addToCart")}
      </button>
    </>
  );
}
