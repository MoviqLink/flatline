import type { StateFile } from "@flatline/catalog-types";

/** Both the map and the country dashboard use only observations assigned to this country. */
export function countryDevices(state: StateFile, zone: string) {
  const local = Object.entries(state.devices).flatMap(([id, family]) => {
    const count = family.byZone[zone];
    return count ? [{ id, label: family.label, count }] : [];
  });
  const totals =
    local.length === 0
      ? null
      : local.reduce(
          (sum, { count }) => ({
            reported: sum.reported + count.reported.value,
            expected: sum.expected + count.expected.value,
          }),
          { reported: 0, expected: 0 },
        );
  return { local, totals };
}
