import { useEffect, useSyncExternalStore } from 'react';
import { useAuth } from '@clerk/clerk-react';
import { LoaderCircle, Paintbrush } from 'lucide-react';

import { useOfflineScope } from '../../contexts/OfflineScopeContext';
import { useOptionalUserAccess } from '../../contexts/UserAccessContext';
import { useBackend } from '../../hooks/useBackend';
import type { Story } from '../../types/story';
import { isStorySaved, saveStoryOffline } from '../../utils/offlineDb';
import { pictureRedrawState, redrawPictures, subscribePictureRedraw } from '../../utils/pictureRedraw';

const BOX = 'my-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100';
const BUTTON = 'mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-amber-900 px-5 py-2 text-sm font-bold text-amber-50 transition-[filter] hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-900 dark:bg-amber-200 dark:text-amber-950 dark:focus-visible:outline-amber-200';

export function SeriesArtNotice({ story }: { story: Story }) {
  const art = story.metadata?.characterSeriesArt;
  if (art?.state !== 'partial') return null;
  if (art.approved === 0) return <MissingPictures story={story} />;
  return (
    <p role="status" className={BOX}>
      Eure Geschichte ist fertig. {art.approved} von {art.planned} geplanten Illustrationen sind verfügbar. Wir zeigen nur geprüfte Bilder und starten keine weiteren kostenpflichtigen Bildversuche automatisch.
    </p>
  );
}

/** Not one picture arrived (the image service refused every request): the family can have them drawn now. */
function MissingPictures({ story }: { story: Story }) {
  const backend = useBackend();
  const { userId } = useAuth();
  const { isAdmin } = useOptionalUserAccess();
  const offlineScope = useOfflineScope();
  const redraw = useSyncExternalStore(subscribePictureRedraw, () => pictureRedrawState(story.id));
  const mayDraw = isAdmin || (Boolean(userId) && userId === story.userId);

  const draw = (alreadyRunning = false) => redrawPictures(story.id, {
    start: () => backend.story.redrawPictures({ id: story.id }),
    read: async () => {
      const fresh = await backend.story.get({ id: story.id }) as unknown as Story;
      const phase = fresh.metadata?.pictureRedraw?.state;
      // A copy saved for offline reading would go on showing the story without its pictures.
      if (phase === 'done' && offlineScope && await isStorySaved(offlineScope, story.id).catch(() => false)) await saveStoryOffline(offlineScope, fresh as any).catch(() => undefined);
      return phase;
    },
  }, alreadyRunning);

  // Started on another device or before a reload: wait for it here too.
  const running = story.metadata?.pictureRedraw?.state === 'drawing';
  useEffect(() => {
    if (running && mayDraw && pictureRedrawState(story.id).phase === 'idle') void draw(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, mayDraw, story.id]);

  return (
    <div role="status" className={BOX} data-no-turn>
      {redraw.phase === 'drawing' ? (
        <p className="flex items-start gap-2">
          <LoaderCircle className="mt-0.5 h-4 w-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" />
          <span>Die Bilder werden gerade gemalt. Das dauert ein bis drei Minuten, ihr könnt schon lesen.</span>
        </p>
      ) : redraw.phase === 'done' ? (
        <>
          <p>Die Bilder sind fertig gemalt.</p>
          <button type="button" className={BUTTON} onClick={() => window.location.reload()}>Bilder ansehen</button>
        </>
      ) : (
        <>
          <p>{redraw.message ?? (mayDraw ? 'Dieser Geschichte fehlen noch die Bilder. Ihr könnt sie jetzt malen lassen, das kostet euch nichts.' : 'Dieser Geschichte fehlen noch die Bilder.')}</p>
          {mayDraw && (
            <button type="button" className={BUTTON} onClick={() => void draw()}>
              <Paintbrush className="h-4 w-4" aria-hidden="true" />
              {redraw.phase === 'failed' ? 'Noch einmal versuchen' : 'Bilder jetzt malen'}
            </button>
          )}
        </>
      )}
    </div>
  );
}
