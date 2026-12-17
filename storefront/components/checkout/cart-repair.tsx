"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { repairCart } from "@/lib/cart/action";

/**
 * The checkout's empty state when the cookie names a cart this visitor cannot use: once per page,
 * `repairCart` merges a guest cart a sign-in could not merge, ends a session Magento refused or
 * clears a dead cookie (spec 05, section 4.3), as the cart provider does on shop pages, and the page
 * is rendered again from the repaired cookie: the merged quote's checkout, or the proxy's way to
 * the cart. It renders nothing.
 */
export function CartRepair() {
  const router = useRouter();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    void repairCart().then(() => router.refresh());
  }, [router]);
  return null;
}
