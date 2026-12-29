/**
 * CosmosHomeCard.tsx - the way into the Lernkosmos on the start page: a panel of
 * navy cloth with a paper night sky. The row of discs shows the child's own
 * worlds, each as big as it has grown. No three.js here: that loads on /cosmos.
 */

import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

import { AREA_CLOTH } from '@/components/book/bookCloth';
import { PaperVista, type VistaFigure } from '@/components/popup/PaperVista';
import type { CosmosState } from './CosmosTypes';
import { resolveCosmosDomains } from './CosmosAssetsRegistry';
import { computePlanetEvolution } from './CosmosEvolution';
import { countUnseenGrowth } from './CosmosSeenState';

const CosmosHomeCard: React.FC<{ cosmosState: CosmosState; /** Who stands on the moon. */ explorer?: VistaFigure }> = ({ cosmosState, explorer }) => {
  const navigate = useNavigate();
  const grownWorlds = useMemo(
    () => (cosmosState.seenKey ? countUnseenGrowth(cosmosState.seenKey, cosmosState) : 0),
    [cosmosState]
  );
  const worlds = useMemo(
    () => resolveCosmosDomains(cosmosState.domains.map((entry) => entry.domainId)).map((domain) => {
      const progress = cosmosState.domains.find((entry) => entry.domainId === domain.id);
      return { id: domain.id, color: domain.color, stage: progress ? computePlanetEvolution(progress, domain.planetType).stage : 0 };
    }),
    [cosmosState.domains]
  );
  const growing = worlds.filter((world) => world.stage > 0).length;

  return (
    <button type="button" onClick={() => navigate('/cosmos')} className="cosmos-home group" data-cloth={AREA_CLOTH.game} data-vista-field>
      <span aria-hidden className="cosmos-home-sky">
        <span className="ah-light" />
        <PaperVista world="space" figures={explorer ? [explorer] : undefined} className="cosmos-home-vista" />
      </span>
      <span className="cosmos-home-copy">
        <span role="heading" aria-level={2} className="cosmos-home-title">Lernkosmos</span>
        <span className="cosmos-home-line">
          {grownWorlds > 0
            ? grownWorlds === 1 ? 'Eine Welt ist gewachsen!' : `${grownWorlds} Welten sind gewachsen!`
            : growing > 0
              ? `${growing} ${growing === 1 ? 'Welt wächst' : 'Welten wachsen'}`
              : `${worlds.length} Welten warten auf dich`}
        </span>
        <span aria-hidden className="cosmos-home-worlds">
          {worlds.slice(0, 9).map((world, index) => (
            <i key={world.id} data-new={world.stage === 0 || undefined} style={{ '--c': world.color, '--s': `${0.95 + world.stage * 0.2}rem`, '--i': index } as React.CSSProperties} />
          ))}
        </span>
        <span className="cosmos-home-key talea-key-paper">Los!<ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden /></span>
      </span>
    </button>
  );
};

export default CosmosHomeCard;
