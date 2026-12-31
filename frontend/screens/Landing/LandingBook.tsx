import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, Dices, Pause, Play } from 'lucide-react';
import { useReducedMotion } from 'framer-motion';

import { TraitIcon } from '@/components/avatar/TraitIcon';
import { RecordPlayer } from '@/components/audio/RecordPlayer';
import { NavIcon } from '@/components/navigation/NavIcon';
import { TopicArt } from '@/components/notepad/TopicArt';
import { FeaturePicture, PaperDoll } from '@/components/paperdoll/PaperDoll';
import { FIRST_LOOK, FUR, HAIR, SKIN, type DollLook } from '@/components/paperdoll/dollLook';
import { PaperVista } from '@/components/popup/PaperVista';
import { canStandUp } from '@/components/popup/canStandUp';
import { FREE_TRIAL_DAYS, FREE_TRIAL_QUOTAS } from '@/constants/planCatalog';
import { getTraitLabel, TRAIT_CATEGORIES } from '@/constants/traits';
import { useMediaQuery } from '@/hooks/use-media-query';
import { triggerHaptic } from '@/utils/haptics';
import { playPaper } from '@/utils/paperSound';
import { startingLook, type CharacterTypeId, type SpecialFeatureId } from '../../types/avatarForm';
import {
  CHAPTERS, QUESTION_CHOICES, SERIES_CHOICES, WORLD_CHOICES, filmSpreads, lightAt, nameOf, tidyName, type Chapter, type FilmState,
} from './filmScript';
import { useBookFilm } from './useBookFilm';
import { clock, hushSamples, useSample } from './useSample';
import './LandingBook.css';

const PREVIEW = '/audio-doku/Talea_intro-preview.mp3';
const COVER_CLOTH = '#b34a2d';

/* ── One chapter: a sheet of paper beside the book ────────────────────────── */

const Scene: React.FC<{ chapter: Chapter; number: number; title: React.ReactNode; flat?: React.ReactNode; onNext: () => void; children: React.ReactNode }> = ({ chapter, number, title, flat, onNext, children }) => (
  <section id={chapter.id} data-scene className="lb-scene" data-cloth={chapter.cloth} aria-labelledby={`${chapter.id}-titel`}>
    <div className="lb-pin">
      <article data-panel className="lb-sheet">
        <span aria-hidden className="lb-ribbon"><NavIcon name={chapter.icon} active /></span>
        <p className="lb-chapter">Kapitel {number}: {chapter.label}</p>
        <h2 id={`${chapter.id}-titel`}>{title}</h2>
        {children}
        <button type="button" className="lb-next" onClick={onNext}>
          {number < CHAPTERS.length ? 'Umblättern' : 'Buch zuklappen'}<ArrowRight aria-hidden />
        </button>
      </article>
      {flat}
    </div>
  </section>
);

/** Without 3D every chapter brings its own picture of cut paper. */
const FlatPage: React.FC<{ world: React.ComponentProps<typeof PaperVista>['world']; look?: DollLook; friend?: string; picture?: React.ReactNode }> = ({ world, look, friend, picture }) => (
  <div aria-hidden className="lb-flat" data-vista-field>
    {picture ? <span className="lb-flat-picture">{picture}</span> : null}
    <PaperVista world={world} seed={`film-${world}`} figures={friend ? [{ id: friend, imageUrl: friend }] : []} />
    {look ? <PaperDoll look={look} still className="lb-flat-doll" /> : null}
  </div>
);

/* ── Chapter 1: dress the hero ────────────────────────────────────────────── */

