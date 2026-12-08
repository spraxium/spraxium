import { ICONS } from '../../constants/icons.constant';

export class ValidatorErrorFormatter {
  static formatValue(value: unknown, secret?: boolean): string {
    if (secret) return ICONS.SECRET_MASK;

    try {
      return String(value);
    } catch {
      return Object.prototype.toString.call(value);
    }
  }
}
