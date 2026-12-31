import React, { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

import type { SpecialFeatureId } from '../../types/avatarForm';
import { EYES, FUR, GROUND, HAIR, SKIN, isPerson, measure, mix, proportions, type DollLook } from './dollLook';

const INK = '#3e281f';
const BRASS = '#d9a441';
const BRICK = '#b8452a';
const PETROL = '#2b6472';
const MOSS = '#66782f';
const CREAM = '#fff6e4';

/** Glides from one set of numbers to the next, so a figure grows instead of jumping. */
function useGlide(target: number[], still: boolean): number[] {
  const [value, setValue] = useState(target);
  const from = useRef(target);
  const key = target.join('|');
  useEffect(() => {
    if (still) { from.current = target; setValue(target); return undefined; }
    const start = from.current;
    if (start.join('|') === key) return undefined;
    const t0 = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - t0) / 520);
      // A small overshoot: paper springs.
      const ease = 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
      from.current = t === 1 ? target : start.map((a, i) => a + (target[i] - a) * ease);
      setValue(from.current);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, still]);
  return value;
}

/* ── The head, drawn in units of its own radius ───────────────────────────── */

const HAIR_FRONT: Record<string, string> = {
  short: 'M-1 .1C-1.14-.76-.6-1.24.04-1.22.76-1.2 1.14-.72 1 .1.95-.2.88-.36.74-.52.32-.36-.2-.4-.5-.68-.7-.46-.9-.24-1 .1Z',
  long: 'M.12-1.18C-.1-.74-.62-.46-.98.12-1.16-.7-.72-1.26 0-1.24.72-1.26 1.16-.7.98.12.72-.4.3-.62.12-1.18Z',
  ponytail: 'M-1 .04C-1.12-.76-.58-1.2 0-1.2.58-1.2 1.12-.76 1 .04.84-.46.5-.68 0-.7-.5-.68-.84-.46-1 .04Z',
};
HAIR_FRONT.braids = HAIR_FRONT.long;

const curls = (from: number, to: number, count: number, radius: number, size: number) =>
  Array.from({ length: count }, (_, i) => {
    const a = ((from + ((to - from) * i) / (count - 1)) * Math.PI) / 180;
    return <circle key={`${from}-${i}`} cx={Math.cos(a) * radius} cy={Math.sin(a) * radius - 0.06} r={size + (i % 2) * 0.05} />;
  });

const Ribbon: React.FC<{ x: number; y: number }> = ({ x, y }) => <circle cx={x} cy={y} r={0.11} fill={BRICK} />;

const BackHair: React.FC<{ style: string; fill: string }> = ({ style, fill }) => {
  if (style === 'long') return <path fill={fill} d="M-1.03-.1C-1.22-1.2-.5-1.3 0-1.28.5-1.3 1.22-1.2 1.03-.1 1.1.6 1.24 1.1 1.12 1.6.84 1.8.5 1.68.38 1.5H-.38C-.5 1.68-.84 1.8-1.12 1.6-1.24 1.1-1.1.6-1.03-.1Z" />;
  if (style === 'curly') return <g fill={fill}>{curls(150, 390, 11, 1.06, 0.36)}</g>;
  if (style === 'braids') {
    return (
      <>
        {[-1, 1].map((side) => (
          <g key={side} fill={fill}>
            {[0, 1, 2, 3].map((n) => <ellipse key={n} cx={side * (1.02 + n * 0.05)} cy={0.42 + n * 0.32} rx={0.2 - n * 0.02} ry={0.23} />)}
            <Ribbon x={side * 1.2} y={1.6} />
            <path d={`M${side * 1.2} 1.62l-.14.34h.28z`} />
          </g>
        ))}
      </>
    );
  }
  if (style === 'ponytail') return <path fill={fill} d="M.3-1.1C1.1-1.6 1.9-1 1.78-.1 1.74.5 1.5.9 1.2 1.1 1.3.6 1.24.1 1-.2.8-.5.5-.8.3-1.1Z" />;
  return null;
};

