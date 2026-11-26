// SATU-SATUNYA berkas akses data database Supabase di sisi browser (AGENTS.md bagian 4).
// Komponen tidak pernah memanggil tabel/fungsi Supabase secara langsung.
// Setiap panggilan selalu memeriksa `error` dan mengembalikan hasil terstruktur agar tidak ada galat teknis di layar.

import { createClient } from "@/lib/supabase/client";
import { MAX_ITEMS } from "@/lib/limits";
import { ACCESSORY_TYPES, CATEGORIES, STYLE_SEGMENTS, ZODIAC_IDS } from "@/lib/types";
import type {
  AccessoryType,
  Category,
  Mode,
  SavedOutfit,
  StyleProfile,
  StyleSegment,
  Undertone,
  WardrobeItem,
  WardrobeItemDraft,
  ZodiacId,
} from "@/lib/types";

export type DbFailureReason = "limit" | "network" | "missing_segment_column" | "error";

export type DbResult<T> =
  | { ok: true; data: T }
  | { ok: false; reason: DbFailureReason };

// ---------- Bentuk baris mentah dari PostgreSQL (snake_case) ----------

interface ProfileRow {
  user_id: string;
  segment?: string | null;
  zodiac: string | null;
  undertone: string | null;
}

interface WardrobeItemRow {
  id: string;
  name: string;
  category: string;
  accessory_type: string | null;
  color_name: string;
  color_hex: string;
  note: string | null;
  photo: string | null;
  created_at: string;
}

interface SavedOutfitRow {
  id: string;
  mode: string;
  profile_snapshot: unknown;
  items: unknown;
  reason: string;
  palette_note: string;
  created_at: string;
}

// ---------- Pemetaan & validasi baris database -> tipe TypeScript ----------

function isMissingSegmentColumn(err: { message?: string; code?: string } | null | unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = "code" in err && typeof err.code === "string" ? err.code : "";
  const msg = "message" in err && typeof err.message === "string" ? err.message : "";
  return (code === "42703" || code === "PGRST204") && msg.toLowerCase().includes("segment");
}

function classifyError(err: { message?: string; code?: string } | null | unknown): DbFailureReason {
  if (isMissingSegmentColumn(err)) return "missing_segment_column";
  if (err && typeof err === "object") {
    const msg = "message" in err && typeof err.message === "string" ? err.message : "";
    if (msg.includes("WARDROBE_LIMIT")) return "limit";
    if (
      msg.toLowerCase().includes("fetch") ||
      msg.toLowerCase().includes("network") ||
      err instanceof TypeError
    ) {
      return "network";
    }
  }
  return "error";
}

function toTimestamp(iso: string): number {
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? Date.now() : parsed;
}

function mapProfileRow(row: ProfileRow | null): StyleProfile {
  if (!row) return {};
  const profile: StyleProfile = {};
  const segment = STYLE_SEGMENTS.find((s) => s === row.segment);
  if (segment) profile.segment = segment;
  const zodiac = ZODIAC_IDS.find((z) => z === row.zodiac);
  if (zodiac) profile.zodiac = zodiac;
  if (row.undertone === "warm" || row.undertone === "cool" || row.undertone === "neutral") {
    profile.undertone = row.undertone;
  }
  return profile;
}

function mapWardrobeRow(row: WardrobeItemRow): WardrobeItem | null {
  if (!(CATEGORIES as string[]).includes(row.category)) return null;
  const category = row.category as Category;
  const accessoryType =
    row.accessory_type && (ACCESSORY_TYPES as string[]).includes(row.accessory_type)
      ? (row.accessory_type as AccessoryType)
      : undefined;

  return {
    id: row.id,
    name: row.name,
    category,
    accessoryType,
    colorName: row.color_name,
    colorHex: row.color_hex,
    note: row.note ?? undefined,
    photo: row.photo ?? undefined,
    createdAt: toTimestamp(row.created_at),
  };
}

