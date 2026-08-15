import * as vscode from 'vscode';
import * as path from 'path';
import { renderPlantUml } from './plantuml';
import { MERMAID_THEMES, MermaidTheme, getPreviewHtml, getRendererHtml } from './preview-html';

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

      await preview(source, context);
    });

  const registerPreviewFromClipboard = () =>
    vscode.commands.registerCommand('diagramix.previewFromClipboard', async () => {
      const raw = (await vscode.env.clipboard.readText()).trim();
      if (!raw) {
        vscode.window.showErrorMessage('Clipboard is empty. Copy a Mermaid or PlantUML diagram first.');
        return;
      }

      await preview(stripCodeFence(raw), context);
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
    registerPreviewFromClipboard(),
    chooseTheme,
  );
}

async function preview(source: string, context: vscode.ExtensionContext): Promise<void> {
  if (isPlantUml(source)) {
    await previewPlantUml(source, context);
  } else {
    previewMermaid(source, context);
  }
}

function isPlantUml(source: string): boolean {
  return source.trimStart().startsWith('@startuml');
}

/** Clipboard text copied from Markdown or a chat log is usually wrapped in a code fence. */
function stripCodeFence(text: string): string {
  const fenced = /^```[^\n]*\n([\s\S]*?)\n?```$/.exec(text.trim());
  return fenced ? fenced[1].trim() : text;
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

  panel.webview.html = getRendererHtml(rendererUri.toString());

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
  panel.webview.html = getPreviewHtml({ scriptUri: rendererUri.toString(), kind: 'mermaid' });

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

async function previewPlantUml(source: string, context: vscode.ExtensionContext): Promise<void> {
  try {
    const bytes = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'Rendering PlantUML...' },
      () => renderPlantUml(source, 'png')
    );
    const base64 = bytes.toString('base64');
    const panel = vscode.window.createWebviewPanel(
      'plantumlPreview',
      'Diagram Preview',
      vscode.ViewColumn.Beside,
      {
        enableScripts: true,
        localResourceRoots: [vscode.Uri.file(path.join(context.extensionPath, 'dist', 'webview'))],
      }
    );
    const viewerUri = panel.webview.asWebviewUri(
      vscode.Uri.file(path.join(context.extensionPath, 'dist', 'webview', 'plantuml-viewer.js'))
    );
    panel.webview.html = getPreviewHtml({
      scriptUri: viewerUri.toString(),
      kind: 'plantuml',
      imageSrc: `data:image/png;base64,${base64}`,
    });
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


export function deactivate() {}
