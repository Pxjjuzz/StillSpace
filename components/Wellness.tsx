"use client";
import { useEffect, useRef, useState } from "react";
import { Play, Pause, Square, Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useStore } from "@/lib/store";
import { cn, btnPrimary, btnGhost } from "@/lib/utils";

type Phase = "idle" | "inhale" | "exhale";

export function BreathingExercise() {
  const { t } = useStore();
  const [phase, setPhase] = useState<Phase>("idle");
  const [running, setRunning] = useState(false);
  const [cycles, setCycles] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!running) return;
    const dur = phase === "inhale" ? 4000 : phase === "exhale" ? 6000 : 0;
    if (!dur) return;
    timer.current = setTimeout(() => {
      if (phase === "inhale") setPhase("exhale");
      else { setPhase("inhale"); setCycles((c) => c + 1); }
    }, dur);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [running, phase]);

  const start = () => { setRunning(true); if (phase === "idle") setPhase("inhale"); };
  const stop = () => { setRunning(false); setPhase("idle"); setCycles(0); };

  return (
    <section aria-labelledby="breathing-title" className="rounded-2xl border border-line bg-surface p-5 sm:p-6 shadow-soft">
      <h3 id="breathing-title" className="font-serif-display text-xl">{t("relax.breathing")}</h3>
      <p className="text-sm text-muted mt-1">{t("relax.breathingDesc")}</p>
      <div className="mt-6 flex flex-col items-center gap-6">
        <div className="relative grid place-items-center w-52 h-52" aria-live="polite">
          <div className={cn("absolute inset-0 rounded-full bg-accent-soft/70", phase === "inhale" && running && "ss-breathing-in", phase === "exhale" && running && "ss-breathing-out")} />
          <div className={cn("relative w-32 h-32 rounded-full bg-accent/80 grid place-items-center text-center px-3", phase === "inhale" && running && "ss-breathing-in", phase === "exhale" && running && "ss-breathing-out")}>
            <span className="text-white dark:text-[#111714] font-bold text-sm leading-tight">
              {phase === "idle" ? t("relax.ready") : phase === "inhale" ? t("relax.inhale") : t("relax.exhale")}
            </span>
          </div>
        </div>
        {cycles > 0 && <p className="text-xs text-muted -mt-3">{cycles} ×</p>}
        <div className="flex flex-wrap justify-center gap-2">
          {!running ? (
            <button type="button" onClick={start} className={btnPrimary}><Play size={17} aria-hidden /> {phase === "idle" ? t("relax.start") : t("relax.resume")}</button>
          ) : (
            <button type="button" onClick={() => setRunning(false)} className={btnGhost}><Pause size={17} aria-hidden /> {t("relax.pause")}</button>
          )}
          <button type="button" onClick={stop} className={btnGhost} disabled={phase === "idle"}><Square size={16} aria-hidden /> {t("relax.stop")}</button>
        </div>
        <p className="text-xs text-muted text-center max-w-sm">{t("relax.uncomfortable")}</p>
      </div>
    </section>
  );
}

