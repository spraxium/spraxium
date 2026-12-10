export interface ValidationRuleContext {
  /** Indicates whether the field is masked as a secret so rules avoid leaking plaintext values. */
  readonly secret: boolean;
}
