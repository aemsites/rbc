import { test } from 'node:test';
import assert from 'node:assert/strict';
import decide from '../src/decide.js';
import { parseConfig } from '../src/config.js';
import { createBudget } from '../src/clients.js';
import {
  WORKBOOK, ENV, stubFetch, conductricsAnswer, like,
} from './fixtures.js';

const config = parseConfig(WORKBOOK);
const CONSENTED = { OptanonConsent: 'groups=1:1,3:1' };
const VID = '11111111-1111-4111-8111-111111111111';

function run(path, {
  jar = CONSENTED, handlers = {}, slots = ['hero', 'tiles', 'tab'], geo = { country: 'CA', region: 'ON' },
  session = null, budgetMs = 1000, query = '', env = ENV,
} = {}) {
  const stub = stubFetch(handlers);
  globalThis.fetch = stub.fetch;
  const page = config.pages.get(path);
  const url = new URL(`https://www.example.com${path}${query}`);
  return decide({
    page,
    env,
    testing: true,
    budget: createBudget(budgetMs),
    jar,
    url,
    geo,
    ip: '24.114.0.10',
    userAgent: 'Mozilla/5.0',
    isBot: false,
    session,
    vid: VID,
    slots: Promise.resolve(new Set(slots)),
  }).then((decision) => ({ decision, calls: stub.calls }));
}

const traits = (value) => ({ ...CONSENTED, 'c-traits-list': encodeURIComponent(value) });
const names = (calls) => calls.map((c) => c.name);

test('a client known from c-traits-list costs one Conductrics call and no Rules call', async () => {
  const { decision, calls } = await run('/bank-accounts/chequing-accounts', {
    jar: traits('ct-visitorsegment:student-c,ct-pixokgssecqf:pba'),
    handlers: { conductrics: conductricsAnswer({ 'a-student': 'B' }) },
  });
  assert.deepEqual(names(calls), ['conductrics']);
  assert.ok(calls[0].body.traits.includes('ct-visitorsegment:student-c'));
  assert.ok(calls[0].body.traits.includes('ct-cltseg:1'));
  assert.deepEqual(decision.slots, { hero: 'student' });
  like(decision.experiments[0], { agent: 'a-student', arm: 'B', item: ['r', 'a-student name', 'B name'] });
  assert.deepEqual(decision.profile.model, { AGrQuIjdEunH: 'student', pIXOKGSsEcqf: 'pba' });
  assert.equal(decision.persist, true);
});

test('a rules client gets its agent; control arm A keeps the default', async () => {
  const { decision, calls } = await run('/bank-accounts/chequing-accounts', {
    jar: { ...CONSENTED, _ga: 'GA1.1.123.456' },
    handlers: {
      rules: () => ({ AGrQuIjdEunH: 'student', pIXOKGSsEcqf: 'pba' }),
      conductrics: conductricsAnswer({ 'a-student': 'A' }),
    },
  });
  assert.deepEqual(names(calls), ['rules', 'conductrics']);
  assert.deepEqual(calls[0].body, { gaClientId: '123.456', decisionLogic: 'AGrQuIjdEunH|pIXOKGSsEcqf' });
  assert.equal(decision.rules, 'ok');
  assert.deepEqual(decision.slots, {});
});

