"use client";

// Tab Ide Outfit: meminta AI memilih satu outfit harian dari lemari pengguna,
// menampilkannya di Manekin 3D di dalam kartu Liquid Glass bening, dan menyimpannya ke database.

import { useState } from "react";
import {
  ArrowUpRight,
  Bookmark,
  Check,
  Columns2,
  Droplet,
  Footprints,
  Gem,
  Info,
  LoaderCircle,
  Palette,
  RefreshCw,
  Shirt,
  Sparkles,
  Watch,
} from "lucide-react";
import OutfitBoard from "@/components/OutfitBoard";
import type { BoardItem } from "@/components/OutfitBoard";
import { copy } from "@/lib/copy";
import { AI_DAILY_LIMIT } from "@/lib/limits";
import { availableModes, buildPalette, isLightColor } from "@/lib/palette";
import { CATEGORIES } from "@/lib/types";
import type {
  GeneratedOutfit,
  Mode,
  OutfitErrorResponse,
  OutfitRequestBody,
  OutfitSuccessResponse,
  StyleProfile,
  WardrobeItem,
} from "@/lib/types";

interface OutfitIdeasProps {
  items: WardrobeItem[];
  profile: StyleProfile;
  mode: Mode | null;
  usedToday: number;
  onOutfitGenerated: () => void;
  onChangeMode: (next: Mode) => void;
  onSaveOutfit: (outfit: GeneratedOutfit, mode: Mode) => Promise<boolean>;
  onOpenWardrobe: () => void;
  onOpenProfile: () => void;
  onOpenPalette: () => void;
}

const MODES: Mode[] = ["zodiak", "undertone", "kombinasi"];

function CategoryIcon({
  item,
  className,
}: {
  item: Pick<WardrobeItem, "category" | "accessoryType">;
  className: string;
}) {
  const props = { size: 22, strokeWidth: 1.5, className, "aria-hidden": true } as const;
  if (item.category === "aksesoris" && item.accessoryType === "jam") return <Watch {...props} />;
  switch (item.category) {
    case "atasan":
      return <Shirt {...props} />;
    case "bawahan":
      return <Columns2 {...props} />;
    case "hijab":
      return <Droplet {...props} />;
    case "sepatu":
      return <Footprints {...props} />;
    default:
      return <Gem {...props} />;
  }
}

