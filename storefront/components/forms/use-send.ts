import { useRef, useTransition } from "react";

import { useKeepFocus } from "@/lib/hooks/use-keep-focus";

/**
 * A form's send, in a transition whose `pending` is the form's (D-121), one at a time: while one is
 * under way another does nothing. The button's `disabled` alone does not hold that: React replays
 * every press made before hydration at once, before it has rendered the button disabled (D-218).
 */
export function useSend() {
  const [pending, startTransition] = useTransition();
  useKeepFocus(pending);
  const sending = useRef(false);
  const start = (send: () => Promise<void>) => {
    if (sending.current) return;
    sending.current = true;
    startTransition(async () => {
      try {
        await send();
      } finally {
        sending.current = false;
      }
    });
  };
  return { pending, start };
}
