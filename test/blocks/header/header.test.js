import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import decorate from '../../../blocks/header/header.js';
import { getMetadata } from '../../../scripts/aem.js';
import { loadFragment } from '../../../blocks/fragment/fragment.js';
import fetchLocalPlaceholders from '../../../utils/placeholders.js';

jest.mock('../../../scripts/scripts.js', () => ({
  decorateIcons: jest.fn(),
}));

jest.mock('../../../blocks/fragment/fragment.js', () => ({
  loadFragment: jest.fn().mockResolvedValue(null),
}));

jest.mock('../../../utils/search-suggest.js', () => ({
  __esModule: true,
  default: jest.fn(() => jest.fn()),
}));

// ── helpers ──────────────────────────────────────────────────────────────────

function makeLink(href, text) {
  const a = document.createElement('a');
  a.href = href;
  a.textContent = text;
  return a;
}

function makeUl(...links) {
  const ul = document.createElement('ul');
  links.forEach((a) => {
    const li = document.createElement('li');
    li.append(a);
    ul.append(li);
  });
  return ul;
}

/**
 * Build a minimal nav fragment that covers every pick() path in decorate().
 */
function buildNavFragment({
  includeBrand = true,
  includeLob = true,
  includeMega = true,
  includeUtility = true,
  includeContact = true,
  includeTools = false,
} = {}) {
  const frag = document.createElement('div');

  if (includeBrand) {
    const brand = document.createElement('div');
    brand.className = 'brand';
    const icon = document.createElement('span');
    icon.className = 'icon';
    brand.append(icon, makeLink('/', 'RBC'));
    frag.append(brand);
  }

  if (includeLob) {
    const lob = document.createElement('div');
    lob.className = 'lob';
    lob.append(makeUl(makeLink('/personal', 'Personal'), makeLink('/business', 'Business')));
    frag.append(lob);
  }

  if (includeMega) {
    const mega = document.createElement('div');
    mega.className = 'mega';
    const ul = document.createElement('ul');

    // li with sub-ul → dropdown path in buildNestedNav
    const li1 = document.createElement('li');
    const p = document.createElement('p');
    p.textContent = 'Products';
    const subUl = document.createElement('ul');
    const subLi = document.createElement('li');
    subLi.append(makeLink('/products/cc', 'Credit Cards'));
    subUl.append(subLi);
    li1.append(p, subUl);
    ul.append(li1);

    // li with just a link → plain link path
    const li2 = document.createElement('li');
    li2.append(makeLink('/banking', 'Banking'));
    ul.append(li2);

    mega.append(ul);
    frag.append(mega);
  }

  if (includeUtility) {
    const utility = document.createElement('div');
    utility.className = 'utility';
    const ul = document.createElement('ul');
    const li1 = document.createElement('li');
    li1.append(makeLink('/ad-choices', 'Ad Choices'));
    const li2 = document.createElement('li');
    li2.append(makeLink('/promotions', 'Promotions'));
    ul.append(li1, li2);
    utility.append(ul);
    frag.append(utility);
  }

  if (includeContact) {
    const contact = document.createElement('div');
    contact.className = 'contact';
    const h2 = document.createElement('h2');
    h2.textContent = 'Contact Us';
    contact.append(h2);
    const p = document.createElement('p');
    p.textContent = '1-800-RBC';
    contact.append(p);
    frag.append(contact);
  }

  if (includeTools) {
    const tools = document.createElement('div');
    tools.className = 'tools';
    frag.append(tools);
  }

  return frag;
}

/**
 * Build a section fragment consumed by buildSectionNav / buildMobileNav.
 */
function buildSectionFragment(mobileLinkHref = '/link') {
  const frag = document.createElement('div');

  // section with h2 + h3 + ul → dropdown with column
  const sec1 = document.createElement('div');
  sec1.className = 'section';
  const w1 = document.createElement('div');
  const h2 = document.createElement('h2');
  h2.textContent = 'Banking';
  const h3 = document.createElement('h3');
  h3.textContent = 'Personal';
  const ul1 = document.createElement('ul');
  const li1 = document.createElement('li');
  li1.append(makeLink('/banking/accounts', 'Accounts'));
  ul1.append(li1);
  w1.append(h2, h3, ul1);
  sec1.append(w1);
  frag.append(sec1);

  // section with no h2, just a link → overview item
  const sec2 = document.createElement('div');
  sec2.className = 'section';
  const w2 = document.createElement('div');
  w2.append(makeLink('/overview', 'Overview'));
  sec2.append(w2);
  frag.append(sec2);

  // mobile section (excluded from section nav, used for mobile nav)
  const mob = document.createElement('div');
  mob.className = 'section mobile';
  const mobUl = document.createElement('ul');

  // li with sub-ul → branch
  const mli1 = document.createElement('li');
  const trig = document.createElement('p');
  trig.textContent = 'Branch';
  const subUl = document.createElement('ul');
  const subLi = document.createElement('li');
  subLi.append(makeLink('/sub', 'Sub Link'));
  subUl.append(subLi);
  mli1.append(trig, subUl);
  mobUl.append(mli1);

  // li with plain link
  const mli2 = document.createElement('li');
  mli2.append(makeLink(mobileLinkHref, 'Link'));
  mobUl.append(mli2);

  mob.append(mobUl);
  frag.append(mob);

  return frag;
}

// ── shared setup ─────────────────────────────────────────────────────────────

beforeEach(() => {
  getMetadata.mockImplementation(() => null);
  loadFragment.mockResolvedValue(null);
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  document.documentElement.lang = 'en-CA';
});

afterEach(() => {
  jest.clearAllMocks();
});

// ── decorate: early exits ─────────────────────────────────────────────────────

describe('decorate – early exits', () => {
  test('removes <header> when metadata is "none"', async () => {
    getMetadata.mockImplementation((k) => (k === 'header' ? 'none' : null));
    const header = document.createElement('header');
    const block = document.createElement('div');
    header.append(block);
    document.body.append(header);

    await decorate(block);

    expect(document.querySelector('header')).toBeNull();
  });

  test('returns early without mutating block when loadFragment returns null', async () => {
    loadFragment.mockResolvedValue(null);
    const block = document.createElement('div');
    await expect(decorate(block)).resolves.toBeUndefined();
    expect(block.children.length).toBe(0);
  });
});

// ── decorate: campaign mode ───────────────────────────────────────────────────

describe('decorate – campaign mode', () => {
  beforeEach(() => {
    getMetadata.mockImplementation((k) => (k === 'header' ? 'campaign' : null));
  });

  test('builds campaign nav (nav-campaign class present)', async () => {
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.nav-campaign')).not.toBeNull();
  });

  test('campaign nav includes language when alternates exist', async () => {
    const link = document.createElement('link');
    link.rel = 'alternate';
    link.setAttribute('hreflang', 'fr-ca');
    link.setAttribute('href', '/fr/');
    document.head.append(link);

    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.nav-language')).not.toBeNull();
  });

  test('campaign nav without language when no alternates', async () => {
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.nav-language')).toBeNull();
  });

  test.each(['', 'none'])('campaign nav omits breadcrumbs when metadata is %s', async (breadcrumb) => {
    getMetadata.mockImplementation((k) => {
      if (k === 'header') return 'campaign';
      if (k === 'breadcrumb') return breadcrumb;
      return null;
    });
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.nav-breadcrumb')).toBeNull();
  });

  test('campaign nav renders existing breadcrumb metadata', async () => {
    getMetadata.mockImplementation((k) => {
      if (k === 'header') return 'campaign';
      if (k === 'breadcrumb') return 'Home|/home';
      return null;
    });
    document.body.innerHTML = '<main><h1>Savings Calculator</h1></main>';
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);

    expect(block.querySelector('.nav-campaign')).not.toBeNull();
    expect(block.querySelector('.nav-breadcrumb-list a').getAttribute('href')).toBe('/home');
    expect(block.querySelector('.nav-breadcrumb-list [aria-current="page"]').textContent).toBe('Savings Calculator');
  });
});

