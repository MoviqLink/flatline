// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { FAKE_COUNTRIES, fakeMap } from "./fake-map.js";
import { anchorsFor } from "./countries.js";
import { ZoneLabels } from "./ZoneLabels.js";

afterEach(cleanup);

describe("anchorsFor", () => {
  it("gives an anchor only to covered zones that have a shape", () => {
    const anchors = anchorsFor(FAKE_COUNTRIES, ["ES", "XZ"]);
    expect(anchors.map((a) => a.zone)).toEqual(["ES"]);
    expect(anchors[0]).toMatchObject({ name: "Spain", lng: -6, lat: 38 });
  });
});

describe("ZoneLabels", () => {
  it("draws one HTML label per anchor and none for bare land", () => {
    const map = fakeMap();
    const { container } = render(
      <ZoneLabels map={map} anchors={anchorsFor(FAKE_COUNTRIES, ["ES", "PT"])} />,
    );
    const labels = [...container.querySelectorAll<HTMLElement>(".zone-label")];
    expect(labels.map((l) => l.textContent)).toEqual(["Spain", "Portugal"]);
    expect(labels[0]?.style.left).toBe("-60px");
    expect(container.textContent).not.toContain("Italy");
  });

  it("places labels again on move", () => {
    const map = fakeMap();
    let shift = 0;
    map.project = ([lng, lat]) => ({ x: lng * 10 + shift, y: lat * 10 });
    const { container } = render(
      <ZoneLabels map={map} anchors={anchorsFor(FAKE_COUNTRIES, ["ES"])} />,
    );
    shift = 100;
    act(() => map.fire("move"));
    expect(container.querySelector<HTMLElement>(".zone-label")?.style.left).toBe("40px");
  });
});
