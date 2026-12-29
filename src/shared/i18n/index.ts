/** UI internationalization: es, en, fr, de, it. Default: es. */

import es from "./es.json";
import en from "./en.json";
import fr from "./fr.json";
import de from "./de.json";
import it from "./it.json";

export type Locale = "es" | "en" | "fr" | "de" | "it";

export const LOCALES: Locale[] = ["es", "en", "fr", "de", "it"];

export const LOCALE_NAMES: Record<Locale, string> = {
  es: "Español",
  en: "English",
  fr: "Français",
  de: "Deutsch",
  it: "Italiano",
};

export type I18nKey = keyof typeof es;
export type TranslateParams = Record<string, string | number>;

/** Countable nouns the UI composes into sentences. */
export type CountNoun =
  | "clipping"
  | "book"
  | "tag"
  | "duplicate"
  | "skipped"
  | "author";

interface NounForms {
  one: string;
  other: string;
}

const NOUN_FORMS: Record<Locale, Record<CountNoun, NounForms>> = {
  es: {
    clipping: { one: "clipping", other: "clippings" },
    book: { one: "libro", other: "libros" },
    tag: { one: "etiqueta", other: "etiquetas" },
    duplicate: { one: "duplicado", other: "duplicados" },
    skipped: { one: "omitido", other: "omitidos" },
    author: { one: "autor", other: "autores" },
  },
  en: {
    clipping: { one: "clipping", other: "clippings" },
    book: { one: "book", other: "books" },
    tag: { one: "tag", other: "tags" },
    duplicate: { one: "duplicate", other: "duplicates" },
    skipped: { one: "skipped", other: "skipped" },
    author: { one: "author", other: "authors" },
  },
  fr: {
    clipping: { one: "clipping", other: "clippings" },
    book: { one: "livre", other: "livres" },
    tag: { one: "étiquette", other: "étiquettes" },
    duplicate: { one: "doublon", other: "doublons" },
    skipped: { one: "ignoré", other: "ignorés" },
    author: { one: "auteur", other: "auteurs" },
  },
  de: {
    clipping: { one: "Clipping", other: "Clippings" },
    book: { one: "Buch", other: "Bücher" },
    tag: { one: "Tag", other: "Tags" },
    duplicate: { one: "Duplikat", other: "Duplikate" },
    skipped: { one: "übersprungen", other: "übersprungen" },
    author: { one: "Autor", other: "Autoren" },
  },
  it: {
    clipping: { one: "clipping", other: "clippings" },
    book: { one: "libro", other: "libri" },
    tag: { one: "etichetta", other: "etichette" },
    duplicate: { one: "duplicato", other: "duplicati" },
    skipped: { one: "saltato", other: "saltati" },
    author: { one: "autore", other: "autori" },
  },
};

const PLURAL_RULES = new Map<Locale, Intl.PluralRules>();

function pluralCategory(locale: Locale, count: number): Intl.LDMLPluralRule {
  let rules = PLURAL_RULES.get(locale);
  if (rules === undefined) {
    rules = new Intl.PluralRules(locale);
    PLURAL_RULES.set(locale, rules);
  }
  return rules.select(count);
}

/** `3 clippings`, `1 libro`, …: the only place a count meets its noun. */
export function countText(locale: Locale, noun: CountNoun, count: number): string {
  const forms = NOUN_FORMS[locale][noun];
  return `${count} ${pluralCategory(locale, count) === "one" ? forms.one : forms.other}`;
}

/** Bound `countText` for a module that already knows its locale. */
export type CountText = (noun: CountNoun, count: number) => string;

export const DICTIONARIES: Record<Locale, Record<I18nKey, string>> = {
  es,
  en,
  fr,
  de,
  it,
};

export function isLocale(value: string): value is Locale {
  return (LOCALES as string[]).includes(value);
}

/** Stored choice or default (es). Pass the raw localStorage value (or null). */
export function loadLocale(stored: string | null): Locale {
  return stored !== null && isLocale(stored) ? stored : "es";
}

/** Resolve a key with optional {param} interpolation; falls back to the key. */
export function translate(locale: Locale, key: I18nKey, params?: TranslateParams): string {
  // A numeric `count` picks a plural variant (`key.one`, `key.other`, …) when
  // the dictionary defines one; the base key stays the default.
  let resolvedKey = key;
  const count = params?.count;
  if (typeof count === "number") {
    const category = `${key}.${pluralCategory(locale, count)}` as I18nKey;
    if (category in DICTIONARIES[locale]) {
      resolvedKey = category;
    } else {
      const other = `${key}.other` as I18nKey;
      if (other in DICTIONARIES[locale]) {
        resolvedKey = other;
      }
    }
  }
  const template: string = DICTIONARIES[locale]?.[resolvedKey] ?? key;
  if (!params) {
    return template;
  }
  return Object.entries(params).reduce(
    (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
    template,
  );
}

/** Context key + shape shared between App (provider) and components. */
export const I18N_CONTEXT_KEY = "kindclip-i18n";

export interface I18nContext {
  readonly locale: Locale;
  t: (key: I18nKey, params?: TranslateParams) => string;
  setLocale: (locale: Locale) => void;
}
