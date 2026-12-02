import { definePlugin } from '@spraxium/core';

import type { SignalConfig } from './interfaces/signal-config.interface';
import { SIGNAL_CONFIG } from './signal-config.token';
import { SignalModule } from './signal.module';
import { signalSchema } from './signal.schema';

export default definePlugin<SignalConfig>({
  id: '@spraxium/signal',

  module: SignalModule,
  configToken: SIGNAL_CONFIG,

  schema: signalSchema,
  defaults: { deleteAfterProcessing: false, debug: false },
});
