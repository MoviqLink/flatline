import { describe, expectTypeOf, it } from "vitest";
import type { CatalogEntry, Fact, ReplayBundle, WitnessSeries, Zone, ZoneResult } from "./types";

describe("catalog-types shapes", () => {
  it("pins the fields of ReplayBundle", () => {
    expectTypeOf<ReplayBundle["id"]>().toEqualTypeOf<string>();
    expectTypeOf<ReplayBundle["kind"]>().toEqualTypeOf<"recorded" | "simulation" | "live">();
    expectTypeOf<ReplayBundle["zones"]>().toEqualTypeOf<readonly Zone[]>();
    expectTypeOf<ReplayBundle["timeZone"]>().toEqualTypeOf<string>();
    expectTypeOf<ReplayBundle["bins"]>().toEqualTypeOf<readonly number[]>();
    expectTypeOf<ReplayBundle["results"][string][string]>().toEqualTypeOf<ZoneResult>();
    expectTypeOf<ReplayBundle["hindsight"][string][string]>().toEqualTypeOf<ZoneResult>();
    expectTypeOf<ReplayBundle["creditLines"]>().toEqualTypeOf<readonly string[]>();
    expectTypeOf<
      ReplayBundle["familyCounts"][string][string]["silent"]
    >().toEqualTypeOf<Fact | null>();
    expectTypeOf<ReplayBundle["verifiedAccount"]["verdict"]>().toEqualTypeOf<
      "match" | "differs" | "no-precise-source"
    >();
    expectTypeOf<WitnessSeries["rawPoints"]>().toEqualTypeOf<
      readonly { readonly t: number; readonly value: number | null }[] | null
    >();
    expectTypeOf<
      ReplayBundle["beaconCells"][string][number]["cellSizeKm"]
    >().toEqualTypeOf<number>();
  });

  it("pins the fields of CatalogEntry", () => {
    expectTypeOf<CatalogEntry["bundlePath"]>().toEqualTypeOf<string>();
    expectTypeOf<CatalogEntry["verifiedOnsetUtc"]>().toEqualTypeOf<string | null>();
    expectTypeOf<CatalogEntry["assumedOnsetUtc"]>().toEqualTypeOf<string>();
    expectTypeOf<CatalogEntry["kind"]>().toEqualTypeOf<"recorded" | "simulation" | "live">();
    expectTypeOf<CatalogEntry["verdict"]>().toEqualTypeOf<
      "match" | "differs" | "no-precise-source"
    >();
    expectTypeOf<CatalogEntry["timeZone"]>().toEqualTypeOf<string>();
  });
});
