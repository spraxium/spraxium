import { PluginManifestWriter } from './plugin-manifest.writer.ts';

const [directory, corePackage, outDir] = process.argv.slice(2);

if (!directory || !corePackage || !outDir) {
  throw new Error('Pass the plugin directory, Core package.json and output directory.');
}

await new PluginManifestWriter().write(directory, corePackage, outDir);
