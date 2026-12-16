import React from 'react';
import type { UnoCard, UnoColor } from '../unoNoMercyEngine';

export const UNO_COLOR_HEX: Record<UnoColor | 'wild', string> = {
  red: '#FF4545',
  yellow: '#FFE600',
  green: '#70E000',
  blue: '#4169FF',
  wild: '#151515',
};

export const UNO_COLOR_TEXT: Record<UnoColor | 'wild', string> = {
  red: '#FFFFFF',
  yellow: '#151515',
  green: '#151515',
  blue: '#FFFFFF',
  wild: '#FFFFFF',
};

function getCornerBadge(card: UnoCard): string {
  switch (card.type) {
    case 'number':
      return String(card.value ?? 0);
    case 'draw2':
      return '+2';
    case 'draw4':
      return '+4';
    case 'skip':
      return '⊘';
    case 'skip_all':
      return '⊘⊘';
    case 'reverse':
      return '⇄';
    case 'discard_all':
      return 'ALL';
    case 'wild':
      return 'W';
    case 'wild_reverse_draw4':
      return '⇄+4';
    case 'wild_draw6':
      return '+6';
    case 'wild_draw10':
      return '+10';
    case 'wild_color_roulette':
      return 'CR';
  }
}

const CardCenterArt: React.FC<{ card: UnoCard; fg: string; compact?: boolean }> = ({
  card,
  fg,
  compact = false,
}) => {
  switch (card.type) {
    case 'number': {
      const val = card.value ?? 0;
      const needsUnderline = val === 6 || val === 9;
      return (
        <div className="flex flex-col items-center justify-center leading-none select-none">
          <span
            className="font-display font-black tracking-tight"
            style={{
              fontSize: compact ? '1.45rem' : '1.9rem',
              color: fg,
              textShadow: fg === '#FFFFFF' ? '2px 2px 0 #151515' : '2px 2px 0 rgba(255,255,255,0.45)',
              textDecoration: needsUnderline ? 'underline' : undefined,
              textUnderlineOffset: '3px',
            }}
          >
            {val}
          </span>
          {(val === 0 || val === 7) && (
            <span
              className="mt-0.5 px-1 py-0.5 bg-[#151515] text-[#FFE600] font-mono font-bold uppercase tracking-tighter"
              style={{ fontSize: compact ? '7px' : '8px' }}
            >
              {val === 0 ? 'PASS ↻' : 'SWAP ⇄'}
            </span>
          )}
        </div>
      );
    }
    case 'draw2':
      return (
        <svg viewBox="0 0 60 60" className="w-[62%] h-[62%]" aria-hidden="true">
          <rect x="14" y="20" width="18" height="26" fill="#FFFFFF" stroke="#151515" strokeWidth="3" />
          <rect x="27" y="12" width="18" height="26" fill="#FFFFFF" stroke="#151515" strokeWidth="3" />
        </svg>
      );
    case 'draw4':
      return (
        <svg viewBox="0 0 60 60" className="w-[68%] h-[68%]" aria-hidden="true">
          <rect x="8" y="26" width="14" height="20" fill="#FFFFFF" stroke="#151515" strokeWidth="2.6" />
          <rect x="17" y="20" width="14" height="20" fill="#FFFFFF" stroke="#151515" strokeWidth="2.6" />
          <rect x="26" y="14" width="14" height="20" fill="#FFFFFF" stroke="#151515" strokeWidth="2.6" />
          <rect x="35" y="8" width="14" height="20" fill="#FFFFFF" stroke="#151515" strokeWidth="2.6" />
        </svg>
      );
    case 'skip':
      return (
        <svg viewBox="0 0 60 60" className="w-[58%] h-[58%]" aria-hidden="true">
          <circle cx="30" cy="30" r="19" fill="none" stroke={fg} strokeWidth="6" />
          <line x1="16" y1="16" x2="44" y2="44" stroke={fg} strokeWidth="6" />
        </svg>
      );
    case 'skip_all':
      return (
        <svg viewBox="0 0 60 60" className="w-[64%] h-[64%]" aria-hidden="true">
          <circle cx="30" cy="30" r="19" fill="none" stroke={fg} strokeWidth="5.5" strokeDasharray="92 22" />
          <polygon points="45,17 53,27 39,28" fill={fg} />
          <circle cx="30" cy="30" r="9" fill="none" stroke={fg} strokeWidth="4" />
        </svg>
      );
    case 'reverse':
      return (
        <svg viewBox="0 0 60 60" className="w-[60%] h-[60%]" aria-hidden="true">
          <path d="M14 23 H40 L34 15 L50 25 L34 35 L40 27 H14 Z" fill={fg} />
          <path d="M46 37 H20 L26 45 L10 35 L26 25 L20 33 H46 Z" fill={fg} />
        </svg>
      );
    case 'discard_all':
      return (
        <svg viewBox="0 0 60 60" className="w-[68%] h-[68%]" aria-hidden="true">
          <rect x="10" y="15" width="15" height="22" transform="rotate(-14 17 26)" fill="#FFFFFF" stroke="#151515" strokeWidth="2.5" />
          <rect x="21" y="11" width="15" height="22" fill="#FFFFFF" stroke="#151515" strokeWidth="2.5" />
          <rect x="33" y="14" width="15" height="22" transform="rotate(14 40 25)" fill="#FFFFFF" stroke="#151515" strokeWidth="2.5" />
          <path d="M14 45 H42 L37 39 L49 46 L37 53 L42 48 H14 Z" fill="#151515" />
        </svg>
      );
    case 'wild':
      return (
        <svg viewBox="0 0 60 60" className="w-[64%] h-[64%]" aria-hidden="true">
          <circle cx="30" cy="30" r="22" fill="#FFFFFF" stroke="#151515" strokeWidth="3" />
          <path d="M30 8 A22 22 0 0 1 52 30 L30 30 Z" fill="#FF4545" />
          <path d="M52 30 A22 22 0 0 1 30 52 L30 30 Z" fill="#4169FF" />
          <path d="M30 52 A22 22 0 0 1 8 30 L30 30 Z" fill="#FFE600" />
          <path d="M8 30 A22 22 0 0 1 30 8 L30 30 Z" fill="#70E000" />
          <line x1="30" y1="8" x2="30" y2="52" stroke="#151515" strokeWidth="2.5" />
          <line x1="8" y1="30" x2="52" y2="30" stroke="#151515" strokeWidth="2.5" />
        </svg>
      );
    case 'wild_reverse_draw4':
      return (
        <svg viewBox="0 0 60 60" className="w-[70%] h-[70%]" aria-hidden="true">
          <rect x="6" y="6" width="22" height="22" fill="#FF4545" stroke="#151515" strokeWidth="2.4" />
          <rect x="32" y="6" width="22" height="22" fill="#4169FF" stroke="#151515" strokeWidth="2.4" />
          <rect x="6" y="32" width="22" height="22" fill="#FFE600" stroke="#151515" strokeWidth="2.4" />
          <rect x="32" y="32" width="22" height="22" fill="#70E000" stroke="#151515" strokeWidth="2.4" />
          <path d="M12 25 H38 L33 19 L49 27 L33 35 L38 29 H12 Z" fill="#FFFFFF" stroke="#151515" strokeWidth="2" />
          <path d="M48 35 H22 L27 41 L11 33 L27 25 L22 31 H48 Z" fill="#FFFFFF" stroke="#151515" strokeWidth="2" />
        </svg>
      );
    case 'wild_draw6':
    case 'wild_draw10': {
      const label = card.type === 'wild_draw10' ? '+10' : '+6';
      return (
        <svg viewBox="0 0 60 60" className="w-[72%] h-[72%]" aria-hidden="true">
          <rect x="7" y="18" width="15" height="22" fill="#FF4545" stroke="#FFFFFF" strokeWidth="2" />
          <rect x="17" y="12" width="15" height="22" fill="#4169FF" stroke="#FFFFFF" strokeWidth="2" />
          <rect x="27" y="18" width="15" height="22" fill="#70E000" stroke="#FFFFFF" strokeWidth="2" />
          <rect x="37" y="12" width="15" height="22" fill="#FFE600" stroke="#FFFFFF" strokeWidth="2" />
          <rect x="10" y="34" width="40" height="18" fill="#FFFFFF" stroke="#151515" strokeWidth="2.5" />
          <text x="30" y="47" textAnchor="middle" fontWeight="900" fontSize="13" fill="#151515">
            {label}
          </text>
        </svg>
      );
    }
    case 'wild_color_roulette':
      return (
        <svg viewBox="0 0 60 60" className="w-[70%] h-[70%]" aria-hidden="true">
          <circle cx="30" cy="30" r="23" fill="#FFFFFF" stroke="#151515" strokeWidth="3" />
          <path d="M30 7 A23 23 0 0 1 53 30 L30 30 Z" fill="#FF4545" />
          <path d="M53 30 A23 23 0 0 1 30 53 L30 30 Z" fill="#4169FF" />
          <path d="M30 53 A23 23 0 0 1 7 30 L30 30 Z" fill="#FFE600" />
          <path d="M7 30 A23 23 0 0 1 30 7 L30 30 Z" fill="#70E000" />
          <circle cx="30" cy="30" r="9" fill="#151515" />
          <text x="30" y="34" textAnchor="middle" fontWeight="900" fontSize="10" fill="#FFE600">
            ?
          </text>
        </svg>
      );
  }
};

