import { useEffect } from 'react';

/**
 * Reveals every `[data-reveal]` element inside the document once it scrolls
 * into view by setting `data-revealed`. A data attribute is used instead of a
 * class so React re-renders (e.g. toggling a FAQ row class) never wipe the
 * revealed state. The motion styling lives in `src/motion.css`. Elements are
 * staggered with the `--reveal-delay` custom property. Respects
 * `prefers-reduced-motion`.
 */
export function useScrollReveal() {
  useEffect(() => {
    const nodes = Array.from(
      document.querySelectorAll<HTMLElement>('[data-reveal]:not([data-revealed])'),
    );
    if (!nodes.length) return undefined;

    const reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduceMotion || typeof IntersectionObserver === 'undefined') {
      nodes.forEach((node) => node.setAttribute('data-revealed', 'true'));
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.setAttribute('data-revealed', 'true');
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.01 },
    );

    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);
}