export default function OutfitIdeas({
  items,
  profile,
  mode,
  usedToday,
  onOutfitGenerated,
  onChangeMode,
  onSaveOutfit,
  onOpenWardrobe,
  onOpenProfile,
  onOpenPalette,
}: OutfitIdeasProps) {
  const [loading, setLoading] = useState(false);
  const [savingOutfit, setSavingOutfit] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<GeneratedOutfit | null>(null);
  const [savedCurrent, setSavedCurrent] = useState(false);
  const [history, setHistory] = useState<string[][]>([]);

  const available = availableModes(profile);
  const needsHijab = profile.segment === "hijab";
  const eligibleItems = needsHijab ? items : items.filter((i) => i.category !== "hijab");
  const hasTop = eligibleItems.some((i) => i.category === "atasan");
  const hasBottom = eligibleItems.some((i) => i.category === "bawahan");
  const hasHijab = eligibleItems.some((i) => i.category === "hijab");
  const wardrobeReady = hasTop && hasBottom && (!needsHijab || hasHijab);
  const quotaReached = usedToday >= AI_DAILY_LIMIT;

  const activePalette = mode ? buildPalette(mode, profile) : [];

  const lockHintFor = (m: Mode): string => {
    if (m === "zodiak") return copy.profile.modeLockedZodiac;
    if (m === "undertone") return copy.profile.modeLockedUndertone;
    return copy.profile.modeLocked;
  };

  const wardrobeMissingText = (): string => {
    if (!hasTop && !hasBottom) return copy.ideas.wardrobeIncomplete;
    if (!hasTop) return copy.ideas.missingTopsOnly;
    if (!hasBottom) return copy.ideas.missingBottomsOnly;
    return copy.ideas.missingHijabOnly;
  };

  const requestOutfit = async (previousOutfits: string[][]) => {
    if (!mode || !wardrobeReady) return;

    if (quotaReached) {
      setErrorMessage(copy.ideas.quotaReached);
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    const requestBody: OutfitRequestBody = {
      mode,
      profile,
      palette: activePalette,
      wardrobe: eligibleItems.map((item) => ({
        id: item.id,
        name: item.name,
        category: item.category,
        accessoryType: item.accessoryType,
        colorName: item.colorName,
        colorHex: item.colorHex,
        note: item.note,
      })),
      previousOutfits: previousOutfits.slice(-8),
    };

    try {
      const response = await fetch("/api/outfit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });

      const data = (await response.json()) as OutfitSuccessResponse | OutfitErrorResponse;
      if (!response.ok || !("outfit" in data)) {
        if (response.status === 429) {
          onOutfitGenerated();
        }
        const message =
          "error" in data && data.error?.message ? data.error.message : copy.ideas.aiFailed;
        setErrorMessage(message);
        return;
      }

      onOutfitGenerated();
      setResult(data.outfit);
      setSavedCurrent(false);
      setHistory((prev) => [...prev, data.outfit.itemIds]);
    } catch {
      setErrorMessage(copy.ideas.aiFailed);
    } finally {
      setLoading(false);
    }
  };

  const selectedItems: WardrobeItem[] = result
    ? result.itemIds
        .map((id) => items.find((i) => i.id === id))
        .filter((i): i is WardrobeItem => Boolean(i))
        .sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category))
    : [];

  const boardItems: BoardItem[] = selectedItems.map((item) => ({
    id: item.id,
    name: item.name,
    category: item.category,
    accessoryType: item.accessoryType,
    colorName: item.colorName,
    colorHex: item.colorHex,
    photo: item.photo,
  }));

  const handleSave = async () => {
    if (!result || !mode || savedCurrent || savingOutfit) return;
    setSavingOutfit(true);
    try {
      if (await onSaveOutfit(result, mode)) {
        setSavedCurrent(true);
      }
    } finally {
      setSavingOutfit(false);
    }
  };

  return (
    <section className="rise-in space-y-6">
      {/* Kepala tab + pemilih mode (3 chip kaca) */}
      <div className="glass-2 rounded-[32px] p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="font-serif text-[32px] leading-tight sm:text-[44px]">
              {copy.ideas.title} <em className="text-caramel">{copy.ideas.titleItalic}</em>
            </h1>
          </div>
          <p className="label-caps pb-1" aria-live="polite">
            {copy.ideas.quotaStatus(usedToday, AI_DAILY_LIMIT)}
          </p>
        </div>

        <div
          role="radiogroup"
          aria-label={copy.ideas.modeLabel}
          className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3"
        >
          {MODES.map((m) => {
            const enabled = available[m];
            const selected = mode === m && enabled;
            return (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-disabled={!enabled || loading}
                onClick={() => {
                  if (enabled && !loading) onChangeMode(m);
                }}
                className={`flex min-h-[56px] flex-col justify-center rounded-[20px] border px-4 py-3 text-left transition-colors ${
                  selected
                    ? "border-cocoa bg-cocoa text-ivory on-dark"
                    : enabled
                      ? "card-flat text-cocoa hover:bg-ivory/75"
                      : "card-flat cursor-not-allowed text-cocoa opacity-60"
                }`}
              >
                <span className="font-semibold">{copy.modes[m]}</span>
                {!enabled && <span className="mt-0.5 text-xs">{lockHintFor(m)}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Keadaan 1: Profil gaya belum diisi */}
      {!mode && (
        <div className="glass-2 flex flex-col items-center rounded-[32px] p-8 text-center">
          <span className="icon-orb flex h-12 w-12 items-center justify-center rounded-full">
            <Sparkles size={22} strokeWidth={1.5} aria-hidden="true" />
          </span>
          <p className="mt-4 font-serif text-2xl">{copy.ideas.missingProfileTitle}</p>
          <p className="mt-1 max-w-md">{copy.ideas.missingProfileBody}</p>
          <button type="button" className="btn-primary mt-5" onClick={onOpenProfile}>
            {copy.buttons.openProfile}
            <ArrowUpRight size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Keadaan 2: Lemari belum lengkap sesuai segmen */}
      {mode && !wardrobeReady && (
        <div className="glass-2 flex flex-col items-center rounded-[32px] p-8 text-center">
          <span className="icon-orb flex h-12 w-12 items-center justify-center rounded-full">
            <Shirt size={22} strokeWidth={1.5} aria-hidden="true" />
          </span>
          <p className="mt-4 font-serif text-2xl max-w-lg">{wardrobeMissingText()}</p>
          <button type="button" className="btn-primary mt-5" onClick={onOpenWardrobe}>
            {copy.buttons.openWardrobe}
            <ArrowUpRight size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Keadaan 3: Kartu utama Liquid Glass Bening ala referensi + Manekin 3D */}
      {mode && wardrobeReady && (
        <div className="glass-2 rounded-[32px] p-6 sm:p-8">
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[280px_1fr] lg:gap-8">
            <div className="flex flex-col items-center">
              <OutfitBoard
                items={loading ? [] : boardItems}
                segment={profile.segment ?? "pria"}
                loading={loading}
              />
            </div>

            <div className="flex min-h-full flex-col justify-between space-y-5">
              {loading && (
                <div role="status" aria-live="polite" className="py-8">
                  <div className="flex items-center gap-3">
                    <LoaderCircle
                      size={24}
                      strokeWidth={1.75}
                      className="animate-spin text-caramel"
                      aria-hidden="true"
                    />
                    <p className="font-serif text-2xl sm:text-[28px]">{copy.ideas.loading}</p>
                  </div>
                  <p className="mt-2 text-sm opacity-85">{copy.ideas.privacyNote}</p>
                </div>
              )}

              {!loading && errorMessage && (
                <div role="alert" className="card-flat rounded-[22px] p-5">
                  <p className="font-medium text-danger">{errorMessage}</p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    {!quotaReached && (
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => requestOutfit(history)}
                      >
                        <RefreshCw size={18} strokeWidth={1.5} aria-hidden="true" />
                        {copy.buttons.retry}
                      </button>
                    )}
                    <button type="button" onClick={onOpenPalette} className="btn-secondary">
                      {copy.buttons.openPalette}
                    </button>
                  </div>
                </div>
              )}

              {!loading && !result && !errorMessage && (
                <div className="py-4">
                  <div className="flex items-center gap-2">
                    <span className="label-caps">{copy.modes[mode]}</span>
                    <span className="h-1.5 w-1.5 rounded-full bg-caramel" aria-hidden="true" />
                  </div>
                  <p className="mt-1.5 font-serif text-3xl sm:text-[36px] leading-tight">
                    {copy.ideas.initialTitle}
                  </p>
                  <p className="mt-2 max-w-md opacity-90">{copy.ideas.initialBody}</p>

                  <hr className="glass-divider my-6 border-t" />

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={quotaReached}
                      onClick={() => requestOutfit([])}
                    >
                      {copy.buttons.generateOutfit}
                      <ArrowUpRight size={18} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                  <p className="mt-3 text-xs opacity-80">
                    {quotaReached
                      ? copy.ideas.quotaReached
                      : copy.ideas.quotaStatus(usedToday, AI_DAILY_LIMIT)}
                  </p>
                </div>
              )}

              {!loading && result && (
                <div className="space-y-5">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="label-caps">{copy.ideas.selectedItemsLabel}</p>
                      <span className="h-1.5 w-1.5 rounded-full bg-caramel" aria-hidden="true" />
                    </div>
                    <ul className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {selectedItems.map((item) => {
                        const light = isLightColor(item.colorHex);
                        const subLabel =
                          item.category === "aksesoris" && item.accessoryType
                            ? copy.accessoryTypes[item.accessoryType]
                            : copy.categories[item.category];
                        return (
                          <li
                            key={item.id}
                            className="card-flat flex items-center gap-3 rounded-[20px] p-3"
                          >
                            {item.photo ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={item.photo}
                                alt={item.name}
                                className="h-12 w-12 shrink-0 rounded-xl object-cover"
                              />
                            ) : (
                              <span
                                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-ivory/75 shadow-sm"
                                style={{ backgroundColor: item.colorHex }}
                                aria-hidden="true"
                              >
                                <CategoryIcon
                                  item={item}
                                  className={light ? "text-cocoa" : "text-ivory"}
                                />
                              </span>
                            )}
                            <div className="min-w-0">
                              <p className="truncate font-semibold leading-tight">{item.name}</p>
                              <p className="mt-0.5 text-xs opacity-80">
                                {subLabel} · {item.colorName}
                                {item.note ? ` · ${item.note}` : ""}
                              </p>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {/* Dua kotak info bergaya kapsul kaca dalam (seperti di referensi liquid glass) */}
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div className="card-flat flex items-start gap-3 rounded-[22px] p-4">
                      <span className="icon-orb mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full">
                        <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />
                      </span>
                      <div>
                        <p className="label-caps">{copy.ideas.reasonLabel}</p>
                        <p className="mt-1 text-sm leading-relaxed">{result.reason}</p>
                      </div>
                    </div>

                    <div className="card-flat flex items-start gap-3 rounded-[22px] p-4">
                      <span className="icon-orb mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full">
                        <Palette size={16} strokeWidth={1.75} aria-hidden="true" />
                      </span>
                      <div>
                        <p className="label-caps">{copy.ideas.paletteNoteLabel}</p>
                        <p className="mt-1 text-sm leading-relaxed">{result.paletteNote}</p>
                      </div>
                    </div>
                  </div>

                  {activePalette.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      {activePalette.map((c) => (
                        <span
                          key={`${c.source}-${c.hex}`}
                          className="capsule-solid flex items-center gap-1.5 rounded-full py-1 pl-1.5 pr-3 text-xs font-medium"
                        >
                          <span
                            className="swatch h-4 w-4"
                            style={{ backgroundColor: c.hex }}
                            aria-hidden="true"
                          />
                          <span>{c.name}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  <hr className="glass-divider border-t" />

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs opacity-80">
                      {quotaReached
                        ? copy.ideas.quotaReached
                        : copy.ideas.quotaStatus(usedToday, AI_DAILY_LIMIT)}
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={quotaReached}
                        onClick={() => requestOutfit(history)}
                        className="btn-secondary"
                      >
                        <RefreshCw size={17} strokeWidth={1.6} aria-hidden="true" />
                        {copy.buttons.tryAnother}
                      </button>

                      <button
                        type="button"
                        disabled={savedCurrent || savingOutfit}
                        onClick={handleSave}
                        className="btn-primary"
                      >
                        {savingOutfit ? (
                          <LoaderCircle
                            size={18}
                            strokeWidth={1.5}
                            className="animate-spin"
                            aria-hidden="true"
                          />
                        ) : savedCurrent ? (
                          <Check size={18} strokeWidth={2} aria-hidden="true" />
                        ) : (
                          <Bookmark size={18} strokeWidth={1.6} aria-hidden="true" />
                        )}
                        {savedCurrent ? copy.buttons.savedAlready : copy.buttons.saveOutfit}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <p className="flex items-start gap-2 px-1 text-sm">
        <Info size={16} strokeWidth={1.5} aria-hidden="true" className="mt-0.5 shrink-0" />
        <span>
          {copy.ideas.privacyNote} {copy.disclaimer}
        </span>
      </p>
    </section>
  );
}
