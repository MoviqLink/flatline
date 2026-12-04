import { useEffect, useRef, type ReactElement } from "react";
import selectTheme from "../../styles/select.css?inline";

function sameFrameLocation(current: Location, next: URL): boolean {
  if (current.pathname !== next.pathname || current.hash !== next.hash) return false;
  const previous = new URLSearchParams(current.search);
  previous.sort();
  next.searchParams.sort();
  return previous.toString() === next.searchParams.toString();
}

export function OperationsFrame({
  src,
  title,
  scopeSelect,
  openPublicRoute,
  syncPublicAddress,
}: {
  readonly src: string;
  readonly title: string;
  readonly scopeSelect: boolean;
  readonly openPublicRoute: (target: URL) => boolean;
  readonly syncPublicAddress: (current: Location) => void;
}): ReactElement {
  const frame = useRef<HTMLIFrameElement>(null);
  const detach = useRef<() => void>(() => undefined);

  useEffect(() => () => detach.current(), []);

  useEffect(() => {
    const element = frame.current;
    if (!element || element.getAttribute("src") === src) return;
    const displayed = element.contentWindow?.location;
    if (displayed && sameFrameLocation(displayed, new URL(src, window.location.origin))) return;
    element.setAttribute("src", src);
  }, [src]);

  const connectFrame = () => {
    detach.current();
    const element = frame.current;
    const document = element?.contentDocument;
    const child = element?.contentWindow;
    if (!element || !document?.body || !child) return;
    const fields = document.createElement("style");
    fields.textContent = scopeSelect
      ? "@scope (:root) to (aside) {" + selectTheme + "}"
      : selectTheme;
    document.head.append(fields);
    const refreshSize = () => {
      document.documentElement.style.setProperty(
        "--flatline-host-vh",
        window.innerHeight / 100 + "px",
      );
      element.style.height = Math.ceil(document.body.getBoundingClientRect().height + 1) + "px";
    };
    const observer = new ResizeObserver(refreshSize);
    observer.observe(document.body);
    refreshSize();
    const openRoute = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link = (event.target as Element | null)?.closest?.(
        "a[href]",
      ) as HTMLAnchorElement | null;
      if (!link || link.target || link.hasAttribute("download")) return;
      const target = new URL(link.href);
      if (target.origin === window.location.origin && openPublicRoute(target)) {
        event.preventDefault();
      }
    };
    const syncAddress = () => syncPublicAddress(child.location);
    document.addEventListener("click", openRoute);
    child.addEventListener("flatline:address", syncAddress);
    child.addEventListener("hashchange", syncAddress);
    window.addEventListener("resize", refreshSize);
    detach.current = () => {
      observer.disconnect();
      fields.remove();
      window.removeEventListener("resize", refreshSize);
      document.removeEventListener("click", openRoute);
      child.removeEventListener("flatline:address", syncAddress);
      child.removeEventListener("hashchange", syncAddress);
    };
  };

  return <iframe ref={frame} title={title} onLoad={connectFrame} />;
}
