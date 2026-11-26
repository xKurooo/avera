"use client";

// Papan Outfit 2.5D Interaktif (Opsi B — tanpa library tambahan):
// - Manekin butik pahatan 2.5D netral gender dengan gradasi volume cahaya & bayangan.
// - Pakaian digambar mengikuti anatomi bahu, dada, pinggang, kepala, dan tungkai manekin
//   lengkap dengan lipatan kain (drape) dan kedalaman ruang 3D (translateZ).
// - Jika pakaian memiliki foto asli, pakaian tetap membungkus tubuh manekin dengan warnanya
//   ditambah lencana foto kaca melayang di sisi zona terkait (tidak menimpa badan secara kaku).
// - Bisa disentuh & digeser (atau digerakkan dengan mouse) untuk memutar sudut pandang 3D.

import { useId, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { Rotate3d } from "lucide-react";
import { copy } from "@/lib/copy";
import type { AccessoryType, Category } from "@/lib/types";

export interface BoardItem {
  id: string;
  name: string;
  category: Category;
  accessoryType?: AccessoryType;
  colorName: string;
  colorHex: string;
  photo?: string;
  deleted?: boolean;
}

interface OutfitBoardProps {
  items: BoardItem[];
  loading?: boolean;
  compact?: boolean;
}

interface PhotoBadgeSpec {
  x: number;
  y: number;
}

// Posisi lencana foto kecil di tepi manekin (agar foto terlihat jelas tanpa menutupi anatomi baju).
const PHOTO_BADGE_POS: Record<Category, PhotoBadgeSpec> = {
  hijab: { x: 80, y: 12 },
  atasan: { x: 82, y: 36 },
  bawahan: { x: 80, y: 66 },
  sepatu: { x: 80, y: 90 },
  aksesoris: { x: 18, y: 26 },
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export default function OutfitBoard({
  items,
  loading = false,
  compact = false,
}: OutfitBoardProps) {
  const uid = useId().replace(/:/g, "");
  const containerRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{ x: number; y: number; rotX: number; rotY: number } | null>(null);

  const [rotY, setRotY] = useState(0);
  const [rotX, setRotX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const interactive = !compact && !loading;

  const bawahan = items.find((i) => i.category === "bawahan");
  const atasan = items.find((i) => i.category === "atasan");
  const hijab = items.find((i) => i.category === "hijab");
  const sepatu = items.find((i) => i.category === "sepatu");
  const accessories = items.filter((i) => i.category === "aksesoris").slice(0, 3);

  // Menempatkan aksesoris pada slot anatomi yang berbeda agar tidak bertumpuk.
  const accessorySlots: { item: BoardItem; slot: AccessoryType }[] = [];
  const usedSlots = new Set<AccessoryType>();
  const slotOrder: AccessoryType[] = ["kalung", "jam", "cincin", "lainnya"];

  for (const acc of accessories) {
    const preferred: AccessoryType = acc.accessoryType ?? "lainnya";
    const chosen = !usedSlots.has(preferred)
      ? preferred
      : (slotOrder.find((s) => !usedSlots.has(s)) ?? "lainnya");
    usedSlots.add(chosen);
    accessorySlots.push({ item: acc, slot: chosen });
  }

  // Daftar item berfoto untuk ditampilkan sebagai gelembung pratinjau melayang di samping manekin.
  const photoItems = items.filter((i) => Boolean(i.photo));

  // ---------- Interaksi Sentuh & Geser 2.5D ----------

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    // Abaikan jika mengetuk tombol reset sudut.
    if ((e.target as HTMLElement).closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = { x: e.clientX, y: e.clientY, rotX, rotY };
    setIsDragging(true);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;

    if (dragStartRef.current) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      setRotY(clamp(dragStartRef.current.rotY + dx * 0.24, -28, 28));
      setRotX(clamp(dragStartRef.current.rotX - dy * 0.14, -14, 14));
      return;
    }

    // Untuk mouse di desktop: miringkan halus mengikuti posisi kursor.
    if (e.pointerType === "mouse") {
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      setRotY(clamp(nx * 36, -20, 20));
      setRotX(clamp(-ny * 18, -10, 10));
    }
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (dragStartRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Aman diabaikan bila pointer sudah lepas.
      }
      dragStartRef.current = null;
      setIsDragging(false);
    }
  };

  const handlePointerLeave = (e: PointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (e.pointerType === "mouse" && !dragStartRef.current) {
      setRotX(0);
      setRotY(0);
    }
  };

  const resetAngle = () => {
    setRotX(0);
    setRotY(0);
  };

  const isTilted = Math.abs(rotX) > 1 || Math.abs(rotY) > 1;
  const sheenX = 50 + rotY * 1.4;
  const sheenY = 38 - rotX * 1.6;

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerLeave}
      style={{ perspective: "920px" }}
      className={`relative mx-auto aspect-[1/2] w-full select-none overflow-hidden rounded-[24px] border border-ivory/35 bg-ivory/15 ${
        compact ? "max-w-[150px]" : "max-w-[280px]"
      } ${interactive ? "cursor-grab touch-none active:cursor-grabbing" : ""} ${
        loading ? "shimmer" : ""
      }`}
    >
      {/* Panggung 3D yang berputar mengikuti sentuhan/mouse */}
      <div
        role="img"
        aria-label={copy.ideas.boardLabel}
        style={{
          transform: interactive
            ? `rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`
            : undefined,
          transformStyle: "preserve-3d",
          transition: isDragging ? "none" : "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
        className="relative h-full w-full"
      >
        {/* Lapisan -1 (Kedalaman belakang): Aura hangat senja & bayangan panggung bawah */}
        <div
          aria-hidden="true"
          style={{ transform: "translateZ(-26px)" }}
          className="pointer-events-none absolute inset-0"
        >
          <div className="absolute left-1/2 top-[24%] h-[42%] w-[78%] -translate-x-1/2 rounded-full bg-olive/45 blur-2xl" />
          <div className="absolute left-1/2 top-[56%] h-[38%] w-[74%] -translate-x-1/2 rounded-full bg-batter/55 blur-2xl" />
          <div className="absolute bottom-[3%] left-1/2 h-[6%] w-[62%] -translate-x-1/2 rounded-full bg-cocoa/35 blur-md" />
        </div>

        {/* Lapisan 0: Tubuh Manekin Butik Pahatan 2.5D */}
        <svg
          viewBox="0 0 220 440"
          fill="none"
          aria-hidden="true"
          style={{ transform: "translateZ(0px)" }}
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <defs>
            {/* Gradasi pencahayaan 3D tubuh manekin */}
            <linearGradient id={`${uid}-body`} x1="0%" y1="0%" x2="100%" y2="15%">
              <stop offset="0%" stopColor="var(--ivory)" stopOpacity="0.95" />
              <stop offset="58%" stopColor="var(--batter)" stopOpacity="0.88" />
              <stop offset="100%" stopColor="var(--caramel)" stopOpacity="0.52" />
            </linearGradient>
            <linearGradient id={`${uid}-limb`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="var(--ivory)" stopOpacity="0.9" />
              <stop offset="65%" stopColor="var(--batter)" stopOpacity="0.8" />
              <stop offset="100%" stopColor="var(--caramel)" stopOpacity="0.48" />
            </linearGradient>
            <linearGradient id={`${uid}-stand`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="var(--caramel)" stopOpacity="0.7" />
              <stop offset="50%" stopColor="var(--ivory)" stopOpacity="0.85" />
              <stop offset="100%" stopColor="var(--cocoa)" stopOpacity="0.65" />
            </linearGradient>
          </defs>

          {/* Panggung & tiang penyangga manekin butik di bagian bawah */}
          <ellipse
            cx="110"
            cy="420"
            rx="46"
            ry="8"
            fill={`url(#${uid}-stand)`}
            stroke="rgba(68, 45, 28, 0.35)"
            strokeWidth="1.2"
          />
          <rect x="107" y="218" width="6" height="200" rx="3" fill={`url(#${uid}-stand)`} opacity="0.55" />

          {/* Kepala & dagu bervolume */}
          <ellipse
            cx="110"
            cy="44"
            rx="21"
            ry="27"
            fill={`url(#${uid}-body)`}
            stroke="rgba(68, 45, 28, 0.32)"
            strokeWidth="1.4"
          />
          {/* Garis kontur halus tengah wajah manekin butik */}
          {!hijab && (
            <path
              d="M110 20 C112 36 112 52 110 68"
              stroke="rgba(68, 45, 28, 0.14)"
              strokeWidth="1.1"
              strokeLinecap="round"
            />
          )}

          {/* Leher & cincin kayu leher manekin */}
          <path
            d="M101 69 L119 69 L121 86 C115 90 105 90 99 86 Z"
            fill={`url(#${uid}-limb)`}
            stroke="rgba(68, 45, 28, 0.28)"
            strokeWidth="1.3"
          />

          {/* Lengan kiri dan kanan proporsional */}
          <path
            d="M64 94 C52 98 44 114 40 152 L36 204 C35 211 43 213 46 206 L55 158 L66 118 Z"
            fill={`url(#${uid}-limb)`}
            stroke="rgba(68, 45, 28, 0.28)"
            strokeWidth="1.3"
          />
          <path
            d="M156 94 C168 98 176 114 180 152 L184 204 C185 211 177 213 174 206 L165 158 L154 118 Z"
            fill={`url(#${uid}-limb)`}
            stroke="rgba(68, 45, 28, 0.28)"
            strokeWidth="1.3"
          />

          {/* Tungkai kaki kiri dan kanan */}
          <path
            d="M78 214 L106 214 L102 378 C101 384 85 384 84 378 Z"
            fill={`url(#${uid}-limb)`}
            stroke="rgba(68, 45, 28, 0.26)"
            strokeWidth="1.3"
          />
          <path
            d="M114 214 L142 214 L136 378 C135 384 119 384 118 378 Z"
            fill={`url(#${uid}-limb)`}
            stroke="rgba(68, 45, 28, 0.26)"
            strokeWidth="1.3"
          />

          {/* Torso manekin butik netral gender (bahu melengkung, dada & pinggang halus) */}
          <path
            d="M64 92 C78 82 96 82 110 84 C124 82 142 82 156 92 L148 156 C145 178 143 196 144 216 C122 222 98 222 76 216 C77 196 75 178 72 156 Z"
            fill={`url(#${uid}-body)`}
            stroke="rgba(68, 45, 28, 0.3)"
            strokeWidth="1.4"
          />
          {/* Jahitan konstruksi tengah manekin butik */}
          <path
            d="M110 86 L110 218 M76 142 Q110 148 144 142"
            stroke="rgba(68, 45, 28, 0.14)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
        </svg>

        {/* Lapisan 1 (translateZ 10px): Bawahan membungkus pinggang & tungkai manekin */}
        {bawahan && (
          <svg
            viewBox="0 0 220 440"
            fill="none"
            aria-hidden="true"
            style={{ transform: "translateZ(10px)" }}
            className={`pointer-events-none absolute inset-0 h-full w-full ${
              bawahan.deleted ? "opacity-55" : ""
            }`}
          >
            <defs>
              <linearGradient id={`${uid}-bot-shade`} x1="0%" y1="0%" x2="100%" y2="10%">
                <stop offset="0%" stopColor="rgba(255,255,255,0.22)" />
                <stop offset="50%" stopColor="rgba(255,255,255,0)" />
                <stop offset="100%" stopColor="rgba(0,0,0,0.22)" />
              </linearGradient>
            </defs>
            <title>{`${bawahan.name} (${bawahan.colorName})`}</title>
            {/* Bayangan jatuh bawahan ke mata kaki */}
            <ellipse cx="92" cy="378" rx="14" ry="4" fill="rgba(68, 45, 28, 0.25)" />
            <ellipse cx="128" cy="378" rx="14" ry="4" fill="rgba(68, 45, 28, 0.25)" />
            {/* Siluet celana/kulot proporsional membungkus pinggang dan kaki */}
            <path
              d="M74 204 Q110 210 146 204 L152 374 Q128 380 113 374 L110 248 L107 374 Q92 380 68 374 Z"
              fill={bawahan.colorHex}
              stroke="var(--ivory)"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path
              d="M74 204 Q110 210 146 204 L152 374 Q128 380 113 374 L110 248 L107 374 Q92 380 68 374 Z"
              fill={`url(#${uid}-bot-shade)`}
            />
            {/* Ban pinggang, saku, dan garis lipatan tengah kain (pleats) */}
            <path
              d="M75 215 Q110 221 145 215 M90 222 L90 366 M130 222 L130 366 M76 220 Q84 234 75 242 M144 220 Q136 234 145 242"
              stroke="rgba(248, 241, 227, 0.42)"
              strokeWidth="1.1"
              strokeLinecap="round"
            />
          </svg>
        )}

        {/* Lapisan 2 (translateZ 18px): Atasan membungkus bahu, lengan, dan torso manekin */}
        {atasan && (
          <svg
            viewBox="0 0 220 440"
            fill="none"
            aria-hidden="true"
            style={{ transform: "translateZ(18px)" }}
            className={`pointer-events-none absolute inset-0 h-full w-full ${
              atasan.deleted ? "opacity-55" : ""
            }`}
          >
            <defs>
              <linearGradient id={`${uid}-top-shade`} x1="0%" y1="0%" x2="100%" y2="20%">
                <stop offset="0%" stopColor="rgba(255,255,255,0.26)" />
                <stop offset="48%" stopColor="rgba(255,255,255,0.02)" />
                <stop offset="100%" stopColor="rgba(0,0,0,0.24)" />
              </linearGradient>
            </defs>
            <title>{`${atasan.name} (${atasan.colorName})`}</title>
            {/* Bayangan jatuh keliman baju di atas bawahan */}
            <path
              d="M70 218 Q110 228 150 218"
              stroke="rgba(68, 45, 28, 0.28)"
              strokeWidth="5"
              strokeLinecap="round"
            />
            {/* Potongan baju membungkus bahu dan lengan manekin */}
            <path
              d="M95 82 Q110 95 125 82 C142 84 156 90 165 102 L183 166 L165 172 L151 124 L151 216 Q110 224 69 216 L69 124 L55 172 L37 166 L55 102 C64 90 78 84 95 82 Z"
              fill={atasan.colorHex}
              stroke="var(--ivory)"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path
              d="M95 82 Q110 95 125 82 C142 84 156 90 165 102 L183 166 L165 172 L151 124 L151 216 Q110 224 69 216 L69 124 L55 172 L37 166 L55 102 C64 90 78 84 95 82 Z"
              fill={`url(#${uid}-top-shade)`}
            />
            {/* Detail kerah, jahitan bahu, dan lipatan kain halus */}
            <path
              d="M92 84 Q110 102 128 84 M69 124 L59 102 M151 124 L161 102 M96 176 Q92 198 95 215 M124 182 Q127 200 124 215"
              stroke="rgba(248, 241, 227, 0.45)"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </svg>
        )}

        {/* Lapisan 3 (translateZ 20px): Sepatu 3D di ujung tungkai manekin */}
        {sepatu && (
          <svg
            viewBox="0 0 220 440"
            fill="none"
            aria-hidden="true"
            style={{ transform: "translateZ(20px)" }}
            className={`pointer-events-none absolute inset-0 h-full w-full ${
              sepatu.deleted ? "opacity-55" : ""
            }`}
          >
            <title>{`${sepatu.name} (${sepatu.colorName})`}</title>
            {/* Sepatu kiri */}
            <path
              d="M78 374 L103 374 L105 396 C105 402 68 404 68 396 C68 388 75 384 78 374 Z"
              fill={sepatu.colorHex}
              stroke="var(--ivory)"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path
              d="M68 397 Q86 402 105 397"
              stroke="var(--ivory)"
              strokeWidth="3"
              strokeLinecap="round"
            />
            {/* Sepatu kanan */}
            <path
              d="M117 374 L142 374 C145 384 152 388 152 396 C152 404 115 402 115 396 Z"
              fill={sepatu.colorHex}
              stroke="var(--ivory)"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path
              d="M115 397 Q134 402 152 397"
              stroke="var(--ivory)"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
        )}

        {/* Lapisan 4 (translateZ 24px): Hijab membungkus kepala dan menyampir ke bahu */}
        {hijab && (
          <svg
            viewBox="0 0 220 440"
            fill="none"
            aria-hidden="true"
            style={{ transform: "translateZ(24px)" }}
            className={`pointer-events-none absolute inset-0 h-full w-full ${
              hijab.deleted ? "opacity-55" : ""
            }`}
          >
            <defs>
              <linearGradient id={`${uid}-hijab-shade`} x1="0%" y1="0%" x2="100%" y2="25%">
                <stop offset="0%" stopColor="rgba(255,255,255,0.25)" />
                <stop offset="55%" stopColor="rgba(255,255,255,0)" />
                <stop offset="100%" stopColor="rgba(0,0,0,0.22)" />
              </linearGradient>
            </defs>
            <title>{`${hijab.name} (${hijab.colorName})`}</title>
            {/* Kain hijab menyampir di atas kerah & bahu */}
            <path
              d="M110 12 C84 12 74 34 73 62 C72 82 66 94 64 104 C82 118 104 122 126 116 C142 112 152 104 154 94 C148 80 147 64 147 56 C146 32 136 12 110 12 Z"
              fill={hijab.colorHex}
              stroke="var(--ivory)"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path
              d="M110 12 C84 12 74 34 73 62 C72 82 66 94 64 104 C82 118 104 122 126 116 C142 112 152 104 154 94 C148 80 147 64 147 56 C146 32 136 12 110 12 Z"
              fill={`url(#${uid}-hijab-shade)`}
            />
            {/* Bukaan wajah manekin di dalam hijab */}
            <ellipse
              cx="110"
              cy="46"
              rx="17.5"
              ry="22"
              fill={`url(#${uid}-body)`}
              stroke="rgba(248, 241, 227, 0.7)"
              strokeWidth="1.4"
            />
            {/* Lipatan pashmina lembut di leher dan dada atas */}
            <path
              d="M84 72 Q110 86 136 70 M76 92 Q112 108 144 88"
              stroke="rgba(248, 241, 227, 0.5)"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
          </svg>
        )}

        {/* Lapisan 5 (translateZ 28px): Aksesoris pada titik anatomi (leher, pergelangan, jari, dada) */}
        {accessorySlots.length > 0 && (
          <svg
            viewBox="0 0 220 440"
            fill="none"
            aria-hidden="true"
            style={{ transform: "translateZ(28px)" }}
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            {accessorySlots.map(({ item, slot }) => {
              if (slot === "kalung") {
                return (
                  <g key={item.id} opacity={item.deleted ? 0.55 : 1}>
                    <title>{`${item.name} (${item.colorName})`}</title>
                    <path
                      d="M93 86 Q110 112 127 86"
                      stroke="var(--ivory)"
                      strokeWidth="3.6"
                      strokeLinecap="round"
                    />
                    <path
                      d="M93 86 Q110 112 127 86"
                      stroke={item.colorHex}
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    <circle
                      cx="110"
                      cy="104"
                      r="4.5"
                      fill={item.colorHex}
                      stroke="var(--ivory)"
                      strokeWidth="1.4"
                    />
                  </g>
                );
              }
              if (slot === "jam") {
                return (
                  <g key={item.id} opacity={item.deleted ? 0.55 : 1}>
                    <title>{`${item.name} (${item.colorName})`}</title>
                    <rect
                      x="33"
                      y="186"
                      width="15"
                      height="8"
                      rx="3"
                      fill={item.colorHex}
                      stroke="var(--ivory)"
                      strokeWidth="1.3"
                    />
                    <circle
                      cx="40.5"
                      cy="190"
                      r="5.5"
                      fill="var(--ivory)"
                      stroke={item.colorHex}
                      strokeWidth="2.2"
                    />
                  </g>
                );
              }
              if (slot === "cincin") {
                return (
                  <g key={item.id} opacity={item.deleted ? 0.55 : 1}>
                    <title>{`${item.name} (${item.colorName})`}</title>
                    <circle
                      cx="180"
                      cy="205"
                      r="4.5"
                      fill={item.colorHex}
                      stroke="var(--ivory)"
                      strokeWidth="1.5"
                    />
                  </g>
                );
              }
              return (
                <g key={item.id} opacity={item.deleted ? 0.55 : 1}>
                  <title>{`${item.name} (${item.colorName})`}</title>
                  <circle
                    cx="132"
                    cy="122"
                    r="6"
                    fill={item.colorHex}
                    stroke="var(--ivory)"
                    strokeWidth="1.6"
                  />
                </g>
              );
            })}
          </svg>
        )}

        {/* Lapisan 6 (translateZ 34px): Gelembung foto asli melayang di samping zona tubuh (jika item berfoto) */}
        {!compact &&
          photoItems.map((item) => {
            const pos = PHOTO_BADGE_POS[item.category];
            return (
              <div
                key={`photo-${item.id}`}
                title={`${item.name} (${item.colorName})`}
                style={{
                  left: `${pos.x}%`,
                  top: `${pos.y}%`,
                  transform: "translate(-50%, -50%) translateZ(34px)",
                }}
                className={`pointer-events-none absolute h-12 w-12 overflow-hidden rounded-2xl border-2 border-ivory shadow-lg ${
                  item.deleted ? "opacity-55" : ""
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.photo} alt={item.name} className="h-full w-full object-cover" />
              </div>
            );
          })}

        {/* Lapisan pantulan cahaya kaca dinamis saat manekin diputar */}
        {interactive && (
          <div
            aria-hidden="true"
            style={{
              background: `radial-gradient(circle at ${sheenX.toFixed(1)}% ${sheenY.toFixed(1)}%, rgba(248, 241, 227, 0.24), transparent 62%)`,
              transform: "translateZ(38px)",
            }}
            className="pointer-events-none absolute inset-0"
          />
        )}
      </div>

      {/* Petunjuk putar & tombol kembalikan posisi pada papan penuh */}
      {interactive && (
        <>
          {isTilted && (
            <button
              type="button"
              onClick={resetAngle}
              aria-label={copy.ideas.boardResetAngle}
              title={copy.ideas.boardResetAngle}
              className="absolute right-2 top-2 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-ivory/40 bg-cocoa/70 text-ivory backdrop-blur-sm hover:bg-cocoa on-dark"
            >
              <Rotate3d size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-3 bottom-2 z-10 flex items-center justify-center gap-1.5 rounded-full bg-cocoa/55 px-2.5 py-1 text-[11px] font-medium text-ivory backdrop-blur-sm"
          >
            <Rotate3d size={13} strokeWidth={1.75} />
            <span>{copy.ideas.boardRotateHint}</span>
          </div>
        </>
      )}
    </div>
  );
}
