import React, { useEffect, useRef, useState } from 'react';

import { cn } from '@/lib/utils';
import { BACK, drawBack, drawFront, type WorldName, type WorldPalette } from './paperArt';
import { useCutout } from './useCutout';
import './PaperVista.css';

export interface VistaFigure { id: string; imageUrl?: string | null }

interface PaperVistaProps {
  world: WorldName;
  seed?: string;
  palette?: WorldPalette;
  /** Paper figures that stand in front of the scenery. */
  figures?: VistaFigure[];
  className?: string;
}

const Figure: React.FC<{ figure: VistaFigure; place: number }> = ({ figure, place }) => {
  const cut = useCutout(figure.imageUrl);
  if (!cut && !(cut === null && figure.imageUrl)) return null;
  return (
    <span className="pv-figure" style={{ '--at': place } as React.CSSProperties}>
      <img src={cut ? cut.url : figure.imageUrl ?? undefined} alt="" draggable={false} className={cut ? undefined : 'pv-photo'} />
    </span>
  );
};

/**
 * Cut-paper scenery that stands up on the lower edge of a header, the flat
 * cousin of the pop-up book: sheets behind one another that shift a little with
 * the pointer. Decoration only.
 */
export const PaperVista: React.FC<PaperVistaProps> = ({ world, seed = world, palette, figures = [], className }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const [up, setUp] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    let alive = true;
    const paint = () => {
      if (!alive) return;
      const scale = Math.min(1, (root.offsetWidth * Math.min(window.devicePixelRatio || 1, 2)) / BACK.width);
      const back = drawBack(world, seed, { scale, palette });
      const front = drawFront(world, seed, { scale, palette });
      root.querySelector('.pv-back')?.replaceChildren(back);
      root.querySelector('.pv-front')?.replaceChildren(front);
      requestAnimationFrame(() => { if (alive) setUp(true); });
    };
    // After the page itself has been painted.
    const timer = window.setTimeout(paint, 60);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [palette, seed, world]);

  useEffect(() => {
    const root = rootRef.current;
    const field = root?.closest<HTMLElement>('[data-vista-field]') ?? root?.parentElement;
    if (!root || !field || !window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return undefined;
    let frame = 0;
    const onMove = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = field.getBoundingClientRect();
        root.style.setProperty('--px', (((event.clientX - box.left) / box.width) * 2 - 1).toFixed(3));
      });
    };
    field.addEventListener('pointermove', onMove, { passive: true });
    return () => { cancelAnimationFrame(frame); field.removeEventListener('pointermove', onMove); };
  }, []);

  return (
    <div ref={rootRef} aria-hidden className={cn('pv', className)} data-up={up || undefined}>
      <span className="pv-sheet pv-back" />
      {figures.length ? <span className="pv-sheet pv-cast">{figures.slice(0, 5).map((figure, index) => <Figure key={figure.id} figure={figure} place={index} />)}</span> : null}
      <span className="pv-sheet pv-front" />
    </div>
  );
};

export default PaperVista;
