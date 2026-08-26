export const typographyTokens = {
  family:{arabic:'"Noto Sans Arabic", system-ui, sans-serif',latin:'Inter, system-ui, sans-serif',ceremonial:'Amiri, serif',mono:'"IBM Plex Mono", Consolas, monospace'},
  size:{12:'0.75rem',14:'0.875rem',16:'1rem',17:'1.0625rem',18:'1.125rem',20:'1.25rem',22:'1.375rem',24:'1.5rem',28:'1.75rem',30:'1.875rem',32:'2rem',36:'2.25rem',48:'3rem'},
  weight:{regular:400,medium:500,semibold:600,bold:700},
  lineHeight:{tight:1.2,heading:1.35,control:1.4,normal:1.6,reading:1.75},
} as const;

export const spacingTokens = {0:'0',0.5:'0.125rem',1:'0.25rem',2:'0.5rem',3:'0.75rem',4:'1rem',5:'1.25rem',6:'1.5rem',8:'2rem',10:'2.5rem',12:'3rem',16:'4rem',20:'5rem',24:'6rem'} as const;
export const radiusTokens = {none:'0',sm:'0.25rem',md:'0.5rem',lg:'0.75rem',xl:'1rem',pill:'999rem',circle:'50%'} as const;
export const shadowTokens = {0:'none',1:'0 1px 2px rgb(15 23 42 / 8%)',2:'0 4px 12px rgb(15 23 42 / 12%)',3:'0 12px 28px rgb(15 23 42 / 16%)',4:'0 20px 48px rgb(15 23 42 / 22%)'} as const;
export const borderTokens = {width:{none:'0',hairline:'1px',strong:'2px'},style:{solid:'solid',dashed:'dashed'},focus:{width:'2px',offset:'2px'}} as const;
export const motionTokens = {duration:{instant:'0ms',fast:'100ms',standard:'180ms',emphasized:'260ms',slow:'400ms'},easing:{standard:'cubic-bezier(.2, 0, 0, 1)',enter:'cubic-bezier(0, 0, 0, 1)',exit:'cubic-bezier(.3, 0, 1, 1)',linear:'linear'}} as const;
export const opacityTokens = {invisible:0,subtle:0.08,muted:0.48,disabled:0.56,overlay:0.56,visible:1} as const;
export const breakpointTokens = {xs:'0',sm:'30rem',md:'48rem',lg:'64rem',xl:'90rem','2xl':'120rem'} as const;
export const zIndexTokens = {base:0,sticky:100,navigation:200,dropdown:400,popover:500,scrim:700,modal:800,toast:900,critical:1000} as const;
export const sizeTokens = {control:{sm:'2.25rem',md:'2.75rem',lg:'3.25rem'},target:{min:'2.75rem'},icon:{xs:'0.75rem',sm:'1rem',md:'1.25rem',lg:'1.5rem',xl:'2rem'}} as const;
