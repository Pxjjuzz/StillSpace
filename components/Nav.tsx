"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Home, MessageCircleHeart, Leaf, LifeBuoy, Settings, LogOut, Moon, Sun } from "lucide-react";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="shrink-0">
      <path d="M24 4c8 7 15 13 15 22a15 15 0 1 1-30 0c0-9 7-15 15-22Z" fill="var(--accent-soft)" />
      <path d="M24 16c4.5 4 8 7.5 8 12a8 8 1 1 1-16 0c0-4.5 3.5-8 8-12Z" fill="var(--accent)" />
    </svg>
  );
}

export function TopBar({ showBack = false }: { showBack?: boolean }) {
  const { t, user, logout, theme, setTheme } = useStore();
  const router = useRouter();
  const pathname = usePathname();
  const isHome = pathname === "/home";
  return (
    <header className="sticky top-0 z-40 backdrop-blur bg-[var(--bg)]/85 border-b border-line">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center gap-3">
        <Link href={user ? "/home" : "/"} className="flex items-center gap-2.5 min-h-[44px]" aria-label={t("app.name")}>
          <BrandMark size={30} />
          <span className="font-serif-display text-lg leading-none">{t("app.name")}</span>
        </Link>
        <span className="hidden lg:block text-xs text-muted italic">{t("app.tagline")}</span>
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <button type="button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? t("settings.light") : t("settings.dark")} className="p-2.5 rounded-full hover:bg-surface2 text-ink min-h-[44px] min-w-[44px] grid place-items-center">
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <Link href="/emergency" className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 min-h-[44px] text-sm font-semibold text-ink hover:border-accent">
            <LifeBuoy size={17} className="text-accent" aria-hidden /> <span className="hidden sm:inline">{t("nav.emergency")}</span>
          </Link>
          {user && !isHome && (
            <button type="button" onClick={async () => { await logout(); router.push("/"); }} className="inline-flex items-center gap-1.5 rounded-full px-3 min-h-[44px] text-sm text-muted hover:text-ink" aria-label={t("nav.logout")}>
              <LogOut size={17} aria-hidden /> <span className="hidden sm:inline">{t("nav.logout")}</span>
            </button>
          )}
          {showBack && <span className="sr-only">{t("nav.back")}</span>}
        </div>
      </div>
    </header>
  );
}

const NAV_ITEMS = [
  { href: "/home", key: "home", Icon: Home },
  { href: "/chat", key: "chat", Icon: MessageCircleHeart },
  { href: "/relax", key: "relax", Icon: Leaf },
  { href: "/emergency", key: "emergency", Icon: LifeBuoy },
  { href: "/settings", key: "settings", Icon: Settings },
] as const;

export function BottomNav() {
  const { t } = useStore();
  const pathname = usePathname();
  return (
    <nav aria-label={t("app.name")} className="fixed bottom-0 inset-x-0 z-40 md:hidden bg-surface/95 backdrop-blur border-t border-line pb-safe">
      <div className="grid grid-cols-5">
        {NAV_ITEMS.map(({ href, key, Icon }) => {
          const active = pathname === href || (key === "chat" && pathname.startsWith("/chat"));
          return (
            <Link key={key} href={href} aria-current={active ? "page" : undefined} className={cn("flex flex-col items-center gap-0.5 py-2 min-h-[56px] justify-center text-[11px]", active ? "text-accent font-bold" : "text-muted")}>
              <Icon size={21} aria-hidden /> {t(`nav.${key}`)}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function DesktopNav() {
  const { t } = useStore();
  const pathname = usePathname();
  return (
    <nav aria-label={t("app.name")} className="hidden md:flex items-center gap-1 ml-4">
      {NAV_ITEMS.slice(0, 3).map(({ href, key, Icon }) => {
        const active = pathname === href || (key === "chat" && pathname.startsWith("/chat"));
        return (
          <Link key={key} href={href} aria-current={active ? "page" : undefined} className={cn("inline-flex items-center gap-1.5 rounded-full px-3.5 min-h-[40px] text-sm", active ? "bg-accent-soft text-ink font-semibold" : "text-muted hover:text-ink")}>
            <Icon size={16} aria-hidden /> {t(`nav.${key}`)}
          </Link>
        );
      })}
    </nav>
  );
}

export function PageShell({ children, narrow = false }: { children: React.ReactNode; narrow?: boolean }) {
  return (
    <div className="min-h-dvh flex flex-col">
      <TopBar />
      <main className={cn("flex-1 w-full mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-10", narrow ? "max-w-2xl" : "max-w-6xl")}>{children}</main>
      <BottomNav />
    </div>
  );
}
