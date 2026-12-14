import React from 'react';
import type { Color, PieceSymbol } from 'chess.js';

interface ChessPieceSvgProps {
  type: PieceSymbol;
  color: Color;
  className?: string;
}

export const ChessPieceSvg: React.FC<ChessPieceSvgProps> = ({ type, color, className = 'w-4/5 h-4/5' }) => {
  const isWhite = color === 'w';
  const fill = isWhite ? '#FFFBF0' : '#232329';
  const shade = isWhite ? '#EBDDBB' : '#3A3A44';
  const stroke = '#171717';
  const detail = isWhite ? '#171717' : '#F3F4F6';

  return (
    <svg
      viewBox="0 0 45 45"
      className={`${className} select-none pointer-events-none drop-shadow-[0_2px_0_rgba(23,23,23,0.38)]`}
      aria-hidden="true"
    >
      {type === 'p' && (
        <g stroke={stroke} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 38h23v-3.5c0-1.5-1.5-2.5-3.5-2.5h-16c-2 0-3.5 1-3.5 2.5V38z" fill={fill} />
          <path d="M14.5 32c1-4 3.5-7 3.5-10.5h9c0 3.5 2.5 6.5 3.5 10.5h-16z" fill={fill} />
          <path d="M22.5 21.5h4.5c0 3.5 2.5 6.5 3.5 10.5h-8V21.5z" fill={shade} stroke="none" />
          <path d="M14.5 32c1-4 3.5-7 3.5-10.5h9c0 3.5 2.5 6.5 3.5 10.5h-16z" fill="none" />
          <rect x="16" y="18.5" width="13" height="3" rx="1.5" fill={fill} />
          <circle cx="22.5" cy="12.5" r="5.5" fill={fill} />
          <path d="M20 10.2a2.8 2.8 0 0 1 3.6-1.2" fill="none" stroke={detail} strokeWidth="1.4" opacity="0.55" />
        </g>
      )}

      {type === 'r' && (
        <g stroke={stroke} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 39h27v-3.5H9V39z" fill={fill} />
          <path d="M12 35.5v-4h21v4H12z" fill={shade} />
          <path d="M14 31.5l1.5-14h14l1.5 14H14z" fill={fill} />
          <path d="M22.5 17.5h7l1.5 14h-8.5V17.5z" fill={shade} stroke="none" />
          <path d="M14 31.5l1.5-14h14l1.5 14H14z" fill="none" />
          <path d="M11 14v3.5h23V14l-3-2.5H14L11 14z" fill={fill} />
          <path d="M11 14V7.5h5v3h4v-3h5v3h4v-3h5V14H11z" fill={fill} />
          <line x1="15.5" y1="17.5" x2="29.5" y2="17.5" stroke={detail} strokeWidth="1.4" />
          <line x1="14.5" y1="31.5" x2="30.5" y2="31.5" stroke={detail} strokeWidth="1.4" />
        </g>
      )}

      {type === 'n' && (
        <g stroke={stroke} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 38.5h25v-3.5c0-1.4-1.2-2.5-3-2.5H13c-1.8 0-3 1.1-3 2.5v3.5z" fill={fill} />
          <path
            d="M14 32.5c.8-4.8 3.2-8.2 6.8-10.2-1.8-.3-3.5.3-5.3 1.4-1.2.7-2.6.5-3.4-.5-.8-1-.7-2.4.2-3.4l5.8-6.4 1.6-4.4 3.4 2.5c2.2-.7 5.2-.4 7.7 1.4 3.4 2.5 5.2 6.8 5.2 12.2 0 2.7-.7 5.4-1.8 7.4H14z"
            fill={fill}
          />
          <path
            d="M27 13.5c2.7 2.2 4.3 5.8 4.3 10.6 0 2.2-.5 4.6-1.4 6.4h4.3c1-2 1.7-4.5 1.7-7.4 0-5.4-1.8-9.7-5.2-12.2-1.2-.9-2.5-1.3-3.7-1.4v4z"
            fill={shade}
            stroke="none"
          />
          <path
            d="M14 32.5c.8-4.8 3.2-8.2 6.8-10.2-1.8-.3-3.5.3-5.3 1.4-1.2.7-2.6.5-3.4-.5-.8-1-.7-2.4.2-3.4l5.8-6.4 1.6-4.4 3.4 2.5c2.2-.7 5.2-.4 7.7 1.4 3.4 2.5 5.2 6.8 5.2 12.2 0 2.7-.7 5.4-1.8 7.4H14z"
            fill="none"
          />
          <circle cx="17.2" cy="17.3" r="1.2" fill={detail} stroke="none" />
          <path d="M13.5 21.6l1.3-.8" stroke={detail} strokeWidth="1.5" />
          <path d="M29 14.5c2 2.5 2.7 5.8 2.4 10" fill="none" stroke={detail} strokeWidth="1.4" opacity="0.7" />
        </g>
      )}

      {type === 'b' && (
        <g stroke={stroke} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9.5 38.5h26c-.6-2-2.6-3.5-5.5-3.5H15c-2.9 0-4.9 1.5-5.5 3.5z" fill={fill} />
          <path d="M15 35c1.5-2.5 2.5-4.5 2.5-7h10c0 2.5 1 4.5 2.5 7H15z" fill={shade} />
          <path
            d="M16.5 28c-2.8-2.6-3.5-7.4-1.2-11.5 1.8-3.1 4.8-5.3 7.2-6.5 2.4 1.2 5.4 3.4 7.2 6.5 2.3 4.1 1.6 8.9-1.2 11.5h-12z"
            fill={fill}
          />
          <circle cx="22.5" cy="7.5" r="2.6" fill={fill} />
          <line x1="18" y1="22.5" x2="27" y2="22.5" stroke={detail} strokeWidth="1.7" />
          <line x1="22.5" y1="18" x2="22.5" y2="25" stroke={detail} strokeWidth="1.7" />
          <path d="M19.8 14.2l5.2 4.5" stroke={detail} strokeWidth="1.6" />
        </g>
      )}

      {type === 'q' && (
        <g stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9.5 38.5h26l-1.5-3.5h-23l-1.5 3.5z" fill={fill} />
          <path d="M12 35l-1.5-3.5h24L33 35H12z" fill={shade} />
          <path
            d="M11.5 31.5L7.5 14l7.5 8 3-11 4.5 10.5L27 11l3 11 7.5-8-4 17.5h-22z"
            fill={fill}
          />
          <circle cx="7" cy="11.8" r="2.1" fill={fill} />
          <circle cx="17.8" cy="8.8" r="2.1" fill={fill} />
          <circle cx="22.5" cy="7.5" r="2.2" fill={fill} />
          <circle cx="27.2" cy="8.8" r="2.1" fill={fill} />
          <circle cx="38" cy="11.8" r="2.1" fill={fill} />
          <path d="M13 28.5c6-1.8 13-1.8 19 0" fill="none" stroke={detail} strokeWidth="1.5" />
        </g>
      )}

      {type === 'k' && (
        <g stroke={stroke} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <line x1="22.5" y1="5.2" x2="22.5" y2="12.5" stroke={stroke} strokeWidth="2.6" />
          <line x1="19" y1="8" x2="26" y2="8" stroke={stroke} strokeWidth="2.6" />
          <path d="M9.5 38.5h26l-1.5-3.5h-23l-1.5 3.5z" fill={fill} />
          <path d="M12 35l-1.5-3.5h24L33 35H12z" fill={shade} />
          <path
            d="M11.5 31.5C7.5 23 9.2 16 14.5 14.5c3.5-1 6 1.5 8 3.5 2-2 4.5-4.5 8-3.5 5.3 1.5 7 8.5 3 17h-22z"
            fill={fill}
          />
          <path
            d="M22.5 18c2-2 4.5-4.5 8-3.5 5.3 1.5 7 8.5 3 17h-11V18z"
            fill={shade}
            stroke="none"
          />
          <path
            d="M11.5 31.5C7.5 23 9.2 16 14.5 14.5c3.5-1 6 1.5 8 3.5 2-2 4.5-4.5 8-3.5 5.3 1.5 7 8.5 3 17h-22z"
            fill="none"
          />
          <path d="M12.5 28.5c6.5-1.6 13.5-1.6 20 0" fill="none" stroke={detail} strokeWidth="1.5" />
          <line x1="22.5" y1="18" x2="22.5" y2="27.5" stroke={detail} strokeWidth="1.5" />
        </g>
      )}
    </svg>
  );
};
