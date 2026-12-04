let previousPage;

export function animatePageChange(canvas, view, identity) {
  const index = window.navigation?.currentEntry?.index;
  if (canvas && previousPage?.identity === identity && previousPage.view !== view) {
    canvas.dataset.pageMotion = index < previousPage.index ? 'back' : 'forward';
  }
  previousPage = canvas ? { index, view, identity } : undefined;
}

export function animateActionFeedback(control) {
  if (!control || control.getAttribute('aria-pressed') === 'false'
      || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const mark = control.querySelector('.icon') || control;
  const style = getComputedStyle(mark);
  mark.animate([{ scale: '.92' }, { scale: '1.12', offset: .62 }, { scale: '1' }], {
    duration: parseFloat(style.getPropertyValue('--motion-panel')) || 180,
    easing: style.getPropertyValue('--ease-arrive').trim() || 'ease-out',
  });
}
