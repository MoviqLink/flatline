import { useEffect, useState } from "react";
import { useFetch } from "../../data/FetchContext.js";

export function useMonitorCountries(): readonly string[] | false | null {
  const fetchImpl = useFetch();
  const [service, setService] = useState<readonly string[] | false | null>(null);

  useEffect(() => {
    let active = true;
    void fetchImpl("/monitor/v1/status.json")
      .then(async (response) => {
        if (!response.ok) return false;
        const data = (await response.json()) as { readonly countries?: unknown };
        if (!Array.isArray(data?.countries)) return false;
        const codes = data.countries.filter(
          (value): value is string => typeof value === "string" && /^[A-Z]{2}$/.test(value),
        );
        return codes.length > 0 ? codes : false;
      })
      .then((result) => {
        if (active) setService(result);
      })
      .catch(() => {
        if (active) setService(false);
      });
    return () => {
      active = false;
    };
  }, [fetchImpl]);

  return service;
}