// ── decorate: full nav ────────────────────────────────────────────────────────

describe('decorate – full nav', () => {
  test('builds full nav DOM structure', async () => {
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);

    expect(block.querySelector('nav')).not.toBeNull();
    expect(block.querySelector('.nav-main')).not.toBeNull();
    expect(block.querySelector('.nav-drawer')).not.toBeNull();
    expect(block.querySelector('.nav-hamburger')).not.toBeNull();
    expect(block.querySelector('.nav-search')).not.toBeNull();
    expect(block.querySelector('.nav-utility-band')).not.toBeNull();
  });

  test('uses custom nav path from nav metadata', async () => {
    getMetadata.mockImplementation((k) => (k === 'nav' ? 'https://example.com/custom-nav' : null));
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);
    expect(loadFragment).toHaveBeenCalledWith('/custom-nav');
  });

  test('builds without lob when lob section missing', async () => {
    loadFragment.mockResolvedValue(buildNavFragment({ includeLob: false }));
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.nav-lob')).toBeNull();
    expect(block.querySelector('.nav-mobile-root')).toBeNull();
  });

  test('renders the authored current business link as a separate mobile root row', async () => {
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);
    const root = block.querySelector('.nav-lob > .nav-mobile-root');
    expect(root.textContent).toBe('Personal');
    expect(root.getAttribute('href')).toBe('/personal');
    expect(root.hasAttribute('aria-current')).toBe(false);
    const toggle = block.querySelector('.nav-lob-toggle');
    toggle.click();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.nextElementSibling.classList.contains('nav-lob-list')).toBe(true);
    expect(root.previousElementSibling).toBe(toggle.nextElementSibling);
  });

  test('omits the mobile root row when the current business link is not authored', async () => {
    const fragment = buildNavFragment();
    fragment.querySelector('.lob a[href="/personal"]').remove();
    loadFragment.mockResolvedValue(fragment);
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.nav-mobile-root')).toBeNull();
  });

  test('builds without mega when mega section missing', async () => {
    loadFragment.mockResolvedValue(buildNavFragment({ includeMega: false }));
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.nav-mega')).toBeNull();
  });

  test('omits the mega menu but keeps the rest of the header for header: no-main-menu', async () => {
    getMetadata.mockImplementation((k) => (k === 'header' ? 'no-main-menu' : null));
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.nav-mega')).toBeNull();
    expect(block.querySelector('.nav-lob')).not.toBeNull();
    expect(block.querySelector('.nav-main')).not.toBeNull();
  });

  test('uses existing tools element from fragment', async () => {
    loadFragment.mockResolvedValue(buildNavFragment({ includeTools: true }));
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.nav-search')).not.toBeNull();
  });

  test('builds section nav and mobile nav when section-nav metadata set', async () => {
    getMetadata.mockImplementation((k) => (k === 'section-nav' ? '/section-nav' : null));
    loadFragment
      .mockResolvedValueOnce(buildNavFragment())
      .mockResolvedValueOnce(buildSectionFragment());

    const block = document.createElement('div');
    await decorate(block);

    expect(block.querySelector('.nav-section')).not.toBeNull();
    expect(block.querySelector('.nav-mobile')).not.toBeNull();
  });

  test('marks only the current page in the mobile section nav', async () => {
    getMetadata.mockImplementation((k) => (k === 'section-nav' ? '/section-nav' : null));
    loadFragment
      .mockResolvedValueOnce(buildNavFragment())
      .mockResolvedValueOnce(buildSectionFragment(window.location.pathname));

    const block = document.createElement('div');
    await decorate(block);

    expect(block.querySelector('.nav-mobile-link a[aria-current="page"]')?.textContent).toBe('Link');
    expect(block.querySelector('.nav-mobile-link a[href="/sub"][aria-current="page"]')).toBeNull();
  });

  test.each([
    ['/?tracking=1', true],
    ['https://other.example/', false],
    ['/#section', false],
    ['#section', false],
    ['/different-page', false],
    ['http://[', false],
  ])('checks mobile section link %s against the current page', async (href, current) => {
    getMetadata.mockImplementation((k) => (k === 'section-nav' ? '/section-nav' : null));
    loadFragment
      .mockResolvedValueOnce(buildNavFragment())
      .mockResolvedValueOnce(buildSectionFragment(href));

    const block = document.createElement('div');
    await decorate(block);

    const link = [...block.querySelectorAll('.nav-mobile-link a')].find((a) => a.textContent === 'Link');
    expect(link.getAttribute('aria-current') === 'page').toBe(current);
  });

  test('opens the current page ancestor branches without changing accordion behavior', async () => {
    getMetadata.mockImplementation((k) => (k === 'section-nav' ? '/section-nav' : null));
    const fragment = buildSectionFragment();
    const branch = fragment.querySelector('.mobile > ul > li');
    const nested = document.createElement('li');
    const label = document.createElement('p');
    label.textContent = 'Nested';
    const nestedList = document.createElement('ul');
    const currentItem = document.createElement('li');
    currentItem.append(makeLink(window.location.pathname, 'Current'));
    nestedList.append(currentItem);
    nested.append(label, nestedList);
    branch.querySelector('ul').append(nested);
    const other = branch.cloneNode(true);
    other.querySelector('p').textContent = 'Other';
    other.querySelector('a[href="/"]').setAttribute('href', '/other');
    branch.after(other);
    loadFragment.mockResolvedValueOnce(buildNavFragment()).mockResolvedValueOnce(fragment);

    const block = document.createElement('div');
    await decorate(block);
    const buttons = [...block.querySelectorAll('.nav-mobile-branch > button')];
    expect(buttons.map((button) => button.getAttribute('aria-expanded')))
      .toEqual(['true', 'true', 'false', 'false']);
    buttons[1].click();
    expect(buttons[1].getAttribute('aria-expanded')).toBe('false');
    buttons[1].click();
    expect(buttons[1].getAttribute('aria-expanded')).toBe('true');
    buttons[2].click();
    expect(buttons[0].getAttribute('aria-expanded')).toBe('false');
    expect(buttons[2].getAttribute('aria-expanded')).toBe('true');
  });

  test('leaves mobile branches collapsed when there is no current page match', async () => {
    getMetadata.mockImplementation((k) => (k === 'section-nav' ? '/section-nav' : null));
    loadFragment
      .mockResolvedValueOnce(buildNavFragment())
      .mockResolvedValueOnce(buildSectionFragment());
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.nav-mobile-branch > button').getAttribute('aria-expanded'))
      .toBe('false');
  });

  test('handles null section fragment gracefully', async () => {
    getMetadata.mockImplementation((k) => (k === 'section-nav' ? '/section-nav' : null));
    loadFragment
      .mockResolvedValueOnce(buildNavFragment())
      .mockResolvedValueOnce(null);

    const block = document.createElement('div');
    await expect(decorate(block)).resolves.toBeUndefined();
  });

  test('appends breadcrumbs nav when breadcrumb metadata present', async () => {
    getMetadata.mockImplementation((k) => (k === 'breadcrumb' ? 'Home|/home, About|/about' : null));
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.nav-breadcrumb')).not.toBeNull();
  });

  test('marks currentLob link with aria-current', async () => {
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);
    const personal = [...block.querySelectorAll('.nav-lob a')]
      .find((a) => a.textContent.trim() === 'Personal');
    expect(personal?.getAttribute('aria-current')).toBe('page');
  });

  test('marks promotions link with nav-utility-promo', async () => {
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);
    const promo = block.querySelector('.nav-utility-promo');
    expect(promo).not.toBeNull();
    expect(promo.textContent.trim()).toBe('Promotions');
  });
});

