import { describe, expect, it } from "vitest";

import { addressProblems, showsRegion } from "@/lib/address/rules";

import { ADDRESS_FORM } from "./support/address-form";

// The address form's country rules (spec 06 section 3), which the actions check after their strict
// parse and the form shows sooner: Magento's directory data and its address settings decide.

const ADDRESS = {
  firstName: "Anna",
  lastName: "Berg",
  company: "",
  countryCode: "US",
  street: "24 Harbour Street",
  streetMore: [""],
  postcode: "97204",
  city: "Portland",
  regionId: 49,
  region: "",
  telephone: "+1 503 555 0142",
  vatId: "",
};

describe("addressProblems", () => {
  it("passes an address its country's rules allow", () => {
    expect(addressProblems(ADDRESS, ADDRESS_FORM)).toEqual({});
  });

  it("requires what the country requires: a state and a ZIP code in the United States", () => {
    expect(addressProblems({ ...ADDRESS, regionId: null, postcode: "" }, ADDRESS_FORM)).toEqual({
      postcode: "required",
      regionId: "required",
    });
  });

  it("takes no postcode where it is optional and no region where the country lists none", () => {
    expect(
      addressProblems(
        { ...ADDRESS, countryCode: "GB", regionId: null, postcode: "" },
        ADDRESS_FORM,
      ),
    ).toEqual({});
  });

  it("refuses a region of another country, a country the store does not allow, and a phone with letters", () => {
    expect(addressProblems({ ...ADDRESS, regionId: 82 }, ADDRESS_FORM)).toEqual({
      regionId: "invalid",
    });
    expect(
      addressProblems({ ...ADDRESS, countryCode: "FR", regionId: null }, ADDRESS_FORM),
    ).toMatchObject({ countryCode: "invalid" });
    expect(addressProblems({ ...ADDRESS, telephone: "030 12a 345" }, ADDRESS_FORM)).toEqual({
      telephone: "invalid",
    });
  });

  it("requires the company and the VAT number where the store requires them", () => {
    const strict = { ...ADDRESS_FORM, company: "required", vatId: "required" } as const;
    expect(addressProblems(ADDRESS, strict)).toEqual({ company: "required", vatId: "required" });
    expect(addressProblems({ ...ADDRESS, company: "North Loom", vatId: "DE123" }, strict)).toEqual(
      {},
    );
  });

  it("refuses more filled street lines than Magento takes", () => {
    expect(addressProblems({ ...ADDRESS, streetMore: ["Apt 5", "Floor 2"] }, ADDRESS_FORM)).toEqual(
      { streetMore: "invalid" },
    );
  });
});

describe("showsRegion", () => {
  const germany = ADDRESS_FORM.countries.find((country) => country.code === "DE");
  const states = ADDRESS_FORM.countries.find((country) => country.code === "US");

  it("asks for a required region, and an optional one only where the address has it", () => {
    expect(showsRegion(states, { regionId: null, region: "" })).toBe(true);
    expect(showsRegion(germany, { regionId: null, region: "" })).toBe(false);
    expect(showsRegion(germany, { regionId: 82, region: "" })).toBe(true);
  });
});
