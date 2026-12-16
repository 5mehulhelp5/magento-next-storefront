"use client";

import { useState } from "react";
import type { ReactNode } from "react";

import { Link } from "@/components/ui/link";

// A link that is gone 100 ms after its click, as one in a drawer that closes on the click.
export function VanishingLink({ href, children }: { href: string; children: ReactNode }) {
  const [shown, setShown] = useState(true);
  if (!shown) return <p data-testid="link-gone">Gone</p>;
  return (
    <Link href={href} prefetch="hover" onClick={() => setTimeout(() => setShown(false), 100)}>
      {children}
    </Link>
  );
}
