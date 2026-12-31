import React, { useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight } from 'lucide-react';

import { playPaper } from '../../utils/paperSound';
import { DollStage } from './DollStage';
import { Stations, type StudioStation } from './Stations';
import './studio.css';

interface StudioProps {
  stations: StudioStation[];
  active: number;
  onGo: (index: number) => void;
  stage: Omit<React.ComponentProps<typeof DollStage>, 'className'>;
  children: React.ReactNode;
  /** What is still missing before the next station; the button then leads to it. */
  missing?: { hint: string; fieldId: string };
  /** Leaves the studio from the first station. */
  onLeave?: () => void;
  labels?: { back: string; next: string };
}

/** The craft studio both screens share, making a new figure and changing one. */
export const Studio: React.FC<StudioProps> = ({ stations, active, onGo, stage, children, missing, onLeave, labels = { back: 'Zurück', next: 'Weiter' } }) => {
  const topRef = useRef<HTMLDivElement>(null);
  const go = (index: number) => {
    if (index === active || index < 0 || index >= stations.length || (index > active && missing)) return;
    onGo(index);
    playPaper('turn');
    // The next station starts at its top, also when "Weiter" was far down the page.
    if ((topRef.current?.getBoundingClientRect().top ?? 0) < 0) topRef.current?.scrollIntoView({ block: 'start' });
  };

  return (
    <div ref={topRef} className="scroll-mt-4" data-cloth="mustard">
      <Stations stations={stations} active={active} reachable={!missing} onGo={go} />
      <div className="mt-4 flex flex-col gap-x-9 gap-y-7 lg:mt-6 lg:grid lg:grid-cols-[minmax(19rem,25rem)_minmax(0,1fr)] lg:items-start">
        <DollStage {...stage} className="!sticky top-2 z-20 h-[12.5rem] shrink-0 lg:top-6 lg:h-[min(38rem,calc(100vh-3rem))]" />
        <div className="min-w-0">
          <div className="studio-sheet">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={stations[active].key} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2 }}>
                {children}
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="mt-6 flex items-center justify-between gap-3">
            {active > 0 || onLeave ? (
              <button type="button" onClick={active > 0 ? () => go(active - 1) : onLeave} className="studio-key studio-key--quiet"><ArrowLeft className="h-5 w-5" aria-hidden />{labels.back}</button>
            ) : <span />}
            {active < stations.length - 1 ? (
              <button type="button" className="studio-key" aria-describedby={missing ? 'studio-missing' : undefined} onClick={() => (missing ? document.getElementById(missing.fieldId)?.focus() : go(active + 1))}>
                {labels.next}<ArrowRight className="h-5 w-5" aria-hidden />
              </button>
            ) : null}
          </div>
          {missing ? <p id="studio-missing" className="mt-3 text-right text-[15.5px] text-[var(--talea-text-secondary)]">{missing.hint}</p> : null}
        </div>
      </div>
    </div>
  );
};