function mapSavedOutfitRow(row: SavedOutfitRow): SavedOutfit | null {
  if (row.mode !== "zodiak" && row.mode !== "undertone" && row.mode !== "kombinasi") {
    return null;
  }
  if (!Array.isArray(row.items)) return null;

  const snapRaw =
    typeof row.profile_snapshot === "object" && row.profile_snapshot !== null
      ? (row.profile_snapshot as Record<string, unknown>)
      : {};
  const profileSnapshot: StyleProfile = {};
  const seg = STYLE_SEGMENTS.find((id) => id === snapRaw.segment);
  if (seg) profileSnapshot.segment = seg as StyleSegment;
  const z = ZODIAC_IDS.find((id) => id === snapRaw.zodiac);
  if (z) profileSnapshot.zodiac = z as ZodiacId;
  if (
    snapRaw.undertone === "warm" ||
    snapRaw.undertone === "cool" ||
    snapRaw.undertone === "neutral"
  ) {
    profileSnapshot.undertone = snapRaw.undertone as Undertone;
  }

  const mappedItems: SavedOutfit["items"] = [];
  for (const entry of row.items) {
    if (typeof entry !== "object" || entry === null) continue;
    const e = entry as Record<string, unknown>;
    if (typeof e.itemId !== "string" || typeof e.snapshot !== "object" || e.snapshot === null) {
      continue;
    }
    const s = e.snapshot as Record<string, unknown>;
    if (
      typeof s.name !== "string" ||
      typeof s.category !== "string" ||
      !(CATEGORIES as string[]).includes(s.category) ||
      typeof s.colorName !== "string" ||
      typeof s.colorHex !== "string"
    ) {
      continue;
    }
    const accType =
      typeof s.accessoryType === "string" && (ACCESSORY_TYPES as string[]).includes(s.accessoryType)
        ? (s.accessoryType as AccessoryType)
        : undefined;

    mappedItems.push({
      itemId: e.itemId,
      snapshot: {
        name: s.name,
        category: s.category as Category,
        accessoryType: accType,
        colorName: s.colorName,
        colorHex: s.colorHex,
      },
    });
  }

  return {
    id: row.id,
    createdAt: toTimestamp(row.created_at),
    mode: row.mode as Mode,
    profileSnapshot,
    items: mappedItems,
    reason: row.reason,
    paletteNote: row.palette_note,
  };
}

// ---------- Baca semua data pengguna sekaligus ----------

export interface UserDataBundle {
  profile: StyleProfile;
  items: WardrobeItem[];
  outfits: SavedOutfit[];
  aiRequestsToday: number;
}

export async function fetchUserData(userId: string): Promise<DbResult<UserDataBundle>> {
  try {
    const supabase = createClient();

    let profileRes = await supabase
      .from("profiles")
      .select("user_id, segment, zodiac, undertone")
      .eq("user_id", userId)
      .maybeSingle();

    // Cadangan aman jika pemilik proyek belum sempat menjalankan ALTER TABLE kolom `segment`.
    if (profileRes.error && isMissingSegmentColumn(profileRes.error)) {
      profileRes = await supabase
        .from("profiles")
        .select("user_id, zodiac, undertone")
        .eq("user_id", userId)
        .maybeSingle();
    }

    const [itemsRes, outfitsRes, quotaRes] = await Promise.all([
      supabase
        .from("wardrobe_items")
        .select(
          "id, name, category, accessory_type, color_name, color_hex, note, photo, created_at",
        )
        .order("created_at", { ascending: true }),
      supabase
        .from("saved_outfits")
        .select("id, mode, profile_snapshot, items, reason, palette_note, created_at")
        .order("created_at", { ascending: false }),
      supabase.rpc("ai_requests_today"),
    ]);

    if (profileRes.error) return { ok: false, reason: classifyError(profileRes.error) };
    if (itemsRes.error) return { ok: false, reason: classifyError(itemsRes.error) };
    if (outfitsRes.error) return { ok: false, reason: classifyError(outfitsRes.error) };
    if (quotaRes.error) return { ok: false, reason: classifyError(quotaRes.error) };

    const items = ((itemsRes.data ?? []) as WardrobeItemRow[])
      .map(mapWardrobeRow)
      .filter((i): i is WardrobeItem => i !== null);

    const outfits = ((outfitsRes.data ?? []) as SavedOutfitRow[])
      .map(mapSavedOutfitRow)
      .filter((o): o is SavedOutfit => o !== null);

    const aiRequestsToday = typeof quotaRes.data === "number" ? quotaRes.data : 0;

    return {
      ok: true,
      data: {
        profile: mapProfileRow((profileRes.data as ProfileRow | null) ?? null),
        items,
        outfits,
        aiRequestsToday,
      },
    };
  } catch (err) {
    return { ok: false, reason: classifyError(err) };
  }
}

