import { useState, useId } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CheckCircle2, Info } from "lucide-react";
import { DemoBadge } from "@/components/common/DemoBadge";
import type { InvestorProfile } from "@/data/investorMockData";

interface Props {
  profile: InvestorProfile;
  open: boolean;
  onClose: () => void;
}

const INTEREST_TYPES = ["equity", "debt", "mentorship", "partnership", "grant", "other"] as const;

const EMPTY = { investorName: "", organization: "", email: "", message: "", interestType: "" };

const inputCls =
  "w-full px-3 py-2.5 rounded-xl border bg-background text-foreground text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function ExpressInterestModal({ profile, open, onClose }: Props) {
  const { t } = useTranslation();
  const id = useId();
  const [form, setForm] = useState(EMPTY);
  const [submitted, setSubmitted] = useState(false);

  const set = (k: keyof typeof form, v: string) =>
    setForm((prev) => ({ ...prev, [k]: v }));

  const valid = !!(form.investorName.trim() && form.email.includes("@") && form.interestType);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    // Demo only: nothing is sent to any server and nothing is stored.
    setForm(EMPTY);
    setSubmitted(true);
  };

  const handleOpenChange = (next: boolean) => {
    if (next) return;
    onClose();
    setTimeout(() => { setSubmitted(false); setForm(EMPTY); }, 300);
  };

  const req = <span className="text-destructive" aria-hidden> *</span>;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto rounded-3xl">
        <DialogHeader className="text-start">
          <div className="flex items-center gap-2 flex-wrap pe-6">
            <DialogTitle className="text-base">{t("investor.interest.title")}</DialogTitle>
            <DemoBadge />
          </div>
          <DialogDescription className="text-xs text-muted-foreground mt-1">
            <span dir="auto">{profile.name}</span> · {t(`investor.sectors.${profile.sector}`)}
          </DialogDescription>
        </DialogHeader>

        <AnimatePresence mode="wait">
          {submitted ? (
            <motion.div
              key="done"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex flex-col items-center gap-4 py-8 text-center"
              role="status"
            >
              <div className="w-14 h-14 rounded-full bg-emerald-500/10 flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7 text-emerald-700 dark:text-emerald-400" aria-hidden />
              </div>
              <div>
                <p className="font-semibold">{t("investor.interest.doneTitle")}</p>
                <p className="text-sm text-muted-foreground mt-1">{t("investor.interest.doneBody")}</p>
              </div>
              <button
                type="button"
                onClick={() => handleOpenChange(false)}
                className="px-6 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                {t("investor.interest.close")}
              </button>
            </motion.div>
          ) : (
            <motion.form
              key="form"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              onSubmit={handleSubmit}
              className="space-y-3 mt-2"
              noValidate
            >
              <div className="flex items-start gap-2 text-xs bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 rounded-xl px-3 py-2.5">
                <Info className="w-4 h-4 shrink-0 mt-px" aria-hidden />
                <p>{t("investor.interest.demoNote")}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor={`${id}-name`} className="text-xs font-medium mb-1 block">
                    {t("investor.interest.name")}{req}
                  </label>
                  <input
                    id={`${id}-name`}
                    value={form.investorName}
                    onChange={(e) => set("investorName", e.target.value)}
                    placeholder={t("investor.interest.namePlaceholder")}
                    required
                    aria-required
                    autoComplete="off"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor={`${id}-org`} className="text-xs font-medium mb-1 block">
                    {t("investor.interest.organization")}
                  </label>
                  <input
                    id={`${id}-org`}
                    value={form.organization}
                    onChange={(e) => set("organization", e.target.value)}
                    placeholder={t("investor.interest.organizationPlaceholder")}
                    autoComplete="off"
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label htmlFor={`${id}-email`} className="text-xs font-medium mb-1 block">
                  {t("investor.interest.email")}{req}
                </label>
                <input
                  id={`${id}-email`}
                  type="email"
                  dir="ltr"
                  value={form.email}
                  onChange={(e) => set("email", e.target.value)}
                  placeholder={t("investor.interest.emailPlaceholder")}
                  required
                  aria-required
                  autoComplete="off"
                  className={`${inputCls} text-start`}
                />
              </div>

              <div>
                <label htmlFor={`${id}-type`} className="text-xs font-medium mb-1 block">
                  {t("investor.interest.interestType")}{req}
                </label>
                <select
                  id={`${id}-type`}
                  value={form.interestType}
                  onChange={(e) => set("interestType", e.target.value)}
                  required
                  aria-required
                  className={inputCls}
                >
                  <option value="">{t("investor.interest.interestTypePlaceholder")}</option>
                  {INTEREST_TYPES.map((k) => (
                    <option key={k} value={k}>{t(`investor.interest.types.${k}`)}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor={`${id}-msg`} className="text-xs font-medium mb-1 block">
                  {t("investor.interest.message")}
                </label>
                <textarea
                  id={`${id}-msg`}
                  value={form.message}
                  onChange={(e) => set("message", e.target.value)}
                  placeholder={t("investor.interest.messagePlaceholder")}
                  rows={3}
                  className={`${inputCls} resize-none`}
                />
              </div>

              <p className="text-[11px] text-muted-foreground">
                <span className="text-destructive" aria-hidden>*</span> {t("investor.interest.required")}
              </p>

              <button
                type="submit"
                disabled={!valid}
                className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                {t("investor.interest.submit")}
              </button>
            </motion.form>
          )}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}
