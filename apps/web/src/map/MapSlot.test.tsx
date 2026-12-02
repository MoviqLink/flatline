// @vitest-environment jsdom
import { render, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MapSlot } from "./MapSlot.js";

afterEach(cleanup);

vi.mock("./Map.js", () => ({
  default: () => {
    throw new Error("no WebGL");
  },
}));

describe("MapSlot", () => {
  it("shows the fixed text in the map rectangle only and leaves its neighbours alone", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(
      <>
        <nav>Rail</nav>
        <MapSlot />
      </>,
    );
    expect(await screen.findByText("Map unavailable in this browser")).toBeInTheDocument();
    expect(screen.getByText("Rail")).toBeInTheDocument();
  });
});
