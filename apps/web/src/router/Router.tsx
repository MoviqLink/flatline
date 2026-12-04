import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import type { CatalogIndex } from "@flatline/catalog-types";
import { matchRoute, redirectFor, type Route } from "./match-route.js";

interface Location {
  readonly pathname: string;
  readonly search: string;
}

export interface RouterValue {
  readonly route: Route;
  readonly pathname: string;
  readonly search: string;
  readonly navigate: (path: string, replace?: boolean) => void;
}

const RouterContext = createContext<RouterValue | null>(null);

/** Old addresses are replaced in the history before the first render, so they never flash. */
const readLocation = (): Location => {
  const to = redirectFor(window.location.pathname);
  if (to !== null) window.history.replaceState(null, "", `${to}${window.location.search}`);
  return { pathname: window.location.pathname, search: window.location.search };
};

/** Holds the location in state, follows popstate, navigates with pushState. */
export function Router(props: {
  readonly catalogIndex?: CatalogIndex | null;
  readonly children: ReactNode;
}): ReactElement {
  const [location, setLocation] = useState<Location>(readLocation);
  useEffect(() => {
    const onPop = (): void => setLocation(readLocation());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const navigate = useCallback((path: string, replace = false): void => {
    const changed = (path.split(/[?#]/)[0] ?? path) !== window.location.pathname;
    if (replace) window.history.replaceState(null, "", path);
    else window.history.pushState(null, "", path);
    if (changed) window.scrollTo(0, 0);
    setLocation(readLocation());
  }, []);
  const catalogIndex = props.catalogIndex ?? null;
  const value = useMemo<RouterValue>(
    () => ({
      route: matchRoute(location.pathname, catalogIndex),
      pathname: location.pathname,
      search: location.search,
      navigate,
    }),
    [location, catalogIndex, navigate],
  );
  return <RouterContext.Provider value={value}>{props.children}</RouterContext.Provider>;
}

export function useRouter(): RouterValue {
  const value = useContext(RouterContext);
  if (value === null) throw new Error("useRouter must be used inside <Router>");
  return value;
}

/** Same-origin link. Plain left clicks navigate without a page load; modified clicks stay native. */
export function Link(
  props: AnchorHTMLAttributes<HTMLAnchorElement> & { readonly href: string },
): ReactElement {
  const { navigate } = useRouter();
  const { onClick, href, target, ...rest } = props;
  const handle = (e: MouseEvent<HTMLAnchorElement>): void => {
    onClick?.(e);
    const native =
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      (target !== undefined && target !== "_self");
    if (native) return;
    e.preventDefault();
    navigate(href);
  };
  return <a {...rest} href={href} target={target} onClick={handle} />;
}