export function GroundingExercise() {
  const { t } = useStore();
  const steps = [5, 4, 3, 2, 1] as const;
  const [idx, setIdx] = useState(0);
  const [done, setDone] = useState<boolean[]>(() => [false, false, false, false, false]);
  const cur = steps[idx];
  return (
    <section aria-labelledby="grounding-title" className="rounded-2xl border border-line bg-surface p-5 sm:p-6 shadow-soft">
      <h3 id="grounding-title" className="font-serif-display text-xl">{t("relax.grounding")}</h3>
      <p className="text-sm text-muted mt-1">{t("relax.groundingDesc")}</p>
      <div className="mt-5" aria-live="polite">
        <p className="font-serif-display text-5xl text-accent">{cur}</p>
        <p className="mt-2 text-base">{t(`relax.groundingSteps.${cur}`)}</p>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button type="button" className={btnGhost} disabled={idx === 0} onClick={() => setIdx((i) => Math.max(0, i - 1))} aria-label="Previous step"><ChevronLeft size={17} aria-hidden /> {t("nav.back")}</button>
        <button type="button" className={cn(btnPrimary, "px-5")} onClick={() => setDone((d) => d.map((v, i) => (i === idx ? true : v)))}><Check size={17} aria-hidden /> {t("common.save")}</button>
        <button type="button" className={btnGhost} disabled={idx >= steps.length - 1} onClick={() => setIdx((i) => Math.min(steps.length - 1, i + 1))}>{t("onboarding.continue")} <ChevronRight size={17} aria-hidden /></button>
      </div>
      <ol className="mt-5 flex gap-2" aria-label={t("relax.grounding")}>
        {steps.map((s, i) => (
          <li key={s}>
            <button type="button" onClick={() => setIdx(i)} aria-current={i === idx ? "step" : undefined} className={cn("w-11 h-11 rounded-full border grid place-items-center font-bold", i === idx ? "bg-accent text-white dark:text-[#111714] border-accent" : "border-line bg-surface", done[i] && i !== idx && "bg-accent-soft")}>
              {done[i] ? <Check size={16} aria-hidden /> : s}<span className="sr-only">{t(`relax.groundingSteps.${s}`)}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function MindfulnessExercise() {
  const { t } = useStore();
  const TOTAL = 60;
  const [left, setLeft] = useState(TOTAL);
  const [running, setRunning] = useState(false);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setLeft((v) => {
      if (v <= 1) { setRunning(false); return TOTAL; }
      return v - 1;
    }), 1000);
    return () => clearInterval(id);
  }, [running]);
  const pct = Math.round(((TOTAL - left) / TOTAL) * 100);
  return (
    <section aria-labelledby="mind-title" className="rounded-2xl border border-line bg-surface p-5 sm:p-6 shadow-soft">
      <h3 id="mind-title" className="font-serif-display text-xl">{t("relax.mindfulness")}</h3>
      <p className="text-sm text-muted mt-1">{t("relax.mindfulnessDesc")}</p>
      <div className="mt-5">
        <div className="h-2 rounded-full bg-surface2 overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={t("relax.mindfulness")}>
          <div className="h-full bg-accent transition-all duration-1000" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-3 text-sm text-muted" aria-live="polite">{running || left < TOTAL ? `${left}s` : t("relax.ready")}</p>
      </div>
      <div className="mt-4 flex gap-2">
        {!running ? (
          <button type="button" className={btnPrimary} onClick={() => setRunning(true)}><Play size={17} aria-hidden /> {t("relax.start")}</button>
        ) : (
          <button type="button" className={btnGhost} onClick={() => setRunning(false)}><Pause size={17} aria-hidden /> {t("relax.pause")}</button>
        )}
        <button type="button" className={btnGhost} onClick={() => { setRunning(false); setLeft(TOTAL); }}><Square size={16} aria-hidden /> {t("relax.stop")}</button>
      </div>
    </section>
  );
}

export const FEELING_KEYS = ["calm", "okay", "stressed", "low", "anxious", "tired", "overwhelmed"] as const;
export const CHECKIN_KEYS = ["much_better", "a_little_better", "about_same", "a_little_worse", "much_worse", "prefer_not_to_say"] as const;

export function FeelingChips({ value, onChange, labelKey }: { value: string | null; onChange: (v: string) => void; labelKey?: string }) {
  const { t } = useStore();
  return (
    <div>
      {labelKey && <p className="font-semibold mb-2">{t(labelKey)}</p>}
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={labelKey ? t(labelKey) : t("home.feelingQ")}>
        {FEELING_KEYS.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onChange(k)}
            className={cn("rounded-full border px-4 min-h-[44px] text-sm font-semibold transition", value === k ? "bg-accent text-white dark:text-[#111714] border-accent" : "border-line bg-surface hover:border-accent")}>
            {t(`feelings.${k}`)}
          </button>
        ))}
      </div>
    </div>
  );
}
