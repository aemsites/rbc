import { createElement } from '../../utils/dom.js';

const IMPORT_MAP = {
  imports: {
    'da-lit': 'https://da.live/deps/lit/dist/index.js',
    'da-y-wrapper': 'https://da.live/deps/da-y-wrapper/dist/index.js',
  },
};

/**
 * Maps ?quick-edit=<value> to a da-nx origin; `on` stays with the preview proxy's copy.
 * @param {string|null} ref the quick-edit param value
 * @returns {string|null} the origin to load quick-edit from, or null to leave it to the proxy
 */
export function quickEditOrigin(ref) {
  if (ref === 'local') return 'http://localhost:6456';
  if (!ref || ref === 'on' || !/^[a-z0-9-]+$/.test(ref)) return null;
  return `https://${ref}--da-nx--adobe.aem.live`;
}

export default async function init(loadPage) {
  const origin = quickEditOrigin(new URLSearchParams(window.location.search).get('quick-edit'));
  if (!origin) return;
  if (!document.querySelector('script[type="importmap"]')) {
    document.head.append(createElement('script', { type: 'importmap' }, JSON.stringify(IMPORT_MAP)));
  }
  const { default: loadQuickEdit } = await import(`${origin}/nx/public/plugins/quick-edit/quick-edit.js`);
  loadQuickEdit({}, loadPage);
}
