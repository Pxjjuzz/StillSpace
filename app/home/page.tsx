"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Lightbulb, Ear, Leaf, Sparkles, ArrowRight, MessageCircle, ShieldCheck, ArrowLeftRight } from "lucide-react";
import { useStore, apiFetch } from "@/lib/store";
import { PageShell } from "@/components/Nav";
import { EmergencyCards } from "@/components/Emergency";
import { FeelingChips } from "@/components/Wellness";
import type { SupportStyle } from "@/lib/core";
import { btnPrimary, btnGhost, cardCls, cn } from "@/lib/utils";
import { DesktopNav, TopBar } from "@/components/Nav";
import { BottomNav } from "@/components/Nav";

const STYLE_META: { key: SupportStyle; Icon: typeof Lightbulb }[] = [
  { key: "suggestions", Icon: Lightbulb },
  { key: "listen", Icon: Ear },
  { key: "relax", Icon: Leaf },
  { key: "cheerful", Icon: Sparkles },
];

interface SavedConv { id: string; title: string; supportStyle: string; updatedAt: string }

function greetingKey(): string {
  const h = new Date().getHours();
  if (h < 12) return "home.greetingMorning";
  if (h < 17) return "home.greetingAfternoon";
  return "home.greetingEvening";
}

export default function HomePage() {
  const { t, user, profile, style, setStyle, guestId, lang } = useStore();
  const router = useRouter();
  const [feeling, setFeeling] = useState<string | null>(null);
  const [checkinSaved, setCheckinSaved] = useState(false);
  const [conversations, setConversations] = useState<SavedConv[]>([]);
  const [transferIds, setTransferIds] = useState<string[]>([]);
  const [transferDone, setTransferDone] = useState(false);
  const name = profile?.displayName?.split(" ")[0] || "";

  useEffect(() => {
    apiFetch("/api/conversations", undefined, guestId)
      .then(({ json }) => {
        const rows = (json?.data?.conversations as SavedConv[]) ?? [];
        setConversations(rows.slice(0, 3));
      })
      .catch(() => {});
    try {
      const ids = JSON.parse(localStorage.getItem("ss_guest_saved_ids") || "[]");
      if (Array.isArray(ids) && ids.length) setTransferIds(ids);
    } catch { /* noop */ }
  }, [guestId, user]);

  async function pickFeeling(v: string) {
    setFeeling(v);
    const { res } = await apiFetch("/api/checkins", { method: "POST", body: JSON.stringify({ stage: "start", feeling: v }) }, guestId);
    if (res.ok) setCheckinSaved(true);
  }

  async function transferGuest() {
    const { res } = await apiFetch("/api/guest-transfer", { method: "POST", body: JSON.stringify({ guestId, conversationIds: transferIds, explicitConsent: true }) }, guestId);
    if (res.ok) {
      setTransferDone(true);
      try { localStorage.removeItem("ss_guest_saved_ids"); } catch { /* noop */ }
      const { json } = await apiFetch("/api/conversations", undefined, guestId);
      setConversations(((json?.data?.conversations as SavedConv[]) ?? []).slice(0, 3));
    }
  }

  function startWith(s: SupportStyle) {
    setStyle(s);
    router.push(`/chat?style=${s}`);
  }

  return (
    <div className="min-h-dvh flex flex-col">
      <TopBar />
      <div className="hidden md:block"><div className="max-w-6xl mx-auto px-6"><DesktopNav /></div></div>
      <main id="main" className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-28 md:pb-12">
        <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          <h1 className="font-serif-display text-3xl sm:text-4xl leading-tight">
            {name ? `${t(greetingKey())}, ${name}.` : `${t(greetingKey())}.`} {name ? "" : `${t("home.greetingNoName")}`}
          </h1>
          {name && <p className="text-muted mt-1">{t("home.greetingNoName")}</p>}

          <div className={`${cardCls} p-5 mt-6`}>
            <FeelingChips value={feeling} onChange={pickFeeling} labelKey="home.feelingQ" />
            {checkinSaved && <p className="text-xs text-accent font-semibold mt-3" role="status">✓</p>}
          </div>

          <div className="mt-6 flex flex-col sm:flex-row gap-3">
            <button type="button" onClick={() => startWith(style)} className={`${btnPrimary} flex-1 sm:flex-none sm:px-8`}>
              <MessageCircle size={19} aria-hidden /> {t("home.startWithStyle", { style: t(`styles.${style}`) })}
            </button>
            {conversations[0] && (
              <Link href={`/chat?id=${conversations[0].id}`} className={`${btnGhost} flex-1 sm:flex-none sm:px-6`}>
                <ArrowRight size={17} aria-hidden /> {t("home.continueChat")}
              </Link>
            )}
          </div>

          {conversations.length > 0 && (
            <p className="mt-3 text-xs text-muted flex items-center gap-1.5"><ShieldCheck size={14} aria-hidden /> {t("home.savedNote")}</p>
          )}
        </motion.section>

        {user && transferIds.length > 0 && !transferDone && (
          <section className={`${cardCls} p-4 mt-5 flex flex-col sm:flex-row sm:items-center gap-3 border-accent/40`} aria-label="Guest conversations">
            <span className="grid place-items-center w-10 h-10 rounded-full bg-accent-soft text-accent shrink-0"><ArrowLeftRight size={18} aria-hidden /></span>
            <p className="flex-1 text-sm">{transferIds.length} — <span className="text-muted">{t("settings.guestSettingsNote")}</span></p>
            <button type="button" onClick={transferGuest} className={btnPrimary}>{t("common.save")}</button>
          </section>
        )}

        <section className="mt-10" aria-labelledby="styles-title">
          <h2 id="styles-title" className="font-serif-display text-2xl">{t("home.stylesTitle")}</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
            {STYLE_META.map(({ key, Icon }, i) => (
              <motion.button key={key} type="button" onClick={() => startWith(key)}
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i, duration: 0.3 }}
                className={cn(`${cardCls} p-5 text-left hover:border-accent hover:shadow-lift transition min-h-[132px]`, style === key && "ring-2 ring-accent/30 border-accent")}>
                <span className="grid place-items-center w-11 h-11 rounded-full bg-accent-soft text-accent"><Icon size={20} aria-hidden /></span>
                <span className="block font-bold mt-3">{t(`styles.${key}`)}</span>
                <span className="block text-sm text-muted mt-1">{t(`styles.${key}Desc`)}</span>
              </motion.button>
            ))}
          </div>
        </section>

        <section className="grid lg:grid-cols-2 gap-6 mt-10 items-start">
          <div className={`${cardCls} p-5 sm:p-6`}>
            <span className="grid place-items-center w-11 h-11 rounded-full bg-accent-soft text-accent"><Leaf size={20} aria-hidden /></span>
            <h2 className="font-serif-display text-2xl mt-3">{t("home.relaxTitle")}</h2>
            <p className="text-muted text-sm mt-1">{t("home.relaxSub")}</p>
            <Link href="/relax" className={`${btnPrimary} mt-4`}>{t("home.openRelax")}</Link>
          </div>
          <div>
            <h2 className="sr-only">{t("nav.emergency")}</h2>
            <EmergencyCards compact />
          </div>
        </section>

        <footer className="mt-12 text-center">
          <p className="text-xs text-muted max-w-xl mx-auto leading-relaxed">{t("footer.disclaimer")}</p>
        </footer>
      </main>
      <BottomNav />
    </div>
  );
}
