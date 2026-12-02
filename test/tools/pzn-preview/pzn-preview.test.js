const config = {
  data: [
    {
      page: '/ca/en/personal', slot: 'prospect-test', audience: '', 'stage-agent': 'a-pt', variants: 'B: prospect',
    },
    {
      page: '/ca/en/personal, /ca/fr/personal', slot: 'hero', audience: 'nba_cards', 'stage-agent': 'a-cards', variants: 'B: nba-cards-{pid}',
    },
    {
      page: '/ca/en/personal', slot: 'hero', audience: 'prospect_student', 'stage-agent': 'a-ps', variants: 'B: student, C: student',
    },
    {
      page: '/ca/en/personal', slot: 'tiles', audience: 'potential_student', 'stage-agent': 'a-tiles', variants: 'B: {segment}-offer-driven',
    },
    {
      page: '/bank-accounts', slot: 'hero', audience: 'student', agent: 'a-other',
    },
    {
      page: '/ca/en/personal', slot: 'hero', audience: 'international_student', 'stage-agent': 'a-intl',
    },
  ],
};

const flush = () => new Promise((resolve) => { setTimeout(resolve, 0); });

// a preview remembers its visitor for the session, which would carry into the next test
beforeEach(() => sessionStorage.clear());

/** Clicks Preview on stage and returns the stage URL it opened. */
async function previewOnStage(root) {
  window.open = jest.fn();
  root.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
  await flush();
  expect(window.open).toHaveBeenLastCalledWith(expect.any(String), 'pzn-stage');
  return new URL(window.open.mock.calls.at(-1)[0]);
}

