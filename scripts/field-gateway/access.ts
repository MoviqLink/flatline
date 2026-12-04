import { createHash, timingSafeEqual } from "node:crypto";

export function loopbackHost(host: string): boolean {
  return host === "::1" || /^127\.(?:\d{1,3}\.){2}\d{1,3}$/.test(host);
}

export function endpointUrl(value: string, originOnly = false): URL {
  // Do not surface the URL, which may have been pasted with credentials.
  try {
    const url = new URL(value);
    if (
      (url.protocol === "https:" || url.protocol === "http:") &&
      !url.username &&
      !url.password &&
      !url.hash &&
      (!originOnly || (url.pathname === "/" && !url.search))
    )
      return url;
  } catch {
    // All failures get the same diagnostic.
  }
  throw new Error(
    originOnly
      ? "Use a public HTTP(S) origin without a path."
      : "Use an HTTP(S) snapshot URL without credentials or a fragment.",
  );
}

export const validBearer = (token: string): boolean => /^[\x21-\x7e]+$/.test(token);
const digest = (text: string): Buffer => createHash("sha256").update(text).digest();

export function authenticated(header: string | undefined, token: string): boolean {
  const credential = /^Bearer +(\S+)$/i.exec(header ?? "")?.[1];
  return credential !== undefined && timingSafeEqual(digest(credential), digest(token));
}
