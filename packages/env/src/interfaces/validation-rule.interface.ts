import type { EnvFieldType } from '../types/env-field.type';
import type { ValidationRuleContext } from './validation-rule-context.interface';

export interface ValidationRule {
  name: string;
  type?: EnvFieldType;
  transform?: (value: unknown) => unknown;
  validate?: (value: unknown, context?: ValidationRuleContext) => string | null;
}
