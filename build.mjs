import * as esbuild from 'esbuild';
import { argv } from 'process';

const watch = argv.includes('--watch');
const dev = argv.includes('--dev');

const common = {
  bundle: true,
  minify: !dev,
  sourcemap: dev,
  logLevel: 'info',
};

// Extension host — runs in Node.js inside VS Code
const extensionConfig = {
  ...common,
  entryPoints: ['src/extension.ts'],
  platform: 'node',
  format: 'cjs',
  outfile: 'dist/extension.js',
  external: ['vscode'],
};

// Webview renderer — runs in browser, bundles mermaid.js
const webviewConfig = {
  ...common,
  entryPoints: ['src/webview/renderer.ts'],
  platform: 'browser',
  format: 'iife',
  outfile: 'dist/webview/renderer.js',
};

// PlantUML preview panel — toolbar + zoom/pan/minimap only, no mermaid
const plantumlViewerConfig = {
  ...common,
  entryPoints: ['src/webview/plantuml-viewer.ts'],
  platform: 'browser',
  format: 'iife',
  outfile: 'dist/webview/plantuml-viewer.js',
};

const configs = [extensionConfig, webviewConfig, plantumlViewerConfig];

if (watch) {
  const contexts = await Promise.all(configs.map(c => esbuild.context(c)));
  await Promise.all(contexts.map(c => c.watch()));
  console.log('Watching for changes...');
} else {
  await Promise.all(configs.map(c => esbuild.build(c)));
}
