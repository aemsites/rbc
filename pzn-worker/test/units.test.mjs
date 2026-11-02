import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import consentFor from '../src/consent.js';
import { parseTraits, signalsFor } from '../src/traits.js';
import { MAPPERS, conductricsTraits } from '../src/mappers.js';
import { parseConfig, CONSENT, SIGNALS } from '../src/config.js';
import {
  identityKey, readSession, sessionCookie, cookies, gaClientId,
} from '../src/session.js';
import { slotsIn, fragmentPath, unwrapFragment } from '../src/render.js';
import { createBudget } from '../src/clients.js';
import { WORKBOOK, like } from './fixtures.js';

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

describe('parseTraits', () => {
  const jar = (value) => ({ 'c-traits-list': encodeURIComponent(value) });

  test('a -c segment is a client', () => {
    like(parseTraits(jar('visitorsegment:student-c,pixokgssecqf:pba')), { segment: 'student', type: 'client', pixo: 'pba' });
  });

  test('a -p segment is a prospect the engine found', () => {
    like(parseTraits(jar('visitorsegment:newcomer-p,xvdyzsdaiclq:feature')), {
      segment: 'newcomer', type: 'prospect', lob: 'prospect_newcomer', origin: 'pe', att1: 'feature',
    });
  });

  test('unknown prospect segments and help-me-choose', () => {
    assert.equal(parseTraits(jar('visitorsegment:martian')).segment, undefined);
    assert.equal(parseTraits(jar('visitorsegment:help-me-choose')).helpMeChoose, true);
  });
});

describe('mappers', () => {
  test('pba: cards or savings interest means no personalization', () => {
    assert.equal(MAPPERS.pba.fromTraits({ pixo: 'cards', segment: 'student', type: 'client' }).kind, 'generic');
  });

  test('pba: a rules answer must carry pIXOKGSsEcqf=pba', () => {
    assert.equal(MAPPERS.pba.fromRules({ AGrQuIjdEunH: 'student' }), null);
    like(MAPPERS.pba.fromRules({ AGrQuIjdEunH: 'international-student', pIXOKGSsEcqf: 'pba' }), { kind: 'client', audience: 'student', segment: 'international-student' });
    assert.equal(MAPPERS.pba.fromRules({ AGrQuIjdEunH: 'youth', pIXOKGSsEcqf: 'pba' }).kind, 'generic');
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
    assert.deepEqual(conductricsTraits({ kind: 'client', segment: 'student', pixo: 'pba' }), ['visitorsegment:student-c', 'pixokgssecqf:pba']);
    assert.deepEqual(conductricsTraits({
      kind: 'prospect', segment: 'senior', source: 'pe', att1: 'fee',
    }), ['visitorsegment:senior-p', 'segment-source:prospect', 'xvdyzsdaiclq:fee']);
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
    assert.deepEqual(accounts.rows.map((r) => r.slot), ['tab', 'tiles']);
    assert.equal(pages.get('/personal').family.mapper, 'homepage');
    assert.equal(pages.get('/fr/comptes-bancaires/comptes-de-cheques').prospectEngine, null);
    assert.equal(pages.get('/bank-accounts/savings-accounts').rows[0].audience, null);
  });

  test('a deployment reads its own agent column', () => {
    const book = { data: [{ ...WORKBOOK.data.find((r) => r.agent === 'a-student'), 'stage-agent': 'a-dev' }] };
    assert.equal(parseConfig(book, { PZN_ENV: 'stage' }).pages.get('/bank-accounts/chequing-accounts').rows[0].agent, 'a-dev');
  });

  test('URL keywords become Prospect Engine flags', () => {
    assert.deepEqual(
      signalsFor(new URL('https://x/fr/etudiant?utm_campaign=ipad-q3'), SIGNALS),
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
});
