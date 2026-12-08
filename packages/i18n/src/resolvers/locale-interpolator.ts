import type { InterpolationVars } from '../types/interpolation-vars.type';

const PLACEHOLDER_PATTERN = /\{\{\s*([\w.-]+)\s*\}\}/g;

/**
 * Handles `{{variable}}` substitution in locale strings.
 * Uses own-property lookups only, leaves missing or nullish variables untouched,
 * and never throws on unknown placeholders.
 */
export class LocaleInterpolator {
  /** Replaces `{{key}}` placeholders in `template` using own properties of `vars`. */
  static interpolate(template: string, vars: InterpolationVars): string {
    return template.replace(PLACEHOLDER_PATTERN, (match, key: string) => {
      if (!Object.hasOwn(vars, key)) return match;

      const value: unknown = vars[key];
      if (value === undefined || value === null) return match;

      return String(value);
    });
  }
}
