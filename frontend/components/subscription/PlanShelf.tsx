import React from 'react';

/* One bookcase, the same for every plan: a book stands for a story of the month.
   Side by side the shelves say what the numbers say, also to somebody who does not read. */

const CLOTHS = ['#b34a2d', '#1d5363', '#e2a02f', '#566b2c', '#25315c', '#9c3348', '#2b6458', '#e8d6b6', '#3f7391'];
const FOIL = ['#f6d58c', '#f3e2bf', '#7d3a1c', '#f6d58c', '#f6d58c', '#f3e2bf', '#f6d58c', '#b34a2d', '#f3e2bf'];
const PER_SHELF = 10;
const SHELVES = 4;
const LEFT = 15;
const WIDTH = 190;
const PITCH = 46;
const FLOOR = 51;

/** Ten spines that always fill a board exactly, in another order on each one. */
const WIDTHS = [20, 16, 22, 17, 19, 21, 16, 20, 18, 21];
const HEIGHTS = [35, 30, 37, 32, 34, 29, 36, 31, 37, 33];

export const PlanShelf: React.FC<{ books: number; className?: string }> = ({ books, className }) => {
  const count = Math.max(0, Math.min(books, PER_SHELF * SHELVES));
  const spines: React.ReactNode[] = [];
  for (let shelf = 0; shelf < SHELVES; shelf += 1) {
    const floor = FLOOR + shelf * PITCH;
    let x = LEFT;
    for (let place = 0; place < PER_SHELF; place += 1) {
      const index = shelf * PER_SHELF + place;
      if (index >= count) break;
      const at = (place + shelf * 3) % PER_SHELF;
      const width = WIDTHS[at];
      const height = HEIGHTS[(at + shelf) % PER_SHELF];
      const colour = (index * 4 + shelf) % CLOTHS.length;
      // The last book of a board with room beside it leans against its neighbour.
      const leans = index === count - 1 && place < PER_SHELF - 1 && place > 0;
      spines.push(
        <g key={index} className="sub-spine" style={{ '--i': index } as React.CSSProperties}>
          <g transform={leans ? `rotate(-11 ${x} ${floor}) translate(2.5 -.4)` : undefined}>
            <rect x={x + 0.5} y={floor - height} width={width - 1} height={height} rx="1.6" fill={CLOTHS[colour]} />
            <rect x={x + 0.5} y={floor - height} width="2.6" height={height} rx="1.3" fill="#fff" fillOpacity=".16" />
            <rect x={x + width - 4} y={floor - height} width="3.5" height={height} rx="1.3" fill="#1b0f08" fillOpacity=".2" />
            <path d={`M${x + 4} ${floor - height + 6}h${width - 9}M${x + 4} ${floor - height + 9}h${width - 9}M${x + 4} ${floor - 6}h${width - 9}`} stroke={FOIL[colour]} strokeWidth="1.1" />
          </g>
        </g>,
      );
      x += width;
    }
  }
  return (
    <svg viewBox="0 0 220 208" className={className} aria-hidden="true">
      <ellipse cx="110" cy="203" rx="104" ry="4.5" fill="#1b0f08" fillOpacity=".28" />
      <rect x="6" y="3" width="208" height="198" rx="5" fill="#8a5a31" />
      <rect x="13" y="10" width="194" height="186" rx="2" fill="#5b3519" />
      <rect x="13" y="10" width="194" height="186" rx="2" fill="url(#sub-shade)" />
      <defs>
        <linearGradient id="sub-shade" x2="1" y2="0">
          <stop offset="0" stopColor="#1b0f08" stopOpacity=".42" /><stop offset=".16" stopColor="#1b0f08" stopOpacity=".08" />
          <stop offset=".86" stopColor="#1b0f08" stopOpacity="0" /><stop offset="1" stopColor="#1b0f08" stopOpacity=".3" />
        </linearGradient>
      </defs>
      {Array.from({ length: SHELVES }, (_, shelf) => {
        const floor = FLOOR + shelf * PITCH;
        return (
          <g key={shelf}>
            <rect x="13" y={floor - 41} width="194" height="6" fill="#1b0f08" fillOpacity=".2" />
            <rect x="13" y={floor} width="194" height="5" fill="#a87241" />
            <rect x="13" y={floor} width="194" height="1.4" fill="#d6a56d" />
          </g>
        );
      })}
      {spines}
      <path d="M7.5 6V198M8 4.5H212" stroke="#c9935a" strokeWidth="1.5" strokeOpacity=".75" fill="none" />
    </svg>
  );
};

export default PlanShelf;