test('rules null runs the prospect chain: pure-prospect A, gate B, engine, then the segment agent', async () => {
  const { decision, calls } = await run('/bank-accounts/chequing-accounts', {
    jar: { ...CONSENTED, _ga: 'GA1.1.123.456' },
    handlers: {
      rules: () => new Response('null'),
      pe: () => ({
        xieyqfbtfmAZ: 'newcomer', xVDyzSDAiclQ: 'feature', WgneDCQtAOzb: 'fee', nEwFieLd: 'Later',
      }),
      conductrics: conductricsAnswer({ 'a-pure': 'A', 'a-gate': 'B', 'a-p-newcomer': 'B' }),
    },
  });
  assert.deepEqual(names(calls), ['rules', 'conductrics', 'conductrics', 'pe', 'conductrics']);
  assert.deepEqual(calls[3].body, {
    ipAddress: '24.114.0.10', campaignInd: 0, studentInd: 0, newcomerInd: 0,
  });
  // every engine field goes out by its lowercased name, including ones the worker never heard of
  assert.deepEqual(calls[4].body.traits, [
    'ct-visitorsegment:newcomer-p', 'ct-segmentsource:prospect', 'ct-xvdyzsdaiclq:feature', 'ct-wgnedcqtaozb:fee',
    'xieyqfbtfmaz:newcomer', 'xvdyzsdaiclq:feature', 'wgnedcqtaozb:fee', 'newfield:later',
    'ct-pba-prospect-test:A',
  ]);
  // remembered with the profile, so the next page still sends them
  assert.equal(decision.profiles.pba.pe.nEwFieLd, 'Later');
  assert.deepEqual(decision.strategy.map((s) => s.action), ['next', 'engine']);
  like(decision.profile, { kind: 'prospect', audience: 'potential_newcomer', source: 'pe' });
  assert.deepEqual(decision.slots, { hero: 'newcomer' });
});

test('the engine only runs where the page has a prospect-engine row', async () => {
  const { decision, calls } = await run('/fr/comptes-bancaires/comptes-de-cheques', {
    handlers: { conductrics: conductricsAnswer({ 'a-pure': 'A', 'a-gate': 'B' }) },
  });
  assert.deepEqual(names(calls), ['conductrics']);
  like(decision.profile, { kind: 'prospect', audience: null });
});

test('a pure-prospect B shows the prospect banner on every slot that has one', async () => {
  const { decision } = await run('/bank-accounts/chequing-accounts', {
    handlers: { conductrics: conductricsAnswer({ 'a-pure': 'B' }) },
  });
  assert.deepEqual(decision.slots, { '*': 'prospect' });
});

test('no consent still runs the non-personalized pure-prospect test, nothing else', async () => {
  const { decision, calls } = await run('/bank-accounts/chequing-accounts', {
    jar: {},
    geo: { country: 'CA', region: 'QC' },
    handlers: { conductrics: conductricsAnswer({ 'a-pure': 'C' }) },
  });
  assert.deepEqual(names(calls), ['conductrics']);
  assert.equal(calls[0].body.traits, undefined);
  like(decision.consent, { has: false, region: 'QC' });
  assert.deepEqual(decision.slots, { '*': 'prospect' });
  assert.equal(decision.persist, undefined);
});

test('a potential prospect gets the tiles agent, a confirmed one the tab agent', async () => {
  const potential = await run('/bank-accounts', {
    jar: traits('ct-visitorsegment:student-p'),
    handlers: { conductrics: conductricsAnswer({ 'a-tiles-student': 'C' }) },
  });
  // potential prospects are still in the pure-prospect test, then get their segment's agents
  assert.deepEqual(potential.calls.map((c) => c.body.commands), [
    [{ a: 'a-pure' }], [{ a: 'a-tiles-student' }, { a: 'a-banner-student' }],
  ]);
  like(potential.decision.profile, { audience: 'potential_student' });
  assert.deepEqual(potential.decision.slots, { tiles: 'student-offer-driven' });

  const confirmed = await run('/bank-accounts', {
    jar: traits('ct-visitorsegment:student'),
    handlers: { conductrics: conductricsAnswer({ 'a-p-student': 'B' }) },
  });
  assert.deepEqual(confirmed.calls[0].body.commands, [{ a: 'a-p-student' }]);
  like(confirmed.decision.profile, { audience: 'prospect_student' });
});

