/**
 * The committed settings with the calibration factor put back to 1, for the hand examples of the
 * design that are written at the derived onset threshold, ln 120,000 = 11.695. The factor is a
 * measured number that `npm run validate` fixes from the calibration windows, so a hand example
 * must not depend on it.
 */
import type { DetectorSettings, DetectorSettingsFile } from "../types/settings.js";
import { committedSettingsFile, loadSettings } from "./settings.js";

export function uncalibratedSettings(): DetectorSettings {
  const entry = committedSettingsFile.settings["onsetCalibrationFactor"];
  if (entry === undefined) throw new Error("onsetCalibrationFactor is missing");
  const file: DetectorSettingsFile = {
    ...committedSettingsFile,
    settings: { ...committedSettingsFile.settings, onsetCalibrationFactor: { ...entry, value: 1 } },
  };
  const loaded = loadSettings(file);
  if (!loaded.ok) throw new Error("uncalibrated settings do not load");
  return loaded.value;
}
