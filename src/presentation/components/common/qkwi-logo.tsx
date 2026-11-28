import { useMemo } from 'react';
import Svg, { G, Path } from 'react-native-svg';
import { es } from '@/shared/i18n/es';
import { resolveThemeColors, useAppColorScheme } from '@/theme';
import { WORDMARK } from './qkwi-logo.paths';

export type QkwiLogoVariant = 'symbol' | 'horizontal' | 'stacked';

export interface QkwiLogoProps {
  variant?: QkwiLogoVariant;
  /** Rendered height in dp; the width follows the variant's proportions. */
  height?: number;
  testID?: string;
}

/** Visible box of the symbol inside its 100 × 100 drawing (same geometry as assets/branding). */
const SYMBOL = { x: 10, y: 13.4, w: 80.6, h: 76.6 };
const SYMBOL_CX = SYMBOL.x + SYMBOL.w / 2;
const SYMBOL_CY = SYMBOL.y + SYMBOL.h / 2;
const CAP = WORDMARK.capHeight / 100;

interface Layout {
  width: number;
  height: number;
  symbolCenter: { x: number; y: number };
  /** Wordmark font size, left edge and baseline (absent for the bare symbol). */
  word?: { size: number; x: number; baseline: number };
}

const wordWidth = (size: number) =>
  ((WORDMARK.qkwi.width + WORDMARK.space + WORDMARK.ventas.width) * size) / 100;

function buildLayout(variant: QkwiLogoVariant): Layout {
  if (variant === 'symbol') {
    return {
      width: SYMBOL.w,
      height: SYMBOL.h,
      symbolCenter: { x: SYMBOL.w / 2, y: SYMBOL.h / 2 },
    };
  }
  if (variant === 'horizontal') {
    // Capitals at 46% of the symbol height, vertically centred on it.
    const size = (SYMBOL.h * 0.46) / CAP;
    const x = SYMBOL.w + SYMBOL.h * 0.2;
    return {
      width: x + wordWidth(size),
      height: SYMBOL.h,
      symbolCenter: { x: SYMBOL.w / 2, y: SYMBOL.h / 2 },
      word: { size, x, baseline: SYMBOL.h / 2 + (size * CAP) / 2 },
    };
  }
  // Stacked: wordmark centred under the symbol.
  const size = (SYMBOL.h * 0.34) / CAP;
  const width = Math.max(wordWidth(size), SYMBOL.w);
  const baseline = SYMBOL.h * 1.24 + size * CAP;
  return {
    width,
    height: baseline + size * 0.06,
    symbolCenter: { x: width / 2, y: SYMBOL.h / 2 },
    word: { size, x: (width - wordWidth(size)) / 2, baseline },
  };
}

const LAYOUTS: Record<QkwiLogoVariant, Layout> = {
  symbol: buildLayout('symbol'),
  horizontal: buildLayout('horizontal'),
  stacked: buildLayout('stacked'),
};

/**
 * The Qkwi Ventas logo: the "Crecimiento" symbol (a Q whose tail is a rising sales line) with
 * or without the wordmark. It takes the app's own palette, not the company brand color, so the
 * product mark keeps its red whatever company is signed in; it follows light and dark mode.
 */
export function QkwiLogo({ variant = 'horizontal', height = 40, testID }: QkwiLogoProps) {
  const scheme = useAppColorScheme();
  const colors = useMemo(() => resolveThemeColors(scheme), [scheme]);
  const layout = LAYOUTS[variant];
  const { symbolCenter: c, word } = layout;
  const accent = colors.primary;

  return (
    <Svg
      testID={testID}
      width={(height * layout.width) / layout.height}
      height={height}
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      accessible
      accessibilityRole="image"
      accessibilityLabel={es.common.appName}
    >
      <G transform={`translate(${c.x - SYMBOL_CX} ${c.y - SYMBOL_CY})`}>
        <Path
          d="M74.98 46.24 A30 30 0 1 1 53.76 25.02"
          fill="none"
          stroke={accent}
          strokeWidth={12}
          strokeLinecap="round"
        />
        <Path
          d="M30 64 L43 52 L54 61 L77 31"
          fill="none"
          stroke={accent}
          strokeWidth={9}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M89 15 L86.6 34.4 L71.6 22.8 Z"
          fill={accent}
          stroke={accent}
          strokeWidth={3}
          strokeLinejoin="round"
        />
      </G>
      {word ? (
        <>
          <Path
            transform={`translate(${word.x} ${word.baseline}) scale(${word.size / 100})`}
            d={WORDMARK.qkwi.d}
            fill={colors.foreground}
          />
          <Path
            transform={`translate(${word.x + ((WORDMARK.qkwi.width + WORDMARK.space) * word.size) / 100} ${word.baseline}) scale(${word.size / 100})`}
            d={WORDMARK.ventas.d}
            fill={accent}
          />
        </>
      ) : null}
    </Svg>
  );
}
