import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { useLanguage } from "../i18n/LanguageContext.js";
import type { StateFile } from "@flatline/catalog-types";
import type { LoadLiveResult } from "../data/live-age.js";
import { loadApiState, type FetchLike } from "../data/loaders.js";
import { liveView, type LiveView } from "./live-state.js";

export interface LiveValue {
  readonly view: LiveView;
  readonly state: StateFile | null;
  readonly loading: boolean;
  /** UTC epoch seconds, moved on every 30 seconds. */
  readonly now: number;
}

const nowSeconds = (): number => Math.floor(Date.now() / 1000);
const EMPTY: LiveValue = { view: liveView(null, 0), state: null, loading: false, now: 0 };
const LiveContext = createContext<LiveValue>(EMPTY);

export const RELOAD_MS = 60_000;
export const TICK_MS = 30_000;

/** Chained setTimeout, never setInterval: a static check bans it. */
function useTicker(ms: number, run: () => void): void {
  useEffect(() => {
    let id: ReturnType<typeof setTimeout> | undefined;
    const again = (): void => {
      id = setTimeout(() => {
        run();
        again();
      }, ms);
    };
    again();
    return () => clearTimeout(id);
    // `run` is a stable closure over setters.
  }, [ms]);
}

/** Loads the digested reading, reloads it every 60 s, and moves `now` every 30 s. */
export function LiveProvider(props: {
  readonly fetchImpl: FetchLike;
  readonly children: ReactNode;
}): ReactElement {
  const { language } = useLanguage();
  const [now, setNow] = useState(nowSeconds);
  const [result, setResult] = useState<LoadLiveResult<StateFile> | null>(null);
  const [tick, setTick] = useState(0);
  useTicker(TICK_MS, () => setNow(nowSeconds()));
  useTicker(RELOAD_MS, () => setTick((n) => n + 1));
  useEffect(() => {
    let live = true;
    loadApiState(props.fetchImpl, nowSeconds()).then(
      (r) => live && setResult(r),
      () => live && setResult({ ok: false, status: "unreachable", reason: "load failed" }),
    );
    return () => {
      live = false;
    };
  }, [tick, props.fetchImpl]);
  const value = useMemo<LiveValue>(
    () => ({
      view: liveView(result, now, language),
      state: result !== null && (result.ok || result.status === "stale") ? result.value : null,
      loading: result === null,
      now,
    }),
    [result, now, language],
  );
  return <LiveContext.Provider value={value}>{props.children}</LiveContext.Provider>;
}

export const useLive = (): LiveValue => useContext(LiveContext);
