import { useMemo } from 'react';

function hashString(str: string): number {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash) + str.charCodeAt(i);
  }
  return Math.abs(hash);
}

function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0xffffffff;
  };
}

export function seededShuffle<T>(arr: T[], seed: number): T[] {
  const copy = [...arr];
  const rng = seededRandom(seed);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function useDailySeed(key: string): number {
  return useMemo(() => hashString(`${key}-${getTodayKey()}`), [key]);
}

export function useDailyShuffled<T>(items: T[], key: string, max?: number): T[] {
  const seed = useDailySeed(key);
  return useMemo(() => {
    const shuffled = seededShuffle(items, seed);
    return max ? shuffled.slice(0, max) : shuffled;
  }, [items, seed, max]);
}
