import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import consentFor from '../src/consent.js';
import { parseTraits, signalsFor } from '../src/traits.js';
import { MAPPERS, conductricsTraits } from '../src/mappers.js';
import {
  parseConfig, loadConfig, CONSENT, budgetMs,
} from '../src/config.js';
import {
  identityKey, readSession, sessionCookie, cookies, gaClientId,
} from '../src/session.js';
import {
  slotsIn, fragmentPath, fragmentPaths, unwrapFragment, extendFragment,
} from '../src/render.js';
import { createBudget, prospectEngine, rulesEngine } from '../src/clients.js';
import {
  edgeRule, originPath, originHeaders, finish,
} from '../src/origin.js';
import {
  WORKBOOK, like, stubFetch, conductricsAnswer,
} from './fixtures.js';

const rules = CONSENT;

describe('consentFor', () => {
  test('OneTrust group 3 decides when the cookie exists', () => {
    like(consentFor({ OptanonConsent: 'isGpcEnabled=0&groups=1:1,3:1' }, {}, rules), { has: true, code: '0', source: 'onetrust' });
    like(consentFor({ OptanonConsent: 'groups=1:1,3:0' }, { country: 'CA', region: 'ON' }, rules), { has: false, code: '0' });
  });

  test('a OneTrust cookie without groups is C02', () => {
    like(consentFor({ OptanonConsent: 'isGpcEnabled=0' }, {}, rules), { has: false, code: 'C02' });
  });

  test('without the cookie, Quebec opts out and other regions opt in', () => {
    like(consentFor({}, { country: 'CA', region: 'QC' }, rules), { has: false, code: '0', region: 'QC' });
    like(consentFor({}, { country: 'CA', region: 'ON' }, rules), { has: true, code: '0' });
  });

  test('unknown region is G02 and unknown country G01, both without consent', () => {
    like(consentFor({}, { country: 'CA' }, rules), { has: false, code: 'G02' });
    like(consentFor({}, {}, rules), { has: false, code: 'G01' });
  });
});

describe('budgetMs', () => {
  test('the worker setting sets the budget; unset or out of range keeps the default', () => {
    assert.equal(budgetMs({ PZN_BUDGET_MS: '1500' }), 1500);
    assert.equal(budgetMs({}), 1000);
    assert.equal(budgetMs({ PZN_BUDGET_MS: 'fast' }), 1000);
    assert.equal(budgetMs({ PZN_BUDGET_MS: '25000' }), 1000);
  });
});

describe('parseTraits', () => {
  const jar = (value) => ({ 'c-traits-list': encodeURIComponent(value) });

  test('a -c segment is a client', () => {
    like(parseTraits(jar('ct-visitorsegment:student-c,ct-pixokgssecqf:pba')), { segment: 'student', type: 'client', pixo: 'pba' });
  });

  test('a -p segment is a prospect the engine found', () => {
    like(parseTraits(jar('ct-visitorsegment:newcomer-p,ct-xvdyzsdaiclq:feature')), {
      segment: 'newcomer', type: 'prospect', origin: 'pe', att1: 'feature',
    });
  });

  test('any segment RBC sends is read; a cleared one and help-me-choose are not segments', () => {
    assert.equal(parseTraits(jar('ct-visitorsegment:youth')).segment, 'youth');
    assert.equal(parseTraits(jar('ct-visitorsegment:null')).segment, undefined);
    assert.equal(parseTraits(jar('ct-visitorsegment:help-me-choose')).helpMeChoose, true);
  });

  test('ct-cltseg marks a past client whatever the segment is now', () => {
    like(parseTraits(jar('ct-visitorsegment:student,ct-cltseg:1')), { segment: 'student', type: 'prospect', cltSeg: true });
    assert.equal(parseTraits(jar('ct-visitorsegment:student')).cltSeg, false);
  });

  test('legacy pages\' traits are ignored', () => {
    like(parseTraits(jar('visitorsegment:student-c,pixokgssecqf:pba,segment-source:direct')), {
      segment: undefined, pixo: undefined, source: undefined,
    });
    assert.equal(parseTraits(jar('visitorsegment:mass-c,ct-visitorsegment:student-c')).segment, 'student');
  });
});

