import { type PropsWithChildren, useMemo } from 'react';
import type { Density } from '../tokens';
import { ThemeContext } from './ThemeContext';
import '../styles/design-system.css';

export interface ThemeProviderProps extends PropsWithChildren {
  readonly density?: Density;
}

export function ThemeProvider({children,density='comfortable'}:ThemeProviderProps) {
  const value = useMemo(() => ({theme:'light' as const,density}), [density]);
  return <ThemeContext.Provider value={value}><div className="jdl-theme" data-theme="light" data-density={density}>{children}</div></ThemeContext.Provider>;
}
