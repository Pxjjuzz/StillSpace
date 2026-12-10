"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Send, Square, Mic, MicOff, Copy, Check, Play, Pause, RotateCcw, Plus, Trash2, Pencil,
  PanelLeft, X, LifeBuoy, Settings as SettingsIcon, ChevronDown, Volume2, Lightbulb, Ear, Leaf, Sparkles, WifiOff,
} from "lucide-react";
import { useStore, apiFetch } from "@/lib/store";
import { LANGUAGES, type LanguageCode, type SupportStyle } from "@/lib/core";
import { BrandMark } from "@/components/Nav";
import { EmergencyCards } from "@/components/Emergency";
import { CHECKIN_KEYS } from "@/components/Wellness";
import { useSpeechRecognition, speak, stopSpeaking, pauseSpeaking, ttsSupported } from "@/lib/voice";
import { btnPrimary, btnGhost, cn } from "@/lib/utils";

interface Msg { id: string; role: "user" | "assistant"; content: string; streaming?: boolean; error?: boolean; crisis?: boolean; demo?: boolean }
interface SavedConv { id: string; title: string; supportStyle: string; updatedAt: string }

const STYLE_ICONS: Record<SupportStyle, typeof Lightbulb> = { suggestions: Lightbulb, listen: Ear, relax: Leaf, cheerful: Sparkles };
const STYLES: SupportStyle[] = ["suggestions", "listen", "relax", "cheerful"];
function uid() { return Math.random().toString(36).slice(2) + Date.now().toString(36); }

