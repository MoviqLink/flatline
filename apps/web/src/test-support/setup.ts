import "@testing-library/jest-dom/vitest";
import { beforeEach, vi } from "vitest";

// The fixtures are dated 3 December 2026, 10:00 UTC, and a reading goes stale after 45 minutes.
// Only `Date` is pinned, five minutes later; the timers stay real.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.parse("2026-12-03T10:05:00Z") });
});
