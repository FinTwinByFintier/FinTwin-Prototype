import { useState, useMemo, useId } from "react";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { DemoBadge } from "@/components/common/DemoBadge";
import { InvestorProfileCard } from "@/components/investor/InvestorProfileCard";
import { InvestorLeaderboard } from "@/components/investor/InvestorLeaderboard";
import { ProfileDetailModal } from "@/components/investor/ProfileDetailModal";
import { ComparePanel } from "@/components/investor/ComparePanel";
import {
  MOCK_PROFILES,
  ALL_SECTORS,
  ALL_CITIES,
  ALL_CLASSIFICATIONS,
  type CityKey,
  type InvestorProfile,
  type SectorKey,
  type ClassificationKey,
} from "@/data/investorMockData";
import { Telescope, Building2, Users, Globe2, Info, SlidersHorizontal, Search, X } from "lucide-react";

// ─── Filter state ────────────────────────────────────────────────────────────

type SortKey = "ranking" | "fintwinScore" | "greenScore" | "financialHealthScore" | "growthReadinessScore" | "fundingRange";

interface Filters {
  type: "all" | "enterprise" | "individual";
  sector: SectorKey | "all";
  classification: ClassificationKey | "all";
  city: CityKey | "";
  minFintwin: number;
  minGreen: number;
  verifiedOnly: boolean;
  sortBy: SortKey;
}

const DEFAULT_FILTERS: Filters = {
  type: "all",
  sector: "all",
  classification: "all",
  city: "",
  minFintwin: 0,
  minGreen: 0,
  verifiedOnly: false,
  sortBy: "ranking",
};

const SORT_KEYS: SortKey[] = ["ranking", "fintwinScore", "greenScore", "financialHealthScore", "growthReadinessScore", "fundingRange"];

// ─── Overview cards ──────────────────────────────────────────────────────────