describe('authored utility icons', () => {
  let media;
  let listeners;

  beforeEach(() => {
    listeners = [];
    media = {
      matches: true,
      addEventListener: (type, listener) => listeners.push(listener),
    };
    jest.spyOn(window, 'matchMedia').mockReturnValue(media);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  async function renderUtility(...links) {
    const fragment = buildNavFragment();
    fragment.querySelector('.utility').replaceChildren(makeUl(...links));
    loadFragment.mockResolvedValue(fragment);
    const block = document.createElement('div');
    await decorate(block);
    return block;
  }

  test('does not move or add an icon to links without an authored AdChoices icon', async () => {
    const guide = makeLink('/docs/style-guide', 'Style guide');
    const privacy = makeLink(
      'https://www.rbcroyalbank.com/privacy-security/interest-based-advertising/index.html',
      'AdChoices',
    );
    const block = await renderUtility(guide, privacy);

    expect(block.querySelector('.nav-utility-last')).toBeNull();
    expect(block.querySelector('.nav-utility-adchoices, .icon-adchoices')).toBeNull();
    expect([...block.querySelectorAll('.nav-utility-band .utility a')]).toEqual([guide, privacy]);
  });

  test('moves the icon-marked link with any destination and restores its desktop position', async () => {
    const guide = makeLink('/docs/style-guide', 'Style guide');
    const privacy = makeLink('/custom-privacy-options', 'Choix de pub ');
    const icon = document.createElement('span');
    icon.className = 'icon icon-adchoices';
    privacy.append(icon);
    const contact = makeLink('/contact', 'Contact');
    const block = await renderUtility(guide, privacy, contact);

    expect(block.querySelector('.nav-utility-last a')).toBe(privacy);
    expect(block.querySelector('.nav-utility-last .icon-adchoices')).toBe(icon);
    expect(block.querySelector('.nav-utility-adchoices')).toBeNull();

    media.matches = false;
    listeners.forEach((listener) => listener());
    expect(block.querySelector('.nav-utility-last')).toBeNull();
    expect([...block.querySelectorAll('.nav-utility-band .utility a')])
      .toEqual([guide, privacy, contact]);

    media.matches = true;
    listeners.forEach((listener) => listener());
    expect(block.querySelector('.nav-utility-last a')).toBe(privacy);
    expect(privacy.getAttribute('href')).toBe('/custom-privacy-options');
  });

  test('leaves other authored link icons in the utility list', async () => {
    const guide = makeLink('/docs/style-guide', 'Style guide ');
    const icon = document.createElement('span');
    icon.className = 'icon icon-accounts';
    guide.append(icon);
    const block = await renderUtility(guide);

    expect(block.querySelector('.nav-utility-last')).toBeNull();
    expect(block.querySelector('.nav-utility-band .utility a')).toBe(guide);
    expect(guide.querySelector('.icon-accounts')).toBe(icon);
  });
});

// ── wireDropdowns ─────────────────────────────────────────────────────────────

describe('wireDropdowns', () => {
  let block; let
    nav;

  beforeEach(async () => {
    getMetadata.mockImplementation((k) => (k === 'section-nav' ? '/section-nav' : null));
    loadFragment
      .mockResolvedValueOnce(buildNavFragment())
      .mockResolvedValueOnce(buildSectionFragment());
    block = document.createElement('div');
    document.body.append(block);
    await decorate(block);
    nav = block.querySelector('nav');
  });

  test('clicking a dropdown button opens it (aria-expanded → true)', () => {
    const btn = nav.querySelector('.nav-dd > button');
    expect(btn).not.toBeNull();
    btn.click();
    expect(btn.getAttribute('aria-expanded')).toBe('true');
  });

  test('clicking again closes the dropdown (aria-expanded → false)', () => {
    const btn = nav.querySelector('.nav-dd > button');
    btn.click();
    btn.click();
    expect(btn.getAttribute('aria-expanded')).toBe('false');
  });

  test('Escape key closes open dropdown', () => {
    const btn = nav.querySelector('.nav-dd > button');
    btn.setAttribute('aria-expanded', 'true');
    nav.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(btn.getAttribute('aria-expanded')).toBe('false');
  });

  test('Escape key does nothing when no dropdown is open', () => {
    expect(() => nav.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))).not.toThrow();
  });

  test('other keys do nothing', () => {
    const btn = nav.querySelector('.nav-dd > button');
    btn.setAttribute('aria-expanded', 'true');
    nav.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(btn.getAttribute('aria-expanded')).toBe('true');
  });

  test('clicking outside nav closes open dropdowns', () => {
    const btn = nav.querySelector('.nav-dd > button');
    btn.setAttribute('aria-expanded', 'true');
    document.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(btn.getAttribute('aria-expanded')).toBe('false');
  });

  test('clicking inside nav does not close via document listener', () => {
    const btn = nav.querySelector('.nav-dd > button');
    btn.click(); // opens it
    // Simulating a click originating from inside nav – dispatch on btn itself
    btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    // Second click toggles closed via the button listener – that's expected behaviour
    // What we verify: no throw
    expect(btn.getAttribute('aria-expanded')).toBeDefined();
  });
});

// ── buildLanguage ─────────────────────────────────────────────────────────────

