import React from "react";
import { motion } from "framer-motion";
import { ArrowRight, Check, Compass, Layers3, RotateCcw } from "lucide-react";
import type { TopicSuggestionItemDTO } from "./apiCosmosClient";

interface SuggestionCardProps {
  item: TopicSuggestionItemDTO;
  onSelect: (item: TopicSuggestionItemDTO) => void;
  /** Just arrived: slides in from the side. */
  isNew?: boolean;
  isOptimistic?: boolean;
  /** Set where a card is chosen instead of opened. */
  selected?: boolean;
}

const KIND: Record<TopicSuggestionItemDTO["kind"], { label: string; Icon: typeof Compass }> = {
  broaden: { label: "Neues entdecken", Icon: Compass },
  deepen: { label: "Tiefer eintauchen", Icon: Layers3 },
  retention: { label: "Wieder auffrischen", Icon: RotateCcw },
};

/** One idea for the next doku, as an index card. */
export const SuggestionCard: React.FC<SuggestionCardProps> = ({ item, onSelect, isNew = false, isOptimistic = false, selected }) => {
  const { label, Icon } = KIND[item.kind] ?? KIND.broaden;
  return (
    <motion.button
      type="button"
      layout
      initial={isNew ? { opacity: 0, x: 48, rotate: 2 } : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, x: 0, y: 0, rotate: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: isNew ? 0.5 : 0.28, ease: [0.22, 1, 0.36, 1] }}
      onClick={() => !isOptimistic && onSelect(item)}
      disabled={isOptimistic}
      aria-busy={isOptimistic || undefined}
      aria-pressed={selected}
      className="idea-card"
    >
      <span className="idea-kind"><Icon aria-hidden />{label}</span>
      <span className="idea-title">{item.topicTitle}</span>
      <span className="idea-text">{isOptimistic ? "Die Idee wird gerade notiert …" : item.teaserKid}</span>
      {item.reasonParent && !isOptimistic && <span className="idea-why">{item.reasonParent}</span>}
      {selected ? <Check aria-hidden className="idea-go" strokeWidth={3} /> : selected === undefined ? <ArrowRight aria-hidden className="idea-go" /> : <i aria-hidden className="idea-go idea-pick" />}
    </motion.button>
  );
};
