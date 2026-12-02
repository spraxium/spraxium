import { definePlugin } from '@spraxium/core';

import type { ComponentsConfig } from './runtime/lifecycle/interfaces/components-config.interface';
import { COMPONENTS_CONFIG } from './components-config.token';
import { ComponentsModule } from './components.module';
import { componentsSchema } from './components.schema';

export default definePlugin<ComponentsConfig>({
  id: '@spraxium/components',

  module: ComponentsModule,
  configToken: COMPONENTS_CONFIG,

  schema: componentsSchema,
});
