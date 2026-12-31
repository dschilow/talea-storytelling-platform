import type { Chapter } from '../../../types/story';
import type { BookSection } from '../../../components/pagebook/typeset';
import { buildChapterTextSegments, resolveChapterImageInsertPoints, splitBookParagraphs } from '../../../utils/chapterImagePlacement';
import { describeChapterHeading } from './readerText';

/**
 * A chapter as the page book sets it. Pictures stay behind the paragraph the
 * scrolling reader puts them behind, only the page break decides the rest.
 */
export function chapterToSection(
  chapter: Chapter,
  index: number,
  options: { language?: string; endNote?: string; pendingPictures?: number[] } = {},
): BookSection {
  const heading = describeChapterHeading(chapter, index, options.language);
  const name = heading.title || heading.kicker;
  const content = String(chapter.content || '');
  const placed = Array.isArray(chapter.images) && chapter.images.length > 0 ? chapter.images : null;
  const pending = placed ? [] : options.pendingPictures || [];
  const key = chapter.id || `${index}`;
  const base = { key, kicker: heading.kicker, title: heading.title, endNote: options.endNote };

  if (placed || pending.length > 0) {
    return {
      ...base,
      paragraphs: splitBookParagraphs(content),
      figures: placed
        ? placed.map((image) => ({ key: image.url, src: image.url, alt: `${name} – Szene`, afterParagraph: image.afterParagraph }))
        : pending.map((after, order) => ({ key: `pending-${after}-${order}`, alt: name, afterParagraph: after, pending: true })),
    };
  }

  const primary = chapter.imageUrl || null;
  const scenic = chapter.scenicImageUrl || null;
  // Only the picture places come from the segments: a book page is set in the author's own paragraphs.
  const paragraphs = splitBookParagraphs(content);
  const segments = buildChapterTextSegments(content, Boolean(primary), Boolean(scenic), { splitMidSentence: false });
  const points = resolveChapterImageInsertPoints(segments.length, Boolean(primary), Boolean(scenic));
  const paragraphAt = (segment: number | null) =>
    segment === null ? 0 : Math.max(0, Math.round(((segment + 1) / Math.max(1, segments.length)) * paragraphs.length) - 1);
  return {
    ...base,
    paragraphs,
    figures: [
      ...(primary ? [{ key: primary, src: primary, alt: `${name} – Szene`, afterParagraph: paragraphAt(points.primaryAfterSegment) }] : []),
      ...(scenic ? [{ key: scenic, src: scenic, alt: `${name} – Umgebung`, afterParagraph: paragraphAt(points.scenicAfterSegment) }] : []),
    ],
  };
}
