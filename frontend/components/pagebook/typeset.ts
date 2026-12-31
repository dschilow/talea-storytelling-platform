/**
 * The typesetter: turns chapters into book pages.
 *
 * Everything sits on one line grid, so the lines of two facing pages stand at
 * the same height. A page never starts or ends with a lonely line, a heading
 * never stands alone at the foot of a page, and a picture that does not fit
 * where its paragraph ends moves to the head of the next page while the text
 * runs on, the way a printed picture book is set.
 */

export interface BookFigure {
  key: string;
  src?: string;
  alt: string;
  /** 0-based paragraph the picture belongs to. */
  afterParagraph: number;
  /** Still being painted. */
  pending?: boolean;
}

export interface BookSection {
  key: string;
  kicker: string;
  title: string | null;
  paragraphs: string[];
  figures: BookFigure[];
  endNote?: string;
}

/** A place in the text that survives another font size or a turned phone. */
export interface PageAnchor {
  section: number;
  /** Block in the section: 0 is the heading, then the paragraphs. */
  block: number;
  /** 0..1 within the block. */
  at: number;
}

export interface PageMetrics {
  double: boolean;
  pageW: number;
  pageH: number;
  textW: number;
  /** Text lines that fit on one page. */
  rows: number;
  lh: number;
  font: number;
  top: number;
  outer: number;
  gutter: number;
  /** Picture height at full page width. */
  figureH: number;
}

export interface MeasuredBlock {
  rows: number;
  /** Paragraphs may run over to the next page, headings and notes may not. */
  breaks: boolean;
  /** Lines that must stay together at the start (a drop cap needs three). */
  keep: number;
}

export type PageItem =
  | { type: 'text'; y: number; rows: number; from: number; to: number; skip: number; /** Lines the heading takes up, 0 without one. */ head: number }
  | { type: 'figure'; y: number; figure: BookFigure; bleed: boolean };

export interface TextPage {
  kind: 'text';
  section: number;
  items: PageItem[];
  anchor: PageAnchor;
  folio: number;
  /** First page of its chapter. */
  opens: boolean;
}

export type BookPage =
  | TextPage
  | { kind: 'cover' }
  | { kind: 'title' }
  | { kind: 'ending' }
  | { kind: 'endpaper' };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Page size, margins and type for the space there is. */
export function metricsFor(stageW: number, stageH: number, scale: number, figureAspect: number): PageMetrics {
  // A phone held sideways: two small, almost square pages beside each other.
  const low = stageH < 540 && stageW / stageH > 1.3;
  const double = low || (stageW >= 940 && stageW / stageH > 1.18);
  let pageW: number;
  let pageH: number;
  if (low) {
    pageH = stageH - 16;
    pageW = Math.min((stageW - 30) / 2, pageH * 1.02);
  } else if (double) {
    pageH = Math.min(stageH, 900);
    pageW = Math.min((stageW - 150) / 2, pageH * 0.84);
    pageH = Math.min(pageH, pageW / 0.72);
  } else if (stageW < 700) {
    // The phone shows the right-hand page only; the spine lies on the left screen edge.
    pageW = stageW - 9;
    pageH = stageH;
  } else {
    pageH = stageH;
    pageW = Math.min(stageW - 90, pageH * 0.76);
  }
  pageW = Math.floor(pageW);
  pageH = Math.floor(pageH);

  const font = Math.round(clamp(pageW * (double ? 0.0335 : 0.0465), 16.5, 21) * scale * 2) / 2;
  const lh = Math.round(font * 1.62);
  const gutter = Math.round(pageW * (low ? 0.1 : double ? 0.125 : 0.075));
  const outer = Math.round(pageW * (double && !low ? 0.105 : 0.07));
  const top = Math.round(low ? 18 : double ? pageH * 0.085 : Math.max(26, pageH * 0.045));
  const foot = Math.round(low ? 30 : double ? pageH * 0.09 : 40);
  const rows = Math.max(4, Math.floor((pageH - top - foot) / lh));
  return { double, pageW, pageH, textW: pageW - gutter - outer, rows, lh, font, top, outer, gutter, figureH: Math.round(pageW / figureAspect) };
}

/** Text lines on a page. */
const linesOn = (page: TextPage) => page.items.reduce((sum, item) => sum + (item.type === 'text' ? item.rows : 0), 0);

/**
 * Sets one chapter. `measured[0]` is the heading, then the paragraphs, then the
 * end note if there is one. A chapter that would leave two or three lines alone
 * on its last page is set on slightly shorter pages, so more text moves over.
 */
export function setSection(section: BookSection, index: number, measured: MeasuredBlock[], metrics: PageMetrics): TextPage[] {
  const full = setPages(section, index, measured, metrics);
  const isStub = (pages: TextPage[]) => {
    const last = pages[pages.length - 1];
    return pages.length > 1 && linesOn(last) > 0 && linesOn(last) < 5 && last.items.every((item) => item.type === 'text');
  };
  if (!isStub(full)) return full;
  for (let less = 1; less <= 4 && metrics.rows - less >= 8; less += 1) {
    const shorter = setPages(section, index, measured, { ...metrics, rows: metrics.rows - less });
    if (shorter.length === full.length && !isStub(shorter)) return shorter;
  }
  return full;
}

