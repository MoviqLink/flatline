import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { translator, type Language, type Translate } from "./translate.js";

export const LANGUAGE_KEY = "flatline.language";

interface LanguageValue {
  readonly language: Language;
  readonly t: Translate;
  readonly setLanguage: (language: Language) => void;
}

const LanguageContext = createContext<LanguageValue>({
  language: "en",
  t: translator("en"),
  setLanguage: () => undefined,
});

function savedLanguage(): Language {
  try {
    return window.localStorage.getItem(LANGUAGE_KEY) === "es" ? "es" : "en";
  } catch {
    return "en";
  }
}

/** Storage failures leave the language switch usable for the current visit. */
export function LanguageProvider({ children }: { readonly children: ReactNode }): ReactElement {
  const [language, set] = useState<Language>(savedLanguage);
  const setLanguage = (next: Language): void => {
    set(next);
    try {
      window.localStorage.setItem(LANGUAGE_KEY, next);
    } catch {
      // Storage may be disabled.
    }
  };
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  return (
    <LanguageContext.Provider value={{ language, t: translator(language), setLanguage }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageValue {
  return useContext(LanguageContext);
}