describe('mappers', () => {
  test('pba: cards or savings interest means no personalization', () => {
    assert.equal(MAPPERS.pba.fromTraits({ pixo: 'cards', segment: 'student', type: 'client' }).kind, 'generic');
  });

  test('pba: a rules answer must carry pIXOKGSsEcqf=pba', () => {
    assert.equal(MAPPERS.pba.fromRules({ AGrQuIjdEunH: 'student' }), null);
    like(MAPPERS.pba.fromRules({ AGrQuIjdEunH: 'international-student', pIXOKGSsEcqf: 'pba' }), { kind: 'client', audience: 'international_student', segment: 'international-student' });
    assert.equal(MAPPERS.pba.fromRules({ AGrQuIjdEunH: 'youth', pIXOKGSsEcqf: 'pba' }).kind, 'generic');
  });

  test('a prospect is confirmed from RBC\'s cookie and potential from the Prospect Engine', () => {
    ['pba', 'homepage'].forEach((name) => {
      const { fromTraits } = MAPPERS[name];
      const cookie = (value) => parseTraits({ 'c-traits-list': value });
      like(fromTraits(cookie('ct-visitorsegment:student')), { audience: 'prospect_student', source: 'traits' });
      like(fromTraits(cookie('ct-visitorsegment:student-p')), { audience: 'potential_student', source: 'pe' });
      // a segment the worker has never seen needs only sheet rows, no code
      like(fromTraits(cookie('ct-visitorsegment:indigenous-p')), { audience: 'potential_indigenous' });
    });
  });

  test('homepage: model outputs map to their audiences and variant parts', () => {
    const { fromRules } = MAPPERS.homepage;
    like(fromRules({ HqHFUELLCdXm: 'default', AGrQuIjdEunH: 'senior' }), { lob: 'accounts', audience: 'senior' });
    like(fromRules({ HqHFUELLCdXm: 'nba_cards', nba_cards: 'IAV-MC1-ION' }), { audience: 'nba_cards', vars: { pid: 'iav' } });
    assert.equal(fromRules({ HqHFUELLCdXm: 'nba_investments', BeIHCgQcdhxs: 'default' }).kind, 'generic');
    like(fromRules({ AGrQuIjdEunH: 'mass' }), { invalid: true });
    like(fromRules({ HqHFUELLCdXm: 'mortgageCategory', mortgageCategory: 'MMC_1' }), { vars: { mmc: 'mmc-1' } });
  });

  test('traits sent to Conductrics carry the -c / -p suffix', () => {
    assert.deepEqual(conductricsTraits({ kind: 'client', segment: 'student', pixo: 'pba' }), [
      'ct-visitorsegment:student-c', 'ct-cltseg:1', 'ct-pixokgssecqf:pba',
    ]);
    assert.deepEqual(conductricsTraits({
      kind: 'prospect', segment: 'senior', source: 'pe', att1: 'fee',
    }), ['ct-visitorsegment:senior-p', 'ct-segmentsource:prospect', 'ct-xvdyzsdaiclq:fee']);
  });
});

describe('session', () => {
  test('a signed session round-trips, and tampering or another identity voids it', async () => {
    const key = await identityKey({ _ga: 'GA1.1.111.222' });
    const cookie = await sessionCookie({
      secret: 's3cret', key, profiles: { a: 1 }, arms: { 'a-x': ['B'] }, ttl: 60, secure: true,
    });
    const value = cookie.split(';')[0].split('=').slice(1).join('=');
    assert.deepEqual(await readSession({ pzn: value }, 's3cret', key), { profiles: { a: 1 }, arms: { 'a-x': ['B'] } });
    assert.equal(await readSession({ pzn: value }, 'other', key), null);
    assert.equal(await readSession({ pzn: value }, 's3cret', 'another-key'), null);
    const [body, sig] = value.split('.');
    assert.equal(await readSession({ pzn: `${body}x.${sig}` }, 's3cret', key), null);
  });

  test('cookie parsing and GA client id', () => {
    const jar = cookies('_ga=GA1.1.123.456; a=b=c');
    assert.equal(jar.a, 'b=c');
    assert.equal(gaClientId(jar), '123.456');
  });
});