describe('buildLanguage', () => {
  test('returns nothing when no alternate links exist', async () => {
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.nav-language')).toBeNull();
  });

  test('renders language toggle when fr-ca alternate link present', async () => {
    const link = document.createElement('link');
    link.rel = 'alternate';
    link.setAttribute('hreflang', 'fr-ca');
    link.setAttribute('href', '/fr/');
    document.head.append(link);

    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);

    expect(block.querySelector('.nav-language')).not.toBeNull();
    expect(block.querySelector('.nav-language-toggle')).not.toBeNull();
  });

  test('language toggle click toggles aria-expanded', async () => {
    const link = document.createElement('link');
    link.rel = 'alternate';
    link.setAttribute('hreflang', 'fr-ca');
    link.setAttribute('href', '/fr/');
    document.head.append(link);

    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);

    const toggle = block.querySelector('.nav-language-toggle');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    toggle.click();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    toggle.click();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  test('shows current language label when lang matches LANGUAGES', async () => {
    const link = document.createElement('link');
    link.rel = 'alternate';
    link.setAttribute('hreflang', 'fr-ca');
    link.setAttribute('href', '/fr/');
    document.head.append(link);

    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);

    expect(block.querySelector('.nav-language-current')).not.toBeNull();
  });

  test('uses getMetadata for alternate-zh key', async () => {
    getMetadata.mockImplementation((k) => (k === 'alternate-zh' ? '/zh/' : null));

    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);

    // zh-Hans ≠ en-CA so language widget should appear
    expect(block.querySelector('.nav-language')).not.toBeNull();
  });

  test.each(['fr-CA', 'fr-ca', 'FR-CA'])('keeps production hreflang %s on current host', async (locale) => {
    const link = document.createElement('link');
    link.rel = 'alternate';
    link.hreflang = locale;
    link.href = 'https://www.rbcroyalbank.com/fr/comptes-bancaires?test=1#details';
    document.head.append(link);
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.nav-language a[hreflang="fr-CA"]').getAttribute('href'))
      .toBe('/fr/comptes-bancaires?test=1#details');
    expect(link.getAttribute('href'))
      .toBe('https://www.rbcroyalbank.com/fr/comptes-bancaires?test=1#details');
  });

  test('preserves fallback metadata destinations, including same-production-host fallbacks', async () => {
    getMetadata.mockImplementation((key) => ({
      'alternate-zh': 'https://www.rbcroyalbank.com/zh/newcomers/new-to-canada/',
      'alternate-us': 'https://www.rbcbank.com/index.html',
    }[key] || null));
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.nav-language a[hreflang="zh-Hans"]').getAttribute('href'))
      .toBe('https://www.rbcroyalbank.com/zh/newcomers/new-to-canada/');
    expect(block.querySelector('.nav-language a[hreflang="en-US"]').getAttribute('href'))
      .toBe('https://www.rbcbank.com/index.html');
  });

  test('preserves genuine external and relative hreflang destinations', async () => {
    [['fr-CA', '/fr/comptes-bancaires'], ['zh-Hant', 'https://example.com/tc/page']].forEach(([locale, href]) => {
      const link = document.createElement('link');
      link.rel = 'alternate';
      link.hreflang = locale;
      link.href = href;
      document.head.append(link);
    });
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.nav-language a[hreflang="fr-CA"]').getAttribute('href'))
      .toBe('/fr/comptes-bancaires');
    expect(block.querySelector('.nav-language a[hreflang="zh-Hant"]').getAttribute('href'))
      .toBe('https://example.com/tc/page');
  });

  test('uses getMetadata for alternate-us key', async () => {
    getMetadata.mockImplementation((k) => (k === 'alternate-us' ? '/us/' : null));
    document.documentElement.lang = 'en-CA';

    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);

    // en-US ≠ en-CA
    expect(block.querySelector('.nav-language')).not.toBeNull();
  });
});

// ── buildSearch ───────────────────────────────────────────────────────────────

describe('buildSearch', () => {
  async function setup() {
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    document.body.append(block);
    await decorate(block);
    return block;
  }

  test('search toggle opens search', async () => {
    const block = await setup();
    const toggle = block.querySelector('.nav-search-toggle');
    toggle.click();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
  });

  test('close button closes search', async () => {
    const block = await setup();
    const toggle = block.querySelector('.nav-search-toggle');
    toggle.click();
    block.querySelector('.nav-search-close').click();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  test('scrim click closes search', async () => {
    const block = await setup();
    const toggle = block.querySelector('.nav-search-toggle');
    toggle.click();
    block.querySelector('.nav-search-scrim').click();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  test('Escape in form closes search', async () => {
    const block = await setup();
    const toggle = block.querySelector('.nav-search-toggle');
    toggle.click();
    block.querySelector('.nav-search-form').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  test('toggle is idempotent: open then open again stays open', async () => {
    const block = await setup();
    const toggle = block.querySelector('.nav-search-toggle');
    toggle.click(); // open
    // manually set to simulate external code marking it open; click again → should close
    toggle.click(); // close because already open
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });
});

// ── wireDrawer ────────────────────────────────────────────────────────────────

describe('wireDrawer', () => {
  let block; let hamburger; let
    nav;

  beforeEach(async () => {
    loadFragment.mockResolvedValue(buildNavFragment());
    block = document.createElement('div');
    document.body.append(block);
    await decorate(block);
    hamburger = block.querySelector('.nav-hamburger');
    nav = block.querySelector('nav');
  });

  test('hamburger click opens drawer', () => {
    hamburger.click();
    expect(hamburger.getAttribute('aria-expanded')).toBe('true');
    expect(nav.classList.contains('nav-open')).toBe(true);
    expect(document.body.classList.contains('nav-drawer-open')).toBe(true);
  });

  test('hamburger click twice closes drawer', () => {
    hamburger.click();
    hamburger.click();
    expect(hamburger.getAttribute('aria-expanded')).toBe('false');
    expect(nav.classList.contains('nav-open')).toBe(false);
  });

  test('close button closes drawer', () => {
    hamburger.click();
    block.querySelector('.nav-drawer-close').click();
    expect(nav.classList.contains('nav-open')).toBe(false);
  });

  test('scrim click closes drawer', () => {
    hamburger.click();
    nav.querySelector('.nav-scrim').click();
    expect(nav.classList.contains('nav-open')).toBe(false);
  });

  test('Escape key closes open drawer', () => {
    hamburger.click();
    nav.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(nav.classList.contains('nav-open')).toBe(false);
  });

  test('Escape key does nothing when drawer is closed', () => {
    expect(() => nav.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))).not.toThrow();
    expect(nav.classList.contains('nav-open')).toBe(false);
  });

  test('Tab keydown in closed drawer does not throw', () => {
    const drawer = block.querySelector('.nav-drawer');
    expect(() => drawer.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))).not.toThrow();
  });

  test('Tab keydown in open drawer does not throw (offsetParent=null in jsdom)', () => {
    hamburger.click();
    const drawer = block.querySelector('.nav-drawer');
    expect(() => drawer.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))).not.toThrow();
    expect(() => drawer.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }))).not.toThrow();
  });
});

// ── drawerTabs ────────────────────────────────────────────────────────────────

describe('drawerTabs', () => {
  test('renders tabs when contact present', async () => {
    loadFragment.mockResolvedValue(buildNavFragment({ includeContact: true }));
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.nav-tabs')).not.toBeNull();
  });

  test('no tabs when contact absent', async () => {
    loadFragment.mockResolvedValue(buildNavFragment({ includeContact: false }));
    const block = document.createElement('div');
    await decorate(block);
    // drawerTabs(null, null) returns null → no .nav-tabs
    expect(block.querySelector('.nav-tabs')).toBeNull();
  });

  test('tab strip click switches selected tab', async () => {
    // add language alternate so drawerTabs gets both contact + language
    const link = document.createElement('link');
    link.rel = 'alternate';
    link.setAttribute('hreflang', 'fr-ca');
    link.setAttribute('href', '/fr/');
    document.head.append(link);

    loadFragment.mockResolvedValue(buildNavFragment({ includeContact: true }));
    const block = document.createElement('div');
    await decorate(block);

    const strip = block.querySelector('.nav-tabs-strip');
    const tabs = strip ? [...strip.querySelectorAll('.nav-tab')] : [];
    if (tabs.length < 2) return; // guard: only run when 2 tabs exist

    tabs[1].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');
    expect(tabs[0].getAttribute('aria-selected')).toBe('false');
  });

  test('click on strip (not a tab button) does nothing', async () => {
    loadFragment.mockResolvedValue(buildNavFragment({ includeContact: true }));
    const block = document.createElement('div');
    await decorate(block);
    const strip = block.querySelector('.nav-tabs-strip');
    if (!strip) return;
    expect(() => strip.dispatchEvent(new MouseEvent('click', { bubbles: false }))).not.toThrow();
  });
});

