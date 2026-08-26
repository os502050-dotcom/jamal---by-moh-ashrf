# JDL Color System

## Model

JDL separates **palette tokens** from **semantic tokens**. Components consume semantic roles such as `color.action.primary` or `color.text.danger`; they never consume a raw palette value. Values below are the light-scheme foundation in sRGB hex. A dark scheme must be derived and contrast-tested as a separate governed theme, not produced by inversion.

## Core palettes

| Step | Primary teal | Secondary gold | Neutral |
| --- | --- | --- | --- |
| 50 | `#EFFCF9` | `#FFFAEB` | `#F8FAFC` |
| 100 | `#CFF7EF` | `#FEF0C7` | `#F1F5F9` |
| 200 | `#9BE8D9` | `#FEDF89` | `#E2E8F0` |
| 300 | `#63D2C1` | `#FEC84B` | `#CBD5E1` |
| 400 | `#36B3A3` | `#FDB022` | `#94A3B8` |
| 500 | `#168A7B` | `#F79009` | `#64748B` |
| 600 | `#0E6F64` | `#DC6803` | `#475569` |
| 700 | `#105950` | `#B54708` | `#334155` |
| 800 | `#124740` | `#93370D` | `#1E293B` |
| 900 | `#123B36` | `#792E0D` | `#0F172A` |
| 950 | `#082A27` | `#4E1D09` | `#020617` |

## Feedback palettes

| Role | 50 | 100 | 500 | 600 | 700 | 900 |
| --- | --- | --- | --- | --- | --- | --- |
| Success | `#ECFDF3` | `#D1FADF` | `#12B76A` | `#039855` | `#027A48` | `#054F31` |
| Warning | `#FFFAEB` | `#FEF0C7` | `#F79009` | `#DC6803` | `#B54708` | `#7A2E0E` |
| Danger | `#FEF3F2` | `#FEE4E2` | `#F04438` | `#D92D20` | `#B42318` | `#7A271A` |
| Info | `#EFF8FF` | `#D1E9FF` | `#2E90FA` | `#1570EF` | `#175CD3` | `#194185` |

## Semantic roles

| Token | Value | Usage |
| --- | --- | --- |
| `color.bg.canvas` | neutral-50 | application background |
| `color.bg.subtle` | neutral-100 | grouped regions and table bands |
| `color.surface.default` | `#FFFFFF` | primary work surface |
| `color.surface.raised` | `#FFFFFF` | menus, cards, overlays with elevation |
| `color.surface.inverse` | neutral-900 | inverse messages/tooltips |
| `color.text.primary` | neutral-900 | main content |
| `color.text.secondary` | neutral-600 | supporting content |
| `color.text.muted` | neutral-500 | metadata; never essential meaning alone |
| `color.text.inverse` | `#FFFFFF` | inverse surfaces |
| `color.border.default` | neutral-300 | controls and divisions |
| `color.border.subtle` | neutral-200 | low-emphasis separation |
| `color.action.primary` | primary-700 | primary button/link background |
| `color.action.primaryHover` | primary-800 | hover |
| `color.action.primaryPressed` | primary-900 | pressed |
| `color.focus.ring` | info-600 | 2px ring plus 2px offset |
| `color.selection.bg` | primary-100 | selected row/text region |
| `color.overlay.scrim` | neutral-950 at 56% | modal/drawer scrim |

Text and icon pairs use 700/900 steps on 50/100 backgrounds. White text is permitted on tested 600–900 fills only. Disabled states use neutral styling plus disabled semantics; opacity alone must not obscure text.

## Status semantics

| Meaning | Treatment | Required secondary cue |
| --- | --- | --- |
| Draft / neutral | neutral | text label |
| In progress / informational | info | icon or progress wording |
| Completed / approved / paid | success | check icon and label |
| Attention / pending review | warning | clock/attention icon and label |
| Rejected / failed / overdue | danger | error icon and label |
| Archived / disabled | neutral-600 | archive/disabled icon and label |

Business states must map to these semantic meanings rather than define arbitrary colors.

## Domain accents

Domain accents support wayfinding and charts only; they do not override status colors.

| Domain | Accent | Light tint |
| --- | --- | --- |
| Aid Requests | `#0E7490` | `#ECFEFF` |
| Documents | `#4F46E5` | `#EEF2FF` |
| Board | `#6D28D9` | `#F5F3FF` |
| Meetings | `#7C3AED` | `#F5F3FF` |
| Notifications | `#0369A1` | `#F0F9FF` |
| Financial incoming | `#027A48` | `#ECFDF3` |
| Financial outgoing | `#B42318` | `#FEF3F2` |
| Financial committed | `#B54708` | `#FFFAEB` |
| Financial available | `#175CD3` | `#EFF8FF` |

## Charts

Categorical series use, in order: `#0E6F64`, `#175CD3`, `#6D28D9`, `#B54708`, `#0E7490`, `#C11574`, `#475467`, `#027A48`. Sequential data uses one hue from 100 through 800. Diverging data uses danger → neutral → success only when negative/positive meaning is real. Every chart supplies labels/tooltips and a tabular alternative; patterns, markers, or line styles distinguish series without color.

## Contrast and usage rules

- Normal text: at least 4.5:1; large text: at least 3:1; UI boundaries and meaningful graphics: at least 3:1.
- Focus indication must contrast at least 3:1 against adjacent colors.
- Never place semantic text on an untested tint/fill pair.
- Never use secondary gold for warning without the warning label/icon context.
- Selected, hovered, focused, pressed, disabled, and invalid are distinct states.
- Module accent is limited to navigation marker, icon accent, and data series; primary actions remain institutional teal.
- Sensitive classifications use explicit labels and access treatment, not a secret color code.
