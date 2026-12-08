import type { ValidationRule } from '../interfaces/validation-rule.interface';
import type { ValidationRuleContext } from '../interfaces/validation-rule-context.interface';
import type { EnvFieldType } from '../types/env-field.type';

export class BuiltInValidationRule implements ValidationRule {
  public readonly name: string;
  public readonly type?: EnvFieldType;
  public readonly transform?: (value: unknown) => unknown;
  public readonly validate?: (value: unknown, context?: ValidationRuleContext) => string | null;

  constructor(definition: ValidationRule) {
    this.name = definition.name;
    this.type = definition.type;
    this.transform = definition.transform;
    this.validate = definition.validate;
  }
}
