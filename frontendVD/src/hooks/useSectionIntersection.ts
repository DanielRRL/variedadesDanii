import { useEffect, useRef, useCallback } from 'react';

export function useSectionIntersection(
  options?: IntersectionObserverInit
): { ref: (el: HTMLElement | null) => void } {
  const observerRef = useRef<IntersectionObserver | null>(null);
  const elementsRef = useRef(new Set<HTMLElement>());

  const addRef = useCallback((el: HTMLElement | null) => {
    if (!el || elementsRef.current.has(el)) return;
    elementsRef.current.add(el);
    observerRef.current?.observe(el);
  }, []);

  useEffect(() => {
    const mergedOptions = { threshold: 0.15, ...options };

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('in-view');
            entry.target.classList.remove('out-view');
          } else {
            entry.target.classList.remove('in-view');
            entry.target.classList.add('out-view');
          }
        });
      },
      mergedOptions
    );

    observerRef.current = observer;
    elementsRef.current.forEach((el) => observer.observe(el));

    return () => {
      observer.disconnect();
      observerRef.current = null;
    };
  }, [options]);

  return { ref: addRef };
}
