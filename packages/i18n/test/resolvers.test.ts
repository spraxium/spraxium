import { afterEach, describe, expect, it } from 'vitest';

import { I18N_DEFAULTS } from '../src/constants/i18n-defaults.constant';
import { LocaleRegistry } from '../src/registry/locale-registry';
import { LocaleInterpolator } from '../src/resolvers/locale-interpolator';
import { PluralResolver } from '../src/resolvers/plural-resolver';
import type { InterpolationVars } from '../src/types/interpolation-vars.type';
import type { PluralCategory } from '../src/types/plural-rule.type';

describe('LocaleInterpolator and PluralResolver', () => {
  afterEach(() => {
    LocaleRegistry.reset();
    PluralResolver.reset();
  });

  it('leaves prototype keys and nullish values untouched during interpolation', () => {
    const vars = {
      name: 'Ada',
      empty: undefined,
      missing: null,
    } as unknown as InterpolationVars;

    expect(
      LocaleInterpolator.interpolate(
        'Hi {{name}} {{toString}} {{constructor}} {{__proto__}} {{empty}} {{missing}}',
        vars,
      ),
    ).toBe('Hi Ada {{toString}} {{constructor}} {{__proto__}} {{empty}} {{missing}}');
  });

  it('supports whitespace, dots, and hyphens in placeholders regardless of I18N_DEFAULTS regex state', () => {
    I18N_DEFAULTS.PLACEHOLDER_REGEX.lastIndex = 99;
    I18N_DEFAULTS.PLACEHOLDER_REGEX.exec('{{a}} {{b}}');

    const out = LocaleInterpolator.interpolate('{{ user.name }} ({{user-id}}): {{ count }}', {
      'user.name': 'Lin',
      'user-id': 42,
      count: 3,
    });

    expect(out).toBe('Lin (42): 3');
  });

  it('prevents vars.count from overriding the count used for plural selection', () => {
    LocaleRegistry.initialize('en-US', {
      'en-US': {
        items_one: '{{count}} item for {{user}}',
        items_other: '{{count}} items for {{user}}',
      },
    });

    const result = PluralResolver.resolve('items', 'en-US', 1, {
      user: 'Ada',
      count: 999,
    });

    expect(result).toBe('1 item for Ada');
  });

  it('handles non-finite counts, invalid locales, and faulty custom plural rules safely', () => {
    LocaleRegistry.initialize('en-US', {
      'en-US': {
        items_zero: 'No items',
        items_one: '1 item',
        items_other: '{{count}} items',
      },
      'xx-invalid-locale-999': {
        items_one: 'One',
        items_other: 'Many ({{count}})',
      },
    });

    PluralResolver.setRules({
      'en-US': () => {
        throw new Error('custom rule exploded');
      },
    });
    expect(PluralResolver.resolve('items', 'en-US', 1)).toBe('1 item');

    PluralResolver.setRules({
      'en-US': () => 'invalid' as PluralCategory,
    });
    expect(PluralResolver.resolve('items', 'en-US', 5)).toBe('5 items');

    PluralResolver.setRules({
      'en-US': (count) => (count === 0 ? 'zero' : count === 1 ? 'one' : 'other'),
    });
    expect(PluralResolver.resolve('items', 'en-US', 0)).toBe('No items');
    expect(PluralResolver.resolve('items', 'en-US', Number.NaN)).toBe('NaN items');
    expect(PluralResolver.resolve('items', 'xx-invalid-locale-999', 1)).toBe('One');
    expect(PluralResolver.resolve('items', 'xx-invalid-locale-999', 4)).toBe('Many (4)');
  });
});
