import React, { useState } from 'react';
import { Gamepad2 } from 'lucide-react';
import type { GameMetadata } from '../types/arcade';

const BespokeSvgArt: React.FC<{ artKey: string; accent: string }> = ({ artKey, accent }) => {
  switch (artKey) {
    case 'tic-tac-toe':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full" aria-hidden="true">
          <rect width="400" height="300" fill="#FFFDF5" />
          <rect x="95" y="45" width="210" height="210" fill="#FFFFFF" stroke="#171717" strokeWidth="6" />
          <line x1="165" y1="45" x2="165" y2="255" stroke="#171717" strokeWidth="6" />
          <line x1="235" y1="45" x2="235" y2="255" stroke="#171717" strokeWidth="6" />
          <line x1="95" y1="115" x2="305" y2="115" stroke="#171717" strokeWidth="6" />
          <line x1="95" y1="185" x2="305" y2="185" stroke="#171717" strokeWidth="6" />
          <path d="M112 62 L148 98 M148 62 L112 98" stroke="#FFE14D" strokeWidth="10" strokeLinecap="square" />
          <path d="M182 132 L218 168 M218 132 L182 168" stroke="#171717" strokeWidth="10" strokeLinecap="square" />
          <path d="M252 202 L288 238 M288 202 L252 238" stroke="#FFE14D" strokeWidth="10" strokeLinecap="square" />
          <circle cx="270" cy="80" r="18" fill="none" stroke="#FF70A6" strokeWidth="10" />
          <circle cx="130" cy="220" r="18" fill="none" stroke="#6685FF" strokeWidth="10" />
          <line x1="108" y1="58" x2="292" y2="242" stroke="#B7F7A8" strokeWidth="8" />
        </svg>
      );
    case 'pixel-runner':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full" aria-hidden="true">
          <rect width="400" height="300" fill="#B7F7A8" />
          <rect x="0" y="220" width="400" height="80" fill="#171717" />
          <rect x="64" y="132" width="48" height="64" fill="#FFE14D" stroke="#171717" strokeWidth="6" />
          <rect x="92" y="144" width="10" height="10" fill="#171717" />
          <rect x="200" y="176" width="38" height="44" fill="#FF70A6" stroke="#171717" strokeWidth="6" />
          <rect x="295" y="110" width="46" height="34" fill="#6685FF" stroke="#171717" strokeWidth="6" />
          <circle cx="170" cy="112" r="16" fill="#FFE14D" stroke="#171717" strokeWidth="5" />
          <circle cx="235" cy="96" r="16" fill="#FFE14D" stroke="#171717" strokeWidth="5" />
        </svg>
      );
    case 'mine-hunter':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full" aria-hidden="true">
          <rect width="400" height="300" fill="#FF70A6" />
          <rect x="75" y="35" width="250" height="230" fill="#171717" />
          <rect x="85" y="45" width="52" height="52" fill="#FFFDF5" stroke="#171717" strokeWidth="3" />
          <rect x="142" y="45" width="52" height="52" fill="#B7F7A8" stroke="#171717" strokeWidth="3" />
          <rect x="199" y="45" width="52" height="52" fill="#FFE14D" stroke="#171717" strokeWidth="3" />
          <rect x="256" y="45" width="52" height="52" fill="#B7F7A8" stroke="#171717" strokeWidth="3" />
          <rect x="85" y="102" width="52" height="52" fill="#FFFDF5" stroke="#171717" strokeWidth="3" />
          <rect x="142" y="102" width="52" height="52" fill="#FF70A6" stroke="#171717" strokeWidth="3" />
          <circle cx="168" cy="128" r="14" fill="#171717" />
          <rect x="199" y="102" width="52" height="52" fill="#FFFDF5" stroke="#171717" strokeWidth="3" />
          <rect x="256" y="102" width="52" height="52" fill="#B7F7A8" stroke="#171717" strokeWidth="3" />
          <polygon points="215,56 238,68 215,80" fill="#171717" />
          <line x1="215" y1="56" x2="215" y2="88" stroke="#171717" strokeWidth="4" />
        </svg>
      );
    case 'number-merge':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full" aria-hidden="true">
          <rect width="400" height="300" fill="#FFE14D" />
          <rect x="85" y="35" width="230" height="230" fill="#171717" />
          <rect x="98" y="48" width="96" height="96" fill="#FFFFFF" stroke="#171717" strokeWidth="4" />
          <rect x="206" y="48" width="96" height="96" fill="#B7F7A8" stroke="#171717" strokeWidth="4" />
          <rect x="98" y="156" width="96" height="96" fill="#FF70A6" stroke="#171717" strokeWidth="4" />
          <rect x="206" y="156" width="96" height="96" fill="#6685FF" stroke="#171717" strokeWidth="4" />
          <text x="146" y="106" textAnchor="middle" fontWeight="900" fontSize="34" fill="#171717">2</text>
          <text x="254" y="106" textAnchor="middle" fontWeight="900" fontSize="34" fill="#171717">4</text>
          <text x="146" y="214" textAnchor="middle" fontWeight="900" fontSize="34" fill="#171717">16</text>
          <text x="254" y="214" textAnchor="middle" fontWeight="900" fontSize="30" fill="#FFFFFF">2048</text>
        </svg>
      );
    case 'memory-match':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full" aria-hidden="true">
          <rect width="400" height="300" fill="#FFFDF5" />
          <rect x="65" y="45" width="110" height="145" fill="#6685FF" stroke="#171717" strokeWidth="6" />
          <rect x="145" y="85" width="110" height="145" fill="#FF70A6" stroke="#171717" strokeWidth="6" />
          <rect x="225" y="55" width="110" height="145" fill="#FFE14D" stroke="#171717" strokeWidth="6" />
          <polygon points="280,95 305,127 280,159 255,127" fill="#171717" />
          <circle cx="200" cy="157" r="22" fill="#B7F7A8" stroke="#171717" strokeWidth="5" />
        </svg>
      );
    case 'brick-breaker':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full" aria-hidden="true">
          <rect width="400" height="300" fill="#171717" />
          <rect x="30" y="34" width="76" height="26" fill="#FF70A6" />
          <rect x="116" y="34" width="76" height="26" fill="#FFE14D" />
          <rect x="202" y="34" width="76" height="26" fill="#B7F7A8" />
          <rect x="288" y="34" width="76" height="26" fill="#6685FF" />
          <rect x="30" y="70" width="76" height="26" fill="#FFE14D" />
          <rect x="202" y="70" width="76" height="26" fill="#FF70A6" />
          <rect x="288" y="70" width="76" height="26" fill="#B7F7A8" />
          <circle cx="170" cy="165" r="14" fill="#FFE14D" />
          <rect x="135" y="242" width="130" height="22" fill="#6685FF" stroke="#FFFFFF" strokeWidth="4" />
        </svg>
      );
    case 'aim-trainer':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full" aria-hidden="true">
          <rect width="400" height="300" fill="#6685FF" />
          <circle cx="200" cy="150" r="90" fill="#FFFFFF" stroke="#171717" strokeWidth="6" />
          <circle cx="200" cy="150" r="60" fill="#FF70A6" stroke="#171717" strokeWidth="5" />
          <circle cx="200" cy="150" r="30" fill="#FFE14D" stroke="#171717" strokeWidth="5" />
          <line x1="200" y1="35" x2="200" y2="265" stroke="#171717" strokeWidth="4" />
          <line x1="85" y1="150" x2="315" y2="150" stroke="#171717" strokeWidth="4" />
        </svg>
      );
    case 'reaction-time':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full" aria-hidden="true">
          <rect width="400" height="300" fill="#B7F7A8" />
          <rect x="85" y="45" width="230" height="210" fill="#171717" />
          <polygon points="215,65 155,160 202,160 185,235 250,135 202,135" fill="#FFE14D" stroke="#FFFFFF" strokeWidth="4" />
        </svg>
      );
    case 'sliding-puzzle':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full" aria-hidden="true">
          <rect width="400" height="300" fill="#FFE14D" />
          <rect x="90" y="38" width="220" height="224" fill="#171717" />
          <rect x="102" y="50" width="60" height="60" fill="#B7F7A8" stroke="#171717" strokeWidth="3" />
          <rect x="170" y="50" width="60" height="60" fill="#B7F7A8" stroke="#171717" strokeWidth="3" />
          <rect x="238" y="50" width="60" height="60" fill="#FF70A6" stroke="#171717" strokeWidth="3" />
          <rect x="102" y="118" width="60" height="60" fill="#6685FF" stroke="#171717" strokeWidth="3" />
          <rect x="170" y="118" width="60" height="60" fill="#FFFFFF" stroke="#171717" strokeWidth="3" />
          <rect x="238" y="118" width="60" height="60" fill="#FFE14D" stroke="#171717" strokeWidth="3" />
          <rect x="102" y="186" width="60" height="60" fill="#FFFFFF" stroke="#171717" strokeWidth="3" />
          <rect x="170" y="186" width="60" height="60" fill="#FF70A6" stroke="#171717" strokeWidth="3" />
          <text x="132" y="90" textAnchor="middle" fontWeight="900" fontSize="26" fill="#171717">1</text>
          <text x="200" y="90" textAnchor="middle" fontWeight="900" fontSize="26" fill="#171717">2</text>
          <text x="268" y="90" textAnchor="middle" fontWeight="900" fontSize="26" fill="#171717">15</text>
          <text x="132" y="158" textAnchor="middle" fontWeight="900" fontSize="26" fill="#FFFFFF">4</text>
          <text x="200" y="158" textAnchor="middle" fontWeight="900" fontSize="26" fill="#171717">5</text>
        </svg>
      );
    case 'solitaire':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full" aria-hidden="true">
          <rect width="400" height="300" fill="#166534" />
          <rect x="65" y="55" width="110" height="165" fill="#6685FF" stroke="#171717" strokeWidth="6" />
          <rect x="78" y="68" width="84" height="139" fill="none" stroke="#FFE14D" strokeWidth="4" />
          <rect x="145" y="42" width="110" height="165" fill="#FFFFFF" stroke="#171717" strokeWidth="6" />
          <text x="163" y="75" fontWeight="900" fontSize="26" fill="#171717">A</text>
          <text x="200" y="138" textAnchor="middle" fontWeight="900" fontSize="48" fill="#171717">♠</text>
          <rect x="225" y="75" width="110" height="165" fill="#FFE14D" stroke="#171717" strokeWidth="6" />
          <text x="243" y="108" fontWeight="900" fontSize="26" fill="#E11D48">K</text>
          <text x="280" y="172" textAnchor="middle" fontWeight="900" fontSize="48" fill="#E11D48">♥</text>
        </svg>
      );
    case 'dots-and-boxes':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full" aria-hidden="true">
          <rect width="400" height="300" fill="#FFFDF5" />
          <rect x="90" y="40" width="220" height="220" fill="#FFFFFF" stroke="#171717" strokeWidth="5" />
          {/* Claimed boxes */}
          <rect x="125" y="75" width="75" height="75" fill="#6685FF" />
          <rect x="200" y="150" width="75" height="75" fill="#FF70A6" />
          {/* Colored Edges */}
          <line x1="125" y1="75" x2="200" y2="75" stroke="#6685FF" strokeWidth="10" strokeLinecap="round" />
          <line x1="125" y1="75" x2="125" y2="150" stroke="#6685FF" strokeWidth="10" strokeLinecap="round" />
          <line x1="200" y1="75" x2="200" y2="150" stroke="#6685FF" strokeWidth="10" strokeLinecap="round" />
          <line x1="125" y1="150" x2="200" y2="150" stroke="#6685FF" strokeWidth="10" strokeLinecap="round" />
          <line x1="200" y1="150" x2="275" y2="150" stroke="#FF70A6" strokeWidth="10" strokeLinecap="round" />
          <line x1="200" y1="150" x2="200" y2="225" stroke="#FF70A6" strokeWidth="10" strokeLinecap="round" />
          <line x1="275" y1="150" x2="275" y2="225" stroke="#FF70A6" strokeWidth="10" strokeLinecap="round" />
          <line x1="200" y1="225" x2="275" y2="225" stroke="#FF70A6" strokeWidth="10" strokeLinecap="round" />
          {/* Dots */}
          {[75, 150, 225].map((y) =>
            [125, 200, 275].map((x) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="9" fill="#171717" />
            )),
          )}
        </svg>
      );
    case 'cross-math':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full" aria-hidden="true">
          <rect width="400" height="300" fill="#FFE14D" />
          <rect x="45" y="48" width="56" height="56" fill="#FFFDF5" stroke="#171717" strokeWidth="5" />
          <rect x="108" y="48" width="56" height="56" fill="#B7F7A8" stroke="#171717" strokeWidth="5" />
          <rect x="171" y="48" width="56" height="56" fill="#FFFFFF" stroke="#171717" strokeWidth="5" />
          <rect x="234" y="48" width="56" height="56" fill="#B7F7A8" stroke="#171717" strokeWidth="5" />
          <rect x="297" y="48" width="56" height="56" fill="#FFFDF5" stroke="#171717" strokeWidth="5" />
          <rect x="171" y="111" width="56" height="56" fill="#FF70A6" stroke="#171717" strokeWidth="5" />
          <rect x="171" y="174" width="56" height="56" fill="#6685FF" stroke="#171717" strokeWidth="5" />
          <text x="73" y="86" textAnchor="middle" fontWeight="900" fontSize="26" fill="#171717">17</text>
          <text x="136" y="86" textAnchor="middle" fontWeight="900" fontSize="28" fill="#171717">−</text>
          <text x="199" y="86" textAnchor="middle" fontWeight="900" fontSize="26" fill="#171717">6</text>
          <text x="262" y="86" textAnchor="middle" fontWeight="900" fontSize="28" fill="#171717">=</text>
          <text x="325" y="86" textAnchor="middle" fontWeight="900" fontSize="26" fill="#171717">11</text>
          <text x="199" y="149" textAnchor="middle" fontWeight="900" fontSize="28" fill="#171717">×</text>
          <text x="199" y="212" textAnchor="middle" fontWeight="900" fontSize="26" fill="#FFFFFF">2</text>
        </svg>
      );
    case 'uno-no-mercy':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full" aria-hidden="true">
          <rect width="400" height="300" fill="#FF4545" />
          <rect x="20" y="20" width="360" height="260" fill="none" stroke="#151515" strokeWidth="6" />
          <rect x="65" y="70" width="110" height="165" transform="rotate(-12 120 152)" fill="#4169FF" stroke="#151515" strokeWidth="6" />
          <text x="90" y="135" transform="rotate(-12 120 152)" fontWeight="900" fontSize="30" fill="#FFFFFF">+4</text>
          <rect x="145" y="55" width="116" height="175" fill="#151515" stroke="#FFFFFF" strokeWidth="6" />
          <rect x="160" y="75" width="86" height="54" fill="#FFE600" stroke="#151515" strokeWidth="4" />
          <text x="203" y="112" textAnchor="middle" fontWeight="900" fontSize="28" fill="#151515">+10</text>
          <rect x="163" y="142" width="38" height="32" fill="#FF4545" stroke="#FFFFFF" strokeWidth="3" />
          <rect x="205" y="142" width="38" height="32" fill="#70E000" stroke="#FFFFFF" strokeWidth="3" />
          <rect x="163" y="178" width="38" height="32" fill="#FFE600" stroke="#FFFFFF" strokeWidth="3" />
          <rect x="205" y="178" width="38" height="32" fill="#4169FF" stroke="#FFFFFF" strokeWidth="3" />
          <rect x="235" y="76" width="106" height="158" transform="rotate(14 288 155)" fill="#FFE600" stroke="#151515" strokeWidth="6" />
          <text x="288" y="165" transform="rotate(14 288 155)" textAnchor="middle" fontWeight="900" fontSize="42" fill="#151515">7</text>
          <rect x="85" y="226" width="230" height="40" fill="#151515" stroke="#FFFFFF" strokeWidth="4" />
          <text x="200" y="253" textAnchor="middle" fontWeight="900" fontSize="22" fill="#FFE600">UNO NO MERCY</text>
        </svg>
      );
    case 'sudoku-master':
    default:
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full" aria-hidden="true">
          <rect width="400" height="300" fill={accent || '#B7F7A8'} />
          <rect x="85" y="35" width="230" height="230" fill="#FFFFFF" stroke="#171717" strokeWidth="6" />
          <line x1="161" y1="35" x2="161" y2="265" stroke="#171717" strokeWidth="5" />
          <line x1="238" y1="35" x2="238" y2="265" stroke="#171717" strokeWidth="5" />
          <line x1="85" y1="111" x2="315" y2="111" stroke="#171717" strokeWidth="5" />
          <line x1="85" y1="188" x2="315" y2="188" stroke="#171717" strokeWidth="5" />
          <rect x="163" y="113" width="73" height="73" fill="#FFE14D" />
          <text x="123" y="88" textAnchor="middle" fontWeight="900" fontSize="34" fill="#171717">9</text>
          <text x="200" y="164" textAnchor="middle" fontWeight="900" fontSize="34" fill="#6685FF">5</text>
          <text x="276" y="240" textAnchor="middle" fontWeight="900" fontSize="34" fill="#171717">3</text>
        </svg>
      );
  }
};

export const GameArtwork: React.FC<{ game: GameMetadata; className?: string }> = ({
  game,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (game.thumbnail && !imgFailed) {
    return (
      <img
        src={game.thumbnail}
        alt={`${game.title} cover art`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  if (game.bespokeArt) {
    return (
      <div className={`w-full h-full ${className}`}>
        <BespokeSvgArt artKey={game.bespokeArt} accent={game.accentColor} />
      </div>
    );
  }

  return (
    <div
      className={`w-full h-full flex flex-col items-center justify-center p-4 ${className}`}
      style={{ backgroundColor: game.accentColor }}
    >
      <Gamepad2 className="w-12 h-12 text-[#171717] mb-2" />
      <span className="font-display text-lg text-[#171717] text-center">{game.title}</span>
    </div>
  );
};
