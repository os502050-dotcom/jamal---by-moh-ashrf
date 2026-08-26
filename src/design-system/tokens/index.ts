import { chartTokens, palette, semanticColors, statusTokens } from './colors';
import { borderTokens, breakpointTokens, motionTokens, opacityTokens, radiusTokens, shadowTokens, sizeTokens, spacingTokens, typographyTokens, zIndexTokens } from './scales';

export const jdlTokens = {
  palette,
  color:semanticColors,
  typography:typographyTokens,
  spacing:spacingTokens,
  radius:radiusTokens,
  shadow:shadowTokens,
  border:borderTokens,
  motion:motionTokens,
  opacity:opacityTokens,
  breakpoint:breakpointTokens,
  zIndex:zIndexTokens,
  size:sizeTokens,
  status:statusTokens,
  chart:chartTokens,
} as const;

export type JdlTokens = typeof jdlTokens;
export * from './colors';
export * from './scales';
export * from './types';
