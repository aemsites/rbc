const INDEX = {
  data: [
    { path: '/ca/en/personal/bank-accounts', h1: 'Bank Accounts in Canada', 'breadcrumb-title': '' },
    { path: '/ca/en/personal/bank-accounts/chequing-accounts', h1: 'Chequing Accounts in Canada', 'breadcrumb-title': '' },
    { path: '/ca/en/personal/bank-accounts/youth-student-banking', h1: 'Youth and Student Banking', 'breadcrumb-title': 'Youth & Student Banking' },
  ],
};

let crumbs;
let getMetadata;

function loadModule() {
  jest.isolateModules(() => {
    // eslint-disable-next-line global-require
    ({ getMetadata } = require('../../scripts/aem.js'));
    crumbs = jest.requireActual('../../utils/breadcrumbs.js');
  });
}

function visit(path) {
  window.history.replaceState({}, '', path);
}

beforeEach(() => {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(INDEX) });
  loadModule();
});

afterEach(() => visit('/'));

describe('ancestors', () => {
  test.each([
    ['/ca/en/personal/bank-accounts/chequing-accounts/day-to-day-banking', [
      '/ca/en/personal/bank-accounts', '/ca/en/personal/bank-accounts/chequing-accounts']],
    ['/ca/fr/personal/comptes-bancaires/comptes-de-cheques', ['/ca/fr/personal/comptes-bancaires']],
    ['/ca/en/personal/bank-accounts', []],
    ['/ca/en/personal/bank-accounts/', []],
  ])('%s', (path, expected) => {
    expect(crumbs.ancestors(path)).toEqual(expected);
  });

  test.each(['/ca/en/personal', '/ca/en', '/drafts/eric/page', '/docs/library'])('%s has no line-of-business trail', (path) => {
    expect(crumbs.ancestors(path)).toBeNull();
  });
});

describe('hasBreadcrumb', () => {
  test('pages below a line of business get one without metadata', () => {
    visit('/ca/en/personal/bank-accounts/chequing-accounts');
    expect(crumbs.hasBreadcrumb()).toBe(true);
  });

  test('`none` turns it off', () => {
    visit('/ca/en/personal/bank-accounts/chequing-accounts');
    getMetadata.mockImplementation((k) => (k === 'breadcrumb' ? 'none' : ''));
    expect(crumbs.hasBreadcrumb()).toBe(false);
  });

  test('the line-of-business page itself has none', () => {
    visit('/ca/en/personal');
    expect(crumbs.hasBreadcrumb()).toBe(false);
  });

  test('an authored trail shows anywhere', () => {
    visit('/drafts/eric/page');
    getMetadata.mockImplementation((k) => (k === 'breadcrumb' ? 'Home|/home' : ''));
    expect(crumbs.hasBreadcrumb()).toBe(true);
  });
});

describe('parentCrumbs', () => {
  test('labels parents from the index, preferring breadcrumb-title over the H1', async () => {
    visit('/ca/en/personal/bank-accounts/youth-student-banking/leo-young-savers-account');
    expect(await crumbs.parentCrumbs()).toEqual([
      { label: 'Bank Accounts in Canada', url: '/ca/en/personal/bank-accounts' },
      { label: 'Youth & Student Banking', url: '/ca/en/personal/bank-accounts/youth-student-banking' },
    ]);
    expect(fetch).toHaveBeenCalledWith('/ca/en/query-index.json');
  });

  test('reads the index of the page\'s own language', async () => {
    visit('/ca/fr/personal/comptes-bancaires/comptes-de-cheques/forfait-bancaire-courant');
    await crumbs.parentCrumbs();
    expect(fetch).toHaveBeenCalledWith('/ca/fr/query-index.json');
  });

  test('skips folders that are not indexed pages', async () => {
    visit('/ca/en/personal/bank-accounts/students/offers/terms-and-conditions');
    expect(await crumbs.parentCrumbs()).toEqual([
      { label: 'Bank Accounts in Canada', url: '/ca/en/personal/bank-accounts' },
    ]);
  });

  test('an authored trail wins and skips the index', async () => {
    visit('/ca/en/personal/bank-accounts/euro-savings-account');
    getMetadata.mockImplementation((k) => (k === 'breadcrumb'
      ? 'Personal|https://www.rbcroyalbank.com/personal.html, Bank Accounts|/ca/en/personal/bank-accounts'
      : ''));
    expect(await crumbs.parentCrumbs()).toEqual([
      { label: 'Personal', url: 'https://www.rbcroyalbank.com/personal.html' },
      { label: 'Bank Accounts', url: '/ca/en/personal/bank-accounts' },
    ]);
    expect(fetch).not.toHaveBeenCalled();
  });

  test('a missing index leaves only what the path cannot name', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false });
    loadModule();
    visit('/ca/en/personal/bank-accounts/chequing-accounts/day-to-day-banking');
    expect(await crumbs.parentCrumbs()).toEqual([]);
  });

  test('fetches the index once', async () => {
    visit('/ca/en/personal/bank-accounts/chequing-accounts/day-to-day-banking');
    await crumbs.parentCrumbs();
    await crumbs.parentCrumbs();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
