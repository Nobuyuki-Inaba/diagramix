import * as vscode from 'vscode';
import * as path from 'path';
import { renderPlantUml } from './plantuml';

export function activate(context: vscode.ExtensionContext) {
  const command = vscode.commands.registerCommand('diagramix.export', async () => {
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
      await exportPlantUml(source);
    } else {
      await exportMermaid(source, context);
    }
  });

  context.subscriptions.push(command);
}

function isPlantUml(source: string): boolean {
  return source.trimStart().startsWith('@startuml');
}

async function exportPlantUml(source: string): Promise<void> {
  try {
    const png = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'Rendering PlantUML...' },
      () => renderPlantUml(source)
    );
    await savePng(png);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    vscode.window.showErrorMessage(`PlantUML error: ${msg}`, { modal: true });
  }
}

async function exportMermaid(source: string, context: vscode.ExtensionContext): Promise<void> {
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

  panel.webview.onDidReceiveMessage(async (msg) => {
    if (msg.type === 'ready') {
      panel.webview.postMessage({ type: 'render', source });
      return;
    }

    if (msg.type === 'png') {
      panel.dispose();
      const dataUrl: string = msg.data;
      const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
      await savePng(Buffer.from(base64, 'base64'));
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
