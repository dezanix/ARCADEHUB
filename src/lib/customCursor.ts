export type CursorThemeId = 'gold' | 'electric' | 'system';

const STORAGE_KEY = 'arcadehub_cursor_theme';

interface CursorPalette {
  arrow: string;
  hand: string;
  ibeam: string;
  move: string;
  hourglass: string;
  crosshair: string;
}

const PALETTES: Record<Exclude<CursorThemeId, 'system'>, CursorPalette> = {
  gold: {
    arrow: '#FFE14D',
    hand: '#FF9F43',
    ibeam: '#FFE14D',
    move: '#34D399',
    hourglass: '#FF70A6',
    crosshair: '#6685FF',
  },
  electric: {
    arrow: '#38BDF8',
    hand: '#22C55E',
    ibeam: '#38BDF8',
    move: '#FF70A6',
    hourglass: '#FF9F43',
    crosshair: '#FFE14D',
  },
};

function toCssUrl(svg: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}")`;
}

function makeArrowSvg(fill: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">
    <path d="M5 4L21 13.5L13.6 15.6L10.2 22.8L5 4Z" fill="#171717" stroke="#171717" stroke-width="2" stroke-linejoin="round" transform="translate(2,2)"/>
    <path d="M5 4L21 13.5L13.6 15.6L10.2 22.8L5 4Z" fill="${fill}" stroke="#171717" stroke-width="2.1" stroke-linejoin="round"/>
  </svg>`;
}

function makeHandSvg(fill: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">
    <path d="M9 4.5C9 3.4 9.9 2.5 11 2.5C12.1 2.5 13 3.4 13 4.5V11H15.2C16.1 11 16.8 11.7 16.8 12.6V12.5C17.8 12.5 18.6 13.2 18.6 14.1V14.3C19.6 14.3 20.5 15.1 20.5 16.1V19.6C20.5 22.5 18.2 24.5 15.2 24.5H11.2C8.9 24.5 7.4 23.2 6.3 21.1L4.2 17C3.7 16 4.1 14.8 5 14.3C5.9 13.8 7 14.2 7.5 15.1L9 17.5V4.5Z" fill="#171717" stroke="#171717" stroke-width="2" stroke-linejoin="round" transform="translate(2,2)"/>
    <path d="M9 4.5C9 3.4 9.9 2.5 11 2.5C12.1 2.5 13 3.4 13 4.5V11H15.2C16.1 11 16.8 11.7 16.8 12.6V12.5C17.8 12.5 18.6 13.2 18.6 14.1V14.3C19.6 14.3 20.5 15.1 20.5 16.1V19.6C20.5 22.5 18.2 24.5 15.2 24.5H11.2C8.9 24.5 7.4 23.2 6.3 21.1L4.2 17C3.7 16 4.1 14.8 5 14.3C5.9 13.8 7 14.2 7.5 15.1L9 17.5V4.5Z" fill="${fill}" stroke="#171717" stroke-width="2" stroke-linejoin="round"/>
  </svg>`;
}

function makeIBeamSvg(fill: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">
    <path d="M9 4H19V7.5H15.8V20.5H19V24H9V20.5H12.2V7.5H9V4Z" fill="#171717" stroke="#171717" stroke-width="2" stroke-linejoin="round" transform="translate(2,2)"/>
    <path d="M9 4H19V7.5H15.8V20.5H19V24H9V20.5H12.2V7.5H9V4Z" fill="${fill}" stroke="#171717" stroke-width="2" stroke-linejoin="round"/>
  </svg>`;
}

function makeStopSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">
    <polygon points="9.5,3 18.5,3 24,8.5 24,17.5 18.5,23 9.5,23 4,17.5 4,8.5" fill="#171717" stroke="#171717" stroke-width="2" stroke-linejoin="round" transform="translate(2,2)"/>
    <polygon points="9.5,3 18.5,3 24,8.5 24,17.5 18.5,23 9.5,23 4,17.5 4,8.5" fill="#FF4769" stroke="#171717" stroke-width="2" stroke-linejoin="round"/>
    <text x="14" y="15.2" text-anchor="middle" font-family="Arial Black, Impact, sans-serif" font-size="6.4" font-weight="900" fill="#FFFFFF" letter-spacing="0.2">STOP</text>
  </svg>`;
}

function makeMoveSvg(fill: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">
    <path d="M14 2L18 6.5H15.6V11.4H20.5V9L25 13L20.5 17V14.6H15.6V19.5H18L14 24L10 19.5H12.4V14.6H7.5V17L3 13L7.5 9V11.4H12.4V6.5H10L14 2Z" fill="#171717" stroke="#171717" stroke-width="1.8" stroke-linejoin="round" transform="translate(2,2)"/>
    <path d="M14 2L18 6.5H15.6V11.4H20.5V9L25 13L20.5 17V14.6H15.6V19.5H18L14 24L10 19.5H12.4V14.6H7.5V17L3 13L7.5 9V11.4H12.4V6.5H10L14 2Z" fill="${fill}" stroke="#171717" stroke-width="1.8" stroke-linejoin="round"/>
  </svg>`;
}

function makeHourglassSvg(fill: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">
    <path d="M7 4H21V7.5L16.2 13L21 18.5V22H7V18.5L11.8 13L7 7.5V4Z" fill="#171717" stroke="#171717" stroke-width="2" stroke-linejoin="round" transform="translate(2,2)"/>
    <path d="M7 4H21V7.5L16.2 13L21 18.5V22H7V18.5L11.8 13L7 7.5V4Z" fill="${fill}" stroke="#171717" stroke-width="2" stroke-linejoin="round"/>
    <path d="M9.5 6.5H18.5L14 11.2L9.5 6.5Z" fill="#FFE14D"/>
  </svg>`;
}

