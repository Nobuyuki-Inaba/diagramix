// Webview markup for the render/preview panels. Kept free of the `vscode` module
// so the smoke-test driver can load the real HTML in a headless browser.

export const MERMAID_THEMES = ['default', 'base', 'dark', 'forest', 'neutral', 'neo', 'neo-dark'] as const;
export type MermaidTheme = typeof MERMAID_THEMES[number];

/** Offscreen panel used by the export commands — renders, posts the result back, then closes. */
export function getRendererHtml(rendererUri: string): string {
  const nonce = getNonce();
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy"
    content="default-src 'none';
             script-src 'nonce-${nonce}';
             style-src 'unsafe-inline';
             img-src blob: data:;">
  <style>
    body { background: white; margin: 16px; font-family: sans-serif; color: #333; }
    #status { font-size: 14px; color: #666; }
  </style>
</head>
<body>
  <p id="status">Rendering diagram...</p>
  <div id="render-target"></div>
  <script nonce="${nonce}" src="${rendererUri}"></script>
</body>
</html>`;
}

/**
 * Preview shell shared by the Mermaid and PlantUML panels. The zoom/pan/minimap
 * behaviour is wired by src/webview/viewport.ts, which depends on these element ids.
 */
export function getPreviewHtml(opts: { scriptUri: string; kind: 'mermaid' | 'plantuml'; imageSrc?: string }): string {
  const nonce = getNonce();
  const isMermaid = opts.kind === 'mermaid';

  const themeOptions = MERMAID_THEMES.map(t => `<option value="${t}">${t}</option>`).join('');
  const themeControl = isMermaid
    ? `<label for="theme-select">Theme:</label>
    <select id="theme-select">${themeOptions}</select>`
    : '';

  const infoText = isMermaid
    ? 'Export commands are hidden from the right-click menu by default.'
    : 'Color themes apply to Mermaid only — use <code>skinparam</code> inside your PlantUML diagram to control styling.';

  // The Mermaid toolbar stays hidden until the renderer reports a successful render.
  const toolbarStyle = isMermaid ? ' style="display:none"' : '';
  const content = isMermaid ? '' : `<img id="preview-image" src="${opts.imageSrc}">`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy"
    content="default-src 'none';
             script-src 'nonce-${nonce}';
             style-src 'unsafe-inline';
             img-src blob: data:;">
  <style>
    html, body { height: 100%; }
    body { background: white; margin: 0; font-family: sans-serif; color: #333; display: flex; flex-direction: column; overflow: hidden; }
    .info-bar { padding: 6px 12px; background: #f0f4ff; border-bottom: 1px solid #c8d8f8; display: flex; align-items: center; gap: 10px; font-size: 12px; color: #555; flex: 0 0 auto; }
    .info-bar span { flex: 1; }
    #toolbar { padding: 8px 12px; background: #f3f3f3; border-bottom: 1px solid #ddd; display: flex; gap: 6px; align-items: center; flex: 0 0 auto; }
    #toolbar .spacer { flex: 1; }
    #toolbar .sep { width: 1px; align-self: stretch; background: #ddd; margin: 0 4px; }
    #toolbar label { font-size: 12px; color: #555; }
    #toolbar select { font-size: 12px; padding: 2px 4px; border: 1px solid #bbb; border-radius: 3px; }
    #zoom-level { font-size: 12px; color: #555; min-width: 42px; text-align: center; font-variant-numeric: tabular-nums; }
    button { padding: 3px 10px; font-size: 12px; cursor: pointer; border: 1px solid #bbb; border-radius: 3px; background: white; }
    button:hover { background: #e8e8e8; }
    button.icon { min-width: 26px; padding: 3px 6px; }
    button.off { opacity: 0.5; }
    #status { font-size: 14px; color: #666; padding: 16px; margin: 0; flex: 0 0 auto; }
    #viewport { position: relative; flex: 1 1 auto; min-height: 0; overflow: hidden; cursor: grab; touch-action: none; user-select: none; }
    #viewport img, #minimap img { -webkit-user-drag: none; }
    #viewport.grabbing { cursor: grabbing; }
    #canvas { position: absolute; top: 0; left: 0; transform-origin: 0 0; will-change: transform; }
    #minimap { position: absolute; right: 12px; bottom: 12px; display: none; overflow: hidden; border: 1px solid #b4b4b4; border-radius: 2px; background: rgba(255,255,255,0.94); box-shadow: 0 1px 5px rgba(0,0,0,0.25); cursor: pointer; }
    #minimap-content { position: absolute; top: 0; left: 0; opacity: 0.75; pointer-events: none; }
    #minimap-rect { position: absolute; border: 1.5px solid #0a66c2; background: rgba(10,102,194,0.14); pointer-events: none; }
  </style>
</head>
<body>
  <div class="info-bar">
    <span>${infoText}</span>
    <button id="btn-settings" style="white-space:nowrap">Open settings ↗</button>
  </div>
  <div id="toolbar"${toolbarStyle}>
    <button id="btn-save-png">Save as PNG</button>
    <button id="btn-save-svg">Save as SVG</button>
    <span class="sep"></span>
    <button id="zoom-out" class="icon" title="Zoom out (-)">&minus;</button>
    <span id="zoom-level">100%</span>
    <button id="zoom-in" class="icon" title="Zoom in (+)">+</button>
    <button id="zoom-fit" title="Fit to window (0)">Fit</button>
    <button id="zoom-reset" title="Actual size (1)">1:1</button>
    <button id="minimap-toggle" title="Show/hide minimap">Minimap</button>
    <span class="spacer"></span>
    ${themeControl}
  </div>
  <p id="status">Rendering diagram...</p>
  <div id="viewport">
    <div id="canvas">${content}</div>
    <div id="minimap">
      <div id="minimap-content"></div>
      <div id="minimap-rect"></div>
    </div>
  </div>
  <script nonce="${nonce}" src="${opts.scriptUri}"></script>
</body>
</html>`;
}

function getNonce(): string {
  let text = '';
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) {
    text += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return text;
}