function setPages(section: BookSection, index: number, measured: MeasuredBlock[], m: PageMetrics): TextPage[] {
  const pages: TextPage[] = [];
  const waiting = [...section.figures].sort((a, b) => a.afterParagraph - b.afterParagraph);
  const lastParagraph = section.paragraphs.length - 1;
  const gap = Math.round(m.lh * 0.7);
  const footY = m.top + m.rows * m.lh;
  let block = 0;
  let line = 0;

  /** The next picture whose paragraph is already set. */
  const due = () => waiting.length > 0 && block > Math.min(waiting[0].afterParagraph, lastParagraph) + 1;
  const rowAfter = (y: number) => Math.ceil((y + gap - m.top) / m.lh);

  while (block < measured.length || waiting.length > 0) {
    const items: PageItem[] = [];
    const anchor: PageAnchor = { section: index, block: Math.min(block, measured.length - 1), at: block < measured.length ? line / Math.max(1, measured[block].rows) : 1 };
    let row = 0;
    const close = () => pages.push({ kind: 'text', section: index, items, anchor, folio: 0, opens: pages.length === 0 });

    if (block >= measured.length || due()) {
      items.push({ type: 'figure', y: 0, figure: waiting.shift()!, bleed: true });
      row = rowAfter(m.figureH);
      if (m.rows - row < 3) {
        close();
        continue;
      }
    }

    let full = false;
    while (!full && row < m.rows && block < measured.length) {
      const text = { type: 'text' as const, y: m.top + row * m.lh, rows: 0, from: block, to: block, skip: line, head: block === 0 ? measured[0].rows : 0 };
      while (block < measured.length) {
        const current = measured[block];
        const room = m.rows - row - text.rows;
        const left = current.rows - line;
        const pageIsEmpty = items.length === 0 && text.rows === 0;
        let take = 0;
        if (!current.breaks) {
          const company = block === 0 && measured.length > 1 ? 2 : 0;
          if (left + company <= room || pageIsEmpty) take = left;
        } else if (left <= room) {
          take = left;
        } else {
          take = room;
          if (left - take === 1) take -= 1;
          if (line === 0 && take < current.keep) take = 0;
          if (take <= 0 && pageIsEmpty) take = Math.max(1, room);
          take = Math.max(0, take);
        }
        if (take === 0) {
          full = true;
          break;
        }
        text.rows += take;
        text.to = block;
        line += take;
        if (line < current.rows) {
          full = true;
          break;
        }
        block += 1;
        line = 0;
        if (due()) break;
      }
      if (text.rows > 0) {
        items.push(text);
        row += text.rows;
      }
      if (full || !due()) break;
      // The picture follows its paragraph on the same page when there is room for all of it.
      const y = m.top + row * m.lh + gap;
      if (y + m.figureH <= footY + m.lh * 0.5) {
        items.push({ type: 'figure', y, figure: waiting.shift()!, bleed: false });
        row = rowAfter(y + m.figureH);
        if (m.rows - row < 2) break;
      } else {
        // It opens the next page instead; this one is filled with text first.
        const held = waiting.shift()!;
        const rest = setRest();
        waiting.unshift(held);
        if (rest) items.push(rest);
        break;
      }
    }
    close();

    /** Fills the page below a held-back picture, up to the foot. */
    function setRest(): PageItem | null {
      if (block >= measured.length || !measured[block].breaks) return null;
      const text = { type: 'text' as const, y: m.top + row * m.lh, rows: 0, from: block, to: block, skip: line, head: block === 0 ? measured[0].rows : 0 };
      while (block < measured.length && measured[block].breaks) {
        const current = measured[block];
        const room = m.rows - row - text.rows;
        const left = current.rows - line;
        let take = Math.min(left, room);
        if (left > room) {
          if (left - take === 1) take -= 1;
          if (line === 0 && take < current.keep) take = 0;
        }
        if (take <= 0) break;
        text.rows += take;
        text.to = block;
        line += take;
        if (line < current.rows) break;
        block += 1;
        line = 0;
      }
      return text.rows > 0 ? text : null;
    }
  }
  return pages;
}

/** Binds the chapters: title first, chapters on fresh pages, the end last. */
export function bindBook(chapters: TextPage[][], double: boolean): BookPage[] {
  const pages: BookPage[] = double ? [{ kind: 'cover' }, { kind: 'title' }] : [{ kind: 'title' }];
  let folio = 1;
  for (const chapter of chapters) {
    for (const page of chapter) pages.push({ ...page, folio: folio++ });
  }
  pages.push({ kind: 'ending' });
  if (double && pages.length % 2 === 1) pages.push({ kind: 'endpaper' });
  return pages;
}

const before = (a: PageAnchor, b: PageAnchor) =>
  a.section !== b.section ? a.section < b.section : a.block !== b.block ? a.block < b.block : a.at < b.at - 0.0001;

/** The page that shows a place in the text. */
export function pageOfAnchor(pages: BookPage[], anchor: PageAnchor): number {
  let found = -1;
  for (let index = 0; index < pages.length; index += 1) {
    const page = pages[index];
    if (page.kind !== 'text') continue;
    if (page.section > anchor.section) break;
    if (page.section === anchor.section && (found < 0 || !before(anchor, page.anchor))) found = index;
  }
  return found;
}

/** First page of a chapter. */
export const pageOfSection = (pages: BookPage[], section: number) =>
  pages.findIndex((page) => page.kind === 'text' && page.section === section);
