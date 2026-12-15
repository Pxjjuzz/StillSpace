"use client";
import { useState } from "react";
import { Leaf, Hand, Flower2, Music } from "lucide-react";
import { useStore } from "@/lib/store";
import { PageShell } from "@/components/Nav";
import { BreathingExercise, GroundingExercise, MindfulnessExercise } from "@/components/Wellness";
import { RelaxSounds } from "@/components/RelaxSounds";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "breathing", Icon: Leaf },
  { key: "grounding", Icon: Hand },
  { key: "mindfulness", Icon: Flower2 },
  { key: "sounds", Icon: Music },
] as const;
type Tab = (typeof TABS)[number]["key"];

export default function RelaxPage() {
  const { t } = useStore();
  const [tab, setTab] = useState<Tab>("breathing");
  return (
    <PageShell narrow>
      <h1 className="font-serif-display text-3xl">{t("relax.title")}</h1>
      <p className="text-muted mt-2">{t("relax.sub")}</p>
      <div className="flex gap-2 mt-6 overflow-x-auto no-scrollbar pb-1" role="tablist" aria-label={t("relax.title")}>
        {TABS.map(({ key, Icon }) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={cn("inline-flex items-center gap-2 rounded-full border px-4 min-h-[46px] text-sm font-bold whitespace-nowrap shrink-0", tab === key ? "bg-accent text-white dark:text-[#111714] border-accent" : "border-line bg-surface hover:border-accent")}>
            <Icon size={17} aria-hidden /> {t(`relax.${key}`)}
          </button>
        ))}
      </div>
      <div className="mt-4" role="tabpanel">
        {tab === "breathing" && <BreathingExercise />}
        {tab === "grounding" && <GroundingExercise />}
        {tab === "mindfulness" && <MindfulnessExercise />}
        {tab === "sounds" && <RelaxSounds />}
      </div>
      <p className="text-xs text-muted mt-6 leading-relaxed">{t("footer.disclaimer")}</p>
    </PageShell>
  );
}
