import { forwardRef, type HTMLAttributes } from 'react';
import { classes } from './shared';

export const VisuallyHidden = forwardRef<HTMLSpanElement,HTMLAttributes<HTMLSpanElement>>(function VisuallyHidden({className,...props},ref) {
  return <span {...props} ref={ref} className={classes('jdl-visually-hidden',className)}/>;
});
