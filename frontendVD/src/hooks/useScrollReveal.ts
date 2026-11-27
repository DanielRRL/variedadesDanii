import { useEffect, useRef, useCallback } from 'react';

type AddRef = (el: HTMLElement | null) => void;

export function useScrollReveal(): AddRef {
  const observerRef = useRef<IntersectionObserver | null>(null);
  const elementsRef = useRef(new Set<HTMLElement>());

  const addRef = useCallback((el: HTMLElement | null) => {
    if (!el || elementsRef.current.has(el)) return;
    elementsRef.current.add(el);
    observerRef.current?.observe(el);
  }, []);

  useEffect(() => {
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
      { threshold: 0.1, rootMargin: '0px 0px -50px 0px' }
    );

    observerRef.current = observer;
    elementsRef.current.forEach((el) => observer.observe(el));

    return () => {
      observer.disconnect();
      observerRef.current = null;
    };
  }, []);

  return addRef;
}
