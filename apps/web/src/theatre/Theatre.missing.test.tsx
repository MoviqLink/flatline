// @vitest-environment jsdom
import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iberiaTestBundle } from "../test-support/iberia-test-bundle.js";
import { mountApp } from "../test-support/theatre-harness.js";

vi.mock("../map/Map.js", () => ({
  default: function FakeMap() {
    return <div data-testid="fake-map" />;
  },
}));

afterEach(cleanup);
const PATH = "/replay/iberia-test";

describe("Theatre: witnesses missing from the replay", () => {
  it("names them in one line when the list is not empty", async () => {
    const withMissing = { ...iberiaTestBundle, missingWitnesses: ["ioda", "ripestat"] };
    const { container } = mountApp(PATH, { bundles: { "/catalog/iberia-test.json": withMissing } });
    await screen.findByTestId("fake-map");
    expect(
      screen.getByText("Not in this replay: internet signals, routing tables"),
    ).toBeInTheDocument();
    expect(container.querySelectorAll(".theatre-missing")).toHaveLength(1);
  });

  it("shows no line when the list is empty", async () => {
    const { container } = mountApp(PATH);
    await screen.findByTestId("fake-map");
    expect(container.querySelector(".theatre-missing")).toBeNull();
  });
});
