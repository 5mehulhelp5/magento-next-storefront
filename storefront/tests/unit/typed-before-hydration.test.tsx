// @vitest-environment happy-dom
import { act, useEffect } from "react";
import { hydrateRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { Controller, useWatch } from "react-hook-form";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useFieldForm } from "@/components/forms/field-form";
import { useServerForm } from "@/components/forms/server-form";

// What a form's fields hold when React hydrates them is taken over (#664, D-218), for every kind of
// control: the browser tests are tests/e2e/fixture-origin/typed-before-hydration.spec.ts.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
/** The form's `action`, as its last render has it (happy-dom does not run a form's action). */
const latest: { submit?: () => unknown } = {};

afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
});

/** Renders `form` as the server does, runs `before` on its HTML, then hydrates it. */
async function hydrateAfter(form: React.ReactNode, before: (host: HTMLElement) => void) {
  const host = document.createElement("div");
  document.body.append(host);
  host.innerHTML = renderToString(form);
  before(host);
  await act(async () => {
    root = hydrateRoot(host, form);
  });
  return host;
}

const find = <T extends HTMLElement>(host: HTMLElement, selector: string) =>
  host.querySelector<T>(selector)!;

const START = {
  name: "",
  note: "",
  country: "US",
  news: false,
  same: true,
  address: { uid: "a" },
  untouched: "start",
};

function ServerForm({ send }: { send: (values: typeof START) => Promise<void> }) {
  const { form, action } = useServerForm({ defaultValues: START, message: () => "" });
  // Beside the hook, as the checkout reads its billing checkbox.
  const same = useWatch({ control: form.control, name: "same" });
  const props = action(send);
  useEffect(() => {
    latest.submit = props.action;
  });
  const text = (name: "name" | "untouched") => (
    <Controller
      control={form.control}
      name={name}
      render={({ field }) => <input {...field} aria-label={name} />}
    />
  );
  const box = (name: "news" | "same") => (
    <Controller
      control={form.control}
      name={name}
      render={({ field }) => (
        <input
          type="checkbox"
          name={name}
          aria-label={name}
          checked={field.value}
          onChange={(event) => field.onChange(event.target.checked)}
        />
      )}
    />
  );
  return (
    <form {...props}>
      {text("name")}
      {text("untouched")}
      <Controller
        control={form.control}
        name="note"
        render={({ field }) => <textarea {...field} aria-label="note" />}
      />
      <Controller
        control={form.control}
        name="country"
        render={({ field }) => (
          <select {...field} aria-label="country">
            <option value="US">US</option>
            <option value="GB">GB</option>
          </select>
        )}
      />
      {box("news")}
      {box("same")}
      <Controller
        control={form.control}
        name="address.uid"
        render={({ field }) => (
          <>
            {["a", "b"].map((uid) => (
              <input
                key={uid}
                type="radio"
                name={field.name}
                aria-label={uid}
                value={uid}
                checked={field.value === uid}
                onChange={() => field.onChange(uid)}
              />
            ))}
          </>
        )}
      />
      <output>{same ? "same" : "another"}</output>
      <button type="submit" name="sent-by">
        Send
      </button>
    </form>
  );
}

function FieldForm({ send }: { send: (value: string) => Promise<void> }) {
  const field = useFieldForm({ validate: (value) => value !== "" || "Enter a value." });
  const submitted = field.action(send);
  useEffect(() => {
    latest.submit = submitted;
  });
  return (
    <form action={submitted} noValidate>
      <input {...field.input} name="code" aria-label="code" />
    </form>
  );
}

const submit = () => act(async () => void (await latest.submit?.()));

describe("a form filled in before hydration", () => {
  it("keeps and sends every kind of field, with React Hook Form", async () => {
    const send = vi.fn(async () => {});
    const host = await hydrateAfter(<ServerForm send={send} />, (page) => {
      find<HTMLInputElement>(page, '[name="name"]').value = "Anna";
      find<HTMLTextAreaElement>(page, "textarea").value = "Two\nlines";
      find<HTMLSelectElement>(page, "select").value = "GB";
      find<HTMLInputElement>(page, '[name="news"]').checked = true;
      find<HTMLInputElement>(page, '[name="same"]').checked = false;
      find<HTMLInputElement>(page, '[value="b"]').checked = true;
    });
    expect(find<HTMLInputElement>(host, '[name="name"]').value).toBe("Anna");
    expect(find<HTMLSelectElement>(host, "select").value).toBe("GB");
    expect(find(host, "output").textContent).toBe("another");
    await submit();
    expect(send).toHaveBeenCalledWith({
      name: "Anna",
      note: "Two\nlines",
      country: "GB",
      news: true,
      same: false,
      address: { uid: "b" },
      untouched: "start",
    });
  });

  it("sends the starting values of a form nobody touched", async () => {
    const send = vi.fn(async () => {});
    await hydrateAfter(<ServerForm send={send} />, () => {});
    await submit();
    expect(send).toHaveBeenCalledWith(START);
  });

  it("an emptied field gives way to the value the form starts with", async () => {
    const send = vi.fn(async () => {});
    const host = await hydrateAfter(<ServerForm send={send} />, (page) => {
      find<HTMLInputElement>(page, '[name="untouched"]').value = "";
    });
    expect(find<HTMLInputElement>(host, '[name="untouched"]').value).toBe("start");
    await submit();
    expect(send).toHaveBeenCalledWith(START);
  });

  it("keeps and sends the field of a one-field form", async () => {
    const send = vi.fn(async () => {});
    const host = await hydrateAfter(<FieldForm send={send} />, (page) => {
      find<HTMLInputElement>(page, "input").value = "SUMMER15";
    });
    expect(find<HTMLInputElement>(host, "input").value).toBe("SUMMER15");
    await submit();
    expect(send).toHaveBeenCalledWith("SUMMER15");
  });
});
