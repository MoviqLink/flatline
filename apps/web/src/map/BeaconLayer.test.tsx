// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BeaconLayersProvider } from "../beacons/layers.js";
import { iberiaTestBundle as bundle } from "../test-support/iberia-test-bundle.js";
import { BeaconLayer, beaconCollection, beaconFamilies, peakCounts } from "./BeaconLayer.js";
import { fakeMap } from "./fake-map.js";

afterEach(cleanup);

type Collection = ReturnType<typeof beaconCollection>;

describe("beaconFamilies", () => {
  it("lists the families found in the bundle's cells", () => {
    expect(beaconFamilies(bundle)).toEqual(["citizen-sensors", "radio"]);
  });
});

describe("BeaconLayer", () => {
  const bin = bundle.bins[8] as number;

  it("hands the map exactly the cells of the bin, at cell centres", () => {
    const map = fakeMap();
    render(<BeaconLayer map={map} bundle={bundle} bin={bin} on={false} />);
    const cells = bundle.beaconCells[String(bin)] ?? [];
    const drawn = (map.data[0] as Collection).features;
    expect(
      drawn.map((f) => [f.geometry.coordinates, f.properties.family, f.properties.count]),
    ).toEqual(cells.map((c) => [[c.lon, c.lat], c.family, c.count]));
    expect(JSON.stringify(drawn)).not.toMatch(/cellId|callsign/i);
  });

  it("fades a cell as its devices fall silent", () => {
    const peaks = peakCounts(bundle);
    const early = beaconCollection(bundle.beaconCells[String(bundle.bins[0])] ?? [], peaks);
    const late = beaconCollection(bundle.beaconCells[String(bin)] ?? [], peaks);
    expect(early.features[0]?.properties.fade).toBe(1);
    expect(late.features[0]?.properties.fade).toBeCloseTo(3 / 26);
  });

  it("follows each family's own switch inside a provider, and the fallback outside one", () => {
    const map = fakeMap();
    render(
      <BeaconLayersProvider initial={{ radio: true }}>
        <BeaconLayer map={map} bundle={bundle} bin={bin} on={false} />
      </BeaconLayersProvider>,
    );
    expect(map.layout).toEqual([
      { layer: "beacon-citizen-sensors", value: "none" },
      { layer: "beacon-radio", value: "visible" },
    ]);
    const bare = fakeMap();
    render(<BeaconLayer map={bare} bundle={bundle} bin={bin} on />);
    expect(bare.layout.map((l) => l.value)).toEqual(["visible", "visible"]);
  });

  it("lets the provider win over the shared `on` flag when they disagree", () => {
    const map = fakeMap();
    render(
      <BeaconLayersProvider initial={{ radio: false, "citizen-sensors": true }}>
        <BeaconLayer map={map} bundle={bundle} bin={bin} on />
      </BeaconLayersProvider>,
    );
    expect(map.layout).toEqual([
      { layer: "beacon-citizen-sensors", value: "visible" },
      { layer: "beacon-radio", value: "none" },
    ]);
  });

  it("flips visibility on a toggle and does not reload the data", () => {
    const map = fakeMap();
    const { rerender } = render(<BeaconLayer map={map} bundle={bundle} bin={bin} on={false} />);
    const loads = map.data.length;
    rerender(<BeaconLayer map={map} bundle={bundle} bin={bin} on />);
    expect(map.data).toHaveLength(loads);
    expect(map.layout.slice(-2)).toEqual([
      { layer: "beacon-citizen-sensors", value: "visible" },
      { layer: "beacon-radio", value: "visible" },
    ]);
  });
});
