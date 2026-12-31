/**
 * TopicArt.tsx - cut-paper miniatures for the doku wizard: one per topic world
 * and one per choice, so children who cannot read yet can choose by picture.
 */

import React from 'react';

const INK = '#2a2118';

const Star: React.FC<{ x: number; y: number; r?: number; fill?: string }> = ({ x, y, r = 2.4, fill = '#f6e6b8' }) => (
  <path d={`M${x} ${y - r}L${x + r * 0.32} ${y - r * 0.32}L${x + r} ${y}L${x + r * 0.32} ${y + r * 0.32}L${x} ${y + r}L${x - r * 0.32} ${y + r * 0.32}L${x - r} ${y}L${x - r * 0.32} ${y - r * 0.32}Z`} fill={fill} />
);

const Gear: React.FC<{ x: number; y: number; r: number; fill: string; hole: string }> = ({ x, y, r, fill, hole }) => (
  <g transform={`translate(${x} ${y})`}>
    {Array.from({ length: 8 }, (_, index) => <rect key={index} x={-r * 0.2} y={-r * 1.28} width={r * 0.4} height={r * 0.6} rx={r * 0.08} fill={fill} transform={`rotate(${index * 45})`} />)}
    <circle r={r} fill={fill} /><circle r={r * 0.4} fill={hole} />
  </g>
);