describe('config and signals', () => {
  test('the sheet becomes pages with their tests and prospect chain', () => {
    const { pages } = parseConfig(WORKBOOK);
    const accounts = pages.get('/bank-accounts');
    assert.equal(accounts.family.mapper, 'pba');
    assert.equal(accounts.prospectTest.agent, 'a-pure');
    assert.equal(accounts.prospectEngine.agent, 'a-gate');
    assert.deepEqual(accounts.rows.map((r) => r.slot), ['tab', 'tiles', 'hero']);
    assert.equal(pages.get('/ca/en/personal').family.mapper, 'homepage');
    assert.equal(pages.get('/fr/comptes-bancaires/comptes-de-cheques').prospectEngine, null);
    assert.deepEqual(pages.get('/bank-accounts/savings-accounts').rows[0].audiences, []);
    assert.deepEqual(pages.get('/bank-accounts/chequing-accounts').rows.find((r) => r.agent === 'a-p-newcomer').audiences, ['prospect_newcomer', 'potential_newcomer']);
  });

  test('a page owns the slots its rows name, and the hero through the prospect test or engine', () => {
    const { pages } = parseConfig({
      data: [
        { page: '/a', slot: 'promo', agent: 'a-1' },
        { page: '/a, /b', slot: 'prospect-test', agent: 'a-2' },
        { page: '/c', slot: 'tiles', 'stage-agent': 'a-3' },
      ],
    }, { PZN_ENV: 'stage' });
    assert.deepEqual([...pages.get('/a').owned].sort(), ['hero', 'promo']);
    assert.deepEqual([...pages.get('/b').owned], ['hero']);
    assert.deepEqual([...pages.get('/c').owned], ['tiles']);
  });

  test('decision keys from the sheet are added to the family\'s, on every page of that family', () => {
    const { pages } = parseConfig({
      data: [
        { page: '/a', slot: 'hero', agent: 'a-1', 'decision-keys': 'newKey | AGrQuIjdEunH' },
        { page: '/b', slot: 'hero', agent: 'a-2', 'decision-keys': 'otherKey' },
        { page: '/ca/en/personal', slot: 'hero', agent: 'a-3' },
      ],
    });
    assert.equal(pages.get('/a').decisionLogic, 'AGrQuIjdEunH|pIXOKGSsEcqf|newKey|otherKey');
    assert.equal(pages.get('/b').decisionLogic, pages.get('/a').decisionLogic);
    assert.equal(pages.get('/ca/en/personal').decisionLogic, 'HqHFUELLCdXm|AGrQuIjdEunH|BeIHCgQcdhxs');
  });

  test('a deployment reads its own agent column', () => {
    const book = { data: [{ ...WORKBOOK.data.find((r) => r.agent === 'a-student'), 'stage-agent': 'a-dev' }] };
    assert.equal(parseConfig(book, { PZN_ENV: 'stage' }).pages.get('/bank-accounts/chequing-accounts').rows[0].agent, 'a-dev');
  });

  test('one row serves every page it lists, keeping each page\'s row order', () => {
    const { pages } = parseConfig({
      data: [
        { page: '/a, /fr/a/', slot: 'prospect-test', agent: 'a-pure' },
        { page: '/a,/fr/a', slot: 'hero', audience: 'student', agent: 'a-1' },
        { page: '/a', slot: 'hero', audience: 'mass', agent: 'a-2' },
        { page: '/fr/a', slot: 'hero', audience: 'senior', agent: 'a-3' },
      ],
    });
    assert.deepEqual(pages.get('/a').rows.map((r) => r.agent), ['a-1', 'a-2']);
    assert.deepEqual(pages.get('/fr/a').rows.map((r) => r.agent), ['a-1', 'a-3']);
    assert.equal(pages.get('/fr/a').prospectTest.agent, 'a-pure');
  });

  test('the sheet is fetched with the purge headers, reused briefly, and fresh when asked', async () => {
    const realFetch = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (url, opts) => {
      calls.push(opts);
      return new Response(JSON.stringify({ data: [{ page: '/a', agent: 'a-1' }] }));
    };
    try {
      const headers = { 'x-push-invalidation': 'enabled' };
      const origin = 'https://memo.example';
      assert.ok((await loadConfig(origin, {}, { headers })).pages.has('/a'));
      await loadConfig(origin, {}, { headers });
      assert.equal(calls.length, 1);
      assert.deepEqual(calls[0].headers, headers);
      assert.equal(calls[0].cf.cacheEverything, true);
      await loadConfig(origin, {}, { fresh: true });
      assert.equal(calls.length, 2);
      assert.equal(calls[1].cf, undefined);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  test('the signals tab keeps only rows the engine can use, and no tab means no signals', () => {
    assert.deepEqual(parseConfig(WORKBOOK).signals, []);
    const { signals } = parseConfig({
      ':names': ['data', 'signals'],
      data: { data: WORKBOOK.data },
      signals: {
        data: [
          { source: 'UTM_Campaign', keyword: ' Avion ', kind: 'trait', value: 'offer' },
          { source: 'path', keyword: 'nouveaux-arrivants', kind: 'segment', value: 'newcomer' },
          { source: 'path', keyword: 'senior', kind: 'segment', value: 'senior' },
          { source: 'referrer', keyword: 'google', kind: 'trait', value: 'offer' },
          { source: 'path', keyword: '', kind: 'trait', value: 'offer' },
        ],
      },
    });
    assert.deepEqual(signals, [
      {
        source: 'utm_campaign', keyword: 'avion', kind: 'trait', value: 'offer',
      },
      {
        source: 'path', keyword: 'nouveaux-arrivants', kind: 'segment', value: 'newcomer',
      },
    ]);
    assert.deepEqual(
      signalsFor(new URL('https://x/fr/nouveaux-arrivants?utm_campaign=avion-q4'), signals),
      { campaignInd: 1, studentInd: 0, newcomerInd: 1 },
    );
    assert.deepEqual(parseConfig({ data: { data: [] }, signals: { data: [] } }).signals, []);
  });

  test('URL keywords become Prospect Engine flags', () => {
    const signals = [
      {
        source: 'path', keyword: 'etudiant', kind: 'segment', value: 'student',
      },
      {
        source: 'utm_campaign', keyword: 'ipad', kind: 'trait', value: 'offer',
      },
    ];
    assert.deepEqual(
      signalsFor(new URL('https://x/fr/etudiant?utm_campaign=ipad-q3'), signals),
      { campaignInd: 1, studentInd: 1, newcomerInd: 0 },
    );
  });
});

describe('render helpers', () => {
  const html = '<div class="section" data-pzn-slot="hero" data-pzn-fragments="/fragments/pzn/home/" data-pzn-student="/f/student"><p>x</p></div>';

  test('slots resolve explicit rows first, then the folder', () => {
    const slot = slotsIn(html).get('hero');
    assert.equal(fragmentPath(slot, 'student'), '/f/student');
    assert.equal(fragmentPath(slot, 'nba-cards-iav'), '/fragments/pzn/home/nba-cards-iav');
  });

  test('a version builds on its base: its eyebrow, then its content under the headline', () => {
    const base = unwrapFragment(`<div data-promo="offer:promo_1"><div class="hero"><div><div><p>Limited-Time Offer</p>
      <h2 id="h">Get up to $600</h2><p><a href="/offer">View Offer Details</a></p></div></div></div></div>`);
    const version = unwrapFragment(`<div data-extends="/fragments/pzn/pba-hero/prospect-pba" data-eyebrow="Flexibility for every way you bank" class="checklist">
      <ul><li>No minimum balance</li></ul></div>`);
    assert.deepEqual(version.meta, {
      class: 'checklist', extends: '/fragments/pzn/pba-hero/prospect-pba', eyebrow: 'Flexibility for every way you bank',
    });
    const { html, meta } = extendFragment(base, version);
    assert.match(html, /<p>Flexibility for every way you bank<\/p>\s*<h2 id="h">Get up to \$600<\/h2><ul><li>No minimum balance<\/li><\/ul><p><a href="\/offer">/);
    assert.doesNotMatch(html, /Limited-Time Offer/);
    assert.deepEqual(meta, { promo: 'offer:promo_1', class: 'checklist' });
  });

  test('a version without an eyebrow keeps the base\'s', () => {
    const base = unwrapFragment('<div><p>Limited-Time Offer</p><h2>Get up to $600</h2></div>');
    const { html } = extendFragment(base, unwrapFragment('<div data-extends="/b"><p>Clients 65+ receive a rebate</p></div>'));
    assert.equal(html, '<p>Limited-Time Offer</p><h2>Get up to $600</h2><p>Clients 65+ receive a rebate</p>');
  });

  test('a creative\'s offer countdown rows travel with it into the slot', () => {
    const { meta } = unwrapFragment('<div data-product="/products/snl" data-countdown="Only {days} left."><p>x</p></div>');
    assert.deepEqual(meta, { countdown: 'Only {days} left.', product: '/products/snl' });
  });

  test('a creative brings its own desktop and phone backgrounds', () => {
    const { meta } = unwrapFragment('<div data-background="#003168" data-background-mobile="#006ac3"><p>x</p></div>');
    assert.deepEqual(meta, { background: '#003168', 'background-mobile': '#006ac3' });
  });

  test('a slot tries its own variant, then the page-wide banner', () => {
    const slot = slotsIn(html).get('hero');
    assert.deepEqual(fragmentPaths(slot, 'hero', { '*': 'prospect-pba', hero: 'prospect-pba-mass-offer-driven' }), [
      '/fragments/pzn/home/prospect-pba-mass-offer-driven', '/fragments/pzn/home/prospect-pba',
    ]);
    assert.deepEqual(fragmentPaths(slot, 'hero', { '*': 'student' }), ['/f/student']);
    assert.deepEqual(fragmentPaths(slot, 'hero', {}), []);
  });

  test('a fragment keeps the section metadata the slot must carry', () => {
    assert.deepEqual(
      unwrapFragment('<div class="dark-background" data-slide-id="IAV" data-promo="p1"><h2>Hi</h2></div>'),
      { html: '<h2>Hi</h2>', meta: { class: 'dark-background', 'slide-id': 'IAV', promo: 'p1' } },
    );
  });
});

describe('budget', () => {
  test('a call after the deadline is recorded as budget, without running', async () => {
    let now = 0;
    const budget = createBudget(100, () => now);
    now = 150;
    let ran = false;
    assert.deepEqual(await budget.call('rules', () => { ran = true; }), { status: 'budget' });
    assert.equal(ran, false);
    assert.deepEqual(budget.stages, [{ name: 'rules', status: 'budget', ms: 0 }]);
  });

  test('a refused call says what refused it: Akamai\'s block reference, else the start of the body', async () => {
    const realFetch = globalThis.fetch;
    const replies = [
      new Response('<HTML><BODY>Access Denied ... Reference&#32;&#35;18&#46;4a3b1b17&#46;1795103266&#46;2f1e7a0b</BODY></HTML>', { status: 403, headers: { server: 'AkamaiGHost' } }),
      new Response('{"error":"missing key"}', { status: 403 }),
    ];
    globalThis.fetch = async () => replies.shift();
    try {
      const env = { RULES_URL: 'https://rules.example', PROSPECT_ENGINE_URL: 'https://pe.example' };
      const budget = createBudget(1000);
      assert.equal((await prospectEngine(env, budget, { ip: '142.245.193.4', signals: {} })).status, 'http_403');
      await rulesEngine(env, budget, { gaClientId: '1.2', decisionLogic: 'x', userAgent: 'ua' });
      assert.deepEqual(budget.stages.map(({ name, status, detail }) => ({ name, status, detail })), [
        {
          name: 'prospect-engine', status: 'http_403', detail: 'AkamaiGHost · ref 18.4a3b1b17.1795103266.2f1e7a0b',
        },
        { name: 'rules', status: 'http_403', detail: '{"error":"missing key"}' },
      ]);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});

describe('origin, as Adobe\'s EDS worker', () => {
  const at = (u, method = 'GET') => [new Request(u, { method }), new URL(u)];

  test('ports, drafts and RUM methods end at the edge', () => {
    assert.equal(edgeRule(...at('https://www.x.com:8443/a')).headers.get('location'), 'https://www.x.com/a');
    assert.equal(edgeRule(...at('https://www.x.com/drafts/a')).status, 404);
    assert.equal(edgeRule(...at('https://www.x.com/.rum/1', 'PUT')).status, 405);
    assert.equal(edgeRule(...at('https://www.x.com/a?b=1')), null);
    assert.equal(edgeRule(...at('http://localhost:8787/a')), null);
  });

  test('pages lose their query; media and JSON keep the parameters that change them', () => {
    assert.equal(originPath(new URL('https://x/a?utm_source=x&segment=y')), '/a');
    const media = 'media_0123456789abcdef0123456789abcdef01234567.png';
    assert.equal(originPath(new URL(`https://x/${media}?width=750&x=1&format=webply`)), `/${media}?format=webply&width=750`);
    assert.equal(originPath(new URL('https://x/pzn-config.json?sheet=a&cb=1')), '/pzn-config.json?sheet=a');
  });

  test('push invalidation and site authentication follow the environment', () => {
    const url = new URL('https://www.x.com/a');
    assert.equal(originHeaders(url, {}, 'cloudflare')['x-push-invalidation'], 'enabled');
    assert.equal(originHeaders(url, { PUSH_INVALIDATION: 'disabled' }, 'cloudflare')['x-push-invalidation'], undefined);
    assert.equal(originHeaders(url, { ORIGIN_AUTHENTICATION: 'hlx_1' }, 'cloudflare').authorization, 'token hlx_1');
  });

  test('redirects keep the query, 304s drop CSP, production drops noindex', () => {
    const url = new URL('https://www.x.com/a?utm_source=x');
    const moved = finish(new Response(null, { status: 301, headers: { location: '/b', age: '3' } }), url, { production: true });
    assert.equal(moved.headers.get('location'), '/b?utm_source=x');
    assert.equal(moved.headers.get('age'), null);
    const cached = finish(new Response(null, { status: 304, headers: { 'content-security-policy': 'x' } }), url, {});
    assert.equal(cached.headers.get('content-security-policy'), null);
    const page = new Response('', { headers: { 'x-robots-tag': 'noindex' } });
    assert.equal(finish(page.clone(), url, { production: false }).headers.get('x-robots-tag'), 'noindex');
    assert.equal(finish(page, url, { production: true }).headers.get('x-robots-tag'), null);
  });
});