function ChatInner() {
  const store = useStore();
  const { t, lang, setLang, style, setStyle, category, user, guestId, saveHistory, setSaveHistory, voiceEnabled, autoPlay, voiceSpeed } = store;
  const router = useRouter();
  const params = useSearchParams();
  const initialId = params.get("id");
  const initialStyleRaw = params.get("style");
  const initialStyle: SupportStyle = STYLES.includes(initialStyleRaw as SupportStyle) ? (initialStyleRaw as SupportStyle) : style;

  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [convId, setConvId] = useState<string | null>(initialId);
  const [currentStyle, setCurrentStyle] = useState<SupportStyle>(initialStyle);
  const [streaming, setStreaming] = useState(false);
  const [setupError, setSetupError] = useState(false);
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [demoBanner, setDemoBanner] = useState(false);
  const [crisis, setCrisis] = useState(false);
  const [offline, setOffline] = useState(typeof navigator !== "undefined" ? !navigator.onLine : false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [styleSheetOpen, setStyleSheetOpen] = useState(false);
  const [savedConvs, setSavedConvs] = useState<SavedConv[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [endOpen, setEndOpen] = useState(false);
  const [endFeeling, setEndFeeling] = useState<string | null>(null);
  const [helpful, setHelpful] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [endSaved, setEndSaved] = useState(false);
  const [interim, setInterim] = useState("");
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [pausedId, setPausedId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const StyleIcon = STYLE_ICONS[currentStyle];

  const loadSaved = useCallback(async () => {
    const { json } = await apiFetch("/api/conversations", undefined, guestId);
    setSavedConvs(((json?.data?.conversations as SavedConv[]) ?? []).slice());
  }, [guestId]);

  // Initial load
  useEffect(() => {
    if (initialId) {
      apiFetch(`/api/conversations/${initialId}`, undefined, guestId).then(({ res, json }) => {
        if (!res.ok) return;
        const data = json?.data as { conversation?: { supportStyle?: string }; messages?: { id: string; role: string; content: string }[] } | undefined;
        const msgs = (data?.messages ?? []).map((m) => ({ id: m.id, role: m.role as Msg["role"], content: m.content }));
        setMessages(msgs);
        const sv = data?.conversation?.supportStyle;
        if (sv && STYLES.includes(sv as SupportStyle)) { setCurrentStyle(sv as SupportStyle); setStyle(sv as SupportStyle); }
      }).catch(() => {});
    } else {
      try {
        const raw = sessionStorage.getItem("ss_ephemeral_chat");
        if (raw) { const parsed = JSON.parse(raw); if (Array.isArray(parsed)) setMessages(parsed.filter((m: Msg) => !m.streaming && !m.error)); }
      } catch { /* noop */ }
    }
    void loadSaved();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialId]);

  useEffect(() => {
    const on = () => setOffline(false);
    const off = () => setOffline(true);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "auto", block: "end" });
  }, [messages, streaming]);

  useEffect(() => {
    if (!convId && !saveHistory) {
      try { sessionStorage.setItem("ss_ephemeral_chat", JSON.stringify(messages.filter((m) => !m.streaming && !m.error))); } catch { /* noop */ }
    }
  }, [messages, convId, saveHistory]);

  useEffect(() => () => { abortRef.current?.abort(); stopSpeaking(); }, []);

  const recognition = useSpeechRecognition(lang,
    (text) => { setInput((v) => (v ? `${v} ${text}` : text)); setInterim(""); },
    (text) => setInterim(text),
  );

  const historyForApi = useCallback((msgs: Msg[]) =>
    msgs.filter((m) => !m.streaming && !m.error && m.content.trim()).slice(-20).map((m) => ({ role: m.role, content: m.content })),
  [ ]);

  const send = useCallback(async (textRaw: string, opts?: { forceDemo?: boolean; retry?: boolean }) => {
    const text = textRaw.trim();
    if (!text || streaming) return;
    setSetupError(false); setCrisis(false); setDemoBanner(false);
    const userMsg: Msg = { id: uid(), role: "user", content: text };
    const baseMessages = opts?.retry ? messages.filter((m) => !m.error) : [...messages, userMsg];
    if (!opts?.retry) setMessages(baseMessages);
    else setMessages(baseMessages.filter((m) => m.id !== baseMessages[baseMessages.length - 1]?.id) /* placeholder removed below */);
    const asstId = uid();
    setMessages((prev) => [...(opts?.retry ? prev.filter((m) => !m.error && !(m.role === "assistant" && m.streaming)) : prev), { id: asstId, role: "assistant", content: "", streaming: true }]);
    setStreaming(true);
    setPendingText(text);
    const controller = new AbortController();
    abortRef.current = controller;
    let receivedMetaDemo = false;
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        credentials: "same-origin",
        signal: controller.signal,
        headers: { "Content-Type": "application/json", ...(guestId && !user ? { "x-guest-id": guestId } : {}) },
        body: JSON.stringify({
          message: text,
          conversationId: convId,
          supportStyle: currentStyle,
          language: lang,
          category,
          history: opts?.retry ? historyForApi(messages.filter((m) => m.role !== "assistant" || !m.error)) : historyForApi(messages),
          demo: !!opts?.forceDemo,
          saveHistory,
        }),
      });
      if (!res.ok) {
        let code = ""; let msg = t("common.error");
        try { const j = await res.json(); code = j.code || ""; msg = j.error || msg; } catch { /* noop */ }
        setMessages((prev) => prev.map((m) => m.id === asstId ? { ...m, streaming: false, error: true, content: msg } : m));
        if (code === "setup_required") setSetupError(true);
        return;
      }
      if (!res.body) throw new Error("no body");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let gotError = false;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";
        for (const ev of events) {
          const line = ev.trim();
          if (!line.startsWith("data:")) continue;
          let payload: { type?: string; text?: string; demo?: boolean; crisis?: boolean; conversationId?: string | null; message?: string };
          try { payload = JSON.parse(line.slice(5).trim()); } catch { continue; }
          if (payload.type === "meta") {
            receivedMetaDemo = !!payload.demo;
            if (payload.demo) setDemoBanner(true);
            if (payload.crisis) { setCrisis(true); }
            if (payload.conversationId) {
              setConvId(payload.conversationId);
              if (!user) {
                try {
                  const ids = JSON.parse(localStorage.getItem("ss_guest_saved_ids") || "[]");
                  if (!ids.includes(payload.conversationId)) localStorage.setItem("ss_guest_saved_ids", JSON.stringify([...ids, payload.conversationId]));
                } catch { /* noop */ }
              }
            }
          } else if (payload.type === "delta" && payload.text) {
            const chunk = payload.text;
            setMessages((prev) => prev.map((m) => m.id === asstId ? { ...m, content: m.content + chunk, demo: receivedMetaDemo } : m));
          } else if (payload.type === "error") {
            gotError = true;
            setMessages((prev) => prev.map((m) => m.id === asstId ? { ...m, streaming: false, error: true, content: payload.message || t("common.error") } : m));
          } else if (payload.type === "done") {
            setMessages((prev) => prev.map((m) => m.id === asstId ? { ...m, streaming: false } : m));
          }
        }
      }
      if (!gotError) {
        setMessages((prev) => prev.map((m) => m.id === asstId ? { ...m, streaming: false } : m));
        if (autoPlay && voiceEnabled) {
          setMessages((prev) => {
            const finalMsg = prev.find((m) => m.id === asstId);
            if (finalMsg?.content) {
              if (speak(finalMsg.content, lang, voiceSpeed, () => setSpeakingId(null))) setSpeakingId(asstId);
            }
            return prev;
          });
        }
        if (saveHistory) void loadSaved();
      }
    } catch (e) {
      const aborted = controller.signal.aborted;
      setMessages((prev) => prev.map((m) => m.id === asstId ? { ...m, streaming: false, error: true, content: aborted ? t("chat.stop") : (offline ? t("chat.offline") : t("common.error")) } : m));
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, streaming, convId, currentStyle, lang, category, saveHistory, guestId, user, autoPlay, voiceEnabled, voiceSpeed, offline]);

  function stopGeneration() { abortRef.current?.abort(); }
  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (recognition.listening) recognition.stop(false);
    const text = input;
    setInput(""); setInterim("");
    void send(text);
  }
  function retryLast() {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (lastUser) void send(lastUser.content, { retry: true });
  }
  function tryDemo() {
    if (pendingText) {
      setMessages((prev) => prev.filter((m) => !m.error));
      void send(pendingText, { forceDemo: true, retry: true });
    }
  }

  async function changeStyle(s: SupportStyle) {
    setCurrentStyle(s); setStyle(s); setStyleSheetOpen(false);
    if (convId && saveHistory) {
      await apiFetch(`/api/conversations/${convId}`, { method: "PATCH", body: JSON.stringify({ supportStyle: s }) }, guestId).catch(() => {});
    }
  }

  async function toggleSave(v: boolean) {
    await setSaveHistory(v);
    if (v && !convId && messages.some((m) => !m.error)) {
      // Persist the current ephemeral conversation with explicit consent.
      const { res, json } = await apiFetch("/api/conversations", { method: "POST", body: JSON.stringify({ supportStyle: currentStyle, language: lang, title: messages.find((m) => m.role === "user")?.content.slice(0, 60), saveHistory: true }) }, guestId);
      const newId = (json?.data?.conversation as { id?: string })?.id;
      if (res.ok && newId) {
        setConvId(newId);
        for (const m of messages.filter((x) => !x.error && x.content.trim())) {
          await apiFetch(`/api/conversations/${newId}/messages`, { method: "POST", body: JSON.stringify({ role: m.role, content: m.content, supportStyle: currentStyle, language: lang }) }, guestId).catch(() => {});
        }
        if (!user) {
          try {
            const ids = JSON.parse(localStorage.getItem("ss_guest_saved_ids") || "[]");
            if (!ids.includes(newId)) localStorage.setItem("ss_guest_saved_ids", JSON.stringify([...ids, newId]));
          } catch { /* noop */ }
        }
        try { sessionStorage.removeItem("ss_ephemeral_chat"); } catch { /* noop */ }
        void loadSaved();
      }
    }
  }

  async function newChat() {
    abortRef.current?.abort();
    setMessages([]); setConvId(null); setCrisis(false); setDemoBanner(false); setSetupError(false); setEndOpen(false);
    try { sessionStorage.removeItem("ss_ephemeral_chat"); } catch { /* noop */ }
    router.replace("/chat");
    setSidebarOpen(false);
    textareaRef.current?.focus();
  }

  async function renameConv(id: string) {
    if (!editTitle.trim()) return;
    await apiFetch(`/api/conversations/${id}`, { method: "PATCH", body: JSON.stringify({ title: editTitle.trim() }) }, guestId).catch(() => {});
    setEditingId(null); void loadSaved();
  }
  async function deleteConv(id: string) {
    await apiFetch(`/api/conversations/${id}`, { method: "DELETE" }, guestId).catch(() => {});
    if (convId === id) { setConvId(null); setMessages([]); }
    void loadSaved();
  }
  async function clearAll() {
    await apiFetch("/api/conversations", { method: "DELETE" }, guestId).catch(() => {});
    setSavedConvs([]); setConvId(null); setMessages([]);
    try { localStorage.removeItem("ss_guest_saved_ids"); sessionStorage.removeItem("ss_ephemeral_chat"); } catch { /* noop */ }
  }

  async function submitEnd(sendFeedback: boolean) {
    if (sendFeedback) {
      if (endFeeling) {
        await apiFetch("/api/checkins", { method: "POST", body: JSON.stringify({ conversationId: convId, stage: "end", feeling: endFeeling }) }, guestId).catch(() => {});
      }
      await apiFetch("/api/feedback", { method: "POST", body: JSON.stringify({ conversationId: convId, helpfulness: helpful, comment: comment || null }) }, guestId).catch(() => {});
      if (convId && saveHistory) {
        await apiFetch(`/api/conversations/${convId}`, { method: "PATCH", body: JSON.stringify({ ended: true }) }, guestId).catch(() => {});
      }
      setEndSaved(true);
    }
  }

  function toggleSpeak(m: Msg) {
    if (speakingId === m.id) {
      if (pausedId === m.id) { pauseSpeaking(false); setPausedId(null); }
      else { pauseSpeaking(true); setPausedId(m.id); }
      return;
    }
    if (speak(m.content, lang, voiceSpeed, () => { setSpeakingId(null); setPausedId(null); })) setSpeakingId(m.id);
  }

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-line flex items-center gap-2">
        <button type="button" onClick={newChat} className={`${btnPrimary} flex-1 !min-h-[44px] !px-4 text-sm`}><Plus size={17} aria-hidden /> {t("chat.newChat")}</button>
        <button type="button" onClick={() => setSidebarOpen(false)} className="md:hidden p-2.5 rounded-full hover:bg-surface2 min-h-[44px] min-w-[44px]" aria-label={t("common.close")}><X size={19} /></button>
      </div>
      <p className="px-4 pt-3 pb-1 text-xs font-bold tracking-wide uppercase text-muted">{t("chat.conversations")}</p>
      <div className="flex-1 overflow-y-auto px-2 pb-2">
        {savedConvs.length === 0 ? (
          <p className="px-2 py-3 text-sm text-muted">{t("chat.noConversations")}{saveHistory ? "" : ` ${t("chat.historyOff")}`}</p>
        ) : savedConvs.map((c) => (
          <div key={c.id} className={cn("group rounded-xl px-2 py-1.5 mb-0.5", convId === c.id ? "bg-accent-soft" : "hover:bg-surface2")}>
            {editingId === c.id ? (
              <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); void renameConv(c.id); }}>
                <input autoFocus value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="flex-1 min-w-0 rounded-lg border border-line bg-surface px-2 py-1.5 text-sm" aria-label={t("chat.rename")} />
                <button type="submit" className="p-2 rounded-full hover:bg-surface min-h-[40px] min-w-[40px]" aria-label={t("common.save")}><Check size={16} /></button>
              </form>
            ) : (
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => { setConvId(c.id); router.replace(`/chat?id=${c.id}`); setSidebarOpen(false);
                  apiFetch(`/api/conversations/${c.id}`, undefined, guestId).then(({ json }) => {
                    const data = json?.data as { messages?: { id: string; role: string; content: string }[]; conversation?: { supportStyle?: string } } | undefined;
                    setMessages((data?.messages ?? []).map((m) => ({ id: m.id, role: m.role as Msg["role"], content: m.content })));
                    const sv = data?.conversation?.supportStyle;
                    if (sv && STYLES.includes(sv as SupportStyle)) setCurrentStyle(sv as SupportStyle);
                  }).catch(() => {});
                }} className="flex-1 min-w-0 text-left px-2 py-2 min-h-[44px]">
                  <span className="block truncate text-sm font-semibold">{c.title || t("chat.conversations")}</span>
                  <span className="block truncate text-xs text-muted">{t(`styles.${c.supportStyle}`) || ""} · {new Date(c.updatedAt).toLocaleDateString()}</span>
                </button>
                <button type="button" onClick={() => { setEditingId(c.id); setEditTitle(c.title); }} className="p-2 rounded-full hover:bg-surface text-muted min-h-[40px] min-w-[40px]" aria-label={t("chat.rename")}><Pencil size={15} /></button>
                <button type="button" onClick={() => void deleteConv(c.id)} className="p-2 rounded-full hover:bg-surface text-muted hover:text-[#B14A3F] min-h-[40px] min-w-[40px]" aria-label={t("chat.delete")}><Trash2 size={15} /></button>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="p-3 border-t border-line space-y-2">
        <label className="flex items-center justify-between gap-3 text-sm font-semibold min-h-[44px]">
          <span>{t("settings.saveHistory")}</span>
          <button type="button" role="switch" aria-checked={saveHistory} aria-label={t("settings.saveHistory")} onClick={() => void toggleSave(!saveHistory)}
            className={cn("relative w-12 h-7 rounded-full transition shrink-0", saveHistory ? "bg-accent" : "bg-line")}>
            <span className={cn("absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-all", saveHistory ? "left-6" : "left-1")} />
          </button>
        </label>
        <p className="text-xs text-muted">{saveHistory ? t("settings.saveHistorySub") : t("chat.historyOff")}</p>
        {savedConvs.length > 0 && <button type="button" onClick={() => void clearAll()} className="text-xs font-bold text-[#B14A3F] hover:underline min-h-[36px]">{t("chat.clearAll")}</button>}
      </div>
    </div>
  );

  return (
    <div className="h-dvh flex flex-col bg-[var(--bg)]">
      {/* Header */}
      <header className="sticky top-0 z-40 backdrop-blur bg-[var(--bg)]/88 border-b border-line">
        <div className="px-3 sm:px-5 h-16 flex items-center gap-2 max-w-[1500px] mx-auto w-full">
          <button type="button" onClick={() => setSidebarOpen(true)} className="lg:hidden p-2.5 rounded-full hover:bg-surface2 min-h-[44px] min-w-[44px]" aria-label={t("chat.conversations")}><PanelLeft size={20} /></button>
          <Link href={user ? "/home" : "/"} className="flex items-center gap-2 min-h-[44px]" aria-label={t("nav.home")}>
            <BrandMark size={28} /><span className="font-serif-display hidden sm:block">{t("app.name")}</span>
          </Link>
          <button type="button" onClick={() => setStyleSheetOpen(true)} aria-haspopup="dialog"
            className="ml-1 inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 min-h-[44px] text-sm font-bold">
            <StyleIcon size={16} className="text-accent" aria-hidden /> <span className="hidden xs:inline sm:inline">{t(`styles.${currentStyle}`)}</span> <ChevronDown size={15} aria-hidden />
          </button>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <label className="sr-only" htmlFor="chat-lang">{t("welcome.language")}</label>
            <select id="chat-lang" value={lang} onChange={(e) => setLang(e.target.value as LanguageCode)} className="rounded-full border border-line bg-surface px-2.5 py-2 min-h-[44px] text-sm font-semibold max-w-[118px] sm:max-w-none">
              {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}
            </select>
            <Link href="/emergency" className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 min-h-[44px] text-sm font-semibold hover:border-accent" aria-label={t("nav.emergency")}>
              <LifeBuoy size={17} className="text-accent" aria-hidden /> <span className="hidden sm:inline">{t("nav.emergency")}</span>
            </Link>
            <Link href="/settings" className="p-2.5 rounded-full hover:bg-surface2 min-h-[44px] min-w-[44px] grid place-items-center" aria-label={t("nav.settings")}><SettingsIcon size={19} /></Link>
            <button type="button" onClick={() => { setEndOpen(true); setEndSaved(false); }} className="hidden sm:inline-flex items-center rounded-full border border-line bg-surface px-4 min-h-[44px] text-sm font-semibold hover:border-accent">{t("chat.endChat")}</button>
          </div>
        </div>
      </header>

      <div className="flex-1 flex min-h-0 max-w-[1500px] w-full mx-auto">
        {/* Desktop sidebar */}
        <aside className="hidden lg:flex w-72 shrink-0 border-r border-line bg-surface/60 flex-col" aria-label={t("chat.conversations")}>{sidebarContent}</aside>

        {/* Mobile sidebar drawer */}
        <AnimatePresence>
          {sidebarOpen && (
            <>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/35 lg:hidden" onClick={() => setSidebarOpen(false)} />
              <motion.aside initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} transition={{ type: "tween", duration: 0.2 }} className="fixed inset-y-0 left-0 z-50 w-80 max-w-[85vw] bg-surface shadow-lift lg:hidden" aria-label={t("chat.conversations")}>{sidebarContent}</motion.aside>
            </>
          )}
        </AnimatePresence>

        {/* Conversation */}
        <section className="flex-1 flex flex-col min-w-0 min-h-0" aria-label={t("nav.chat")}>
          {(demoBanner || setupError || offline || crisis) && (
            <div className="px-3 sm:px-6 pt-3 space-y-2 max-w-3xl w-full mx-auto">
              {offline && <p role="status" className="flex gap-2 items-start text-sm rounded-xl border border-line bg-surface px-4 py-3"><WifiOff size={17} className="mt-0.5 shrink-0 text-accent" aria-hidden />{t("chat.offline")}</p>}
              {demoBanner && !setupError && <p role="status" className="text-sm rounded-xl border border-warm/60 bg-surface px-4 py-3">{t("chat.demoBanner")}</p>}
              {setupError && (
                <div role="alert" className="text-sm rounded-xl border border-line bg-surface px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
                  <p className="flex-1">{t("chat.setupRequired")}</p>
                  <button type="button" onClick={tryDemo} className={`${btnPrimary} !min-h-[44px] !px-5 text-sm shrink-0`}>{t("chat.tryDemo")}</button>
                </div>
              )}
              {crisis && (
                <div className="space-y-2">
                  <p role="alert" className="text-sm font-semibold rounded-xl border border-[#B14A3F]/40 bg-[#B14A3F]/10 px-4 py-3">{t("chat.crisisNote")}</p>
                  <EmergencyCards compact />
                </div>
              )}
            </div>
          )}

          <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4" aria-live="polite" aria-label={t("nav.chat")}>
            <div className="max-w-3xl mx-auto space-y-4 pb-2">
              {messages.length === 0 && (
                <div className="text-center pt-14 px-4">
                  <span className="inline-grid place-items-center w-16 h-16 rounded-full bg-accent-soft text-accent"><StyleIcon size={28} aria-hidden /></span>
                  <p className="font-serif-display text-2xl mt-4">{t(`styles.${currentStyle}`)}</p>
                  <p className="text-muted mt-2 max-w-md mx-auto">{t("chat.emptyState")}</p>
                  <p className="text-xs text-muted mt-3">{t(`styles.${currentStyle}Desc`)}</p>
                </div>
              )}
              {messages.map((m) => (
                <motion.div key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}
                  className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                  <div className={cn("max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 shadow-soft",
                    m.role === "user" ? "bg-accent-soft rounded-br-md" : "bg-surface border border-line rounded-bl-md",
                    m.error && "border-[#B14A3F]/50")}>
                    <div className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">
                      {m.content || (m.streaming ? "…" : "")}
                      {m.streaming && <span className="inline-block w-2 h-4 ml-1 align-middle bg-accent ss-listening-dot rounded-sm" aria-hidden />}
                    </div>
                    {m.demo && <p className="mt-1.5 text-[11px] font-bold text-muted uppercase tracking-wide">Demo</p>}
                    {!m.streaming && m.content && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {m.role === "assistant" && voiceEnabled && ttsSupported() && (
                          <button type="button" onClick={() => toggleSpeak(m)} aria-label={speakingId === m.id ? (pausedId === m.id ? t("chat.listen") : t("chat.pauseAudio")) : t("chat.listen")}
                            className="inline-flex items-center gap-1 rounded-full px-2.5 min-h-[36px] text-xs font-semibold text-muted hover:text-ink hover:bg-surface2">
                            {speakingId === m.id && pausedId !== m.id ? <Pause size={14} /> : <Play size={14} />} {speakingId === m.id && pausedId !== m.id ? t("chat.pauseAudio") : t("chat.listen")}
                          </button>
                        )}
                        {speakingId === m.id && (
                          <button type="button" onClick={() => { stopSpeaking(); setSpeakingId(null); setPausedId(null); }} className="inline-flex items-center gap-1 rounded-full px-2.5 min-h-[36px] text-xs font-semibold text-muted hover:text-ink hover:bg-surface2">
                            <Square size={13} /> {t("chat.stopAudio")}
                          </button>
                        )}
                        <CopyButton text={m.content} t={t} />
                        {m.error && m.role === "assistant" && (
                          <button type="button" onClick={retryLast} className="inline-flex items-center gap-1 rounded-full px-2.5 min-h-[36px] text-xs font-bold text-accent hover:bg-surface2">
                            <RotateCcw size={14} /> {t("chat.retry")}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}
              <div ref={bottomRef} />
            </div>
          </div>

          {/* Composer */}
          <div className="border-t border-line bg-[var(--bg)]/95 backdrop-blur px-3 sm:px-6 pt-3 pb-safe">
            <div className="max-w-3xl mx-auto">
              {interim && <p className="text-xs text-muted mb-1.5 px-1" aria-live="polite">{t("chat.micEditHint")} “{interim}”</p>}
              {recognition.error && (
                <p role="alert" className="text-xs font-semibold text-[#B14A3F] mb-1.5 px-1">
                  {recognition.error === "denied" ? t("chat.micDenied") : recognition.error === "unsupported" ? t("chat.micUnsupported") : t("common.error")}
                </p>
              )}
              <form onSubmit={onSubmit} className="flex items-end gap-2">
                <div className="relative flex-1">
                  <label htmlFor="composer" className="sr-only">{t("chat.placeholder")}</label>
                  <textarea id="composer" ref={textareaRef} value={input} onChange={(e) => setInput(e.target.value)} rows={1}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (input.trim() && !streaming) { const v = input; setInput(""); void send(v); } } }}
                    placeholder={t("chat.placeholder")}
                    className="w-full resize-none rounded-2xl border border-line bg-surface px-4 py-3 pr-4 text-[16px] leading-relaxed max-h-36 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25" />
                </div>
                {voiceEnabled && (
                  recognition.supported ? (
                    <button type="button" onClick={() => recognition.listening ? recognition.stop(false) : recognition.start()}
                      aria-pressed={recognition.listening} aria-label={recognition.listening ? t("chat.micStop") : t("chat.micStart")}
                      className={cn("shrink-0 grid place-items-center w-[52px] h-[52px] rounded-full border transition", recognition.listening ? "bg-[#B14A3F] text-white border-[#B14A3F]" : "bg-surface border-line hover:border-accent")}>
                      {recognition.listening ? <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-white ss-listening-dot" /><MicOff size={20} /></span> : <Mic size={21} aria-hidden />}
                    </button>
                  ) : (
                    <span className="sr-only">{t("chat.micUnsupported")}</span>
                  )
                )}
                {streaming ? (
                  <button type="button" onClick={stopGeneration} aria-label={t("chat.stop")} className="shrink-0 grid place-items-center w-[52px] h-[52px] rounded-full bg-[#B14A3F] text-white">
                    <Square size={20} aria-hidden />
                  </button>
                ) : (
                  <button type="submit" disabled={!input.trim()} aria-label={t("chat.send")} className="shrink-0 grid place-items-center w-[52px] h-[52px] rounded-full bg-accent text-white dark:text-[#111714] disabled:opacity-40">
                    <Send size={21} aria-hidden />
                  </button>
                )}
              </form>
              <div className="flex items-center justify-between gap-2 py-2 px-1">
                <p className="text-[11px] text-muted truncate">{saveHistory ? t("settings.saveHistorySub") : t("chat.historyOff")}</p>
                <button type="button" onClick={() => { setEndOpen(true); setEndSaved(false); }} className="sm:hidden text-xs font-bold text-accent min-h-[36px] shrink-0">{t("chat.endChat")}</button>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Support-style sheet */}
      <AnimatePresence>
        {styleSheetOpen && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/35" onClick={() => setStyleSheetOpen(false)} />
            <motion.div role="dialog" aria-modal="true" aria-label={t("chat.styleLabel")}
              initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ duration: 0.2 }}
              className="fixed inset-x-0 bottom-0 z-50 sm:inset-x-auto sm:right-6 sm:bottom-24 sm:w-[380px] bg-surface rounded-t-3xl sm:rounded-3xl border border-line shadow-lift p-5 pb-safe">
              <div className="flex items-center justify-between">
                <h2 className="font-serif-display text-xl">{t("chat.styleLabel")}</h2>
                <button type="button" onClick={() => setStyleSheetOpen(false)} className="p-2.5 rounded-full hover:bg-surface2 min-h-[44px] min-w-[44px]" aria-label={t("common.close")}><X size={19} /></button>
              </div>
              <div className="mt-3 space-y-2" role="radiogroup" aria-label={t("chat.styleLabel")}>
                {STYLES.map((s) => {
                  const Icon = STYLE_ICONS[s];
                  return (
                    <button key={s} type="button" role="radio" aria-checked={currentStyle === s} onClick={() => void changeStyle(s)}
                      className={cn("w-full flex items-center gap-3 rounded-2xl border px-4 py-3.5 text-left min-h-[64px]", currentStyle === s ? "border-accent bg-accent-soft/60" : "border-line hover:border-accent")}>
                      <span className="grid place-items-center w-10 h-10 rounded-full bg-accent-soft text-accent shrink-0"><Icon size={18} aria-hidden /></span>
                      <span className="flex-1 min-w-0"><span className="font-bold block">{t(`styles.${s}`)}</span><span className="text-sm text-muted block">{t(`styles.${s}Desc`)}</span></span>
                      {currentStyle === s && <Check size={18} className="text-accent shrink-0" aria-hidden />}
                    </button>
                  );
                })}
              </div>
              <label className="mt-4 flex items-center justify-between gap-3 text-sm font-semibold min-h-[44px] border-t border-line pt-4">
                <span>{t("settings.saveHistory")}</span>
                <button type="button" role="switch" aria-checked={saveHistory} aria-label={t("settings.saveHistory")} onClick={() => void toggleSave(!saveHistory)}
                  className={cn("relative w-12 h-7 rounded-full transition shrink-0", saveHistory ? "bg-accent" : "bg-line")}>
                  <span className={cn("absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-all", saveHistory ? "left-6" : "left-1")} />
                </button>
              </label>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* End-of-chat check-in */}
      <AnimatePresence>
        {endOpen && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/40" onClick={() => setEndOpen(false)} />
            <motion.div role="dialog" aria-modal="true" aria-label={t("checkin.title")}
              initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}
              className="fixed inset-x-0 bottom-0 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:w-[520px] max-h-[92dvh] overflow-y-auto bg-surface rounded-t-3xl sm:rounded-3xl border border-line shadow-lift p-5 sm:p-6 pb-safe">
              {!endSaved ? (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-serif-display text-2xl">{t("checkin.title")}</h2>
                    <button type="button" onClick={() => setEndOpen(false)} className="p-2.5 rounded-full hover:bg-surface2 min-h-[44px] min-w-[44px] shrink-0" aria-label={t("common.close")}><X size={19} /></button>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2" role="radiogroup" aria-label={t("checkin.title")}>
                    {CHECKIN_KEYS.map((k) => (
                      <button key={k} type="button" role="radio" aria-checked={endFeeling === k} onClick={() => setEndFeeling(k)}
                        className={cn("rounded-full border px-4 min-h-[44px] text-sm font-semibold", endFeeling === k ? "bg-accent text-white dark:text-[#111714] border-accent" : "border-line hover:border-accent")}>
                        {t(`feelings.${k}`)}
                      </button>
                    ))}
                  </div>
                  {(endFeeling === "much_worse" || endFeeling === "a_little_worse") && (
                    <div className="mt-4"><p className="text-sm text-muted mb-2">{t("emergency.notAlone")}</p><EmergencyCards compact /></div>
                  )}
                  <p className="mt-5 font-semibold text-sm">{t("checkin.helpfulQ")}</p>
                  <div className="mt-2 flex gap-2" role="radiogroup" aria-label={t("checkin.helpfulQ")}>
                    {[["yes", t("checkin.yes")], ["no", t("checkin.no")]].map(([v, label]) => (
                      <button key={v} type="button" role="radio" aria-checked={helpful === v} onClick={() => setHelpful(v)}
                        className={cn("rounded-full border px-5 min-h-[44px] text-sm font-semibold", helpful === v ? "bg-accent text-white dark:text-[#111714] border-accent" : "border-line hover:border-accent")}>{label}</button>
                    ))}
                  </div>
                  <label htmlFor="end-comment" className="block mt-5 text-sm font-semibold">{t("checkin.commentLabel")}</label>
                  <textarea id="end-comment" value={comment} onChange={(e) => setComment(e.target.value)} rows={3} placeholder={t("checkin.commentPlaceholder")}
                    className="mt-1.5 w-full rounded-xl border border-line bg-surface px-4 py-3 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25" />
                  <div className="mt-5 flex flex-wrap gap-2">
                    <button type="button" onClick={() => void submitEnd(true)} className={`${btnPrimary} flex-1`}>{t("checkin.save")}</button>
                    <button type="button" onClick={() => { setEndOpen(false); router.push("/home"); }} className={btnGhost}>{t("checkin.skip")}</button>
                  </div>
                </>
              ) : (
                <>
                  <h2 className="font-serif-display text-2xl">{t("checkin.thanks")}</h2>
                  <div className="mt-5 flex flex-col gap-2">
                    <button type="button" onClick={() => router.push("/home")} className={`${btnPrimary} w-full`}>{t("checkin.returnHome")}</button>
                    <button type="button" onClick={() => setEndOpen(false)} className={`${btnGhost} w-full`}>{t("checkin.continueTalking")}</button>
                    <Link href="/emergency" className={`${btnGhost} w-full`}>{t("checkin.moreSupport")}</Link>
                  </div>
                </>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

function CopyButton({ text, t }: { text: string; t: (p: string) => string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" aria-label={t("chat.copy")} onClick={async () => {
      try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* clipboard unavailable */ }
    }} className="inline-flex items-center gap-1 rounded-full px-2.5 min-h-[36px] text-xs font-semibold text-muted hover:text-ink hover:bg-surface2">
      {copied ? <Check size={14} className="text-accent" /> : <Copy size={14} />} {copied ? t("chat.copied") : t("chat.copy")}
    </button>
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={<main className="min-h-dvh grid place-items-center text-muted">…</main>}>
      <ChatInner />
    </Suspense>
  );
}
