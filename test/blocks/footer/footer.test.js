import decorate from '../../../blocks/footer/footer.js';
import { loadFragment } from '../../../blocks/fragment/fragment.js';
import { getMetadata } from '../../../scripts/aem.js';

jest.mock('../../../blocks/fragment/fragment.js', () => ({
  loadFragment: jest.fn().mockResolvedValue(null),
}));

/**
 * Create a bar fragment: div > .section > div > ...paragraphs
 */
function makeBarFragment(...paragraphs) {
  const frag = document.createElement('div');
  const section = document.createElement('div');
  section.className = 'section';
  const inner = document.createElement('div');
  paragraphs.forEach((p) => inner.append(p));
  section.append(inner);
  frag.append(section);
  return frag;
}

/**
 * Create a columns fragment: div > (.section > div > innerHTML)*
 */
function makeColFragment(...htmlStrings) {
  const frag = document.createElement('div');
  htmlStrings.forEach((html) => {
    const section = document.createElement('div');
    section.className = 'section';
    const inner = document.createElement('div');
    inner.innerHTML = html;
    section.append(inner);
    frag.append(section);
  });
  return frag;
}

/** Build a social anchor: <a href><span class="icon icon-{name}"></span></a> */
function socialAnchor(iconName, opts = {}) {
  const span = document.createElement('span');
  span.className = `icon icon-${iconName}`;
  const a = document.createElement('a');
  a.href = `https://${iconName}.com`;
  if (opts.title) a.title = opts.title;
  if (opts.text) a.append(document.createTextNode(opts.text));
  a.append(span);
  return a;
}

afterEach(() => {
  jest.clearAllMocks();
  getMetadata.mockImplementation((key) => (key === 'lang' ? 'en-CA' : null));
  document.documentElement.lang = '';
});

