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

if (watch) {
  const [extCtx, webCtx] = await Promise.all([
    esbuild.context(extensionConfig),
    esbuild.context(webviewConfig),
  ]);
  await Promise.all([extCtx.watch(), webCtx.watch()]);
  console.log('Watching for changes...');
} else {
  await Promise.all([
    esbuild.build(extensionConfig),
    esbuild.build(webviewConfig),
  ]);
}
