import mermaid from 'mermaid';
import { createViewport } from './viewport';

const vscode = acquireVsCodeApi();

const viewport = createViewport();
let previewSource = '';
let previewSvg = '';
let previewWidth = 0;
let previewHeight = 0;
let renderCount = 0;

document.getElementById('btn-settings')?.addEventListener('click', () => {
  vscode.postMessage({ type: 'openSettings' });
});

document.getElementById('btn-save-svg')?.addEventListener('click', () => {
  if (previewSvg) vscode.postMessage({ type: 'saveSvg', data: previewSvg });
});

document.getElementById('btn-save-png')?.addEventListener('click', () => {
  if (previewSvg) svgToPng(previewSvg, previewWidth, previewHeight, (dataUrl) => {
    vscode.postMessage({ type: 'savePng', data: dataUrl });
  });
});

document.getElementById('theme-select')?.addEventListener('change', (e) => {
  if (previewSource) renderPreview(previewSource, (e.target as HTMLSelectElement).value);
});

// Mermaid v11 often emits width="100%" which gives naturalWidth=0 in Chrome.
// Parse the viewBox to get real pixel dimensions and set them explicitly.
function normalizeSvg(svgText: string): { svg: string; width: number; height: number } {
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  const el = doc.documentElement;

  let width = 0;
  let height = 0;

  const vb = el.getAttribute('viewBox');
  if (vb) {
    const parts = vb.trim().split(/[\s,]+/).map(Number);
    width = parts[2];
    height = parts[3];
  }

  if (!width) width = parseFloat(el.getAttribute('width') || '0') || 400;
  if (!height) height = parseFloat(el.getAttribute('height') || '0') || 300;

  el.setAttribute('width', String(width));
  el.setAttribute('height', String(height));

  return { svg: new XMLSerializer().serializeToString(el), width, height };
}

function svgToPng(svgText: string, width: number, height: number, onDone: (dataUrl: string) => void) {
  const img = new Image();
  const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  img.onload = () => {
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) { URL.revokeObjectURL(url); return; }
    ctx.scale(scale, scale);
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    URL.revokeObjectURL(url);
    onDone(canvas.toDataURL('image/png'));
  };
  img.onerror = () => URL.revokeObjectURL(url);
  img.src = url;
}

async function renderPreview(source: string, theme: string) {
  const renderId = `mermaid-export-${++renderCount}`;
  try {
    mermaid.initialize({
      startOnLoad: false,
      htmlLabels: false,
      securityLevel: 'loose',
      theme: theme as 'default' | 'base' | 'dark' | 'forest' | 'neutral' | 'neo' | 'neo-dark',
    });
    const { svg } = await mermaid.render(renderId, source);
    const { svg: normalizedSvg, width, height } = normalizeSvg(svg);
    previewSvg = normalizedSvg;
    previewWidth = width;
    previewHeight = height;
    const status = document.getElementById('status');
    if (status) status.style.display = 'none';

    const parsed = new DOMParser().parseFromString(normalizedSvg, 'image/svg+xml').documentElement;
    const node = document.importNode(parsed, true);
    if (viewport) {
      viewport.setContent(node, width, height);
    } else {
      const target = document.getElementById('render-target');
      if (target) target.replaceChildren(node);
    }

    const toolbar = document.getElementById('toolbar');
    if (toolbar) toolbar.style.display = 'flex';
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    vscode.postMessage({ type: 'error', message });
  }
}

window.addEventListener('message', async (event) => {
  const msg = event.data;
  if (msg.type !== 'render') return;

  const source: string = msg.source;
  const format: 'png' | 'svg' | 'preview' = msg.format ?? 'png';

  if (format === 'preview') {
    previewSource = source;
    const sel = document.getElementById('theme-select') as HTMLSelectElement | null;
    if (sel) sel.value = msg.theme ?? 'default';
    await renderPreview(source, msg.theme ?? 'default');
    return;
  }

  try {
    mermaid.initialize({
      startOnLoad: false,
      htmlLabels: false,
      securityLevel: 'loose',
      theme: (msg.theme ?? 'default') as 'default' | 'base' | 'dark' | 'forest' | 'neutral' | 'neo' | 'neo-dark',
    });

    const { svg } = await mermaid.render('mermaid-export', source);
    const { svg: normalizedSvg, width, height } = normalizeSvg(svg);

    if (format === 'svg') {
      vscode.postMessage({ type: 'svg', data: normalizedSvg });
      return;
    }

    svgToPng(normalizedSvg, width, height, (dataUrl) => {
      vscode.postMessage({ type: 'png', data: dataUrl });
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    vscode.postMessage({ type: 'error', message });
  }
});

vscode.postMessage({ type: 'ready' });

declare function acquireVsCodeApi(): {
  postMessage(msg: unknown): void;
};
