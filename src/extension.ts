import * as vscode from 'vscode';
import * as path from 'path';
import { renderPlantUml } from './plantuml';

const MERMAID_THEMES = ['default', 'base', 'dark', 'forest', 'neutral', 'neo', 'neo-dark'] as const;
type MermaidTheme = typeof MERMAID_THEMES[number];

export function activate(context: vscode.ExtensionContext) {
  const registerExport = (commandId: string, format: 'png' | 'svg') =>
    vscode.commands.registerCommand(commandId, async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showErrorMessage('No active editor.');
        return;
      }

      const source = editor.document.getText(editor.selection).trim();
      if (!source) {
        vscode.window.showErrorMessage('No text selected. Select a Mermaid or PlantUML diagram first.');
        return;
      }

      if (isPlantUml(source)) {
        await exportPlantUml(source, format);
      } else {
        await exportMermaid(source, context, format);
      }
    });

  const registerPreview = () =>
    vscode.commands.registerCommand('diagramix.preview', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showErrorMessage('No active editor.');
        return;
      }

      const source = editor.document.getText(editor.selection).trim();
      if (!source) {
        vscode.window.showErrorMessage('No text selected. Select a Mermaid or PlantUML diagram first.');
        return;
      }

      if (isPlantUml(source)) {
        await previewPlantUml(source);
      } else {
        previewMermaid(source, context);
      }
    });

  const chooseTheme = vscode.commands.registerCommand('diagramix.chooseMermaidTheme', async () => {
    const items = MERMAID_THEMES.map(t => ({
      label: t,
      iconPath: vscode.Uri.file(path.join(context.extensionPath, 'media', 'swatches', `${t}.svg`)),
    }));
    const pick = await vscode.window.showQuickPick(items, { title: 'Mermaid Color Theme' });
    if (pick) {
      await vscode.workspace.getConfiguration('diagramix').update(
        'mermaidTheme', pick.label, vscode.ConfigurationTarget.Global
      );
      vscode.window.showInformationMessage(`Mermaid theme set to "${pick.label}".`);
    }
  });

  context.subscriptions.push(
    registerExport('diagramix.export', 'png'),
    registerExport('diagramix.exportSvg', 'svg'),
    registerPreview(),
    chooseTheme,
  );
}

function isPlantUml(source: string): boolean {
  return source.trimStart().startsWith('@startuml');
}

async function exportPlantUml(source: string, format: 'png' | 'svg'): Promise<void> {
  try {
    const output = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'Rendering PlantUML...' },
      () => renderPlantUml(source, format)
    );
    if (format === 'svg') {
      await saveSvg(output.toString('utf8'));
    } else {
      await savePng(output);
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    vscode.window.showErrorMessage(`PlantUML error: ${msg}`, { modal: true });
  }
}

async function exportMermaid(source: string, context: vscode.ExtensionContext, format: 'png' | 'svg'): Promise<void> {
  const panel = vscode.window.createWebviewPanel(
    'mermaidPng',
    'Mermaid Renderer',
    { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
    {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.file(path.join(context.extensionPath, 'dist', 'webview'))],
    }
  );

  const rendererUri = panel.webview.asWebviewUri(
    vscode.Uri.file(path.join(context.extensionPath, 'dist', 'webview', 'renderer.js'))
  );

  panel.webview.html = getWebviewHtml(rendererUri.toString());

  const theme: MermaidTheme =
    vscode.workspace.getConfiguration('diagramix').get<MermaidTheme>('mermaidTheme') ?? 'default';

  panel.webview.onDidReceiveMessage(async (msg) => {
    if (msg.type === 'ready') {
      panel.webview.postMessage({ type: 'render', source, format, theme });
      return;
    }

    if (msg.type === 'png') {
      panel.dispose();
      const base64 = (msg.data as string).replace(/^data:image\/png;base64,/, '');
      await savePng(Buffer.from(base64, 'base64'));
      return;
    }

    if (msg.type === 'svg') {
      panel.dispose();
      await saveSvg(msg.data as string);
      return;
    }

    if (msg.type === 'error') {
      panel.dispose();
      vscode.window.showErrorMessage(`Mermaid error: ${msg.message}`, { modal: true });
    }
  });
}

