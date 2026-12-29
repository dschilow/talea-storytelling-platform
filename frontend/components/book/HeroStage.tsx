import React from 'react';

import { cn } from '@/lib/utils';
import { clothFor, type BookCloth } from './bookCloth';
import { PaperStage } from './PaperStage';

interface HeroStageProps {
  id: string;
  name: string;
  imageUrl?: string | null;
  cloth?: BookCloth;
  /** Generated figures stand on plain paper and are cut out of it. Photos keep their background. */
  cutout?: boolean;
  /** Small line under the name. */
  note?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}

/**
 * A figure on its own little paper stage with the name written by hand below. Presentation only; a parent with `hero-hit` makes the
 * figure hop when it is touched.
 */
export const HeroStage: React.FC<HeroStageProps> = ({ id, name, imageUrl, cloth, cutout = true, note, className, children }) => (
  <span className={cn('hero-stage', className)} data-cloth={cloth ?? clothFor(id)}>
    <PaperStage id={id} imageUrl={imageUrl} photo={!cutout}>{children}</PaperStage>
    <span className="hero-stage-label">
      <span className="talea-hand hero-stage-name" style={{ fontSize: name.length > 15 ? "0.84rem" : name.length > 10 ? "0.98rem" : undefined }}>{name}</span>
      {note ? <span className="hero-stage-note">{note}</span> : null}
    </span>
  </span>
);

export default HeroStage;
