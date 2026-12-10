"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, UserRound } from "lucide-react";
import { useStore, apiFetch } from "@/lib/store";
import { BrandMark } from "@/components/Nav";
import { EmergencyLink } from "@/components/Emergency";
import { btnPrimary, btnGhost, inputCls, labelCls, cn } from "@/lib/utils";

function AuthInner() {
  const { t, refreshSession, guestId } = useStore();
  const router = useRouter();
  const params = useSearchParams();
  const initialMode = params.get("mode") === "login" ? "login" : "register";
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (mode === "register") {
      if (!name.trim()) return setError(t("common.required"));
      if (password.length < 8) return setError(t("auth.passwordShort"));
      if (password !== confirm) return setError(t("auth.passwordMismatch"));
    }
    setBusy(true);
    try {
      const path = mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const payload = mode === "register" ? { name, email, password, confirmPassword: confirm } : { email, password };
      const { res, json } = await apiFetch(path, { method: "POST", body: JSON.stringify(payload) }, guestId);
      if (!res.ok) {
        if (json?.code === "email_taken") setError(t("auth.emailTaken"));
        else if (json?.code === "invalid_credentials") setError(t("auth.invalidCredentials"));
        else if (json?.error && /password/i.test(json.error)) setError(t("auth.genericError"));
        else setError(json?.error || t("auth.genericError"));
        return;
      }
      await refreshSession();
      const onboarded = (() => { try { return localStorage.getItem("ss_onboarded") === "1"; } catch { return false; } })();
      router.push(mode === "register" || !onboarded ? "/onboarding" : "/home");
    } catch {
      setError(t("auth.genericError"));
    } finally { setBusy(false); }
  }

  return (
    <main id="main" className="min-h-dvh flex flex-col px-4 py-6">
      <div className="w-full max-w-md mx-auto flex-1 flex flex-col justify-center">
        <Link href="/" className="flex items-center gap-2.5 self-center min-h-[44px]"><BrandMark size={34} /><span className="font-serif-display text-xl">{t("app.name")}</span></Link>
        <h1 className="font-serif-display text-3xl text-center mt-6">{mode === "login" ? t("auth.login") : t("auth.register")}</h1>
        <p className="text-muted text-center mt-2 text-sm">{mode === "login" ? t("auth.loginSub") : t("auth.registerSub")}</p>

        <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
          {mode === "register" && (
            <div>
              <label htmlFor="name" className={labelCls}>{t("auth.name")}</label>
              <input id="name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
            </div>
          )}
          <div>
            <label htmlFor="email" className={labelCls}>{t("auth.email")}</label>
            <input id="email" type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </div>
          <div>
            <label htmlFor="password" className={labelCls}>{t("auth.password")}</label>
            <div className="relative">
              <input id="password" type={showPw ? "text" : "password"} className={cn(inputCls, "pr-14")} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "register" ? "new-password" : "current-password"} required />
              <button type="button" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? t("auth.hidePassword") : t("auth.showPassword")} className="absolute right-1 top-1/2 -translate-y-1/2 p-2.5 rounded-full text-muted hover:text-ink min-h-[44px] min-w-[44px]">
                {showPw ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
          </div>
          {mode === "register" && (
            <div>
              <label htmlFor="confirm" className={labelCls}>{t("auth.confirmPassword")}</label>
              <input id="confirm" type={showPw ? "text" : "password"} className={inputCls} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
            </div>
          )}
          {error && <p role="alert" className="text-sm font-semibold text-[#B14A3F] bg-[#B14A3F]/10 border border-[#B14A3F]/30 rounded-xl px-4 py-3">{error}</p>}
          <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>{mode === "login" ? t("auth.submitLogin") : t("auth.submitRegister")}</button>
        </form>

        <div className="mt-6 text-center text-sm">
          {mode === "login" ? (
            <><span className="text-muted">{t("auth.noAccount")} </span><button type="button" className="font-bold text-accent underline-offset-4 hover:underline" onClick={() => { setMode("register"); setError(null); }}>{t("auth.switchToRegister")}</button></>
          ) : (
            <><span className="text-muted">{t("auth.haveAccount")} </span><button type="button" className="font-bold text-accent underline-offset-4 hover:underline" onClick={() => { setMode("login"); setError(null); }}>{t("auth.switchToLogin")}</button></>
          )}
        </div>

        <div className="mt-8 border-t border-line pt-6">
          <Link href="/onboarding?guest=1" className={`${btnGhost} w-full`}><UserRound size={18} aria-hidden /> {t("welcome.guest")}</Link>
          <p className="text-xs text-muted text-center mt-3 leading-relaxed">{t("auth.guestNote")}</p>
        </div>
        <div className="mt-6 text-center"><EmergencyLink /></div>
      </div>
    </main>
  );
}

export default function AuthPage() {
  return <Suspense fallback={<main className="min-h-dvh grid place-items-center text-muted">…</main>}><AuthInner /></Suspense>;
}
