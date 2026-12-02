/** Cinema mode is on only for `?cinema=1`. Every other parameter or value is ignored. */
export function isCinema(search: string): boolean {
  return new URLSearchParams(search).get("cinema") === "1";
}
