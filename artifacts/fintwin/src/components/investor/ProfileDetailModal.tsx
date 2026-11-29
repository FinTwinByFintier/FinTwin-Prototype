import { useState } from "react";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MapPin, Briefcase, Calendar, ShieldCheck, TrendingUp, Leaf, Star, Plus, Check, Info } from "lucide-react";
import { formatMonth, formatNumber } from "@/lib/format";
import { DemoBadge } from "@/components/common/DemoBadge";
import {
  generateStandoutReasons,
  loc,
  formatFundingRange,
  type InvestorProfile,
} from "@/data/investorMockData";
import { ExpressInterestModal } from "@/components/investor/ExpressInterestModal";
import { SCORE_TEXT, TypeBadge } from "@/components/investor/InvestorProfileCard";

interface Props {
  profile: InvestorProfile | null;
  onClose: () => void;
  onCompare: (p: InvestorProfile) => void;
  inCompare: boolean;
  compareDisabled: boolean;
}

function ScoreBar({ label, value, color, barColor }: { label: string; value: number; color: string; barColor: string }) {
  const { t } = useTranslation();
  return (
    <div>
      <div className="flex justify-between items-center gap-2 mb-1">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className={`text-sm font-bold ${color}`}>{t("investor.outOf100", { value: formatNumber(value) })}</span>
      </div>
      <div
        className="h-2 bg-muted rounded-full overflow-hidden"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
      >
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${value}%` }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className={`h-full rounded-full ${barColor}`}
        />
      </div>
    </div>
  );
}

export function ProfileDetailModal({ profile, onClose, onCompare, inCompare, compareDisabled }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [interestOpen, setInterestOpen] = useState(false);

  if (!profile) return null;

  const standout = generateStandoutReasons(profile);
  const compareBlocked = compareDisabled && !inCompare;

  return (
    <>
      <Dialog open={!!profile} onOpenChange={(o) => { if (!o) onClose(); }}>
        <DialogContent className="max-w-2xl w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto rounded-3xl">
          <DialogHeader className="pb-0 text-start">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pe-6">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <DialogTitle className="text-lg" dir="auto">{profile.name}</DialogTitle>
                  <DemoBadge />
                  {profile.verified && (
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                      <ShieldCheck className="w-3 h-3" aria-hidden /> {t("investor.verified")}
                    </span>
                  )}
                </div>
                <DialogDescription asChild>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><Briefcase className="w-3 h-3" aria-hidden />{t(`investor.sectors.${profile.sector}`)}</span>
                    <span className="flex items-center gap-1"><MapPin className="w-3 h-3" aria-hidden />{t(`investor.cities.${profile.city}`)}</span>
                    <span className="flex items-center gap-1"><Calendar className="w-3 h-3" aria-hidden />{t("investor.detail.yearsOperating", { count: profile.yearsOperating })}</span>
                  </div>
                </DialogDescription>
              </div>
              <div className="sm:text-end shrink-0">
                <p className="text-3xl font-bold text-primary">{formatNumber(profile.ranking, 1)}</p>
                <p className="text-[10px] text-muted-foreground">{t("investor.scores.ranking")}</p>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-5 mt-2">
            {/* Sample-data notice */}
            <div className="flex items-start gap-2 text-xs bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 rounded-xl px-3 py-2.5">
              <Info className="w-4 h-4 shrink-0 mt-px" aria-hidden />
              <p>{t("investor.detail.sampleNote")}</p>
            </div>

            {/* Badges */}
            <div className="flex flex-wrap gap-2">
              <TypeBadge type={profile.type} long className="text-xs px-3 py-1" />
              <span className="text-xs font-semibold px-3 py-1 rounded-full bg-muted text-muted-foreground">
                {t("investor.classLong", { size: t(`investor.classes.${profile.classification}`) })}
              </span>
              <span className="text-xs font-semibold px-3 py-1 rounded-full bg-muted text-muted-foreground">
                {t("investor.detail.lastUpdated", { date: formatMonth(profile.lastUpdated) })}
              </span>
            </div>

            {/* Description */}
            <p className="text-sm text-muted-foreground leading-relaxed">{loc(profile.description, lang)}</p>

            {/* Funding */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-muted/40 rounded-2xl p-4">
                <p className="text-xs text-muted-foreground mb-1">{t("investor.detail.fundingGoal")}</p>
                <p className="font-semibold text-sm">{loc(profile.fundingGoal, lang)}</p>
              </div>
              <div className="bg-muted/40 rounded-2xl p-4">
                <p className="text-xs text-muted-foreground mb-1">{t("investor.detail.fundingRange")}</p>
                <p className="font-semibold text-sm">{formatFundingRange(profile)}</p>
              </div>
            </div>

            {/* Scores */}
            <div className="bg-card border rounded-2xl p-5 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("investor.detail.platformScores")}</h3>
              <ScoreBar label={t("investor.weighted", { label: t("investor.scores.fintwin"), weight: "0.40" })} value={profile.fintwinScore} color={SCORE_TEXT.fintwin} barColor="bg-primary" />
              <ScoreBar label={t("investor.weighted", { label: t("investor.scores.financial"), weight: "0.30" })} value={profile.financialHealthScore} color={SCORE_TEXT.financial} barColor="bg-blue-500" />
              <ScoreBar label={t("investor.weighted", { label: t("investor.scores.green"), weight: "0.20" })} value={profile.greenScore} color={SCORE_TEXT.green} barColor="bg-emerald-500" />
              <ScoreBar label={t("investor.weighted", { label: t("investor.scores.growth"), weight: "0.10" })} value={profile.growthReadinessScore} color={SCORE_TEXT.growth} barColor="bg-violet-500" />
            </div>

            {/* Why this profile stands out */}
            {standout.length > 0 && (
              <div className="bg-primary/5 border border-primary/20 rounded-2xl p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Star className="w-4 h-4 text-primary" aria-hidden />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-primary">{t("investor.detail.standoutTitle")}</h3>
                </div>
                <ul className="space-y-1.5">
                  {standout.map((r) => (
                    <li key={r.key} className="flex items-start gap-2 text-sm">
                      <span className="text-primary mt-0.5 shrink-0" aria-hidden>·</span>
                      {"count" in r
                        ? t(`investor.standout.${r.key}`, { count: r.count })
                        : t(`investor.standout.${r.key}`)}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Sustainability highlights */}
            {profile.sustainabilityHighlights.length > 0 && (
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <Leaf className={`w-4 h-4 ${SCORE_TEXT.green}`} aria-hidden />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("investor.detail.sustainability")}</h3>
                </div>
                <ul className="space-y-1.5">
                  {profile.sustainabilityHighlights.map((h, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                      <span className={`mt-0.5 shrink-0 ${SCORE_TEXT.green}`} aria-hidden>✓</span>
                      {loc(h, lang)}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Investment highlights */}
            {profile.investmentHighlights.length > 0 && (
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <TrendingUp className={`w-4 h-4 rtl-flip ${SCORE_TEXT.financial}`} aria-hidden />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{t("investor.detail.investment")}</h3>
                </div>
                <ul className="space-y-1.5">
                  {profile.investmentHighlights.map((h, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                      <span className={`mt-0.5 shrink-0 ${SCORE_TEXT.financial}`} aria-hidden>·</span>
                      {loc(h, lang)}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t">
              <button
                type="button"
                onClick={() => setInterestOpen(true)}
                className="flex-1 py-3 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                {t("investor.detail.expressInterest")}
              </button>
              <button
                type="button"
                onClick={() => onCompare(profile)}
                disabled={compareBlocked}
                aria-pressed={inCompare}
                title={compareBlocked ? t("investor.card.compareFull") : undefined}
                className={`flex-1 py-3 rounded-xl border font-semibold text-sm transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  inCompare
                    ? "border-primary text-primary bg-primary/5"
                    : compareBlocked
                    ? "opacity-40 cursor-not-allowed border-muted text-muted-foreground"
                    : "border-muted text-muted-foreground hover:border-primary hover:text-primary"
                }`}
              >
                {inCompare
                  ? <><Check className="w-4 h-4" aria-hidden /> {t("investor.detail.inCompare")}</>
                  : <><Plus className="w-4 h-4" aria-hidden /> {t("investor.detail.addCompare")}</>}
              </button>
            </div>
            {compareBlocked && (
              <p className="text-xs text-muted-foreground text-center -mt-2">{t("investor.card.compareFull")}</p>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <ExpressInterestModal
        profile={profile}
        open={interestOpen}
        onClose={() => setInterestOpen(false)}
      />
    </>
  );
}
