const config = {
  data: [
    {
      page: '/personal', slot: 'prospect-test', audience: '', 'stage-agent': 'a-pt', variants: 'B: prospect',
    },
    {
      page: '/personal, /fr/personal', slot: 'hero', audience: 'nba_cards', 'stage-agent': 'a-cards', variants: 'B: nba-cards-{pid}',
    },
    {
      page: '/personal', slot: 'hero', audience: 'prospect_student', 'stage-agent': 'a-ps', variants: 'B: student, C: student',
    },
    {
      page: '/personal', slot: 'tiles', audience: 'potential_student', 'stage-agent': 'a-tiles', variants: 'B: {segment}-offer-driven',
    },
    {
      page: '/bank-accounts', slot: 'hero', audience: 'student', agent: 'a-other',
    },
    {
      page: '/personal', slot: 'hero', audience: 'international_student', 'stage-agent': 'a-intl',
    },
  ],
};

const flush = () => new Promise((resolve) => { setTimeout(resolve, 0); });

test('offers each audience its arms from the sheet, filled in for that visitor', async () => {
  window.history.replaceState({}, '', '/personal');
  document.body.innerHTML = '<main><div data-pzn-slot="hero"></div></main>';
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => config }));
  try {
    const { default: toggle } = await import('../../../tools/pzn-preview/pzn-preview.js');
    expect(toggle()).toBe(true);
    await flush();
    const root = document.getElementById('pzn-preview').shadowRoot;
    const { audience, detail, variant } = root.querySelector('form').elements;
    const options = () => [...variant.options].map((o) => [o.value, o.textContent]);

    expect([...audience.options].map((o) => o.value)).toEqual(['', 'nba_cards', 'international_student', 'prospect_student', 'potential_student']);
    expect([...audience.querySelectorAll('optgroup')].map((g) => [g.label, g.textContent]))
      .toEqual([['Existing clients', 'nba cardsinternational student'], ['Confirmed prospects', 'student'], ['Potential prospects', 'student']]);
    expect(options()).toEqual([['', 'As Conductrics decides']]);

    audience.value = 'nba_cards';
    audience.dispatchEvent(new Event('change'));
    expect(detail.value).toBe('IAV');
    expect(options()).toEqual([['', 'As Conductrics decides'], ['a-cards:B', 'B: nba-cards-iav']]);

    detail.value = 'MC4';
    detail.dispatchEvent(new Event('input'));
    expect(options()[1]).toEqual(['a-cards:B', 'B: nba-cards-mc4']);

    audience.value = 'prospect_student';
    audience.dispatchEvent(new Event('change'));
    // the page has no tiles slot, so its arms aren't offered and its agent isn't asked
    expect(options()).toEqual([['', 'As Conductrics decides'], ['a-ps:B', 'B, C: student']]);
    expect([...root.querySelectorAll('.pzn-agents tbody td:last-child')].map((c) => c.textContent))
      .toEqual(['', '', '', 'slot not on this page', '']);
    const agents = [...root.querySelectorAll('.pzn-agents tbody code')].map((c) => c.textContent);
    expect(agents).toEqual(['a-pt', 'a-cards', 'a-ps', 'a-tiles', 'a-intl']);

    expect(root.querySelector('.pzn-agents').open).toBe(true);
    // the worker link opens what this page previews, not just the visitor
    window.history.replaceState({}, '', '/personal?pzn-variant=hero:student');
    const worker = root.querySelector('.pzn-worker');
    worker.addEventListener('click', (event) => event.preventDefault());
    worker.click();
    const opened = new URL(worker.href);
    expect(opened.origin).toBe('https://rbc-pzn-stage.aem-poc-lab.workers.dev');
    // a confirmed prospect is RBC's cookie segment as is; a potential one carries the engine's -p
    expect(opened.searchParams.get('pzn-segment')).toBe('student');
    // the stage link decides again rather than showing this page's fragments regardless
    expect(opened.searchParams.has('pzn-variant')).toBe(false);
    // a variant stands in for its agent's pick, so the worker's consent and audience rules apply
    root.querySelector('form').elements.variant.value = 'a-ps:B';
    worker.click();
    expect(atob(new URL(worker.href).searchParams.get('c-conductrics-preview'))).toBe('a-ps:B');
    root.querySelector('form').elements.variant.value = '';
    audience.value = 'potential_student';
    audience.dispatchEvent(new Event('change'));
    worker.click();
    expect(new URL(worker.href).searchParams.get('pzn-segment')).toBe('student-p');
    // a client audience goes to the worker as RBC's own segment value, with hyphens
    audience.value = 'international_student';
    audience.dispatchEvent(new Event('change'));
    worker.click();
    expect(new URL(worker.href).searchParams.get('pzn-model')).toBe('HqHFUELLCdXm:default,AGrQuIjdEunH:international-student');
    root.querySelector('[name="minimize"]').click();
    const host = document.getElementById('pzn-preview');
    expect(host.hasAttribute('data-minimized')).toBe(true);
    expect(root.querySelector('.pzn-pill').textContent).toBe('Personalization');
    expect(JSON.parse(sessionStorage.getItem('pzn-preview-state')).minimized).toBe(true);
    // the sidekick button expands a minimized panel rather than closing it
    expect(toggle()).toBe(true);
    expect(host.hasAttribute('data-minimized')).toBe(false);
    root.querySelector('[name="minimize"]').click();
    root.querySelector('[name="expand"]').click();
    expect(host.hasAttribute('data-minimized')).toBe(false);

    expect(toggle()).toBe(false);
  } finally {
    global.fetch = originalFetch;
  }
});

