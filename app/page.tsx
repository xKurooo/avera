"use client";

// Halaman tunggal AVÉRA: gerbang login, pengantar, navigasi lima tab, dan isi tab yang aktif.
// Seluruh data pengguna dibaca dan ditulis ke database Supabase lewat lib/db.ts (tanpa localStorage).

import { useCallback, useEffect, useState } from "react";
import {
  ArrowUpRight,
  Bookmark,
  LoaderCircle,
  Palette,
  RefreshCw,
  Shirt,
  Sparkles,
  UserRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import AccountBar from "@/components/AccountBar";
import AuthForm from "@/components/AuthForm";
import Wardrobe from "@/components/Wardrobe";
import type { FormTarget } from "@/components/Wardrobe";
import ProfileForm from "@/components/ProfileForm";
import OutfitIdeas from "@/components/OutfitIdeas";
import ColorPalette from "@/components/ColorPalette";
import SavedOutfits from "@/components/SavedOutfits";
import { buildSampleWardrobeDrafts } from "@/data/sampleWardrobe";
import { copy } from "@/lib/copy";
import {
  createSavedOutfit,
  createWardrobeBatch,
  createWardrobeItem,
  fetchAiRequestsToday,
  fetchUserData,
  removeSavedOutfit,
  removeWardrobeItem,
  removeWardrobeItems,
  saveUserProfile,
  updateWardrobeItem,
} from "@/lib/db";
import type { DbFailureReason } from "@/lib/db";
import { resolveMode } from "@/lib/palette";
import { createClient } from "@/lib/supabase/client";
import { STYLE_SEGMENTS } from "@/lib/types";
import type {
  GeneratedOutfit,
  Mode,
  SavedOutfit,
  StyleProfile,
  StyleSegment,
  TabId,
  WardrobeItem,
  WardrobeItemDraft,
} from "@/lib/types";

const TABS: { id: TabId; icon: LucideIcon }[] = [
  { id: "lemari", icon: Shirt },
  { id: "profil", icon: UserRound },
  { id: "palet", icon: Palette },
  { id: "ide", icon: Sparkles },
  { id: "tersimpan", icon: Bookmark },
];

type SessionState =
  | { status: "checking" }
  | { status: "signedOut" }
  | { status: "signedIn"; email: string; userId: string };

export default function Home() {
  const [session, setSession] = useState<SessionState>({ status: "checking" });

  // Gerbang login: dengarkan perubahan sesi Supabase. Event pertama (INITIAL_SESSION) langsung
  // memberi tahu apakah pengguna sudah masuk, termasuk setelah refresh.
  useEffect(() => {
    const { data } = createClient().auth.onAuthStateChange((_event, current) => {
      setSession(
        current?.user
          ? { status: "signedIn", email: current.user.email ?? "", userId: current.user.id }
          : { status: "signedOut" },
      );
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (session.status === "checking") {
    return (
      <main className="flex min-h-dvh items-center justify-center px-4">
        <p
          role="status"
          className="glass-2 flex items-center gap-3 rounded-full px-6 py-4 font-medium"
        >
          <LoaderCircle size={20} strokeWidth={1.5} className="animate-spin" aria-hidden="true" />
          {copy.auth.checkingSession}
        </p>
      </main>
    );
  }

  if (session.status === "signedOut") return <AuthForm />;

  // key memastikan seluruh isi aplikasi dimulai ulang bila akun berganti.
  return <AppShell key={session.userId} userId={session.userId} email={session.email} />;
}

function messageForDbReason(reason: DbFailureReason): string {
  if (reason === "limit") return copy.wardrobe.full;
  if (reason === "missing_segment_column") return copy.errors.schemaNeedsSegment;
  if (reason === "network") return copy.errors.networkFailed;
  return copy.errors.saveFailed;
}

function AppShell({ userId, email }: { userId: string; email: string }) {
  const [activeTab, setActiveTab] = useState<TabId>("lemari");
  const [items, setItems] = useState<WardrobeItem[]>([]);
  const [profile, setProfile] = useState<StyleProfile>({});
  const [outfits, setOutfits] = useState<SavedOutfit[]>([]);
  const [usedToday, setUsedToday] = useState<number>(0);
  const [preferredMode, setPreferredMode] = useState<Mode | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [formTarget, setFormTarget] = useState<FormTarget>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoaded(false);
    setLoadError(false);
    const result = await fetchUserData(userId);
    if (!result.ok) {
      setLoadError(true);
      setLoaded(true);
      return;
    }
    setProfile(result.data.profile);
    setItems(result.data.items);
    setOutfits(result.data.outfits);
    setUsedToday(result.data.aiRequestsToday);
    setLoaded(true);
  }, [userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- memuat data akun dari database saat komponen tampil
    void loadAll();
  }, [loadAll]);

  // Pesan singkat hilang sendiri setelah 3 detik (design.md bagian 7).
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  // Menyegarkan angka pemakaian AI hari ini dari fungsi database ai_requests_today().
  const refreshQuota = useCallback(async () => {
    const res = await fetchAiRequestsToday();
    if (res.ok) setUsedToday(res.data);
  }, []);

  // ---------- Aksi Lemari ----------

  const handleAddItem = useCallback(async (draft: WardrobeItemDraft): Promise<boolean> => {
    const res = await createWardrobeItem(draft);
    if (!res.ok) {
      setToast(messageForDbReason(res.reason));
      return false;
    }
    setItems((prev) => [...prev, res.data]);
    setToast(copy.wardrobe.added);
    return true;
  }, []);

  const handleUpdateItem = useCallback(
    async (id: string, draft: WardrobeItemDraft): Promise<boolean> => {
      const res = await updateWardrobeItem(id, draft);
      if (!res.ok) {
        setToast(messageForDbReason(res.reason));
        return false;
      }
      setItems((prev) => prev.map((i) => (i.id === id ? res.data : i)));
      setToast(copy.wardrobe.updated);
      return true;
    },
    [],
  );

  const handleDeleteItem = useCallback(async (id: string): Promise<boolean> => {
    const res = await removeWardrobeItem(id);
    if (!res.ok) {
      setToast(messageForDbReason(res.reason));
      return false;
    }
    setItems((prev) => prev.filter((i) => i.id !== id));
    setToast(copy.wardrobe.deleted);
    return true;
  }, []);

  const handleDeleteManyItems = useCallback(async (ids: string[]): Promise<boolean> => {
    if (ids.length === 0) return true;
    const res = await removeWardrobeItems(ids);
    if (!res.ok) {
      setToast(messageForDbReason(res.reason));
      return false;
    }
    const idSet = new Set(ids);
    setItems((prev) => prev.filter((i) => !idSet.has(i.id)));
    setToast(copy.wardrobe.bulkDeleted(ids.length));
    return true;
  }, []);

  const loadSample = useCallback(async () => {
    const seg: StyleSegment = profile.segment ?? "pria";
    // Saring agar pakaian contoh yang sudah ada (nama + kategori sama) tidak pernah digandakan.
    const existingKeys = new Set(
      items.map((i) => `${i.category}|${i.name.trim().toLowerCase()}`),
    );
    const freshDrafts = buildSampleWardrobeDrafts(seg).filter(
      (d) => !existingKeys.has(`${d.category}|${d.name.trim().toLowerCase()}`),
    );
    if (freshDrafts.length === 0) {
      setToast(copy.wardrobe.sampleAlreadyExists);
      return;
    }

    const res = await createWardrobeBatch(freshDrafts, items.length);
    if (!res.ok) {
      setToast(messageForDbReason(res.reason));
      return;
    }
    setItems((prev) => [...prev, ...res.data]);
    setToast(copy.wardrobe.sampleLoaded);
    setActiveTab("lemari");
  }, [items, profile.segment]);

  // ---------- Aksi Profil ----------

  const handleUpdateProfile = useCallback(
    async (next: StyleProfile) => {
      const previous = profile;
      setProfile(next);
      const res = await saveUserProfile(userId, next);
      if (!res.ok) {
        if (res.reason !== "missing_segment_column") {
          setProfile(previous);
        }
        setToast(messageForDbReason(res.reason));
      }
    },
    [profile, userId],
  );

  // ---------- Aksi Outfit Tersimpan ----------

  const handleSaveOutfit = useCallback(
    async (generated: GeneratedOutfit, mode: Mode): Promise<boolean> => {
      const byId = new Map(items.map((w) => [w.id, w]));
      const snapshotItems = generated.itemIds
        .map((id) => byId.get(id))
        .filter((w): w is WardrobeItem => Boolean(w))
        .map((w) => ({
          itemId: w.id,
          snapshot: {
            name: w.name,
            category: w.category,
            accessoryType: w.accessoryType,
            colorName: w.colorName,
            colorHex: w.colorHex,
          },
        }));

      if (snapshotItems.length === 0) return false;

      const res = await createSavedOutfit({
        mode,
        profileSnapshot: { ...profile },
        items: snapshotItems,
        reason: generated.reason,
        paletteNote: generated.paletteNote,
      });

      if (!res.ok) {
        setToast(messageForDbReason(res.reason));
        return false;
      }
      setOutfits((prev) => [res.data, ...prev]);
      setToast(copy.ideas.outfitSavedToast);
      return true;
    },
    [items, profile],
  );

  const handleDeleteOutfit = useCallback(async (id: string) => {
    const res = await removeSavedOutfit(id);
    if (!res.ok) {
      setToast(messageForDbReason(res.reason));
      return;
    }
    setOutfits((prev) => prev.filter((o) => o.id !== id));
    setToast(copy.saved.deletedToast);
  }, []);

  const startWardrobe = () => {
    setActiveTab("lemari");
    setFormTarget("new");
  };

  const activeMode = resolveMode(preferredMode, profile);
  const needsSegmentOnboarding = loaded && !loadError && !profile.segment;
  const isEmpty = loaded && !loadError && Boolean(profile.segment) && items.length === 0;

  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 pb-32 pt-4 sm:px-8 lg:pb-16">
      <header className="mb-4 lg:sticky lg:top-4 lg:z-30 lg:mb-8">
        <div className="desktop-header-pill flex items-center justify-between gap-2 lg:rounded-full lg:px-3 lg:py-2">
          <div className="flex items-center gap-2.5 lg:pl-2">
            <span className="capsule-solid flex h-10 w-10 shrink-0 items-center justify-center rounded-full p-1.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo-avera.svg" alt="" aria-hidden="true" className="h-full w-full object-contain" />
            </span>
            <p className="font-serif text-3xl leading-none tracking-tight">{copy.brand}</p>
          </div>
          <nav
            aria-label={copy.nav.label}
            className="glass-nav fixed inset-x-4 bottom-4 z-30 rounded-full p-1.5 lg:static lg:inset-auto lg:w-auto lg:p-0"
          >
            <ul role="tablist" className="flex items-stretch justify-between gap-1">
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const selected = activeTab === tab.id;
                return (
                  <li key={tab.id} className="flex-1 lg:flex-none">
                    <button
                      type="button"
                      role="tab"
                      id={`tab-${tab.id}`}
                      aria-selected={selected}
                      aria-controls="tab-panel"
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex min-h-[50px] w-full flex-col items-center justify-center gap-1 rounded-full px-1 transition-colors lg:min-h-[42px] lg:flex-row lg:gap-2 lg:px-4 ${
                        selected ? "bg-cocoa text-ivory on-dark" : "text-cocoa hover:bg-cocoa/10"
                      }`}
                    >
                      <Icon size={18} strokeWidth={1.5} aria-hidden="true" />
                      <span className="text-[11px] font-semibold leading-tight lg:text-sm">
                        {copy.tabs[tab.id]}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="account-pill rounded-full">
            <AccountBar email={email} onError={setToast} />
          </div>
        </div>
      </header>

      {/* Sambutan 1-klik saat pengguna belum memilih preferensi gaya (Pria / Wanita / Wanita Berhijab). */}
      {needsSegmentOnboarding && (
        <section className="glass-2 rise-in mb-6 rounded-[32px] p-6 sm:p-8">
          <div className="flex items-center gap-2">
            <p className="label-caps">{copy.onboarding.badge}</p>
            <span className="h-1.5 w-1.5 rounded-full bg-caramel" aria-hidden="true" />
          </div>
          <h1 className="mt-1.5 font-serif text-[32px] leading-tight sm:text-[44px]">
            {copy.onboarding.title}
          </h1>
          <p className="mt-2 max-w-2xl">{copy.onboarding.subtitle}</p>
          <hr className="glass-divider my-5 border-t" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {STYLE_SEGMENTS.map((seg) => (
              <button
                key={seg}
                type="button"
                onClick={() => void handleUpdateProfile({ ...profile, segment: seg })}
                className="card-flat flex flex-col justify-between rounded-[22px] p-5 text-left transition-all hover:-translate-y-0.5 hover:bg-ivory/75"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-serif text-2xl">{copy.segments[seg]}</span>
                  <span className="icon-orb flex h-10 w-10 shrink-0 items-center justify-center rounded-full">
                    <ArrowUpRight size={17} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-2 text-sm opacity-90">{copy.segmentDescriptions[seg]}</p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Pengantar hanya tampil saat segmen sudah dipilih namun lemari masih kosong. */}
      {isEmpty && (
        <section className="glass-2 rise-in mb-6 rounded-[32px] p-6 sm:p-8">
          <div className="flex items-center gap-3.5">
            <div className="capsule-solid flex h-12 w-12 shrink-0 items-center justify-center rounded-full p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo-avera.svg" alt="" aria-hidden="true" className="h-full w-full object-contain" />
            </div>
            <p className="label-caps tracking-[0.18em]">{copy.brand}</p>
          </div>
          <h1 className="mt-4 font-serif text-[36px] leading-tight sm:text-[52px]">
            {copy.tagline}
          </h1>
          <p className="mt-2 max-w-xl text-lg">{copy.intro}</p>
          <hr className="glass-divider my-6 border-t" />
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm">{copy.privacy}</p>
            <div className="flex flex-wrap gap-3">
              <button type="button" className="btn-secondary" onClick={() => void loadSample()}>
                {copy.buttons.useSample}
              </button>
              <button type="button" className="btn-primary" onClick={startWardrobe}>
                {copy.buttons.startWardrobe}
                <ArrowUpRight size={18} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Jika terjadi galat saat memuat awal dan pengguna sedang di luar tab Lemari, tampilkan kartu Coba lagi. */}
      {loaded && loadError && activeTab !== "lemari" && (
        <section role="alert" className="glass-2 mb-6 rounded-[28px] p-6">
          <p className="font-medium text-danger">{copy.errors.loadDataFailed}</p>
          <button type="button" className="btn-primary mt-4" onClick={() => void loadAll()}>
            <RefreshCw size={18} strokeWidth={1.5} aria-hidden="true" />
            {copy.buttons.retry}
          </button>
        </section>
      )}

      <main
        id="tab-panel"
        role="tabpanel"
        aria-labelledby={`tab-${activeTab}`}
        key={activeTab}
        className="fade-in"
      >
        {activeTab === "lemari" && (
          <Wardrobe
            items={items}
            segment={profile.segment}
            loaded={loaded}
            loadError={loadError}
            onRetryLoad={() => void loadAll()}
            onAdd={handleAddItem}
            onUpdate={handleUpdateItem}
            onDelete={handleDeleteItem}
            onDeleteMany={handleDeleteManyItems}
            onUseSample={loadSample}
            onNotify={setToast}
            formTarget={formTarget}
            onFormTargetChange={setFormTarget}
          />
        )}
        {activeTab === "profil" && !loadError && (
          <ProfileForm
            profile={profile}
            mode={activeMode}
            onChangeProfile={(next) => void handleUpdateProfile(next)}
            onChangeMode={setPreferredMode}
            onOpenPalette={() => setActiveTab("palet")}
          />
        )}
        {activeTab === "palet" && !loadError && (
          <ColorPalette
            profile={profile}
            mode={activeMode}
            items={items}
            onChangeMode={setPreferredMode}
            onOpenProfile={() => setActiveTab("profil")}
          />
        )}
        {activeTab === "ide" && !loadError && (
          <OutfitIdeas
            items={items}
            profile={profile}
            mode={activeMode}
            usedToday={usedToday}
            onOutfitGenerated={() => void refreshQuota()}
            onChangeMode={setPreferredMode}
            onSaveOutfit={handleSaveOutfit}
            onOpenWardrobe={() => setActiveTab("lemari")}
            onOpenProfile={() => setActiveTab("profil")}
            onOpenPalette={() => setActiveTab("palet")}
          />
        )}
        {activeTab === "tersimpan" && !loadError && (
          <SavedOutfits
            outfits={outfits}
            items={items}
            defaultSegment={profile.segment}
            onDelete={handleDeleteOutfit}
            onOpenIdeas={() => setActiveTab("ide")}
          />
        )}
      </main>

      {/* Pesan singkat (toast) di atas navigasi. */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex justify-center lg:bottom-8"
      >
        {toast && (
          <p className="glass-dark rise-in rounded-full px-5 py-3 text-center text-sm font-medium">
            {toast}
          </p>
        )}
      </div>
    </div>
  );
}
