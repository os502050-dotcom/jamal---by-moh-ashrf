import { describe, expect, it } from 'vitest';
import { jdlTokens } from '../tokens';
import { flattenTokens, tokenVar } from '../theme/tokenResolver';
import { fieldDescriptionIds, isActivationKey, isEscapeKey, mergeIds } from '../foundations/accessibility';
import { formatIsolatedNumber, isolateBidi } from '../foundations/bidi';
import { iconDirectionClass, shouldMirrorIcon } from '../foundations/icons';

describe('JDL foundations',()=>{
  it('exposes every required token category as typed runtime data',()=>{
    expect(Object.keys(jdlTokens)).toEqual(expect.arrayContaining(['color','typography','spacing','radius','shadow','border','motion','opacity','breakpoint','zIndex','status','chart']));
    expect(jdlTokens.status.danger.foreground).toBeTruthy();
    expect(jdlTokens.chart.series).toHaveLength(8);
  });
  it('flattens tokens into stable CSS variable names',()=>{
    expect(flattenTokens({color:{text:{primary:'#000'}}})).toEqual({'--jdl-color-text-primary':'#000'});
    expect(tokenVar('color.text.primary')).toBe('var(--jdl-color-text-primary)');
  });
  it('builds field descriptions without empty ARIA values',()=>{
    expect(mergeIds(undefined,'a','b')).toBe('a b');
    expect(fieldDescriptionIds('name',{hint:true,error:true})).toBe('name-hint name-error');
    expect(fieldDescriptionIds('name',{hint:false,error:false})).toBeUndefined();
  });
  it('provides keyboard and RTL-safe helpers',()=>{
    expect(isActivationKey({key:'Enter'})).toBe(true);
    expect(isActivationKey({key:' '})).toBe(true);
    expect(isEscapeKey({key:'Escape'})).toBe(true);
    expect(shouldMirrorIcon('rtl','directional')).toBe(true);
    expect(shouldMirrorIcon('rtl','intrinsic')).toBe(false);
    expect(iconDirectionClass('ltr','directional')).toBe('jdl-icon--intrinsic');
    expect(isolateBidi('ABC')).toBe('\u2068ABC\u2069');
    expect(formatIsolatedNumber(1234)).toContain('1,234');
  });
});