const FrontHair: React.FC<{ style: string; fill: string }> = ({ style, fill }) => (
  style === 'curly'
    ? <g fill={fill}>{curls(188, 352, 8, 0.92, 0.25)}{curls(222, 318, 5, 0.66, 0.2)}</g>
    : (
      <>
        <path fill={fill} d={HAIR_FRONT[style] ?? HAIR_FRONT.short} />
        {style === 'ponytail' ? <Ribbon x={0.62} y={-1.02} /> : null}
      </>
    )
);

/** The wearable things in head units; `box` is the detail a small picture of the thing shows. */
const WEAR: Partial<Record<SpecialFeatureId, { box: string; draw: (hair: string) => React.ReactNode }>> = {
  glasses: { box: '-.95 -.55 1.9 1.3', draw: () => <g fill="#ffffff55" stroke={INK} strokeWidth={0.075}><circle cx={-0.37} cy={0.08} r={0.29} /><circle cx={0.37} cy={0.08} r={0.29} /><path fill="none" d="M-.09.04q.09-.08.18 0M-.66.02l-.26-.08M.66.02l.26-.08" /></g> },
  hat: { box: '-1.2 -1.85 2.4 1.4', draw: () => <><path fill={PETROL} d="M-.68-.8C-.74-1.5-.5-1.72 0-1.72S.74-1.5.68-.8Z" /><path fill={BRASS} d="M-.7-1.02Q0-.86.7-1.02L.68-.76Q0-.6-.68-.76Z" /><ellipse cx={0} cy={-0.75} rx={1.08} ry={0.17} fill={mix(PETROL, '#000000', 0.16)} /></> },
  crown: { box: '-1 -1.75 2 1.25', draw: () => <><path fill="#e3ad3b" d="M-.66-.82-.76-1.42-.36-1.14 0-1.58.36-1.14.76-1.42.66-.82Q0-.66-.66-.82Z" /><g fill={BRICK}><circle cx={0} cy={-0.98} r={0.1} /><circle cx={-0.4} cy={-1} r={0.07} /><circle cx={0.4} cy={-1} r={0.07} /></g></> },
  bow: { box: '-.05 -1.4 1.4 1', draw: () => <g transform="translate(.62 -.9) rotate(18)"><path fill={BRICK} d="M0 0-.46-.28Q-.56 0-.46.28ZM0 0 .46-.28Q.56 0 .46.28Z" /><rect x={-0.1} y={-0.13} width={0.2} height={0.26} rx={0.07} fill={mix(BRICK, '#000000', 0.25)} /></g> },
  horns: { box: '-1.15 -1.75 2.3 1.4', draw: () => <g fill="#ead7ae" stroke="#b99c68" strokeWidth={0.03}><path d="M-.72-.62C-1.02-.9-1-1.4-.7-1.6-.74-1.2-.6-1.02-.36-.86Z" /><path d="M.72-.62C1.02-.9 1-1.4.7-1.6.74-1.2.6-1.02.36-.86Z" /></g> },
  freckles: { box: '-.9 -.35 1.8 1.2', draw: () => <g fill="#8b4a26" opacity={0.75}>{[[-0.6, 0.34], [-0.46, 0.44], [-0.36, 0.32], [0.36, 0.32], [0.46, 0.44], [0.6, 0.34]].map(([x, y]) => <circle key={x} cx={x} cy={y} r={0.045} />)}</g> },
  scar: { box: '-.25 -.55 1.4 1.4', draw: () => <path fill="none" stroke="#a5452f" strokeWidth={0.055} strokeLinecap="round" d="M.44.62.72.28M.46.42l.16.13M.56.3l.16.13" /> },
  beard: { box: '-1.1 -.05 2.2 1.6', draw: (hair) => <path fill={hair} d="M-.94.12C-.98.9-.52 1.4 0 1.4S.98.9.94.12C.76.42.56.42.36.4 .2.28-.2.28-.36.4-.56.42-.76.42-.94.12Z" /> },
  earrings: { box: '-1.3 0 2.6 .8', draw: () => <g fill="#e3ad3b" stroke="#9b6d1c" strokeWidth={0.03}><circle cx={-1.02} cy={0.4} r={0.11} /><circle cx={1.02} cy={0.4} r={0.11} /></g> },
  scarf: { box: '-1 .6 2 1.6', draw: () => <><path fill={mix(BRICK, '#000000', 0.18)} d="M.2 1.05h.42l.1.95H.26Z" /><path fill={BRICK} d="M-.74.86Q0 1.14.74.86.86 1.06.74 1.28 0 1.52-.74 1.28-.86 1.06-.74.86Z" /><path stroke="#f3cf9c" strokeWidth={0.05} d="M.3 1.72h.38M.3 1.84h.4" /></> },
};
const ON_TOP: SpecialFeatureId[] = ['freckles', 'scar', 'earrings', 'glasses', 'horns', 'bow', 'hat', 'crown'];