// Membaca ulang jumlah permintaan AI hari ini milik akun yang sedang masuk (zona WIB di database).
export async function fetchAiRequestsToday(): Promise<DbResult<number>> {
  try {
    const { data, error } = await createClient().rpc("ai_requests_today");
    if (error) return { ok: false, reason: classifyError(error) };
    return { ok: true, data: typeof data === "number" ? data : 0 };
  } catch (err) {
    return { ok: false, reason: classifyError(err) };
  }
}

// ---------- Profil Gaya ----------

export async function saveUserProfile(
  userId: string,
  profile: StyleProfile,
): Promise<DbResult<StyleProfile>> {
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("profiles")
      .upsert(
        {
          user_id: userId,
          segment: profile.segment ?? null,
          zodiac: profile.zodiac ?? null,
          undertone: profile.undertone ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      )
      .select("user_id, segment, zodiac, undertone")
      .single();

    if (error) {
      if (isMissingSegmentColumn(error)) {
        // Tetap simpan zodiak & undertone jika kolom segment belum dibuat di database.
        const fallback = await supabase
          .from("profiles")
          .upsert(
            {
              user_id: userId,
              zodiac: profile.zodiac ?? null,
              undertone: profile.undertone ?? null,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id" },
          )
          .select("user_id, zodiac, undertone")
          .single();
        if (fallback.error) return { ok: false, reason: classifyError(fallback.error) };
        return { ok: false, reason: "missing_segment_column" };
      }
      return { ok: false, reason: classifyError(error) };
    }
    return { ok: true, data: mapProfileRow(data as ProfileRow) };
  } catch (err) {
    return { ok: false, reason: classifyError(err) };
  }
}

// ---------- Lemari Pakaian ----------

export async function createWardrobeItem(
  draft: WardrobeItemDraft,
): Promise<DbResult<WardrobeItem>> {
  try {
    const { data, error } = await createClient()
      .from("wardrobe_items")
      .insert({
        name: draft.name,
        category: draft.category,
        accessory_type: draft.category === "aksesoris" ? (draft.accessoryType ?? "lainnya") : null,
        color_name: draft.colorName,
        color_hex: draft.colorHex,
        note: draft.note ?? null,
        photo: draft.photo ?? null,
      })
      .select("id, name, category, accessory_type, color_name, color_hex, note, photo, created_at")
      .single();

    if (error) return { ok: false, reason: classifyError(error) };
    const mapped = mapWardrobeRow(data as WardrobeItemRow);
    if (!mapped) return { ok: false, reason: "error" };
    return { ok: true, data: mapped };
  } catch (err) {
    return { ok: false, reason: classifyError(err) };
  }
}

// Menambahkan sekumpulan item contoh ke akun pengguna, menghormati sisa ruang menuju batas 40 item.
export async function createWardrobeBatch(
  drafts: WardrobeItemDraft[],
  existingCount: number,
): Promise<DbResult<WardrobeItem[]>> {
  const remaining = Math.max(0, MAX_ITEMS - existingCount);
  if (remaining === 0) return { ok: false, reason: "limit" };

  const slice = drafts.slice(0, remaining);
  try {
    const { data, error } = await createClient()
      .from("wardrobe_items")
      .insert(
        slice.map((d) => ({
          name: d.name,
          category: d.category,
          accessory_type: d.category === "aksesoris" ? (d.accessoryType ?? "lainnya") : null,
          color_name: d.colorName,
          color_hex: d.colorHex,
          note: d.note ?? null,
          photo: d.photo ?? null,
        })),
      )
      .select("id, name, category, accessory_type, color_name, color_hex, note, photo, created_at");

    if (error) return { ok: false, reason: classifyError(error) };
    const mapped = ((data ?? []) as WardrobeItemRow[])
      .map(mapWardrobeRow)
      .filter((i): i is WardrobeItem => i !== null);
    return { ok: true, data: mapped };
  } catch (err) {
    return { ok: false, reason: classifyError(err) };
  }
}

export async function updateWardrobeItem(
  id: string,
  draft: WardrobeItemDraft,
): Promise<DbResult<WardrobeItem>> {
  try {
    const { data, error } = await createClient()
      .from("wardrobe_items")
      .update({
        name: draft.name,
        category: draft.category,
        accessory_type: draft.category === "aksesoris" ? (draft.accessoryType ?? "lainnya") : null,
        color_name: draft.colorName,
        color_hex: draft.colorHex,
        note: draft.note ?? null,
        photo: draft.photo ?? null,
      })
      .eq("id", id)
      .select("id, name, category, accessory_type, color_name, color_hex, note, photo, created_at")
      .single();

    if (error) return { ok: false, reason: classifyError(error) };
    const mapped = mapWardrobeRow(data as WardrobeItemRow);
    if (!mapped) return { ok: false, reason: "error" };
    return { ok: true, data: mapped };
  } catch (err) {
    return { ok: false, reason: classifyError(err) };
  }
}

export async function removeWardrobeItem(id: string): Promise<DbResult<true>> {
  try {
    const { error } = await createClient().from("wardrobe_items").delete().eq("id", id);
    if (error) return { ok: false, reason: classifyError(error) };
    return { ok: true, data: true };
  } catch (err) {
    return { ok: false, reason: classifyError(err) };
  }
}

// Menghapus beberapa pakaian sekaligus milik pengguna yang sedang masuk.
export async function removeWardrobeItems(ids: string[]): Promise<DbResult<true>> {
  if (ids.length === 0) return { ok: true, data: true };
  try {
    const { error } = await createClient().from("wardrobe_items").delete().in("id", ids);
    if (error) return { ok: false, reason: classifyError(error) };
    return { ok: true, data: true };
  } catch (err) {
    return { ok: false, reason: classifyError(err) };
  }
}

// ---------- Outfit Tersimpan ----------

export interface NewSavedOutfitInput {
  mode: Mode;
  profileSnapshot: StyleProfile;
  items: SavedOutfit["items"];
  reason: string;
  paletteNote: string;
}

export async function createSavedOutfit(
  input: NewSavedOutfitInput,
): Promise<DbResult<SavedOutfit>> {
  try {
    const { data, error } = await createClient()
      .from("saved_outfits")
      .insert({
        mode: input.mode,
        profile_snapshot: input.profileSnapshot,
        items: input.items.slice(0, 12),
        reason: input.reason.slice(0, 600),
        palette_note: input.paletteNote.slice(0, 600),
      })
      .select("id, mode, profile_snapshot, items, reason, palette_note, created_at")
      .single();

    if (error) return { ok: false, reason: classifyError(error) };
    const mapped = mapSavedOutfitRow(data as SavedOutfitRow);
    if (!mapped) return { ok: false, reason: "error" };
    return { ok: true, data: mapped };
  } catch (err) {
    return { ok: false, reason: classifyError(err) };
  }
}

export async function removeSavedOutfit(id: string): Promise<DbResult<true>> {
  try {
    const { error } = await createClient().from("saved_outfits").delete().eq("id", id);
    if (error) return { ok: false, reason: classifyError(error) };
    return { ok: true, data: true };
  } catch (err) {
    return { ok: false, reason: classifyError(err) };
  }
}