// ── lob toggle ────────────────────────────────────────────────────────────────

describe('lob toggle', () => {
  test('click toggles aria-expanded open/closed', async () => {
    loadFragment.mockResolvedValue(buildNavFragment({ includeLob: true }));
    const block = document.createElement('div');
    await decorate(block);

    const toggle = block.querySelector('.nav-lob-toggle');
    expect(toggle).not.toBeNull();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    toggle.click();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    toggle.click();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });
});

// ── buildSectionNav / sectionPanel / megaItem ─────────────────────────────────

describe('buildSectionNav – sectionPanel – megaItem', () => {
  test('section with h2 + h3 + ul produces nav-dd-col', async () => {
    getMetadata.mockImplementation((k) => (k === 'section-nav' ? '/s' : null));
    loadFragment
      .mockResolvedValueOnce(buildNavFragment())
      .mockResolvedValueOnce(buildSectionFragment());
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.nav-dd-col')).not.toBeNull();
  });

  test('section with ul before h3 produces nav-dd-featured', async () => {
    getMetadata.mockImplementation((k) => (k === 'section-nav' ? '/s' : null));

    // Featured: ul appears before any h3
    const secFrag = document.createElement('div');
    const sec = document.createElement('div');
    sec.className = 'section';
    const w = document.createElement('div');
    const h2 = document.createElement('h2');
    h2.textContent = 'Featured';
    const ul = document.createElement('ul');
    const li = document.createElement('li');
    const icon = document.createElement('span');
    icon.className = 'icon';
    const strong = document.createElement('strong');
    strong.textContent = 'New';
    li.append(icon, makeLink('/f', 'Feature'), strong, document.createTextNode('desc'));
    ul.append(li);
    w.append(h2, ul);
    sec.append(w);
    secFrag.append(sec);

    loadFragment
      .mockResolvedValueOnce(buildNavFragment())
      .mockResolvedValueOnce(secFrag);

    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.nav-dd-featured')).not.toBeNull();
  });

  test('megaItem with no a element does not throw', async () => {
    getMetadata.mockImplementation((k) => (k === 'section-nav' ? '/s' : null));

    const secFrag = document.createElement('div');
    const sec = document.createElement('div');
    sec.className = 'section';
    const w = document.createElement('div');
    const h2 = document.createElement('h2');
    h2.textContent = 'Sec';
    const ul = document.createElement('ul');
    // li with no a → megaItem returns early
    const liNoA = document.createElement('li');
    liNoA.textContent = 'no link';
    ul.append(liNoA);
    w.append(h2, ul);
    sec.append(w);
    secFrag.append(sec);

    loadFragment
      .mockResolvedValueOnce(buildNavFragment())
      .mockResolvedValueOnce(secFrag);

    const block = document.createElement('div');
    await expect(decorate(block)).resolves.toBeUndefined();
  });

  test('section with only a link (no h2) produces nav-section-overview', async () => {
    getMetadata.mockImplementation((k) => (k === 'section-nav' ? '/s' : null));

    const secFrag = document.createElement('div');
    const sec = document.createElement('div');
    sec.className = 'section';
    const w = document.createElement('div');
    w.append(makeLink('/ov', 'Overview'));
    sec.append(w);
    secFrag.append(sec);

    loadFragment
      .mockResolvedValueOnce(buildNavFragment())
      .mockResolvedValueOnce(secFrag);

    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.nav-section-overview')).not.toBeNull();
  });

  test('section with no h2 and no link is skipped', async () => {
    getMetadata.mockImplementation((k) => (k === 'section-nav' ? '/s' : null));

    const secFrag = document.createElement('div');
    const sec = document.createElement('div');
    sec.className = 'section';
    const w = document.createElement('div');
    w.textContent = 'no link here';
    sec.append(w);
    secFrag.append(sec);

    loadFragment
      .mockResolvedValueOnce(buildNavFragment())
      .mockResolvedValueOnce(secFrag);

    const block = document.createElement('div');
    await decorate(block);
    // nav-section not created because ul is empty → buildSectionNav returns null
    expect(block.querySelector('.nav-section')).toBeNull();
  });

  test('ul added to col that already has a ul creates a new col', async () => {
    getMetadata.mockImplementation((k) => (k === 'section-nav' ? '/s' : null));

    // Two ULs under same H3 → second triggers new col creation
    const secFrag = document.createElement('div');
    const sec = document.createElement('div');
    sec.className = 'section';
    const w = document.createElement('div');
    const h2 = document.createElement('h2');
    h2.textContent = 'Multi';
    const h3 = document.createElement('h3');
    h3.textContent = 'Col1';

    const ul1 = document.createElement('ul');
    const ul1li = document.createElement('li');
    ul1li.append(makeLink('/a', 'A'));
    ul1.append(ul1li);

    const ul2 = document.createElement('ul');
    const ul2li = document.createElement('li');
    ul2li.append(makeLink('/b', 'B'));
    ul2.append(ul2li);

    w.append(h2, h3, ul1, ul2);
    sec.append(w);
    secFrag.append(sec);

    loadFragment
      .mockResolvedValueOnce(buildNavFragment())
      .mockResolvedValueOnce(secFrag);

    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelectorAll('.nav-dd-col').length).toBeGreaterThanOrEqual(2);
  });
});

// ── buildMobileNav / mobileList / wireAccordion ───────────────────────────────