export const UnoCardBack: React.FC<{
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ size = 'md', className = '' }) => {
  const dims =
    size === 'xs'
      ? 'w-5 h-7 border-2'
      : size === 'sm'
        ? 'w-10 h-14 border-2'
        : size === 'lg'
          ? 'w-[76px] h-[110px] sm:w-[104px] sm:h-[148px] border-[3px]'
          : 'w-16 h-24 border-[3px]';

  return (
    <div
      className={`${dims} border-[#151515] bg-[#151515] relative overflow-hidden flex items-center justify-center select-none ${className}`}
      style={{ boxShadow: size === 'xs' ? '1px 1px 0 #151515' : '4px 4px 0 #151515' }}
    >
      <div className="absolute inset-1 border border-[#FF4545] bg-[#FF4545]/20" />
      <div className="relative -rotate-12 bg-[#FF4545] border-2 border-[#151515] px-1 py-0.5 text-center leading-none">
        <div
          className="font-display font-black text-[#FFE600] tracking-tighter"
          style={{
            fontSize: size === 'xs' ? '6px' : size === 'sm' ? '9px' : size === 'lg' ? '13px' : '11px',
            textShadow: '1px 1px 0 #151515',
          }}
        >
          UNO
        </div>
        {size !== 'xs' && (
          <div
            className="font-mono font-bold text-white uppercase tracking-tighter"
            style={{ fontSize: size === 'sm' ? '5px' : '6px' }}
          >
            NO MERCY
          </div>
        )}
      </div>
    </div>
  );
};

