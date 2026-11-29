import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { ShieldCheck, Medal } from "lucide-react";
import { formatNumber } from "@/lib/format";
import { TOP_10, type InvestorProfile } from "@/data/investorMockData";
import { SCORE_TEXT, TypeBadge } from "@/components/investor/InvestorProfileCard";

interface Props {
  onView: (p: InvestorProfile) => void;
}

const MEDAL: Record<number, string> = {
  1: "text-amber-600 dark:text-amber-400",
  2: "text-slate-500 dark:text-slate-300",
  3: "text-amber-800 dark:text-amber-600",
};

const GRID = "sm:grid-cols-[2.5rem_1fr_6rem_4.5rem_4.5rem_4.5rem_4.5rem_5rem]";

export function InvestorLeaderboard({ onView }: Props) {
  const { t } = useTranslation();

  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <Medal className="w-4 h-4 text-primary" aria-hidden />
        <h2 className="font-semibold text-sm uppercase tracking-wider text-muted-foreground">
          {t("investor.leaderboard.title")}
        </h2>
      </div>

      <div className="rounded-2xl border overflow-hidden bg-card text-card-foreground">
        {/* Table header */}
        <div className={`hidden sm:grid ${GRID} gap-x-3 px-4 py-2.5 bg-muted/40 border-b text-[11px] font-semibold text-muted-foreground uppercase tracking-wider`} aria-hidden>
          <span>{t("investor.leaderboard.colRank")}</span>
          <span>{t("investor.leaderboard.colBusiness")}</span>
          <span>{t("investor.leaderboard.colSector")}</span>
          <span className="text-center">{t("investor.short.fintwin")}</span>
          <span className="text-center">{t("investor.short.financial")}</span>
          <span className="text-center">{t("investor.short.green")}</span>
          <span className="text-center">{t("investor.short.growth")}</span>
          <span className="text-end">{t("investor.short.ranking")}</span>
        </div>

        <ol>
          {TOP_10.map((p, i) => {
            const rank = i + 1;
            const medalClass = MEDAL[rank] ?? "text-muted-foreground";
            const sector = t(`investor.sectors.${p.sector}`);

            return (
              <motion.li
                key={p.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                className="border-b last:border-0"
              >
                <button
                  type="button"
                  onClick={() => onView(p)}
                  aria-label={t("investor.leaderboard.rowAria", { name: p.name, rank })}
                  className={`w-full text-start grid ${GRID} gap-x-3 items-center px-4 py-3.5 hover:bg-muted/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring`}
                >
                  {/* Rank */}
                  <span className={`font-bold text-sm ${medalClass}`}>{t("investor.rank", { rank })}</span>

                  {/* Name + badges */}
                  <span className="min-w-0 block">
                    <span className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-semibold text-sm truncate" dir="auto">{p.name}</span>
                      {p.verified && <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden />}
                    </span>
                    <span className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                      <TypeBadge type={p.type} />
                      <span className="text-[10px] text-muted-foreground">{t(`investor.cities.${p.city}`)}</span>
                      <span className="sm:hidden text-[10px] text-muted-foreground">{sector}</span>
                    </span>
                    {/* Mobile scores */}
                    <span className="flex sm:hidden gap-x-3 gap-y-1 mt-1.5 text-xs flex-wrap">
                      <span className={`font-bold ${SCORE_TEXT.fintwin}`}>{t("investor.short.fintwin")} {formatNumber(p.fintwinScore)}</span>
                      <span className={`font-bold ${SCORE_TEXT.financial}`}>{t("investor.short.financial")} {formatNumber(p.financialHealthScore)}</span>
                      <span className={`font-bold ${SCORE_TEXT.green}`}>{t("investor.short.green")} {formatNumber(p.greenScore)}</span>
                      <span className={`font-bold ${SCORE_TEXT.growth}`}>{t("investor.short.growth")} {formatNumber(p.growthReadinessScore)}</span>
                      <span className="font-bold">{t("investor.short.ranking")} {formatNumber(p.ranking, 1)}</span>
                    </span>
                  </span>

                  {/* Desktop columns */}
                  <span className="hidden sm:block text-xs text-muted-foreground truncate">{sector}</span>
                  <span className={`hidden sm:block text-center font-bold text-sm ${SCORE_TEXT.fintwin}`}>{formatNumber(p.fintwinScore)}</span>
                  <span className={`hidden sm:block text-center font-semibold text-sm ${SCORE_TEXT.financial}`}>{formatNumber(p.financialHealthScore)}</span>
                  <span className={`hidden sm:block text-center font-semibold text-sm ${SCORE_TEXT.green}`}>{formatNumber(p.greenScore)}</span>
                  <span className={`hidden sm:block text-center font-semibold text-sm ${SCORE_TEXT.growth}`}>{formatNumber(p.growthReadinessScore)}</span>
                  <span className="hidden sm:block text-end font-bold text-base text-primary">{formatNumber(p.ranking, 1)}</span>
                </button>
              </motion.li>
            );
          })}
        </ol>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-x-5 gap-y-1.5 mt-3 text-[11px] text-muted-foreground">
        <span className={`font-semibold ${SCORE_TEXT.fintwin}`}>{t("investor.weighted", { label: t("investor.scores.fintwin"), weight: "0.40" })}</span>
        <span className={`font-semibold ${SCORE_TEXT.financial}`}>{t("investor.weighted", { label: t("investor.scores.financial"), weight: "0.30" })}</span>
        <span className={`font-semibold ${SCORE_TEXT.green}`}>{t("investor.weighted", { label: t("investor.scores.green"), weight: "0.20" })}</span>
        <span className={`font-semibold ${SCORE_TEXT.growth}`}>{t("investor.weighted", { label: t("investor.scores.growth"), weight: "0.10" })}</span>
      </div>
    </div>
  );
}
