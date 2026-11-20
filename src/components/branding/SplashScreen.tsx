import React, { useEffect, useRef, useState } from 'react';

interface SplashScreenProps {
  onComplete: () => void;
  durationMs?: number;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  onComplete,
  durationMs = 850,
}) => {
  const [fadingOut, setFadingOut] = useState(false);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    const fadeTimer = setTimeout(() => {
      setFadingOut(true);
    }, Math.max(300, durationMs - 220));

    const doneTimer = setTimeout(() => {
      onCompleteRef.current();
    }, durationMs);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [durationMs]);

  return (
    <div
      className={`fixed inset-0 z-50 bg-neutral-950 flex flex-col items-center justify-center px-6 transition-opacity duration-200 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center text-center space-y-4">
        <div className="p-2.5 rounded-3xl bg-emerald-950/30 border border-emerald-500/30 shadow-2xl shadow-emerald-950/50">
          <img
            src="/icon.png"
            alt="App Logo"
            width={80}
            height={80}
            className="w-20 h-20 rounded-2xl object-contain shrink-0"
          />
        </div>

        <div className="space-y-1">
          <h1 className="text-3xl font-extrabold tracking-tight text-white">
            Muso Pos
          </h1>
          <p className="text-xs font-medium text-emerald-400 tracking-wide">
            Muso Pos &amp; Stock Manager
          </p>
        </div>

        <div className="w-24 h-1 bg-neutral-800 rounded-full overflow-hidden">
          <div className="h-full w-full bg-emerald-500 rounded-full" />
        </div>
      </div>
    </div>
  );
};
