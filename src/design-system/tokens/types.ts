export type TokenGroup<T extends Record<string, unknown>> = Readonly<T>;

export type ThemeName = 'light';
export type Direction = 'rtl' | 'ltr';
export type Density = 'comfortable' | 'compact';

export type SemanticStatus =
  | 'neutral'
  | 'info'
  | 'inProgress'
  | 'pending'
  | 'success'
  | 'warning'
  | 'danger'
  | 'archived'
  | 'disabled';

export interface StatusToken {
  readonly background: string;
  readonly foreground: string;
  readonly border: string;
  readonly icon: string;
}
