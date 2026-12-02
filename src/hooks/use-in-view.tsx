import { useEffect, useRef, useState } from "react";

type Options = IntersectionObserverInit;

export function useInView<T extends HTMLElement = HTMLElement>(options?: Options) {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(() => {
    if (typeof window === "undefined") return true;
    return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window);
  });

  useEffect(() => {
    if (!ref.current) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setInView(true);
      return;
    }
    const node = ref.current;
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setInView(true);
            // Once visible, simple reveal elements do not need another observer callback.
            obs.unobserve(entry.target);
          }
        });
      },
      options || { threshold: 0.15 }
    );

    obs.observe(node as Element);

    return () => obs.disconnect();
  }, [options]);

  return { ref, inView } as const;
}

export default useInView;
