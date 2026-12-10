"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { LogOut, Download, Trash2, ShieldCheck, LifeBuoy, Info, X, UserRound } from "lucide-react";
import { useStore, apiFetch } from "@/lib/store";
import { LANGUAGES, CATEGORIES, SUPPORT_STYLES, type LanguageCode, type Category, type SupportStyle, type ThemePref } from "@/lib/core";
import { PageShell } from "@/components/Nav";
import { EmergencyCards } from "@/components/Emergency";
import { btnPrimary, btnGhost, inputCls, labelCls, cn } from "@/lib/utils";

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={cn("relative w-12 h-7 rounded-full transition shrink-0", checked ? "bg-accent" : "bg-line")}>
      <span className={cn("absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-all", checked ? "left-6" : "left-1")} />
    </button>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5 shadow-soft" aria-label={title}>
      <h2 className="font-serif-display text-xl mb-4">{title}</h2>
      {children}
    </section>
  );
}
function Row({ label, sub, children }: { label: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 border-b border-line last:border-0 last:pb-0">
      <div className="min-w-0"><p className="font-semibold text-sm">{label}</p>{sub && <p className="text-xs text-muted mt-0.5">{sub}</p>}</div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
const selectCls = "rounded-xl border border-line bg-surface px-3 py-2.5 min-h-[48px] font-semibold text-sm max-w-[200px]";

export default function SettingsPage() {
  const s = useStore();
  const { t, user, profile, guestId } = s;
  const router = useRouter();
  const [name, setName] = useState("");
  const [savedMsg, setSavedMsg] = useState(false);
  const [cloudConsent, setCloudConsent] = useState(false);
  const [feedbackConsent, setFeedbackConsent] = useState(false);
  const [modal, setModal] = useState<null | "data" | "deleteConvs" | "deleteAccount" | "emergency" | "ai" | "privacy" | "about">(null);
  const [storedInfo, setStoredInfo] = useState<string>("");

  useEffect(() => {
    const dn = profile?.displayName || (() => { try { return localStorage.getItem("ss_display_name") || ""; } catch { return ""; } })();
    setName(dn);
  }, [profile?.displayName]);

  useEffect(() => {
    apiFetch("/api/consent", undefined, guestId).then(({ json }) => {
      const rows = (json?.data?.consents as { consentType: string; revokedAt: string | null }[]) ?? [];
      const active = (type: string) => rows.some((r) => r.consentType === type && !r.revokedAt);
      setCloudConsent(active("cloud_storage"));
      setFeedbackConsent(active("feedback"));
    }).catch(() => {});
  }, [guestId]);

  async function saveName() {
    if (!name.trim()) return;
    if (user) {
      await apiFetch("/api/profile", { method: "PATCH", body: JSON.stringify({ displayName: name.trim() }) }, guestId);
      await s.refreshSession();
    } else {
      try { localStorage.setItem("ss_display_name", name.trim()); } catch { /* noop */ }
    }
    setSavedMsg(true); setTimeout(() => setSavedMsg(false), 2000);
  }

  async function setConsent(type: "cloud_storage" | "feedback", v: boolean) {
    if (type === "cloud_storage") setCloudConsent(v); else setFeedbackConsent(v);
    await apiFetch("/api/consent", { method: "POST", body: JSON.stringify({ consentType: type, granted: v }) }, guestId).catch(() => {});
  }

  async function exportData() {
    if (user) {
      const res = await fetch("/api/data/export", { credentials: "same-origin" });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = "stillspace-my-data.json"; a.click();
      URL.revokeObjectURL(url);
    } else {
      const { json } = await apiFetch("/api/conversations", undefined, guestId);
      const payload = {
        exported_at: new Date().toISOString(), guest: true,
        preferences: { language: s.lang, category: s.category, style: s.style, saveHistory: s.saveHistory, voiceEnabled: s.voiceEnabled, autoPlay: s.autoPlay, voiceSpeed: s.voiceSpeed, theme: s.theme },
        conversations: json?.data?.conversations ?? [],
        note: "Guest data lives on this device. Messages are included only if you enabled saving (rows fetched above).",
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = "stillspace-guest-data.json"; a.click();
      URL.revokeObjectURL(url);
    }
    setSavedMsg(true); setTimeout(() => setSavedMsg(false), 2500);
  }

  async function viewStored() {
    if (user) {
      const res = await fetch("/api/data/export", { credentials: "same-origin" });
      if (res.ok) {
        const data = await res.json() as { conversations?: unknown[]; checkins?: unknown[]; feedback?: unknown[] };
        setStoredInfo(`Account: ${user.email}\nSaved conversations: ${(data.conversations ?? []).length}\nCheck-ins: ${(data.checkins ?? []).length}\nFeedback records: ${(data.feedback ?? []).length}\n\nMessages exist only where you enabled conversation saving. Camera/mic audio is never stored by StillSpace. Inferred mental-health classifications are never stored.`);
      }
    } else {
      const { json } = await apiFetch("/api/conversations", undefined, guestId);
      const n = ((json?.data?.conversations as unknown[]) ?? []).length;
      setStoredInfo(`Guest mode on this device.\nSaved (opt-in) conversations: ${n}\nPreferences are stored locally in your browser.\nIf saving is off, conversations are kept only for this browser session and are not sent anywhere for storage.`);
    }
    setModal("data");
  }

  async function deleteAllConvs() {
    await apiFetch("/api/conversations", { method: "DELETE" }, guestId).catch(() => {});
    try { localStorage.removeItem("ss_guest_saved_ids"); sessionStorage.removeItem("ss_ephemeral_chat"); } catch { /* noop */ }
    setModal(null);
  }

  async function deleteAccount() {
    const { res } = await apiFetch("/api/account/delete", { method: "POST", body: JSON.stringify({}) }, guestId);
    if (res.ok) {
      try { localStorage.clear(); sessionStorage.clear(); } catch { /* noop */ }
      setModal(null);
      router.push("/");
    }
  }

  return (
    <PageShell narrow>
      <h1 className="font-serif-display text-3xl">{t("settings.title")}</h1>
      {savedMsg && <p role="status" className="mt-3 text-sm font-semibold text-accent">{t("settings.saved") || t("settings.exported")}</p>}
      {!user && (
        <div className="mt-4 rounded-2xl border border-accent/40 bg-accent-soft/50 p-4 flex flex-col sm:flex-row gap-3 sm:items-center">
          <span className="grid place-items-center w-10 h-10 rounded-full bg-accent-soft text-accent shrink-0"><UserRound size={18} aria-hidden /></span>
          <p className="flex-1 text-sm">{t("settings.guestSettingsNote")}</p>
          <Link href="/auth?mode=register" className={`${btnPrimary} !min-h-[44px]`}>{t("auth.switchToRegister")}</Link>
        </div>
      )}

      <div className="space-y-4 mt-6">
        <Section title={t("settings.personal")}>
          <div className="flex flex-col sm:flex-row gap-2 sm:items-end">
            <div className="flex-1">
              <label htmlFor="set-name" className={labelCls}>{t("settings.displayName")}</label>
              <input id="set-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <button type="button" onClick={saveName} className={`${btnPrimary} !min-h-[48px]`}>{t("common.save")}</button>
          </div>
          <div className="mt-2">
            <Row label={t("settings.category")}>
              <select aria-label={t("settings.category")} className={selectCls} value={s.category} onChange={(e) => s.setCategory(e.target.value as Category)}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{t(`onboarding.${c}`)}</option>)}
              </select>
            </Row>
            <Row label={t("settings.language")}>
              <select aria-label={t("settings.language")} className={selectCls} value={s.lang} onChange={(e) => s.setLang(e.target.value as LanguageCode)}>
                {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}
              </select>
            </Row>
          </div>
        </Section>

        <Section title={t("settings.conversation")}>
          <Row label={t("settings.defaultStyle")}>
            <select aria-label={t("settings.defaultStyle")} className={selectCls} value={s.style} onChange={(e) => s.setStyle(e.target.value as SupportStyle)}>
              {SUPPORT_STYLES.map((v) => <option key={v} value={v}>{t(`styles.${v}`)}</option>)}
            </select>
          </Row>
          <Row label={t("settings.saveHistory")} sub={t("settings.saveHistorySub")}>
            <Switch checked={s.saveHistory} label={t("settings.saveHistory")} onChange={(v) => void s.setSaveHistory(v)} />
          </Row>
        </Section>

        <Section title={t("settings.voice")}>
          <Row label={t("settings.voiceEnabled")}><Switch checked={s.voiceEnabled} label={t("settings.voiceEnabled")} onChange={s.setVoiceEnabled} /></Row>
          <Row label={t("settings.autoPlay")} sub={t("settings.autoPlaySub")}><Switch checked={s.autoPlay} label={t("settings.autoPlay")} onChange={s.setAutoPlay} /></Row>
          <Row label={`${t("settings.voiceSpeed")}: ${s.voiceSpeed}×`}>
            <input type="range" min={0.5} max={2} step={0.25} value={s.voiceSpeed} onChange={(e) => s.setVoiceSpeed(parseFloat(e.target.value))} aria-label={t("settings.voiceSpeed")} className="w-40 accent-[#53796A]" />
          </Row>
          <p className="text-xs text-muted mt-3 leading-relaxed">
            Speech recognition in your browser may be processed by your browser vendor's service. StillSpace does not store raw audio. Voice support varies by language and browser — text always works.
          </p>
        </Section>

        <Section title={t("settings.appearance")}>
          <Row label={t("settings.theme")}>
            <div className="flex gap-1.5" role="radiogroup" aria-label={t("settings.theme")}>
              {(["light", "dark", "system"] as ThemePref[]).map((th) => (
                <button key={th} type="button" role="radio" aria-checked={s.theme === th} onClick={() => s.setTheme(th)}
                  className={cn("rounded-full border px-3.5 min-h-[44px] text-sm font-semibold", s.theme === th ? "bg-accent text-white dark:text-[#111714] border-accent" : "border-line hover:border-accent")}>{t(`settings.${th}`)}</button>
              ))}
            </div>
          </Row>
          <Row label={t("settings.reducedMotion")} sub={t("settings.reducedMotionSub")}><Switch checked={s.reducedMotion} label={t("settings.reducedMotion")} onChange={s.setReducedMotion} /></Row>
        </Section>

        <Section title={t("settings.privacy")}>
          <div className="space-y-1">
            <button type="button" onClick={() => void viewStored()} className="w-full flex items-center gap-2.5 rounded-xl px-3 min-h-[48px] text-left font-semibold hover:bg-surface2"><ShieldCheck size={18} className="text-accent" aria-hidden /> {t("settings.viewData")}</button>
            <button type="button" onClick={() => void exportData()} className="w-full flex items-center gap-2.5 rounded-xl px-3 min-h-[48px] text-left font-semibold hover:bg-surface2"><Download size={18} className="text-accent" aria-hidden /> {t("settings.export")}</button>
            <Row label="Cloud storage consent — Supabase mode only" sub="Off in local mode; local data is never uploaded silently."><Switch checked={cloudConsent} label="Cloud storage consent" onChange={(v) => void setConsent("cloud_storage", v)} /></Row>
            <Row label="Optional feedback consent" sub={t("checkin.helpfulQ")}><Switch checked={feedbackConsent} label="Feedback consent" onChange={(v) => void setConsent("feedback", v)} /></Row>
            <button type="button" onClick={() => setModal("deleteConvs")} className="w-full flex items-center gap-2.5 rounded-xl px-3 min-h-[48px] text-left font-semibold text-[#B14A3F] hover:bg-[#B14A3F]/5"><Trash2 size={18} aria-hidden /> {t("settings.clearConversations")}</button>
            {user && <button type="button" onClick={() => setModal("deleteAccount")} className="w-full flex items-center gap-2.5 rounded-xl px-3 min-h-[48px] text-left font-semibold text-[#B14A3F] hover:bg-[#B14A3F]/5"><Trash2 size={18} aria-hidden /> {t("settings.deleteAccount")}</button>}
          </div>
        </Section>

        <Section title={t("settings.help")}>
          <div className="space-y-1">
            <button type="button" onClick={() => setModal("emergency")} className="w-full flex items-center gap-2.5 rounded-xl px-3 min-h-[48px] text-left font-semibold hover:bg-surface2"><LifeBuoy size={18} className="text-accent" aria-hidden /> {t("settings.emergencyContacts")}</button>
            <button type="button" onClick={() => setModal("ai")} className="w-full flex items-center gap-2.5 rounded-xl px-3 min-h-[48px] text-left font-semibold hover:bg-surface2"><Info size={18} className="text-accent" aria-hidden /> {t("settings.aiLimits")}</button>
            <button type="button" onClick={() => setModal("privacy")} className="w-full flex items-center gap-2.5 rounded-xl px-3 min-h-[48px] text-left font-semibold hover:bg-surface2"><ShieldCheck size={18} className="text-accent" aria-hidden /> {t("settings.privacyInfo")}</button>
            <button type="button" onClick={() => setModal("about")} className="w-full flex items-center gap-2.5 rounded-xl px-3 min-h-[48px] text-left font-semibold hover:bg-surface2"><Info size={18} className="text-accent" aria-hidden /> {t("settings.about")}</button>
          </div>
        </Section>

        {user ? (
          <button type="button" onClick={async () => { await s.logout(); router.push("/"); }} className={`${btnGhost} w-full`}>
            <LogOut size={17} aria-hidden /> {t("nav.logout")} ({user.email})
          </button>
        ) : (
          <p className="text-xs text-muted text-center leading-relaxed">{t("footer.disclaimer")}</p>
        )}
      </div>

      <AnimatePresence>
        {modal && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/40" onClick={() => setModal(null)} />
            <motion.div role="dialog" aria-modal="true" aria-label={t("settings.title")}
              initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }}
              className="fixed inset-x-0 bottom-0 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:top-24 sm:bottom-auto sm:w-[560px] max-h-[88dvh] overflow-y-auto bg-surface rounded-t-3xl sm:rounded-3xl border border-line shadow-lift p-5 sm:p-6 pb-safe">
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-serif-display text-2xl">
                  {modal === "data" && t("settings.viewData")}
                  {modal === "deleteConvs" && t("settings.clearConversations")}
                  {modal === "deleteAccount" && t("settings.deleteAccount")}
                  {modal === "emergency" && t("settings.emergencyContacts")}
                  {modal === "ai" && t("settings.aiLimits")}
                  {modal === "privacy" && t("settings.privacyInfo")}
                  {modal === "about" && t("settings.about")}
                </h2>
                <button type="button" onClick={() => setModal(null)} className="p-2.5 rounded-full hover:bg-surface2 min-h-[44px] min-w-[44px] shrink-0" aria-label={t("common.close")}><X size={19} /></button>
              </div>

              {modal === "data" && <pre className="mt-4 whitespace-pre-wrap text-sm leading-relaxed bg-surface2 rounded-2xl p-4">{storedInfo}</pre>}
              {modal === "deleteConvs" && (
                <>
                  <p className="mt-3 text-sm text-muted">{t("settings.confirmDelete")}</p>
                  <div className="mt-5 flex gap-2">
                    <button type="button" onClick={() => void deleteAllConvs()} className="flex-1 inline-flex justify-center items-center rounded-full bg-[#B14A3F] text-white px-5 min-h-[48px] font-bold">{t("settings.confirm")}</button>
                    <button type="button" onClick={() => setModal(null)} className={btnGhost}>{t("settings.cancel")}</button>
                  </div>
                </>
              )}
              {modal === "deleteAccount" && (
                <>
                  <p className="mt-3 text-sm text-muted">{t("settings.deleteAccountWarn")}</p>
                  <div className="mt-5 flex gap-2">
                    <button type="button" onClick={() => void deleteAccount()} className="flex-1 inline-flex justify-center items-center rounded-full bg-[#B14A3F] text-white px-5 min-h-[48px] font-bold">{t("settings.confirm")}</button>
                    <button type="button" onClick={() => setModal(null)} className={btnGhost}>{t("settings.cancel")}</button>
                  </div>
                </>
              )}
              {modal === "emergency" && <div className="mt-4"><EmergencyCards /></div>}
              {modal === "ai" && (
                <div className="mt-3 space-y-3 text-sm leading-relaxed text-muted">
                  <p>{t("footer.disclaimer")}</p>
                  <p>The assistant can make mistakes, misunderstand context, and should never be treated as a clinician. It does not diagnose conditions or prescribe medication. If you are in immediate danger, contact emergency services on 112 (India) or go to the nearest emergency department.</p>
                  <p>When a cloud AI provider (Gemini/OpenAI) is configured, the messages you send in a conversation may be transmitted to that provider to generate a response. With a local Ollama model, processing stays on your machine. See aisetup.txt and PRIVACY.md in the project.</p>
                </div>
              )}
              {modal === "privacy" && (
                <div className="mt-3 space-y-3 text-sm leading-relaxed text-muted">
                  <p>Conversation saving is off by default. When off, conversations stay in this browser session (guests) and are not stored on the server. When on, they are stored privately under your account in the local SQLite database (or Supabase if that mode is enabled by the operator — never both automatically).</p>
                  <p>StillSpace has no advertising trackers and no unnecessary analytics. Passwords are hashed, sessions use secure HttpOnly cookies, and you can export or delete your data at any time above.</p>
                  <p>Standard SQLite does not provide encryption at rest; protect the data folder with your operating system's facilities. StillSpace makes no claim of HIPAA, GDPR, or DPDP certification. Full details: PRIVACY.md.</p>
                </div>
              )}
              {modal === "about" && (
                <div className="mt-3 space-y-3 text-sm leading-relaxed text-muted">
                  <p className="font-serif-display text-lg text-ink">{t("app.name")} — {t("app.tagline")}</p>
                  <p>A calm space for students, working professionals, and anyone carrying everyday stress. Four ways to be supported: suggestions, just listening, help to relax, and a cheerful friend.</p>
                  <p>{t("footer.disclaimer")}</p>
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </PageShell>
  );
}
