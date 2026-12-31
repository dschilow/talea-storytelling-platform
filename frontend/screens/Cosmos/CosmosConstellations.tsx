/**
 * CosmosConstellations.tsx - the engraved sky behind the worlds: the fine grid
 * of a star chart and Talea's own constellations (book, fox, key, boat, whale,
 * lantern). Drawn once as lines and dots, no textures.
 */

import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

type Figure = { points: [number, number][]; lines: [number, number][] };

const FIGURES: Record<string, Figure> = {
  book: {
    points: [[0, -3], [0, 3], [-3, 4], [-6, 3], [-6, -3], [-3, -2], [3, 4], [6, 3], [6, -3], [3, -2]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [1, 6], [6, 7], [7, 8], [8, 9], [9, 0]],
  },
  fox: {
    points: [[-6, 1], [-5, 4.5], [-3.4, 2.6], [-1.8, 4.5], [-1.2, 1], [-3.6, -1], [1.6, 0.4], [3.4, -2.6], [0, -3], [6, -1], [7.4, 2.4]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [4, 6], [6, 7], [7, 8], [8, 5], [7, 9], [9, 10], [10, 6]],
  },
  key: {
    points: [[-6, 0], [-4.8, 2], [-2.6, 2], [-1.4, 0], [-2.6, -2], [-4.8, -2], [6, 0], [6, -2.2], [3.8, 0], [3.8, -1.8]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [3, 8], [8, 6], [6, 7], [8, 9]],
  },
  boat: {
    points: [[-5, -1.6], [5, -1.6], [3, -3.6], [-3, -3.6], [0, -1.6], [0, 5], [4, 0], [-3.4, 0]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 4], [5, 7], [7, 4]],
  },
  whale: {
    points: [[-6.4, -0.4], [-4, 2], [0, 2.4], [3.6, 0.4], [6, 1.6], [7.6, 4], [7.8, 0.8], [2, -1.8], [-3, -2.4], [-4.2, 4.4], [-5.6, 5]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [4, 6], [3, 7], [7, 8], [8, 0], [1, 9], [9, 10]],
  },
  lantern: {
    points: [[-2.4, -3.6], [2.4, -3.6], [3, 1.6], [-3, 1.6], [0, 4], [0, 6], [0, -1]],
    lines: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 2], [4, 5]],
  },
};

/** Where the figures hang: azimuth, height below the top edge of the view, size (all in degrees). */
const SKY: [keyof typeof FIGURES, number, number, number][] = [
  ['fox', 208, 9.5, 0.75], ['book', 230, 10.5, 0.7], ['boat', 250, 10, 0.7], ['key', 270, 9, 0.7], ['whale', 290, 10, 0.75], ['lantern', 310, 10, 0.7],
  ['book', 330, 9.5, 0.7], ['fox', 350, 10.5, 0.7], ['whale', 10, 9, 0.7], ['key', 30, 10, 0.7], ['boat', 50, 10, 0.7], ['lantern', 70, 9, 0.7],
  ['fox', 90, 10, 0.7], ['book', 110, 9.5, 0.7], ['whale', 130, 10.5, 0.7], ['lantern', 148, 10, 0.7], ['boat', 166, 9.5, 0.7], ['whale', 187, 11, 0.7],
];

const RADIUS = 160;
const DEG = Math.PI / 180;

function onSphere(azimuth: number, height: number): [number, number, number] {
  const a = azimuth * DEG;
  const h = height * DEG;
  return [Math.cos(h) * Math.sin(a) * RADIUS, Math.sin(h) * RADIUS, Math.cos(h) * Math.cos(a) * RADIUS];
}

function lineGeometry(segments: number[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(segments, 3));
  return geometry;
}

/** A four-pointed star, the way printed charts mark the bright ones. */
function starGlyph(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const reach = i % 2 === 0 ? 15 : 5;
    ctx.lineTo(16 + Math.cos((i * Math.PI) / 4) * reach, 16 + Math.sin((i * Math.PI) / 4) * reach);
  }
  ctx.fill();
  return new THREE.CanvasTexture(canvas);
}

export const CosmosConstellations: React.FC<{ dimmed: boolean; /** Height in degrees at the upper edge of the overview. */ horizon: number }> = ({ dimmed, horizon }) => {
  const skyRef = useRef<THREE.Group>(null);
  // The sky travels with the camera, as the real one does.
  useFrame(({ camera }) => skyRef.current?.position.copy(camera.position));

  const parts = useMemo(() => {
    const grid: number[] = [];
    for (let azimuth = 0; azimuth < 360; azimuth += 30) {
      for (let height = -60; height < 60; height += 5) grid.push(...onSphere(azimuth, height), ...onSphere(azimuth, height + 5));
    }
    for (let height = -45; height <= 45; height += 15) {
      for (let azimuth = 0; azimuth < 360; azimuth += 5) grid.push(...onSphere(azimuth, height), ...onSphere(azimuth + 5, height));
    }
    const figures: number[] = [];
    const stars: number[] = [];
    for (const [name, azimuth, height, size] of SKY) {
      const figure = FIGURES[name];
      // Seen from inside the sphere, a growing azimuth runs to the left.
      const place = ([x, y]: [number, number]) => onSphere(azimuth - (x * size) / Math.cos((horizon - height) * DEG), horizon - height + y * size);
      for (const [from, to] of figure.lines) figures.push(...place(figure.points[from]), ...place(figure.points[to]));
      for (const point of figure.points) stars.push(...place(point));
    }
    const line = (opacity: number) => new THREE.LineBasicMaterial({ color: '#e6c98d', transparent: true, opacity, depthWrite: false, fog: false });
    return {
      grid: new THREE.LineSegments(lineGeometry(grid), line(0.07)),
      figures: new THREE.LineSegments(lineGeometry(figures), line(0.4)),
      stars: new THREE.Points(lineGeometry(stars), new THREE.PointsMaterial({ map: starGlyph(), color: '#fff0cf', size: 9, sizeAttenuation: false, transparent: true, opacity: 0.95, depthWrite: false, fog: false })),
    };
  }, [horizon]);

  useEffect(() => {
    parts.figures.material.opacity = dimmed ? 0.16 : 0.4;
    parts.stars.material.opacity = dimmed ? 0.45 : 0.95;
  }, [dimmed, parts]);

  useEffect(() => () => {
    for (const part of [parts.grid, parts.figures, parts.stars]) {
      part.geometry.dispose();
      part.material.dispose();
    }
    parts.stars.material.map?.dispose();
  }, [parts]);

  return (
    <group ref={skyRef}>
      <primitive object={parts.grid} />
      <primitive object={parts.figures} />
      <primitive object={parts.stars} />
    </group>
  );
};
