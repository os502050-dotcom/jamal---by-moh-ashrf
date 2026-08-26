import type { PropsWithChildren } from 'react';
import { DirectionProvider } from '../foundations/direction';
import { ThemeProvider } from '../theme/ThemeProvider';
import type { Density, Direction } from '../tokens';

export interface JdlProviderProps extends PropsWithChildren {
  readonly direction?:Direction;
  readonly density?:Density;
}

export function JdlProvider({children,direction='rtl',density='comfortable'}:JdlProviderProps) {
  return <ThemeProvider density={density}><DirectionProvider direction={direction}>{children}</DirectionProvider></ThemeProvider>;
}
