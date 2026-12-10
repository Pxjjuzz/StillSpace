"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { LANGUAGES, isLanguage, type Category, type LanguageCode, type SupportStyle, type ThemePref } from "./core";
import en from "@/messages/en.json";
import hi from "@/messages/hi.json";
import kn from "@/messages/kn.json";
import ta from "@/messages/ta.json";
import te from "@/messages/te.json";
import ml from "@/messages/ml.json";

const MESSAGES: Record<LanguageCode, Record<string, unknown>> = { en, hi, kn, ta, te, ml };

function lookup(obj: Record<string, unknown>, path: string): string {
  const parts = path.split(".");
  let cur: unknown = obj;
  for (const p of parts) {
    if (cur && typeof cur === "object" && p in (cur as Record<string, unknown>)) cur = (cur as Record<string, unknown>)[p];
    else return path;
  }
  return typeof cur === "string" ? cur : path;
}

export interface SessionUser { id: string; email: string }
export interface ServerProfile { displayName?: string; category?: string; preferredLanguage?: string; preferredSupportStyle?: string; theme?: string }
export interface ServerPrefs { saveChatHistory?: number; voiceEnabled?: number; automaticVoicePlayback?: number; voiceSpeed?: number; theme?: string; reducedMotion?: number }

interface Store {
  lang: LanguageCode;
  setLang: (l: LanguageCode) => void;
  t: (path: string, params?: Record<string, string | number>) => string;
  theme: ThemePref;
  setTheme: (t: ThemePref) => void;
  reducedMotion: boolean;
  setReducedMotion: (v: boolean) => void;
  category: Category;
  setCategory: (c: Category) => void;
  style: SupportStyle;
  setStyle: (s: SupportStyle) => void;
  user: SessionUser | null;
  profile: ServerProfile | null;
  loadingSession: boolean;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
  guestId: string;
  saveHistory: boolean;
  setSaveHistory: (v: boolean) => Promise<void>;
  voiceEnabled: boolean;
  setVoiceEnabled: (v: boolean) => void;
  autoPlay: boolean;
  setAutoPlay: (v: boolean) => void;
  voiceSpeed: number;
  setVoiceSpeed: (v: number) => void;
  displayName: string;
}

const Ctx = createContext<Store | null>(null);

function lsGet(key: string): string | null { try { return localStorage.getItem(key); } catch { return null; } }
function lsSet(key: string, v: string) { try { localStorage.setItem(key, v); } catch { /* private mode */ } }
function newUuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0, v = c === "x" ? r : (r & 0x3) | 0x8; return v.toString(16); });
}

async function api(path: string, init?: RequestInit, guestId?: string) {
  const headers: Record<string, string> = { "Content-Type": "application/json", ...(init?.headers as Record<string, string> | undefined) };
  if (guestId) headers["x-guest-id"] = guestId;
  const res = await fetch(path, { ...init, headers, credentials: "same-origin" });
  let json: unknown = null;
  try { json = await res.json(); } catch { /* empty */ }
  return { res, json: json as { ok?: boolean; data?: Record<string, unknown> & { user?: SessionUser | null; profile?: ServerProfile | null; preferences?: ServerPrefs }; error?: string; code?: string } | null };
}
export { api as apiFetch };

