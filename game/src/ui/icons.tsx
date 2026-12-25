import type { ReactNode, SVGProps } from 'react';
import type { TokenKind } from '../engine/types';

// Small line icons drawn for this game (no emoji, no icon font).

type P = SVGProps<SVGSVGElement> & { size?: number };

const base = (size = 20): SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
});

export const IconDice = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <rect x="3" y="3" width="18" height="18" rx="4" />
    <circle cx="8" cy="8" r="1.3" fill="currentColor" />
    <circle cx="16" cy="16" r="1.3" fill="currentColor" />
    <circle cx="12" cy="12" r="1.3" fill="currentColor" />
  </svg>
);
export const IconFast = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M4 6l7 6-7 6zM13 6l7 6-7 6z" fill="currentColor" />
  </svg>
);
export const IconNext = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);
export const IconBook = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" />
    <path d="M4 19V5M8 7h7M8 11h5" />
  </svg>
);
export const IconGear = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" />
  </svg>
);
export const IconTrade = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M4 8h13l-3-3M20 16H7l3 3" />
  </svg>
);
export const IconBuild = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M3 21h18M6 21V10l6-5 6 5v11M10 21v-5h4v5" />
  </svg>
);
export const IconTarget = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
  </svg>
);
/** Reactions: a speech bubble. */
export const IconChat = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M4 5.5h16v10H10l-4.5 3.5v-3.5H4z" />
    <path d="M8 10.5h.01M12 10.5h.01M16 10.5h.01" strokeWidth={2.6} />
  </svg>
);
/** First person: an eye. */
export const IconEye = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
/** Standing over the table: a board seen from above. */
export const IconOverhead = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="1.5" />
    <rect x="8" y="8" width="8" height="8" />
    <path d="M3.5 8H8M16 8h4.5M3.5 16H8M16 16h4.5M8 3.5V8M16 3.5V8M8 16v4.5M16 16v4.5" />
  </svg>
);
export const IconLog = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M5 6h14M5 12h14M5 18h9" />
  </svg>
);
export const IconClose = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
export const IconScales = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M12 3v18M7 21h10M4 7h16M6 7l-3 6a3 3 0 0 0 6 0zM18 7l-3 6a3 3 0 0 0 6 0z" />
  </svg>
);
export const IconFlame = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z" />
  </svg>
);
export const IconTrendUp = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M3 17l6-6 4 4 8-8M15 7h6v6" />
  </svg>
);
export const IconTrendDown = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M3 7l6 6 4-4 8 8M15 17h6v-6" />
  </svg>
);
export const IconVault = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <rect x="3" y="4" width="18" height="16" rx="3" />
    <circle cx="12" cy="12" r="4" />
    <path d="M12 8v1M12 15v1M8 12h1M15 12h1" />
  </svg>
);
export const IconHelp = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01" />
  </svg>
);

export const IconMenu = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M4 7h16M4 12h16M4 17h16" strokeWidth={2.2} />
  </svg>
);
export const IconSound = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M4 10v4h3l5 4V6L7 10zM16 9c1.4 1.8 1.4 4.2 0 6M18.6 6.6c2.6 3.2 2.6 7.6 0 10.8" />
  </svg>
);
export const IconMusic = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M9 18V6l10-2v11" />
    <circle cx="6.8" cy="18" r="2.4" />
    <circle cx="16.8" cy="15.4" r="2.4" />
  </svg>
);
export const IconRoad = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M4 20v-4M8 20v-8M12 20V6M16 20v-8M20 20v-4" strokeWidth={2.4} />
  </svg>
);

const TOKEN_PATHS: Record<TokenKind, ReactNode> = {
  rocket: (
    <>
      <path d="M12 2c3 2 4.5 6 4 11l-4 3-4-3c-.5-5 1-9 4-11z" />
      <circle cx="12" cy="9" r="1.6" />
      <path d="M8 13l-3 4 3 1M16 13l3 4-3 1M10 19l2 3 2-3" />
    </>
  ),
  diamond: (
    <>
      <path d="M6 4h12l4 6-10 12L2 10z" />
      <path d="M2 10h20M9 4l3 6 3-6M12 10v12" />
    </>
  ),
  bars: (
    <>
      <path d="M3 20l2-5h6l2 5zM11 20l2-5h6l2 5zM7 15l2-5h6l2 5z" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
      <circle cx="12" cy="12" r="6.5" />
    </>
  ),
  piggy: (
    <>
      <path d="M5 11a7 6 0 0 1 13-2l3-1-1 4a6 6 0 0 1-2 5v3h-3v-2h-4v2H8v-3a6 6 0 0 1-3-6z" />
      <path d="M10 7h4" />
      <circle cx="16" cy="11" r=".8" fill="currentColor" />
    </>
  ),
  crown: (
    <>
      <path d="M3 18h18l-1-10-5 4-3-7-3 7-5-4z" />
      <path d="M4 21h16" />
    </>
  ),
};

export const TokenIcon = ({ kind, size = 22, ...p }: P & { kind: TokenKind }) => (
  <svg {...base(size)} {...p}>
    {TOKEN_PATHS[kind]}
  </svg>
);