function makeCrosshairSvg(fill: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">
    <circle cx="14" cy="14" r="7.5" fill="none" stroke="#171717" stroke-width="3.2" transform="translate(1.5,1.5)"/>
    <circle cx="14" cy="14" r="7.5" fill="none" stroke="${fill}" stroke-width="2.4"/>
    <circle cx="14" cy="14" r="8.8" fill="none" stroke="#171717" stroke-width="1.4"/>
    <path d="M14 3V8.5M14 19.5V25M3 14H8.5M19.5 14H25" stroke="#171717" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M14 3V8.5M14 19.5V25M3 14H8.5M19.5 14H25" stroke="${fill}" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="14" cy="14" r="2.2" fill="#FFE14D" stroke="#171717" stroke-width="1.2"/>
  </svg>`;
}

export function getSavedCursorTheme(): CursorThemeId {
  if (typeof window === 'undefined') return 'gold';
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'gold' || stored === 'electric' || stored === 'system') return stored;
  } catch {
    // ignore storage access errors
  }
  return 'gold';
}

export function getCursorPreviewSvgs(theme: Exclude<CursorThemeId, 'system'>) {
  const p = PALETTES[theme];
  return {
    arrow: makeArrowSvg(p.arrow),
    hand: makeHandSvg(p.hand),
    ibeam: makeIBeamSvg(p.ibeam),
    stop: makeStopSvg(),
    move: makeMoveSvg(p.move),
    hourglass: makeHourglassSvg(p.hourglass),
    crosshair: makeCrosshairSvg(p.crosshair),
  };
}

export function applyCursorTheme(theme: CursorThemeId): void {
  if (typeof document === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // ignore storage access errors
  }
  document.documentElement.dataset.cursor = theme;

  const styleId = 'arcadehub-custom-cursor-style';
  let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;

  if (theme === 'system') {
    if (styleEl) styleEl.textContent = '';
    return;
  }

  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = styleId;
    document.head.appendChild(styleEl);
  }

  const p = PALETTES[theme];
  const arrowUrl = toCssUrl(makeArrowSvg(p.arrow));
  const handUrl = toCssUrl(makeHandSvg(p.hand));
  const ibeamUrl = toCssUrl(makeIBeamSvg(p.ibeam));
  const stopUrl = toCssUrl(makeStopSvg());
  const moveUrl = toCssUrl(makeMoveSvg(p.move));
  const waitUrl = toCssUrl(makeHourglassSvg(p.hourglass));
  const crosshairUrl = toCssUrl(makeCrosshairSvg(p.crosshair));

  styleEl.textContent = `
    @media (pointer: fine) {
      html[data-cursor="${theme}"],
      html[data-cursor="${theme}"] body {
        cursor: ${arrowUrl} 4 3, auto;
      }

      html[data-cursor="${theme}"] a,
      html[data-cursor="${theme}"] button:not(:disabled),
      html[data-cursor="${theme}"] summary,
      html[data-cursor="${theme}"] select:not(:disabled),
      html[data-cursor="${theme}"] label[for],
      html[data-cursor="${theme}"] input[type="checkbox"]:not(:disabled),
      html[data-cursor="${theme}"] input[type="radio"]:not(:disabled),
      html[data-cursor="${theme}"] input[type="range"]:not(:disabled),
      html[data-cursor="${theme}"] [role="button"]:not([aria-disabled="true"]),
      html[data-cursor="${theme}"] .cursor-pointer,
      html[data-cursor="${theme}"] .nb-btn:not(:disabled),
      html[data-cursor="${theme}"] .nb-card-hover {
        cursor: ${handUrl} 10 3, pointer;
      }

      html[data-cursor="${theme}"] input[type="text"],
      html[data-cursor="${theme}"] input[type="email"],
      html[data-cursor="${theme}"] input[type="password"],
      html[data-cursor="${theme}"] input[type="search"],
      html[data-cursor="${theme}"] input[type="url"],
      html[data-cursor="${theme}"] input[type="number"],
      html[data-cursor="${theme}"] input:not([type]),
      html[data-cursor="${theme}"] textarea,
      html[data-cursor="${theme}"] [contenteditable="true"],
      html[data-cursor="${theme}"] .cursor-text {
        cursor: ${ibeamUrl} 14 14, text;
      }

      html[data-cursor="${theme}"] button:disabled,
      html[data-cursor="${theme}"] input:disabled,
      html[data-cursor="${theme}"] select:disabled,
      html[data-cursor="${theme}"] textarea:disabled,
      html[data-cursor="${theme}"] [aria-disabled="true"],
      html[data-cursor="${theme}"] .nb-btn:disabled,
      html[data-cursor="${theme}"] .cursor-not-allowed {
        cursor: ${stopUrl} 14 14, not-allowed !important;
      }

      html[data-cursor="${theme}"] .cursor-move,
      html[data-cursor="${theme}"] .cursor-grab,
      html[data-cursor="${theme}"] .cursor-grabbing,
      html[data-cursor="${theme}"] [draggable="true"] {
        cursor: ${moveUrl} 14 14, move;
      }

      html[data-cursor="${theme}"] .cursor-wait,
      html[data-cursor="${theme}"] [aria-busy="true"] {
        cursor: ${waitUrl} 14 14, wait;
      }

      html[data-cursor="${theme}"] canvas,
      html[data-cursor="${theme}"] .cursor-crosshair {
        cursor: ${crosshairUrl} 14 14, crosshair;
      }
    }
  `;
}