test('arm C goes on to the gate and engine; the segment\'s banner agent picks the hero version', async () => {
  const { decision, calls } = await run('/bank-accounts', {
    handlers: {
      pe: () => ({ xieyqfbtfmAZ: 'student', xVDyzSDAiclQ: 'feature' }),
      conductrics: conductricsAnswer({
        'a-pure': 'C', 'a-gate': 'B', 'a-banner-student': 'D', 'a-tiles-student': 'B',
      }),
    },
  });
  assert.deepEqual(names(calls), ['conductrics', 'conductrics', 'pe', 'conductrics']);
  assert.deepEqual(decision.strategy.map((s) => s.action), ['prospect-pba', 'engine']);
  assert.ok(calls[3].body.traits.includes('ct-pba-prospect-test:C'));
  like(decision.profile, { audience: 'potential_student', banner: 'prospect-pba' });
  assert.deepEqual(decision.slots, {
    '*': 'prospect-pba', tiles: 'student', hero: 'prospect-pba-student-feature-driven',
  });
});

test('arm C without a segment, or with the gate closed, shows the base banner', async () => {
  const { decision, calls } = await run('/bank-accounts', {
    handlers: { conductrics: conductricsAnswer({ 'a-pure': 'C', 'a-gate': 'A' }) },
  });
  assert.deepEqual(names(calls), ['conductrics', 'conductrics']);
  like(decision.profile, { audience: null, banner: 'prospect-pba' });
  assert.deepEqual(decision.slots, { '*': 'prospect-pba' });
});

test('a returning potential prospect in arm C gets their version without an engine call', async () => {
  const { decision, calls } = await run('/bank-accounts', {
    jar: traits('ct-visitorsegment:student-p'),
    handlers: { conductrics: conductricsAnswer({ 'a-pure': 'C', 'a-banner-student': 'B' }) },
  });
  assert.deepEqual(names(calls), ['conductrics', 'conductrics']);
  assert.ok(calls[1].body.traits.includes('ct-pba-prospect-test:C'));
  assert.deepEqual(decision.slots, { '*': 'prospect-pba', hero: 'prospect-pba-student' });
});

test('a past client browsing as a prospect gets the prospect agent and keeps cltSeg', async () => {
  const { decision, calls } = await run('/bank-accounts', {
    jar: traits('ct-visitorsegment:student,ct-cltseg:1'),
    handlers: { conductrics: conductricsAnswer({ 'a-p-student': 'B' }) },
  });
  assert.deepEqual(names(calls), ['conductrics']);
  assert.ok(calls[0].body.traits.includes('cust/ct-cltseg:1'));
  like(decision.profile, { audience: 'prospect_student', cltSeg: true });
});

test('agents for slots the page lacks are never asked', async () => {
  const { calls } = await run('/bank-accounts', {
    jar: traits('ct-visitorsegment:student'),
    slots: ['tab'],
    handlers: { conductrics: conductricsAnswer({ 'a-p-student': 'B' }) },
  });
  assert.deepEqual(calls[0].body.commands, [{ a: 'a-p-student' }]);
});

test('a remembered session answers without any call', async () => {
  const session = {
    profiles: {
      pba: {
        kind: 'client', lob: 'student', audience: 'student', segment: 'student', vars: { segment: 'student' },
      },
    },
    arms: { 'a-student': ['B', 'r', 'n', 'c'] },
  };
  const { decision, calls } = await run('/bank-accounts/chequing-accounts', { session });
  assert.deepEqual(calls, []);
  assert.deepEqual(decision.slots, { hero: 'student' });
  assert.equal(decision.experiments[0].status, 'cached');
});

test('a slow engine misses the budget: default, and nothing is remembered', async () => {
  const { decision } = await run('/bank-accounts/chequing-accounts', {
    jar: { ...CONSENTED, _ga: 'GA1.1.123.456' },
    budgetMs: 50,
    handlers: {
      rules: (body, init) => new Promise((resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(Object.assign(new Error('t'), { name: 'TimeoutError' })));
      }),
      conductrics: conductricsAnswer({}),
    },
  });
  assert.equal(decision.rules, 'timeout');
  assert.deepEqual(decision.slots, {});
  assert.equal(decision.persist, false);
});

