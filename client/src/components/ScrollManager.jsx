import { useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

export function resetScrollToTop() {
  try {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  } catch {
    window.scrollTo(0, 0);
  }
  window.scrollTo(0, 0);
  if (document.scrollingElement) {
    document.scrollingElement.scrollTop = 0;
    document.scrollingElement.scrollLeft = 0;
  }
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
  document
    .querySelectorAll('[data-scroll-container], main[class*="overflow-y"], [data-scrollable="true"]')
    .forEach((node) => {
      node.scrollTop = 0;
    });
}

export function resetSectionScrollTop(targetId) {
  if (!targetId) {
    resetScrollToTop();
    return;
  }
  const el = document.getElementById(targetId);
  if (!el) {
    resetScrollToTop();
    return;
  }
  const headerEl = document.querySelector('header');
  const headerHeight = headerEl ? Math.round(headerEl.getBoundingClientRect().height) : 64;
  const targetY = Math.max(0, el.getBoundingClientRect().top + window.scrollY - headerHeight - 12);
  try {
    window.scrollTo({ top: targetY, left: 0, behavior: 'auto' });
  } catch {
    window.scrollTo(0, targetY);
  }
  window.scrollTo(0, targetY);
}

export default function ScrollManager() {
  const location = useLocation();
  const lastRouteKeyRef = useRef('');

  useLayoutEffect(() => {
    const params = new URLSearchParams(location.search);
    const tab = params.get('tab') || '';
    const routeKey = `${location.pathname}|${tab}`;
    const rawHash = (location.hash || '').replace(/^#/, '').trim();
    const stateTarget = location.state?.scrollTo || '';
    const targetId = rawHash || stateTarget;

    if (routeKey === lastRouteKeyRef.current && !targetId) {
      return undefined;
    }
    lastRouteKeyRef.current = routeKey;

    if (!targetId) {
      resetScrollToTop();
      return undefined;
    }

    let cancelled = false;
    let attempts = 0;

    const tryScrollToTarget = () => {
      if (cancelled) return;
      const el = document.getElementById(targetId);
      if (el) {
        el.scrollIntoView({ behavior: 'auto', block: 'start' });
        // Re-align once/twice shortly after in case lazy Suspense sections above expand
        for (const delay of [180, 450, 800]) {
          setTimeout(() => {
            if (cancelled) return;
            const target = document.getElementById(targetId);
            if (!target) return;
            const top = target.getBoundingClientRect().top;
            if (top < 60 || top > window.innerHeight * 0.55) {
              target.scrollIntoView({ behavior: 'auto', block: 'start' });
            }
          }, delay);
        }
        return;
      }
      attempts += 1;
      if (attempts < 25) {
        setTimeout(tryScrollToTarget, 60);
      } else {
        resetScrollToTop();
      }
    };

    tryScrollToTarget();
    return () => {
      cancelled = true;
    };
  }, [location.pathname, location.search, location.hash, location.state]);

  return null;
}