test('offers the agents that serve the chosen visitor, with their arms', async () => {
  window.history.replaceState({}, '', '/ca/en/personal');
  document.body.innerHTML = '<main><div data-pzn-slot="hero"></div></main>';
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => config }));
  try {
    const { default: toggle } = await import('../../../tools/pzn-preview/pzn-preview.js');
    expect(toggle()).toBe(true);
    await flush();
    const root = document.getElementById('pzn-preview').shadowRoot;
    const { audience, detail, variant } = root.querySelector('form').elements;
    const grouped = () => [...variant.querySelectorAll('optgroup')]
      .map((g) => [g.label, [...g.querySelectorAll('option')].map((o) => [o.value, o.textContent])]);

    expect([...audience.options].map((o) => o.value)).toEqual(['', 'nba_cards', 'international_student', 'prospect_student', 'potential_student']);
    expect([...audience.querySelectorAll('optgroup')].map((g) => [g.label, g.textContent]))
      .toEqual([['Existing clients', 'nba cardsinternational student'], ['Confirmed prospects', 'student'], ['Potential prospects', 'student']]);
    // an unknown visitor only meets the prospect chain
    expect(grouped()).toEqual([['prospect-test · everyone', [['a-pt:B', 'B: prospect']]]]);

    audience.value = 'nba_cards';
    audience.dispatchEvent(new Event('change'));
    expect(detail.value).toBe('IAV');
    expect(grouped()).toEqual([['hero · nba_cards', [['a-cards:B', 'B: nba-cards-iav']]]]);
    detail.value = 'MC4';
    detail.dispatchEvent(new Event('input'));
    expect(grouped()).toEqual([['hero · nba_cards', [['a-cards:B', 'B: nba-cards-mc4']]]]);

    // the page has no tiles slot, so that row isn't offered; one without variants isn't either
    audience.value = 'prospect_student';
    audience.dispatchEvent(new Event('change'));
    expect(grouped()).toEqual([['hero · prospect_student', [['a-ps:B', 'B: student'], ['a-ps:C', 'C: student']]]]);
    expect([...root.querySelectorAll('.pzn-agents tbody td:last-child')].map((c) => c.textContent))
      .toEqual(['', '', '', 'slot not on this page', '']);
    const agents = [...root.querySelectorAll('.pzn-agents tbody code')].map((c) => c.textContent);
    expect(agents).toEqual(['a-pt', 'a-cards', 'a-ps', 'a-tiles', 'a-intl']);

    // the agents table is long, so it waits to be opened
    expect(root.querySelector('.pzn-agents').open).toBe(false);
    // previews open on the stage worker, as a URL that names the visitor and decides again
    const opened = await previewOnStage(root);
    expect(`${opened.origin}${opened.pathname}`).toBe('https://rbc-pzn-stage.aem-poc-lab.workers.dev/ca/en/personal');
    // a confirmed prospect is RBC's cookie segment as is; a potential one carries the engine's -p
    expect(opened.searchParams.get('pzn-segment')).toBe('student');
    expect(opened.searchParams.get('pzn-vid')).toBeTruthy();
    expect(opened.searchParams.has('pzn-variant')).toBe(false);
    // a variant stands in for its agent's pick, so the worker's consent and audience rules apply
    variant.value = 'a-ps:B';
    expect(atob((await previewOnStage(root)).searchParams.get('c-conductrics-preview'))).toBe('a-ps:B');
    variant.value = '';
    audience.value = 'potential_student';
    audience.dispatchEvent(new Event('change'));
    expect((await previewOnStage(root)).searchParams.get('pzn-segment')).toBe('student-p');
    // a client audience goes to the worker as RBC's own segment value, with hyphens
    audience.value = 'international_student';
    audience.dispatchEvent(new Event('change'));
    expect((await previewOnStage(root)).searchParams.get('pzn-model')).toBe('HqHFUELLCdXm:default,AGrQuIjdEunH:international-student');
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
  window.history.replaceState({}, '', '/ca/en/personal');
  document.body.innerHTML = '<main><div data-pzn-slot="hero"></div><div data-pzn-slot="tiles"></div></main>';
  const chain = {
    data: [
      ...config.data,
      {
        page: '/ca/en/personal', slot: 'prospect-engine', audience: '', 'stage-agent': 'a-gate', variants: 'B: engine',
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
    const shown = () => [...root.querySelectorAll('.pzn-ip')].every((el) => !el.hidden);
    expect(shown()).toBe(true);

    const values = () => [...variant.options].map((o) => o.value);
    expect(values()).toEqual(['', 'a-pt:B', 'a-gate:B']);
    ip.value = ' 99.230.4.1 ';
    ip.dispatchEvent(new Event('input'));
    // the engine may make them a potential prospect; a pick applies only if its answer matches
    expect(values()).toEqual(['', 'a-pt:B', 'a-tiles:B', 'a-gate:B']);
    expect((await previewOnStage(root)).searchParams.get('pzn-ip')).toBe('99.230.4.1');

    audience.value = 'prospect_student';
    audience.dispatchEvent(new Event('change'));
    expect(shown()).toBe(false);
    expect((await previewOnStage(root)).searchParams.has('pzn-ip')).toBe(false);
    expect(toggle()).toBe(false);
  } finally {
    global.fetch = originalFetch;
  }
});

test('shows whether the visitor consented and how each call went, only once previewed', async () => {
  window.history.replaceState({}, '', '/ca/en/personal');
  document.body.innerHTML = '<main><div data-pzn-slot="hero"></div></main>';
  const trace = {
    consent: '0', consented: false, region: 'QC', stages: [{ name: 'conductrics', status: 'ok', ms: 80 }],
  };
  // an old decision would no longer match the form, so reopening the panel doesn't redraw it
  sessionStorage.setItem('pzn-preview-state', JSON.stringify({ trace }));
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async (url) => (url.startsWith('/ca/pzn-config.json')
    ? { ok: true, json: async () => config }
    : { status: 200, headers: { get: () => JSON.stringify(trace) } }));
  try {
    const { default: toggle } = await import('../../../tools/pzn-preview/pzn-preview.js');
    expect(toggle()).toBe(true);
    await flush();
    const root = document.getElementById('pzn-preview').shadowRoot;
    expect(root.querySelector('.pzn-result').hidden).toBe(true);
    await previewOnStage(root);
    await flush();
    expect(root.querySelector('.pzn-who').textContent).toContain('Consent not given · region QC');
    // each call is a line, and a share of the one-second budget
    expect([...root.querySelectorAll('.pzn-calls li')].map((li) => [...li.children].map((c) => c.textContent)))
      .toEqual([['Conductrics', 'ok', '80 ms']]);
    expect(root.querySelector('.pzn-budget-bar span').style.width).toBe('8%');
    expect(root.querySelector('.pzn-budget-total').textContent).toBe('80 ms of the 1 s budget');
    expect(root.querySelector('.pzn-current').hasAttribute('data-previewing')).toBe(true);
    expect(toggle()).toBe(false);
  } finally {
    global.fetch = originalFetch;
    sessionStorage.clear();
  }
});

