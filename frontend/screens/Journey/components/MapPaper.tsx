import React, { memo, useEffect, useMemo, useRef } from 'react';

import { drawRegion, landOf, type MapSpot } from '@/components/popup/mapArt';
import type { FlatEdge, FlatNode, SegmentBlock } from '../hooks/useMapFlowData';

/** The way between two stations: a soft bend, never a straight ruler line. */
function bend(edge: FlatEdge): { d: string; points: MapSpot[] } {
  const { fromX: ax, fromY: ay, toX: bx, toY: by } = edge;
  const dy = by - ay;
  const swing = (bx >= ax ? -1 : 1) * Math.min(13, 5 + Math.abs(dy) / 60);
  const c1 = { x: ax + swing * 0.5, y: ay + dy * 0.36 };
  const c2 = { x: bx + swing, y: by - dy * 0.34 };
  const points = Array.from({ length: 13 }, (_, index) => {
    const t = index / 12;
    const u = 1 - t;
    return {
      x: u ** 3 * ax + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t ** 3 * bx,
      y: u ** 3 * ay + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t ** 3 * by,
    };
  });
  return { d: `M${ax} ${ay}C${c1.x} ${c1.y} ${c2.x} ${c2.y} ${bx} ${by}`, points };
}

/** One region of the map. It is painted shortly before it comes into view and wiped afterwards. */
const Region: React.FC<{ block: SegmentBlock; index: number; spots: MapSpot[]; route: MapSpot[] }> = memo(({ block, index, spots, route }) => {
  const ref = useRef<HTMLDivElement>(null);
  const key = JSON.stringify([spots, route.length]);
  useEffect(() => {
    const host = ref.current;
    if (!host) return undefined;
    let paintedFor = 0;
    let near = false;
    let timer = 0;
    const paint = () => {
      const width = host.clientWidth;
      if (!near || !width || paintedFor === width) return;
      paintedFor = width;
      const local = (spot: MapSpot) => ({ x: (spot.x / 100) * width, y: spot.y - block.top });
      host.replaceChildren(drawRegion({
        width,
        height: block.height,
        land: landOf(block.title, index),
        seed: block.segmentId,
        stations: spots.map(local),
        route: route.map(local),
        scale: Math.min(window.devicePixelRatio || 1, width > 700 ? 1.5 : 2),
      }));
    };
    const watch = new IntersectionObserver(([entry]) => {
      near = entry.isIntersecting;
      if (near) paint();
      else { host.replaceChildren(); paintedFor = 0; }
    }, { rootMargin: '900px 0px' });
    watch.observe(host);
    const resize = new ResizeObserver(() => { window.clearTimeout(timer); timer = window.setTimeout(paint, 160); });
    resize.observe(host);
    return () => { watch.disconnect(); resize.disconnect(); window.clearTimeout(timer); };
    // `key` stands for the stations: the arrays are new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [block.top, block.height, block.segmentId, index, key]);
  return <div ref={ref} aria-hidden className="map-region" style={{ top: block.top, height: block.height }} />;
});
Region.displayName = 'MapRegion';

interface MapPaperProps {
  mapHeight: number;
  segmentBlocks: SegmentBlock[];
  nodes: FlatNode[];
  edges: FlatEdge[];
}

/** Everything printed on the map: land, folds and the dashed route. */
const MapPaper: React.FC<MapPaperProps> = ({ mapHeight, segmentBlocks, nodes, edges }) => {
  const ways = useMemo(() => edges.map((edge) => ({ edge, ...bend(edge) })), [edges]);
  return (
    <>
      {segmentBlocks.map((block, index) => {
        const inside = (spot: MapSpot) => spot.y > block.top - 90 && spot.y < block.top + block.height + 90;
        return (
          <Region
            key={block.segmentId}
            block={block}
            index={index}
            spots={nodes.map((node) => ({ x: node.xPercent, y: node.mapY })).filter(inside)}
            route={ways.flatMap((way) => way.points).filter(inside)}
          />
        );
      })}
      <svg aria-hidden className="map-route" height={mapHeight} viewBox={`0 0 100 ${mapHeight}`} preserveAspectRatio="none">
        {ways.map(({ edge, d }) => (
          <g key={`${edge.fromNodeId}-${edge.toNodeId}`} data-way={edge.edgeState}>
            <path className="map-way-bed" d={d} />
            <path className="map-way" d={d} />
          </g>
        ))}
      </svg>
      <span aria-hidden className="map-folds" />
    </>
  );
};

export default memo(MapPaper);
