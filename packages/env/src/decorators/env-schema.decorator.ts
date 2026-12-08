import 'reflect-metadata';
import { fileURLToPath } from 'node:url';
import { ENV_SCHEMA_FILE_KEY, ENV_SCHEMA_METADATA_KEY } from '../constants/metadata-keys.constant';
import { CallerPathResolver } from '../utils/caller-path.resolver';

const CURRENT_MODULE_PATH = fileURLToPath(import.meta.url);
const callerPathResolver = new CallerPathResolver();

/**
 * Marks a class as an environment schema, enabling field validation and startup logging.
 * Apply this decorator to classes that extend `SpraxiumBaseEnv` or define `@Env()` fields.
 */
export function EnvSchema(): ClassDecorator {
  const callerFilePath = callerPathResolver.resolve(CURRENT_MODULE_PATH);

  return (target: object): void => {
    Reflect.defineMetadata(ENV_SCHEMA_METADATA_KEY, true, target);
    if (callerFilePath) {
      Reflect.defineMetadata(ENV_SCHEMA_FILE_KEY, callerFilePath, target);
    }
  };
}
