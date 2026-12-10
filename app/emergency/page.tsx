"use client";
import { useStore } from "@/lib/store";
import { PageShell } from "@/components/Nav";
import { EmergencyCards } from "@/components/Emergency";

export default function EmergencyPage() {
  const { t } = useStore();
  return (
    <PageShell narrow>
      <h1 className="font-serif-display text-3xl">{t("emergency.title")}</h1>
      <p className="text-muted mt-2 leading-relaxed">{t("emergency.intro")}</p>
      <div className="mt-6">
        <EmergencyCards />
      </div>
      <p className="text-xs text-muted mt-6 leading-relaxed">{t("footer.disclaimer")}</p>
    </PageShell>
  );
}
