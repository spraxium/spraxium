import type { ValidationRule } from './validation-rule.interface';

export interface EnvFieldMeta {
  envKey: string;
  propertyKey: string;
  optional: boolean;
  secret: boolean;
  secretLocked?: boolean;
  defaultValue?: string;
  defaultExplicit?: boolean;
  rules: Array<ValidationRule>;
}
