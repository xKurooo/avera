"use client";

// Layar Masuk / Daftar (prd-backend.md B1 dan 6.1).
// Memanggil Supabase Auth langsung karena ini khusus login (diizinkan AGENTS.md bagian 4).

import { useState } from "react";
import type { FormEvent } from "react";
import { LoaderCircle, QrCode } from "lucide-react";
import { isAuthApiError, isAuthRetryableFetchError } from "@supabase/supabase-js";
import type { AuthError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { copy } from "@/lib/copy";

type Mode = "login" | "signup";

const MIN_PASSWORD = 8;

// Menerjemahkan galat Supabase menjadi pesan ramah berbahasa Indonesia.
function friendlyError(error: AuthError | unknown): string {
  if (isAuthRetryableFetchError(error) || error instanceof TypeError) return copy.auth.errorNetwork;
  if (isAuthApiError(error)) {
    const code = error.code ?? "";
    if (code === "invalid_credentials") return copy.auth.errorLogin;
    if (code === "user_already_exists" || code === "email_exists") return copy.auth.errorExists;
    if (code === "weak_password") return copy.auth.errorPassword;
    if (code === "email_address_invalid" || code === "validation_failed") return copy.auth.errorEmail;
    if (error.message.toLowerCase().includes("already registered")) return copy.auth.errorExists;
  }
  return copy.auth.errorGeneric;
}

export default function AuthForm() {
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isLogin = mode === "login";

  const switchMode = () => {
    setMode(isLogin ? "signup" : "login");
    setError(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmedEmail = email.trim();

    // Validasi di klien sebelum menghubungi server.
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError(copy.auth.errorEmail);
      return;
    }
    if (password.length < MIN_PASSWORD) {
      setError(copy.auth.errorPassword);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      if (isLogin) {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (signInError) setError(friendlyError(signInError));
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
        });
        if (signUpError) {
          setError(friendlyError(signUpError));
        } else if (!data.session) {
          // Jaga-jaga bila sesi tidak langsung dibuat: coba masuk agar tidak bergantung pada konfirmasi email.
          const { error: signInError } = await supabase.auth.signInWithPassword({
            email: trimmedEmail,
            password,
          });
          if (signInError) setError(friendlyError(signInError));
        }
      }
      // Jika berhasil, halaman utama otomatis berpindah lewat onAuthStateChange.
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <section className="glass-2 rise-in w-full max-w-[440px] rounded-[32px] p-6 sm:p-8">
        {/* Header monogram kaca AVÉRA + tombol akses cepat QR Code PWA */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="capsule-solid flex h-14 w-14 shrink-0 items-center justify-center rounded-full p-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo-avera.svg" alt={copy.brand} className="h-full w-full object-contain" />
            </div>
            <div>
              <p className="label-caps tracking-[0.2em]">{copy.brand}</p>
              <p className="mt-0.5 text-sm opacity-85">{copy.tagline}</p>
            </div>
          </div>
          <a
            href="/pwa/index.html"
            title={copy.auth.pwaQrLabel}
            aria-label={copy.auth.pwaQrLabel}
            className="capsule-solid flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-cocoa hover:bg-ivory"
          >
            <QrCode size={18} strokeWidth={1.6} aria-hidden="true" />
          </a>
        </div>

        <div className="mt-6 flex items-center gap-2">
        </div>
        <h1 className="mt-1 font-serif text-3xl sm:text-[36px] leading-tight">
          {isLogin ? copy.auth.loginTitle : copy.auth.signupTitle}
        </h1>

        <hr className="glass-divider my-5 border-t" />

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="auth-email" className="label-caps block">
              {copy.auth.email}
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              inputMode="email"
              className="field mt-2"
              value={email}
              maxLength={120}
              placeholder={copy.auth.emailPlaceholder}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="label-caps block">
              {copy.auth.password}
            </label>
            <input
              id="auth-password"
              type="password"
              autoComplete={isLogin ? "current-password" : "new-password"}
              className="field mt-2"
              value={password}
              maxLength={72}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
            />
          </div>

          {error && (
            <p role="alert" className="rounded-2xl bg-ivory/80 p-3 text-sm font-medium text-danger">
              {error}
            </p>
          )}

          <button type="submit" className="btn-primary w-full" disabled={loading}>
            {loading ? (
              <>
                <LoaderCircle size={18} strokeWidth={1.5} className="animate-spin" aria-hidden="true" />
                {copy.auth.processing}
              </>
            ) : isLogin ? (
              copy.auth.login
            ) : (
              copy.auth.signup
            )}
          </button>
        </form>

        <button
          type="button"
          onClick={switchMode}
          disabled={loading}
          className="mt-4 min-h-[44px] w-full rounded-full text-sm font-semibold underline-offset-4 hover:underline"
        >
          {isLogin ? copy.auth.toSignup : copy.auth.toLogin}
        </button>
      </section>
    </main>
  );
}