test('an IP asks the worker to send an unknown visitor to the Prospect Engine', async () => {
  window.history.replaceState({}, '', '/personal');
  document.body.innerHTML = '<main><div data-pzn-slot="hero"></div><div data-pzn-slot="tiles"></div></main>';
  const chain = {
    data: [
      ...config.data,
      {
        page: '/personal', slot: 'prospect-engine', audience: '', 'stage-agent': 'a-gate', variants: 'B: engine',
      },
    ],
  };
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => chain }));
  try {
    const { default: toggle } = await import('../../../tools/pzn-preview/pzn-preview.js');
    expect(toggle()).toBe(true);
    await flush();
    const root = document.getElementById('pzn-preview').shadowRoot;
    const { audience, ip, variant } = root.querySelector('form').elements;
    const options = () => [...variant.options].map((o) => [o.value, o.textContent]);
    const shown = () => [...root.querySelectorAll('.pzn-ip')].every((el) => !el.hidden);
    expect(shown()).toBe(true);

    expect(options()).toEqual([['', 'As Conductrics decides']]);
    ip.value = ' 99.230.4.1 ';
    ip.dispatchEvent(new Event('input'));
    // an IP turns the visitor into whichever potential prospect the engine says, so those arms show
    expect(options()).toEqual([['', 'As Conductrics decides'], ['a-tiles:B', 'student · B: student-offer-driven']]);
    const worker = root.querySelector('.pzn-worker');
    worker.addEventListener('click', (event) => event.preventDefault());
    worker.click();
    expect(new URL(worker.href).searchParams.get('pzn-ip')).toBe('99.230.4.1');

    audience.value = 'prospect_student';
    audience.dispatchEvent(new Event('change'));
    expect(shown()).toBe(false);
    worker.click();
    expect(new URL(worker.href).searchParams.has('pzn-ip')).toBe(false);
    expect(toggle()).toBe(false);
  } finally {
    global.fetch = originalFetch;
  }
});

test('shows whether the visitor consented and how each call went', async () => {
  window.history.replaceState({}, '', '/personal?pzn-variant=');
  document.body.innerHTML = '<main><div data-pzn-slot="hero"></div></main>';
  sessionStorage.setItem('pzn-preview-state', JSON.stringify({
    trace: {
      consent: '0', consented: false, region: 'QC', stages: [{ name: 'conductrics', status: 'ok', ms: 80 }],
    },
  }));
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => config }));
  try {
    const { default: toggle } = await import('../../../tools/pzn-preview/pzn-preview.js');
    expect(toggle()).toBe(true);
    await flush();
    const root = document.getElementById('pzn-preview').shadowRoot;
    const rows = [...root.querySelectorAll('.pzn-result dt')]
      .map((dt) => [dt.textContent, dt.nextElementSibling.textContent]);
    expect(rows).toEqual(expect.arrayContaining([
      ['Consent', 'not given · region QC'],
      ['Calls', 'conductrics: ok (80 ms)'],
    ]));
    expect(toggle()).toBe(false);
  } finally {
    global.fetch = originalFetch;
    sessionStorage.clear();
  }
});

test('asks the worker with a string URL, since RBC wraps fetch and splits its first argument', async () => {
  window.history.replaceState({}, '', '/personal');
  document.body.innerHTML = '<main><div data-pzn-slot="hero"></div></main>';
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async (url) => {
    const [path] = url.split('?');
    return path === '/pzn-config.json'
      ? { ok: true, json: async () => config }
      : { status: 200, headers: { get: () => '{}' } };
  });
  try {
    const { default: toggle } = await import('../../../tools/pzn-preview/pzn-preview.js');
    expect(toggle()).toBe(true);
    await flush();
    const root = document.getElementById('pzn-preview').shadowRoot;
    root.querySelector('[name="check-all"]').click();
    for (let i = 0; i < 10; i += 1) await flush(); // eslint-disable-line no-await-in-loop
    expect(root.querySelector('.pzn-status').textContent).toBe('');
    expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('segment=student-p'), expect.anything());
    expect(toggle()).toBe(false);
  } finally {
    global.fetch = originalFetch;
  }
});
