/**
 * A zone is a country (ISO 3166-1 alpha-2, "ES") or a sub-country cell that a source names with
 * its own code ("ES-CN"). Countries are the only zones in use now; the type is a plain string so
 * that finer cells need no change here.
 */
export type Zone = string;

/** A witness family, for example "ripe-atlas-probes". */
export type FamilyId = string;

/** A correlation block: families whose measurement errors are correlated share one. */
export type BlockId = string;
