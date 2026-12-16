"use client";

// Kapsul akun di header: email singkat dan tombol Keluar (prd-backend.md 6.2).
// Tautan "Statistik" untuk admin ditambahkan di Fase B4.

import { useState } from "react";
import { LogOut, QrCode, UserRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { copy } from "@/lib/copy";

interface AccountBarProps {
  email: string;
  onError: (message: string) => void;
}

export default function AccountBar({ email, onError }: AccountBarProps) {
  const [loading, setLoading] = useState(false);

  // Keluar memanggil Supabase langsung (diizinkan AGENTS.md bagian 4).
  // Setelah berhasil, halaman utama otomatis kembali ke layar Masuk lewat onAuthStateChange.
  const handleLogout = async () => {
    setLoading(true);
    try {
      const { error } = await createClient().auth.signOut();
      if (error) onError(copy.auth.errorNetwork);
    } catch {
      onError(copy.auth.errorNetwork);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-w-0 items-center gap-1 rounded-full">
      <span
        className="flex min-w-0 items-center gap-1.5 px-2 text-sm font-medium"
        title={email}
        aria-label={`${copy.auth.accountLabel}: ${email}`}
      >
        <UserRound size={16} strokeWidth={1.5} aria-hidden="true" className="shrink-0" />
        <span className="max-w-[140px] truncate lg:max-w-[180px]">{email}</span>
      </span>
      <a
        href="/pwa/index.html"
        title={copy.auth.pwaQrLabel}
        aria-label={copy.auth.pwaQrLabel}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-cocoa hover:bg-cocoa/10"
      >
        <QrCode size={17} strokeWidth={1.6} aria-hidden="true" />
      </a>
      <button
        type="button"
        onClick={handleLogout}
        disabled={loading}
        className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-wine hover:bg-cocoa/10 disabled:opacity-60"
      >
        <LogOut size={16} strokeWidth={1.5} aria-hidden="true" />
        {copy.auth.logout}
      </button>
    </div>
  );
}

