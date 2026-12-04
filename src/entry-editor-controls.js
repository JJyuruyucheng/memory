import { mountFileDrop } from './file-drop.js';

export function mountEntryBody(container) {
  const textarea = container.querySelector('textarea');
  const grip = container.querySelector('.body-resize');
  const dialog = container.closest('.editor-dialog');
  const viewport = window.visualViewport;
  const controller = new AbortController();
  const { signal } = controller;
  let manualHeight = 0;
  let contentHeight = 0;
  let drag;

  function applyHeight() {
    textarea.style.height = `${Math.max(manualHeight, contentHeight)}px`;
  }
  function fitBody() {
    textarea.style.height = '';
    const style = getComputedStyle(textarea);
    const border = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
    contentHeight = textarea.scrollHeight + border;
    applyHeight();
  }

  // Mobile keyboards may shrink only the visible viewport, leaving the modal's layout viewport unchanged.
  function fitViewport() {
    const layoutHeight = document.documentElement.clientHeight;
    if (viewport.scale !== 1 || viewport.height >= layoutHeight) {
      for (const property of ['height', 'top', 'bottom']) dialog.style.removeProperty(`--editor-viewport-${property}`);
      return;
    }
    dialog.style.setProperty('--editor-viewport-height', `${viewport.height}px`);
    dialog.style.setProperty('--editor-viewport-top', `${viewport.offsetTop}px`);
    dialog.style.setProperty('--editor-viewport-bottom', `${Math.max(0, layoutHeight - viewport.height - viewport.offsetTop)}px`);
  }

  if (dialog && viewport) {
    fitViewport();
    viewport.addEventListener('resize', fitViewport, { signal });
    viewport.addEventListener('scroll', fitViewport, { signal });
  }
  textarea.addEventListener('input', fitBody, { signal });
  grip.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    grip.setPointerCapture(event.pointerId);
    drag = { pointerId: event.pointerId, y: event.clientY, height: textarea.offsetHeight };
    event.preventDefault();
  }, { signal });
  grip.addEventListener('pointermove', event => {
    if (drag?.pointerId !== event.pointerId) return;
    manualHeight = Math.max(0, drag.height + event.clientY - drag.y);
    applyHeight();
  }, { signal });
  grip.addEventListener('lostpointercapture', () => { drag = null; }, { signal });
  grip.addEventListener('keydown', event => {
    const delta = event.key === 'ArrowDown' ? 26 : event.key === 'ArrowUp' ? -26 : 0;
    if (!delta) return;
    event.preventDefault();
    manualHeight = Math.max(0, textarea.offsetHeight + delta);
    applyHeight();
  }, { signal });

  fitBody();
  let width = container.clientWidth;
  const observer = new ResizeObserver(() => {
    const currentWidth = container.clientWidth;
    if (width === currentWidth) return;
    width = currentWidth;
    fitBody();
  });
  observer.observe(container);
  return () => {
    observer.disconnect();
    controller.abort();
  };
}

export function mountEntryUpload(dropzone, addFiles) {
  const input = dropzone.querySelector('input[type=file]');
  const controller = new AbortController();
  const { signal } = controller;

  input.addEventListener('change', () => {
    addFiles(Array.from(input.files));
    input.value = '';
  }, { signal });
  mountFileDrop(dropzone, addFiles, { signal });
  return () => controller.abort();
}
