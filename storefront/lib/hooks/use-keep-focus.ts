import { useLayoutEffect, useRef } from "react";

/**
 * Gives the focus back to what held it when a send began (#82). A button that is `disabled` while
 * it sends loses the keyboard's focus, so after a refusal the next Tab would start from nowhere.
 * Not when the shopper has moved on, or when what held it left the page. A press on anything else
 * during the send (a click, which Enter and Space on a link or button make too) counts as moving on
 * even where the focus ends on what holds the control: Dismiss gives it to the cart drawer.
 */
export function useKeepFocus(pending: boolean) {
  const held = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (pending) {
      // Still the button: the browser takes the focus off a disabled one only when it next paints.
      const active = document.activeElement;
      held.current = active instanceof HTMLElement && active !== document.body ? active : null;
      const movedOn = (event: MouseEvent) => {
        if (event.target instanceof Node && held.current?.contains(event.target)) return;
        held.current = null;
      };
      document.addEventListener("click", movedOn, true);
      return () => document.removeEventListener("click", movedOn, true);
    }
    const element = held.current;
    held.current = null;
    // On the page or on what holds the control (a dialog): the focus fell there.
    if (element?.isConnected && document.activeElement?.contains(element)) {
      element.focus({ preventScroll: true });
    }
  }, [pending]);
}