const Wings: React.FC<{ fill: string }> = ({ fill }) => (
  <>
    {[1, -1].map((side) => (
      <g key={side} transform={`scale(${side} 1)`}>
        <path fill={fill} d="M0 0C.6-1.5 2.1-1.7 2.2-.7 2.25 0 1.2.3 0 0Z" />
        <path fill={mix(fill, '#ffffff', 0.25)} d="M0 .1C.9.2 1.7.7 1.4 1.25 1.1 1.7.3 1 0 .1Z" />
        <path fill="none" stroke="#ffffffaa" strokeWidth={0.05} strokeLinecap="round" d="M.4-.1C.9-.7 1.4-.9 1.8-.8M.5.3C.8.5 1 .7 1.1 1" />
      </g>
    ))}
  </>
);

const TAILS: Record<string, string> = {
  dog: 'M0 0C.6-.1.9-.5.8-1', cat: 'M0 .1C.9.2 1.2-.4.9-.9.7-1.3 1-1.6 1.3-1.5', fox: 'M0 .1C.9.3 1.4-.2 1.3-.9', dragon: 'M0 .2C.9.5 1.6.2 1.6-.5', unicorn: 'M0-.1C.7-.2 1 .4.8 1.1', plain: 'M0 .1C.9.2 1.3-.3 1.1-1',
};

/* ── The figure ───────────────────────────────────────────────────────────── */

interface PaperDollProps {
  look: DollLook;
  /** `bust` shows head and shoulders, for small tiles. */
  crop?: 'full' | 'bust';
  /** Small pictures stand still and need no shadow. */
  still?: boolean;
  title?: string;
  className?: string;
  /** Only the drawing without its own <svg>, for a scene that brings the frame. */
  bare?: boolean;
}

const Part: React.FC<{ name: string; still: boolean; children: React.ReactNode }> = ({ name, still, children }) => (
  still ? <g>{children}</g> : (
    <motion.g key={name} initial={{ y: -0.7, rotate: -7, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 20 }}>{children}</motion.g>
  )
);

