import React from 'react';

interface MusoPosLogoProps {
  size?: number;
  showText?: boolean;
  subtitle?: string;
  customLogoUrl?: string;
  textSizeClass?: string;
}

export const MusoPosMark: React.FC<{ size?: number; customLogoUrl?: string }> = ({
  size = 36,
  customLogoUrl,
}) => {
  if (customLogoUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-xl bg-white border border-emerald-500/30 overflow-hidden flex items-center justify-center shrink-0 shadow-xs"
      >
        <img
          src={customLogoUrl}
          alt="Shop Logo"
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-label="Muso Pos Logo"
    >
      <defs>
        <linearGradient id="musoPosGrad" x1="12" y1="8" x2="116" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="120" height="120" rx="28" fill="url(#musoPosGrad)" />
      <rect
        x="6"
        y="6"
        width="116"
        height="116"
        rx="26"
        stroke="#6ee7b7"
        strokeOpacity="0.4"
        strokeWidth="2.5"
      />
      {/* White M */}
      <path
        d="M32 68V26H45L64 52L83 26H96V68H83V46L67 66H61L45 46V68H32Z"
        fill="#ffffff"
      />
      {/* Small Shopping Basket / Till icon under M */}
      <path d="M51 85L57 76M77 85L71 76" stroke="#ecfdf5" strokeWidth="3.5" strokeLinecap="round" />
      <path
        d="M44 85H84L79.5 104C78.8 106.5 76.6 108 74 108H54C51.4 108 49.2 106.5 48.5 104L44 85Z"
        fill="#ecfdf5"
      />
      <rect x="41" y="83" width="46" height="6" rx="3" fill="#ffffff" />
      <path
        d="M56 92V101M64 92V101M72 92V101"
        stroke="#059669"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
};

export const MusoPosLogo: React.FC<MusoPosLogoProps> = ({
  size = 36,
  showText = true,
  subtitle,
  customLogoUrl,
  textSizeClass = 'text-base',
}) => {
  return (
    <div className="inline-flex items-center gap-2 min-w-0">
      <MusoPosMark size={size} customLogoUrl={customLogoUrl} />
      {showText && (
        <div className="min-w-0 leading-tight">
          <div className={`font-extrabold tracking-tight text-white truncate ${textSizeClass}`}>
            Muso Pos
          </div>
          {subtitle && (
            <div className="text-[11px] font-medium text-emerald-400 truncate">
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
