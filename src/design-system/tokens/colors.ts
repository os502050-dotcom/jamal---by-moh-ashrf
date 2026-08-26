import type { StatusToken } from './types';

export const palette = {
  primary: {50:'#EFFCF9',100:'#CFF7EF',200:'#9BE8D9',300:'#63D2C1',400:'#36B3A3',500:'#168A7B',600:'#0E6F64',700:'#105950',800:'#124740',900:'#123B36',950:'#082A27'},
  secondary: {50:'#FFFAEB',100:'#FEF0C7',200:'#FEDF89',300:'#FEC84B',400:'#FDB022',500:'#F79009',600:'#DC6803',700:'#B54708',800:'#93370D',900:'#792E0D',950:'#4E1D09'},
  neutral: {0:'#FFFFFF',50:'#F8FAFC',100:'#F1F5F9',200:'#E2E8F0',300:'#CBD5E1',400:'#94A3B8',500:'#64748B',600:'#475569',700:'#334155',800:'#1E293B',900:'#0F172A',950:'#020617'},
  success: {50:'#ECFDF3',100:'#D1FADF',500:'#12B76A',600:'#039855',700:'#027A48',900:'#054F31'},
  warning: {50:'#FFFAEB',100:'#FEF0C7',500:'#F79009',600:'#DC6803',700:'#B54708',900:'#7A2E0E'},
  danger: {50:'#FEF3F2',100:'#FEE4E2',500:'#F04438',600:'#D92D20',700:'#B42318',900:'#7A271A'},
  info: {50:'#EFF8FF',100:'#D1E9FF',500:'#2E90FA',600:'#1570EF',700:'#175CD3',900:'#194185'},
} as const;

export const semanticColors = {
  background: {canvas:palette.neutral[50],subtle:palette.neutral[100],inverse:palette.neutral[900]},
  surface: {default:palette.neutral[0],subtle:palette.neutral[50],raised:palette.neutral[0],sunken:palette.neutral[100],inverse:palette.neutral[900],disabled:palette.neutral[100]},
  text: {primary:palette.neutral[900],secondary:palette.neutral[600],muted:palette.neutral[500],inverse:palette.neutral[0],disabled:palette.neutral[500],link:palette.primary[700],success:palette.success[700],warning:palette.warning[900],danger:palette.danger[700],info:palette.info[700]},
  icon: {default:palette.neutral[700],muted:palette.neutral[500],inverse:palette.neutral[0],disabled:palette.neutral[400],success:palette.success[700],warning:palette.warning[700],danger:palette.danger[700],info:palette.info[700]},
  border: {default:palette.neutral[300],subtle:palette.neutral[200],strong:palette.neutral[500],interactive:palette.primary[700],disabled:palette.neutral[300],success:palette.success[600],warning:palette.warning[600],danger:palette.danger[600]},
  action: {primary:palette.primary[700],primaryHover:palette.primary[800],primaryPressed:palette.primary[900],secondary:palette.neutral[0],secondaryHover:palette.neutral[100],danger:palette.danger[600],dangerHover:palette.danger[700],disabled:palette.neutral[200]},
  focus: {ring:palette.info[600],offset:palette.neutral[0]},
  selection: {background:palette.primary[100],border:palette.primary[600],text:palette.primary[900]},
  overlay: {scrim:'rgb(2 6 23 / 56%)'},
  domain: {aidRequest:'#0E7490',document:'#4F46E5',board:'#6D28D9',meeting:'#7C3AED',notification:'#0369A1'},
  financial: {incoming:'#027A48',outgoing:'#B42318',committed:'#B54708',available:'#175CD3'},
} as const;

export const statusTokens = {
  neutral:{background:palette.neutral[100],foreground:palette.neutral[700],border:palette.neutral[300],icon:palette.neutral[600]},
  info:{background:palette.info[50],foreground:palette.info[900],border:palette.info[500],icon:palette.info[700]},
  inProgress:{background:palette.info[50],foreground:palette.info[900],border:palette.info[500],icon:palette.info[700]},
  pending:{background:palette.warning[50],foreground:palette.warning[900],border:palette.warning[500],icon:palette.warning[700]},
  success:{background:palette.success[50],foreground:palette.success[900],border:palette.success[500],icon:palette.success[700]},
  warning:{background:palette.warning[50],foreground:palette.warning[900],border:palette.warning[500],icon:palette.warning[700]},
  danger:{background:palette.danger[50],foreground:palette.danger[900],border:palette.danger[500],icon:palette.danger[700]},
  archived:{background:palette.neutral[100],foreground:palette.neutral[700],border:palette.neutral[400],icon:palette.neutral[600]},
  disabled:{background:palette.neutral[100],foreground:palette.neutral[500],border:palette.neutral[300],icon:palette.neutral[400]},
} as const satisfies Record<string, StatusToken>;

export const chartTokens = {
  series:['#0E6F64','#175CD3','#6D28D9','#B54708','#0E7490','#C11574','#475467','#027A48'],
  negative:palette.danger[700],neutral:palette.neutral[400],positive:palette.success[700],
  axis:palette.neutral[600],grid:palette.neutral[200],label:palette.neutral[700],tooltipBackground:palette.neutral[900],selection:palette.primary[200],
} as const;
