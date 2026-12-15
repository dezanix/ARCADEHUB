import React, { useEffect, useState } from 'react';

interface PreloaderIntroProps {
  onComplete: () => void;
}

type IntroPhase = 'enter' | 'loop' | 'exit';

const RubberHoseMascot: React.FC<{ looping: boolean }> = ({ looping }) => (
  <div className="relative flex flex-col items-center">
    {/* Ground contact shadow synced with bounce */}
    <svg
      viewBox="0 0 260 250"
      className={`w-40 h-40 sm:w-52 sm:h-52 md:w-60 md:h-60 overflow-visible ${
        looping ? 'preloader-loop-mascot preloader-anim' : ''
      }`}
      aria-hidden="true"
    >
      {/* 1930s motion sparks */}
      <g className={looping ? 'preloader-loop-sparkle preloader-anim' : ''} style={{ transformOrigin: '34px 44px' }}>
        <path
          d="M34 22 L39 38 L55 43 L39 48 L34 64 L29 48 L13 43 L29 38 Z"
          fill="#FFE14D"
          stroke="#000000"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
      </g>
      <g className={looping ? 'preloader-loop-sparkle preloader-anim' : ''} style={{ transformOrigin: '232px 46px', animationDelay: '-0.23s' }}>
        <path
          d="M232 28 L236 41 L249 45 L236 49 L232 62 L228 49 L215 45 L228 41 Z"
          fill="#22D3EE"
          stroke="#000000"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
      </g>

      {/* Left bendy rubber-hose leg + cartoon boot */}
      <g>
        <path d="M108 175 Q92 198 86 218" fill="none" stroke="#000000" strokeWidth="11" strokeLinecap="round" />
        {/* Boot */}
        <path
          d="M58 220 C56 208 74 202 92 206 C100 208 103 218 98 225 C93 231 60 231 58 220 Z"
          fill="#FFFFFF"
          stroke="#000000"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path d="M62 224 L95 224" stroke="#FF6B2B" strokeWidth="5" strokeLinecap="round" />
      </g>

      {/* Right bendy rubber-hose leg + cartoon boot */}
      <g>
        <path d="M152 175 Q168 196 176 216" fill="none" stroke="#000000" strokeWidth="11" strokeLinecap="round" />
        {/* Boot */}
        <path
          d="M162 216 C160 205 178 201 198 206 C206 209 208 219 202 225 C196 231 164 230 162 216 Z"
          fill="#FFFFFF"
          stroke="#000000"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path d="M166 223 L199 223" stroke="#FF6B2B" strokeWidth="5" strokeLinecap="round" />
      </g>

      {/* Left bendy noodle arm + 1930s white cartoon glove */}
      <g className={looping ? 'preloader-loop-arm-l preloader-anim' : ''}>
        <path d="M74 138 Q36 122 28 88" fill="none" stroke="#000000" strokeWidth="10" strokeLinecap="round" />
        {/* Glove cuff */}
        <rect
          x="15"
          y="74"
          width="26"
          height="14"
          rx="6"
          transform="rotate(-16 28 81)"
          fill="#FFFFFF"
          stroke="#000000"
          strokeWidth="3.5"
        />
        {/* Puffy white glove */}
        <path
          d="M12 72 C2 60 6 44 18 46 C20 38 30 37 33 46 C42 42 48 52 42 62 L38 74 L16 78 Z"
          fill="#FFFFFF"
          stroke="#000000"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        {/* Classic 3 cartoon glove lines */}
        <line x1="21" y1="53" x2="23" y2="63" stroke="#000000" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="28" y1="51" x2="29" y2="62" stroke="#000000" strokeWidth="2.5" strokeLinecap="round" />
      </g>

      {/* Right bendy noodle arm + 1930s white cartoon glove */}
      <g className={looping ? 'preloader-loop-arm-r preloader-anim' : ''}>
        <path d="M186 138 Q224 122 232 88" fill="none" stroke="#000000" strokeWidth="10" strokeLinecap="round" />
        {/* Glove cuff */}
        <rect
          x="219"
          y="74"
          width="26"
          height="14"
          rx="6"
          transform="rotate(16 232 81)"
          fill="#FFFFFF"
          stroke="#000000"
          strokeWidth="3.5"
        />
        {/* Puffy white glove */}
        <path
          d="M248 72 C258 60 254 44 242 46 C240 38 230 37 227 46 C218 42 212 52 218 62 L222 74 L244 78 Z"
          fill="#FFFFFF"
          stroke="#000000"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <line x1="239" y1="53" x2="237" y2="63" stroke="#000000" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="232" y1="51" x2="231" y2="62" stroke="#000000" strokeWidth="2.5" strokeLinecap="round" />
      </g>

      {/* Hard offset Neo-Brutalist body drop shadow */}
      <rect x="64" y="64" width="144" height="122" rx="34" fill="#000000" />

      {/* Main chunky arcade gamepad body */}
      <rect
        x="58"
        y="58"
        width="144"
        height="122"
        rx="34"
        fill="#FFE14D"
        stroke="#000000"
        strokeWidth="4.5"
      />

      {/* Inner bright cyan screen visor strip */}
      <rect
        x="72"
        y="70"
        width="116"
        height="72"
        rx="20"
        fill="#22D3EE"
        stroke="#000000"
        strokeWidth="3.5"
      />

      {/* Oversized 1930s Pie-Cut Cartoon Eyes */}
      {/* Left Eye */}
      <ellipse cx="108" cy="100" rx="18" ry="24" fill="#FFFFFF" stroke="#000000" strokeWidth="3.5" />
      <path
        d="M111 86 A11 14 0 1 0 120 100 L111 100 Z"
        fill="#000000"
      />
      {/* Right Eye */}
      <ellipse cx="152" cy="100" rx="18" ry="24" fill="#FFFFFF" stroke="#000000" strokeWidth="3.5" />
      <path
        d="M155 86 A11 14 0 1 0 164 100 L155 100 Z"
        fill="#000000"
      />

      {/* Cheerful 1930s wide toon grin */}
      <path
        d="M106 126 Q130 144 154 126"
        fill="#000000"
        stroke="#000000"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M122 134 Q130 140 138 134" fill="#FF6B2B" />

      {/* Gamepad D-pad (left) & Orange Action Buttons (right) on bottom body */}
      <path
        d="M84 152 H92 V146 H100 V152 H108 V160 H100 V166 H92 V160 H84 Z"
        fill="#000000"
      />
      <circle cx="160" cy="159" r="7" fill="#FF6B2B" stroke="#000000" strokeWidth="3" />
      <circle cx="177" cy="151" r="7" fill="#9333EA" stroke="#000000" strokeWidth="3" />
    </svg>

    {/* Ground shadow oval */}
    <div
      className={`w-28 h-4 rounded-full bg-black -mt-3 ${
        looping ? 'preloader-loop-ground-shadow preloader-anim' : 'opacity-40'
      }`}
    />
  </div>
);