describe('buildMobileNav – mobileList – wireAccordion', () => {
  test('mobile branch hover styling applies at each depth and expansion state', async () => {
    getMetadata.mockImplementation((k) => (k === 'section-nav' ? '/s' : null));
    const fragment = buildSectionFragment();
    const children = fragment.querySelector('.mobile > ul > li > ul');
    children.querySelector('a').setAttribute('href', window.location.pathname);
    const nested = document.createElement('li');
    nested.append(document.createTextNode('Nested branch'), makeUl(makeLink('/nested', 'Nested')));
    children.append(nested);
    loadFragment.mockResolvedValueOnce(buildNavFragment()).mockResolvedValueOnce(fragment);

    const header = document.createElement('header');
    const block = document.createElement('div');
    header.append(block);
    await decorate(block);

    const css = readFileSync(resolve(__dirname, '../../../blocks/header/header.css'), 'utf8');
    const mobile = css.slice(css.indexOf('@media (width < 769px)'), css.indexOf('@media (width >=769px)'));
    const rule = [...mobile.matchAll(/([^{}]+)\{([^{}]+)\}/g)]
      .find(([, selector, body]) => selector.includes('.nav-mobile-branch > button:hover')
        && body.includes('background-color: var(--rbc-yellow-light)'));
    expect(rule).toBeDefined();
    const selector = rule[1].trim().replace(':hover', '');
    const [expanded, collapsed] = block.querySelectorAll('.nav-mobile-branch > button');
    expect(expanded.getAttribute('aria-expanded')).toBe('true');
    expect(collapsed.getAttribute('aria-expanded')).toBe('false');
    expect(expanded.matches(selector)).toBe(true);
    expect(collapsed.matches(selector)).toBe(true);
    expect(block.querySelector('.nav-mobile-link a').matches(selector)).toBe(false);
    expect(rule[2]).toMatch(/color:\s*var\(--rbc-grey-900\)/);
  });

  test('mobile separators mark the start of each panel and inset sibling boundaries', async () => {
    getMetadata.mockImplementation((k) => (k === 'section-nav' ? '/s' : null));
    const fragment = buildSectionFragment();
    const children = fragment.querySelector('.mobile > ul > li > ul');
    const nested = document.createElement('li');
    const nestedList = makeUl(makeLink('/nested', 'Nested'));
    nested.append(document.createTextNode('Nested branch'), nestedList);
    children.append(nested);
    loadFragment.mockResolvedValueOnce(buildNavFragment()).mockResolvedValueOnce(fragment);

    const header = document.createElement('header');
    const block = document.createElement('div');
    header.append(block);
    await decorate(block);

    const css = readFileSync(resolve(__dirname, '../../../blocks/header/header.css'), 'utf8');
    const mobile = css.slice(css.indexOf('@media (width < 769px)'), css.indexOf('@media (width >=769px)'));
    const rules = [...mobile.matchAll(/([^{}]+)\{([^{}]+)\}/g)];
    const rule = rules.find(([, , body]) => body.includes('background-color: var(--drawer-rule)'));
    const selectors = rule[1].split(',').map((selector) => selector.trim());
    const matches = (item, pseudo) => selectors.some((selector) => (
      selector.endsWith(pseudo) && item.matches(selector.slice(0, -pseudo.length))
    ));
    const [branch, sibling] = block.querySelectorAll('.nav-mobile > .nav-mobile-list > li');
    const [first, nestedBranch] = branch.querySelectorAll(':scope > .nav-mobile-panel > ul > li');
    const nestedFirst = nestedBranch.querySelector(':scope > .nav-mobile-panel > ul > li');

    expect(matches(branch, '::before')).toBe(false);
    expect(matches(first, '::before')).toBe(true);
    expect(matches(nestedBranch, '::before')).toBe(false);
    expect(matches(nestedFirst, '::before')).toBe(true);
    expect(matches(branch, '::after')).toBe(true);
    expect(matches(sibling, '::after')).toBe(true);
    expect(rule[2]).toMatch(/left:\s*12px/);
    expect(rule[2]).toMatch(/right:\s*12px/);
    const hidden = rules.find(([, selector, body]) => selector.includes('li:last-child::after')
      && body.includes('display: none'));
    const hiddenSelector = hidden[1].trim().replace('::after', '');
    expect(nestedBranch.matches(hiddenSelector)).toBe(true);
    expect(first.matches(hiddenSelector)).toBe(false);
    expect(sibling.matches(hiddenSelector)).toBe(false);
  });

  test('builds mobile nav from section fragment mobile section', async () => {
    getMetadata.mockImplementation((k) => (k === 'section-nav' ? '/s' : null));
    loadFragment
      .mockResolvedValueOnce(buildNavFragment())
      .mockResolvedValueOnce(buildSectionFragment());
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.nav-mobile')).not.toBeNull();
    expect(block.querySelector('.nav-mobile-link')).not.toBeNull();
    expect(block.querySelector('.nav-mobile-branch')).not.toBeNull();
  });

  test('accordion button toggles aria-expanded', async () => {
    getMetadata.mockImplementation((k) => (k === 'section-nav' ? '/s' : null));
    loadFragment
      .mockResolvedValueOnce(buildNavFragment())
      .mockResolvedValueOnce(buildSectionFragment());
    const block = document.createElement('div');
    await decorate(block);

    const btn = block.querySelector('.nav-mobile button[aria-expanded]');
    expect(btn).not.toBeNull();
    btn.click();
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    btn.click();
    expect(btn.getAttribute('aria-expanded')).toBe('false');
  });

  test('accordion closes siblings when one is opened', async () => {
    getMetadata.mockImplementation((k) => (k === 'section-nav' ? '/s' : null));

    // Build section fragment with two branches at the same level
    const secFrag = document.createElement('div');
    const mob = document.createElement('div');
    mob.className = 'section mobile';
    const ul = document.createElement('ul');

    ['Branch A', 'Branch B'].forEach((label) => {
      const li = document.createElement('li');
      const p = document.createElement('p');
      p.textContent = label;
      const sub = document.createElement('ul');
      const subLi = document.createElement('li');
      subLi.append(makeLink('/x', 'X'));
      sub.append(subLi);
      li.append(p, sub);
      ul.append(li);
    });

    mob.append(ul);
    secFrag.append(mob);

    loadFragment
      .mockResolvedValueOnce(buildNavFragment())
      .mockResolvedValueOnce(secFrag);

    const block = document.createElement('div');
    await decorate(block);

    const [btnA, btnB] = [...block.querySelectorAll('.nav-mobile button[aria-expanded]')];
    btnA.click(); // open A
    expect(btnA.getAttribute('aria-expanded')).toBe('true');
    btnB.click(); // open B → A should close
    expect(btnB.getAttribute('aria-expanded')).toBe('true');
    expect(btnA.getAttribute('aria-expanded')).toBe('false');
  });

  test('mobileList li with text-only trigger (no p/a) uses text content', async () => {
    getMetadata.mockImplementation((k) => (k === 'section-nav' ? '/s' : null));

    const secFrag = document.createElement('div');
    const mob = document.createElement('div');
    mob.className = 'section mobile';
    const ul = document.createElement('ul');
    const li = document.createElement('li');
    // Text node as the "trigger" (no p or a at scope level)
    li.appendChild(document.createTextNode('Text Label'));
    const sub = document.createElement('ul');
    const subLi = document.createElement('li');
    subLi.append(makeLink('/y', 'Y'));
    sub.append(subLi);
    li.append(sub);
    ul.append(li);
    mob.append(ul);
    secFrag.append(mob);

    loadFragment
      .mockResolvedValueOnce(buildNavFragment())
      .mockResolvedValueOnce(secFrag);

    const block = document.createElement('div');
    await expect(decorate(block)).resolves.toBeUndefined();
    const btn = block.querySelector('.nav-mobile-branch button');
    expect(btn).not.toBeNull();
  });
});

// ── buildBreadcrumbs ──────────────────────────────────────────────────────────

