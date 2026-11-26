// Klien Supabase untuk browser. Dipakai untuk login/keluar dan (mulai Fase B2) akses data lewat lib/db.ts.
// Hanya memakai dua variabel publik; data tetap aman karena dijaga aturan RLS di database.

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | null = null;

export function createClient(): SupabaseClient {
  // Satu klien dipakai bersama agar sesi tidak dibuat berulang kali.
  if (!browserClient) {
    browserClient = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    );
  }
  return browserClient;
}

