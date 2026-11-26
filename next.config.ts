import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Jangan biarkan `next dev` menambah blok otomatis ke AGENTS.md milik proyek.
  agentRules: false,
  // Sembunyikan lencana bundar N bawaan Next.js di pojok layar saat dijalankan lokal.
  devIndicators: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
