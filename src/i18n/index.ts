// translations without a library: a zustand store holds the chosen language, `useT()` gives a
// `t(key, params)` that re-renders its component when the language changes, and `tr()` is the same
// function for code that runs outside React (services, stores). see ./README.md for the rules.
import { useMemo } from "react";
import { Alert, I18nManager, Platform } from "react-native";
import { create } from "zustand";
import * as Localization from "expo-localization";
import { readJson, writeJson } from "../store/storage";
import { en, type Dict, type Key, type PluralKey } from "./en";
import { ar } from "./langs/ar";
import { az } from "./langs/az";
import { de } from "./langs/de";
import { es } from "./langs/es";
import { fr } from "./langs/fr";
import { hi } from "./langs/hi";
import { id } from "./langs/id";
import { it } from "./langs/it";
import { ja } from "./langs/ja";
import { ko } from "./langs/ko";
import { pl } from "./langs/pl";
import { pt } from "./langs/pt";
import { ru } from "./langs/ru";
import { tr as turkish } from "./langs/tr";
import { uk } from "./langs/uk";
import { zh } from "./langs/zh";

export type { Key, PluralKey };
export type Code = "en" | "az" | "tr" | "ru" | "uk" | "es" | "pt" | "fr" | "de" | "it" | "pl" | "id" | "ar" | "hi" | "ja" | "ko" | "zh";

export interface Language {
  code: Code;
  /** the language's own name, as the picker shows it */
  name: string;
  /** the BCP 47 tag handed to Intl */
  locale: string;
  rtl?: boolean;
  /** the typefaces bundled with the app have no glyphs for this script: the system font is used */
  systemFont?: boolean;
}

/** the picker's order: English first, then the rest */
export const LANGUAGES: Language[] = [
  { code: "en", name: "English", locale: "en" },
  { code: "az", name: "Azərbaycan dili", locale: "az" },
  { code: "tr", name: "Türkçe", locale: "tr" },
  { code: "ru", name: "Русский", locale: "ru" },
  { code: "uk", name: "Українська", locale: "uk" },
  { code: "es", name: "Español", locale: "es" },
  { code: "pt", name: "Português (Brasil)", locale: "pt-BR" },
  { code: "fr", name: "Français", locale: "fr" },
  { code: "de", name: "Deutsch", locale: "de" },
  { code: "it", name: "Italiano", locale: "it" },
  { code: "pl", name: "Polski", locale: "pl" },
  { code: "id", name: "Bahasa Indonesia", locale: "id" },
  { code: "ar", name: "العربية", locale: "ar", rtl: true, systemFont: true },
  { code: "hi", name: "हिन्दी", locale: "hi", systemFont: true },
  { code: "ja", name: "日本語", locale: "ja", systemFont: true },
  { code: "ko", name: "한국어", locale: "ko", systemFont: true },
  { code: "zh", name: "简体中文", locale: "zh-Hans", systemFont: true },
];

const DICTS: Record<Code, Dict> = { en, az, tr: turkish, ru, uk, es, pt, fr, de, it, pl, id, ar, hi, ja, ko, zh };
const byCode = (code: Code) => LANGUAGES.find((language) => language.code === code)!;
const isCode = (value: unknown): value is Code => LANGUAGES.some((language) => language.code === value);

// ---------------------------------------------------------------- which language is on

/** the first of the device's preferred languages that the app has; English otherwise */
export function deviceLanguage(): Code {
  let locales: { languageCode?: string | null; languageTag?: string }[] = [];
  try {
    locales = Localization.getLocales();
  } catch {
    // no locale information: English
  }
  for (const locale of locales) {
    const raw = (locale.languageCode ?? locale.languageTag?.split("-")[0] ?? "").toLowerCase();
    // android's legacy codes, and norwegian-less fallbacks are not mapped: only what we really ship
    const code = raw === "in" ? "id" : raw;
    if (isCode(code)) return code;
  }
  return "en";
}

const KEY = "language.v1";

interface LanguageState {
  /** a language, or "system": follow the device */
  language: Code | "system";
}

const saved = readJson<string>(KEY, "system");

export const useLanguage = create<LanguageState>(() => ({
  language: saved === "system" || isCode(saved) ? saved : "system",
}));

let device: Code | null = null;
/** the language in effect: the chosen one, or the device's */
export function currentCode(): Code {
  const { language } = useLanguage.getState();
  if (language !== "system") return language;
  return (device ??= deviceLanguage());
}

export const currentLanguage = () => byCode(currentCode());

// ---------------------------------------------------------------- direction (rtl)

/** applies the language's direction. true when a native restart is needed for it to show */
function applyDirection(): boolean {
  const rtl = Boolean(currentLanguage().rtl);
  if (Platform.OS === "web") {
    if (typeof document !== "undefined") {
      document.documentElement.dir = rtl ? "rtl" : "ltr";
      document.documentElement.lang = currentLanguage().locale;
    }
    return false;
  }
  try {
    I18nManager.allowRTL(rtl);
    I18nManager.forceRTL(rtl);
  } catch {
    // the manager is unavailable (tests)
  }
  return I18nManager.isRTL !== rtl;
}

