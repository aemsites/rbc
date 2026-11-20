import reportDecision from '../../utils/pzn-analytics.js';

const events = () => window.dataLayer.filter((e) => e.event);
const details = () => events().map((e) => e.details || e.event);
const modelResults = () => events().filter((e) => e.event === 'model_result')
  .map((e) => [e.details, e.model_output, e.model_status]);

beforeEach(() => {
  window.dataLayer = [];
  window.rbcDataLayerReady = true;
  window.rbcDataLayerQueue = [];
});

test('a Rules Engine client reports the client events, each model value and its impression', () => {
  reportDecision({
    mapper: 'pba',
    consent: { has: true, code: '0' },
    ga: '0',
    rules: 'ok',
    profile: {
      kind: 'client',
      lob: 'student',
      segment: 'student',
      pixo: 'pba',
      source: 'rules',
      model: { AGrQuIjdEunH: 'student', pIXOKGSsEcqf: 'pba' },
    },
    experiments: [{
      slot: 'hero', agent: 'a-student', arm: 'B', item: ['r', 'Student hero', 'Offer'], status: 'ok',
    }],
  });
  expect(details()).toEqual([
    'track - server-side - personalization granted',
    'track - server-side - retrieved ga client id',
    'conductrics_traits',
    'model_result - client - ucp - AGrQuIjdEunH',
    'model_result - client - ucp - pIXOKGSsEcqf',
    'experience_impression',
  ]);
  expect(events().find((e) => e.event === 'conductrics_traits').conductrics_traits).toEqual({
    visitorSegment: 'student-c', cltSeg: 1, segmentSource: 'direct', pIXOKGSsEcqf: 'pba',
  });
  expect(modelResults()[0]).toEqual(['model_result - client - ucp - AGrQuIjdEunH', 'student', 'treatment']);
  expect(events().at(-1)).toMatchObject({
    exp_variant_string: 'conductrics-a-student-B',
    conductrics_selection_policy: 'r',
    conductrics_agent_name: 'Student hero',
    conductrics_variation_name: 'Offer',
  });
});

test('a page in any family reports the same way, with no per-page code', () => {
  reportDecision({
    mapper: 'cards',
    consent: { has: true, code: '0' },
    ga: '0',
    rules: 'ok',
    profile: { kind: 'client', segment: 'mass', model: { HqHFUELLCdXm: 'nba_cards', nba_cards: 'IAV' } },
    experiments: [{
      slot: 'hero', agent: 'a-cards', arm: 'A', status: 'ok',
    }],
  });
  expect(modelResults()).toEqual([
    ['model_result - client - ucp - HqHFUELLCdXm', 'nba_cards', 'control'],
    ['model_result - client - ucp - nba_cards', 'IAV', 'control'],
  ]);
  expect(details()).toContain('experience_impression');
});

test('nested model answers report each of their values', () => {
  reportDecision({
    consent: { has: true, code: '0' },
    profile: {
      kind: 'client',
      source: 'rules',
      model: { HqHFUELLCdXm: 'nba_investments', nba_investments: { platform_product: 'DI_ETF' } },
    },
  });
  expect(modelResults().map(([d, o]) => [d, o])).toEqual([
    ['model_result - client - ucp - HqHFUELLCdXm', 'nba_investments'],
    ['model_result - client - ucp - nba_investments.platform_product', 'DI_ETF'],
  ]);
});

test('an engine prospect reports -p, the engine values, the strategy steps and the impression', () => {
  reportDecision({
    consent: { has: true, code: '0' },
    ga: '0',
    rules: 'null',
    pe: 'ok',
    profile: {
      kind: 'prospect', segment: 'student', source: 'pe', att1: 'feature', att2: 'fee',
    },
    strategy: [{ agent: 'a-pure', arm: 'A', status: 'ok' }, { agent: 'a-gate', arm: 'B', status: 'ok' }],
    experiments: [{
      slot: 'tiles', agent: 'a-tiles', arm: 'C', status: 'ok',
    }],
  });
  expect(events().find((e) => e.event === 'conductrics_traits').conductrics_traits).toEqual({
    visitorSegment: 'student-p', segmentSource: 'prospect', xVDyzSDAiclQ: 'feature', WgneDCQtAOzb: 'fee',
  });
  expect(details()).toContain('track - server-side - rules engine returned null');
  expect(modelResults()).toEqual([
    ['model_result - prospect - pe - xieyqfbtfmAZ', 'student', 'treatment'],
    ['model_result - prospect - pe - xVDyzSDAiclQ', 'feature', 'treatment'],
    ['model_result - prospect - pe - WgneDCQtAOzb', 'fee', 'treatment'],
  ]);
  expect(events().filter((e) => e.event === 'experience_impression').map((e) => e.conductrics_agent_code))
    .toEqual(['a-pure', 'a-gate', 'a-tiles']);
});

test('a past client browsing as a prospect keeps cltSeg', () => {
  reportDecision({
    consent: { has: true, code: '0' },
    profile: {
      kind: 'prospect', segment: 'student', source: 'traits', cookieSource: 'browsing', cltSeg: true,
    },
  });
  expect(events().find((e) => e.event === 'conductrics_traits').conductrics_traits).toEqual({
    visitorSegment: 'student', cltSeg: 1, segmentSource: 'browsing',
  });
});

test('a generic or invalid profile reports why it got no test', () => {
  reportDecision({ consent: { has: true, code: '0' }, profile: { kind: 'generic' } });
  reportDecision({ consent: { has: true, code: '0' }, rulesInvalid: true, profile: { kind: 'client', invalid: true } });
  expect(details()).toEqual([
    'track - server-side - personalization granted',
    'track - server-side - no personalization use-case',
    'track - server-side - personalization granted',
    'error_generic - server-side - rules engine returned unexpected model output',
  ]);
});

test('no consent in Quebec still reports the pure-prospect impression, nothing personal', () => {
  reportDecision({
    consent: { has: false, code: '0', region: 'QC' },
    strategy: [{ agent: 'a-pure', arm: 'B', status: 'ok' }],
    experiments: [],
  });
  expect(details()).toEqual(['track - server-side - personalization prohibited', 'experience_impression']);
});

test('failures map to RBC diagnostics and failed experiments report no impression', () => {
  reportDecision({ consent: { has: false, code: 'G02' } });
  reportDecision({
    consent: { has: true, code: '0' },
    ga: '0',
    rules: 'http_403',
    pe: 'timeout',
    strategy: [{ agent: 'a-pure', arm: 'A', status: 'budget' }],
    experiments: [{ agent: 'a-hero', arm: 'A', status: 'http_500' }, { agent: 'a-x', arm: 'A', status: 'no_selection' }],
  });
  expect(details()).toEqual(expect.arrayContaining([
    'error_generic - server-side - cdn geo region indeterminate - personalization suppressed',
    'error_generic - server-side - rules engine error fetching data',
    'error_generic - server-side - prospect engine fetch call timed out',
    'error_generic - server-side - conductrics fetch call timed out',
    'track - server-side - conductrics returned no selection - a-x',
  ]));
  expect(events().filter((e) => e.event === 'experience_impression').map((e) => e.conductrics_agent_code))
    .toEqual([]);
});

test('events wait in the GTM queue until the page context is pushed', () => {
  window.rbcDataLayerReady = false;
  reportDecision({ consent: { has: false, code: 'C01' } });
  expect(window.dataLayer).toEqual([]);
  expect(window.rbcDataLayerQueue.map((e) => e.details))
    .toEqual(['error_generic - server-side - error consent preferences not found']);
});
