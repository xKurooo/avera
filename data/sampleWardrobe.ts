// Data contoh untuk mencoba AVÉRA sesuai segmen gaya pengguna (Pria, Wanita, atau Wanita Berhijab).
// Kode warna diambil dari colors.json (basicColors) berdasarkan nama warna.

import colors from "./colors.json";
import type { AccessoryType, Category, StyleSegment, WardrobeItemDraft } from "@/lib/types";

interface SampleEntry {
  name: string;
  category: Category;
  accessoryType?: AccessoryType;
  colorName: string;
  note?: string;
}

const SAMPLE_BY_SEGMENT: Record<StyleSegment, SampleEntry[]> = {
  pria: [
    { name: "Kemeja linen krem", category: "atasan", colorName: "Krem", note: "regular fit" },
    { name: "Kaus polos putih", category: "atasan", colorName: "Putih", note: "boxy heavyweight" },
    { name: "Kemeja flanel marun", category: "atasan", colorName: "Marun", note: "lengan panjang" },
    { name: "Kemeja oxford biru muda", category: "atasan", colorName: "Biru Muda", note: "kerah rapi" },
    { name: "Celana bahan hitam", category: "bawahan", colorName: "Hitam", note: "potongan lurus" },
    { name: "Celana chino cokelat", category: "bawahan", colorName: "Cokelat", note: "slim tapered" },
    { name: "Jeans biru", category: "bawahan", colorName: "Biru", note: "straight fit" },
    { name: "Celana kargo hijau", category: "bawahan", colorName: "Hijau", note: "relaxed fit" },
    { name: "Sneakers putih", category: "sepatu", colorName: "Putih", note: "kanvas" },
    { name: "Loafers cokelat", category: "sepatu", colorName: "Cokelat", note: "kulit" },
    { name: "Jam tangan perak", category: "aksesoris", accessoryType: "jam", colorName: "Perak" },
    { name: "Cincin perak minimalis", category: "aksesoris", accessoryType: "cincin", colorName: "Perak" },
  ],
  wanita: [
    { name: "Blus linen krem", category: "atasan", colorName: "Krem", note: "potongan santai" },
    { name: "Kaus rib putih", category: "atasan", colorName: "Putih", note: "fitted rapi" },
    { name: "Kardigan rajut merah muda", category: "atasan", colorName: "Merah Muda", note: "rajut lembut" },
    { name: "Kemeja satin biru muda", category: "atasan", colorName: "Biru Muda", note: "loose fit" },
    { name: "Celana kulot cokelat", category: "bawahan", colorName: "Cokelat", note: "high-waist" },
    { name: "Rok midi plisket hitam", category: "bawahan", colorName: "Hitam", note: "potongan A-line" },
    { name: "Jeans biru", category: "bawahan", colorName: "Biru", note: "high-waist straight" },
    { name: "Celana bahan krem", category: "bawahan", colorName: "Krem", note: "wide leg" },
    { name: "Sneakers putih", category: "sepatu", colorName: "Putih", note: "kanvas" },
    { name: "Flat shoes marun", category: "sepatu", colorName: "Marun", note: "mary jane" },
    { name: "Jam tangan emas", category: "aksesoris", accessoryType: "jam", colorName: "Emas" },
    { name: "Kalung emas tipis", category: "aksesoris", accessoryType: "kalung", colorName: "Emas" },
  ],
  hijab: [
    { name: "Tunik linen krem", category: "atasan", colorName: "Krem", note: "lengan panjang longgar" },
    { name: "Kemeja katun putih", category: "atasan", colorName: "Putih", note: "oversize lengan panjang" },
    { name: "Blus panjang marun", category: "atasan", colorName: "Marun", note: "lengan panjang" },
    { name: "Celana kulot cokelat", category: "bawahan", colorName: "Cokelat", note: "kulot longgar" },
    { name: "Rok panjang hitam", category: "bawahan", colorName: "Hitam", note: "maxi A-line" },
    { name: "Jeans longgar biru", category: "bawahan", colorName: "Biru", note: "wide leg" },
    { name: "Pashmina krem", category: "hijab", colorName: "Krem", note: "pashmina ceruti" },
    { name: "Hijab segi empat hijau", category: "hijab", colorName: "Hijau", note: "voal" },
    { name: "Pashmina hitam", category: "hijab", colorName: "Hitam", note: "jersey" },
    { name: "Sneakers putih", category: "sepatu", colorName: "Putih", note: "kanvas" },
    { name: "Loafers cokelat", category: "sepatu", colorName: "Cokelat", note: "tertutup rapi" },
    { name: "Jam tangan emas", category: "aksesoris", accessoryType: "jam", colorName: "Emas" },
  ],
};

export function buildSampleWardrobeDrafts(segment: StyleSegment = "pria"): WardrobeItemDraft[] {
  const list = SAMPLE_BY_SEGMENT[segment];
  return list.flatMap((entry) => {
    const color = colors.basicColors.find((c) => c.name === entry.colorName);
    if (!color) return [];
    return [
      {
        name: entry.name,
        category: entry.category,
        accessoryType: entry.accessoryType,
        colorName: color.name,
        colorHex: color.hex,
        note: entry.note,
      },
    ];
  });
}
