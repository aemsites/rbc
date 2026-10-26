import { createElement } from '../../utils/dom.js';

const IMPORT_MAP = {
  imports: {
    'da-lit': 'https://da.live/deps/lit/dist/index.js',
    'da-y-wrapper': 'https://da.live/deps/da-y-wrapper/dist/index.js',
  },
};

const ref = new URLSearchParams(window.location.search).get('quick-edit');

if (ref && ref !== 'on' && ref !== 'local' && /^[a-z0-9-]+$/.test(ref)) {
  if (!document.querySelector('script[type="importmap"]')) {
    document.head.append(createElement('script', { type: 'importmap' }, JSON.stringify(IMPORT_MAP)));
  }
  import(`https://${ref}--da-nx--adobe.aem.live/nx/public/plugins/quick-edit/quick-edit-init.js`);
}