test('asks the worker with a string URL, since RBC wraps fetch and splits its first argument', async () => {
  window.history.replaceState({}, '', '/ca/en/personal');
  document.body.innerHTML = '<main><div data-pzn-slot="hero"></div></main>';
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async (url) => {
    const [path] = url.split('?');
    return path === '/ca/pzn-config.json'
      ? { ok: true, json: async () => config }
      : { status: 200, headers: { get: () => '{"profile":"client:student","profileSource":"forced"}' } };
  });
  try {
    const { default: toggle } = await import('../../../tools/pzn-preview/pzn-preview.js');
    expect(toggle()).toBe(true);
    await flush();
    const root = document.getElementById('pzn-preview').shadowRoot;
    root.querySelector('[name="check-all"]').click();
    expect(root.querySelector('.pzn-agents [data-row] .pzn-spinner')).not.toBeNull();
    for (let i = 0; i < 10; i += 1) await flush(); // eslint-disable-line no-await-in-loop
    expect(root.querySelector('.pzn-status').dataset.tone).toBeUndefined();
    expect(root.querySelector('.pzn-agents .pzn-spinner')).toBeNull();
    expect(root.querySelector('.pzn-status').textContent).toBe('');
    expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('segment=student-p'), expect.anything());
    // the decision shows in the panel beside the stage tab it opened
    await previewOnStage(root);
    await flush();
    expect(root.querySelector('.pzn-who strong').textContent).toBe('client:student');
    expect(toggle()).toBe(false);
  } finally {
    global.fetch = originalFetch;
  }
});

