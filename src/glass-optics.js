const svgNamespace = 'http://www.w3.org/2000/svg';
const maxSurfaces = 2;
let nextFilterId = 0;

function createSvg(document, name, attributes) {
  const node = document.createElementNS(svgNamespace, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

// The worn rim of a rounded rectangle acts as a shallow lens. Encode its
// inward normals in red and green so the center samples the original backdrop.
function makeRimMap(canvas, context, width, height, radius) {
  canvas.width = width;
  canvas.height = height;
  const map = context.createImageData(width, height);
  const { data } = map;
  const halfWidth = width / 2, halfHeight = height / 2;
  const rim = Math.min(13, height / 4);
  for (let y = 0, offset = 0; y < height; y++) {
    const dy = y + .5 - halfHeight;
    const qy = Math.abs(dy) - halfHeight + radius;
    const oy = Math.max(0, qy);
    for (let x = 0; x < width; x++, offset += 4) {
      const dx = x + .5 - halfWidth;
      const qx = Math.abs(dx) - halfWidth + radius;
      const ox = Math.max(0, qx);
      const outside = Math.hypot(ox, oy);
      const depth = radius - outside - Math.min(0, Math.max(qx, qy));
      const amount = 116 * Math.max(0, 1 - depth / rim) ** 2;
      const nx = outside ? ox / outside : Number(qx >= qy);
      const ny = outside ? oy / outside : Number(qy > qx);
      data[offset] = 128 - Math.sign(dx) * nx * amount;
      data[offset + 1] = 128 - Math.sign(dy) * ny * amount;
      data[offset + 3] = 255;
    }
  }
  context.putImageData(map, 0, 0);
  return canvas.toDataURL('image/png');
}

function startGlass(container, selector, view) {
  const document = container.ownerDocument;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return () => {};
  const definitions = createSvg(document, 'svg', { class: 'glass-optics-definitions', width: '0', height: '0', 'aria-hidden': 'true', focusable: 'false' });
  const defs = createSvg(document, 'defs', {});
  definitions.append(defs);
  document.body.append(definitions);

  const surfaces = new Map(), recentMaps = new Map();
  const followsPointer = view.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  const events = new AbortController();
  const { signal } = events;

  function resizeSurface(target, surface) {
    const { clientWidth: width, clientHeight: height } = target;
    if (width <= 0 || height <= 0 || width > 640 || height > 120) {
      target.removeAttribute('data-glass-optics');
      return;
    }
    const radius = Math.min(width / 2, height / 2, parseFloat(view.getComputedStyle(target).borderTopLeftRadius) || 0);
    const key = [width, height, radius].join(':');
    if (surface.mapKey !== key) {
      if (!recentMaps.has(key)) {
        // Keep resizing and repeated app renders cheap without growing a long-lived image cache.
        if (recentMaps.size === 6) recentMaps.delete(recentMaps.keys().next().value);
        recentMaps.set(key, makeRimMap(canvas, context, width, height, radius));
      }
      surface.image.setAttribute('href', recentMaps.get(key));
      surface.image.setAttribute('width', width);
      surface.image.setAttribute('height', height);
      surface.filter.setAttribute('width', width);
      surface.filter.setAttribute('height', height);
      surface.mapKey = key;
    }
    target.setAttribute('data-glass-optics', '');
  }

  const resize = new view.ResizeObserver(entries => {
    for (const { target } of entries) {
      const surface = surfaces.get(target);
      if (surface) resizeSurface(target, surface);
    }
  });

  function attach(target) {
    const id = 'chaoxi-glass-rim-' + ++nextFilterId;
    const filter = createSvg(document, 'filter', {
      id, x: '0', y: '0', filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB',
    });
    const image = createSvg(document, 'feImage', { x: '0', y: '0', preserveAspectRatio: 'none', result: 'rimMap' });
    filter.append(image, createSvg(document, 'feDisplacementMap', {
      in: 'SourceGraphic', in2: 'rimMap', scale: '18', xChannelSelector: 'R', yChannelSelector: 'G',
    }));
    defs.append(filter);

    const layer = document.createElement('span');
    layer.className = 'glass-optics-layer';
    layer.setAttribute('aria-hidden', 'true');
    layer.style.setProperty('--glass-optics-filter', 'url("#' + id + '")');
    if (view.getComputedStyle(target).position === 'static') target.setAttribute('data-glass-optics-local', '');
    target.prepend(layer);

    let frame = 0, x, y;
    const stop = new AbortController();
    const resetLight = () => {
      if (frame) view.cancelAnimationFrame(frame);
      frame = 0;
      layer.style.removeProperty('--glass-light-x');
      layer.style.removeProperty('--glass-light-y');
    };
    target.addEventListener('pointermove', event => {
      if (!followsPointer.matches || event.pointerType === 'touch') return;
      x = event.clientX; y = event.clientY;
      if (frame) return;
      frame = view.requestAnimationFrame(() => {
        frame = 0;
        const rect = target.getBoundingClientRect();
        layer.style.setProperty('--glass-light-x', Math.min(100, Math.max(0, (x - rect.left) / rect.width * 100)) + '%');
        layer.style.setProperty('--glass-light-y', Math.min(100, Math.max(0, (y - rect.top) / rect.height * 100)) + '%');
      });
    }, { passive: true, signal: stop.signal });
    target.addEventListener('pointerleave', resetLight, { signal: stop.signal });
    followsPointer.addEventListener('change', resetLight, { signal: stop.signal });

    const surface = {
      filter, image,
      destroy() {
        stop.abort();
        resetLight();
        resize.unobserve(target);
        target.removeAttribute('data-glass-optics');
        target.removeAttribute('data-glass-optics-local');
        layer.remove();
        filter.remove();
      },
    };
    surfaces.set(target, surface);
    resizeSurface(target, surface);
    resize.observe(target);
  }

  function sync() {
    const targets = [...container.querySelectorAll(selector)]
      .filter(target => target.clientWidth > 0 && target.clientHeight > 0)
      .slice(0, maxSurfaces);
    for (const [target, surface] of surfaces) {
      if (targets.includes(target)) continue;
      surface.destroy();
      surfaces.delete(target);
    }
    for (const target of targets) if (!surfaces.has(target)) attach(target);
  }

  const appRenders = new view.MutationObserver(sync);
  // The app replaces its shell children when navigating or refreshing data.
  appRenders.observe(container, { childList: true });
  view.addEventListener('resize', sync, { passive: true, signal });
  sync();
  return () => {
    events.abort();
    appRenders.disconnect();
    resize.disconnect();
    for (const surface of surfaces.values()) surface.destroy();
    surfaces.clear();
    recentMaps.clear();
    definitions.remove();
  };
}

/** Mount a small optical layer over the CSS Glass theme, only while Glass is active. */
export function mountGlassOptics({
  container,
  selector = '.ui-theme-switch, .page-heading .compact-search',
} = {}) {
  const document = container?.ownerDocument;
  const view = document?.defaultView;
  if (!view?.ResizeObserver || !view.CSS?.supports('backdrop-filter', 'url("#glass")')) return () => {};
  // Gecko and WebKit can accept the URL syntax without applying the SVG rim.
  // Use the verified Chromium compositor path and leave CSS Glass elsewhere.
  const browser = view.navigator;
  const chromium = browser.userAgentData?.brands?.some(({ brand }) => brand === 'Chromium')
    ?? /\b(?:Chrome|Chromium)\/\d+/.test(browser.userAgent);
  if (!chromium) return () => {};
  const forcedColors = view.matchMedia('(forced-colors: active)');
  const lessTransparency = view.matchMedia('(prefers-reduced-transparency: reduce)');
  const events = new AbortController();
  const { signal } = events;
  let cleanup;
  function update() {
    const enabled = document.documentElement.dataset.uiTheme === 'glass' && !forcedColors.matches && !lessTransparency.matches;
    if (enabled && !cleanup) cleanup = startGlass(container, selector, view);
    else if (!enabled && cleanup) {
      cleanup();
      cleanup = null;
    }
  }
  document.addEventListener('ui-theme-change', update, { signal });
  forcedColors.addEventListener('change', update, { signal });
  lessTransparency.addEventListener('change', update, { signal });
  update();
  return () => { events.abort(); cleanup?.(); };
}
