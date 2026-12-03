import type { ReactElement } from "react";
import { FOOTER_COLUMNS, FOOTER_LINE, LITE_LABEL, LITE_PATH, NAV } from "../copy/pages.js";
import { Words } from "../copy/word-rule.js";
import { Link } from "../router/Router.js";
import "../styles/footer.css";

export function Footer(): ReactElement {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="footer-columns">
          {FOOTER_COLUMNS.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <span className="label">{col.title}</span>
              <ul>
                {col.keys.map((k) => {
                  const entry = NAV.find((n) => n.key === k);
                  return (
                    <li key={k}>
                      {entry !== undefined ? (
                        <Link href={entry.path}>
                          <Words text={entry.title} />
                        </Link>
                      ) : (
                        <a href={LITE_PATH}>{LITE_LABEL}</a>
                      )}
                    </li>
                  );
                })}
              </ul>
            </nav>
          ))}
        </div>
        <p className="footer-line">{FOOTER_LINE}</p>
      </div>
    </footer>
  );
}
