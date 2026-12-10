"use client";
import Link from "next/link";
import { Phone, ExternalLink, LifeBuoy, HeartHandshake } from "lucide-react";
import emergencyData from "@/data/emergency-resources.json";
import { useStore } from "@/lib/store";

export function EmergencyCards({ compact = false }: { compact?: boolean }) {
  const { t } = useStore();
  return (
    <div className="space-y-3">
      {emergencyData.resources.map((r) => (
        <article key={r.id} className="rounded-2xl border border-line bg-surface p-4 sm:p-5 shadow-soft">
          <div className="flex items-start gap-3">
            <span className="grid place-items-center w-11 h-11 rounded-full bg-accent-soft text-accent shrink-0" aria-hidden><LifeBuoy size={20} /></span>
            <div className="min-w-0">
              <h3 className="font-serif-display text-lg leading-snug">{r.name}</h3>
              <p className="text-sm text-muted mt-0.5">{t(`emergency.${r.purpose_key}`)}</p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {r.phones.map((p) => (
              <a key={p.number} href={`tel:${p.tel}`} aria-label={`${t("emergency.callNow")}: ${r.name} ${p.number}`}
                className="inline-flex items-center gap-2 rounded-full bg-accent text-white dark:text-[#111714] px-5 min-h-[48px] font-bold hover:opacity-90">
                <Phone size={17} aria-hidden /> {p.number}
              </a>
            ))}
            <a href={r.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-line px-4 min-h-[48px] text-sm font-semibold hover:border-accent">
              {t("emergency.officialSite")} <ExternalLink size={15} aria-hidden />
            </a>
          </div>
          {!compact && (
            <dl className="mt-4 grid gap-1 text-xs text-muted">
              <div><dt className="inline font-semibold">{t("emergency.source")}: </dt><dd className="inline">{r.source}</dd></div>
              <div><dt className="inline font-semibold">{t("emergency.region")}: </dt><dd className="inline">{r.region}</dd></div>
              <div>{t("emergency.verifiedOn", { date: r.last_verified })}</div>
            </dl>
          )}
        </article>
      ))}
      <p className="flex items-start gap-2 text-sm text-muted">
        <HeartHandshake size={17} className="mt-0.5 shrink-0 text-accent" aria-hidden />
        <span>{t("emergency.notAlone")}</span>
      </p>
    </div>
  );
}

export function EmergencyLink({ className = "" }: { className?: string }) {
  const { t } = useStore();
  return (
    <Link href="/emergency" className={`inline-flex items-center gap-1.5 text-sm font-semibold text-accent underline-offset-4 hover:underline min-h-[44px] ${className}`}>
      <LifeBuoy size={16} aria-hidden /> {t("welcome.emergencyLink")}
    </Link>
  );
}
