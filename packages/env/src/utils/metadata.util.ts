import 'reflect-metadata';
import { ENV_FIELDS_METADATA_KEY } from '../constants/metadata-keys.constant';
import type { EnvFieldMeta } from '../interfaces/env-field-meta.interface';
import type { EnvConstructor } from '../types/env-constructor.type';

export class MetadataHelper {
  /**
   * Returns or initializes metadata for an instance property on a schema prototype.
   * @throws Error if applied to a `static` class property (where `target` is a constructor function).
   */
  static getOrCreateFieldMeta(target: object, propertyKey: string): EnvFieldMeta {
    if (typeof target === 'function') {
      const className = (target as { name?: string }).name || 'UnknownClass';
      throw new Error(
        `[spraxium/env] Static property "${className}.${propertyKey}" cannot be decorated. Use an instance property instead.`,
      );
    }

    const ctor = (target as { constructor: EnvConstructor }).constructor;
    const fields: Map<string, EnvFieldMeta> =
      Reflect.getOwnMetadata(ENV_FIELDS_METADATA_KEY, ctor) ?? new Map();

    let field = fields.get(propertyKey);
    if (!field) {
      field = {
        envKey: '',
        propertyKey,
        optional: false,
        secret: false,
        rules: [],
      };
      fields.set(propertyKey, field);
    }

    Reflect.defineMetadata(ENV_FIELDS_METADATA_KEY, fields, ctor);
    return field;
  }

  /** Collects and merges field metadata along the prototype chain from base class to derived class. */
  static collectAllFields(target: EnvConstructor): Map<string, EnvFieldMeta> {
    const chain: Array<object> = [];
    let proto: object | null = target;

    while (proto && proto !== Function.prototype) {
      chain.push(proto);
      proto = Object.getPrototypeOf(proto) as object | null;
    }

    chain.reverse();

    const result = new Map<string, EnvFieldMeta>();

    for (const ctor of chain) {
      const rawFields: unknown = Reflect.getOwnMetadata(ENV_FIELDS_METADATA_KEY, ctor);
      if (!(rawFields instanceof Map)) continue;

      const fields = rawFields as Map<string, EnvFieldMeta>;

      for (const [key, meta] of fields) {
        const inherited = result.get(key);
        if (!inherited) {
          result.set(key, { ...meta, rules: [...meta.rules] });
          continue;
        }

        result.set(key, MetadataHelper.mergeInheritedField(inherited, meta));
      }
    }

    return result;
  }

  private static mergeInheritedField(inherited: EnvFieldMeta, child: EnvFieldMeta): EnvFieldMeta {
    const secretLocked = Boolean(inherited.secretLocked || child.secretLocked);
    const secret = secretLocked ? true : child.envKey ? child.secret : inherited.secret;
    const hasChildDefault = child.defaultValue !== undefined;
    const defaultValue = hasChildDefault ? child.defaultValue : inherited.defaultValue;
    const defaultExplicit = hasChildDefault
      ? Boolean(child.defaultExplicit)
      : Boolean(inherited.defaultExplicit);

    return {
      envKey: child.envKey || inherited.envKey,
      propertyKey: child.propertyKey,
      optional: inherited.optional || child.optional,
      secret,
      secretLocked,
      defaultValue,
      defaultExplicit,
      rules: [...inherited.rules, ...child.rules],
    };
  }
}