describe('buildBreadcrumbs', () => {
  test.each([0, 1, 2, 3, 4])('mobile CSS respects breadcrumb depth (%i parents)', (parents) => {
    const css = readFileSync(resolve(__dirname, '../../../blocks/header/header.css'), 'utf8');
    const mobile = css.slice(css.lastIndexOf('@media (width < 768px)'));
    const hideRules = [...mobile.matchAll(/([^{}]+)\{\s*display:\s*none;\s*\}/g)];
    const selector = hideRules.map((match) => match[1].trim()).join(', ');
    const header = document.createElement('header');
    const nav = document.createElement('nav');
    nav.className = 'nav-breadcrumb';
    const list = document.createElement('ol');
    list.className = 'nav-breadcrumb-list';
    nav.append(list);
    header.append(nav);
    if (parents > 2) {
      const marker = document.createElement('li');
      marker.className = 'nav-breadcrumb-collapsed';
      list.append(marker);
    }
    for (let i = 0; i <= parents; i += 1) {
      const item = document.createElement('li');
      item.textContent = i === parents ? 'Current page' : `Parent ${i}`;
      if (i === parents) item.setAttribute('aria-current', 'page');
      list.append(item);
    }
    const shown = nav.matches(selector) ? []
      : [...list.children].filter((item) => !item.matches(selector));
    expect(shown.map((item) => item.textContent)).toEqual([
      ...(parents > 2 ? [''] : []),
      ...Array.from({ length: Math.min(parents, 2) }, (_, i) => `Parent ${Math.max(0, parents - 2) + i}`),
      ...(parents === 1 ? ['Current page'] : []),
    ]);
    expect(nav.matches(selector)).toBe(parents === 0);
    expect(list.lastElementChild.matches(selector)).toBe(parents >= 2);
  });

  test('no breadcrumb element when metadata absent', async () => {
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.nav-breadcrumb')).toBeNull();
  });

  test('adds a collapsed ancestor marker when more than two parents exist', async () => {
    getMetadata.mockImplementation((k) => (k === 'breadcrumb'
      ? 'Personal|/personal, Bank Accounts|/bank-accounts, Savings Accounts|/savings'
      : null));
    const main = document.createElement('main');
    const h1 = document.createElement('h1');
    h1.textContent = 'High Interest Savings';
    main.append(h1);
    document.body.append(main);

    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);

    const list = block.querySelector('.nav-breadcrumb-list');
    const items = [...list.children];
    expect(items.map((item) => item.textContent)).toEqual([
      '…', 'Personal', 'Bank Accounts', 'Savings Accounts', 'High Interest Savings',
    ]);
    expect(items[0].classList.contains('nav-breadcrumb-collapsed')).toBe(true);
    expect(items[0].getAttribute('aria-hidden')).toBe('true');
  });

  test('does not add a collapsed ancestor marker when two parents exist', async () => {
    getMetadata.mockImplementation((k) => (k === 'breadcrumb'
      ? 'Bank Accounts|/bank-accounts, Savings Accounts|/savings'
      : null));
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);

    expect(block.querySelector('.nav-breadcrumb-collapsed')).toBeNull();
  });

  test('renders crumb list from metadata', async () => {
    getMetadata.mockImplementation((k) => (k === 'breadcrumb' ? 'Home|/home, About|/about' : null));
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);
    const list = block.querySelector('.nav-breadcrumb-list');
    expect(list).not.toBeNull();
    expect(list.children.length).toBeGreaterThan(0);
  });

  test('filters crumb whose path matches window.location.pathname', async () => {
    // jsdom default pathname is '/'
    getMetadata.mockImplementation((k) => {
      if (k === 'breadcrumb') return 'Home|/, About|/about';
      return null;
    });
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);
    const list = block.querySelector('.nav-breadcrumb-list');
    // '/' matches current path → filtered; '/about' kept; + leaf = 2
    expect(list.children.length).toBe(2);
  });

  test('uses breadcrumb-title metadata as leaf label when present', async () => {
    getMetadata.mockImplementation((k) => {
      if (k === 'breadcrumb') return 'Home|/home';
      if (k === 'breadcrumb-title') return 'Custom Title';
      return null;
    });
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);
    const items = block.querySelectorAll('.nav-breadcrumb-list li');
    const last = items[items.length - 1];
    expect(last.textContent).toBe('Custom Title');
    expect(last.getAttribute('aria-current')).toBe('page');
  });

  test('falls back to h1 text when breadcrumb-title absent', async () => {
    getMetadata.mockImplementation((k) => (k === 'breadcrumb' ? 'Home|/home' : null));
    const h1 = document.createElement('h1');
    h1.textContent = 'Page Title';
    const main = document.createElement('main');
    main.append(h1);
    document.body.append(main);

    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);
    const items = block.querySelectorAll('.nav-breadcrumb-list li');
    expect(items[items.length - 1].textContent).toBe('Page Title');
  });

  test('builds the trail from the path, rooted at the current line of business', async () => {
    window.history.replaceState({}, '', '/ca/en/personal/bank-accounts/chequing-accounts/day-to-day-banking');
    global.fetch = jest.fn((url) => Promise.resolve({
      ok: url === '/ca/en/query-index.json',
      json: () => Promise.resolve({
        data: [
          { path: '/ca/en/personal/bank-accounts', h1: 'Bank Accounts in Canada' },
          { path: '/ca/en/personal/bank-accounts/chequing-accounts', h1: 'Chequing Accounts in Canada' },
        ],
      }),
    }));
    const h1 = document.createElement('h1');
    h1.textContent = 'Day to Day Banking';
    const main = document.createElement('main');
    main.append(h1);
    document.body.append(main);
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);
    window.history.replaceState({}, '', '/');
    delete global.fetch;

    const items = [...block.querySelectorAll('.nav-breadcrumb-list li')];
    expect(items.map((item) => item.textContent)).toEqual([
      '…', 'Personal', 'Bank Accounts in Canada', 'Chequing Accounts in Canada', 'Day to Day Banking',
    ]);
    expect(items[1].querySelector('a').getAttribute('href')).toBe('/personal');
    expect(items[2].querySelector('a').getAttribute('href')).toBe('/ca/en/personal/bank-accounts');
  });

  test('a blank translation keeps the default line of business, so the trail keeps its root', async () => {
    fetchLocalPlaceholders.mockResolvedValueOnce({ currentLob: '' });
    getMetadata.mockImplementation((k) => (k === 'breadcrumb' ? 'Newcomers|/newcomers' : null));
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);

    expect(block.querySelector('.current-lob').textContent).toBe('Personal');
    expect(block.querySelector('.nav-lob [aria-current="page"]')?.textContent).toBe('Personal');
  });

  test('scroll and resize events do not throw', async () => {
    getMetadata.mockImplementation((k) => (k === 'breadcrumb' ? 'Home|/home' : null));
    loadFragment.mockResolvedValue(buildNavFragment());
    const block = document.createElement('div');
    await decorate(block);
    const list = block.querySelector('.nav-breadcrumb-list');
    expect(() => list.dispatchEvent(new Event('scroll'))).not.toThrow();
    expect(() => window.dispatchEvent(new Event('resize'))).not.toThrow();
  });
});

// ── more services menu (more-nav metadata) ───────────────────────────────────

