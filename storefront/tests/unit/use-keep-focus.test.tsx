// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { useKeepFocus } from "@/lib/hooks/use-keep-focus";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Drawer({ pending, gone = false }: { pending: boolean; gone?: boolean }) {
  useKeepFocus(pending);
  return (
    <div id="drawer" role="dialog" tabIndex={-1}>
      {!gone && (
        <button id="apply" type="button" disabled={pending}>
          Apply
        </button>
      )}
      <button id="dismiss" type="button">
        Dismiss
      </button>
    </div>
  );
}

let container: HTMLDivElement;
let root: Root;
const at = (id: string) => document.getElementById(id)!;
const render = (props: { pending: boolean; gone?: boolean }) =>
  act(async () => root.render(<Drawer {...props} />));

/** The send begins with the focus on Apply, which the browser then takes off the disabled button. */
async function send() {
  await render({ pending: false });
  at("apply").focus();
  await render({ pending: true });
  at("apply").blur();
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("useKeepFocus (#82)", () => {
  it("gives the focus back when it fell to the page", async () => {
    await send();
    await render({ pending: false });
    expect(document.activeElement).toBe(at("apply"));
  });

  it("gives it back when it fell to the dialog that holds the button", async () => {
    await send();
    at("drawer").focus();
    await render({ pending: false });
    expect(document.activeElement).toBe(at("apply"));
  });

  it("leaves it where a press during the send put it, the dialog included", async () => {
    await send();
    at("dismiss").click();
    at("drawer").focus();
    await render({ pending: false });
    expect(document.activeElement).toBe(at("drawer"));
  });

  it("leaves it on another control the shopper has gone to", async () => {
    await send();
    at("dismiss").focus();
    await render({ pending: false });
    expect(document.activeElement).toBe(at("dismiss"));
  });

  it("does nothing when the button left the page", async () => {
    await send();
    await render({ pending: false, gone: true });
    expect(document.activeElement).toBe(document.body);
  });
});