/** Background colour and motif; every motif is drawn for 120 x 90. */
const TOPICS: Record<string, [string, React.ReactNode]> = {
  nature: ['#d3e2b6', <>
    <path d="M0 66Q34 50 66 62T120 56V90H0Z" fill="#8fb05a" /><path d="M0 78Q40 64 120 76V90H0Z" fill="#6d9343" />
    <g><path d="M22 74C20 44 48 22 90 22C92 56 66 80 22 74Z" fill="#4f7b35" /><path d="M24 73Q50 58 84 27M43 60.5L40 46M43 60.5L58 63M58 49L56 34M58 49L73 50" stroke="#a9c777" strokeWidth="2.2" strokeLinecap="round" fill="none" /></g>
    <g transform="rotate(-38 64 44)"><ellipse cx="64" cy="44" rx="13" ry="10.5" fill="#c2452c" /><path d="M77 44a7 7 0 0 0-3-6 12 12 0 0 1 0 12 7 7 0 0 0 3-6Z" fill={INK} /><path d="M51 44h25" stroke={INK} strokeWidth="1.6" /><circle cx="58" cy="39" r="2.3" fill={INK} /><circle cx="67" cy="38.5" r="2.3" fill={INK} /><circle cx="60" cy="49.5" r="2.3" fill={INK} /><circle cx="69" cy="49" r="2.3" fill={INK} /></g>
  </>],
  space: ['#20304f', <>
    <Star x={18} y={18} r={4} /><Star x={42} y={62} /><Star x={100} y={16} r={3} /><Star x={106} y={58} r={3.6} /><Star x={64} y={12} /><Star x={14} y={48} />
    <g transform="rotate(-16 92 78)"><circle cx="92" cy="80" r="20" fill="#d79d48" /><ellipse cx="92" cy="78" rx="34" ry="7" fill="none" stroke="#f0d49a" strokeWidth="3.4" /><path d="M72 79a20 20 0 0 1 40 0Z" fill="#d79d48" /></g>
    <g transform="rotate(34 50 42)"><path d="M42 60h16l-4 14-4-5-4 5Z" fill="#f0b04a" /><path d="M38 44l-9 14v9l11-7ZM62 44l9 14v9l-11-7Z" fill="#b3472c" /><path d="M50 8C62 20 63 42 59 61H41C37 42 38 20 50 8Z" fill="#f8efdc" /><path d="M50 8c5 5 8 11 9.6 17H40.4C42 19 45 13 50 8Z" fill="#b3472c" /><circle cx="50" cy="37" r="6.4" fill="#2f7d94" stroke="#c9b183" strokeWidth="2.4" /></g>
  </>],
  history: ['#f3d99f', <>
    <circle cx="92" cy="22" r="11" fill="#e79a45" /><path d="M0 70Q50 58 120 68V90H0Z" fill="#dcb063" />
    <g><path d="M48 18L92 74H8Z" fill="#c98b3c" /><path d="M48 18L92 74H60Z" fill="#a66e2c" /><path d="M30 42h38M21 54h55M14 65h70" stroke="#8a5a22" strokeWidth="1.3" opacity=".55" /></g>
    <g><path d="M96 48L114 74H78Z" fill="#d79d48" /><path d="M96 48L114 74H102Z" fill="#b07a32" /></g>
    <path d="M0 80Q60 68 120 80V90H0Z" fill="#cf9d4c" />
  </>],
  tech: ['#bfd8d6', <>
    <Gear x={24} y={26} r={14} fill="#d79d48" hole="#bfd8d6" /><Gear x={101} y={62} r={11} fill="#b3472c" hole="#bfd8d6" />
    <g><path d="M60 14V24" stroke="#4c5a5e" strokeWidth="3" /><circle cx="60" cy="12" r="4.4" fill="#d9642f" /><rect x="34" y="24" width="52" height="38" rx="9" fill="#7f9196" /><rect x="40" y="31" width="40" height="22" rx="7" fill="#22343c" /><circle cx="51" cy="41" r="4.6" fill="#f4d98f" /><circle cx="69" cy="41" r="4.6" fill="#f4d98f" /><path d="M54 57.6h12" stroke="#4c5a5e" strokeWidth="2.6" strokeLinecap="round" /><path d="M42 66h36a6 6 0 0 1 6 6v18H36V72a6 6 0 0 1 6-6Z" fill="#93a4a8" /><circle cx="60" cy="78" r="5" fill="#2f7d94" /></g>
  </>],
  body: ['#f4d0c0', <>
    <circle cx="60" cy="45" r="36" fill="#eab8a4" />
    <g><path d="M60 78C24 54 26 22 46 20c8-1 12 5 14 10 2-5 6-11 14-10 20 2 22 34-14 58Z" fill="#b93c3c" /><path d="M40 32c1-5 5-7 9-6" stroke="#f3b3a4" strokeWidth="3.6" strokeLinecap="round" fill="none" /><path d="M14 47H44l5-11 9 24 7-17 4 4h37" stroke="#fff6ea" strokeWidth="3.6" strokeLinejoin="round" strokeLinecap="round" fill="none" /></g>
  </>],
  earth: ['#c3dbdd', <>
    <path d="M0 60Q26 48 48 58T120 52V90H0Z" fill="#8aab6a" />
    <g fill="#f8f3e6"><circle cx="58" cy="17" r="10" /><circle cx="71" cy="12" r="8" /><circle cx="46" cy="12" r="7" /><circle cx="62" cy="8" r="7" /></g>
    <g><path d="M49 27H69L102 80H16Z" fill="#7a5442" /><path d="M69 27L102 80H72L62 46Z" fill="#5f3f31" /><path d="M49 27H69L73 34Q68 42 66 38T60 52Q56 58 55 46T49 40T45 34Z" fill="#e2652c" /></g>
    <path d="M0 76Q30 70 60 76T120 76V90H0Z" fill="#2f7d94" /><path d="M6 83q8-4 16 0t16 0M72 83q8-4 16 0t16 0" stroke="#8cc0c8" strokeWidth="2" fill="none" />
  </>],
  arts: ['#f4e2c2', <>
    <path d="M10 26q12-14 26-6t26-6" stroke="#2f7d94" strokeWidth="6" strokeLinecap="round" fill="none" />
    <g><path d="M64 22c26 0 44 14 44 31 0 13-12 16-20 14-9-2-12 4-9 10 2 6-3 9-12 9-26 0-47-13-47-33S38 22 64 22Z" fill="#a8743f" /><circle cx="80" cy="76" r="0" /><circle cx="38" cy="50" r="6.4" fill="#b3472c" /><circle cx="52" cy="36" r="6.4" fill="#e0a63c" /><circle cx="72" cy="33" r="6.4" fill="#5f8a3c" /><circle cx="90" cy="44" r="6.4" fill="#2f7d94" /><circle cx="44" cy="68" r="6.4" fill="#f8efdc" /></g>
    <g transform="rotate(38 88 40)"><rect x="85" y="28" width="6" height="42" rx="3" fill="#d79d48" /><rect x="84.4" y="20" width="7.2" height="11" fill="#9aa4a6" /><path d="M84.4 20c-1-8 2-10 3.6-15 1.6 5 4.6 7 3.6 15Z" fill="#b3472c" /></g>
  </>],
  logic: ['#dfe0c4', <>
    <g><path d="M12 24H34a7.5 7.5 0 1 1 14 0H62V40a7.5 7.5 0 1 0 0 14V74H12V52a7.5 7.5 0 1 0 0-12Z" fill="#2f7d94" /></g>
    <g transform="rotate(7 88 48)"><path d="M72 24H110V74H72V54a7.5 7.5 0 1 1 0-14Z" fill="#dc8a3a" /><circle cx="94" cy="49" r="6" fill="#f7e2ba" /></g>
  </>],
  dinosaurs: ['#e6e9be', <>
    <circle cx="98" cy="22" r="10" fill="#efc05a" /><path d="M0 72Q40 58 120 70V90H0Z" fill="#8fae58" />
    <g><path d="M4 66C18 66 24 46 46 42 60 39 64 30 64 20 64 9 78 6 88 12c5 3 5 9 0 10-6 1-11 0-11 8 0 10 6 20 6 34V78H73V66H50V78H40V62C28 66 14 74 4 66Z" fill="#3f7f86" /><circle cx="78" cy="14" r="2" fill="#f8efdc" /><circle cx="50" cy="51" r="3" fill="#7fb0ae" /><circle cx="60" cy="55" r="2.5" fill="#7fb0ae" /><circle cx="61" cy="44" r="2.4" fill="#7fb0ae" /></g>
    <path d="M100 76l6-22 6 22Z" fill="#5f8a3c" /><path d="M0 82Q60 72 120 82V90H0Z" fill="#6d9343" />
  </>],
  oceans: ['#2b7487', <>
    <path d="M0 0H120V14q-10 6-20 0t-20 0-20 0-20 0-20 0-20 0Z" fill="#8fc3c8" /><g fill="none" stroke="#a9d4d6" strokeWidth="1.8"><circle cx="20" cy="36" r="4" /><circle cx="28" cy="26" r="2.4" /><circle cx="100" cy="40" r="3.4" /><circle cx="94" cy="30" r="2" /></g>
    <g><path d="M38 60C32 74 22 66 20 76M48 64C46 78 36 78 38 86M72 64C74 78 84 78 82 86M82 60C88 74 98 66 100 76" stroke="#c95a3c" strokeWidth="7" strokeLinecap="round" fill="none" /><path d="M36 62C28 32 42 20 60 20S92 32 84 62Q60 76 36 62Z" fill="#d9704e" /><circle cx="50" cy="46" r="6.4" fill="#fff6e6" /><circle cx="70" cy="46" r="6.4" fill="#fff6e6" /><circle cx="51.5" cy="47" r="3" fill={INK} /><circle cx="68.5" cy="47" r="3" fill={INK} /><path d="M54 58q6 5 12 0" stroke={INK} strokeWidth="2.2" strokeLinecap="round" fill="none" /></g>
  </>],
  myths: ['#efcf9e', <>
    <path d="M0 26q14-8 24 0t22-2" stroke="#fff3da" strokeWidth="7" strokeLinecap="round" fill="none" opacity=".8" />
    <g><path d="M88 74V50a10 10 0 0 1 20 0V62" stroke="#4f8a5e" strokeWidth="9" strokeLinecap="round" fill="none" /><path d="M56 78V54a12 12 0 0 1 24 0V78" stroke="#4f8a5e" strokeWidth="12" fill="none" /><path d="M34 80V44c0-16-10-18-14-18" stroke="#4f8a5e" strokeWidth="14" strokeLinecap="round" fill="none" /><path d="M6 24C8 12 24 10 34 18l6 9c0 10-14 12-20 10L6 32Z" fill="#4f8a5e" /><path d="M26 13l3-9 5 11ZM36 20l9-6-2 11Z" fill="#d79d48" /><circle cx="22" cy="21" r="2.6" fill="#fff6e6" /><circle cx="21.5" cy="21.4" r="1.3" fill={INK} /><path d="M43 40l8 4-7 5ZM43 54l8 4-7 5ZM61 40l7-7 7 7Z" fill="#d79d48" /></g>
    <path d="M0 74q10-6 20 0t20 0 20 0 20 0 20 0 20 0V90H0Z" fill="#2f7d94" />
  </>],
  coding: ['#cbdce6', <>
    <g><rect x="14" y="12" width="92" height="56" rx="6" fill="#33454f" /><rect x="20" y="18" width="80" height="44" rx="3" fill="#182430" /><path d="M50 68h20l4 12H46Z" fill="#5d717b" /><rect x="36" y="78" width="48" height="6" rx="3" fill="#33454f" /></g>
    <g strokeWidth="4.6" strokeLinecap="round"><path d="M28 28H46" stroke="#e0a63c" /><path d="M54 28H76" stroke="#7fb0ae" /><path d="M36 40H50" stroke="#d9704e" /><path d="M58 40H88" stroke="#f0e2c4" /><path d="M36 52H70" stroke="#8fb05a" /></g>
  </>],
  chemistry: ['#e7ecd2', <>
    <g fill="#e0a63c"><circle cx="82" cy="20" r="6" /><circle cx="94" cy="34" r="4" /><circle cx="72" cy="8" r="4" /></g>
    <g><path d="M46 14H70V38L94 76Q97 84 88 84H28Q19 84 22 76L46 38Z" fill="#fbf6e8" /><path d="M37 53H80L92 74Q95 81 87 81H29Q21 81 25 74Z" fill="#2f8f8a" /><circle cx="48" cy="68" r="4" fill="#9ed3c9" /><circle cx="62" cy="62" r="3" fill="#9ed3c9" /><circle cx="72" cy="72" r="4.6" fill="#9ed3c9" /><rect x="42" y="9" width="32" height="7" rx="3.5" fill="#c9b183" /></g>
  </>],
  sports_science: ['#bcd494', <>
    <path d="M0 62H120V90H0Z" fill="#7fa04a" /><path d="M8 74Q22 20 50 42" stroke="#f8f3e6" strokeWidth="2.6" strokeDasharray="1 7" strokeLinecap="round" fill="none" />
    <g><circle cx="74" cy="46" r="28" fill="#fbf6e8" /><path d="M74 33l11.5 8.4-4.4 13.6H67L62.5 41.4Z" fill={INK} /><path d="M74 33V19M85.5 41.4L100 37M81 55l9 13M67 55l-9 13M62.5 41.4L48 37" stroke={INK} strokeWidth="2.4" /><path d="M66 19.4L74 24l8-4.6A28 28 0 0 0 66 19.4ZM101 38l-5 6 5.6 6A28 28 0 0 0 101 38ZM47 38l5 6-5.6 6A28 28 0 0 1 47 38Z" fill={INK} /></g>
  </>],
  other: ['#f1ddae', <>
    <circle cx="60" cy="46" r="36" fill="#d79d48" /><circle cx="60" cy="46" r="29" fill="#fbf3df" />
    <g stroke="#8a5a22" strokeWidth="2.4"><path d="M60 21v6M60 65v6M35 46h6M79 46h6" /></g>
    <g transform="rotate(38 60 46)"><path d="M60 22L67 46H53Z" fill="#b3472c" /><path d="M60 70L67 46H53Z" fill="#33454f" /></g><circle cx="60" cy="46" r="4" fill="#d79d48" />
  </>],
};