test('a Conductrics timeout keeps the profile, so the next page skips the engines', async () => {
  const { decision } = await run('/bank-accounts/chequing-accounts', {
    jar: { ...CONSENTED, _ga: 'GA1.1.123.456' },
    budgetMs: 100,
    handlers: {
      rules: () => ({ AGrQuIjdEunH: 'student', pIXOKGSsEcqf: 'pba' }),
      conductrics: (body, init) => new Promise((resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(Object.assign(new Error('t'), { name: 'TimeoutError' })));
      }),
    },
  });
  assert.equal(decision.profileSource, 'rules');
  assert.equal(decision.experiments[0].status, 'timeout');
  assert.equal(decision.persist, true);
  assert.equal(decision.profiles.pba.segment, 'student');
  assert.deepEqual(decision.arms, {});
});

test('a 403 from the engines host is a failure, not an answer', async () => {
  const { decision } = await run('/bank-accounts/chequing-accounts', {
    jar: { ...CONSENTED, _ga: 'GA1.1.123.456' },
    handlers: {
      rules: () => new Response('Access Denied', { status: 403 }),
      conductrics: conductricsAnswer({ 'a-pure': 'A', 'a-gate': 'A' }),
    },
  });
  assert.equal(decision.rules, 'http_403');
  assert.equal(decision.persist, false);
});

test('homepage nba_cards picks the card variant from the model output', async () => {
  const { decision } = await run('/ca/en/personal', {
    jar: { ...CONSENTED, _ga: 'GA1.1.123.456' },
    slots: ['hero'],
    handlers: {
      rules: () => ({ HqHFUELLCdXm: 'nba_cards', AGrQuIjdEunH: 'mass', nba_cards: 'IAV-ION-MC1' }),
      conductrics: conductricsAnswer({ 'a-cards': 'B' }),
    },
  });
  assert.deepEqual(decision.slots, { hero: 'nba-cards-iav' });
});

test('help-me-choose selects its tab without asking anyone', async () => {
  const { decision, calls } = await run('/bank-accounts', { jar: traits('ct-visitorsegment:help-me-choose') });
  assert.deepEqual(calls, []);
  assert.deepEqual(decision.slots, { tab: 'help-me-choose' });
});

test('Conductrics preview params force arms and keep the session untouched', async () => {
  const preview = (agent) => `c-conductrics-preview=${btoa(agent)}`;
  const { decision, calls } = await run('/bank-accounts/chequing-accounts', {
    jar: traits('ct-visitorsegment:student-c,ct-pixokgssecqf:pba'),
    query: `?${preview('a-student:B')}&${preview('a-pure:A')}`,
  });
  assert.deepEqual(calls, []);
  assert.deepEqual(decision.slots, { hero: 'student' });
  assert.equal(decision.persist, false);
});

test('pzn-ip goes straight to the Prospect Engine, skipping the chain\'s agents', async () => {
  const { decision, calls } = await run('/bank-accounts/chequing-accounts', {
    query: '?pzn-ip=99.230.4.1',
    handlers: {
      pe: () => ({ xieyqfbtfmAZ: 'newcomer' }),
      conductrics: conductricsAnswer({ 'a-p-newcomer': 'B' }),
    },
  });
  assert.deepEqual(names(calls), ['pe', 'conductrics']);
  like(decision.profile, { audience: 'potential_newcomer', source: 'pe' });
  assert.deepEqual(decision.slots, { hero: 'newcomer' });
  assert.equal(decision.persist, false);
});

test('pzn- overrides and the older names RBC\'s testing plan uses mean the same', async () => {
  const ask = (query) => run('/bank-accounts/chequing-accounts', {
    query, handlers: { conductrics: conductricsAnswer({ 'a-pure': 'A' }) },
  });
  const [prefixed, legacy] = await Promise.all([
    ask('?pzn-segment=student-c&pzn-region=QC'), ask('?segment=student-c&consentregion=QC'),
  ]);
  like(prefixed.decision.consent, { has: false, region: 'QC' });
  like(legacy.decision.consent, { has: false, region: 'QC' });
  const { decision } = await run('/bank-accounts/chequing-accounts', {
    query: '?pzn-segment=student-c', handlers: { conductrics: conductricsAnswer({}) },
  });
  like(decision.profile, { kind: 'client', audience: 'student' });
});

