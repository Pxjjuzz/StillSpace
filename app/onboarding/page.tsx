"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { GraduationCap, Briefcase, Heart, Lightbulb, Ear, Leaf, Sparkles, Check } from "lucide-react";
import { useStore, apiFetch } from "@/lib/store";
import { LANGUAGES, type LanguageCode, type Category, type SupportStyle } from "@/lib/core";
import { BrandMark } from "@/components/Nav";
import { EmergencyLink } from "@/components/Emergency";
import { btnPrimary, btnGhost, cn } from "@/lib/utils";

const CATS: { key: Category; Icon: typeof GraduationCap; hint: string }[] = [
  { key: "student", Icon: GraduationCap, hint: "reply-lang" },
  { key: "professional", Icon: Briefcase, hint: "reply-lang" },
  { key: "personal", Icon: Heart, hint: "reply-lang" },
];
const STYLES: { key: SupportStyle; Icon: typeof Lightbulb }[] = [
  { key: "suggestions", Icon: Lightbulb },
  { key: "listen", Icon: Ear },
  { key: "relax", Icon: Leaf },
  { key: "cheerful", Icon: Sparkles },
];

function OnboardingInner() {
  const { t, lang, setLang, category, setCategory, style, setStyle, user, guestId } = useStore();
  const router = useRouter();
  const params = useSearchParams();
  const isGuest = params.get("guest") === "1" || !user;
  const [step, setStep] = useState(0);
  const total = 3;

  async function finish() {
    try { localStorage.setItem("ss_onboarded", "1"); } catch { /* noop */ }
    if (user) {
      await apiFetch("/api/profile", { method: "PATCH", body: JSON.stringify({ category, preferredLanguage: lang, preferredSupportStyle: style }) }, guestId).catch(() => {});
    }
    router.push("/home");
  }
  function skip() {
    try { localStorage.setItem("ss_onboarded", "1"); } catch { /* noop */ }
    router.push("/home");
  }

  return (
    <main id="main" className="min-h-dvh flex flex-col px-4 py-6">
      <div className="w-full max-w-xl mx-auto flex-1 flex flex-col">
        <header className="flex items-center justify-between">
          <span className="flex items-center gap-2.5"><BrandMark size={30} /><span className="font-serif-display">{t("app.name")}</span></span>
          <button type="button" onClick={skip} className="text-sm font-semibold text-muted hover:text-ink min-h-[44px] px-2">{t("onboarding.skipForNow")}</button>
        </header>

        <p className="mt-10 text-xs tracking-widest uppercase text-muted font-bold text-center">{t("onboarding.stepOf", { n: step + 1, total })}</p>
        <div className="mt-3 h-1.5 rounded-full bg-surface2 overflow-hidden" role="progressbar" aria-valuenow={step + 1} aria-valuemin={1} aria-valuemax={total}>
          <div className="h-full bg-accent transition-all duration-300" style={{ width: `${((step + 1) / total) * 100}%` }} />
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -14 }} transition={{ duration: 0.22 }} className="mt-8 flex-1">
            {step === 0 && (
              <>
                <h1 className="font-serif-display text-3xl">{t("onboarding.languageQ")}</h1>
                <p className="text-muted mt-2 text-sm">{t("onboarding.languageSub")}</p>
                <div className="mt-6 grid grid-cols-2 gap-2.5" role="radiogroup" aria-label={t("onboarding.languageQ")}>
                  {LANGUAGES.map((l) => (
                    <button key={l.code} type="button" role="radio" aria-checked={lang === l.code} onClick={() => setLang(l.code as LanguageCode)}
                      className={cn("rounded-2xl border px-4 py-4 text-left min-h-[64px] bg-surface transition", lang === l.code ? "border-accent ring-2 ring-accent/25" : "border-line hover:border-accent")}>
                      <span className="text-lg font-bold block">{l.native}</span>
                      <span className="text-xs text-muted">{l.name}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
            {step === 1 && (
              <>
                <h1 className="font-serif-display text-3xl">{t("onboarding.categoryQ")}</h1>
                <p className="text-muted mt-2 text-sm">{t("onboarding.categorySub")}</p>
                <div className="mt-6 space-y-2.5" role="radiogroup" aria-label={t("onboarding.categoryQ")}>
                  {CATS.map(({ key, Icon }) => (
                    <button key={key} type="button" role="radio" aria-checked={category === key} onClick={() => setCategory(key)}
                      className={cn("w-full flex items-start gap-3.5 rounded-2xl border px-4 py-4 text-left bg-surface min-h-[72px]", category === key ? "border-accent ring-2 ring-accent/25" : "border-line hover:border-accent")}>
                      <span className="grid place-items-center w-11 h-11 rounded-full bg-accent-soft text-accent shrink-0"><Icon size={20} aria-hidden /></span>
                      <span className="flex-1"><span className="font-bold block">{t(`onboarding.${key}`)}</span><span className="text-sm text-muted">{t(`onboarding.${key}Desc`)}</span></span>
                      {category === key && <Check size={18} className="text-accent mt-1" aria-hidden />}
                    </button>
                  ))}
                </div>
              </>
            )}
            {step === 2 && (
              <>
                <h1 className="font-serif-display text-3xl">{t("onboarding.styleQ")}</h1>
                <p className="text-muted mt-2 text-sm">{t("onboarding.styleSub")}</p>
                <div className="mt-6 grid sm:grid-cols-2 gap-2.5" role="radiogroup" aria-label={t("onboarding.styleQ")}>
                  {STYLES.map(({ key, Icon }) => (
                    <button key={key} type="button" role="radio" aria-checked={style === key} onClick={() => setStyle(key)}
                      className={cn("rounded-2xl border px-4 py-4 text-left bg-surface min-h-[92px]", style === key ? "border-accent ring-2 ring-accent/25" : "border-line hover:border-accent")}>
                      <span className="flex items-center justify-between"><Icon size={20} className="text-accent" aria-hidden />{style === key && <Check size={17} className="text-accent" aria-hidden />}</span>
                      <span className="font-bold block mt-2">{t(`styles.${key}`)}</span>
                      <span className="text-sm text-muted">{t(`styles.${key}Desc`)}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>

        <div className="mt-8 flex gap-3 pb-4">
          {step > 0 && <button type="button" onClick={() => setStep((s) => s - 1)} className={btnGhost}>{t("nav.back")}</button>}
          {step < total - 1 ? (
            <button type="button" onClick={() => setStep((s) => s + 1)} className={`${btnPrimary} flex-1`}>{t("onboarding.continue")}</button>
          ) : (
            <button type="button" onClick={finish} className={`${btnPrimary} flex-1`}>{isGuest ? t("onboarding.finish") : t("onboarding.finish")}</button>
          )}
        </div>
        <div className="pb-4 text-center"><EmergencyLink /></div>
      </div>
    </main>
  );
}

export default function OnboardingPage() {
  return <Suspense fallback={<main className="min-h-dvh grid place-items-center text-muted">…</main>}><OnboardingInner /></Suspense>;
}