const Tool: Record<string, React.ReactNode> = {
  science: <g><path d="M34 80H88" stroke="#5f4632" strokeWidth="7" strokeLinecap="round" /><path d="M66 36C86 42 88 66 72 78" stroke="#7f9196" strokeWidth="7" fill="none" /><path d="M42 66H72" stroke="#33454f" strokeWidth="5" strokeLinecap="round" /><g transform="rotate(-24 56 38)"><rect x="48" y="16" width="16" height="36" rx="4" fill="#2f7d94" /><rect x="51" y="6" width="10" height="13" rx="2" fill="#d79d48" /><rect x="51.5" y="51" width="9" height="9" fill="#33454f" /></g></g>,
  history: <g><path d="M36 12H84V18H36ZM36 76H84V82H36Z" fill="#a8743f" /><path d="M42 18H78C78 38 64 42 64 47S78 56 78 76H42C42 56 56 52 56 47S42 38 42 18Z" fill="#fbf6e8" /><path d="M48 32H72C68 40 63 42 60 46 57 42 52 40 48 32ZM46 76C48 64 56 62 60 58 64 62 72 64 74 76Z" fill="#dca24a" /><path d="M60 46V60" stroke="#dca24a" strokeWidth="2" /></g>,
  technology: <g><Gear x={46} y={42} r={20} fill="#d79d48" hole="#fbf3df" /><Gear x={82} y={60} r={13} fill="#2f7d94" hole="#fbf3df" /></g>,
  nature: <g><path d="M28 34H48L54 74A15 13 0 1 1 22 74ZM72 34H92L98 74A15 13 0 1 1 66 74Z" fill="#6b7f3c" transform="translate(0 -8)" /><rect x="50" y="34" width="20" height="16" rx="4" fill="#4a5a28" /><path d="M30 14H46V28H30ZM74 14H90V28H74Z" fill="#33454f" /><circle cx="38" cy="66" r="9.5" fill="#cfe3e6" /><circle cx="82" cy="66" r="9.5" fill="#cfe3e6" /></g>,
  culture: <g><path d="M48 28V20a5 5 0 0 1 5-5H67a5 5 0 0 1 5 5V28" stroke="#5f4632" strokeWidth="5" fill="none" /><rect x="22" y="28" width="76" height="48" rx="7" fill="#a8743f" /><path d="M36 28V76M84 28V76" stroke="#7d5227" strokeWidth="5" /><circle cx="60" cy="52" r="12" fill="#2f7d94" /><path d="M49 49q7-6 10 0t11-2M52 60q6-6 13 0" stroke="#a9c777" strokeWidth="4" fill="none" /></g>,
};