function previewMermaid(source: string, context: vscode.ExtensionContext): void {
  const panel = vscode.window.createWebviewPanel(
    'mermaidPreview',
    'Diagram Preview',
    vscode.ViewColumn.Beside,
    {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.file(path.join(context.extensionPath, 'dist', 'webview'))],
    }
  );

  const rendererUri = panel.webview.asWebviewUri(
    vscode.Uri.file(path.join(context.extensionPath, 'dist', 'webview', 'renderer.js'))
  );
  panel.webview.html = getWebviewHtml(rendererUri.toString(), true);

  const theme: MermaidTheme =
    vscode.workspace.getConfiguration('diagramix').get<MermaidTheme>('mermaidTheme') ?? 'default';

  panel.webview.onDidReceiveMessage(async (msg) => {
    if (msg.type === 'ready') {
      panel.webview.postMessage({ type: 'render', source, format: 'preview', theme });
    } else if (msg.type === 'savePng') {
      const base64 = (msg.data as string).replace(/^data:image\/png;base64,/, '');
      await savePng(Buffer.from(base64, 'base64'));
    } else if (msg.type === 'saveSvg') {
      await saveSvg(msg.data as string);
    } else if (msg.type === 'openSettings') {
      vscode.commands.executeCommand('workbench.action.openSettings', '@ext:nobuyuki-inaba.diagramix');
    } else if (msg.type === 'error') {
      panel.dispose();
      vscode.window.showErrorMessage(`Mermaid error: ${msg.message}`, { modal: true });
    }
  });
}