export function StoreProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<LanguageCode>("en");
  const [theme, setThemeState] = useState<ThemePref>("system");
  const [reducedMotion, setReducedMotionState] = useState(false);
  const [category, setCategoryState] = useState<Category>("personal");
  const [style, setStyleState] = useState<SupportStyle>("listen");
  const [user, setUser] = useState<SessionUser | null>(null);
  const [profile, setProfile] = useState<ServerProfile | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [guestId, setGuestId] = useState("");
  const [saveHistory, setSaveHistoryState] = useState(false);
  const [voiceEnabled, setVoiceEnabledState] = useState(true);
  const [autoPlay, setAutoPlayState] = useState(false);
  const [voiceSpeed, setVoiceSpeedState] = useState(1);
  const hydrated = useRef(false);

  // Hydrate from localStorage once.
  useEffect(() => {
    const l = lsGet("ss_lang"); if (isLanguage(l)) setLangState(l);
    const th = lsGet("ss_theme"); if (th === "light" || th === "dark" || th === "system") setThemeState(th);
    setReducedMotionState(lsGet("ss_reduced_motion") === "1");
    const cat = lsGet("ss_category"); if (cat === "student" || cat === "professional" || cat === "personal") setCategoryState(cat);
    const st = lsGet("ss_style"); if (st === "suggestions" || st === "listen" || st === "relax" || st === "cheerful") setStyleState(st);
    let g = lsGet("ss_guest_id"); if (!g) { g = newUuid(); lsSet("ss_guest_id", g); }
    setGuestId(g);
    try {
      const gp = JSON.parse(lsGet("ss_guest_prefs") || "{}");
      if (typeof gp.saveHistory === "boolean") setSaveHistoryState(gp.saveHistory);
      if (typeof gp.voiceEnabled === "boolean") setVoiceEnabledState(gp.voiceEnabled);
      if (typeof gp.autoPlay === "boolean") setAutoPlayState(gp.autoPlay);
      if (typeof gp.voiceSpeed === "number") setVoiceSpeedState(gp.voiceSpeed);
    } catch { /* ignore */ }
    hydrated.current = true;
  }, []);

  const persistGuestPrefs = useCallback((patch: Partial<{ saveHistory: boolean; voiceEnabled: boolean; autoPlay: boolean; voiceSpeed: number }>) => {
    let cur: Record<string, unknown> = {};
    try { cur = JSON.parse(lsGet("ss_guest_prefs") || "{}"); } catch { cur = {}; }
    lsSet("ss_guest_prefs", JSON.stringify({ ...cur, ...patch }));
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const { json } = await api("/api/auth/session");
      const u = (json?.data?.user as SessionUser | null) ?? null;
      setUser(u);
      if (u) {
        const p = (json?.data?.profile as ServerProfile) ?? null;
        const pr = (json?.data?.preferences as ServerPrefs) ?? null;
        setProfile(p);
        if (p?.preferredLanguage && isLanguage(p.preferredLanguage)) { setLangState(p.preferredLanguage); lsSet("ss_lang", p.preferredLanguage); }
        if (p?.preferredSupportStyle && ["suggestions", "listen", "relax", "cheerful"].includes(p.preferredSupportStyle)) setStyleState(p.preferredSupportStyle as SupportStyle);
        if (p?.category && ["student", "professional", "personal"].includes(p.category)) setCategoryState(p.category as Category);
        if (pr) {
          setSaveHistoryState(!!pr.saveChatHistory);
          setVoiceEnabledState(pr.voiceEnabled !== 0);
          setAutoPlayState(!!pr.automaticVoicePlayback);
          if (typeof pr.voiceSpeed === "number") setVoiceSpeedState(pr.voiceSpeed);
          setReducedMotionState(!!pr.reducedMotion);
          if (pr.theme === "light" || pr.theme === "dark" || pr.theme === "system") setThemeState(pr.theme);
        }
      }
    } catch { setUser(null); } finally { setLoadingSession(false); }
  }, []);

  useEffect(() => { void refreshSession(); }, [refreshSession]);

  // Apply theme + language attributes.
  useEffect(() => {
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
      document.documentElement.lang = LANGUAGES.find((l) => l.code === lang)?.locale ?? "en-IN";
      document.documentElement.classList.toggle("ss-reduced-motion", reducedMotion);
    };
    apply();
    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme, lang, reducedMotion]);

  const setLang = useCallback((l: LanguageCode) => {
    setLangState(l); lsSet("ss_lang", l);
    if (user) void api("/api/profile", { method: "PATCH", body: JSON.stringify({ preferredLanguage: l }) }, guestId)
      .then(() => setProfile((p) => ({ ...(p ?? {}), preferredLanguage: l })));
  }, [user, guestId]);

  const setTheme = useCallback((t: ThemePref) => {
    setThemeState(t); lsSet("ss_theme", t);
    if (user) void api("/api/preferences", { method: "PATCH", body: JSON.stringify({ theme: t }) }, guestId);
  }, [user, guestId]);

  const setReducedMotion = useCallback((v: boolean) => {
    setReducedMotionState(v); lsSet("ss_reduced_motion", v ? "1" : "0");
    if (user) void api("/api/preferences", { method: "PATCH", body: JSON.stringify({ reducedMotion: v }) }, guestId);
  }, [user, guestId]);

  const setCategory = useCallback((c: Category) => {
    setCategoryState(c); lsSet("ss_category", c);
    if (user) void api("/api/profile", { method: "PATCH", body: JSON.stringify({ category: c }) }, guestId)
      .then(() => setProfile((p) => ({ ...(p ?? {}), category: c })));
  }, [user, guestId]);

  const setStyle = useCallback((s: SupportStyle) => {
    setStyleState(s); lsSet("ss_style", s);
    if (user) void api("/api/profile", { method: "PATCH", body: JSON.stringify({ preferredSupportStyle: s }) }, guestId)
      .then(() => setProfile((p) => ({ ...(p ?? {}), preferredSupportStyle: s })));
  }, [user, guestId]);

  const setSaveHistory = useCallback(async (v: boolean) => {
    setSaveHistoryState(v);
    if (user) {
      await api("/api/preferences", { method: "PATCH", body: JSON.stringify({ saveChatHistory: v }) }, guestId);
    } else {
      persistGuestPrefs({ saveHistory: v });
      await api("/api/consent", { method: "POST", body: JSON.stringify({ consentType: "save_conversation_history", granted: v }) }, guestId).catch(() => {});
    }
  }, [user, guestId, persistGuestPrefs]);

  const setVoiceEnabled = useCallback((v: boolean) => {
    setVoiceEnabledState(v);
    if (user) void api("/api/preferences", { method: "PATCH", body: JSON.stringify({ voiceEnabled: v }) }, guestId);
    else persistGuestPrefs({ voiceEnabled: v });
  }, [user, guestId, persistGuestPrefs]);

  const setAutoPlay = useCallback((v: boolean) => {
    setAutoPlayState(v);
    if (user) void api("/api/preferences", { method: "PATCH", body: JSON.stringify({ automaticVoicePlayback: v }) }, guestId);
    else persistGuestPrefs({ autoPlay: v });
  }, [user, guestId, persistGuestPrefs]);

  const setVoiceSpeed = useCallback((v: number) => {
    setVoiceSpeedState(v);
    if (user) void api("/api/preferences", { method: "PATCH", body: JSON.stringify({ voiceSpeed: v }) }, guestId);
    else persistGuestPrefs({ voiceSpeed: v });
  }, [user, guestId, persistGuestPrefs]);

  const logout = useCallback(async () => {
    await api("/api/auth/logout", { method: "POST" }, guestId).catch(() => {});
    setUser(null); setProfile(null);
  }, [guestId]);

  const t = useCallback((path: string, params?: Record<string, string | number>) => {
    let s = lookup(MESSAGES[lang] ?? MESSAGES.en, path);
    if (s === path && lang !== "en") s = lookup(MESSAGES.en, path);
    if (params) for (const [k, v] of Object.entries(params)) s = s.replace(`{${k}}`, String(v));
    return s;
  }, [lang]);

  const displayName = profile?.displayName || "";

  const value: Store = useMemo(() => ({
    lang, setLang, t, theme, setTheme, reducedMotion, setReducedMotion,
    category, setCategory, style, setStyle, user, profile, loadingSession, refreshSession, logout,
    guestId, saveHistory, setSaveHistory, voiceEnabled, setVoiceEnabled, autoPlay, setAutoPlay,
    voiceSpeed, setVoiceSpeed, displayName,
  }), [lang, setLang, t, theme, setTheme, reducedMotion, setReducedMotion, category, setCategory, style, setStyle, user, profile, loadingSession, refreshSession, logout, guestId, saveHistory, setSaveHistory, voiceEnabled, setVoiceEnabled, autoPlay, setAutoPlay, voiceSpeed, setVoiceSpeed, displayName]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useStore must be used within StoreProvider");
  return ctx;
}
