import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { X, ShieldCheck, BarChart3 } from "lucide-react";
import { formatNumber } from "@/lib/format";
import { DemoBadge } from "@/components/common/DemoBadge";
import { loc, formatFundingRange, type InvestorProfile } from "@/data/investorMockData";
import { TypeBadge } from "@/components/investor/InvestorProfileCard";

interface Props {
  profiles: InvestorProfile[];
  onRemove: (id: string) => void;
  onClear: () => void;
}

type Row = {
  id: string;
  /** Numeric value used to highlight the best column (numeric rows only). */
  num?: (p: InvestorProfile) => number;
  render: (p: InvestorProfile) => ReactNode;
};

export function ComparePanel({ profiles, onRemove, onClear }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  if (profiles.length === 0) return null;

  const cols = profiles.length;

  const ROWS: Row[] = [
    { id: "sector",         render: (p) => t(`investor.sectors.${p.sector}`) },
    { id: "city",           render: (p) => t(`investor.cities.${p.city}`) },
    { id: "classification", render: (p) => t(`investor.classes.${p.classification}`) },
    { id: "fundingGoal",    render: (p) => loc(p.fundingGoal, lang) },
    { id: "fundingRange",   render: (p) => formatFundingRange(p) },
    { id: "fintwin",   num: (p) => p.fintwinScore,         render: (p) => formatNumber(p.fintwinScore) },
    { id: "financial", num: (p) => p.financialHealthScore, render: (p) => formatNumber(p.financialHealthScore) },
    { id: "green",     num: (p) => p.greenScore,           render: (p) => formatNumber(p.greenScore) },
    { id: "growth",    num: (p) => p.growthReadinessScore, render: (p) => formatNumber(p.growthReadinessScore) },
    { id: "ranking",   num: (p) => p.ranking,              render: (p) => formatNumber(p.ranking, 1) },
    {
      id: "verification",
      render: (p) =>
        p.verified ? (
          <span className="text-emerald-700 dark:text-emerald-400 font-medium">✓ {t("investor.verified")}</span>
        ) : (
          <span className="text-muted-foreground">— {t("investor.notVerified")}</span>
        ),
    },
  ];

  return (
    <motion.section
      key="compare"
      aria-label={t("investor.compare.regionLabel")}
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      className="fixed bottom-0 inset-x-0 z-40 bg-background text-foreground border-t shadow-2xl"
      style={{ maxHeight: "75vh" }}
    >
      {/* Header */}
      <div className="sticky top-0 bg-background z-10 flex items-center justify-between gap-2 px-4 py-3 border-b">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <BarChart3 className="w-4 h-4 text-primary shrink-0" aria-hidden />
          <h2 className="font-semibold text-sm">{t("investor.compare.title")}</h2>
          <DemoBadge />
          <span className="text-xs text-muted-foreground">{t("investor.compare.selected", { count: cols })}</span>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="shrink-0 text-xs text-muted-foreground hover:text-foreground px-3 py-1.5 rounded-lg hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("investor.compare.clearAll")}
        </button>
      </div>

      <div className="overflow-auto" style={{ maxHeight: "calc(75vh - 3.25rem)" }}>
        <div
          role="table"
          className="grid"
          style={{ gridTemplateColumns: `minmax(7.5rem, 10rem) repeat(${cols}, minmax(9rem, 1fr))` }}
        >
          {/* Profile headers */}
          <div role="row" className="contents">
            <div role="columnheader" className="border-b border-e py-3 px-3 bg-muted/30" />
            {profiles.map((p) => (
              <div key={p.id} role="columnheader" className="border-b border-e py-3 px-3 bg-muted/30 text-center">
                <div className="flex items-center justify-center gap-1.5 mb-1">
                  <span className="text-xs font-bold truncate" dir="auto">{p.name}</span>
                  {p.verified && <ShieldCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden />}
                  <button
                    type="button"
                    onClick={() => onRemove(p.id)}
                    aria-label={t("investor.compare.remove", { name: p.name })}
                    title={t("investor.compare.remove", { name: p.name })}
                    className="text-muted-foreground hover:text-destructive ms-1 shrink-0 rounded p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden />
                  </button>
                </div>
                <TypeBadge type={p.type} />
              </div>
            ))}
          </div>

          {/* Data rows */}
          {ROWS.map((row) => {
            const max = row.num ? Math.max(...profiles.map(row.num)) : null;
            return (
              <div key={row.id} role="row" className="contents">
                  <div role="rowheader" className="border-b border-e px-3 py-2.5 text-xs font-medium text-muted-foreground bg-muted/20 flex items-center">
                    {t(`investor.compare.rows.${row.id}`)}
                  </div>
                  {profiles.map((p) => {
                    const best = row.num && cols > 1 ? row.num(p) === max : false;
                    return (
                      <div
                        key={`${row.id}-${p.id}`}
                        role="cell"
                        className={`px-3 py-2.5 text-sm border-b border-e text-center ${best ? "text-primary font-bold" : ""}`}
                      >
                        {row.render(p)}
                      </div>
                    );
                  })}
              </div>
            );
          })}
        </div>
      </div>
    </motion.section>
  );
}
