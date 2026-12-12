/**
 * Modern esbuild bundler for Diaton (replaces deprecated spicetify-creator).
 *
 * Usage:
 *   node scripts/build.mjs --minify            -> dist/diaton.js
 *   node scripts/build.mjs --minify --install  -> dist/diaton.js + local Spicetify Extensions dir
 *   node scripts/build.mjs --watch --install   -> rebuilds on change and updates local Extensions dir
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

const args = new Set(process.argv.slice(2));
const minify = args.has('--minify');
const watch = args.has('--watch');
const install = args.has('--install');

const outfile = join(root, 'dist', 'diaton.js');

function resolveSpicetifyExtensionsDir() {
  if (process.env.SPICETIFY_CONFIG) {
    return join(process.env.SPICETIFY_CONFIG, 'Extensions');
  }
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || join(homedir(), 'AppData', 'Roaming');
    return join(appData, 'spicetify', 'Extensions');
  }
  const xdg = process.env.XDG_CONFIG_HOME || join(homedir(), '.config');
  return join(xdg, 'spicetify', 'Extensions');
}

function installBundle() {
  if (!install || !existsSync(outfile)) return;
  const extDir = resolveSpicetifyExtensionsDir();
  mkdirSync(extDir, { recursive: true });
  const target = join(extDir, 'diaton.js');
  copyFileSync(outfile, target);
  console.log(`Installed -> ${target}`);
}

const buildOptions = {
  entryPoints: [join(root, 'src', 'index.ts')],
  outfile,
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2022', 'chrome120'],
  minify,
  sourcemap: !minify,
  loader: {
    '.css': 'text',
  },
  // Ready for Spicetify.React JSX components with zero extra runtime bytes.
  jsxFactory: 'Spicetify.React.createElement',
  jsxFragment: 'Spicetify.React.Fragment',
  banner: {
    js: `/* Diaton v${pkg.version} — https://github.com/akarm13/diaton | MIT */`,
  },
  logLevel: 'info',
  plugins: [
    {
      name: 'diaton-post-build',
      setup(build) {
        build.onEnd((result) => {
          if (result.errors.length === 0) installBundle();
        });
      },
    },
  ],
};

mkdirSync(join(root, 'dist'), { recursive: true });

if (watch) {
  const ctx = await esbuild.context(buildOptions);
  await ctx.watch();
  console.log('Watching src/ for changes...');
} else {
  await esbuild.build(buildOptions);
}