test('a model override stands in for the Rules Engine on preview deployments', async () => {
  const { decision, calls } = await run('/ca/en/personal', {
    slots: ['hero'],
    query: '?model=HqHFUELLCdXm:nba_cards,nba_cards:MC4-IAV',
    handlers: { conductrics: conductricsAnswer({ 'a-cards': 'B' }) },
  });
  assert.deepEqual(names(calls), ['conductrics']);
  assert.deepEqual(decision.slots, { hero: 'nba-cards-mc4' });
  assert.equal(decision.profileSource, 'forced');
});

test('rows without an audience are asked for everyone, with every trait the visitor has', async () => {
  const { decision, calls } = await run('/bank-accounts/savings-accounts', {
    jar: {
      ...CONSENTED,
      'c-traits-list': encodeURIComponent('ct-visitorsegment:student-c,ct-pixokgssecqf:pba'),
    },
    handlers: { conductrics: conductricsAnswer({ 'a-savings': 'B' }) },
  });
  assert.deepEqual(calls[0].body.commands, [{ a: 'a-savings' }, { a: 'a-named' }]);
  assert.deepEqual(calls[0].body.traits, [
    'ct-visitorsegment:student-c', 'ct-cltseg:1', 'ct-pixokgssecqf:pba', 'agrquijdeunh:student', 'pixokgssecqf:pba',
    'cust/ct-visitorsegment:student-c', 'cust/ct-pixokgssecqf:pba',
  ]);
  assert.deepEqual(decision.slots, { hero: 'hisa' });
});

test('an arm named after its fragment is its own variant; a control name is the default', async () => {
  const named = await run('/bank-accounts/savings-accounts', {
    handlers: { conductrics: conductricsAnswer({ 'a-named': 'C' }, { 'a-named': 'us-hisa' }) },
  });
  assert.deepEqual(named.decision.slots, { hero: 'us-hisa' });
  const control = await run('/bank-accounts/savings-accounts', {
    handlers: { conductrics: conductricsAnswer({ 'a-named': 'A' }, { 'a-named': 'Control' }) },
  });
  assert.deepEqual(control.decision.slots, {});
});

test('the Rules Engine answer goes to Conductrics as traits', async () => {
  const { calls } = await run('/ca/en/personal', {
    jar: { ...CONSENTED, _ga: 'GA1.1.123.456' },
    slots: ['hero'],
    handlers: {
      rules: () => ({ HqHFUELLCdXm: 'nba_cards', AGrQuIjdEunH: 'mass', nba_cards: 'IAV-ION' }),
      conductrics: conductricsAnswer({ 'a-cards': 'B' }),
    },
  });
  assert.deepEqual(calls[1].body.traits, ['hqhfuellcdxm:nba_cards', 'agrquijdeunh:mass', 'nba_cards:iav-ion']);
});

test('a variant needing a model value the visitor lacks shows the default', async () => {
  const { decision } = await run('/ca/en/personal', {
    slots: ['hero'],
    query: '?model=HqHFUELLCdXm:nba_cards',
    handlers: { conductrics: conductricsAnswer({ 'a-cards': 'B' }) },
  });
  assert.deepEqual(decision.slots, {});
});

test('the session keeps the model keys the page asked for and the detail its answer names', async () => {
  const { decision } = await run('/ca/en/personal', {
    jar: { ...CONSENTED, _ga: 'GA1.1.123.456' },
    slots: ['hero'],
    handlers: {
      rules: () => ({
        HqHFUELLCdXm: 'nba_cards', AGrQuIjdEunH: 'mass', nba_cards: 'IAV', mortgageCategory: 'MMC_1', cached: true,
      }),
      conductrics: conductricsAnswer({ 'a-cards': 'B' }),
    },
  });
  assert.deepEqual(decision.profiles.homepage.model, { HqHFUELLCdXm: 'nba_cards', AGrQuIjdEunH: 'mass', nba_cards: 'IAV' });
});