test('offers Static and Express tabs on any page with slots, even outside the sheet', async () => {
  window.history.replaceState({}, '', '/ca/en/personal?utm_source=x&pzn-variant=hero:d2d');
  document.body.innerHTML = `<main><div data-pzn-slot="hero" data-pzn-hisa="/fragments/pzn/savings-hero/hisa"
    data-pzn-d2d="/fragments/pzn/savings-hero/d2d" data-pzn-decided data-pzn-applied="/fragments/pzn/savings-hero/d2d"></div>
    <div class="tabs sections"><a data-opens="all"></a></div></main>`;
  sessionStorage.setItem('c-conductrics-sels', 'a-express:D');
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ data: [] }) }));
  try {
    const { default: toggle } = await import('../../../tools/pzn-preview/pzn-preview.js');
    expect(toggle()).toBe(true);
    await flush();
    const root = document.getElementById('pzn-preview').shadowRoot;
    // no sheet rows, so the worker has nothing here: Static and Express only, Static first
    expect(root.querySelector('.pzn-status').textContent).toBe('');
    const tabs = () => [...root.querySelectorAll('[role="tab"]')].filter((t) => !t.hidden)
      .map((t) => [t.dataset.tab, t.getAttribute('aria-selected')]);
    expect(tabs()).toEqual([['static', 'true'], ['express', 'false']]);
    expect(root.querySelector('.pzn-static').hidden).toBe(false);
    expect(root.querySelector('.pzn-express').hidden).toBe(true);
    // its section tabs are never preselected, since the worker skips the page; the slot says
    // what this tab shows
    expect([...root.querySelectorAll('.pzn-slot-list li')].map((li) => [...li.children].slice(0, 2)
      .map((c) => c.textContent))).toEqual([['hero', '→ d2d']]);
    // a picker per slot from its section metadata, one for the tabs, each showing this tab's pick
    const pickers = () => [...root.querySelectorAll('.pzn-static-slots select')]
      .map((sel) => [sel.dataset.slot, sel.value, [...sel.options].map((o) => o.value)]);
    expect(pickers()).toEqual([['hero', 'd2d', ['', 'hisa', 'd2d']], ['tab', '', ['', 'all']]]);
    const [hero, tab] = root.querySelectorAll('.pzn-static-slots select');
    hero.value = 'hisa';
    hero.dispatchEvent(new Event('change'));
    expect(root.querySelector('.pzn-static-show').getAttribute('href')).toBe('/ca/en/personal?utm_source=x&pzn-variant=hero:hisa');
    tab.value = 'all';
    tab.dispatchEvent(new Event('change'));
    expect(root.querySelector('.pzn-static-show').getAttribute('href')).toBe('/ca/en/personal?utm_source=x&pzn-variant=hero:hisa,tab:all');
    // the Express tab, remembered for the session
    root.querySelector('[data-tab="express"]').click();
    expect(tabs()).toEqual([['static', 'false'], ['express', 'true']]);
    expect(root.querySelector('.pzn-static').hidden).toBe(true);
    expect(JSON.parse(sessionStorage.getItem('pzn-preview-state')).tab).toBe('express');
    // what Conductrics is forcing in this tab, and what the slot ended up with
    expect(root.querySelector('[name="express-agent"]').value).toBe('a-express');
    expect(root.querySelector('[name="express-arm"]').value).toBe('D');
    expect(root.querySelector('.pzn-express-status').textContent).toBe('Forcing a-express:D. Showing hero: d2d.');

    const agent = root.querySelector('[name="express-agent"]');
    const arm = root.querySelector('[name="express-arm"]');
    agent.value = 'a-OqKkAgzbwA';
    arm.value = 'f';
    arm.dispatchEvent(new Event('input'));
    const href = new URL(root.querySelector('.pzn-express-preview').href);
    expect(href.pathname).toBe('/ca/en/personal');
    expect(href.searchParams.get('utm_source')).toBe('x');
    expect(atob(href.searchParams.get('c-conductrics-preview'))).toBe('a-OqKkAgzbwA:F');
    expect(toggle()).toBe(false);
  } finally {
    global.fetch = originalFetch;
  }
});

