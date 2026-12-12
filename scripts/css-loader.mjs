/**
 * Minimal Node 24 ESM hook so `.css` imports resolve to default-exported strings during `node --test`,
 * matching esbuild's `loader: { '.css': 'text' }` behavior without extra test tooling.
 */
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith('.css')) {
      const css = readFileSync(fileURLToPath(url), 'utf8');
      return {
        format: 'module',
        shortCircuit: true,
        source: `export default ${JSON.stringify(css)};`,
      };
    }
    return nextLoad(url, context);
  },
});
