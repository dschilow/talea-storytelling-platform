import React, { useEffect, useRef } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { CoinRow } from "./LibraryCard";

type UpgradePlanModalProps = {
  open: boolean;
  title?: string;
  message: string;
  onClose: () => void;
};

export default function UpgradePlanModal({
  open,
  title = "Die Karte ist leer",
  message,
  onClose,
}: UpgradePlanModalProps) {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const mainAction = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    mainAction.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); before?.focus?.({ preventScroll: true }); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const openBilling = () => {
    onClose();
    navigate("/settings?section=billing#/billing");
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-[160] bg-black/45"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.16 } }}
            data-talea-android-back onClick={onClose}
          />
          <motion.div
            className="fixed inset-x-3 top-1/2 z-[170] mx-auto max-w-md -translate-y-1/2 rounded-3xl border border-[var(--talea-border-soft)] bg-[var(--talea-surface-primary)] p-5 shadow-[var(--talea-shadow-strong)]"
            initial={reduceMotion ? false : { opacity: 0, scale: 0.98, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, scale: 0.98, y: 4, transition: { duration: 0.16 } }}
            transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 340, damping: 28 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="talea-upgrade-title"
          >
            <button
              type="button"
              data-talea-android-back onClick={onClose}
              className="absolute right-3 top-3 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--talea-border-soft)] bg-[var(--talea-surface-inset)] text-[var(--talea-text-secondary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
              aria-label="Schließen"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Nothing left to spend: the punched card says it before the words do. */}
            <div className="sub-scope sub-empty mb-5 mt-1" aria-hidden="true">
              <div className="sub-card !p-4"><CoinRow usage={{ limit: 5, used: 5, remaining: 0 }} icon="stories" label="" /></div>
            </div>

            <h3
              id="talea-upgrade-title"
              className="pr-8 text-3xl leading-tight text-[var(--talea-text-primary)]"
              style={{ fontFamily: 'var(--talea-font-display)' }}
            >
              {title}
            </h3>
            <p className="mt-2 text-[16px] leading-relaxed text-[var(--talea-text-secondary)]">{message}</p>

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                data-talea-android-back onClick={onClose}
                className="inline-flex min-h-12 flex-1 items-center justify-center rounded-2xl border border-[var(--talea-border-soft)] bg-[var(--talea-surface-inset)] px-4 py-2.5 text-[16px] font-semibold text-[var(--talea-text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
              >
                Später
              </button>
              <button
                ref={mainAction}
                type="button"
                onClick={openBilling}
                className="talea-key inline-flex min-h-12 flex-1 items-center justify-center rounded-2xl bg-[var(--primary)] px-4 py-2.5 text-[16px] font-bold text-[var(--primary-foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
              >
                Pläne ansehen
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

