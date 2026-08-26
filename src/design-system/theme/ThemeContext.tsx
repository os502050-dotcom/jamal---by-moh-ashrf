import { createContext, useContext } from 'react';
import type { Density, ThemeName } from '../tokens';

export interface ThemeContextValue {
  readonly theme: ThemeName;
  readonly density: Density;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useJdlTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useJdlTheme must be used inside ThemeProvider');
  return context;
}
