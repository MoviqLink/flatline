// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, within } from "@testing-library/react";
import type { Map as LibreMap } from "maplibre-gl";
import { describe, expect, it, vi } from "vitest";
import { translator } from "../../i18n/translate.js";
import { ANGLED_PITCH, atlasTiltControl, MAX_ATLAS_PITCH } from "./atlas-camera-controls.js";

describe("MapLibre tilt control", () => {
  it("uses a 0–80 degree range and synchronizes its value with the camera pitch", () => {
    let pitch = 0;
    let onPitch: () => void;
    const mock = {
      getPitch: () => pitch,
      setPitch: vi.fn((next: number) => {
        pitch = next;
        onPitch();
      }),
      on: vi.fn((_event: string, handler: () => void) => {
        onPitch = handler;
      }),
      off: vi.fn(),
    };
    const choose = vi.fn();
    const control = atlasTiltControl(translator("es"), choose);
    const group = control.onAdd(mock as unknown as LibreMap);
    const slider = within(group).getByRole("slider", { name: "Inclinación del mapa" });
    expect(slider).toHaveAttribute("min", "0");
    expect(slider).toHaveAttribute("max", String(MAX_ATLAS_PITCH));
    expect(slider).toHaveAttribute("aria-valuetext", "0 grados");
    expect(group.querySelector("output")).toHaveTextContent("0°");
    fireEvent.input(slider, { target: { value: String(ANGLED_PITCH) } });
    expect(mock.setPitch).toHaveBeenLastCalledWith(ANGLED_PITCH);
    expect(choose).toHaveBeenLastCalledWith(ANGLED_PITCH);
    expect(slider).toHaveAttribute("aria-valuetext", "48 grados");
    fireEvent.input(slider, { target: { value: "90" } });
    expect(mock.setPitch).toHaveBeenLastCalledWith(MAX_ATLAS_PITCH);
    expect(choose).toHaveBeenLastCalledWith(MAX_ATLAS_PITCH);
    expect(group.querySelector("output")).toHaveTextContent("80°");
    pitch = 22;
    onPitch!();
    expect(slider).toHaveAttribute("aria-valuetext", "22 grados");
    expect(slider).toHaveValue("22");
    expect(group.querySelector("output")).toHaveTextContent("22°");
    control.onRemove(mock as unknown as LibreMap);
    expect(mock.off).toHaveBeenCalledWith("pitch", onPitch!);
  });
});