export const PaperDoll: React.FC<PaperDollProps> = ({ look, crop = 'full', still = false, title, className, bare = false }) => {
  const id = useId().replace(/:/g, '');
  const reduced = Boolean(useReducedMotion());
  const type = look.characterType;
  const person = isPerson(type);
  const m = measure(useGlide(proportions(look), still || reduced), person);
  const { cx, r, headY, neckY, hipY } = m;

  const blank = type === 'other';
  const plush = type === 'plush';
  const robot = type === 'robot';
  const alien = type === 'alien';
  const fur = FUR[look.skinTone] ?? SKIN[look.skinTone] ?? FUR.golden;
  const skin = blank ? '#e8d3a6' : person ? SKIN[look.skinTone] ?? SKIN.medium : fur;
  const light = mix(skin, '#fffaf0', look.skinTone === 'white' ? 0.5 : 0.55);
  const shade = mix(skin, '#40200c', 0.2);
  const hair = look.hairColor === 'colorful' ? `url(#${id}-hair)` : HAIR[look.hairColor] ?? HAIR.brown;
  const hairInk = mix(HAIR[look.hairColor] ?? HAIR.brown, '#2a1608', 0.3);
  const hasHair = (person || type === 'unicorn') && !blank && look.hairStyle !== 'none' && look.hairColor !== 'none';
  const features = new Set(look.specialFeatures);
  const beard = features.has('beard') || type === 'wizard';
  const beardFill = type === 'wizard' && look.hairColor === 'brown' ? '#e9e2d6' : hair;
  const girl = look.gender === 'female';
  const [eyeLeft, eyeRight] = EYES[look.eyeColor] ?? EYES.brown;
  const pattern = !person && (look.skinTone === 'spotted' || look.skinTone === 'striped');

  // What it wears is cut from the cloth of the books.
  const robe = type === 'wizard' || type === 'fairy';
  const top = blank ? skin : type === 'human' ? (girl ? '#e0a63c' : MOSS) : type === 'wizard' ? mix(PETROL, '#132a45', 0.45) : type === 'fairy' ? '#a23d58' : skin;
  const bottom = blank ? skin : type === 'human' ? (girl ? '#a23d58' : PETROL) : robe ? top : skin;
  const shoe = blank ? skin : person ? BRICK : shade;
  const dressed = person && !blank;

  const signature = JSON.stringify(look);
  const s = m.shoulder;
  const torso = robot
    ? `M${cx - s * 1.1} ${neckY + 4}h${s * 2.2}v${hipY - neckY + 4}h${-s * 2.2}Z`
    : `M${cx - s * 0.5} ${neckY}Q${cx - s} ${neckY} ${cx - s} ${neckY + s * 0.55}L${cx - m.hip} ${hipY + 6}Q${cx} ${hipY + 15} ${cx + m.hip} ${hipY + 6}L${cx + s} ${neckY + s * 0.55}Q${cx + s} ${neckY} ${cx + s * 0.5} ${neckY}Z`;
  const skirt = robe ? GROUND - 16 : hipY + (GROUND - hipY) * 0.42;
  const wearsSkirt = robe || (type === 'human' && girl);

  const arm = (side: 1 | -1) => (
    <g transform={`translate(${cx + side * s * 0.86} ${neckY + s * 0.42})`}>
      <motion.g
        style={{ originX: '50%', originY: '0%' }}
        initial={false}
        animate={{ rotate: still || reduced || side < 0 ? side * -17 : [-17, -128, -108, -128, -17] }}
        transition={{ duration: 1.25, times: [0, 0.3, 0.5, 0.7, 1] }}
        key={side > 0 ? signature : 'rest'}
      >
        <rect x={-m.arm / 2} y={-m.arm * 0.4} width={m.arm} height={m.armLength} rx={robot ? 3 : m.arm / 2} fill={dressed ? skin : shade} />
        {dressed ? <rect x={-m.arm * 0.56} y={-m.arm * 0.46} width={m.arm * 1.12} height={m.armLength * 0.76} rx={m.arm * 0.5} fill={type === 'human' && girl ? '#e0a63c' : mix(top, '#000000', 0.08)} /> : null}
        <circle cx={0} cy={m.armLength - m.arm * 0.5} r={m.arm * 0.58} fill={skin} />
        {blank ? null : <circle cx={0} cy={0} r={Math.max(2.4, r * 0.055)} fill={BRASS} stroke="#96691d" strokeWidth={0.8} />}
      </motion.g>
    </g>
  );

  const legs = [-1, 1].map((side) => (
    <g key={side}>
      <rect x={cx + side * m.hip * 0.5 - m.leg / 2} y={hipY - 6} width={m.leg} height={GROUND - hipY - 2} rx={robot ? 3 : m.leg * 0.36} fill={wearsSkirt ? skin : bottom} />
      <path d={`M${cx + side * m.hip * 0.5 - m.leg * 0.62} ${GROUND}q${side < 0 ? -m.leg * 0.3 : 0} ${-m.leg * 0.72} ${m.leg * 0.62} ${-m.leg * 0.72}t${m.leg * 0.62 + (side > 0 ? m.leg * 0.3 : 0)} ${m.leg * 0.72}Z`} fill={shoe} />
    </g>
  ));

  const tail = features.has('tail') || ['dog', 'cat', 'fox', 'dragon', 'unicorn'].includes(type);
  const eye = (side: 1 | -1, iris: string) => (
    <g transform={`translate(${side * (alien ? 0.4 : 0.37)} ${person ? 0.08 : 0})`}>
      {alien ? <ellipse rx={0.27} ry={0.36} fill="#2a2320" transform={`rotate(${side * 18})`} /> : plush ? <circle r={0.17} fill="#2a2320" /> : <ellipse rx={0.17} ry={0.2} fill="#fffdf8" />}
      <circle r={alien ? 0.17 : plush ? 0.11 : 0.128} cy={0.02} fill={iris} />
      {plush ? <path stroke="#fffaf0" strokeWidth={0.035} strokeLinecap="round" d="M-.05-.05.05.05M.05-.05-.05.05" /> : <><circle r={0.066} cy={0.02} fill="#221510" /><circle r={0.036} cx={-0.045} cy={-0.045} fill="#fff" /></>}
      {girl && person ? <path fill="none" stroke={INK} strokeWidth={0.045} strokeLinecap="round" d={`M${side * 0.12}-.17l${side * 0.1}-.08`} /> : null}
    </g>
  );

  const face = blank ? (
    <path fill="none" stroke="#a98a5c" strokeWidth={0.05} strokeLinecap="round" strokeDasharray=".1 .1" d="M-.42.02h.1M.32.02h.1M-.24.44Q0 .62.24.44" />
  ) : (
    <>
      {person || robot || alien ? null : <ellipse cx={0} cy={0.44} rx={type === 'unicorn' ? 0.6 : 0.5} ry={0.38} fill={type === 'fox' ? '#fbf1df' : light} />}
      {robot ? <rect x={-0.72} y={-0.4} width={1.44} height={0.86} rx={0.2} fill="#29413f" /> : null}
      <g className={still ? undefined : 'doll-eyes'}>{eye(-1, eyeLeft)}{eye(1, eyeRight)}</g>
      {person ? <path fill="none" stroke={hairInk} strokeWidth={0.07} strokeLinecap="round" d="M-.52-.24Q-.38-.34-.24-.27M.52-.24Q.38-.34.24-.27" /> : null}
      {person ? <path fill="none" stroke={shade} strokeWidth={0.05} strokeLinecap="round" d="M-.05.3Q0 .36.06.3" /> : null}
      {!person && !robot && !alien ? <ellipse cx={0} cy={0.26} rx={0.13} ry={0.09} fill={type === 'unicorn' ? shade : '#33231c'} /> : null}
      <g fill={BRICK} opacity={robot ? 0 : 0.26}><circle cx={-0.62} cy={0.36} r={0.16} /><circle cx={0.62} cy={0.36} r={0.16} /></g>
    </>
  );
  const mouth = blank ? null : (
    <path fill="none" stroke={robot ? '#f0c465' : INK} strokeWidth={0.055} strokeLinecap="round" d={person || alien ? 'M-.24.5Q0 .74.24.5' : robot ? 'M-.24.24Q0 .4.24.24' : 'M-.2.48Q-.08.6 0 .48.08.6.2.48M0 .35V.48'} />
  );

  const ears = (() => {
    const pair = (draw: (side: 1 | -1) => React.ReactNode) => <>{draw(-1)}{draw(1)}</>;
    switch (type) {
      case 'dog': return null;
      case 'cat': case 'fox': case 'unicorn': return pair((k) => <g key={k} transform={`scale(${k} 1)`}><path fill={skin} d={type === 'unicorn' ? 'M.42-.8.62-1.4.86-.62Z' : 'M.26-.86.8-1.5.96-.36Z'} /><path fill={type === 'fox' ? '#40261a' : '#e2a08c'} d={type === 'fox' ? 'M.62-1.28.8-1.5.86-1.12Z' : 'M.48-.86.76-1.22.84-.6Z'} /></g>);
      case 'rabbit': return pair((k) => <g key={k} transform={`rotate(${k * 9})`}><ellipse cx={k * 0.4} cy={-1.45} rx={0.25} ry={0.78} fill={skin} /><ellipse cx={k * 0.4} cy={-1.4} rx={0.12} ry={0.56} fill="#e2a08c" /></g>);
      case 'bear': case 'plush': return pair((k) => <g key={k}><circle cx={k * 0.74} cy={-0.74} r={0.36} fill={skin} /><circle cx={k * 0.74} cy={-0.72} r={0.19} fill={light} /></g>);
      case 'dragon': return pair((k) => <path key={k} fill={shade} d={`M${k * 0.8}-.4L${k * 1.34}-.62 ${k * 1.2}-.2 ${k * 1.36}.1 ${k * 0.86}.14Z`} />);
      case 'robot': return <><path stroke="#6d6257" strokeWidth={0.07} d="M0-.9V-1.36" /><circle cx={0} cy={-1.42} r={0.13} fill={BRICK} /><rect x={-1.12} y={-0.22} width={0.22} height={0.5} rx={0.07} fill={shade} /><rect x={0.9} y={-0.22} width={0.22} height={0.5} rx={0.07} fill={shade} /></>;
      case 'alien': return pair((k) => <g key={k}><path fill="none" stroke={shade} strokeWidth={0.08} strokeLinecap="round" d={`M${k * 0.3}-.9Q${k * 0.36}-1.3 ${k * 0.62}-1.42`} /><circle cx={k * 0.64} cy={-1.44} r={0.13} fill={skin} /></g>);
      default: return pair((k) => <circle key={k} cx={k * 0.96} cy={0.12} r={0.19} fill={mix(skin, '#40200c', 0.07)} />);
    }
  })();
  const headShape = robot
    ? <rect x={-0.94} y={-0.86} width={1.88} height={1.66} rx={0.3} fill={skin} />
    : alien
      ? <path fill={skin} d="M0-1.06C.8-1.06 1.18-.5 1.06.06.96.56.5.98 0 .98S-.96.56-1.06.06C-1.18-.5-.8-1.06 0-1.06Z" />
      : <ellipse rx={person ? 0.96 : 1.02} ry={person ? 1 : 0.95} fill={skin} />;

  const figure = (
    <g filter={still && crop === 'bust' ? undefined : `url(#${id}-cut)`}>
      {type === 'fairy' || type === 'dragon' || features.has('wings') ? (
        <g transform={`translate(${cx} ${neckY + s * 0.7}) scale(${r * 0.92})`}><Part name="wings" still={still}><Wings fill={type === 'dragon' ? shade : '#e9b85a'} /></Part></g>
      ) : null}
      {tail ? (
        <g transform={`translate(${cx + m.hip * 0.7} ${hipY - 4}) scale(${r * 0.9})`}>
          <Part name="tail" still={still}>
            <path fill="none" stroke={type === 'unicorn' ? hair : skin === top ? shade : hairInk} strokeWidth={type === 'fox' ? 0.56 : type === 'unicorn' ? 0.4 : 0.25} strokeLinecap="round" d={TAILS[type] ?? TAILS.plain} />
            {type === 'fox' ? <circle cx={1.3} cy={-0.9} r={0.28} fill="#fbf1df" /> : null}
            {type === 'dragon' ? <path fill={shade} d="M1.6-1.05 1.95-.4H1.25Z" /> : null}
          </Part>
        </g>
      ) : null}
      {type === 'rabbit' ? <circle cx={cx + m.hip} cy={hipY} r={r * 0.28} fill={light} /> : null}
      <g transform={`translate(${cx} ${headY}) scale(${r})`}>{hasHair ? <Part key={look.hairStyle} name={look.hairStyle} still={still}><BackHair style={look.hairStyle} fill={hair} /></Part> : null}</g>
      {legs}
      {arm(-1)}{arm(1)}
      <path d={torso} fill={top} />
      {pattern ? <path d={torso} fill={`url(#${id}-fur)`} /> : null}
      {wearsSkirt ? <path d={`M${cx - m.hip * 0.98} ${hipY - (hipY - neckY) * 0.34}L${cx - m.hip * 1.42} ${skirt}Q${cx} ${skirt + 12} ${cx + m.hip * 1.42} ${skirt}L${cx + m.hip * 0.98} ${hipY - (hipY - neckY) * 0.34}Z`} fill={bottom} /> : null}
      {dressed ? <path d={`${torso}`} fill={`url(#${id}-linen)`} opacity={0.8} /> : null}
      {type === 'human' && !girl ? <path d={`M${cx - s * 0.5} ${neckY + 1}Q${cx} ${neckY + s * 0.5} ${cx + s * 0.5} ${neckY + 1}`} fill="none" stroke={mix(top, '#ffffff', 0.4)} strokeWidth={r * 0.09} strokeLinecap="round" /> : null}
      {type === 'wizard' ? <g fill="#f0c465">{[[-0.4, 0.5], [0.42, 0.75], [-0.1, 1.2], [0.6, 1.5], [-0.55, 1.7]].map(([x, y]) => <circle key={y} cx={cx + x * m.hip} cy={neckY + y * (hipY - neckY)} r={2.4} />)}</g> : null}
      {!person && !robot ? <ellipse cx={cx} cy={(neckY + hipY) / 2 + 8} rx={s * 0.62} ry={(hipY - neckY) * 0.42} fill={light} /> : null}
      {plush ? <path fill="none" stroke={mix(skin, '#40200c', 0.45)} strokeWidth={1.6} strokeDasharray="4 4" d={`M${cx} ${neckY + 12}V${hipY + 6}`} /> : null}
      {robot ? <><rect x={cx - s * 0.66} y={neckY + 14} width={s * 1.32} height={(hipY - neckY) * 0.5} rx={5} fill={light} /><g fill={BRICK}><circle cx={cx - s * 0.32} cy={neckY + 14 + (hipY - neckY) * 0.25} r={4.6} /></g><circle cx={cx + s * 0.02} cy={neckY + 14 + (hipY - neckY) * 0.25} r={4.6} fill="#e3ad3b" /><circle cx={cx + s * 0.36} cy={neckY + 14 + (hipY - neckY) * 0.25} r={4.6} fill={MOSS} /></> : null}

      <g transform={`translate(${cx} ${headY}) scale(${r})`}>
        {ears}
        {headShape}
        {pattern ? <g opacity={0.95}>{look.skinTone === 'spotted'
          ? <><ellipse cx={0.42} cy={-0.06} rx={0.36} ry={0.4} fill="#8d5a35" /><ellipse cx={-0.5} cy={-0.62} rx={0.22} ry={0.16} fill="#8d5a35" /></>
          : <path fill="none" stroke="#4b3021" strokeWidth={0.11} strokeLinecap="round" d="M0-.9V-.52M-.26-.86-.2-.56M.26-.86.2-.56M-.98.1-.7.14M.98.1.7.14" />}</g> : null}
        {type === 'dog' ? [-1, 1].map((k) => <path key={k} fill={look.skinTone === 'spotted' ? '#8d5a35' : shade} d={`M${k * 0.56}-.86C${k * 1.2}-1.06 ${k * 1.5}-.4 ${k * 1.24}.36 ${k * 1.1}.56 ${k * 0.92}.4 ${k * 0.9}.1Z`} />) : null}
        {beard ? <Part name="beard" still={still}>{WEAR.beard!.draw(beardFill)}</Part> : null}
        {face}
        {mouth}
        {hasHair ? <Part key={`${look.hairStyle}-${look.hairColor}`} name={look.hairStyle} still={still}><FrontHair style={look.hairStyle} fill={hair} /></Part> : null}
        {type === 'unicorn' ? <><path fill="#f0c465" d="M-.15-.84 0-1.72.15-.84Z" /><path stroke="#b9852a" strokeWidth={0.04} d="M-.11-1.04.1-1.12M-.08-1.24.07-1.32" /></> : null}
        {type === 'wizard' ? <><path fill={top} d="M-.8-.74 .1-2.1.8-.74Z" /><ellipse cy={-0.72} rx={1.12} ry={0.18} fill={mix(top, '#000000', 0.15)} /><circle cx={0.02} cy={-1.2} r={0.11} fill="#f0c465" /></> : null}
        <AnimatePresence>
          {features.has('scarf') ? <Part key="scarf" name="scarf" still={still}>{WEAR.scarf!.draw(hair)}</Part> : null}
          {ON_TOP.filter((feature) => features.has(feature)).map((feature) => <Part key={feature} name={feature} still={still}>{WEAR[feature]!.draw(hair)}</Part>)}
        </AnimatePresence>
      </g>
    </g>
  );

  const defs = (
    <defs>
      <filter id={`${id}-cut`} x="-30%" y="-15%" width="160%" height="135%">
        <feMorphology in="SourceAlpha" operator="dilate" radius={crop === 'bust' ? 3 : 4} result="fat" />
        <feGaussianBlur in="fat" stdDeviation="1.1" result="soft" />
        <feComponentTransfer in="soft" result="edge"><feFuncA type="linear" slope="5" intercept="-1.6" /></feComponentTransfer>
        <feFlood floodColor="#fffdf6" /><feComposite in2="edge" operator="in" result="card" />
        {still ? null : <feDropShadow in="card" dx="0" dy="5" stdDeviation="4.5" floodColor="#2a1508" floodOpacity="0.42" result="lift" />}
        <feMerge><feMergeNode in={still ? 'card' : 'lift'} /><feMergeNode in="SourceGraphic" /></feMerge>
      </filter>
      <pattern id={`${id}-linen`} width="96" height="96" patternUnits="userSpaceOnUse"><image href="/textures/book/linen.webp" width="96" height="96" /></pattern>
      {/* Bright hair is cut from strips of coloured paper, not blended. */}
      <pattern id={`${id}-hair`} width=".6" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(14)"><rect width=".2" height="3" fill={BRICK} /><rect x=".2" width=".2" height="3" fill="#e3ad3b" /><rect x=".4" width=".2" height="3" fill="#2f8f86" /></pattern>
      {look.skinTone === 'spotted'
        ? <pattern id={`${id}-fur`} width="34" height="38" patternUnits="userSpaceOnUse"><circle cx="9" cy="10" r="6" fill="#8d5a35" /><circle cx="26" cy="28" r="4.5" fill="#8d5a35" /></pattern>
        : <pattern id={`${id}-fur`} width="60" height="17" patternUnits="userSpaceOnUse"><rect width="60" height="5" fill="#4b3021" /></pattern>}
    </defs>
  );

  if (bare) return <>{defs}{figure}</>;
  const bust = r * 1.86;
  return (
    <svg viewBox={crop === 'bust' ? `${cx - bust} ${headY - r * 1.92} ${bust * 2} ${bust * 2}` : '40 18 240 432'} className={className} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      {defs}{figure}
    </svg>
  );
};

