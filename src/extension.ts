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

function getWebviewHtml(rendererUri: string): string {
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

function getNonce(): string {
  let text = '';
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) {
    text += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return text;
}

export function deactivate() {}
