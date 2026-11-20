// eslint-disable-next-line import/no-unresolved
import { setConfig } from 'https://da.live/nx2/scripts/nx.js';

// nx-picker draws its chevron with a same-origin-only <use>, so its icon is served from here
await setConfig({ codeBase: new URL('.', import.meta.url).href.replace(/\/$/, '') });
// eslint-disable-next-line import/no-unresolved
await import('https://da.live/nx2/blocks/shared/picker/picker.js');
