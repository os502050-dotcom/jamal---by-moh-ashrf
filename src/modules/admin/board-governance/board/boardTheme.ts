export const BOARD_THEME_STYLES = {
  emerald: {
    accentText: 'text-emerald-600',
    accentBg: 'bg-emerald-600',
    button: 'bg-emerald-600 hover:bg-emerald-700',
    inputFocus: 'focus:ring-emerald-500',
    icon: 'text-emerald-500'
  },
  professional: {
    accentText: 'text-blue-600',
    accentBg: 'bg-blue-600',
    button: 'bg-blue-600 hover:bg-blue-700',
    inputFocus: 'focus:ring-blue-500',
    icon: 'text-blue-500'
  },
  warm: {
    accentText: 'text-amber-600',
    accentBg: 'bg-amber-600',
    button: 'bg-amber-600 hover:bg-amber-700',
    inputFocus: 'focus:ring-amber-500',
    icon: 'text-amber-600'
  }
} as const;

export type BoardThemeKey = keyof typeof BOARD_THEME_STYLES;

export function resolveBoardTheme(theme?: string) {
  return BOARD_THEME_STYLES[(theme as BoardThemeKey) || 'emerald'] || BOARD_THEME_STYLES.emerald;
}
