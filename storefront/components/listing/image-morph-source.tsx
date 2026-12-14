"use client";

import { useEffect, useRef, useState, ViewTransition } from "react";
import type { ReactNode, ViewTransitionInstance } from "react";
import { flushSync } from "react-dom";

import { IMAGE_MORPH, IMAGE_MORPH_EVENT, visibleBox } from "@/components/listing/image-morph";
import { useEndMorph, useStartMorph } from "@/components/listing/image-morph-context";
import { Image } from "@/components/ui/image";

/** How long the card stays armed if its navigation never ran. */
const ARMED_MS = 1000;

/** What a shopper does before following a card's link: point at it, focus it, touch it. */
const INTENT = ["pointerover", "focusin", "touchstart"] as const;

function keyframeEffect(animations: readonly Animation[]): KeyframeEffect | null {
  const effect = animations[0]?.effect;
  return effect instanceof KeyframeEffect ? effect : null;
}

/** The arriving element with the pair's name: the product page's main image, if it is shown. */
function destination(name: string, source: Element | null): HTMLElement | null {
  for (const element of document.querySelectorAll<HTMLElement>("[style*='view-transition-name']")) {
    if (element.style.viewTransitionName !== name) continue;
    if (source?.contains(element)) continue;
    if (visibleBox(element)) return element;
  }
  return null;
}

/**
 * The morph's motion, run when the pair forms (React tells the side that leaves, this card): the
 * group moves and scales by `transform` alone, from its top left corner, where the browser's own
 * keyframes would also animate its width, height and backdrop filter (spec 11 section 5.7). Its
 * duration and easing are the stylesheet's. While the gallery's image has not loaded, the card's
 * image stays in front for the whole morph. If the gallery's image is not shown or anything else
 * is missing, every animation ends at once: no motion, never the browser's.
 */
function morphImage(instance: ViewTransitionInstance, source: Element | null) {
  const animations = [instance.group, instance.old, instance.new].flatMap((part) =>
    part.getAnimations(),
  );
  const group = keyframeEffect(instance.group.getAnimations());
  const [from] = group?.getKeyframes() ?? [];
  const target = destination(instance.name, source);
  const box = target ? visibleBox(target) : null;
  const width = Number.parseFloat(String(from?.width));
  const height = Number.parseFloat(String(from?.height));
  if (!group || !from || !target || !box || !(width > 0 && height > 0)) {
    for (const animation of animations) animation.finish();
    return;
  }
  const transform = from.transform && from.transform !== "none" ? `${from.transform} ` : "";
  group.setKeyframes([
    { offset: 0, transform: `${transform}scale(${width / box.width}, ${height / box.height})` },
  ]);
  const image = target.querySelector("img");
  if (image && !(image.complete && image.naturalWidth > 0)) {
    keyframeEffect(instance.old.getAnimations())?.setKeyframes([{ opacity: 1 }, { opacity: 1 }]);
    keyframeEffect(instance.new.getAnimations())?.setKeyframes([{ opacity: 0 }, { opacity: 0 }]);
  }
}

/**
 * The product card's image box and the morph's source (spec 07 section 8, D-134). The box is the
 * server's markup, untouched. Once the shopper points at the card, focuses or touches it, a copy of
 * the image is laid exactly over it, inside a `<ViewTransition>` with an automatic name and no
 * class, so it never takes part, and is mounted in that event, never in a navigation (React starts
 * a view transition for every navigation that mounts one). The card's link arms it in the click
 * (`IMAGE_MORPH_EVENT` on the card), if the copy has decoded: it then carries the product's name and
 * the morph's class, pairs with the product page's main image, and starts the morph for the gallery.
 */
export function ImageMorphSource({
  name,
  src,
  sizes,
  className,
  children,
}: {
  name: string;
  src: string;
  sizes: string;
  className: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement | null>(null);
  const copy = useRef<HTMLSpanElement | null>(null);
  const [ready, setReady] = useState(false);
  const [armed, setArmed] = useState(false);
  const start = useStartMorph();
  const end = useEndMorph();
  useEffect(() => {
    const card = box.current?.closest("article");
    if (!card) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const intent = () => setReady(true);
    const arm = () => {
      // The copy shows what the card shows: decoded if the card's image is, broken if it is.
      const image = copy.current?.querySelector("img");
      const original = box.current?.querySelector("img");
      if (!image?.complete) return;
      if ((original?.naturalWidth ?? 0) > 0 && image.naturalWidth === 0) return;
      // Committed before the navigation starts: an update the navigation's own render picked up
      // would reach the results only once hidden, too late to pair.
      flushSync(() => {
        start({ name, at: performance.now(), from: original?.currentSrc || null, image: src });
        setArmed(true);
      });
      clearTimeout(timer);
      timer = setTimeout(() => setArmed(false), ARMED_MS);
    };
    for (const type of INTENT) card.addEventListener(type, intent, { passive: true });
    card.addEventListener(IMAGE_MORPH_EVENT, arm);
    return () => {
      for (const type of INTENT) card.removeEventListener(type, intent);
      card.removeEventListener(IMAGE_MORPH_EVENT, arm);
      clearTimeout(timer);
    };
  }, [name, src, start]);
  return (
    <div ref={box} data-slot="product-card-image" className={className}>
      {children}
      {ready && (
        <ViewTransition
          name={armed ? name : "auto"}
          share={armed ? IMAGE_MORPH : "none"}
          default="none"
          onShare={(instance) => {
            morphImage(instance, box.current);
            end();
          }}
        >
          <span ref={copy} aria-hidden="true" className="pointer-events-none absolute inset-0">
            <Image src={src} alt="" fill sizes={sizes} loading="eager" className="object-cover" />
          </span>
        </ViewTransition>
      )}
    </div>
  );
}
