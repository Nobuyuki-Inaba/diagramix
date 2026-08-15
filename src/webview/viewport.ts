// Zoom / pan / minimap engine shared by the Mermaid and PlantUML preview panels.
// Expects the DOM scaffold emitted by getPreviewHtml() in extension.ts:
//   #viewport > #canvas, #minimap > (#minimap-content, #minimap-rect)
//   toolbar buttons: #zoom-in #zoom-out #zoom-fit #zoom-reset #minimap-toggle, label #zoom-level

export interface ViewportController {
  /** Mount a rendered diagram (SVG element or <img>) at its natural pixel size. */
  setContent(node: Element, width: number, height: number): void;
  fit(): void;
}

const MIN_SCALE = 0.1;
const MAX_SCALE = 8;
const ZOOM_STEP = 1.25;
const MINIMAP_MAX = 170;
/** Keep at least this many pixels of the diagram inside the viewport when panning. */
const PAN_MARGIN = 60;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function createViewport(): ViewportController | null {
  const viewport = document.getElementById('viewport');
  const canvas = document.getElementById('canvas');
  if (!viewport || !canvas) return null;

  const minimap = document.getElementById('minimap');
  const minimapContent = document.getElementById('minimap-content');
  const minimapRect = document.getElementById('minimap-rect');
  const zoomLabel = document.getElementById('zoom-level');

  let scale = 1;
  let tx = 0;
  let ty = 0;
  let contentW = 0;
  let contentH = 0;
  let mapScale = 1;
  let minimapOn = true;

  function clampPan() {
    const vw = viewport!.clientWidth;
    const vh = viewport!.clientHeight;
    const w = contentW * scale;
    const h = contentH * scale;
    const loX = PAN_MARGIN - w;
    const hiX = vw - PAN_MARGIN;
    const loY = PAN_MARGIN - h;
    const hiY = vh - PAN_MARGIN;
    if (loX <= hiX) tx = clamp(tx, loX, hiX);
    if (loY <= hiY) ty = clamp(ty, loY, hiY);
  }

  function updateMinimap() {
    if (!minimap || !minimapRect) return;
    const vw = viewport!.clientWidth;
    const vh = viewport!.clientHeight;
    const overflows = contentW * scale > vw + 1 || contentH * scale > vh + 1;
    const visible = minimapOn && contentW > 0 && overflows;
    minimap.style.display = visible ? 'block' : 'none';
    if (!visible) return;
    minimapRect.style.left = `${(-tx / scale) * mapScale}px`;
    minimapRect.style.top = `${(-ty / scale) * mapScale}px`;
    minimapRect.style.width = `${(vw / scale) * mapScale}px`;
    minimapRect.style.height = `${(vh / scale) * mapScale}px`;
  }

  function apply() {
    canvas!.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
    if (zoomLabel) zoomLabel.textContent = `${Math.round(scale * 100)}%`;
    updateMinimap();
  }

  /** Zoom keeping the point (ax, ay) — viewport-local pixels — anchored in place. */
  function zoomTo(next: number, ax?: number, ay?: number) {
    const s = clamp(next, MIN_SCALE, MAX_SCALE);
    if (s === scale) return;
    const x = ax ?? viewport!.clientWidth / 2;
    const y = ay ?? viewport!.clientHeight / 2;
    tx = x - (x - tx) * (s / scale);
    ty = y - (y - ty) * (s / scale);
    scale = s;
    clampPan();
    apply();
  }

  function center() {
    tx = (viewport!.clientWidth - contentW * scale) / 2;
    ty = (viewport!.clientHeight - contentH * scale) / 2;
  }

  function fit() {
    const vw = viewport!.clientWidth;
    const vh = viewport!.clientHeight;
    if (!contentW || !contentH || !vw || !vh) return;
    // Shrink to fit, but never blow a small diagram up past 1:1.
    scale = clamp(Math.min(vw / contentW, vh / contentH) * 0.98, MIN_SCALE, 1);
    center();
    apply();
  }

  function actualSize() {
    scale = 1;
    center();
    clampPan();
    apply();
  }

  function buildMinimap(node: Element) {
    if (!minimap || !minimapContent) return;
    mapScale = Math.min(MINIMAP_MAX / contentW, MINIMAP_MAX / contentH, 1);
    const w = Math.max(1, Math.round(contentW * mapScale));
    const h = Math.max(1, Math.round(contentH * mapScale));
    minimap.style.width = `${w}px`;
    minimap.style.height = `${h}px`;
    // Keep the clone's id: Mermaid scopes its embedded <style> rules by root id.
    const clone = node.cloneNode(true) as HTMLElement;
    clone.setAttribute('draggable', 'false');
    clone.style.width = `${w}px`;
    clone.style.height = `${h}px`;
    clone.style.display = 'block';
    minimapContent.replaceChildren(clone);
  }

  function setContent(node: Element, width: number, height: number) {
    contentW = width || 1;
    contentH = height || 1;
    const el = node as HTMLElement;
    // Without this the browser's native image drag steals the pan gesture on <img>.
    el.setAttribute('draggable', 'false');
    el.style.width = `${contentW}px`;
    el.style.height = `${contentH}px`;
    el.style.maxWidth = 'none';
    el.style.display = 'block';
    canvas!.replaceChildren(el);
    canvas!.style.width = `${contentW}px`;
    canvas!.style.height = `${contentH}px`;
    buildMinimap(el);
    fit();
  }

  // --- drag to pan ---------------------------------------------------------
  let panning = false;
  let lastX = 0;
  let lastY = 0;

  viewport.addEventListener('pointerdown', (e) => {
    if (minimap && minimap.contains(e.target as Node)) return;
    e.preventDefault();
    panning = true;
    lastX = e.clientX;
    lastY = e.clientY;
    viewport.setPointerCapture(e.pointerId);
    viewport.classList.add('grabbing');
  });

  viewport.addEventListener('pointermove', (e) => {
    if (!panning) return;
    tx += e.clientX - lastX;
    ty += e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    clampPan();
    apply();
  });

  const endPan = (e: PointerEvent) => {
    if (!panning) return;
    panning = false;
    viewport.releasePointerCapture(e.pointerId);
    viewport.classList.remove('grabbing');
  };
  viewport.addEventListener('pointerup', endPan);
  viewport.addEventListener('pointercancel', endPan);

  // --- wheel: scroll to pan, Ctrl/Cmd+wheel to zoom (matches VS Code's image preview) ---
  viewport.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      const rect = viewport.getBoundingClientRect();
      zoomTo(scale * Math.exp(-e.deltaY * 0.002), e.clientX - rect.left, e.clientY - rect.top);
      return;
    }
    const step = e.deltaMode === 1 ? 16 : 1;
    if (e.shiftKey) {
      tx -= (e.deltaY || e.deltaX) * step;
    } else {
      tx -= e.deltaX * step;
      ty -= e.deltaY * step;
    }
    clampPan();
    apply();
  }, { passive: false });

  viewport.addEventListener('dblclick', (e) => {
    if (minimap && minimap.contains(e.target as Node)) return;
    const rect = viewport.getBoundingClientRect();
    zoomTo(scale * ZOOM_STEP, e.clientX - rect.left, e.clientY - rect.top);
  });

  // --- minimap navigation --------------------------------------------------
  if (minimap) {
    let jumping = false;
    const jump = (e: PointerEvent) => {
      const rect = minimap.getBoundingClientRect();
      const cx = (e.clientX - rect.left) / mapScale;
      const cy = (e.clientY - rect.top) / mapScale;
      tx = viewport.clientWidth / 2 - cx * scale;
      ty = viewport.clientHeight / 2 - cy * scale;
      clampPan();
      apply();
    };
    minimap.addEventListener('pointerdown', (e) => {
      jumping = true;
      minimap.setPointerCapture(e.pointerId);
      jump(e);
    });
    minimap.addEventListener('pointermove', (e) => {
      if (jumping) jump(e);
    });
    const endJump = (e: PointerEvent) => {
      if (!jumping) return;
      jumping = false;
      minimap.releasePointerCapture(e.pointerId);
    };
    minimap.addEventListener('pointerup', endJump);
    minimap.addEventListener('pointercancel', endJump);
  }

  // --- toolbar + keyboard --------------------------------------------------
  document.getElementById('zoom-in')?.addEventListener('click', () => zoomTo(scale * ZOOM_STEP));
  document.getElementById('zoom-out')?.addEventListener('click', () => zoomTo(scale / ZOOM_STEP));
  document.getElementById('zoom-fit')?.addEventListener('click', fit);
  document.getElementById('zoom-reset')?.addEventListener('click', actualSize);

  const minimapToggle = document.getElementById('minimap-toggle');
  minimapToggle?.addEventListener('click', () => {
    minimapOn = !minimapOn;
    minimapToggle.classList.toggle('off', !minimapOn);
    updateMinimap();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === '+' || e.key === '=') zoomTo(scale * ZOOM_STEP);
    else if (e.key === '-' || e.key === '_') zoomTo(scale / ZOOM_STEP);
    else if (e.key === '0') fit();
    else if (e.key === '1') actualSize();
    else return;
    e.preventDefault();
  });

  window.addEventListener('resize', () => {
    clampPan();
    apply();
  });

  return { setContent, fit };
}
