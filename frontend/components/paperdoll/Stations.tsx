import React from 'react';
import { motion } from 'framer-motion';
import { Scissors, type LucideIcon } from 'lucide-react';

import './studio.css';

export interface StudioStation { key: string; label: string }

/** A tool runs along the dashed line to the station you are at: scissors in the studio, a magnifier in the doku wizard. */
export const Stations: React.FC<{ stations: StudioStation[]; active: number; reachable: boolean; onGo: (index: number) => void; Icon?: LucideIcon }> = ({ stations, active, reachable, onGo, Icon = Scissors }) => {
  const at = `${(active / (stations.length - 1)) * 100}%`;
  const spring = { type: 'spring', stiffness: 120, damping: 20 } as const;
  return (
    <nav className="studio-steps" aria-label="Fortschritt" style={{ '--stations': stations.length } as React.CSSProperties}>
      <span className="studio-cut" aria-hidden>
        <motion.b initial={false} animate={{ width: at }} transition={spring} />
        <motion.span className="absolute top-0" initial={false} animate={{ left: at }} transition={spring}><Icon /></motion.span>
      </span>
      {stations.map((station, index) => (
        <button key={station.key} type="button" className="studio-step" aria-label={`${index + 1}. ${station.label}`} aria-current={index === active ? 'step' : undefined} disabled={index > active && !reachable} onClick={() => onGo(index)}>
          <span>{station.label}</span>
        </button>
      ))}
    </nav>
  );
};
