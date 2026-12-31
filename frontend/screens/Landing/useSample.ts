import { useCallback, useEffect, useRef, useState } from 'react';

export const clock = (seconds: number) => {
  const whole = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

let current: HTMLAudioElement | null = null;

/** Everything that sounds on the start page takes turns: a new sound stops the one before. */
export function hushSamples(): void { current?.pause(); }

/** A short recording that is only fetched when somebody presses play. */
export function useSample(src: string) {
  const ref = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'none';
    audio.src = src;
    ref.current = audio;
    const listen: Array<[string, () => void]> = [
      ['play', () => { if (current && current !== audio) current.pause(); current = audio; setPlaying(true); setFailed(false); }],
      ['pause', () => setPlaying(false)],
      ['ended', () => { setPlaying(false); audio.currentTime = 0; setTime(0); }],
      ['waiting', () => setLoading(true)],
      ['playing', () => setLoading(false)],
      ['timeupdate', () => setTime(audio.currentTime)],
      ['loadedmetadata', () => setDuration(audio.duration || 0)],
      ['error', () => { setLoading(false); setPlaying(false); setFailed(true); }],
    ];
    listen.forEach(([name, run]) => audio.addEventListener(name, run));
    const onHide = () => { if (document.hidden) audio.pause(); };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      listen.forEach(([name, run]) => audio.removeEventListener(name, run));
      audio.pause();
      audio.removeAttribute('src');
      if (current === audio) current = null;
      ref.current = null;
    };
  }, [src]);

  const toggle = useCallback(async () => {
    const audio = ref.current;
    if (!audio) return;
    if (!audio.paused) { audio.pause(); return; }
    if (audio.error) audio.load();
    setLoading(true);
    try { await audio.play(); } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setFailed(true);
    } finally { setLoading(false); }
  }, []);
  const seek = useCallback((to: number) => { if (ref.current) { ref.current.currentTime = to; setTime(to); } }, []);

  return { playing, loading, failed, time, duration, toggle, seek };
}
