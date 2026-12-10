"use client";
import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight, UserRound } from "lucide-react";
import { useStore } from "@/lib/store";
import { LANGUAGES, type LanguageCode } from "@/lib/core";
import { BrandMark } from "@/components/Nav";
import { EmergencyLink } from "@/components/Emergency";
import { btnPrimary, btnGhost } from "@/lib/utils";

export default function WelcomePage() {
  const { t, lang, setLang, user, loadingSession } = useStore();
  const router = useRouter();

  useEffect(() => {
    if (!loadingSession && user) router.replace("/home");
  }, [loadingSession, user, router]);

  return (
    <main id="main" className="min-h-dvh flex flex-col relative overflow-hidden">
      {/* Soft organic shape, purely decorative */}
      <div aria-hidden className="pointer-events-none absolute -top-32 -right-32 w-[480px] h-[480px] rounded-full bg-accent-soft/60 ss-drift" />
      <div aria-hidden className="pointer-events-none absolute -bottom-40 -left-40 w-[420px] h-[420px] rounded-full bg-surface2" />
      <header className="relative z-10 flex items-center justify-between px-4 sm:px-8 h-16 max-w-6xl w-full mx-auto">
        <span className="flex items-center gap-2.5"><BrandMark size={32} /><span className="font-serif-display text-lg">{t("app.name")}</span></span>
        <label className="flex items-center gap-2 text-sm">
          <span className="sr-only sm:not-sr-only text-muted">{t("welcome.language")}</span>
          <select value={lang} onChange={(e) => setLang(e.target.value as LanguageCode)} aria-label={t("welcome.language")}
            className="rounded-full border border-line bg-surface px-3 py-2 min-h-[44px] font-semibold">
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}
          </select>
        </label>
      </header>

      <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: "easeOut" }}
        className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-5 py-14 max-w-2xl mx-auto w-full">
        <p className="text-sm tracking-[0.18em] uppercase text-accent font-bold">{t("app.tagline")}</p>
        <h1 className="font-serif-display text-[2.6rem] leading-[1.05] sm:text-6xl mt-4">{t("welcome.heading")}</h1>
        <p className="mt-5 text-lg text-muted max-w-xl">{t("welcome.sub")}</p>
        <div className="mt-9 flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
          <Link href="/auth?mode=register" className={`${btnPrimary} sm:min-w-[200px]`}>{t("welcome.getStarted")} <ArrowRight size={18} aria-hidden /></Link>
          <Link href="/onboarding?guest=1" className={`${btnGhost} sm:min-w-[200px]`}><UserRound size={18} aria-hidden /> {t("welcome.guest")}</Link>
        </div>
        <p className="mt-6 text-sm text-muted max-w-md">{t("welcome.privacyNote")}</p>
        <div className="mt-10">
          <EmergencyLink />
        </div>
      </motion.section>

      <footer className="relative z-10 px-5 pb-6 max-w-3xl mx-auto text-center">
        <p className="text-xs text-muted leading-relaxed">{t("welcome.aiNote")}</p>
        <p className="text-xs text-muted mt-1">{t("footer.disclaimer")}</p>
      </footer>
    </main>
  );
}
