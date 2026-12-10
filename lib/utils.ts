export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}
export const inputCls =
  "w-full rounded-xl border border-line bg-surface px-4 py-3 text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25 min-h-[48px]";
export const labelCls = "block text-sm font-semibold mb-1.5";
export const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-full bg-accent text-white dark:text-[#111714] px-6 min-h-[48px] font-bold hover:opacity-90 disabled:opacity-50 disabled:pointer-events-none transition";
export const btnGhost =
  "inline-flex items-center justify-center gap-2 rounded-full border border-line bg-surface px-5 min-h-[44px] font-semibold text-ink hover:border-accent disabled:opacity-50 transition";
export const cardCls = "rounded-2xl border border-line bg-surface shadow-soft";
