export type ComponentSize = 'sm' | 'md' | 'lg';
export type ValidationState = 'default' | 'invalid' | 'valid';

export function classes(...values:Array<string | false | null | undefined>):string {
  return values.filter(Boolean).join(' ');
}
