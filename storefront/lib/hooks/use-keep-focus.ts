import { useLayoutEffect, useRef } from "react";

/**
 * Gives the focus back to what held it when a send began (#82). A button that is `disabled` while
 * it sends loses the keyboard's focus, so after a refusal the next Tab would start from nowhere.
 * Not when the shopper has moved on, or when what held it left the page.
 */
export function useKeepFocus(pending: boolean) {
  const held = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (pending) {
      // Still the button: the browser takes the focus off a disabled one only when it next paints.
      const active = document.activeElement;
      held.current = active instanceof HTMLElement && active !== document.body ? active : null;
      return;
    }
    const element = held.current;
    held.current = null;
    // On the page or on what holds the control (a dialog): the focus fell there.
    if (element?.isConnected && document.activeElement?.contains(element)) {
      element.focus({ preventScroll: true });
    }
  }, [pending]);
}
