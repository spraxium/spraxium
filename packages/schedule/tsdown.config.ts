import { definePluginBuild } from '../../tooling/plugin-build/plugin-build.config.ts';

export default definePluginBuild(import.meta.dirname, 'src/schedule.plugin.ts');
