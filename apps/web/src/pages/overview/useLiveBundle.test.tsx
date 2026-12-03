import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { StrictMode, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FetchProvider } from "../../data/FetchContext.js";
import { iberiaTestBundle } from "../../test-support/iberia-test-bundle.js";

const load = vi.hoisted(() => vi.fn());
vi.mock("../../data/loaders.js", async (orig) => ({
  ...(await orig<typeof import("../../data/loaders.js")>()),
  loadLiveBundle: load,
}));
import { useLiveBundle } from "./useLiveBundle.js";

const fetchImpl = () => Promise.resolve(new Response(""));
const wrap =
  (strict: boolean) =>
  ({ children }: { children: ReactNode }) => {
    const inner = <FetchProvider fetchImpl={fetchImpl}>{children}</FetchProvider>;
    return strict ? <StrictMode>{inner}</StrictMode> : inner;
  };

beforeEach(() => {
  load.mockReset();
  load.mockResolvedValue({ ok: true, value: iberiaTestBundle });
});
afterEach(cleanup);

describe("useLiveBundle", () => {
  it.each([false, true])("loads once and reaches ready (strict: %s)", async (strict) => {
    const { result, rerender } = renderHook(({ on }) => useLiveBundle(on), {
      wrapper: wrap(strict),
      initialProps: { on: true },
    });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    for (let i = 0; i < 10; i++) rerender({ on: true });
    await act(async () => void (await Promise.resolve()));
    expect(result.current.status).toBe("ready");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("does not load while disabled, then loads once when enabled", async () => {
    const { result, rerender } = renderHook(({ on }) => useLiveBundle(on), {
      wrapper: wrap(false),
      initialProps: { on: false },
    });
    await act(async () => void (await Promise.resolve()));
    expect(load).not.toHaveBeenCalled();
    expect(result.current.status).toBe("idle");
    rerender({ on: true });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(load).toHaveBeenCalledTimes(1);
  });
});
