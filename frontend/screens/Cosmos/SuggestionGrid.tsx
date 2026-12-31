import React from "react";
import type { TopicSuggestionItemDTO } from "./apiCosmosClient";
import { SuggestionCard } from "./SuggestionCard";
import "./suggestions.css";

interface SuggestionGridProps {
  items: TopicSuggestionItemDTO[];
  isLoading?: boolean;
  onSelect: (item: TopicSuggestionItemDTO) => void;
  lastInsertedSuggestionId?: string | null;
  maxItems?: number;
  /** The idea already taken over into the form. */
  selectedTitle?: string;
}

export const SuggestionGrid: React.FC<SuggestionGridProps> = ({
  items,
  isLoading = false,
  onSelect,
  lastInsertedSuggestionId = null,
  maxItems,
  selectedTitle,
}) => {
  const visibleItems = React.useMemo(() => {
    if (typeof maxItems !== "number") return items;
    const shown = items.slice(0, maxItems);
    if (!lastInsertedSuggestionId || shown.some((item) => item.suggestionId === lastInsertedSuggestionId)) return shown;
    const inserted = items.find((item) => item.suggestionId === lastInsertedSuggestionId);
    if (!inserted) return shown;
    return [...shown.slice(0, maxItems - 1), inserted];
  }, [items, lastInsertedSuggestionId, maxItems]);

  if (isLoading && visibleItems.length === 0) {
    return (
      <div className="idea-grid" aria-busy="true" aria-live="polite">
        {Array.from({ length: 6 }, (_, index) => <div key={index} className="idea-card idea-card--blank" />)}
      </div>
    );
  }

  return (
    <div className="idea-grid">
      {visibleItems.map((item) => (
        <SuggestionCard
          key={item.suggestionId}
          item={item}
          onSelect={onSelect}
          selected={selectedTitle === undefined ? undefined : item.topicTitle === selectedTitle}
          isNew={item.suggestionId === lastInsertedSuggestionId}
          isOptimistic={item.suggestionId.startsWith("optimistic_")}
        />
      ))}
    </div>
  );
};