test('lists the page\'s slots, then what the decision put in each', async () => {
  window.history.replaceState({}, '', '/ca/en/personal');
  document.body.innerHTML = `<main>
    <div data-pzn-slot="hero" data-pzn-student="/fragments/pzn/hero/student" data-pzn-prospect="/fragments/pzn/hero/prospect"></div>
    <div data-pzn-slot="tiles" data-pzn-fragments="/fragments/pzn/tiles/"></div>
    <div class="tabs sections"><a data-opens="default"></a><a data-opens="help-me-choose"></a></div>
    <div class="tabs vertical"><a data-opens="step-1"></a></div></main>`;
  const trace = {
    variants: { hero: 'prospect', tiles: 'prospect', tab: 'newcomer' },
    missing: ['/fragments/pzn/tiles/prospect'],
    at: { page: 29 },
  };
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async (url) => (url.startsWith('/ca/pzn-config.json')
    ? { ok: true, json: async () => config }
    : { status: 200, headers: { get: () => JSON.stringify(trace) } }));
  Object.assign(navigator, { clipboard: { writeText: jest.fn() } });
  try {
    const { default: toggle } = await import('../../../tools/pzn-preview/pzn-preview.js');
    expect(toggle()).toBe(true);
    await flush();
    const root = document.getElementById('pzn-preview').shadowRoot;
    const slots = () => [...root.querySelectorAll('.pzn-slot-list li')]
      .map((li) => [...li.children].map((c) => c.textContent));
    expect(slots()).toEqual([
      ['hero', '', 'student, prospect'],
      ['tiles', '', 'folder /fragments/pzn/tiles'],
      ['tab', '', 'tabs default, help-me-choose'],
    ]);
    // each fragment opens in DA's editor, a folder in its listing
    expect([...root.querySelectorAll('.pzn-slot-about a')].map((a) => a.href)).toEqual([
      'https://da.live/edit#/aemsites/rbc/fragments/pzn/hero/student',
      'https://da.live/edit#/aemsites/rbc/fragments/pzn/hero/prospect',
      'https://da.live/#/aemsites/rbc/fragments/pzn/tiles',
    ]);
    // every sheet row's slot is on this page
    expect(root.querySelector('.pzn-unslotted').hidden).toBe(true);
    // the worker decides every slot of a page in the sheet, so Express has nothing to fill
    expect([...root.querySelectorAll('[role="tab"]')].filter((t) => !t.hidden).map((t) => t.dataset.tab))
      .toEqual(['server', 'static']);

    // only the window scrolls, so a carousel holding the slot keeps its place
    Element.prototype.animate = jest.fn(() => ({}));
    Element.prototype.scrollIntoView = jest.fn();
    window.scrollTo = jest.fn();
    root.querySelector('.pzn-slot-list button').click();
    expect(window.scrollTo).toHaveBeenCalled();
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
    expect(Element.prototype.animate).toHaveBeenCalled();

    const opened = await previewOnStage(root);
    await flush();
    expect(slots().map(([name, outcome]) => [name, outcome])).toEqual([
      ['hero', '→ prospect'],
      ['tiles', 'no prospect fragment, shows default'],
      ['tab', 'no tab for "newcomer", shows default'],
    ]);
    const copyReport = root.querySelector('[name="copy-decision"]');
    copyReport.click();
    await flush();
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(`Stage URL: ${opened.href}\nDecision:\n${JSON.stringify({ ...trace, at: { page: '29 ms' } }, null, 2)}`);
    // the button itself confirms, then goes back
    expect(copyReport.textContent).toBe('Copied');
    expect(copyReport.querySelector('svg')).not.toBeNull();
    jest.useFakeTimers();
    copyReport.click();
    await Promise.resolve();
    await Promise.resolve();
    jest.advanceTimersByTime(2000);
    jest.useRealTimers();
    expect(copyReport.textContent).toBe('Copy for bug report');

    // the pick outlasts the panel
    const theme = root.querySelector('[name="theme"]');
    expect(theme.getAttribute('aria-label')).toBe('Switch to dark theme');
    theme.click();
    expect(document.getElementById('pzn-preview').dataset.theme).toBe('dark');
    expect(theme.getAttribute('aria-label')).toBe('Switch to light theme');
    expect(toggle()).toBe(false);
    expect(toggle()).toBe(true);
    expect(document.getElementById('pzn-preview').dataset.theme).toBe('dark');
    expect(toggle()).toBe(false);
  } finally {
    global.fetch = originalFetch;
    localStorage.clear();
  }
});

test('warns when the sheet targets a slot the page doesn\'t have', async () => {
  window.history.replaceState({}, '', '/ca/en/personal');
  // like chequing-accounts: section tabs, but no tab row and no Help me choose tab to preselect
  document.body.innerHTML = `<main><div data-pzn-slot="hero"></div>
    <div class="tabs sections"><a data-opens="all"></a><a data-opens="student"></a></div></main>`;
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => config }));
  try {
    const { default: toggle } = await import('../../../tools/pzn-preview/pzn-preview.js');
    expect(toggle()).toBe(true);
    await flush();
    const root = document.getElementById('pzn-preview').shadowRoot;
    expect(root.querySelector('.pzn-unslotted').hidden).toBe(false);
    expect(root.querySelector('.pzn-unslotted').textContent).toMatch(/rows for tiles, but this page has no such slot/);
    expect([...root.querySelectorAll('.pzn-slot-list li > button')].map((b) => b.textContent)).toEqual(['hero']);
    expect(toggle()).toBe(false);
  } finally {
    global.fetch = originalFetch;
  }
});

