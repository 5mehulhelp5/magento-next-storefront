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
import { withCustomOptions, withQuantity } from "@/lib/cart/buy-item";
import { MAX_LINE_QUANTITY } from "@/lib/cart/types";
import type { BuyItem } from "@/lib/cart/types";

/**
 * The buy box's row as the Product boards draw it: the quantity stepper, then Add to cart as wide
 * as its label (the wishlist button follows it, `BuyBoxView`). Pressing it opens the cart drawer at once with the line in it
 * (D-087) and sends the add; the drawer's code starts loading when the button is pointed at or
 * focused. `disabled` while stock is not read yet or an option is still to choose. `max` is the
 * stock's "only n left", when Magento reports one. `stepper` false leaves the stepper out (a
 * grouped or downloadable product, P5-8); `label` replaces "Add to cart". A product's custom
 * options join the add when they can be sent; otherwise pressing it shows what is missing on their
 * form and adds nothing (D-150).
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
        disabled={disabled || adding}
        onPointerEnter={preloadCartDrawer}
        onFocus={preloadCartDrawer}
        onClick={() => {
          if (!item || !cart) return;
          const input = withQuantity(item.input, shown);
          if (!custom) {
            void cart.store.add(input, item.product);
            return;
          }
          const options = custom.check(locale);
          if (!options) return;
          const added = withCustomOptions(input, item.product, options);
          void cart.store.add(added.input, added.product);
        }}
        className={buttonVariants({ size: "lg" })}
      >
        <ShoppingBagIcon aria-hidden="true" className="size-4" />
        {label ?? t("product.addToCart")}
      </button>
    </>
  );
}
