import { readFileSync } from 'fs';
import { join } from 'path';

const PAGE = 'https://pzn--rbc--aemsites.aem.page/bank-accounts/chequing-accounts';
const WORKER = 'https://worker.example';

const config = {
  data: [
    {
      page: '/bank-accounts/chequing-accounts', slot: 'hero', audience: 'student', agent: 'a-prod', 'stage-agent': 'a-student', variants: 'B: student',
    },
    {
      page: '/bank-accounts/chequing-accounts', slot: 'hero', audience: 'prospect_student', agent: 'a-prod2', 'stage-agent': 'a-pstudent', variants: 'B: student',
    },
    {
      page: '/personal', slot: 'hero', audience: 'mass', agent: 'a-home', variants: 'B: default-b',
    },
  ],
};

const plain = '<div data-pzn-slot="hero" data-pzn-fragments="/fragments/pzn/pba-hero" data-pzn-senior="/fragments/pzn/pba-hero/senior"><p>Default</p></div>';

const traces = {
  'student-c': { profile: 'client:student', experiments: ['hero:a-student:B:ok'] },
  'student-p': { profile: 'prospect:prospect_student', experiments: ['hero:a-pstudent:A:no_selection'] },
};

function respond(url) {
  const target = new URL(url, PAGE);
  if (target.pathname === '/pzn-config.json') return { ok: true, json: async () => config };
  if (target.pathname.endsWith('.plain.html')) return { ok: true, text: async () => plain };
  const trace = traces[target.searchParams.get('segment')] || { profile: 'prospect:-', experiments: [] };
  return { ok: true, status: 200, headers: new Headers({ 'x-pzn-trace': JSON.stringify(trace) }) };
}

const flush = () => new Promise((resolve) => { setTimeout(resolve, 0); });

test('lists the page\'s agents, previews a variant and checks every audience on the worker', async () => {
  const html = readFileSync(join(__dirname, '../../../tools/pzn-preview/pzn-preview.html'), 'utf8');
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  window.history.replaceState({}, '', `/tools/pzn-preview/pzn-preview.html?referrer=${encodeURIComponent(PAGE)}&worker=${WORKER}`);
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async (url) => respond(url));
  Object.defineProperty(global.crypto, 'randomUUID', { value: () => 'test-vid', configurable: true });
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: jest.fn() }, configurable: true });

  try {
    await import('../../../tools/pzn-preview/pzn-preview.js');
    await flush();

    expect(document.querySelector('.pzn-status').textContent).toBe('');
    const audiences = [...document.querySelectorAll('[name="audience"] option')].map((o) => o.value);
    expect(audiences).toEqual(['', 'student', 'prospect_student']);
    const agents = [...document.querySelectorAll('.pzn-agents tbody code')].map((c) => c.textContent);
    expect(agents).toEqual(['a-student', 'a-pstudent']);
    const suggested = [...document.querySelectorAll('datalist option')].map((o) => o.value);
    expect(suggested).toEqual(['senior', 'student']);

    document.querySelector('[data-slot="hero"]').value = 'senior';
    document.querySelector('[name="audience"]').value = 'student';
    document.querySelector('[name="copy"]').click();
    await flush();
    const copied = new URL(navigator.clipboard.writeText.mock.calls[0][0]);
    expect(copied.origin + copied.pathname).toBe(`${WORKER}/bank-accounts/chequing-accounts`);
    expect(copied.searchParams.get('segment')).toBe('student-c');
    expect(copied.searchParams.get('pzn-variant')).toBe('hero:senior');
    expect(copied.searchParams.get('vid')).toBe('test-vid');

    document.querySelector('[name="check-all"]').click();
    await flush();
    await flush();
    const cells = [...document.querySelectorAll('[data-row]')];
    expect(cells.map((c) => c.textContent)).toEqual(['B (ok)', 'no selection']);
    expect(cells[1].className).toBe('pzn-bad');
    const asked = global.fetch.mock.calls
      .map(([url]) => String(url))
      .filter((u) => u.startsWith(WORKER));
    expect(asked.some((u) => u.includes('pzn-variant'))).toBe(false);
  } finally {
    global.fetch = originalFetch;
    document.body.replaceChildren();
  }
});
