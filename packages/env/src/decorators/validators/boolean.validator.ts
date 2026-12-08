import { MESSAGES } from '../../constants/messages.constant';
import { MetadataHelper } from '../../utils/metadata.util';
import { BuiltInValidationRule } from '../../validator/built-in-validation.rule';
import { ValidatorErrorFormatter } from './format-error-value.util';

/** Validates that the environment variable is a boolean (`true`, `false`, `1`, or `0`). */
export function IsBoolean(): PropertyDecorator {
  return (target: object, propertyKey: string | symbol): void => {
    const meta = MetadataHelper.getOrCreateFieldMeta(target, String(propertyKey));
    meta.rules.unshift(
      new BuiltInValidationRule({
        name: 'IsBoolean',
        type: 'boolean',
        transform: (value) => {
          if (typeof value === 'boolean') return value;
          const lower = String(value).toLowerCase().trim();
          if (lower === 'true' || lower === '1') return true;
          if (lower === 'false' || lower === '0') return false;
          return value;
        },
        validate: (value, context) =>
          typeof value === 'boolean'
            ? null
            : MESSAGES.EXPECTED_BOOLEAN(ValidatorErrorFormatter.formatValue(value, context?.secret)),
      }),
    );
  };
}
