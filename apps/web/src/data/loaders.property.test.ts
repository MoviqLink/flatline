import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { API_STATE_URL, LIVE_STATE_URL, loadApiState, loadLiveBundle } from "./loaders";
import type { FetchLike } from "./loaders";
import { T0, bundle, state } from "./live-fixtures";

const answer =
  (body: string | null, status = 200, type = "application/json"): FetchLike =>
  () =>
    Promise.resolve(new Response(body, { status, headers: { "content-type": type } }));
const outcomes = {
  absent404: answer("no", 404),
  absentShell: answer("<!doctype html>", 200, "text/html"),
  unreachableThrow: (() => Promise.reject(new Error("down"))) as FetchLike,
  unreachable500: answer("no", 500),
  invalidJson: answer("{not json"),
  invalidShape: answer("{}"),
};

// Feature: live-reading, Property 17: the live loaders classify every fetch outcome
// **Validates: Requirements 10.2**
describe("live loaders", () => {
  const loaders = [
    ["state", loadApiState, state, API_STATE_URL],
    ["bundle", loadLiveBundle, bundle, LIVE_STATE_URL],
  ] as const;

  it.each(loaders)("%s: every outcome is one explicit result", async (_n, load, body) => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(...(Object.keys(outcomes) as (keyof typeof outcomes)[])),
        fc.integer({ min: -100, max: 10_000 }),
        async (name, age) => {
          const r = await (load as typeof loadApiState)(outcomes[name], T0 + age);
          expect(r.ok).toBe(false);
          if (r.ok) return;
          expect(r.status).toBe(
            {
              absent404: "absent",
              absentShell: "absent",
              unreachableThrow: "unreachable",
              unreachable500: "unreachable",
              invalidJson: "invalid",
              invalidShape: "invalid",
            }[name],
          );
          expect(r.reason.length).toBeGreaterThan(0);
          void body;
        },
      ),
      { numRuns: 60 },
    );
  });

  it.each(loaders)(
    "%s: a valid file is current up to 45 minutes and stale after, keeping its value",
    async (_n, load, body, url) => {
      await fc.assert(
        fc.asyncProperty(fc.integer({ min: -600, max: 20_000 }), async (age) => {
          let asked = "";
          const f: FetchLike = (u) => {
            asked = u;
            return answer(JSON.stringify(body))(u);
          };
          const r = await (load as typeof loadApiState)(f, T0 + age);
          expect(asked).toBe(url);
          if (age <= 2700) {
            expect(r).toMatchObject({ ok: true, ageSeconds: age });
          } else {
            expect(r).toMatchObject({ ok: false, status: "stale", ageSeconds: age });
            expect("value" in r).toBe(true);
          }
        }),
        { numRuns: 100 },
      );
    },
  );

  it("the live bundle loader refuses a recorded bundle", async () => {
    const recorded = { ...bundle, kind: "recorded", name: "Iberian Peninsula, 28 April 2025" };
    delete (recorded as Record<string, unknown>)["generatedAt"];
    const r = await loadLiveBundle(answer(JSON.stringify(recorded)), T0);
    expect(r).toMatchObject({ ok: false, status: "invalid" });
  });
});
