// Tipe data AVÉRA, mengikuti prd.md bagian 7 dan prd-backend.md bagian 4.
// Seluruh data pengguna disimpan di database Supabase per akun (dilindungi RLS).

export type Category = "atasan" | "bawahan" | "hijab" | "sepatu" | "aksesoris";
export type AccessoryType = "jam" | "cincin" | "kalung" | "lainnya";
export type StyleSegment = "pria" | "wanita" | "hijab";
export type Undertone = "warm" | "cool" | "neutral";
export type ZodiacId =
  | "aries" | "taurus" | "gemini" | "cancer" | "leo" | "virgo"
  | "libra" | "scorpio" | "sagittarius" | "capricorn" | "aquarius" | "pisces";
export type Mode = "zodiak" | "undertone" | "kombinasi";

export interface WardrobeItem {
  id: string; // uuid
  name: string;
  category: Category;
  accessoryType?: AccessoryType;
  colorName: string; // contoh: "Hijau Sage"
  colorHex: string; // contoh: "#8FA37E"
  note?: string; // contoh: "kemeja oversize"
  photo?: string; // data URL hasil kompres (opsional)
  createdAt: number; // milidetik epoch (dipetakan dari created_at ISO di database)
}

// Data masukan saat menambah/mengubah item lemari (id dan createdAt diatur database).
export type WardrobeItemDraft = Omit<WardrobeItem, "id" | "createdAt">;

export interface StyleProfile {
  segment?: StyleSegment;
  zodiac?: ZodiacId;
  undertone?: Undertone;
}

export interface SavedOutfit {
  id: string;
  createdAt: number;
  mode: Mode;
  profileSnapshot: StyleProfile;
  items: {
    itemId: string;
    snapshot: Pick<
      WardrobeItem,
      "name" | "category" | "accessoryType" | "colorName" | "colorHex"
    >;
  }[];
  reason: string;
  paletteNote: string;
}

// Satu warna di colors.json.
export interface ColorEntry {
  name: string;
  hex: string;
}

// Warna palet beserta asalnya (prd.md bagian 8.1 dan 9.5).
export interface PaletteColor extends ColorEntry {
  source: "zodiac" | "undertone" | "neutral";
}

// ---------- Kontrak AI (prd.md bagian 8.1) ----------

// Item lemari yang dikirim ke AI: tanpa foto dan tanpa waktu pembuatan.
export interface OutfitRequestItem {
  id: string;
  name: string;
  category: Category;
  accessoryType?: AccessoryType;
  colorName: string;
  colorHex: string;
  note?: string;
}

export interface OutfitRequestBody {
  mode: Mode;
  profile: StyleProfile;
  palette: PaletteColor[];
  wardrobe: OutfitRequestItem[];
  previousOutfits?: string[][];
}

export interface GeneratedOutfit {
  itemIds: string[];
  reason: string;
  paletteNote: string;
}

export type OutfitErrorCode =
  | "UNAUTHORIZED"
  | "BAD_REQUEST"
  | "WARDROBE_TOO_SMALL"
  | "AI_UNAVAILABLE"
  | "AI_INVALID_OUTPUT"
  | "RATE_LIMITED";

export interface OutfitErrorResponse {
  error: {
    code: OutfitErrorCode;
    message: string;
  };
}

export interface OutfitSuccessResponse {
  outfit: GeneratedOutfit;
}

// Daftar kategori, segmen gaya, dan sub-jenis, dipakai untuk filter dan form.
export const CATEGORIES: Category[] = ["atasan", "bawahan", "hijab", "sepatu", "aksesoris"];
export const ACCESSORY_TYPES: AccessoryType[] = ["jam", "cincin", "kalung", "lainnya"];
export const STYLE_SEGMENTS: StyleSegment[] = ["pria", "wanita", "hijab"];

// Kategori pakaian yang relevan sesuai segmen pengguna (Hijab hanya tampil untuk segmen Wanita Berhijab).
export function categoriesForSegment(segment?: StyleSegment): Category[] {
  if (segment === "pria" || segment === "wanita") {
    return ["atasan", "bawahan", "sepatu", "aksesoris"];
  }
  return CATEGORIES;
}
export const ZODIAC_IDS: ZodiacId[] = [
  "aries", "taurus", "gemini", "cancer", "leo", "virgo",
  "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces",
];

// Tab di halaman utama.
export type TabId = "lemari" | "profil" | "ide" | "palet" | "tersimpan";