export interface UnoCardViewProps {
  card: UnoCard;
  size?: 'compact' | 'sm' | 'md' | 'lg';
  playable?: boolean;
  dimmed?: boolean;
  selected?: boolean;
  reducedMotion?: boolean;
  entranceAnim?: 'slam' | 'deal' | 'pick';
  stacked?: boolean;
  className?: string;
  onClick?: () => void;
  draggable?: boolean;
  onDragStartCard?: (card: UnoCard, e: React.DragEvent<HTMLButtonElement>) => void;
}

export const UnoCardView: React.FC<UnoCardViewProps> = ({
  card,
  size = 'md',
  playable = false,
  dimmed = false,
  selected = false,
  reducedMotion = false,
  entranceAnim,
  stacked = false,
  className = '',
  onClick,
  draggable = false,
  onDragStartCard,
}) => {
  const bg = UNO_COLOR_HEX[card.color];
  const fg = UNO_COLOR_TEXT[card.color];
  const badge = getCornerBadge(card);
  const isCompact = size === 'compact' || size === 'sm';

  const sizeClass =
    size === 'compact'
      ? 'w-full aspect-[5/7] min-w-0 text-xs'
      : size === 'sm'
        ? 'w-14 h-20 text-xs shrink-0'
        : size === 'lg'
          ? 'w-[76px] h-[110px] sm:w-[104px] sm:h-[148px] text-base sm:text-lg shrink-0'
          : 'w-[70px] h-[100px] sm:w-[82px] sm:h-[118px] text-sm sm:text-base shrink-0';

  const entranceClass = reducedMotion
    ? ''
    : entranceAnim === 'slam'
      ? 'uno-card-slam'
      : entranceAnim === 'pick'
        ? 'uno-card-pick-in'
        : entranceAnim === 'deal'
          ? 'uno-card-deal'
          : '';

  const motionClass = reducedMotion
    ? ''
    : playable
      ? 'transition-transform duration-150 ease-out hover:-translate-y-3 hover:scale-[1.04] hover:z-30 active:scale-[0.95]'
      : stacked
        ? 'transition-transform duration-150 ease-out hover:-translate-y-2.5 hover:z-30'
        : 'transition-transform duration-150 ease-out';

  const stackLiftClass = stacked && playable ? '-translate-y-2 z-20' : '';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick || (dimmed && !playable)}
      draggable={draggable && playable}
      onDragStart={(e) => {
        if (onDragStartCard) onDragStartCard(card, e);
      }}
      aria-label={`${card.color} ${card.type}${card.value !== undefined ? ` ${card.value}` : ''}`}
      className={`${sizeClass} ${entranceClass} ${stackLiftClass} ${className} relative border-[3px] p-1 flex flex-col justify-between select-none text-left ${motionClass} ${
        playable
          ? 'border-[#151515] cursor-pointer z-10'
          : onClick && !dimmed
            ? 'border-[#151515] cursor-default'
            : 'border-[#151515] cursor-not-allowed'
      } ${dimmed && !playable ? 'opacity-45 grayscale-[30%]' : 'opacity-100'}`}
      style={{
        backgroundColor: bg,
        color: fg,
        boxShadow: selected
          ? '0 0 0 3px #70E000, 5px 5px 0 #151515'
          : playable
            ? '0 0 0 3px #FFE600, 4px 4px 0 #151515'
            : '3px 3px 0 #151515',
      }}
    >
      {/* Clear "PLAY" badge ONLY on playable cards when it's your turn */}
      {playable && (
        <span className="absolute -top-2 right-1 z-20 bg-[#FFE600] text-[#151515] border-[1.5px] border-[#151515] px-1 font-mono font-black text-[8px] sm:text-[9px] leading-tight uppercase">
          PLAY
        </span>
      )}

      {/* Inner contrast frame */}
      <div
        className="w-full h-full border-2 border-[#FFFFFF]/80 flex flex-col justify-between p-0.5 sm:p-1 relative overflow-hidden"
        style={{ backgroundColor: bg }}
      >
        {/* Top-left index */}
        <div
          className="font-display font-black leading-none z-10 tracking-tighter"
          style={{
            fontSize: isCompact ? '0.68rem' : size === 'lg' ? '0.92rem' : '0.78rem',
            textShadow: fg === '#FFFFFF' ? '1px 1px 0 #151515' : undefined,
          }}
        >
          {badge}
        </div>

        {/* Center motif */}
        <div className="flex-1 flex items-center justify-center z-10">
          <CardCenterArt card={card} fg={fg} compact={isCompact} />
        </div>

        {/* Bottom-right index (flipped) */}
        <div
          className="font-display font-black leading-none self-end rotate-180 z-10 tracking-tighter"
          style={{
            fontSize: isCompact ? '0.68rem' : size === 'lg' ? '0.92rem' : '0.78rem',
            textShadow: fg === '#FFFFFF' ? '1px 1px 0 #151515' : undefined,
          }}
        >
          {badge}
        </div>
      </div>
    </button>
  );
};
