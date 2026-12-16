import React, { useEffect, useRef, useState } from 'react';

function isReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export default function AnimatedCounter({
  value = 0,
  formatter = (v) => v.toLocaleString('en-IN'),
  startOnVisible = true,
}) {
  const spanRef = useRef(null);
  const [hasStarted, setHasStarted] = useState(!startOnVisible);
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (!startOnVisible) {
      setHasStarted(true);
      return undefined;
    }
    const el = spanRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setHasStarted(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setHasStarted(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [startOnVisible]);

  useEffect(() => {
    if (!hasStarted) return undefined;
    if (!value || value <= 0 || isReducedMotion()) {
      setDisplay(value || 0);
      return undefined;
    }

    let frame = 0;
    const totalFrames = 26;
    let rafId = 0;

    const step = () => {
      frame += 1;
      const progress = 1 - Math.pow(1 - frame / totalFrames, 3);
      setDisplay(Math.round(value * progress));
      if (frame < totalFrames) {
        rafId = requestAnimationFrame(step);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value, hasStarted]);

  return <span ref={spanRef}>{formatter(display)}</span>;
}
