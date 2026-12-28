import React from 'react';
import { UserRound } from 'lucide-react';

import RevealImage from '@/components/common/RevealImage';
import { cn } from '@/lib/utils';
import { clothFor, type BookCloth } from './bookCloth';

interface HeroStageProps {
  id: string;
  name: string;
  imageUrl?: string | null;
  cloth?: BookCloth;
  /** Generated figures stand on ivory paper: printing them onto the tint drops the background. Photos keep theirs. */
  cutout?: boolean;
  /** Small line under the name. */
  note?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}

/**
 * A figure on its own little stage: tinted paper, the figure printed onto it and
 * the name written by hand. Presentation only; a parent with `hero-hit` makes the
 * figure hop when it is touched.
 */
export const HeroStage: React.FC<HeroStageProps> = ({ id, name, imageUrl, cloth, cutout = true, note, className, children }) => (
  <span className={cn('hero-stage', className)} data-cloth={cloth ?? clothFor(id)}>
    <span className="hero-stage-set">
      <span aria-hidden className="hero-stage-floor" />
      {imageUrl ? (
        <RevealImage src={imageUrl} alt="" loading="lazy" draggable={false} className={cn('hero-stage-figure', !cutout && 'hero-stage-photo')} />
      ) : (
        <span className="hero-stage-figure grid place-items-center text-[var(--cloth)]"><UserRound className="h-1/3 w-1/3" strokeWidth={1.2} aria-hidden /></span>
      )}
      {children}
    </span>
    <span className="hero-stage-label">
      <span className="talea-hand hero-stage-name" style={{ fontSize: name.length > 15 ? "0.84rem" : name.length > 10 ? "0.98rem" : undefined }}>{name}</span>
      {note ? <span className="hero-stage-note">{note}</span> : null}
    </span>
  </span>
);

export default HeroStage;
