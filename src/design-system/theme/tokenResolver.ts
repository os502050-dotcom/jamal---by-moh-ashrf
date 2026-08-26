import { jdlTokens } from '../tokens';

type Leaf = string | number;

export function flattenTokens(value: unknown, prefix = 'jdl'): Readonly<Record<string, Leaf>> {
  const output: Record<string, Leaf> = {};
  const visit = (current: unknown, path: string[]): void => {
    if (typeof current === 'string' || typeof current === 'number') {
      output[`--${[prefix, ...path].join('-')}`] = current;
      return;
    }
    if (Array.isArray(current)) {
      current.forEach((item, index) => visit(item, [...path, String(index + 1)]));
      return;
    }
    if (current && typeof current === 'object') {
      Object.entries(current).forEach(([key, item]) => visit(item, [...path, key]));
    }
  };
  visit(value, []);
  return Object.freeze(output);
}

export const resolvedJdlTokens = flattenTokens(jdlTokens);

export function tokenVar(path: string): string {
  return `var(--jdl-${path.replaceAll('.', '-')})`;
}
