import type { ReactElement } from "react";
import { Link, useRouter } from "../router/Router.js";
import type { Route } from "../router/match-route.js";

interface Item {
  readonly href: string;
  readonly label: string;
  readonly pages: readonly Route["page"][];
}

// Five links: the brand and Home both lead to "/", then the three other pages.
// The theatre has no fixed path, so "Replay" stays current while one is open.
const ITEMS: readonly Item[] = [
  { href: "/", label: "Home", pages: ["home"] },
  { href: "/replay", label: "Replay", pages: ["replay-list", "theatre", "no-such-replay"] },
  { href: "/scoreboard", label: "Scoreboard", pages: ["scoreboard"] },
  { href: "/sources", label: "Sources", pages: ["sources"] },
];

export function NavBar(): ReactElement {
  const { route } = useRouter();
  return (
    <nav className="nav-bar" aria-label="Pages">
      <Link href="/" className="brand">
        Flatline
      </Link>
      <ul>
        {ITEMS.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={item.pages.includes(route.page) ? "page" : undefined}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