test('offers Express on a page in the sheet when a slot is left to Express', async () => {
  window.history.replaceState({}, '', '/ca/en/personal');
  document.body.innerHTML = '<main><div data-pzn-slot="tiles" data-pzn-fragments="/fragments/pzn/tiles"></div><div data-pzn-slot="promo" data-pzn-fragments="/fragments/pzn/promo"></div></main>';
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => config }));
  try {
    const { default: toggle } = await import('../../../tools/pzn-preview/pzn-preview.js');
    expect(toggle()).toBe(true);
    await flush();
    const root = document.getElementById('pzn-preview').shadowRoot;
    // tiles is the sheet's, but promo isn't, so Express can fill it
    expect([...root.querySelectorAll('[role="tab"]')].filter((tab) => !tab.hidden).map((tab) => tab.dataset.tab))
      .toEqual(['server', 'static', 'express']);
    expect(toggle()).toBe(false);
  } finally {
    global.fetch = originalFetch;
  }
});

test('offers a folder slot every fragment name the sheet can produce, to show without the worker', async () => {
  window.history.replaceState({}, '', '/ca/en/personal');
  document.body.innerHTML = '<main><div data-pzn-slot="tiles" data-pzn-fragments="/fragments/pzn/tiles"></div></main>';
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => config }));
  try {
    const { default: toggle } = await import('../../../tools/pzn-preview/pzn-preview.js');
    expect(toggle()).toBe(true);
    await flush();
    const root = document.getElementById('pzn-preview').shadowRoot;
    // a page in the sheet, on a site with a stage worker, starts on Server side; a folder slot
    // is the worker's, so there's no Express tab
    expect([...root.querySelectorAll('[role="tab"]')].filter((t) => !t.hidden)
      .map((t) => [t.dataset.tab, t.getAttribute('aria-selected')]))
      .toEqual([['server', 'true'], ['static', 'false']]);
    expect(root.querySelector('.pzn-server').hidden).toBe(false);
    const tiles = root.querySelector('.pzn-static-slots select');
    // the tiles row's names for its audience, and the prospect test's banner, which fills any slot
    expect([...tiles.options].map((o) => o.value)).toEqual(['', 'prospect', 'student-offer-driven']);
    tiles.value = 'student-offer-driven';
    tiles.dispatchEvent(new Event('change'));
    expect(root.querySelector('.pzn-static-show').getAttribute('href')).toBe('/ca/en/personal?pzn-variant=tiles:student-offer-driven');
    expect(toggle()).toBe(false);
  } finally {
    global.fetch = originalFetch;
  }
});

test('a preview date reaches Static and Server side, and starts from the page\'s own', async () => {
  window.history.replaceState({}, '', '/ca/en/personal?countdown-date=2027-02-27');
  document.body.innerHTML = '<main><div data-pzn-slot="hero" data-pzn-hisa="/fragments/hisa"></div></main>';
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => config }));
  try {
    const { default: toggle } = await import('../../../tools/pzn-preview/pzn-preview.js');
    expect(toggle()).toBe(true);
    await flush();
    const root = document.getElementById('pzn-preview').shadowRoot;
    const date = root.querySelector('[name="preview-date"]');
    expect(date.value).toBe('2027-02-27');
    expect((await previewOnStage(root)).searchParams.get('countdown-date')).toBe('2027-02-27');

    root.querySelector('[data-tab="static"]').click();
    const show = () => root.querySelector('.pzn-static-show').getAttribute('href');
    date.value = '2027-03-01';
    date.dispatchEvent(new Event('change'));
    // a date alone is worth showing; picking a fragment keeps it
    expect(show()).toBe('/ca/en/personal?countdown-date=2027-03-01');
    const hero = root.querySelector('.pzn-static-slots select');
    hero.value = 'hisa';
    hero.dispatchEvent(new Event('change'));
    expect(show()).toBe('/ca/en/personal?pzn-variant=hero:hisa&countdown-date=2027-03-01');
    date.value = '';
    date.dispatchEvent(new Event('change'));
    expect(show()).toBe('/ca/en/personal?pzn-variant=hero:hisa');
    expect(toggle()).toBe(false);
  } finally {
    global.fetch = originalFetch;
  }
});