const KINDS: Array<[CharacterTypeId, string]> = [['human', 'Kind'], ['fairy', 'Fee'], ['fox', 'Fuchs'], ['dragon', 'Drache'], ['robot', 'Roboter']];
const SKINS: Array<[string, string]> = [['very_light', 'Sehr hell'], ['light', 'Hell'], ['medium', 'Mittel'], ['tan', 'Gebräunt'], ['brown', 'Braun'], ['dark', 'Dunkel']];
const FURS: Array<[string, string]> = [['orange', 'Orange'], ['golden', 'Golden'], ['cream', 'Creme'], ['brown', 'Braun'], ['gray', 'Grau'], ['black', 'Schwarz']];
const HAIRS: Array<[string, string]> = [['short', 'Kurz'], ['curly', 'Lockig'], ['long', 'Lang'], ['braids', 'Zöpfe'], ['ponytail', 'Pferdeschwanz']];
const COLOURS: Array<[string, string]> = [['blonde', 'Blond'], ['red', 'Rot'], ['brown', 'Braun'], ['black', 'Schwarz'], ['colorful', 'Bunt']];
const EXTRAS: Array<[SpecialFeatureId, string]> = [['glasses', 'Brille'], ['hat', 'Hut'], ['crown', 'Krone'], ['scarf', 'Schal'], ['wings', 'Flügel']];
const hasHair = (type: string) => type === 'human' || type === 'fairy';
const swatch = (id: string) => (id === 'colorful' ? 'linear-gradient(120deg, #b8452a 0 34%, #e3ad3b 34% 66%, #2f8f86 66%)' : HAIR[id] ?? '#6f4426');

const any = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

const HeroMaker: React.FC<{ look: DollLook; onLook: (look: DollLook) => void }> = ({ look, onLook }) => {
  const [turned, setTurned] = useState(0);
  const set = (part: Partial<DollLook>) => { triggerHaptic('tap'); onLook({ ...look, ...part }); };
  const pickKind = (type: CharacterTypeId) => set({ characterType: type, ...startingLook(type, look) } as Partial<DollLook>);
  const toggle = (id: SpecialFeatureId) => set({ specialFeatures: look.specialFeatures.includes(id) ? look.specialFeatures.filter((entry) => entry !== id) : [...look.specialFeatures.filter((entry) => !(id === 'hat' && entry === 'crown') && !(id === 'crown' && entry === 'hat')), id] });
  const roll = () => {
    setTurned((value) => value + 1);
    const type = any(KINDS)[0];
    const start = startingLook(type, look);
    set({
      ...start, characterType: type, gender: any(['female', 'male'] as const), age: 5 + Math.floor(Math.random() * 6), height: 108 + Math.floor(Math.random() * 40),
      ...(hasHair(type) ? { hairStyle: any(HAIRS)[0], hairColor: any(COLOURS)[0], skinTone: any(SKINS)[0] } : {}),
      specialFeatures: EXTRAS.map(([id]) => id).filter((id) => id !== 'crown' && Math.random() < 0.34),
    } as Partial<DollLook>);
  };
  const person = hasHair(look.characterType);
  const tones = person ? SKINS : FURS;
  return (
    <div className="lb-maker">
      <div className="lb-row" role="group" aria-label="Wer ist es?">
        {KINDS.map(([type, label]) => (
          <button key={type} type="button" className="lb-tile" aria-pressed={look.characterType === type} aria-label={label} title={label} onClick={() => pickKind(type)}>
            <PaperDoll look={{ ...look, characterType: type, ...startingLook(type, look) } as DollLook} crop="bust" still />
          </button>
        ))}
        <button type="button" className="lb-tile lb-tile--dice" onClick={roll} aria-label="Überrasch mich" title="Überrasch mich"><Dices aria-hidden style={{ rotate: `${turned * 180}deg` }} /></button>
      </div>
      {person ? (
        <div className="lb-row" role="group" aria-label="Frisur">
          {HAIRS.map(([id, label]) => (
            <button key={id} type="button" className="lb-tile" aria-pressed={look.hairStyle === id} aria-label={label} title={label} onClick={() => set({ hairStyle: id } as Partial<DollLook>)}>
              <PaperDoll look={{ ...look, hairStyle: id, specialFeatures: [] } as DollLook} crop="bust" still />
            </button>
          ))}
          <button type="button" className="lb-tile" aria-pressed={look.gender === 'female'} aria-label={look.gender === 'female' ? 'Kleid, zur Hose wechseln' : 'Hose, zum Kleid wechseln'} title="Kleid oder Hose" onClick={() => set({ gender: look.gender === 'female' ? 'male' : 'female' })}>
            <svg viewBox="0 0 40 40" aria-hidden>
              {look.gender === 'female'
                ? <path d="M14 6h12l2 9-3 2 7 17q-12 4-24 0l7-17-3-2z" fill="#a23d58" />
                : <path d="M10 6h20l2 29h-9l-3-17-3 17H8z" fill="#2b6472" />}
            </svg>
          </button>
        </div>
      ) : null}
      <div className="lb-row lb-row--dots">
        <span role="group" aria-label={person ? 'Hautfarbe' : 'Farbe'}>
          {tones.map(([id, label]) => <button key={id} type="button" className="lb-dot" aria-pressed={look.skinTone === id} aria-label={label} title={label} style={{ '--dot': person ? SKIN[id] : FUR[id] } as React.CSSProperties} onClick={() => set({ skinTone: id } as Partial<DollLook>)} />)}
        </span>
        {person ? (
          <span role="group" aria-label="Haarfarbe">
            {COLOURS.map(([id, label]) => <button key={id} type="button" className="lb-dot lb-dot--hair" aria-pressed={look.hairColor === id} aria-label={`Haare: ${label}`} title={label} style={{ '--dot': swatch(id) } as React.CSSProperties} onClick={() => set({ hairColor: id } as Partial<DollLook>)} />)}
          </span>
        ) : null}
      </div>
      <div className="lb-row" role="group" aria-label="Was gehört dazu?">
        {EXTRAS.map(([id, label]) => (
          <button key={id} type="button" className="lb-tile" aria-pressed={look.specialFeatures.includes(id)} aria-label={label} title={label} onClick={() => toggle(id)}><FeaturePicture id={id} /></button>
        ))}
      </div>
    </div>
  );
};

