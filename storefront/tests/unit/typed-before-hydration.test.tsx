// @vitest-environment happy-dom
import { Activity, act, useEffect } from "react";
import { hydrateRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { Controller, useWatch } from "react-hook-form";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AddressFieldset, addressValues } from "@/components/address/address-fields";
import { useFieldForm } from "@/components/forms/field-form";
import { useServerForm } from "@/components/forms/server-form";
import { LocaleProvider } from "@/components/shell/locale-provider";
import { clientMessages } from "@/lib/i18n/messages";

import { ADDRESS_FORM } from "./support/address-form";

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
    latest.submit = (props as unknown as { action: () => unknown }).action;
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

describe("a kept page shown again (Activity)", () => {
  it("does not take back a value the form gave up while it was hidden", async () => {
    const kept: { reset?: () => void } = {};
    function Password() {
      const { form, action } = useServerForm({ defaultValues: { word: "" }, message: () => "" });
      useEffect(() => {
        kept.reset = () => form.reset({ word: "" });
      });
      return (
        <form {...action(async () => {})}>
          <Controller
            control={form.control}
            name="word"
            render={({ field }) => <input {...field} aria-label="word" />}
          />
        </form>
      );
    }
    const page = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <Password />
      </Activity>
    );
    const host = await hydrateAfter(page("visible"), (server) => {
      find<HTMLInputElement>(server, "input").value = "typed";
    });
    expect(find<HTMLInputElement>(host, "input").value).toBe("typed");
    await act(async () => root!.render(page("hidden")));
    await act(async () => kept.reset!());
    await act(async () => root!.render(page("visible")));
    expect(find<HTMLInputElement>(host, "input").value).toBe("");
  });
});

describe("a country chosen before hydration", () => {
  // Two countries that require a region Magento does not list, so both show a text field.
  const named = (code: string) => ({
    code,
    name: code,
    regionRequired: true,
    postcodeRequired: false,
    regions: [],
  });
  const config = { ...ADDRESS_FORM, countries: [named("AA"), named("BB")], defaultCountry: "AA" };

  it("leaves the first country's region text behind", async () => {
    const start = { address: { ...addressValues(null, "AA", 1), region: "Foo" } };
    function Address() {
      const { form, action } = useServerForm({ defaultValues: start, message: () => "" });
      return (
        <form {...action(async () => {})}>
          <AddressFieldset
            form={form}
            name="address"
            config={config}
            streetLines={1}
            optional={false}
          />
        </form>
      );
    }
    const host = await hydrateAfter(
      <LocaleProvider locale="en-US" messages={clientMessages("en-US")}>
        <Address />
      </LocaleProvider>,
      (page) => {
        find<HTMLSelectElement>(page, "select").value = "BB";
        find<HTMLInputElement>(page, '[name="address.region"]').value = "Typed";
      },
    );
    expect(find<HTMLSelectElement>(host, "select").value).toBe("BB");
    expect(find<HTMLInputElement>(host, '[name="address.region"]').value).toBe("");
  });
});
