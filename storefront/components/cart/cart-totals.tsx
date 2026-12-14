import { Figure } from "@/components/cart/cart-line";
import { useTranslator } from "@/components/shell/locale-provider";
import { Placeholder } from "@/components/ui/placeholder";
import type { Cart } from "@/lib/cart/types";
import { formatMoney } from "@/lib/format/money";
import type { MoneyFormat } from "@/lib/format/money";

/**
 * The totals as the Cart boards draw them: subtotal, each discount Magento reports, shipping
 * "calculated at checkout", and the total under one hairline across both columns (its amount
 * reaches back over the column gap, #545). Every figure is Magento's; while a change is on its way
 * they read "Updating…" (spec 00 rule 5; D-087). `gap` is the drawer's 6 px or the
 * page's 8 px above the total. `cart` null: the cart page's placeholder, its figures placeholders.
 */
export function CartTotals({
  cart,
  updating,
  money,
  page,
}: {
  cart: Cart | null;
  updating: boolean;
  money: MoneyFormat;
  page: boolean;
}) {
  const t = useTranslator();
  const rule = page ? "border-t pt-2" : "border-t pt-1.5";
  return (
    // gap-x-4 is the Total amount's -ms-4 ps-4: the two change together, or the rule splits (#545).
    <dl data-slot="cart-totals" className="m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5">
      <dt>{t("cart.subtotal")}</dt>
      <dd className="figure m-0 text-right">
        {cart ? (
          <Figure value={cart.subtotal} updating={updating} money={money} t={t} />
        ) : (
          <Placeholder chars={7} />
        )}
      </dd>
      {cart?.discounts.map((discount) => (
        <DiscountRow key={discount.label} label={discount.label}>
          {updating
            ? t("cart.updatingFigure")
            : t("cart.discountAmount", { amount: formatMoney(discount.amount, money) })}
        </DiscountRow>
      ))}
      <dt className="text-muted-foreground">{t("cart.shipping")}</dt>
      <dd className="m-0 text-right text-muted-foreground">{t("cart.shippingLater")}</dd>
      <dt className={`font-semibold ${rule}`}>{t("cart.total")}</dt>
      <dd
        data-slot="cart-total"
        className={`figure m-0 -ms-4 ps-4 text-right text-lg leading-6 font-medium ${rule}`}
      >
        {cart ? (
          <Figure value={cart.total} updating={updating} money={money} t={t} />
        ) : (
          <Placeholder chars={7} />
        )}
      </dd>
    </dl>
  );
}

function DiscountRow({ label, children }: { label: string; children: React.ReactNode }) {
  const t = useTranslator();
  return (
    <>
      <dt>{t("cart.discount", { label })}</dt>
      <dd className="figure m-0 text-right">{children}</dd>
    </>
  );
}
