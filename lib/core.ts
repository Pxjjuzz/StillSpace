export const APP_NAME = "StillSpace";
export const LANGUAGES = [
  { code: "en", locale: "en-IN", native: "English", name: "English" },
  { code: "hi", locale: "hi-IN", native: "हिन्दी", name: "Hindi" },
  { code: "kn", locale: "kn-IN", native: "ಕನ್ನಡ", name: "Kannada" },
  { code: "ta", locale: "ta-IN", native: "தமிழ்", name: "Tamil" },
  { code: "te", locale: "te-IN", native: "తెలుగు", name: "Telugu" },
  { code: "ml", locale: "ml-IN", native: "മലയാളം", name: "Malayalam" },
] as const;
export type LanguageCode = (typeof LANGUAGES)[number]["code"];
export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code) as LanguageCode[];
export const CATEGORIES = ["student", "professional", "personal"] as const;
export type Category = (typeof CATEGORIES)[number];
export const SUPPORT_STYLES = ["suggestions", "listen", "relax", "cheerful"] as const;
export type SupportStyle = (typeof SUPPORT_STYLES)[number];
export type ThemePref = "light" | "dark" | "system";
export function isLanguage(v: unknown): v is LanguageCode { return typeof v === "string" && (LANGUAGE_CODES as string[]).includes(v); }
export function languageNative(code: string): string { return LANGUAGES.find((l) => l.code === code)?.native ?? "English"; }
export function uuid(): string { return crypto.randomUUID(); }
export function nowIso(): string { return new Date().toISOString(); }