/* ── Chapter 5: the record ────────────────────────────────────────────────── */

const Listening: React.FC<{ here: boolean }> = ({ here }) => {
  const sample = useSample(PREVIEW);
  // Its button leaves with the page, so the sound does as well.
  useEffect(() => { if (!here) hushSamples(); }, [here]);
  const toggle = () => { if (!sample.playing) playPaper('needle'); void sample.toggle(); };
  return (
    <div className="lb-listen">
      <RecordPlayer coverUrl="/landing-assets/book/tavi.webp" isPlaying={sample.playing} isLoading={sample.loading} currentTime={sample.time} duration={sample.duration} onSeek={(time) => { playPaper('needle'); sample.seek(time); }} formatTime={clock} />
      <button type="button" className="lb-key" onClick={toggle} aria-pressed={sample.playing}>
        {sample.playing ? <Pause aria-hidden fill="currentColor" /> : <Play aria-hidden fill="currentColor" />}{sample.playing ? 'Anhalten' : 'Reinhören'}
      </button>
      {sample.failed ? <p role="status" className="lb-small">Die Hörprobe lädt gerade nicht. <a href={PREVIEW} target="_blank" rel="noopener noreferrer">Als MP3 öffnen</a></p> : null}
    </div>
  );
};

/* ── Chapter 6: what stays ────────────────────────────────────────────────── */

const Growing: React.FC<{ state: FilmState; seen: boolean }> = ({ state, seen }) => {
  const name = nameOf(state);
  const gains = state.world.gains;
  return (
    <div className="lb-growth" data-seen={seen || undefined}>
      <ul className="lb-traits" aria-label="Die neun Stärken nach dieser Geschichte">
        {TRAIT_CATEGORIES.map((trait) => {
          const gain = gains.find((entry) => entry.trait === trait.id);
          const value = seen && gain ? gain.points : 0;
          return (
            <li key={trait.id} data-up={value > 0 || undefined} title={getTraitLabel(trait.id)}>
              <TraitIcon id={trait.id} />
              <b>{value}</b>
              <span className="sr-only">{getTraitLabel(trait.id)}</span>
            </li>
          );
        })}
      </ul>
      <ul className="lb-gains">
        {gains.map((gain, index) => (
          <li key={gain.trait} style={{ '--i': index } as React.CSSProperties}>
            <b>{getTraitLabel(gain.trait)}{gain.field ? `, ${gain.field}` : ''} <span>+{gain.points}</span></b>
            {gain.why(name)}
          </li>
        ))}
      </ul>
    </div>
  );
};

/* ── The book ─────────────────────────────────────────────────────────────── */

export interface LandingBookProps {
  isDark: boolean;
  onStart: (name: string, look: DollLook) => void;
}