const Face: React.FC<{ mood: 'fun' | 'curious' | 'neutral' }> = ({ mood }) => (
  <g>
    <circle cx="60" cy="46" r="33" fill={mood === 'fun' ? '#e8b545' : mood === 'curious' ? '#dd7f52' : '#6fa3a6'} />
    {mood === 'fun' ? <><path d="M41 40q6-8 12 0M67 40q6-8 12 0" stroke={INK} strokeWidth="3.4" strokeLinecap="round" fill="none" /><path d="M40 50H80C79 68 70 72 60 72S41 68 40 50Z" fill="#7d2a1b" /><path d="M48 66q12-8 24 0-5 6-12 6t-12-6Z" fill="#e58a72" /></> : null}
    {mood === 'curious' ? <><circle cx="47" cy="42" r="4" fill={INK} /><path d="M38 31q8-5 15-1" stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none" /><circle cx="60" cy="63" r="4.6" fill="#7d2a1b" /><path d="M84 56L98 74" stroke="#5f4632" strokeWidth="7" strokeLinecap="round" /><circle cx="75" cy="43" r="16" fill="#e8f1ee" stroke="#5f4632" strokeWidth="4.6" /><circle cx="75" cy="43" r="7.5" fill={INK} /><circle cx="78" cy="40" r="2.4" fill="#fff" /></> : null}
    {mood === 'neutral' ? <><circle cx="48" cy="42" r="3.8" fill={INK} /><circle cx="72" cy="42" r="3.8" fill={INK} /><path d="M48 57q12 9 24 0" stroke={INK} strokeWidth="3.4" strokeLinecap="round" fill="none" /></> : null}
  </g>
);

/** The deeper you want to know it, the deeper the dive. */
const Dive: React.FC<{ level: 0 | 1 | 2 }> = ({ level }) => (
  <>
    <rect y="20" width="120" height="70" fill="#7fbcc4" /><rect y="42" width="120" height="48" fill="#3f8b9a" /><rect y="64" width="120" height="26" fill="#1f5568" />
    <path d="M0 20q10-6 20 0t20 0 20 0 20 0 20 0 20 0V26H0Z" fill="#a9d4d6" />
    {level === 0 ? <g><path d="M36 14H86L78 27H44Z" fill="#b3472c" /><path d="M60 14V0L74 12Z" fill="#fbf6e8" /><path d="M52 27v8" stroke="#33454f" strokeWidth="2.4" /><circle cx="52" cy="38" r="4" fill="#e8b545" /></g> : null}
    {level === 1 ? <g><path d="M52 50q-16-2-22 6l-9-3M52 54q-12 6-20 2" stroke="#33454f" strokeWidth="5" strokeLinecap="round" fill="none" /><path d="M48 46Q62 42 74 48L72 58Q58 60 48 56Z" fill="#d9642f" /><rect x="50" y="40" width="20" height="7" rx="3.5" fill="#e8b545" /><circle cx="82" cy="50" r="9" fill="#f0c7a2" /><rect x="81" y="45" width="11" height="8" rx="3" fill="#cfe3e6" stroke="#33454f" strokeWidth="2" /><circle cx="96" cy="38" r="2.6" fill="#cfe9ea" /><circle cx="100" cy="30" r="1.9" fill="#cfe9ea" /></g> : null}
    {level === 2 ? <g><path d="M88 68L120 58V84Z" fill="#f4e3a0" opacity=".85" /><path d="M54 46h16v10H54Z" fill="#d9912f" /><rect x="30" y="54" width="60" height="26" rx="13" fill="#e8b545" /><circle cx="76" cy="67" r="7" fill="#cfe3e6" stroke="#8a5a22" strokeWidth="2.6" /><circle cx="56" cy="67" r="4.6" fill="#cfe3e6" stroke="#8a5a22" strokeWidth="2.2" /><path d="M30 60l-12-6v26l12-6Z" fill="#b3472c" /><path d="M4 90q2-14 6 0M12 90q3-10 5 0M108 90q2-12 5 0" stroke="#6fa85a" strokeWidth="3" fill="none" /></g> : null}
  </>
);

/** As many sheets as the doku has parts. */
const Sheets: React.FC<{ count: number }> = ({ count }) => (
  <>
    {Array.from({ length: count }, (_, index) => {
      const turn = (index - (count - 1) / 2) * (44 / Math.max(3, count));
      return (
        <g key={index} transform={`rotate(${turn} 60 116)`}>
          <rect x="42" y="18" width="36" height="50" rx="2.5" fill="#fffaf0" />
          <rect x="46" y="23" width="28" height="17" fill={['#3f7f86', '#d79d48', '#8fb05a', '#d9704e'][index % 4]} />
          <path d="M47 47H73M47 53H73M47 59H64" stroke="#b9a583" strokeWidth="2" />
        </g>
      );
    })}
  </>
);

const Art: React.FC<{ bg: string; className?: string; children: React.ReactNode }> = ({ bg, className, children }) => (
  <svg viewBox="0 0 120 90" preserveAspectRatio="xMidYMid slice" className={['topic-art', className].filter(Boolean).join(' ')} aria-hidden>
    <rect width="120" height="90" fill={bg} />{children}
  </svg>
);

export const TopicArt: React.FC<{ id: string; className?: string }> = ({ id, className }) => {
  const [bg, motif] = TOPICS[id] ?? TOPICS.other;
  return <Art bg={bg} className={className}>{motif}</Art>;
};

export type ChoiceArtProps =
  | { kind: 'depth'; value: string }
  | { kind: 'view'; value: string }
  | { kind: 'mood'; value: string }
  | { kind: 'length'; value: string };

export const ChoiceArt: React.FC<ChoiceArtProps> = ({ kind, value }) => {
  if (kind === 'depth') return <Art bg="#f3e3bf"><Dive level={value === 'basic' ? 0 : value === 'deep' ? 2 : 1} /></Art>;
  if (kind === 'length') return <Art bg="#d9e2bd"><Sheets count={value === 'short' ? 3 : value === 'long' ? 7 : 5} /></Art>;
  if (kind === 'mood') return <Art bg="#f6e9cc"><Face mood={value === 'fun' ? 'fun' : value === 'curious' ? 'curious' : 'neutral'} /></Art>;
  return <Art bg="#fbf3df">{Tool[value] ?? Tool.science}</Art>;
};
