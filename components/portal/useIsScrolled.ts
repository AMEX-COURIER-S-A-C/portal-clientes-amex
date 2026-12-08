'use client';

import { useEffect, useState } from 'react';

/**
 * Devuelve `true` cuando el documento ha superado el umbral de scroll vertical.
 * Solo dispara una actualización de estado al cruzar el umbral para evitar re-renders continuos.
 */
export function useIsScrolled(threshold = 4): boolean {
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const update = () => {
      const next = window.scrollY > threshold;
      setIsScrolled((prev) => (prev === next ? prev : next));
    };

    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => {
      window.removeEventListener('scroll', update);
    };
  }, [threshold]);

  return isScrolled;
}