export const PreloaderIntro: React.FC<PreloaderIntroProps> = ({ onComplete }) => {
  const [phase, setPhase] = useState<IntroPhase>('enter');
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) {
      setReducedMotion(true);
      const t = window.setTimeout(onComplete, 420);
      return () => window.clearTimeout(t);
    }

    // 0.0s - 0.8s: Entrance | 0.8s - 2.2s: Rhythmic Idle Loop | 2.2s - 2.8s: Liquid Wipe Exit
    const tLoop = window.setTimeout(() => setPhase('loop'), 800);
    const tExit = window.setTimeout(() => setPhase('exit'), 2200);
    const tDone = window.setTimeout(onComplete, 2840);

    return () => {
      window.clearTimeout(tLoop);
      window.clearTimeout(tExit);
      window.clearTimeout(tDone);
    };
  }, [onComplete]);

  const handleSkip = () => {
    if (phase === 'exit') return;
    setPhase('exit');
    window.setTimeout(onComplete, 580);
  };

  const isLooping = phase === 'loop';
  const isExiting = phase === 'exit';

  return (
    <div
      role="status"
      aria-label="Loading ARCADEHUB"
      className={`fixed inset-0 z-[9999] overflow-hidden select-none ${
        reducedMotion && isExiting ? 'opacity-0 transition-opacity duration-300' : ''
      }`}
    >
      {/* Trailing Neo-Brutalist Shutter Slices for Exit Wipe (2.2s - 2.8s) */}
      {isExiting && (
        <>
          <div
            aria-hidden="true"
            className="fixed inset-0 bg-[#FF6B2B] preloader-shutter-orange z-10 pointer-events-none"
          >
            <svg
              viewBox="0 0 1440 120"
              preserveAspectRatio="none"
              className="absolute left-0 right-0 top-[99.5%] w-full h-20 sm:h-28"
            >
              <path
                d="M0,0 L1440,0 L1440,45 L1320,115 L1200,40 L1080,115 L960,40 L840,115 L720,40 L600,115 L480,40 L360,115 L240,40 L120,115 L0,45 Z"
                fill="#FF6B2B"
                stroke="#000000"
                strokeWidth="6"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div
            aria-hidden="true"
            className="fixed inset-0 bg-[#22D3EE] preloader-shutter-cyan z-20 pointer-events-none"
          >
            <svg
              viewBox="0 0 1440 120"
              preserveAspectRatio="none"
              className="absolute left-0 right-0 top-[99.5%] w-full h-20 sm:h-28"
            >
              <path
                d="M0,0 L1440,0 L1440,55 Q1320,120 1200,55 Q1080,120 960,55 Q840,120 720,55 Q600,120 480,55 Q360,120 240,55 Q120,120 0,55 Z"
                fill="#22D3EE"
                stroke="#000000"
                strokeWidth="6"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </>
      )}

      {/* Main Electric Purple Curtain with Wavy + Zigzag Bottom Wipe Lip */}
      <div
        className={`relative w-full h-full bg-[#7C3AED] flex flex-col items-center justify-center px-4 sm:px-8 z-30 ${
          isExiting ? 'preloader-exit-curtain' : ''
        }`}
      >
        {/* Subtle Halftone Dot Texture Background */}
        <div aria-hidden="true" className="absolute inset-0 preloader-halftone pointer-events-none" />

        {/* Neo-Brutalist Background Geometric Accents */}
        <div
          aria-hidden="true"
          className="hidden sm:block absolute top-8 left-8 w-20 h-20 bg-[#FFE14D] border-[4px] border-black shadow-[5px_5px_0px_#000] -rotate-12 pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="hidden sm:block absolute bottom-12 left-12 w-14 h-14 bg-[#22D3EE] border-[4px] border-black shadow-[4px_4px_0px_#000] rotate-12 pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="hidden sm:block absolute top-10 right-12 w-16 h-16 bg-[#FF6B2B] border-[4px] border-black shadow-[5px_5px_0px_#000] rotate-6 pointer-events-none"
        />

        {/* Center Hero Stage */}
        <div className="relative z-10 max-w-5xl w-full flex flex-col md:flex-row items-center justify-center gap-6 md:gap-10">
          {/* Expressive 1930s Rubber-Hose Cartoon Mascot */}
          <div className="preloader-pop-mascot preloader-anim shrink-0">
            <RubberHoseMascot looping={isLooping} />
          </div>

          {/* Exact Typography Lockup: "LET'S JUMP into ARCADEHUB" */}
          <div className="flex flex-col items-center md:items-start text-center md:text-left">
            {/* Row 1: LET'S JUMP */}
            <div className="flex flex-wrap items-baseline justify-center md:justify-start gap-x-3 sm:gap-x-4 gap-y-2">
              <div className="preloader-pop-lets preloader-anim">
                <div className={isLooping ? 'preloader-loop-hop preloader-anim' : ''}>
                  <span
                    className="inline-block font-display uppercase tracking-tight text-[#22D3EE] preloader-text-stroke leading-none"
                    style={{
                      fontSize: 'clamp(2.35rem, 6.5vw, 4.4rem)',
                      textShadow: '4px 4px 0px #000000',
                    }}
                  >
                    LET&apos;S
                  </span>
                </div>
              </div>

              {/* "JUMP" hops physically higher in Phase 2 */}
              <div className="preloader-pop-jump preloader-anim relative inline-block">
                <div className="relative inline-block">
                  {/* Dedicated GPU-animated shadow layer behind JUMP */}
                  <span
                    aria-hidden="true"
                    className={`absolute inset-0 font-display uppercase tracking-tight text-black leading-none select-none pointer-events-none ${
                      isLooping ? 'preloader-loop-jump-shadow preloader-anim' : 'translate-x-[5px] translate-y-[5px]'
                    }`}
                    style={{ fontSize: 'clamp(2.55rem, 7vw, 4.75rem)' }}
                  >
                    JUMP
                  </span>
                  <span
                    className={`relative inline-block font-display uppercase tracking-tight text-[#FF6B2B] preloader-text-stroke leading-none ${
                      isLooping ? 'preloader-loop-jump-word preloader-anim' : ''
                    }`}
                    style={{ fontSize: 'clamp(2.55rem, 7vw, 4.75rem)' }}
                  >
                    JUMP
                  </span>
                </div>
              </div>
            </div>

            {/* Row 2: Handwritten "into" badge nestled naturally between main words */}
            <div className="preloader-pop-into preloader-anim my-2 sm:my-3 md:ml-14">
              <div className={isLooping ? 'preloader-loop-hop preloader-anim' : ''}>
                <span className="inline-block -rotate-3 bg-[#FFE14D] text-black border-[3px] sm:border-[4px] border-black shadow-[4px_4px_0px_#000] px-5 py-0.5 sm:px-6 sm:py-1 rounded-full font-handwritten font-bold italic text-2xl sm:text-3xl md:text-4xl leading-none">
                  into
                </span>
              </div>
            </div>

            {/* Row 3: ARCADEHUB with GPU hard-shadow shift */}
            <div className="preloader-pop-arcade preloader-anim relative inline-block mt-1">
              <div className="relative inline-block">
                {/* GPU-accelerated hard shadow plate behind ARCADEHUB */}
                <div
                  aria-hidden="true"
                  className={`absolute inset-0 bg-black ${
                    isLooping ? 'preloader-loop-arcade-shadow preloader-anim' : 'translate-x-[6px] translate-y-[6px]'
                  }`}
                />
                <div
                  className={`relative bg-[#FFE14D] border-[3.5px] sm:border-[4px] border-black px-4 py-2 sm:px-6 sm:py-3 ${
                    isLooping ? 'preloader-loop-arcade-pulse preloader-anim' : ''
                  }`}
                >
                  <span
                    className="block font-display uppercase tracking-tight text-[#FFFFFF] preloader-text-stroke leading-none"
                    style={{
                      fontSize: 'clamp(2rem, 6.2vw, 4.1rem)',
                      textShadow: '3px 3px 0px #000000',
                    }}
                  >
                    ARCADEHUB
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Skip control for instant navigation */}
        <button
          type="button"
          onClick={handleSkip}
          className="absolute bottom-6 right-6 z-20 bg-white text-black border-[3px] border-black shadow-[3px_3px_0px_#000] px-3.5 py-1.5 font-mono text-xs font-bold hover:-translate-x-0.5 hover:-translate-y-0.5 transition-transform cursor-pointer"
        >
          Skip Intro
        </button>

        {/* Wavy / Zigzag Liquid Wipe Edge attached below the curtain */}
        <svg
          viewBox="0 0 1440 160"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="absolute left-0 right-0 top-[99.5%] w-full h-24 sm:h-32 pointer-events-none"
        >
          <path
            d="M0,0 L1440,0 L1440,60 Q1350,150 1260,65 L1170,145 L1080,55 Q990,150 900,60 L810,145 L720,55 Q630,150 540,65 L450,145 L360,55 Q270,150 180,65 L90,145 L0,60 Z"
            fill="#7C3AED"
            stroke="#000000"
            strokeWidth="6"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
};
