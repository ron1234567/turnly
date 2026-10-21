import type { Locale } from "../config";
import en from "./en";
import he from "./he";

export type { Dictionary } from "./en";

const dictionaries = { en, he };

export function getDictionary(locale: Locale) {
  return dictionaries[locale];
}
