import reportDecision from '../../utils/pzn-analytics.js';

const events = () => window.dataLayer.filter((e) => e.event);
const details = () => events().map((e) => e.details || e.event);

beforeEach(() => {
  window.dataLayer = [];
  window.rbcDataLayerReady = true;
  window.rbcDataLayerQueue = [];
});

test('a bank-accounts client reports RBC client-path events and its impression', () => {
  reportDecision({
    mapper: 'pba',
    consent: { has: true, code: '0' },
    ga: '0',
    rules: 'ok',
    profile: {
      kind: 'client', lob: 'student', segment: 'student', pixo: 'pba',
    },
    experiments: [{
      slot: 'hero', agent: 'a-student', arm: 'B', item: ['r', 'Student hero', 'Offer'], status: 'ok',
    }],
  });
  expect(details()).toEqual([
    'track - server-side - personalization granted',
    'track - server-side - retrieved ga client id',
    'cltSeg', 'segmentSource', 'visitorSegment', 'pIXOKGSsEcqf',
    'model_result - client - pba - ucp - segment - AGrQuIjdEunH',
    'model_result - client - pba - ucp - category - pIXOKGSsEcqf',
    'experience_impression',
  ]);
  expect(events().find((e) => e.event === 'visitorSegment').visitorSegment).toBe('student-c');
  expect(events().find((e) => e.event === 'model_result').model_status).toBe('treatment');
  expect(events().at(-1)).toMatchObject({
    exp_variant_string: 'conductrics-a-student-B',
    conductrics_selection_policy: 'r',
    conductrics_agent_name: 'Student hero',
    conductrics_variation_name: 'Offer',
  });
});

test('an engine prospect reports -p, its attributes, the strategy steps and the tile impression', () => {
  reportDecision({
    mapper: 'pba',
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
  expect(events().find((e) => e.event === 'visitorSegment').visitorSegment).toBe('student-p');
  expect(events().find((e) => e.event === 'segmentSource').segmentSource).toBe('prospect');
  expect(details()).toContain('track - server-side - rules engine returned null');
  expect(events().filter((e) => e.event === 'experience_impression').map((e) => e.conductrics_agent_code))
    .toEqual(['a-pure', 'a-gate', 'a-tiles']);
  expect(details()).not.toContain('track - server-side - prospect tile experiment unavailable - student');
});

test('no consent in Quebec still reports the pure-prospect impression, nothing personal', () => {
  reportDecision({
    mapper: 'pba',
    consent: { has: false, code: '0', region: 'QC' },
    strategy: [{ agent: 'a-pure', arm: 'B', status: 'ok' }],
    experiments: [],
  });
  expect(details()).toEqual(['track - server-side - personalization prohibited', 'experience_impression']);
});

test('failures map to RBC diagnostics', () => {
  reportDecision({
    mapper: 'pba',
    consent: { has: false, code: 'G02' },
  });
  reportDecision({
    mapper: 'pba',
    consent: { has: true, code: '0' },
    ga: '0',
    rules: 'http_403',
    pe: 'timeout',
    strategy: [{ agent: 'a-pure', arm: 'A', status: 'budget' }],
  });
  expect(details()).toEqual(expect.arrayContaining([
    'error_generic - server-side - cdn geo region indeterminate - personalization suppressed',
    'error_generic - server-side - rules engine error fetching data',
    'error_generic - server-side - prospect engine fetch call timed out',
    'error_generic - server-side - conductrics fetch call timed out',
  ]));
});

test('homepage nba_cards reports the card model result', () => {
  reportDecision({
    mapper: 'homepage',
    consent: { has: true, code: '0' },
    ga: '0',
    rules: 'ok',
    profile: { kind: 'client', lob: 'nba_cards', model: { nba_cards: 'IAV-ION' } },
    experiments: [{
      slot: 'hero', agent: 'a-cards', arm: 'A', status: 'ok',
    }],
  });
  expect(details()).toEqual([
    'track - homepage - personalization granted',
    'track - homepage - retrieved ga client id from cookies',
    'experience_impression',
    'cltSeg', 'segmentSource',
    'model_result - client - cards - ucp - nba_cards - HqHFUELLCdXm',
  ]);
  expect(events().at(-1)).toMatchObject({ model_output: 'IAV', model_status: 'control' });
});

test('events wait in the GTM queue until the page context is pushed', () => {
  window.rbcDataLayerReady = false;
  reportDecision({ mapper: 'pba', consent: { has: false, code: 'C01' } });
  expect(window.dataLayer).toEqual([]);
  expect(window.rbcDataLayerQueue.map((e) => e.details))
    .toEqual(['error_generic - server-side - error consent preferences not found']);
});
