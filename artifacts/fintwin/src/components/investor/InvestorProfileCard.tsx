import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { MapPin, Briefcase, ShieldCheck, Plus, Check } from "lucide-react";
import { formatNumber } from "@/lib/format";
import { loc, formatFundingRange, type InvestorProfile, type ProfileType } from "@/data/investorMockData";

/** Score colours with dark-mode variants (shared across the investor demo). */
export const SCORE_TEXT = {
  fintwin: "text-primary",
  financial: "text-blue-700 dark:text-blue-400",
  green: "text-emerald-700 dark:text-emerald-400",
  growth: "text-violet-700 dark:text-violet-400",
} as const;

export function TypeBadge({ type, long = false, className = "" }: { type: ProfileType; long?: boolean; className?: string }) {
  const { t } = useTranslation();
  const label = type === "enterprise" ? t("investor.type.enterprise") : long ? t("investor.type.individualLong") : t("investor.type.individual");
  return (
    <span
      className={`font-semibold rounded-full ${
        type === "enterprise"
          ? "bg-blue-500/10 text-blue-700 dark:text-blue-300"
          : "bg-purple-500/10 text-purple-700 dark:text-purple-300"
      } ${className || "text-[10px] px-1.5 py-0.5"}`}
    >
      {label}
    </span>
  );
}

interface Props {
  profile: InvestorProfile;
  rank: number;
  onView: (p: InvestorProfile) => void;
  onCompare: (p: InvestorProfile) => void;
  inCompare: boolean;
  compareDisabled: boolean;
  index?: number;
}

function ScorePill({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[10px] text-muted-foreground">{label}</span>
      <span className={`text-xs font-bold ${color}`}>{formatNumber(value)}</span>
    </div>
  );
}

export function InvestorProfileCard({
  profile, rank, onView, onCompare, inCompare, compareDisabled, index = 0,
}: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const isTop3 = rank <= 3;

  const rankBadge =
    rank === 1 ? "bg-amber-500 text-white" :
    rank === 2 ? "bg-slate-500 text-white" :
    rank === 3 ? "bg-amber-700 text-white" :
    "bg-muted text-muted-foreground";

  const compareBlocked = compareDisabled && !inCompare;
  const compareLabel = inCompare
    ? t("investor.card.removeCompare", { name: profile.name })
    : compareBlocked
    ? t("investor.card.compareFull")
    : t("investor.card.addCompare", { name: profile.name });

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04 }}
      role="button"
      tabIndex={0}
      aria-label={t("investor.card.viewAria", { name: profile.name })}
      className={`bg-card text-card-foreground border rounded-2xl p-5 flex flex-col gap-4 hover:shadow-md hover:border-primary/30 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${isTop3 ? "border-primary/20" : ""}`}
      onClick={() => onView(profile)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onView(profile); }
      }}
    >
      {/* Header row */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 ${rankBadge}`}>
            <span aria-hidden>{t("investor.rank", { rank })}</span>
            <span className="sr-only">{t("investor.rankAria", { rank })}</span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <p className="font-semibold text-sm truncate" dir="auto">{profile.name}</p>
              {profile.verified && (
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-label={t("investor.verified")} />
              )}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
              <TypeBadge type={profile.type} />
              <span className="text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded-full">
                {t(`investor.classes.${profile.classification}`)}
              </span>
            </div>
          </div>
        </div>

        {/* Ranking score */}
        <div className="text-end shrink-0">
          <p className="text-xl font-bold text-primary">{formatNumber(profile.ranking, 1)}</p>
          <p className="text-[10px] text-muted-foreground">{t("investor.short.ranking")}</p>
        </div>
      </div>

      {/* Meta */}
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <Briefcase className="w-3 h-3" aria-hidden /> {t(`investor.sectors.${profile.sector}`)}
        </span>
        <span className="flex items-center gap-1">
          <MapPin className="w-3 h-3" aria-hidden /> {t(`investor.cities.${profile.city}`)}
        </span>
      </div>

      {/* Description */}
      <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">{loc(profile.description, lang)}</p>

      {/* Scores row */}
      <div className="grid grid-cols-2 gap-y-1.5 gap-x-4 border-t pt-3">
        <ScorePill label={t("investor.short.fintwin")} value={profile.fintwinScore} color={SCORE_TEXT.fintwin} />
        <ScorePill label={t("investor.short.financial")} value={profile.financialHealthScore} color={SCORE_TEXT.financial} />
        <ScorePill label={t("investor.short.green")} value={profile.greenScore} color={SCORE_TEXT.green} />
        <ScorePill label={t("investor.short.growth")} value={profile.growthReadinessScore} color={SCORE_TEXT.growth} />
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="text-[10px] text-muted-foreground truncate">
          {loc(profile.fundingGoal, lang)} · {formatFundingRange(profile)}
        </span>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onCompare(profile); }}
          onKeyDown={(e) => e.stopPropagation()}
          disabled={compareBlocked}
          aria-pressed={inCompare}
          aria-label={compareLabel}
          title={compareLabel}
          className={`shrink-0 w-8 h-8 rounded-lg flex items-center justify-center border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            inCompare
              ? "bg-primary text-primary-foreground border-primary"
              : compareBlocked
              ? "opacity-40 cursor-not-allowed border-muted text-muted-foreground"
              : "border-muted text-muted-foreground hover:border-primary hover:text-primary"
          }`}
        >
          {inCompare ? <Check className="w-3.5 h-3.5" aria-hidden /> : <Plus className="w-3.5 h-3.5" aria-hidden />}
        </button>
      </div>
    </motion.div>
  );
}
