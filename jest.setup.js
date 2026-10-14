window.hlx = { codeBasePath: '' };

// CSS.escape polyfill — jsdom may not expose the CSS global
if (typeof CSS === 'undefined' || typeof CSS.escape !== 'function') {
  global.CSS = {
    escape: (value) => String(value).replace(/([^\w-])/g, '\\$1'),
  };
}

window.matchMedia = window.matchMedia || ((query) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener: () => {},
  removeListener: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => false,
}));
