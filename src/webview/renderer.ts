import mermaid from 'mermaid';

const vscode = acquireVsCodeApi();

function setStatus(text: string) {
  const el = document.getElementById('status');
  if (el) el.textContent = text;
}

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

window.addEventListener('message', async (event) => {
  const msg = event.data;
  if (msg.type !== 'render') return;

  const source: string = msg.source;
  const format: 'png' | 'svg' = msg.format ?? 'png';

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

    const img = new Image();
    const svgBlob = new Blob([normalizedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const svgUrl = URL.createObjectURL(svgBlob);

    img.onload = () => {
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        vscode.postMessage({ type: 'error', message: 'Canvas context unavailable.' });
        return;
      }

      ctx.scale(scale, scale);
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      URL.revokeObjectURL(svgUrl);

      const dataUrl = canvas.toDataURL('image/png');
      vscode.postMessage({ type: 'png', data: dataUrl });
    };

    img.onerror = () => {
      URL.revokeObjectURL(svgUrl);
      vscode.postMessage({ type: 'error', message: 'Failed to load rendered SVG as image.' });
    };

    img.src = svgUrl;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    vscode.postMessage({ type: 'error', message });
  }
});

vscode.postMessage({ type: 'ready' });

declare function acquireVsCodeApi(): {
  postMessage(msg: unknown): void;
};
