'use client';
import { useEffect, useState } from 'react';
import { normalizeHeroTheme, type HeroTheme } from '@/lib/hero-scene';

export default function useHeroTheme(): HeroTheme {
  const [theme, setTheme] = useState<HeroTheme>('purple');
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setTheme(normalizeHeroTheme(root.dataset.theme));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);
  return theme;
}
