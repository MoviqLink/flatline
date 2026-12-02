import { describe, expect, it } from "vitest";
import { countriesIn, readCountrySignals, selectCountry } from "./ioda-controls.ts";

function series(cc: string, datasource: string, values: (number | null)[]) {
  return { entityType: "country", entityCode: cc, datasource, from: 1000, step: 300, values };
}

// The real files hold one list of series per country, as here.
const response = {
  error: null,
  data: [
    [series("ES", "bgp", [10, 11]), series("ES", "ping-slash24", [5, null])],
    [series("PT", "bgp", [20, 21])],
  ],
};

describe("selectCountry", () => {
  it("keeps only the series of the country, in a flat list", () => {
    const sel = selectCountry(response, "ES");
    expect(sel.error).toBeNull();
    expect(sel.data).toHaveLength(2);
    expect(sel.data.every((s) => (s as { entityCode: string }).entityCode === "ES")).toBe(true);
  });

  it("also reads a flat list of series", () => {
    const flat = { error: null, data: response.data.flat() };
    expect(selectCountry(flat, "PT").data).toHaveLength(1);
  });

  it("returns an empty selection for a country that is absent", () => {
    expect(selectCountry(response, "FR").data).toEqual([]);
  });

  it("lists the countries present", () => {
    expect(countriesIn(response)).toEqual(["ES", "PT"]);
  });
});

describe("readCountrySignals", () => {
  it("returns the series of the country through the adapter", () => {
    const r = readCountrySignals(response, "ES");
    expect(r.status).toBe("present");
    if (r.status !== "present") return;
    expect(r.witness.series.map((s) => s.signal)).toEqual(["bgp", "ping-slash24"]);
    expect(r.witness.series.every((s) => s.zone === "ES")).toBe(true);
    expect(r.skipped).toBe(0);
  });

  it("treats an absent country as missing, never as an all-zero series", () => {
    expect(readCountrySignals(response, "FR")).toEqual({ status: "missing", zone: "FR" });
  });

  it("keeps a null value a null", () => {
    const r = readCountrySignals(response, "ES");
    if (r.status !== "present") throw new Error("expected present");
    expect(r.witness.series[1]?.kind === "regular" && r.witness.series[1].values).toEqual([
      5,
      null,
    ]);
  });

  it("reports a source error apart from a missing country", () => {
    const r = readCountrySignals({ error: "boom", data: [] }, "ES");
    expect(r.status).toBe("error");
  });

  it("reports a payload that is not an IODA response as an error, not as missing", () => {
    expect(readCountrySignals("nonsense", "ES").status).toBe("error");
  });
});
