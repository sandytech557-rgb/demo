import React, { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useSound } from '../context/SoundContext';

export default function PageTransition({ children }) {
  const location = useLocation();
  const { playSound, hasInteracted } = useSound();
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    if (hasInteracted) {
      playSound('pageTransition', { fromUserGesture: false });
    }
  }, [location.pathname, playSound, hasInteracted]);

  return (
    <div key={location.pathname} className="animate-page-enter flex flex-1 flex-col">
      {children}
    </div>
  );
}
