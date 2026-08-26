import type { KeyboardEvent } from 'react';

export function mergeIds(...ids:Array<string | undefined>):string | undefined {
  const result = ids.filter(Boolean).join(' ');
  return result || undefined;
}

export function fieldDescriptionIds(id:string, options:{hint?:boolean;error?:boolean}):string | undefined {
  return mergeIds(options.hint ? `${id}-hint` : undefined, options.error ? `${id}-error` : undefined);
}

export function isActivationKey(event:Pick<KeyboardEvent,'key'>):boolean {
  return event.key === 'Enter' || event.key === ' ';
}

export function isEscapeKey(event:Pick<KeyboardEvent,'key'>):boolean {
  return event.key === 'Escape';
}
