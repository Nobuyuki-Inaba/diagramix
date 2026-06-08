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
3. The extension replies with `{ type: 'render', source, format, theme }` where `format` is `'png'`, `'svg'`, or `'preview'`.
4. `renderer.ts` calls `mermaid.render()` → gets SVG → normalizes dimensions via `normalizeSvg()`.
   - **PNG**: `svgToPng()` draws to `<canvas>` at 2× scale → posts `{ type: 'png', data: dataUrl }`.
   - **SVG**: posts the normalized SVG string as `{ type: 'svg', data: svgText }`.
   - **preview**: injects SVG into `#render-target`, shows the toolbar, stores SVG/dimensions in module-level vars. No message posted back — panel stays open.
5. The extension saves the result via `savePng()` or `saveSvg()`.

**Critical detail:** `mermaid.initialize({ htmlLabels: false })` is required. `htmlLabels: true` uses `<foreignObject>` in the SVG which taints the canvas and makes `toDataURL()` throw a security error.

### Mermaid preview flow

`previewMermaid()` in `extension.ts` creates a visible (non-hidden) `WebviewPanel` that stays open:

1. Panel HTML includes an info bar, a save toolbar (hidden initially), and `renderer.js`.
2. On `'ready'`: sends `{ type: 'render', source, format: 'preview', theme }`.
3. Renderer renders SVG, stores it in module-level vars (`previewSvg`, `previewWidth`, `previewHeight`, `previewSource`), shows the toolbar.
4. Theme `<select>` in the toolbar calls `renderPreview(previewSource, newTheme)` directly in the renderer — no extension round-trip.
5. Save buttons in the toolbar post `{ type: 'savePng', data }` or `{ type: 'saveSvg', data }` back to the extension, which calls `savePng()` / `saveSvg()`.
6. The "Open settings ↗" button posts `{ type: 'openSettings' }` → extension runs `workbench.action.openSettings('@ext:nobuyuki-inaba.diagramix')`.

### PlantUML export flow

PlantUML is handled entirely in the Node.js extension host (`src/plantuml.ts`):

1. Resolves `plantuml.jar` — checks VS Code setting `diagramix.plantumlJarPath`, then `PLANTUML_JAR` env var, then several common install paths.
2. Resolves `java` — checks `JAVA_HOME`, then falls back to `java` on PATH.
3. Spawns `java -jar plantuml.jar -tpng|-tsvg -pipe`, pipes diagram source to stdin, collects output bytes from stdout.

### PlantUML preview flow

`previewPlantUml()` in `extension.ts`:

1. Renders PNG via `renderPlantUml(source, 'png')`.
2. Creates a `WebviewPanel` with the PNG embedded as a `data:` URL in an `<img>` tag.
3. **Save as PNG**: uses the already-rendered bytes — no re-render needed.
4. **Save as SVG**: calls `renderPlantUml(source, 'svg')` on demand.
5. The info bar explains that color themes don't apply to PlantUML (use `skinparam` instead).

### Dispatch

`extension.ts`: source starting with `@startuml` → PlantUML path, everything else → Mermaid path. Applies to both export and preview commands.

### Context menu

Export commands (`diagramix.export`, `diagramix.exportSvg`) are hidden from the editor context menu by default. Controlled by `diagramix.showExportInContextMenu` (boolean, default `false`). The preview command (`diagramix.preview`) is always shown. All three commands are always available in the Command Palette.
