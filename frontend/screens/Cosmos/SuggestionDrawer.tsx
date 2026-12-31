import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus, X } from "lucide-react";
import type { TopicSuggestionItemDTO } from "./apiCosmosClient";
import { SuggestionGrid } from "./SuggestionGrid";

interface SuggestionDrawerProps {
  open: boolean;
  title?: string;
  items: TopicSuggestionItemDTO[];
  isLoading?: boolean;
  isRefreshing?: boolean;
  error?: string | null;
  lastInsertedSuggestionId?: string | null;
  onClose: () => void;
  onRefreshOne: () => void;
  onSelect: (item: TopicSuggestionItemDTO) => void;
}

export const SuggestionDrawer: React.FC<SuggestionDrawerProps> = ({
  open,
  title = "Weiterlernen",
  items,
  isLoading = false,
  isRefreshing = false,
  error = null,
  lastInsertedSuggestionId = null,
  onClose,
  onRefreshOne,
  onSelect,
}) => {
  const closeRef = React.useRef<HTMLButtonElement>(null);
  const titleId = React.useId();

  React.useEffect(() => {
    if (!open) return;
    closeRef.current?.focus({ preventScroll: true });
    // Escape closes only this sheet, not the planet behind it.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose, open]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="shade"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 z-40 bg-black/55"
            data-talea-android-back
            onClick={onClose}
          />
          <motion.div
            key="sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 32 }}
            className="idea-drawer"
          >
            <section className="idea-sheet">
              <header>
                <div>
                  <h2 id={titleId}>{title}</h2>
                  <p>Such dir eine Karte aus. Daraus wird deine nächste Doku.</p>
                </div>
                <button ref={closeRef} type="button" onClick={onClose} aria-label="Schließen" className="idea-round"><X className="h-5 w-5" /></button>
              </header>
              <div>
                {error && <p className="idea-error" role="alert">{error}</p>}
                <SuggestionGrid items={items} isLoading={isLoading} onSelect={onSelect} lastInsertedSuggestionId={lastInsertedSuggestionId} maxItems={18} />
                <button type="button" onClick={onRefreshOne} disabled={isRefreshing} className="idea-more">
                  <Plus className="h-5 w-5" aria-hidden />{isRefreshing ? "Neue Idee kommt …" : "Noch eine Idee"}
                </button>
              </div>
            </section>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