applyDirection();

export const isRtl = () => Boolean(currentLanguage().rtl);

/** picks a language (or "system"), remembers it and flips the layout direction when it has to */
export function setLanguage(language: Code | "system") {
  const before = currentLanguage().rtl;
  useLanguage.setState({ language });
  writeJson(KEY, language);
  const restart = applyDirection();
  if (restart && Boolean(currentLanguage().rtl) !== Boolean(before)) {
    // react native only switches the direction of a native layout when the app starts again
    Alert.alert(tr("language.restartTitle"), tr("language.restartBody"), [{ text: tr("common.ok") }]);
  }
}

// ---------------------------------------------------------------- numbers, plurals, strings

const formatters = new Map<string, Intl.NumberFormat>();
/** latin digits in every language (times and counters stay LTR and tabular), local grouping */
export function formatNumber(value: number, options?: Intl.NumberFormatOptions, code: Code = currentCode()): string {
  const locale = `${byCode(code).locale}-u-nu-latn`;
  const id = `${locale}|${JSON.stringify(options ?? {})}`;
  let format = formatters.get(id);
  if (!format) {
    try {
      format = new Intl.NumberFormat(locale, options);
    } catch {
      format = new Intl.NumberFormat("en", options);
    }
    formatters.set(id, format);
  }
  return format.format(value);
}

export function formatDate(date: Date | number, options: Intl.DateTimeFormatOptions = { dateStyle: "medium" }): string {
  try {
    return new Intl.DateTimeFormat(`${currentLanguage().locale}-u-nu-latn`, options).format(date);
  } catch {
    return new Date(date).toISOString().slice(0, 10);
  }
}

/** "3 minutes ago" / "in 2 days", from a timestamp */
export function formatRelative(time: number, now = Date.now()): string {
  const seconds = Math.round((time - now) / 1000);
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 31536000],
    ["month", 2592000],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
    ["second", 1],
  ];
  const [unit, size] = steps.find(([, size]) => Math.abs(seconds) >= size) ?? steps[steps.length - 1]!;
  try {
    return new Intl.RelativeTimeFormat(`${currentLanguage().locale}-u-nu-latn`, { numeric: "auto" }).format(Math.round(seconds / size), unit);
  } catch {
    return formatDate(time);
  }
}

type Plural = "zero" | "one" | "two" | "few" | "many" | "other";

/** the plural category of a whole number (Intl.PluralRules, with the same rules written out for engines without it) */
function pluralOf(code: Code, n: number): Plural {
  try {
    return new Intl.PluralRules(byCode(code).locale).select(n) as Plural;
  } catch {
    // fall through to the hand-written rules
  }
  const mod10 = n % 10;
  const mod100 = n % 100;
  switch (code) {
    case "ru":
    case "uk":
      if (mod10 === 1 && mod100 !== 11) return "one";
      if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "few";
      return "many";
    case "pl":
      if (n === 1) return "one";
      if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "few";
      return "many";
    case "ar":
      if (n === 0) return "zero";
      if (n === 1) return "one";
      if (n === 2) return "two";
      if (mod100 >= 3 && mod100 <= 10) return "few";
      if (mod100 >= 11) return "many";
      return "other";
    case "fr":
    case "pt":
    case "hi":
      return n === 0 || n === 1 ? "one" : "other";
    case "ja":
    case "ko":
    case "zh":
    case "id":
      return "other";
    default:
      return n === 1 ? "one" : "other";
  }
}

export type Params = Record<string, string | number>;

function lookup(code: Code, key: string): string | undefined {
  return (DICTS[code] as Record<string, string | undefined>)[key] ?? (en as Record<string, string>)[key];
}

function translate(code: Code, key: Key | PluralKey, params?: Params): string {
  let text: string | undefined;
  if (params && typeof params.count === "number" && lookup("en", `${key}.other`) !== undefined) {
    text = lookup(code, `${key}.${pluralOf(code, Math.abs(params.count))}`) ?? lookup(code, `${key}.other`);
  } else {
    text = lookup(code, key);
  }
  if (text === undefined) return String(key);
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name];
    if (value === undefined) return match;
    return typeof value === "number" ? formatNumber(value, undefined, code) : value;
  });
}

export type T = (key: Key | PluralKey, params?: Params) => string;

/** `t` for code outside React (services, stores): reads the language in effect right now */
export const tr: T = (key, params) => translate(currentCode(), key, params);

/** `t` for components: the component re-renders when the language changes */
export function useT(): T {
  const language = useLanguage((state) => state.language);
  return useMemo(() => {
    const code = language === "system" ? (device ??= deviceLanguage()) : language;
    return (key, params) => translate(code, key, params);
  }, [language]);
}

/** the language in effect, as a hook (for screens that show its name or direction) */
export function useCurrentLanguage(): Language {
  const language = useLanguage((state) => state.language);
  return byCode(language === "system" ? (device ??= deviceLanguage()) : language);
}
