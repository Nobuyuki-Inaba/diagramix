# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```powershell
npm run build          # production build (minified, no sourcemaps)
npm run dev            # development build (sourcemaps, no minification)
npm run watch          # development build + watch mode
```

No test suite exists yet.

To test the extension manually, create `.vscode/launch.json`:

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Run Extension",
      "type": "extensionHost",
      "request": "launch",
      "args": ["--extensionDevelopmentPath=${workspaceFolder}"],
      "outFiles": ["${workspaceFolder}/dist/**/*.js"],
      "preLaunchTask": "npm: build"
    }
  ]
}
```

Then press **F5** in VS Code to open an Extension Development Host.

## Architecture

The build produces two independent bundles via `build.mjs` (esbuild):

| Bundle | Entry | Platform | Output |
|---|---|---|---|
| Extension host | `src/extension.ts` | Node.js (CJS) | `dist/extension.js` |
| Webview renderer | `src/webview/renderer.ts` | Browser (IIFE) | `dist/webview/renderer.js` |

`vscode` is marked external in the extension bundle (provided by VS Code at runtime). The webview bundle includes the full `mermaid` npm package.

### Mermaid export flow

Mermaid diagrams cannot be rendered in the Node.js extension host (no DOM). Instead:

1. `extension.ts` spawns a hidden `WebviewPanel` and injects `dist/webview/renderer.js`.
2. The webview posts `{ type: 'ready' }` when loaded.
3. The extension replies with `{ type: 'render', source, format }` where `format` is `'png'` or `'svg'`.
4. `renderer.ts` calls `mermaid.render()` → gets SVG → normalizes dimensions.
   - **PNG**: draws to `<canvas>` at 2× scale → `canvas.toDataURL('image/png')` → posts `{ type: 'png', data: dataUrl }`.
   - **SVG**: posts the normalized SVG string directly as `{ type: 'svg', data: svgText }`.
5. The extension saves the result via `savePng()` or `saveSvg()`.

**Critical detail:** `mermaid.initialize({ htmlLabels: false })` is required. `htmlLabels: true` uses `<foreignObject>` in the SVG which taints the canvas and makes `toDataURL()` throw a security error.

### PlantUML export flow

PlantUML is handled entirely in the Node.js extension host (`src/plantuml.ts`):

1. Resolves `plantuml.jar` — checks VS Code setting `diagramix.plantumlJarPath`, then `PLANTUML_JAR` env var, then several common install paths.
2. Resolves `java` — checks `JAVA_HOME`, then falls back to `java` on PATH.
3. Spawns `java -jar plantuml.jar -tpng|-tsvg -pipe`, pipes diagram source to stdin, collects output bytes from stdout.

Dispatch between the two renderers happens in `extension.ts`: source starting with `@startuml` → PlantUML, everything else → Mermaid. Both renderers accept a `format: 'png' | 'svg'` parameter threaded from the registered command.
