// Runs in the PlantUML preview panel. PlantUML is rendered to PNG in the extension
// host, so this script only wires the toolbar and the shared zoom/pan/minimap viewport.
import { createViewport } from './viewport';

const vscode = acquireVsCodeApi();

document.getElementById('btn-settings')?.addEventListener('click', () => {
  vscode.postMessage({ type: 'openSettings' });
});

document.getElementById('btn-save-png')?.addEventListener('click', () => {
  vscode.postMessage({ type: 'savePng' });
});

document.getElementById('btn-save-svg')?.addEventListener('click', () => {
  vscode.postMessage({ type: 'saveSvg' });
});

const viewport = createViewport();
const image = document.getElementById('preview-image') as HTMLImageElement | null;

if (viewport && image) {
  const mount = () => {
    const status = document.getElementById('status');
    if (status) status.style.display = 'none';
    viewport.setContent(image, image.naturalWidth, image.naturalHeight);
  };
  if (image.complete && image.naturalWidth) {
    mount();
  } else {
    image.addEventListener('load', mount, { once: true });
  }
}

declare function acquireVsCodeApi(): {
  postMessage(msg: unknown): void;
};
