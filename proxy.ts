// Penyegar sesi Supabase (di Next.js lama bernama middleware.ts).
// Berjalan sebelum setiap halaman/API: memeriksa token login, memperbaruinya jika hampir kedaluwarsa,
// lalu menyimpan cookie baru agar sesi di browser dan server tetap sama.

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  // getClaims() memverifikasi token dan menyegarkannya bila perlu. Jangan menaruh kode lain di antara
  // pembuatan klien dan baris ini, agar pengguna tidak keluar secara acak.
  await supabase.auth.getClaims();

  return response;
}

export const config = {
  matcher: [
    // Lewati berkas statis, gambar, dan paket PWA agar tidak memperlambat.
    "/((?!_next/static|_next/image|favicon.ico|manifest\\.json|sw\\.js|pwa/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};