async function previewPlantUml(source: string): Promise<void> {
  try {
    const bytes = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'Rendering PlantUML...' },
      () => renderPlantUml(source, 'png')
    );
    const base64 = bytes.toString('base64');
    const nonce = getNonce();
    const panel = vscode.window.createWebviewPanel(
      'plantumlPreview',
      'Diagram Preview',
      vscode.ViewColumn.Beside,
      { enableScripts: true }
    );
    panel.webview.html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <style>
    body { margin: 0; background: white; font-family: sans-serif; }
    .info-bar { padding: 6px 12px; background: #f0f4ff; border-bottom: 1px solid #c8d8f8; display: flex; align-items: center; gap: 10px; font-size: 12px; color: #555; }
    .toolbar { padding: 8px 12px; background: #f3f3f3; border-bottom: 1px solid #ddd; display: flex; gap: 8px; align-items: center; }
    button { padding: 3px 10px; font-size: 12px; cursor: pointer; border: 1px solid #bbb; border-radius: 3px; background: white; }
    button:hover { background: #e8e8e8; }
    .content { padding: 16px; }
    img { max-width: 100%; height: auto; display: block; }
  </style>
</head>
<body>
  <div class="info-bar">
    <span>Export commands are hidden from the right-click menu by default. Color themes apply to Mermaid only — use <code>skinparam</code> inside your PlantUML diagram to control styling.</span>
    <button id="btn-settings" style="white-space:nowrap">Open settings ↗</button>
  </div>
  <div class="toolbar">
    <button id="btn-save-png">Save as PNG</button>
    <button id="btn-save-svg">Save as SVG</button>
  </div>
  <div class="content"><img src="data:image/png;base64,${base64}"></div>
  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    document.getElementById('btn-save-png').onclick = () => vscode.postMessage({ type: 'savePng' });
    document.getElementById('btn-save-svg').onclick = () => vscode.postMessage({ type: 'saveSvg' });
    document.getElementById('btn-settings').onclick = () => vscode.postMessage({ type: 'openSettings' });
  </script>
</body>
</html>`;
    panel.webview.onDidReceiveMessage(async (msg) => {
      if (msg.type === 'savePng') {
        await savePng(bytes);
      } else if (msg.type === 'openSettings') {
        vscode.commands.executeCommand('workbench.action.openSettings', '@ext:nobuyuki-inaba.diagramix');
      } else if (msg.type === 'saveSvg') {
        try {
          const svgBytes = await vscode.window.withProgress(
            { location: vscode.ProgressLocation.Notification, title: 'Rendering PlantUML...' },
            () => renderPlantUml(source, 'svg')
          );
          await saveSvg(svgBytes.toString('utf8'));
        } catch (err: unknown) {
          const errMsg = err instanceof Error ? err.message : String(err);
          vscode.window.showErrorMessage(`PlantUML error: ${errMsg}`, { modal: true });
        }
      }
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    vscode.window.showErrorMessage(`PlantUML error: ${msg}`, { modal: true });
  }
}

async function savePng(bytes: Uint8Array): Promise<void> {
  const saveUri = await vscode.window.showSaveDialog({
    filters: { Images: ['png'] },
    defaultUri: vscode.Uri.file(path.join(
      vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '',
      'diagram.png'
    )),
  });
  if (!saveUri) return;
  await vscode.workspace.fs.writeFile(saveUri, bytes);
  vscode.window.showInformationMessage(`PNG saved: ${saveUri.fsPath}`);
}

async function saveSvg(text: string): Promise<void> {
  const saveUri = await vscode.window.showSaveDialog({
    filters: { SVG: ['svg'] },
    defaultUri: vscode.Uri.file(path.join(
      vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '',
      'diagram.svg'
    )),
  });
  if (!saveUri) return;
  await vscode.workspace.fs.writeFile(saveUri, new TextEncoder().encode(text));
  vscode.window.showInformationMessage(`SVG saved: ${saveUri.fsPath}`);
}

function getWebviewHtml(rendererUri: string, showSaveButtons = false): string {
  const nonce = getNonce();
  const themeOptions = ['default', 'base', 'dark', 'forest', 'neutral', 'neo', 'neo-dark']
    .map(t => `<option value="${t}">${t}</option>`).join('');
  const header = showSaveButtons ? `
  <div class="info-bar">
    <span>Export commands are hidden from the right-click menu by default.</span>
    <button id="btn-settings">Open settings ↗</button>
  </div>
  <div id="toolbar" style="display:none">
    <button id="btn-save-png">Save as PNG</button>
    <button id="btn-save-svg">Save as SVG</button>
    <span class="spacer"></span>
    <label for="theme-select">Theme (Mermaid only):</label>
    <select id="theme-select">${themeOptions}</select>
  </div>` : '';
  const bodyMargin = showSaveButtons ? '0' : '16px';
  const statusPadding = showSaveButtons ? 'padding: 16px;' : '';
  const renderPadding = showSaveButtons ? 'padding: 0 16px 16px;' : '';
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
    body { background: white; margin: ${bodyMargin}; font-family: sans-serif; color: #333; }
    .info-bar { padding: 6px 12px; background: #f0f4ff; border-bottom: 1px solid #c8d8f8; display: flex; align-items: center; gap: 10px; font-size: 12px; color: #555; }
    #toolbar { padding: 8px 12px; background: #f3f3f3; border-bottom: 1px solid #ddd; display: flex; gap: 8px; align-items: center; }
    #toolbar .spacer { flex: 1; }
    #toolbar label { font-size: 12px; color: #555; }
    #toolbar select { font-size: 12px; padding: 2px 4px; border: 1px solid #bbb; border-radius: 3px; }
    #status { font-size: 14px; color: #666; ${statusPadding} }
    #render-target { ${renderPadding} }
    button { padding: 3px 10px; font-size: 12px; cursor: pointer; border: 1px solid #bbb; border-radius: 3px; background: white; }
    button:hover { background: #e8e8e8; }
  </style>
</head>
<body>${header}
  <p id="status">Rendering diagram...</p>
  <div id="render-target"></div>
  <script nonce="${nonce}" src="${rendererUri}"></script>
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

export function deactivate() {}
