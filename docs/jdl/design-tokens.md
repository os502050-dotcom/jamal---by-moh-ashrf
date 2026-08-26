# JDL Design Tokens

## Token architecture

JDL uses three layers:

1. **Reference tokens** contain raw values, such as `ref.color.teal.700`.
2. **Semantic tokens** contain purpose, such as `sys.color.action.primary`.
3. **Component tokens** may alias semantic tokens, such as `component.button.primary.bg.default`; they are defined only during component implementation.

Screens and feature modules may consume semantic or approved component tokens only. Names are lowercase dot notation, direction-neutral, and independent of Firebase, API DTOs, or module code. Token values are a contract; this document is not a CSS/Tailwind implementation.

## Color tokens

Reference palettes are defined in [color-system.md](./color-system.md). Required semantic groups:

- `sys.color.bg.{canvas,subtle,inverse}`
- `sys.color.surface.{default,subtle,raised,sunken,inverse,disabled}`
- `sys.color.text.{primary,secondary,muted,inverse,disabled,link,success,warning,danger,info}`
- `sys.color.icon.{default,muted,inverse,disabled,success,warning,danger,info}`
- `sys.color.border.{default,subtle,strong,interactive,disabled,success,warning,danger}`
- `sys.color.action.{primary,primaryHover,primaryPressed,secondary,secondaryHover,danger,dangerHover,disabled}`
- `sys.color.focus.{ring,offset}`
- `sys.color.selection.{bg,border,text}`
- `sys.color.overlay.{scrim}`
- `sys.color.domain.{aidRequest,document,board,meeting,notification}`
- `sys.color.financial.{incoming,outgoing,committed,available}`

## Typography tokens

- Families: `sys.font.family.{arabic,latin,ceremonial,mono}`
- Sizes: `sys.font.size.{12,14,16,17,18,20,22,24,28,30,32,36,48}`
- Weights: `sys.font.weight.{regular:400,medium:500,semibold:600,bold:700}`
- Line heights: `sys.font.lineHeight.{tight:1.2,heading:1.35,control:1.4,normal:1.6,reading:1.75}`
- Roles: `sys.type.{displayLg,displaySm,heading1,heading2,heading3,title,subtitle,bodyLg,bodyMd,bodySm,label,caption,button,table,kpi,financial,code}`
- Numeric: `sys.font.numeric.{proportional,tabular}`

Role composition and responsive values follow [typography.md](./typography.md).

## Spacing and sizing tokens

- `sys.space.{0,0_5,1,2,3,4,5,6,8,10,12,16,20,24}` = 0, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96px.
- `sys.size.control.{sm:36,md:44,lg:52}`
- `sys.size.target.min` = 44px
- `sys.size.icon.{xs:12,sm:16,md:20,lg:24,xl:32}`
- `sys.container.{reading:720,form:880,content:1200,dashboard:1440,fluid:100%}`

## Radius tokens

`sys.radius.{none:0,sm:4px,md:8px,lg:12px,xl:16px,pill:999px,circle:50%}`.

## Elevation tokens

- `sys.elevation.0`: none
- `sys.elevation.1`: `0 1px 2px rgb(15 23 42 / 0.08)`
- `sys.elevation.2`: `0 4px 12px rgb(15 23 42 / 0.12)`
- `sys.elevation.3`: `0 12px 28px rgb(15 23 42 / 0.16)`
- `sys.elevation.4`: `0 20px 48px rgb(15 23 42 / 0.22)`

## Motion tokens

- Duration: `sys.motion.duration.{instant:0ms,fast:100ms,standard:180ms,emphasized:260ms,slow:400ms}`
- Easing: `sys.motion.easing.{standard:cubic-bezier(.2,0,0,1),enter:cubic-bezier(0,0,0,1),exit:cubic-bezier(.3,0,1,1),linear:linear}`
- Reduced motion aliases every nonessential transform to instant/short opacity behavior.

## Border tokens

- Width: `sys.border.width.{none:0,hairline:1px,strong:2px}`
- Style: `sys.border.style.{solid,dashed}`
- Focus: `sys.border.focus.width:2px`, `sys.border.focus.offset:2px`
- Separators use subtle semantic border; interactive boundaries use default/strong based on state.

## Opacity tokens

`sys.opacity.{invisible:0,subtle:0.08,muted:0.48,disabled:0.56,overlay:0.56,visible:1}`. Opacity may not be the only disabled or semantic cue and must not reduce required contrast.

## Breakpoint tokens

`sys.breakpoint.{xs:0,sm:480px,md:768px,lg:1024px,xl:1440px,2xl:1920px}`. Components respond first to available container space when container queries become an implementation option; global breakpoints govern shell/template behavior.

## Z-index tokens

| Token | Value | Layer |
| --- | --- | --- |
| `sys.z.base` | 0 | normal content |
| `sys.z.sticky` | 100 | sticky header/table region |
| `sys.z.navigation` | 200 | sidebar/header |
| `sys.z.dropdown` | 400 | menu/select |
| `sys.z.popover` | 500 | popover/tooltip |
| `sys.z.scrim` | 700 | overlay scrim |
| `sys.z.modal` | 800 | dialog/drawer |
| `sys.z.toast` | 900 | transient feedback |
| `sys.z.critical` | 1000 | exceptional system interruption |

No component invents z-index values. Nested stacking contexts must remain within their layer.

## Chart tokens

- Categorical: `sys.chart.series.{1..8}` = teal-600, info-700, violet-700, warning-700, cyan-700, pink-700, neutral-600, success-700.
- Sequential: `sys.chart.sequential.{1..6}` from chosen hue 100→800.
- Diverging: `sys.chart.negative`, `sys.chart.neutral`, `sys.chart.positive`.
- Structure: `sys.chart.axis`, `sys.chart.grid`, `sys.chart.label`, `sys.chart.tooltipBg`, `sys.chart.selection`.
- Series also declare marker/pattern/line style for non-color access.

## Status tokens

Each status role bundles background, text, border, icon, and accessible label:

- `sys.status.neutral`
- `sys.status.info`
- `sys.status.inProgress`
- `sys.status.pending`
- `sys.status.success`
- `sys.status.warning`
- `sys.status.danger`
- `sys.status.archived`
- `sys.status.disabled`

Business states map to this closed semantic set through module adapters. The component receives both semantic role and localized label.

## Governance rules

Token additions require evidence of a reusable semantic need, contrast verification, RTL/responsive impact, migration note, and design-system review. Raw-value aliases, duplicate meanings, module-specific spacing, and color names in component APIs are rejected. Breaking token changes follow [design-governance.md](./design-governance.md).
