/**
 * CosmosScreen.tsx - Full-page "Mein Lernkosmos" view
 *
 * Route: /cosmos
 * Shows the full 3D solar system with HUD overlay.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CosmosFallbackList, CosmosSceneRoot } from './CosmosSceneRoot';
import { useCosmosState } from './useCosmosState';
import { AtlasFrame, AtlasIcon } from './AtlasFrame';
import type { CameraMode } from './CosmosTypes';

// If the 3D scene has not drawn its first frame by then (old GPU, blocked WebGL,
// software rendering), the 2D view takes over instead of an endless spinner.
const SCENE_START_TIMEOUT_MS = 10_000;
const VIEW_STORAGE_KEY = 'talea.cosmos.view';

type CosmosView = '3d' | '2d';

function loadView(): CosmosView {
  try {
    return window.localStorage.getItem(VIEW_STORAGE_KEY) === '2d' ? '2d' : '3d';
  } catch {
    return '3d';
  }
}

function saveView(view: CosmosView) {
  try {
    window.localStorage.setItem(VIEW_STORAGE_KEY, view);
  } catch {
    // Remembering the view is a convenience only.
  }
}

const CosmosScreen: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { cosmosState, isLoading, activeAvatarId, activeChildId } = useCosmosState();
  const initialPlanet = useMemo(() => new URLSearchParams(location.search).get('planet'), [location.search]);
  const [cameraMode, setCameraMode] = useState<CameraMode>('system');
  const [hasFocusedDomain, setHasFocusedDomain] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [view, setView] = useState<CosmosView>(loadView);
  const [fellBack, setFellBack] = useState(false);

  useEffect(() => {
    setSceneReady(false);
  }, [activeAvatarId, activeChildId]);

  const switchView = (next: CosmosView, automatic = false) => {
    setView(next);
    setFellBack(automatic);
    setSceneReady(false);
    saveView(next);
    if (next === '2d') setCameraMode('system');
  };

  useEffect(() => {
    if (view !== '3d' || isLoading || sceneReady) return;
    const timer = window.setTimeout(() => switchView('2d', true), SCENE_START_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [view, isLoading, sceneReady]);

  return (
    <div className="atlas">
      <header className="atlas-bar" data-near={(view === '3d' && hasFocusedDomain) || undefined}>
        <button type="button" onClick={() => navigate('/')} aria-label="Zurück zur Startseite" className="atlas-round"><ArrowLeft /></button>
        <div className="atlas-name">
          <h1>Lernkosmos</h1>
          {cosmosState.childName && <p>von {cosmosState.childName}</p>}
        </div>
        <nav className="atlas-tabs" aria-label="Ansicht">
          {view === '3d' && hasFocusedDomain ? (
            <>
              <ViewTab icon="chart" label="Karte" active={cameraMode === 'system'} onClick={() => setCameraMode('system')} />
              <ViewTab icon="planet" label="Planet" active={cameraMode === 'focus'} onClick={() => setCameraMode('focus')} />
              <ViewTab icon="moons" label="Monde" active={cameraMode === 'detail'} onClick={() => setCameraMode('detail')} />
            </>
          ) : (
            <>
              <ViewTab icon="chart" label="Karte" active={view === '3d'} onClick={() => view !== '3d' && switchView('3d')} />
              <ViewTab icon="plates" label="Tafeln" active={view === '2d'} onClick={() => view !== '2d' && switchView('2d')} />
            </>
          )}
        </nav>
      </header>

      <div className="relative min-h-0 flex-1">
        {isLoading ? null : view === '2d' ? (
          <div className="flex h-full flex-col pt-28">
            {fellBack && <p className="atlas-note">Die bewegte Sternkarte läuft auf diesem Gerät gerade nicht. Hier sind alle Welten als Tafeln.</p>}
            <div className="min-h-0 flex-1">
              <CosmosFallbackList cosmosState={cosmosState} />
            </div>
          </div>
        ) : (
          <CosmosSceneRoot
            cosmosState={cosmosState}
            activeAvatarId={activeAvatarId || undefined}
            activeChildId={activeChildId || undefined}
            height="100%"
            qualityPreference="auto"
            cameraModeOverride={cameraMode}
            onCameraModeChange={setCameraMode}
            onFocusAvailabilityChange={setHasFocusedDomain}
            onSceneReady={() => setSceneReady(true)}
            onSceneFailed={() => switchView('2d', true)}
            initialFocusDomainId={initialPlanet}
          />
        )}

        {(isLoading || (view === '3d' && !sceneReady)) && (
          <div className="atlas-wait" role="status">
            <span className="atlas-orrery" aria-hidden><i /><i /></span>
            Die Sternkarte geht auf …
          </div>
        )}
      </div>
      <AtlasFrame />
    </div>
  );
};

const ViewTab: React.FC<{ icon: React.ComponentProps<typeof AtlasIcon>['name']; label: string; active: boolean; onClick: () => void }> = ({ icon, label, active, onClick }) => (
  <button type="button" onClick={onClick} aria-pressed={active}><AtlasIcon name={icon} />{label}</button>
);

export default CosmosScreen;