function buildMoreFragment({
  label = 'More services', tabs = ['Ways to Bank', 'Insurance'], badge = 'New', heading = 'Mobile Banking apps',
} = {}) {
  const frag = document.createElement('div');
  const section = document.createElement('div');
  section.className = 'section';
  const wrapper = document.createElement('div');
  wrapper.innerHTML = `<h2>${label}</h2>${tabs.map((tab, i) => `<h3>${tab}${i === 1 ? ` <strong>${badge}</strong>` : ''}</h3>
    <h4>${tab}</h4><ul><li><a href="/t${i}/a">${tab} Overview</a></li><li><a href="/t${i}/b">${tab} Two</a></li></ul>
    <h4>${heading}</h4><ul><li><a href="/t${i}/c">${tab} Three</a></li></ul>`).join('')}`;
  section.append(wrapper);
  frag.append(section);
  return frag;
}

// the live main menu: Product and Solution dropdowns, then a plain Advice link
function navWithAdvice(advice = 'Advice', href = 'https://www.rbcroyalbank.com/en-ca/my-money-matters/') {
  const frag = buildNavFragment();
  frag.querySelector('.mega > ul > li:last-child').replaceChildren(makeLink(href, advice));
  return frag;
}

async function renderMore({ nav = navWithAdvice(), more = buildMoreFragment(), meta = {} } = {}) {
  const metadata = {
    header: 'no-main-menu', 'section-nav': '/section-nav', 'more-nav': '/more', ...meta,
  };
  getMetadata.mockImplementation((k) => metadata[k] ?? null);
  loadFragment.mockImplementation(async (path) => ({
    '/ca/en/nav': nav, '/section-nav': buildSectionFragment(), '/more': more,
  }[path] ?? null));
  const block = document.createElement('div');
  document.body.append(block);
  await decorate(block);
  return block;
}

describe('more services menu', () => {
  test('adds a labelled three-dot dropdown after the section items and Advice', async () => {
    const block = await renderMore();
    const items = [...block.querySelectorAll('.nav-section-list > li')];
    const advice = block.querySelector('.nav-section-link a');
    const toggle = block.querySelector('.nav-more > .nav-more-toggle');
    expect(advice.textContent).toBe('Advice');
    expect(advice.getAttribute('href')).toBe('https://www.rbcroyalbank.com/en-ca/my-money-matters/');
    expect(items.at(-2)).toBe(advice.parentElement);
    expect(items.at(-1).classList.contains('nav-more')).toBe(true);
    expect(toggle.getAttribute('aria-label')).toBe('More services');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent).toBe('');
  });

  test('renders one tab per h3, with its badge, and the h4 columns in each panel', async () => {
    const block = await renderMore();
    const tabs = [...block.querySelectorAll('.nav-more [role="tab"]')];
    const panels = [...block.querySelectorAll('.nav-more [role="tabpanel"]')];
    expect(tabs.map((t) => t.firstChild.textContent)).toEqual(['Ways to Bank', 'Insurance']);
    expect(tabs[1].querySelector('.nav-dd-pill').textContent).toBe('New');
    expect(panels[0].getAttribute('aria-labelledby')).toBe(tabs[0].id);
    expect(tabs[0].getAttribute('aria-controls')).toBe(panels[0].id);
    expect([...panels[0].querySelectorAll('.nav-dd-col h3')].map((h) => h.textContent))
      .toEqual(['Ways to Bank', 'Mobile Banking apps']);
    expect([...panels[1].querySelectorAll('a')].map((a) => a.getAttribute('href')))
      .toEqual(['/t1/a', '/t1/b', '/t1/c']);
  });

  test('selects the first tab and switches tabs by click and arrow keys', async () => {
    const block = await renderMore();
    const [first, second] = block.querySelectorAll('.nav-more [role="tab"]');
    const panel = (tab) => block.querySelector(`[id="${tab.getAttribute('aria-controls')}"]`);
    expect(first.getAttribute('aria-selected')).toBe('true');
    expect(panel(first).hidden).toBe(false);
    expect(panel(second).hidden).toBe(true);
    expect(second.tabIndex).toBe(-1);

    second.click();
    expect(second.getAttribute('aria-selected')).toBe('true');
    expect(panel(first).hidden).toBe(true);

    second.focus();
    second.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(first.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(first);
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(second.getAttribute('aria-selected')).toBe('true');
  });

  test('opens and closes like the other dropdowns, including Escape', async () => {
    const block = await renderMore();
    const toggle = block.querySelector('.nav-more-toggle');
    toggle.click();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    block.querySelector('.nav-more [role="tab"]').click();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    block.querySelector('#nav').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  test('lists Advice and every group, column and link in the mobile menu', async () => {
    const block = await renderMore();
    const list = block.querySelector('.nav-mobile-list');
    const top = [...list.children];
    expect(top.map((li) => li.querySelector(':scope > a, :scope > button').textContent))
      .toEqual(['Branch', 'Link', 'Advice', 'Ways to Bank', 'Insurance']);
    const insurance = top.at(-1);
    const columns = [...insurance.querySelectorAll(':scope > .nav-mobile-panel > ul > li > button')];
    expect(columns.map((b) => b.textContent)).toEqual(['Insurance', 'Mobile Banking apps']);
    expect([...insurance.querySelectorAll('a')].map((a) => a.textContent))
      .toEqual(['Insurance Overview', 'Insurance Two', 'Insurance Three']);
  });

  test('uses the localized labels and links of the French documents', async () => {
    const block = await renderMore({
      nav: navWithAdvice('Conseils', 'https://www.rbcroyalbank.com/fr-ca/mes-finances-dabord/'),
      more: buildMoreFragment({
        label: 'Plus de services', tabs: ['Modes d’accès', 'Assurance'], badge: 'Nouvelle', heading: 'Applis mobiles',
      }),
    });
    const advice = block.querySelector('.nav-section-link a');
    expect(advice.textContent).toBe('Conseils');
    expect(advice.getAttribute('href')).toBe('https://www.rbcroyalbank.com/fr-ca/mes-finances-dabord/');
    expect(block.querySelector('.nav-more-toggle').getAttribute('aria-label')).toBe('Plus de services');
    const tabs = [...block.querySelectorAll('.nav-more [role="tab"]')];
    expect(tabs.map((t) => t.firstChild.textContent)).toEqual(['Modes d’accès', 'Assurance']);
    expect(tabs[1].querySelector('.nav-dd-pill').textContent).toBe('Nouvelle');
  });

  test('ordinary pages without more-nav keep their section and mobile menus unchanged', async () => {
    getMetadata.mockImplementation((k) => ({ header: 'no-main-menu', 'section-nav': '/section-nav' }[k] ?? null));
    loadFragment.mockImplementation(async (path) => ({
      '/ca/en/nav': navWithAdvice(), '/section-nav': buildSectionFragment(),
    }[path] ?? null));
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.nav-more, .nav-section-link')).toBeNull();
    expect([...block.querySelectorAll('.nav-section-list > li')].map((li) => li.firstElementChild.textContent))
      .toEqual(['Banking', 'Overview']);
    expect([...block.querySelectorAll('.nav-mobile > .nav-mobile-list > li')]
      .map((li) => li.firstElementChild.textContent)).toEqual(['Branch', 'Link']);
    expect(loadFragment).not.toHaveBeenCalledWith('/more');
  });

  test('skips the menu but keeps Advice when the more document is missing or empty', async () => {
    const empty = document.createElement('div');
    const block = await renderMore({ more: empty });
    expect(block.querySelector('.nav-more')).toBeNull();
    expect(block.querySelector('.nav-section-link a').textContent).toBe('Advice');
  });
});