const OVERVIEW_CARDS = [
  { id: "businesses", icon: Building2, color: "bg-blue-500/10 text-blue-700 dark:text-blue-400" },
  { id: "investors",  icon: Users,     color: "bg-violet-500/10 text-violet-700 dark:text-violet-400" },
  { id: "ecosystem",  icon: Globe2,    color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
] as const;

const selectCls =
  "w-full px-3 py-2 rounded-xl border bg-background text-foreground text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const labelCls = "text-xs font-semibold text-muted-foreground mb-1.5 block";

// ─── Main page ────────────────────────────────────────────────────────────────

export default function InvestorDiscovery() {
  const { t } = useTranslation();
  const uid = useId();
  const fid = (name: string) => `${uid}-${name}`;

  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedProfile, setSelectedProfile] = useState<InvestorProfile | null>(null);
  const [compareList, setCompareList] = useState<InvestorProfile[]>([]);

  const set = <K extends keyof Filters>(k: K, v: Filters[K]) =>
    setFilters((prev) => ({ ...prev, [k]: v }));

  // ── Filter + sort ──────────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = MOCK_PROFILES.filter((p) => {
      if (filters.type !== "all" && p.type !== filters.type) return false;
      if (filters.sector !== "all" && p.sector !== filters.sector) return false;
      if (filters.classification !== "all" && p.classification !== filters.classification) return false;
      if (filters.city && p.city !== filters.city) return false;
      if (p.fintwinScore < filters.minFintwin) return false;
      if (p.greenScore < filters.minGreen) return false;
      if (filters.verifiedOnly && !p.verified) return false;
      if (q) {
        // Match in both languages so a search works whatever the UI language.
        const haystack = [
          p.name,
          t(`investor.sectors.${p.sector}`, { lng: "en" }),
          t(`investor.sectors.${p.sector}`, { lng: "ar" }),
          t(`investor.cities.${p.city}`, { lng: "en" }),
          t(`investor.cities.${p.city}`, { lng: "ar" }),
          p.description.en,
          p.description.ar,
        ].join(" ").toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      if (filters.sortBy === "fundingRange") return b.fundingMax - a.fundingMax;
      return b[filters.sortBy] - a[filters.sortBy];
    });

    return list;
  }, [filters, search, t]);

  // ── Compare helpers ────────────────────────────────────────────────────────
  const toggleCompare = (p: InvestorProfile) => {
    setCompareList((prev) => {
      if (prev.find((x) => x.id === p.id)) return prev.filter((x) => x.id !== p.id);
      if (prev.length >= 3) return prev;
      return [...prev, p];
    });
  };

  const rankOf = (id: string) => MOCK_PROFILES.findIndex((p) => p.id === id) + 1;

  const activeFilterCount =
    (filters.type !== "all" ? 1 : 0) +
    (filters.sector !== "all" ? 1 : 0) +
    (filters.classification !== "all" ? 1 : 0) +
    (filters.city ? 1 : 0) +
    (filters.minFintwin > 0 ? 1 : 0) +
    (filters.minGreen > 0 ? 1 : 0) +
    (filters.verifiedOnly ? 1 : 0);

  const resetAll = () => { setFilters(DEFAULT_FILTERS); setSearch(""); };

  return (
    <div className="min-h-screen flex flex-col font-sans bg-background text-foreground">
      <Navbar />

      <main id="main" className="flex-grow">
        {/* ── Hero ── */}
        <section className="border-b bg-card text-card-foreground">
          <div className="container mx-auto px-4 py-12 sm:py-14 max-w-4xl text-center">
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Telescope className="w-6 h-6 text-primary shrink-0" aria-hidden />
                <h1 className="text-3xl sm:text-4xl font-bold">{t("investor.title")}</h1>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="text-[11px] font-bold px-2 py-1 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 uppercase tracking-wider">
                  {t("investor.futureWork")}
                </span>
                <DemoBadge className="text-[11px] px-2 py-1" />
              </div>

              <p className="text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto">
                {t("investor.subtitle")}
              </p>

              {/* Sample-data banner */}
              <div
                role="note"
                className="flex items-start gap-3 bg-amber-500/10 border border-amber-500/30 rounded-2xl px-4 sm:px-5 py-3.5 text-start max-w-2xl mx-auto"
              >
                <Info className="w-4 h-4 text-amber-800 dark:text-amber-300 shrink-0 mt-0.5" aria-hidden />
                <div className="space-y-1 text-sm">
                  <p className="font-semibold text-amber-900 dark:text-amber-200">{t("investor.sampleBanner")}</p>
                  <p className="text-amber-900/80 dark:text-amber-200/80">{t("investor.prototypeNote")}</p>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* ── Overview cards ── */}
        <section className="container mx-auto px-4 py-10 max-w-4xl">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {OVERVIEW_CARDS.map(({ id, icon: Icon, color }, i) => (
              <motion.div
                key={id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08 }}
                className="bg-card text-card-foreground border rounded-2xl p-6"
              >
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-4 ${color}`}>
                  <Icon className="w-5 h-5" aria-hidden />
                </div>
                <h2 className="font-semibold mb-2">{t(`investor.overview.${id}.title`)}</h2>
                <p className="text-sm text-muted-foreground leading-relaxed">{t(`investor.overview.${id}.body`)}</p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* ── Leaderboard ── */}
        <section className="container mx-auto px-4 pb-10 max-w-4xl">
          <InvestorLeaderboard onView={setSelectedProfile} />
        </section>

        {/* ── Discovery grid ── */}
        <section className="container mx-auto px-4 pb-16 max-w-6xl" aria-labelledby={fid("grid-title")}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 id={fid("grid-title")} className="font-bold text-xl">{t("investor.discovery.title")}</h2>
                <DemoBadge />
              </div>
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {t("investor.discovery.count", { count: filtered.length })}
              </p>
            </div>

            {/* Search + filter toggle */}
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:flex-none">
                <label htmlFor={fid("search")} className="sr-only">{t("investor.discovery.searchLabel")}</label>
                <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" aria-hidden />
                <input
                  id={fid("search")}
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("investor.discovery.searchPlaceholder")}
                  className="ps-9 pe-9 py-2.5 rounded-xl border bg-card text-foreground text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ring w-full sm:w-60 [&::-webkit-search-cancel-button]:hidden"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    aria-label={t("investor.discovery.clearSearch")}
                    className="absolute end-2 top-1/2 -translate-y-1/2 p-1 rounded text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setFiltersOpen((v) => !v)}
                aria-expanded={filtersOpen}
                aria-controls={fid("filters")}
                className={`shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  filtersOpen || activeFilterCount > 0
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" aria-hidden />
                {t("investor.discovery.filters")}
                {activeFilterCount > 0 && (
                  <span
                    className="w-5 h-5 rounded-full bg-primary-foreground/20 text-[10px] font-bold flex items-center justify-center"
                    aria-label={t("investor.discovery.activeFilters", { count: activeFilterCount })}
                  >
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Filters panel */}
          {filtersOpen && (
            <motion.div
              id={fid("filters")}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-card text-card-foreground border rounded-2xl p-5 mb-6 grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4"
            >
              {/* Type */}
              <div>
                <label htmlFor={fid("type")} className={labelCls}>{t("investor.filters.type")}</label>
                <select
                  id={fid("type")}
                  value={filters.type}
                  onChange={(e) => set("type", e.target.value as Filters["type"])}
                  className={selectCls}
                >
                  <option value="all">{t("investor.filters.all")}</option>
                  <option value="enterprise">{t("investor.type.enterprise")}</option>
                  <option value="individual">{t("investor.type.individual")}</option>
                </select>
              </div>

              {/* Sector */}
              <div>
                <label htmlFor={fid("sector")} className={labelCls}>{t("investor.filters.sector")}</label>
                <select
                  id={fid("sector")}
                  value={filters.sector}
                  onChange={(e) => set("sector", e.target.value as SectorKey | "all")}
                  className={selectCls}
                >
                  <option value="all">{t("investor.filters.allSectors")}</option>
                  {ALL_SECTORS.map((s) => <option key={s} value={s}>{t(`investor.sectors.${s}`)}</option>)}
                </select>
              </div>

              {/* Classification */}
              <div>
                <label htmlFor={fid("class")} className={labelCls}>{t("investor.filters.classification")}</label>
                <select
                  id={fid("class")}
                  value={filters.classification}
                  onChange={(e) => set("classification", e.target.value as ClassificationKey | "all")}
                  className={selectCls}
                >
                  <option value="all">{t("investor.filters.allSizes")}</option>
                  {ALL_CLASSIFICATIONS.map((c) => <option key={c} value={c}>{t(`investor.classes.${c}`)}</option>)}
                </select>
              </div>

              {/* City */}
              <div>
                <label htmlFor={fid("city")} className={labelCls}>{t("investor.filters.city")}</label>
                <select
                  id={fid("city")}
                  value={filters.city}
                  onChange={(e) => set("city", e.target.value as CityKey | "")}
                  className={selectCls}
                >
                  <option value="">{t("investor.filters.allCities")}</option>
                  {ALL_CITIES.map((c) => <option key={c} value={c}>{t(`investor.cities.${c}`)}</option>)}
                </select>
              </div>

              {/* Min FinTwin */}
              <div>
                <label htmlFor={fid("minft")} className={labelCls}>
                  {t("investor.filters.minFintwin", { value: filters.minFintwin })}
                </label>
                <input
                  id={fid("minft")}
                  type="range" min={0} max={90} step={5}
                  value={filters.minFintwin}
                  onChange={(e) => set("minFintwin", Number(e.target.value))}
                  className="w-full accent-primary"
                />
              </div>

              {/* Min Green */}
              <div>
                <label htmlFor={fid("mingreen")} className={labelCls}>
                  {t("investor.filters.minGreen", { value: filters.minGreen })}
                </label>
                <input
                  id={fid("mingreen")}
                  type="range" min={0} max={90} step={5}
                  value={filters.minGreen}
                  onChange={(e) => set("minGreen", Number(e.target.value))}
                  className="w-full accent-primary"
                />
              </div>

              {/* Sort */}
              <div>
                <label htmlFor={fid("sort")} className={labelCls}>{t("investor.filters.sortBy")}</label>
                <select
                  id={fid("sort")}
                  value={filters.sortBy}
                  onChange={(e) => set("sortBy", e.target.value as SortKey)}
                  className={selectCls}
                >
                  {SORT_KEYS.map((k) => <option key={k} value={k}>{t(`investor.sort.${k}`)}</option>)}
                </select>
              </div>

              {/* Verified only */}
              <div className="flex flex-col justify-end">
                <div className="flex items-center gap-2.5">
                  <input
                    id={fid("verified")}
                    type="checkbox"
                    checked={filters.verifiedOnly}
                    onChange={(e) => set("verifiedOnly", e.target.checked)}
                    className="w-4 h-4 accent-primary rounded cursor-pointer"
                  />
                  <label htmlFor={fid("verified")} className="text-sm font-medium cursor-pointer">
                    {t("investor.filters.verifiedOnly")}
                  </label>
                </div>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilters(DEFAULT_FILTERS)}
                    className="mt-3 text-xs text-muted-foreground hover:text-foreground underline text-start self-start rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {t("investor.filters.clearAll")}
                  </button>
                )}
              </div>
            </motion.div>
          )}

          {/* Grid */}
          {filtered.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground">
              <Search className="w-10 h-10 mx-auto mb-3 opacity-30" aria-hidden />
              <p className="font-medium">{t("investor.empty.title")}</p>
              <button
                type="button"
                onClick={resetAll}
                className="mt-3 text-sm text-primary hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t("investor.empty.clear")}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map((p, i) => (
                <InvestorProfileCard
                  key={p.id}
                  profile={p}
                  rank={rankOf(p.id)}
                  onView={setSelectedProfile}
                  onCompare={toggleCompare}
                  inCompare={!!compareList.find((x) => x.id === p.id)}
                  compareDisabled={compareList.length >= 3}
                  index={i}
                />
              ))}
            </div>
          )}
        </section>

        {/* ── Roadmap ── */}
        <section className="border-t bg-card text-card-foreground">
          <div className="container mx-auto px-4 py-12 max-w-3xl text-center space-y-4">
            <h2 className="font-bold text-base">{t("investor.roadmap.title")}</h2>
            <p className="text-sm text-muted-foreground leading-relaxed">{t("investor.roadmap.body")}</p>
            <p className="text-xs text-muted-foreground max-w-xl mx-auto">{t("investor.roadmap.disclaimer")}</p>
          </div>
        </section>
      </main>

      <Footer />

      {/* Keep the page end reachable above the fixed compare panel */}
      {compareList.length > 0 && <div aria-hidden className="h-[60vh] shrink-0" />}

      {/* ── Modals ── */}
      <ProfileDetailModal
        profile={selectedProfile}
        onClose={() => setSelectedProfile(null)}
        onCompare={toggleCompare}
        inCompare={!!selectedProfile && !!compareList.find((x) => x.id === selectedProfile.id)}
        compareDisabled={compareList.length >= 3}
      />

      {/* Compare panel — fixed bottom */}
      {compareList.length > 0 && (
        <ComparePanel
          profiles={compareList}
          onRemove={(id) => setCompareList((prev) => prev.filter((x) => x.id !== id))}
          onClear={() => setCompareList([])}
        />
      )}
    </div>
  );
}
