import React from "react";
import { Headphones, Lock } from "lucide-react";
import RevealImage from "@/components/common/RevealImage";
import { clothFor } from "@/components/book/bookCloth";
import { cn } from "@/lib/utils";
import { formatRelease, type LibraryEpisodeCard } from "../libraryShared";

/** What the volume shows; `episode` stays empty for a story outside the count, `wrapLabel` names why it is still wrapped. */
type EpisodeVolumeCard = Partial<Pick<LibraryEpisodeCard, "coverImageUrl" | "available" | "locked" | "progress" | "hasAudio" | "publishAt" | "isNew">> & {
  episode?: number | null;
  wrapLabel?: string;
};

/**
 * An Originals episode as a landscape picture book: every volume of a series has
 * the same cloth spine with its number. A volume that is not out yet is still
 * wrapped in paper and string, so a child sees "not yet" without reading.
 */
export const EpisodeVolume: React.FC<{ card: EpisodeVolumeCard; seriesSlug: string; className?: string }> = ({ card, seriesSlug, className }) => {
  const wrapped = !card.available && !card.locked;
  return (
    <span className={cn("ep", className)} data-cloth={clothFor(seriesSlug)} data-open-from>
      <span aria-hidden className="ep-back" />
      <span aria-hidden className="ep-pages" />
      {card.progress === "started" ? <span aria-hidden className="ep-ribbon" /> : null}
      <span className="ep-cover">
        <span className="ep-spine"><span>{card.episode}</span></span>
        <span className="ep-picture">
          {card.coverImageUrl ? <RevealImage src={card.coverImageUrl} alt="" loading="lazy" draggable={false} className={cn(card.locked && "saturate-50")} /> : null}
          {card.locked ? (
            <span className="ep-lock"><Lock className="h-5 w-5" aria-hidden="true" /> Mit Abo</span>
          ) : null}
          {card.hasAudio && !card.locked && !wrapped ? (
            <span className="ep-audio"><Headphones className="h-[1.15rem] w-[1.15rem]" aria-hidden="true" /></span>
          ) : null}
        </span>
        {wrapped ? (
          <span className="ep-wrap">
            <span className="ep-tag">{card.wrapLabel ?? (card.publishAt ? formatRelease(card.publishAt).replace(/^\w/, (letter) => letter.toUpperCase()) : "Bald")}</span>
          </span>
        ) : null}
        {card.isNew ? <span className="ep-flag">Neu</span> : null}
      </span>
    </span>
  );
};
