import React, { useCallback, useEffect, useRef, useState } from 'react';

import { triggerHaptic } from '@/utils/haptics';

interface RibbonProps {
  /** Left edge and top of the ribbon inside its (positioned) parent, in px. */
  x: number;
  top: number;
  length: number;
  onPull: () => void;
  /** Handwritten note beside the tail until the ribbon has been pulled once. */
  hint?: string;
}

const WIDTH = 15;
const PULLED_KEY = 'talea.ribbon.pulled';
/** How far the tail must be drawn out before letting go opens the story. */
const PULL_DISTANCE = 40;

interface Point { x: number; y: number; px: number; py: number }

function readPulled(): boolean {
  try { return localStorage.getItem(PULLED_KEY) === '1'; } catch { return true; }
}

/**
 * The bookmark ribbon, simulated as a small rope (Verlet integration): it swings
 * when the page scrolls or the pointer brushes it, and pulling its tail opens the
 * story it marks. Decoration for the hand; the same action is a real button on
 * the page, so the ribbon stays out of the tab order.
 */
export const Ribbon: React.FC<RibbonProps> = ({ x, top, length, onPull, hint }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const bodyRef = useRef<SVGPathElement>(null);
  const foldRef = useRef<SVGPathElement>(null);
  const points = useRef<Point[]>([]);
  const frame = useRef(0);
  const visible = useRef(true);
  const grab = useRef<{ dx: number; dy: number; x: number; y: number; pulled: boolean } | null>(null);
  const [showHint, setShowHint] = useState(() => !readPulled());
  const count = Math.max(6, Math.round(length / 34));
  const segment = length / (count - 1);
  // Room around the ribbon so it can swing without being cut.
  const pad = 90;

  const draw = useCallback(() => {
    const rope = points.current;
    if (rope.length < 2) return;
    const left: string[] = [];
    const right: string[] = [];
    const half = WIDTH / 2;
    rope.forEach((point, position) => {
      const before = rope[Math.max(0, position - 1)];
      const after = rope[Math.min(rope.length - 1, position + 1)];
      const tx = after.x - before.x;
      const ty = after.y - before.y;
      const norm = Math.hypot(tx, ty) || 1;
      const nx = (-ty / norm) * half;
      const ny = (tx / norm) * half;
      left.push(`${(point.x + nx + pad).toFixed(1)} ${(point.y + ny).toFixed(1)}`);
      right.unshift(`${(point.x - nx + pad).toFixed(1)} ${(point.y - ny).toFixed(1)}`);
    });
    const tail = rope[rope.length - 1];
    const neck = rope[rope.length - 2];
    const reach = Math.hypot(tail.x - neck.x, tail.y - neck.y) || 1;
    const notch = `${(tail.x - ((tail.x - neck.x) / reach) * 11 + pad).toFixed(1)} ${(tail.y - ((tail.y - neck.y) / reach) * 11).toFixed(1)}`;
    bodyRef.current?.setAttribute('d', `M${left.join('L')}L${notch}L${right.join('L')}Z`);
    foldRef.current?.setAttribute('d', `M${rope.map((point) => `${(point.x + pad - 2.4).toFixed(1)} ${point.y.toFixed(1)}`).slice(0, -1).join('L')}`);
  }, []);

  const wake = useCallback(() => {
    if (frame.current) return;
    let calm = 0;
    const step = () => {
      const rope = points.current;
      let energy = 0;
      for (let position = 1; position < rope.length; position += 1) {
        const point = rope[position];
        const vx = (point.x - point.px) * 0.962;
        const vy = (point.y - point.py) * 0.962;
        point.px = point.x;
        point.py = point.y;
        point.x += vx;
        point.y += vy + 0.62;
        energy += Math.abs(vx) + Math.abs(vy) * 0.3;
      }
      if (grab.current) {
        const tail = rope[rope.length - 1];
        tail.x = grab.current.x;
        tail.y = grab.current.y;
      }
      for (let pass = 0; pass < 14; pass += 1) {
        for (let position = 0; position < rope.length - 1; position += 1) {
          const a = rope[position];
          const b = rope[position + 1];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distance = Math.hypot(dx, dy) || 0.001;
          const tailHeld = grab.current && position + 1 === rope.length - 1;
          const move = (distance - segment) / distance;
          const shareA = position === 0 ? 0 : tailHeld ? 1 : 0.5;
          const shareB = position === 0 ? 1 : tailHeld ? 0 : 0.5;
          a.x += dx * move * shareA;
          a.y += dy * move * shareA;
          b.x -= dx * move * shareB;
          b.y -= dy * move * shareB;
        }
      }
      draw();
      calm = energy < 0.6 && !grab.current ? calm + 1 : 0;
      frame.current = calm < 24 && visible.current ? requestAnimationFrame(step) : 0;
    };
    frame.current = requestAnimationFrame(step);
  }, [draw, segment]);

  useEffect(() => {
    points.current = Array.from({ length: count }, (_, position) => ({ x: WIDTH / 2, y: position * segment, px: WIDTH / 2, py: position * segment }));
    draw();
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) return;
    const nudge = (amount: number) => {
      points.current.forEach((point, position) => { point.px -= (amount * position) / points.current.length; });
      wake();
    };
    const timer = window.setTimeout(() => nudge(5), 500);
    let lastY = window.scrollY;
    const onScroll = () => {
      const delta = window.scrollY - lastY;
      lastY = window.scrollY;
      if (visible.current) nudge(Math.max(-5, Math.min(5, delta * 0.07)));
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible.current = entry.isIntersecting;
      if (entry.isIntersecting) wake();
    });
    if (svgRef.current) observer.observe(svgRef.current);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('scroll', onScroll);
      observer.disconnect();
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [count, segment, draw, wake]);

  const local = (event: React.PointerEvent) => {
    const box = svgRef.current!.getBoundingClientRect();
    return { x: event.clientX - box.left - pad, y: event.clientY - box.top };
  };

  return (
    <div data-no-turn aria-hidden className="ob-ribbon" style={{ left: x - pad, top, width: WIDTH + pad * 2, height: length + 90 }}>
      <svg ref={svgRef} width={WIDTH + pad * 2} height={length + 90} className="ob-ribbon-svg">
        <defs>
          <linearGradient id="talea-ribbon" x1="0" x2="1">
            <stop offset="0" stopColor="#8f2c1b" />
            <stop offset="0.45" stopColor="#d2573a" />
            <stop offset="1" stopColor="#a5371f" />
          </linearGradient>
        </defs>
        <path
          ref={bodyRef}
          className="ob-ribbon-body"
          fill="url(#talea-ribbon)"
          onPointerEnter={() => {
            if (grab.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
            points.current.forEach((point, position) => { point.px += (4 * position) / points.current.length; });
            wake();
          }}
          onPointerDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
            event.currentTarget.setPointerCapture(event.pointerId);
            const tail = points.current[points.current.length - 1];
            const at = local(event);
            grab.current = { dx: tail.x - at.x, dy: tail.y - at.y, x: tail.x, y: tail.y, pulled: false };
            wake();
          }}
          onPointerMove={(event) => {
            const state = grab.current;
            if (!state) return;
            const at = local(event);
            state.x = at.x + state.dx;
            // The further it is drawn out, the harder the ribbon resists.
            const drawn = at.y + state.dy - length;
            state.y = length + (drawn > 0 ? 74 * (1 - Math.exp(-drawn / 74)) : drawn);
            const pulled = drawn > PULL_DISTANCE;
            if (pulled !== state.pulled) {
              state.pulled = pulled;
              if (pulled) triggerHaptic('selection');
            }
          }}
          onPointerUp={() => {
            const pulled = grab.current?.pulled;
            grab.current = null;
            wake();
            if (!pulled) return;
            try { localStorage.setItem(PULLED_KEY, '1'); } catch { /* private mode */ }
            setShowHint(false);
            onPull();
          }}
          onPointerCancel={() => { grab.current = null; }}
        />
        <path ref={foldRef} fill="none" stroke="rgba(255,226,206,.34)" strokeWidth="1.4" pointerEvents="none" />
      </svg>
      {hint && showHint ? (
        <span className="ob-ribbon-hint talea-hand" style={{ top: length - 26, left: pad + WIDTH + 12 }}>{hint}</span>
      ) : null}
    </div>
  );
};

export default Ribbon;