/** One extra (glasses, crown, tail …) on its own, for the drawer it is picked from. */
export const FeaturePicture: React.FC<{ id: SpecialFeatureId; className?: string }> = ({ id, className }) => {
  const wear = WEAR[id];
  if (wear) {
    const face = ['freckles', 'scar', 'beard', 'earrings', 'glasses'].includes(id);
    return (
      <svg viewBox={wear.box} className={className} aria-hidden>
        {face ? <><circle cx={-0.96} cy={0.12} r={0.19} fill={mix(SKIN.light, '#40200c', 0.07)} /><circle cx={0.96} cy={0.12} r={0.19} fill={mix(SKIN.light, '#40200c', 0.07)} /><ellipse rx={0.96} ry={1} fill={SKIN.light} /></> : null}
        {wear.draw(HAIR.brown)}
        {face ? <g fill="#221510"><circle cx={-0.37} cy={0.08} r={0.09} /><circle cx={0.37} cy={0.08} r={0.09} /><path fill="none" stroke={INK} strokeWidth={0.055} strokeLinecap="round" d="M-.24.5Q0 .74.24.5" /></g> : null}
      </svg>
    );
  }
  return (
    <svg viewBox={id === 'wings' ? '-2.4 -1.6 4.8 3.2' : '-.4 -1.6 2 2.1'} className={className} aria-hidden>
      {id === 'wings' ? <Wings fill="#e9b85a" /> : <path fill="none" stroke="#8d5a35" strokeWidth={0.36} strokeLinecap="round" d={TAILS.cat} />}
    </svg>
  );
};
