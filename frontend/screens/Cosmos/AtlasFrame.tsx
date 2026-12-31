/**
 * AtlasFrame.tsx - the printed border of a star chart: a double rule with a
 * degree scale around the scene. Decoration only, never in the way of a tap.
 */

import React from 'react';
import './atlas.css';

export const AtlasFrame: React.FC = () => (
  <div aria-hidden className="atlas-frame">
    <i data-edge="top" /><i data-edge="right" /><i data-edge="bottom" /><i data-edge="left" />
    {(['tl', 'tr', 'bl', 'br'] as const).map((corner) => (
      <svg key={corner} data-corner={corner} viewBox="0 0 24 24">
        <path d="M12 1.5 14 10l8.5 2L14 14l-2 8.5L10 14l-8.5-2L10 10Z" fill="currentColor" />
      </svg>
    ))}
  </div>
);

type AtlasIconName = 'chart' | 'planet' | 'moons' | 'plates';

/** The four views as line drawings, readable without the word below. */
export const AtlasIcon: React.FC<{ name: AtlasIconName; className?: string }> = ({ name, className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className={className} aria-hidden>
    {name === 'chart' && <><circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none" /><ellipse cx="12" cy="12" rx="10" ry="4.6" /><circle cx="20" cy="9.3" r="1.9" fill="currentColor" stroke="none" /><circle cx="5" cy="15.4" r="1.5" fill="currentColor" stroke="none" /></>}
    {name === 'planet' && <><circle cx="12" cy="12" r="7" /><path d="M5.6 9.6c3 1.6 5-.8 8 .3 1.8.7 3.2.5 4.7-.3M6.6 16.4c2.6-1.4 4.6.4 7.6-.6" /></>}
    {name === 'moons' && <><circle cx="10" cy="13" r="5.4" /><circle cx="19" cy="6" r="2.4" fill="currentColor" stroke="none" /><circle cx="19.6" cy="17.6" r="1.6" fill="currentColor" stroke="none" /></>}
    {name === 'plates' && <><rect x="3.5" y="3.5" width="7" height="7" rx="1.4" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.4" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.4" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.4" /></>}
  </svg>
);