describe('footer decorate', () => {
  // ── baseline ───────────────────────────────────────────────────────────────

  test('resolves without throwing when loadFragment returns null', async () => {
    const block = document.createElement('div');
    await expect(decorate(block)).resolves.toBeUndefined();
  });

  test('footer: none removes the footer and loads nothing', async () => {
    getMetadata.mockImplementation((key) => (key === 'footer' ? 'none' : null));
    const footer = document.createElement('footer');
    const block = document.createElement('div');
    footer.append(block);
    document.body.append(footer);
    await decorate(block);
    expect(loadFragment).not.toHaveBeenCalled();
    expect(footer.isConnected).toBe(false);
  });

  test('campaign footer keeps the bar but skips section columns', async () => {
    getMetadata.mockImplementation((key) => (key === 'footer' ? 'campaign' : null));
    const block = document.createElement('div');
    await decorate(block);
    expect(loadFragment).toHaveBeenCalledTimes(1);
    expect(loadFragment).toHaveBeenCalledWith('/ca/en/footer');
  });

  test('grey-footer points the bottom bar at another fragment, keeping campaign', async () => {
    getMetadata.mockImplementation((key) => ({
      footer: 'campaign',
      'grey-footer': 'https://main--rbc--aemsites.aem.page/ca/en/fragments/footer-with-address',
    }[key] || null));
    const block = document.createElement('div');
    await decorate(block);
    expect(loadFragment).toHaveBeenCalledTimes(1);
    expect(loadFragment).toHaveBeenCalledWith('/ca/en/fragments/footer-with-address');
  });

  test.each([
    ['en-CA', '/ca/en/footer'],
    ['fr-CA', '/ca/fr/footer'],
  ])('campaign footer retains legal content without blue columns in %s', async (lang, path) => {
    getMetadata.mockImplementation((key) => ({ footer: 'campaign', lang }[key] || null));
    const copyright = document.createElement('p');
    copyright.textContent = 'RBC Copyright';
    const legal = document.createElement('p');
    legal.innerHTML = '<a href="/privacy">Privacy</a>';
    loadFragment.mockResolvedValueOnce(makeBarFragment(copyright, legal));
    const block = document.createElement('div');

    await decorate(block);

    expect(loadFragment).toHaveBeenCalledTimes(1);
    expect(loadFragment).toHaveBeenCalledWith(path);
    expect(block.querySelector('.footer-columns-band')).toBeNull();
    expect(block.querySelector('.footer-bar-band .footer-copyright').textContent).toBe('RBC Copyright');
    expect(block.querySelector('.footer-bar-band .footer-legal a').getAttribute('href')).toBe('/privacy');
  });

  test('clears existing block content before decorating', async () => {
    const block = document.createElement('div');
    block.innerHTML = '<p>old content</p>';
    await decorate(block);
    // loadFragment returned null → nothing appended; old content cleared
    expect(block.innerHTML).toBe('');
  });

  // ── bar path selection ─────────────────────────────────────────────────────

  test('uses /ca/en/footer as bar path for en-CA', async () => {
    const block = document.createElement('div');
    await decorate(block);
    expect(loadFragment).toHaveBeenCalledWith('/ca/en/footer');
  });

  test('uses /ca/fr/footer as bar path when lang metadata is fr-CA', async () => {
    getMetadata.mockImplementation((key) => (key === 'lang' ? 'fr-CA' : null));
    const block = document.createElement('div');
    await decorate(block);
    expect(loadFragment).toHaveBeenCalledWith('/ca/fr/footer');
  });

  test('falls back to document.documentElement.lang when getMetadata("lang") is null', async () => {
    getMetadata.mockImplementation(() => null);
    document.documentElement.lang = 'fr-CA';
    const block = document.createElement('div');
    await decorate(block);
    expect(loadFragment).toHaveBeenCalledWith('/ca/fr/footer');
  });

  // ── buildBar ───────────────────────────────────────────────────────────────

  test('appends footer-bar-band when bar fragment contains paragraphs', async () => {
    const p = document.createElement('p');
    p.textContent = '© 2020-2023 RBC';
    loadFragment.mockResolvedValue(makeBarFragment(p));
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.footer-bar-band')).not.toBeNull();
  });

  test('does not append footer-bar-band when bar fragment is null', async () => {
    loadFragment.mockResolvedValue(null);
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.footer-bar-band')).toBeNull();
  });

  test('does not append footer-bar-band when bar fragment has no paragraphs', async () => {
    loadFragment.mockResolvedValue(document.createElement('div'));
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.footer-bar-band')).toBeNull();
  });

  test('copyright paragraph: gets footer-copyright class and year range is updated', async () => {
    const p = document.createElement('p');
    p.textContent = '© 2020-2023 RBC';
    loadFragment.mockResolvedValue(makeBarFragment(p));
    const block = document.createElement('div');
    await decorate(block);
    const copyright = block.querySelector('.footer-copyright');
    expect(copyright).not.toBeNull();
    expect(copyright.textContent).toContain(`© 2020-${new Date().getFullYear()} RBC`);
  });

  test('copyright text without year range is left unchanged', async () => {
    const p = document.createElement('p');
    p.textContent = '© 2024 RBC';
    loadFragment.mockResolvedValue(makeBarFragment(p));
    const block = document.createElement('div');
    await decorate(block);
    const copyright = block.querySelector('.footer-copyright');
    expect(copyright.textContent).toBe('© 2024 RBC');
  });

  test('legal paragraph: paragraph with a link gets footer-legal class', async () => {
    const p = document.createElement('p');
    p.innerHTML = '<a href="/privacy">Privacy Policy</a>';
    loadFragment.mockResolvedValue(makeBarFragment(p));
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.footer-legal')).not.toBeNull();
  });

  test('social paragraph: paragraph containing an .icon gets footer-social class', async () => {
    const p = document.createElement('p');
    p.append(socialAnchor('linkedin'));
    loadFragment.mockResolvedValue(makeBarFragment(p));
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.footer-social')).not.toBeNull();
  });

  test('skip-nav paragraph: gets footer-totop class; link click scrolls to top', async () => {
    const scrollToSpy = jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const p = document.createElement('p');
    p.innerHTML = '<a href="#skip-nav">Back to top</a>';
    loadFragment.mockResolvedValue(makeBarFragment(p));
    const block = document.createElement('div');
    await decorate(block);
    const topLink = block.querySelector('.footer-totop a');
    expect(topLink).not.toBeNull();
    topLink.click();
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    scrollToSpy.mockRestore();
  });

  // ── nameSocialLinks ────────────────────────────────────────────────────────

  test('nameSocialLinks: sets title=LinkedIn for icon-linkedin (known name)', async () => {
    const p = document.createElement('p');
    p.append(socialAnchor('linkedin'));
    loadFragment.mockResolvedValue(makeBarFragment(p));
    const block = document.createElement('div');
    await decorate(block);
    const link = block.querySelector('.footer-social a');
    expect(link.title).toBe('LinkedIn');
    expect(link.getAttribute('aria-label')).toBe('LinkedIn');
  });

  test('nameSocialLinks: sets title=YouTube for icon-youtube (known name)', async () => {
    const p = document.createElement('p');
    p.append(socialAnchor('youtube'));
    loadFragment.mockResolvedValue(makeBarFragment(p));
    const block = document.createElement('div');
    await decorate(block);
    const link = block.querySelector('.footer-social a');
    expect(link.title).toBe('YouTube');
  });

  test('nameSocialLinks: capitalizes unknown icon names (e.g. twitter → Twitter)', async () => {
    const p = document.createElement('p');
    p.append(socialAnchor('twitter'));
    loadFragment.mockResolvedValue(makeBarFragment(p));
    const block = document.createElement('div');
    await decorate(block);
    const link = block.querySelector('.footer-social a');
    expect(link.title).toBe('Twitter');
  });

  test('nameSocialLinks: skips links that already have a title attribute', async () => {
    const p = document.createElement('p');
    p.append(socialAnchor('linkedin', { title: 'Custom Title' }));
    loadFragment.mockResolvedValue(makeBarFragment(p));
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.footer-social a').title).toBe('Custom Title');
  });

  test('nameSocialLinks: skips links that have visible textContent', async () => {
    const p = document.createElement('p');
    p.append(socialAnchor('linkedin', { text: 'Visit LinkedIn' }));
    loadFragment.mockResolvedValue(makeBarFragment(p));
    const block = document.createElement('div');
    await decorate(block);
    // text content is non-empty → early return → title stays ''
    expect(block.querySelector('.footer-social a').title).toBe('');
  });

  // ── buildColumns ───────────────────────────────────────────────────────────

  test('buildColumns: appends footer-columns-band when sections contain headings', async () => {
    getMetadata.mockImplementation((key) => {
      if (key === 'footer') return '/footer-content';
      if (key === 'lang') return 'en-CA';
      return null;
    });
    const colFrag = makeColFragment('<h2>Column Links</h2><ul><li><a href="#">Item</a></li></ul>');
    loadFragment
      .mockResolvedValueOnce(colFrag)
      .mockResolvedValueOnce(null);
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.footer-columns-band')).not.toBeNull();
    const col = block.querySelector('.footer-col');
    expect(col).not.toBeNull();
  });

  test('buildColumns: skips sections without h2 or h3 headings', async () => {
    getMetadata.mockImplementation((key) => {
      if (key === 'footer') return '/footer-content';
      if (key === 'lang') return 'en-CA';
      return null;
    });
    const colFrag = makeColFragment('<p>No heading here</p>');
    loadFragment
      .mockResolvedValueOnce(colFrag)
      .mockResolvedValueOnce(null);
    const block = document.createElement('div');
    await decorate(block);
    // columns is null (empty) → no band appended
    expect(block.querySelector('.footer-columns-band')).toBeNull();
  });

  test.each([
    ['Use <a href="/selector">FCAC Account Selector</a> to compare accounts', true],
    ['Utiliser le <a href="/selector">Sélecteur de compte</a> pour comparer les comptes', true],
    ['Text before <a href="/selector">Selector</a>', true],
    ['<a href="/selector">Selector</a> text after', true],
    ['<a href="/accounts">Accounts</a>', false],
    [' \n <a href="/accounts">Accounts</a> \n ', false],
  ])('buildColumns: classifies sentence links without changing navigation: %s', async (html, inline) => {
    getMetadata.mockImplementation((key) => (key === 'footer' ? '/footer-content' : null));
    loadFragment
      .mockResolvedValueOnce(makeColFragment(`<h2>Information</h2><ul><li>${html}</li></ul>`))
      .mockResolvedValueOnce(null);
    const block = document.createElement('div');

    await decorate(block);

    const li = block.querySelector('.footer-col li');
    expect(li.classList.contains('footer-inline-links')).toBe(inline);
    expect(li.innerHTML).toBe(html);
    expect(li.querySelector('a').getAttribute('href')).toBe(inline ? '/selector' : '/accounts');
  });

  test('buildColumns: section without inner div falls back to section itself', async () => {
    getMetadata.mockImplementation((key) => {
      if (key === 'footer') return '/footer-content';
      if (key === 'lang') return 'en-CA';
      return null;
    });
    // Section with heading but no child div
    const frag = document.createElement('div');
    const section = document.createElement('div');
    section.className = 'section';
    section.innerHTML = '<h3>Direct Heading</h3>';
    frag.append(section);
    loadFragment
      .mockResolvedValueOnce(frag)
      .mockResolvedValueOnce(null);
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.footer-columns-band')).not.toBeNull();
  });

  test('footer-bar-band uses footer-inner wrapper', async () => {
    const p = document.createElement('p');
    p.textContent = '© 2020-2023 RBC';
    loadFragment.mockResolvedValue(makeBarFragment(p));
    const block = document.createElement('div');
    await decorate(block);
    expect(block.querySelector('.footer-bar-band .footer-inner')).not.toBeNull();
  });

  test('bar left receives copyright and legal paragraphs', async () => {
    const copyright = document.createElement('p');
    copyright.textContent = '© 2020-2023 RBC';
    const legal = document.createElement('p');
    legal.innerHTML = '<a href="/privacy">Privacy</a>';
    loadFragment.mockResolvedValue(makeBarFragment(copyright, legal));
    const block = document.createElement('div');
    await decorate(block);
    const left = block.querySelector('.footer-bar-left');
    expect(left.querySelector('.footer-copyright')).not.toBeNull();
    expect(left.querySelector('.footer-legal')).not.toBeNull();
  });

  test('bar right receives social and totop paragraphs', async () => {
    const social = document.createElement('p');
    social.append(socialAnchor('linkedin'));
    const totop = document.createElement('p');
    totop.innerHTML = '<a href="#skip-nav">Top</a>';
    loadFragment.mockResolvedValue(makeBarFragment(social, totop));
    const block = document.createElement('div');
    await decorate(block);
    const right = block.querySelector('.footer-bar-right');
    expect(right.querySelector('.footer-social')).not.toBeNull();
    expect(right.querySelector('.footer-totop')).not.toBeNull();
  });
});
