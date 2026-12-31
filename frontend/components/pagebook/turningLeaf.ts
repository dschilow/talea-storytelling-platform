/**
 * One sheet of paper that bends while it is turned.
 *
 * The sheet is cut into upright strips, each showing its part of the real page
 * (front) and of the page behind it. The outer strips run ahead of the ones at
 * the spine, so the sheet rolls over instead of swinging like a door. Only
 * transforms and shades change per frame; the text stays real text.
 *
 * A book turns its sheets sideways round the spine (`side`). A ring-bound pad
 * throws them up and over its rings (`over`): there the hinge is the upper edge
 * and the sheet goes on turning until it hangs behind the pad.
 */
import './turningLeaf.css';

export type LeafHinge = 'side' | 'over';

const PAPER_LAG = 0.55;
const ease = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

interface Strip {
  el: HTMLElement;
  front: HTMLElement;
  back: HTMLElement;
}

/** Where the free edge of a sheet of width 1 is (1 flat right … -1 flat left). */
function edgeAt(progress: number, strips: number, sweep: number): number {
  let x = 0;
  for (let i = 0; i < strips; i += 1) x += Math.cos(angleOf(progress, (i + 0.5) / strips, sweep)) / strips;
  return x;
}

function angleOf(progress: number, along: number, sweep: number): number {
  return sweep * ease(clamp01((1 + PAPER_LAG) * progress - PAPER_LAG * (1 - along)));
}

/** Darkness of paper that turns away from the lamp up on the left. */
const shadeFront = (angle: number) => clamp01(0.5 * (1 - Math.cos(angle) - 0.34 * Math.sin(angle)));
const shadeBack = (angle: number) => clamp01(0.4 * (1 + Math.cos(angle) + 0.2 * Math.sin(angle)));

export class TurningLeaf {
  readonly el: HTMLDivElement;
  private strips: Strip[] = [];
  private stripW: number;
  private length: number;
  private sweep: number;
  /** Free edge in page widths, updated by `render`. */
  edge = 1;
  /** How far the strip at the hinge has turned, in radians. */
  root = 0;

  constructor(
    pageW: number,
    pageH: number,
    front: HTMLElement | null,
    back: HTMLElement | null,
    private order = 0,
    private hinge: LeafHinge = 'side',
  ) {
    const over = hinge === 'over';
    this.length = over ? pageH : pageW;
    this.sweep = over ? Math.PI * 1.5 : Math.PI;
    const count = Math.max(8, Math.min(over ? 12 : 15, Math.round(this.length / (over ? 58 : 42))));
    this.stripW = this.length / count;
    this.el = document.createElement('div');
    this.el.className = `pb-leaf pb-leaf--${hinge}`;
    this.el.setAttribute('aria-hidden', 'true');
    this.el.inert = true;
    if (over) this.el.style.width = `${pageW}px`;
    else this.el.style.height = `${pageH}px`;
    for (let i = 0; i < count; i += 1) {
      const el = document.createElement('div');
      el.className = 'pb-strip';
      // A hair wider than its share, so no gap shines through between two strips.
      el.style[over ? 'height' : 'width'] = `${this.stripW + (i < count - 1 ? 0.8 : 0)}px`;
      const makeSide = (side: 'front' | 'back', source: HTMLElement | null, offset: number) => {
        const face = document.createElement('div');
        face.className = `pb-strip-face pb-strip-${side}`;
        const sheet = document.createElement('div');
        sheet.className = 'pb-strip-sheet';
        sheet.style.width = `${pageW}px`;
        sheet.style.height = `${pageH}px`;
        sheet.style.transform = over ? `translateY(${-offset}px)` : `translateX(${-offset}px)`;
        if (source) {
          const copy = source.cloneNode(true) as HTMLElement;
          copy.removeAttribute('id');
          copy.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
          copy.dataset.on = '';
          copy.classList.add('pb-face--copy');
          // A sheet that was scrolled is lifted with the part that was being read.
          const scrolled = source.querySelector<HTMLElement>('[data-leaf-scroll]');
          const inner = copy.querySelector<HTMLElement>('[data-leaf-scroll]')?.firstElementChild as HTMLElement | null;
          if (scrolled?.scrollTop && inner) inner.style.marginTop = `${-scrolled.scrollTop}px`;
          sheet.append(copy);
        }
        const shade = document.createElement('i');
        shade.className = 'pb-strip-shade';
        face.append(sheet, shade);
        el.append(face);
        return shade;
      };
      const frontShade = makeSide('front', front, i * this.stripW);
      const backShade = makeSide('back', back, this.length - (i + 1) * this.stripW);
      this.el.append(el);
      this.strips.push({ el, front: frontShade, back: backShade });
    }
    this.render(0);
  }

  render(progress: number) {
    const count = this.strips.length;
    // Several sheets in the air: the first one lies on top on the right, at the bottom on the left.
    const lift = 0.6 + this.order * (progress < 0.5 ? -0.12 : 0.12);
    let x = 0;
    let z = 0;
    let previous = angleOf(progress, 0.5 / count, this.sweep);
    this.root = previous;
    for (let i = 0; i < count; i += 1) {
      const angle = angleOf(progress, (i + 0.5) / count, this.sweep);
      const next = i < count - 1 ? angleOf(progress, (i + 1.5) / count, this.sweep) : angle;
      const from = (previous + angle) / 2;
      const to = (angle + next) / 2;
      const strip = this.strips[i];
      const height = (z + lift).toFixed(2);
      strip.el.style.transform = this.hinge === 'over'
        ? `translate3d(0, ${x.toFixed(2)}px, ${height}px) rotateX(${angle.toFixed(4)}rad)`
        : `translate3d(${x.toFixed(2)}px, 0, ${height}px) rotateY(${(-angle).toFixed(4)}rad)`;
      const along = this.hinge === 'over' ? 180 : 90;
      if (angle < Math.PI * 0.62) strip.front.style.backgroundImage = shading(along, shadeFront(from), shadeFront(to));
      // Seen from behind, the strip runs the other way.
      if (angle > Math.PI * 0.38) strip.back.style.backgroundImage = shading(along, shadeBack(to), shadeBack(from));
      x += this.stripW * Math.cos(angle);
      z += this.stripW * Math.sin(angle);
      previous = angle;
    }
    this.edge = x / this.length;
  }

  /** The progress at which the free edge stands at `edge` page widths. */
  progressFor(edge: number): number {
    const count = this.strips.length;
    let low = 0;
    // Behind the pad the edge comes back towards the rings; a finger only leads it up to there.
    let high = this.hinge === 'over' ? 0.7 : 1;
    for (let i = 0; i < 18; i += 1) {
      const middle = (low + high) / 2;
      if (edgeAt(middle, count, this.sweep) > edge) low = middle;
      else high = middle;
    }
    return (low + high) / 2;
  }

  remove() {
    this.el.remove();
  }
}

const shading = (along: number, from: number, to: number) =>
  from < 0.004 && to < 0.004
    ? 'none'
    : `linear-gradient(${along}deg, rgba(74, 38, 14, ${from.toFixed(3)}), rgba(74, 38, 14, ${to.toFixed(3)}))`;
