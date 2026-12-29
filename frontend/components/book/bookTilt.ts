/**
 * Books under the pointer lean towards it and the light wanders over cloth and
 * foil. One listener for all books; it only writes CSS variables, the look is in
 * `halbleinen.css`.
 */
let installed = false;

export function installBookTilt() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  let frame = 0;
  document.addEventListener('pointermove', (event) => {
    const book = (event.target as Element | null)?.closest?.<HTMLElement>('.tb-hit');
    if (!book) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const box = book.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width;
      const y = (event.clientY - box.top) / box.height;
      book.style.setProperty('--lx', x.toFixed(3));
      book.style.setProperty('--ly', y.toFixed(3));
    });
  }, { passive: true });
}
