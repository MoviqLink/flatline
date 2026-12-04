import { useEffect, useState } from "react";
import { useFetch } from "../../data/FetchContext.js";
import { fetchTerritory } from "./territory-data.js";
import type { TerritoryCountry } from "./territory-types.js";

export function useTerritoryArchive(zone: string) {
  const fetchImpl = useFetch();
  const [inventory, setInventory] = useState<TerritoryCountry | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    let busy = false;
    setLoading(true);
    setInventory(null);
    const refresh = async () => {
      if (busy) return;
      busy = true;
      try {
        const value = await fetchTerritory(zone, fetchImpl);
        if (active && value) setInventory(value);
      } catch {
        // Keep the last successfully read archive during an interrupted local import.
      } finally {
        busy = false;
        if (active) setLoading(false);
      }
    };
    void refresh();
    const visible = () => {
      if (!document.hidden) void refresh();
    };
    let timer: number;
    const schedule = () => {
      timer = window.setTimeout(() => {
        visible();
        schedule();
      }, 300_000);
    };
    schedule();
    document.addEventListener("visibilitychange", visible);
    return () => {
      active = false;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [fetchImpl, zone]);
  return { inventory, loading };
}