export const LandingBook: React.FC<LandingBookProps> = ({ isDark, onStart }) => {
  const reducedMotion = !!useReducedMotion();
  const [flat, setFlat] = useState(() => !canStandUp());
  const [state, setState] = useState<FilmState>({ name: '', look: FIRST_LOOK, world: WORLD_CHOICES[0], series: SERIES_CHOICES[0], question: QUESTION_CHOICES[0] });
  const patch = useCallback((part: Partial<FilmState>) => setState((before) => ({ ...before, ...part })), []);
  const small = useMediaQuery('(max-width: 999px)');
  const spreads = useMemo(() => filmSpreads(state, small), [small, state]);
  const hours = useCallback((at: number) => lightAt(at, isDark), [isDark]);
  const film = useBookFilm({
    spreads, owner: state.name.trim() || 'dir', belongsTo: 'Dieses Buch gehört', cloth: COVER_CLOTH, reducedMotion, flat, lightAt: hours, onLost: () => setFlat(true),
  });
  const { rootRef, stageRef, canvasRef, frameRef, bookRef, ready, scene, onStage, playing, play, go } = film;
  const name = state.name.trim();
  const child = nameOf(state);

  const turnTo = useCallback((target: number) => { triggerHaptic('tap'); playPaper('turn'); go(target); }, [go]);
  const pick = (part: Partial<FilmState>) => { triggerHaptic('tap'); playPaper('turn'); patch(part); };
  const [grown, setGrown] = useState(false);
  useEffect(() => { if (scene === CHAPTERS.length) setGrown(true); }, [scene]);

  // Arrow keys turn pages while the book is on the screen and no field is being used.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!onStage || event.altKey || event.ctrlKey || event.metaKey || (event.target as HTMLElement).closest('input, textarea, select, audio, video, [role="slider"]')) return;
      if (event.key === 'ArrowRight') turnTo(Math.min(CHAPTERS.length + 1, scene + 1));
      else if (event.key === 'ArrowLeft') turnTo(Math.max(0, scene - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStage, scene, turnTo]);

  /* A hand on the book: figures hop, a swipe turns the page. */
  const touch = useRef<{ x: number; y: number } | null>(null);
  const spot = (event: React.PointerEvent) => {
    const box = stageRef.current!.getBoundingClientRect();
    return [((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2] as const;
  };
  const onPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse') return;
    const [x, y] = spot(event);
    bookRef.current?.point(x, y);
    event.currentTarget.style.cursor = scene === 0 || bookRef.current?.hover(x, y) ? 'pointer' : '';
  };
  const onPointerUp = (event: React.PointerEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const across = event.clientX - start.x;
    if (Math.abs(across) > 44 && Math.abs(across) > Math.abs(event.clientY - start.y) * 1.4) { turnTo(Math.min(CHAPTERS.length + 1, Math.max(0, scene + (across < 0 ? 1 : -1)))); return; }
    if (Math.hypot(across, event.clientY - start.y) > 10) return;
    if (scene === 0) { turnTo(1); return; }
    if (bookRef.current?.tap(...spot(event)) === 'figure') triggerHaptic('tap');
  };

  const next = (number: number) => () => turnTo(number + 1);
  const flatPage = (node: React.ReactNode) => (flat ? node : null);

  return (
    <section ref={rootRef} className="lb" data-ready={ready || undefined} data-flat={flat || undefined} aria-label="Talea, erzählt als Buch">
      {flat ? null : (
        <div ref={stageRef} className="lb-stage" aria-hidden onPointerMove={onPointerMove} onPointerDown={(event) => { touch.current = { x: event.clientX, y: event.clientY }; }} onPointerUp={onPointerUp} onPointerCancel={() => { touch.current = null; }}>
          <div ref={canvasRef} className="lb-canvas" />
          <div ref={frameRef} className="lb-frame">{ready ? null : <span className="lb-ghost" />}</div>
        </div>
      )}

      <section id="intro" data-scene className="lb-scene lb-scene--cover" aria-labelledby="opening-title">
        <div className="lb-pin">
          <div data-panel className="lb-opening">
            <h1 id="opening-title">
              <span className="lb-star" data-named={name ? '' : undefined}>{name || 'Dein Kind'}</span>{' '}
              <span className="lb-role">in der Hauptrolle.</span>
            </h1>
            <p className="lb-lead">Aus einem Namen und einer Idee macht Talea ein ganzes Bilderbuch. Und aus jeder Warum-Frage eine Doku.</p>
            <form className="lb-name" onSubmit={(event) => { event.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); turnTo(1); }}>
              <label htmlFor="film-name">Wie heißt dein Kind?</label>
              <span>
                <input id="film-name" value={state.name} onChange={(event) => patch({ name: tidyName(event.target.value) })} placeholder="z. B. Mila" autoComplete="off" autoCapitalize="words" spellCheck={false} enterKeyHint="go" maxLength={18} />
                <button type="submit" className="lb-key"><span><span>Buch </span>aufschlagen</span><ArrowDown aria-hidden /></button>
              </span>
              <small>Der Name bleibt auf dieser Seite. Wir speichern ihn nicht.</small>
            </form>
          </div>
          {flatPage(<ClothCover name={name || 'dir'} />)}
        </div>
      </section>

      <Scene chapter={CHAPTERS[0]} number={1} title="Zuerst kommt der Held." onNext={next(1)} flat={flatPage(<FlatPage world="meadow" look={state.look} />)}>
        <p>Kind, Fee oder Fuchs: Ihr bastelt, und Talea malt daraus eine Figur, die in jeder Geschichte wiederkommt. Probier es aus, das Buch macht mit.</p>
        <HeroMaker look={state.look} onLook={(look) => patch({ look })} />
      </Scene>

      <Scene chapter={CHAPTERS[1]} number={2} title="Dann reicht eine Idee." onNext={next(2)} flat={flatPage(<FlatPage world={state.world.art} look={state.look} friend={state.world.friend.imageUrl} />)}>
        <p>Ihr sucht eine Welt aus, wer mitkommt und wie lang es werden darf. Talea schreibt und malt eine Geschichte, die es vorher nicht gab.</p>
        <p className="lb-ask">Wohin soll {child} heute?</p>
        <div className="lb-worlds" role="group" aria-label="Welt für das Beispiel">
          {WORLD_CHOICES.map((world) => (
            <button key={world.id} type="button" aria-pressed={state.world.id === world.id} onClick={() => pick({ world })}>
              <span className="lb-worldart" data-world={world.id}><PaperVista world={world.art} seed={`wahl-${world.id}`} /></span>{world.label}
            </button>
          ))}
        </div>
        <p className="lb-excerpt" aria-live="polite"><b>{state.world.title}</b> {state.world.text(child)}</p>
      </Scene>

      <Scene chapter={CHAPTERS[2]} number={3} title="Und unsere eigenen Serien." onNext={next(3)} flat={flatPage(<FlatPage world="town" picture={<img src={state.series.cover} alt="" loading="lazy" />} />)}>
        <p>Heute keine Idee? Dann wartet schon jemand im Regal. Die Talea Originals erscheinen Folge für Folge, mit Figuren, die man irgendwann vermisst.</p>
        <div className="lb-series" role="group" aria-label="Serie zeigen">
          {SERIES_CHOICES.map((series) => (
            <button key={series.id} type="button" aria-pressed={state.series.id === series.id} onClick={() => pick({ series })}>
              <img src={series.cover} alt="" loading="lazy" decoding="async" width="1216" height="832" /><b>{series.title}</b><span>{series.text}</span>
            </button>
          ))}
        </div>
      </Scene>

      <Scene chapter={CHAPTERS[3]} number={4} title="Warum? Gute Frage." onNext={next(4)} flat={flatPage(<FlatPage world={state.question.art} look={state.look} friend="/landing-assets/book/tavi.webp" />)}>
        <p>Aus einer Frage wird eine kleine Doku mit Bildern, Fakten und einem Quiz. Und wenn zwischendurch noch eine kommt, antwortet Tavi, der Flaschengeist.</p>
        <div className="lb-questions" role="group" aria-label="Frage für das Beispiel">
          {QUESTION_CHOICES.map((question) => {
            const open = state.question.id === question.id;
            return (
              <button key={question.id} type="button" aria-pressed={open} onClick={() => pick({ question })}>
                <TopicArt id={question.topic} /><span><b>{question.question}</b>{open ? <i>{question.answer}</i> : null}</span>
              </button>
            );
          })}
        </div>
      </Scene>

      <Scene chapter={CHAPTERS[4]} number={5} title="Licht aus, Ohren auf." onNext={next(5)} flat={flatPage(<FlatPage world="town" look={state.look} friend="/library/character-series/characters/riko-rabe.webp" />)}>
        <p>Audio-Dokus klingen bei uns wie ein Hörspiel. Für lange Autofahrten, für kurze Nächte und für alle, die noch nicht lesen.</p>
        <Listening here={scene === 5} />
      </Scene>

      <Scene chapter={CHAPTERS[5]} number={6} title="Von jeder Geschichte bleibt etwas." onNext={next(6)} flat={flatPage(<FlatPage world="space" look={state.look} />)}>
        <p>Neun Stärken, alle beginnen bei null. Nach jedem Abenteuer steht im Buch, was gewachsen ist. Und warum.</p>
        <Growing state={state} seen={grown} />
      </Scene>

      <section id="mitmachen" data-scene className="lb-scene lb-scene--end" aria-labelledby="ende-titel">
        <div className="lb-pin">
          <div data-panel className="lb-opening">
            <h2 id="ende-titel"><span className="lb-role">Das nächste Buch gehört{name ? '' : ' euch.'}</span>{name ? <> <span className="lb-star" data-named="">{name}.</span></> : null}</h2>
            <p className="lb-lead">Die ersten {FREE_TRIAL_DAYS} Tage sind {FREE_TRIAL_QUOTAS.stories} Geschichten und {FREE_TRIAL_QUOTAS.dokus} Dokus für euch dabei. Ohne Bezahlabo.</p>
            <div className="lb-keys">
              <button type="button" className="lb-key lb-key--big" onClick={() => onStart(name, state.look)}>Kostenlos anfangen<ArrowRight aria-hidden /></button>
              <a className="lb-key lb-key--quiet" href="#pricing">Preise ansehen</a>
            </div>
          </div>
          {flatPage(<ClothCover name={name || 'dir'} />)}
        </div>
      </section>

      <nav className="lb-bar" aria-label="Kapitel" data-on={(onStage || flat) && scene > 0 && scene <= CHAPTERS.length ? '' : undefined}>
        <button type="button" className="lb-play" onClick={play} aria-label={playing ? 'Vorführung anhalten' : 'Vorführung abspielen'} title={playing ? 'Anhalten' : 'Von allein umblättern'}>
          {playing ? <Pause aria-hidden fill="currentColor" /> : <Play aria-hidden fill="currentColor" />}
        </button>
        <ol>
          {CHAPTERS.map((chapter, index) => (
            <li key={chapter.id}>
              <button type="button" data-cloth={chapter.cloth} aria-current={scene === index + 1 ? 'step' : undefined} aria-label={`Kapitel ${index + 1}: ${chapter.label}`} title={chapter.label} onClick={() => turnTo(index + 1)}><NavIcon name={chapter.icon} active={scene === index + 1} /></button>
            </li>
          ))}
        </ol>
      </nav>
    </section>
  );
};

/** The cover seen from the front, where there is no 3D. */
export const ClothCover: React.FC<{ name: string; belongsTo?: string }> = ({ name, belongsTo = 'Dieses Buch gehört' }) => (
  <div aria-hidden className="lb-cover" data-cloth="brick">
    <span>{belongsTo}</span><strong className="talea-hand">{name}</strong><svg viewBox="0 0 120 30"><path d="M60 2l4.200 8.600 9.400 1.300-6.900 6.500 1.700 9.300L60 23.300l-8.400 4.400 1.700-9.300-6.900-6.500 9.400-1.300zM20 9l2.300 4.700 5.200.7-3.800 3.600.9 5.100L20 20.700l-4.600 2.400.9-5.100-3.800-3.600 5.200-.7zM100 9l2.300 4.700 5.200.7-3.800 3.600.9 5.100-4.600-2.400-4.600 2.400.9-5.100-3.800-3.600 5.200-.7z" fill="currentColor" /></svg>
  </div>
);

export default LandingBook;
