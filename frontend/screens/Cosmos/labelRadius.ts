import * as THREE from 'three';
import type { RootState } from '@react-three/fiber';

/** Tells a name how big its world is on screen, so it can stand clear of it. */
export function setLabelRadius(label: HTMLElement, { camera, size }: RootState, center: THREE.Vector3, radius: number) {
  const perspective = camera as THREE.PerspectiveCamera;
  const distance = Math.max(0.1, perspective.position.distanceTo(center));
  const pixels = Math.round((radius / (distance * Math.tan(THREE.MathUtils.degToRad(perspective.fov / 2)))) * (size.height / 2));
  if (label.dataset.r === String(pixels)) return;
  label.dataset.r = String(pixels);
  label.style.setProperty('--r', `${pixels}px`);
}
