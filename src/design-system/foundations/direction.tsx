import { createContext, type PropsWithChildren, useContext, useMemo } from 'react';
import type { Direction } from '../tokens';

const DirectionContext = createContext<Direction>('rtl');

export interface DirectionProviderProps extends PropsWithChildren {
  readonly direction?: Direction;
}

export function DirectionProvider({children,direction='rtl'}:DirectionProviderProps) {
  const value = useMemo(() => direction, [direction]);
  return <DirectionContext.Provider value={value}><div className="jdl-direction" dir={direction}>{children}</div></DirectionContext.Provider>;
}

export function useDirection(): Direction {
  return useContext(DirectionContext);
}

export function directionClass(direction: Direction): string {
  return `jdl-direction--${direction}`;
}
