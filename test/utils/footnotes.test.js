import linkFootnotes, {
  normalizeLabel, legalId, footnoteSup, expandRefs, stripRefs, refIds,
  resolveRefLinks, revealLegalHash, expandAuthoredRefs,
} from '../../utils/footnotes.js';

// ── normalizeLabel ───────────────────────────────────────────────────────────

describe('normalizeLabel', () => {
  test('removes all whitespace', () => expect(normalizeLabel('  *  ')).toBe('*'));
  test('removes trailing )', () => expect(normalizeLabel('1)')).toBe('1'));
  test('collapses internal spaces', () => expect(normalizeLabel('a  b')).toBe('ab'));
  test('leaves a clean label unchanged', () => expect(normalizeLabel('*')).toBe('*'));
  test('does not remove ) that is not trailing', () => expect(normalizeLabel('(1)')).toBe('(1'));
});

// ── legalId ─────────────────────────────────────────────────────────────────

describe('legalId', () => {
  test('maps * to "asterisk"', () => expect(legalId('*')).toBe('legal-asterisk'));
  test('maps ** to "double-asterisk"', () => expect(legalId('**')).toBe('legal-double-asterisk'));
  test('maps † to "dagger"', () => expect(legalId('†')).toBe('legal-dagger'));
  test('maps numeric label directly', () => expect(legalId('1')).toBe('legal-1'));
  test('lowercases a word label', () => expect(legalId('MyLabel')).toBe('legal-mylabel'));
  test('replaces non-alphanumeric with hyphens', () => expect(legalId('My Label')).toBe('legal-my-label'));
  test('includes the tab when provided', () => expect(legalId('*', 'visa')).toBe('legal-visa-asterisk'));
  test('"default" tab produces no tab segment', () => expect(legalId('1', 'default')).toBe('legal-1'));
});

// ── footnoteSup ──────────────────────────────────────────────────────────────

describe('footnoteSup', () => {
  test('returns empty string for empty value', () => expect(footnoteSup('')).toBe(''));
  test('returns empty string for null', () => expect(footnoteSup(null)).toBe(''));
  test('returns empty string for undefined', () => expect(footnoteSup(undefined)).toBe(''));

  test('wraps a single id in <sup><a data-ref></sup>', () => {
    const html = footnoteSup('note-1');
    expect(html).toContain('<sup>');
    expect(html).toContain('data-ref="note-1"');
    expect(html).toContain('</sup>');
  });

  test('includes data-page when a page is provided', () => {
    expect(footnoteSup('note-1', '/products/visa')).toContain('data-page="/products/visa"');
  });

  test('creates one anchor per id for comma-separated ids', () => {
    const html = footnoteSup('a, b');
    expect(html).toContain('data-ref="a"');
    expect(html).toContain('data-ref="b"');
  });

  test('escapes special characters in id', () => {
    const html = footnoteSup('"xss"');
    expect(html).not.toContain('"xss"');
    expect(html).toContain('&#34;xss&#34;');
  });
});

// ── expandRefs ───────────────────────────────────────────────────────────────

describe('expandRefs', () => {
  test('replaces [[id]] with a <sup> placeholder', () => {
    const result = expandRefs('Fee[[note-1]] applies');
    expect(result).toContain('<sup>');
    expect(result).toContain('data-ref="note-1"');
    expect(result).toContain('Fee');
    expect(result).toContain(' applies');
  });

  test('passes page to the generated anchor', () => {
    expect(expandRefs('Text[[id]]', '/products/page')).toContain('data-page="/products/page"');
  });

  test('replaces multiple markers', () => {
    const result = expandRefs('A[[x]] and B[[y]]');
    expect(result).toContain('data-ref="x"');
    expect(result).toContain('data-ref="y"');
  });

  test('returns unchanged string when no markers are present', () => {
    expect(expandRefs('No refs here')).toBe('No refs here');
  });

  test('returns empty string for null', () => expect(expandRefs(null)).toBe(''));
  test('returns empty string for undefined', () => expect(expandRefs(undefined)).toBe(''));
});

// ── stripRefs ────────────────────────────────────────────────────────────────

describe('stripRefs', () => {
  test('removes a [[...]] marker', () => {
    expect(stripRefs('Fee[[note]] applies')).toBe('Fee applies');
  });

  test('removes multiple markers', () => {
    expect(stripRefs('A[[1]] and B[[2]]')).toBe('A and B');
  });

  test('returns the string unchanged when there are no markers', () => {
    expect(stripRefs('Hello')).toBe('Hello');
  });

  test('returns empty string for empty input', () => expect(stripRefs('')).toBe(''));
  test('returns empty string for null', () => expect(stripRefs(null)).toBe(''));
});

// ── refIds ───────────────────────────────────────────────────────────────────

describe('refIds', () => {
  test('extracts a single id', () => expect(refIds('Fee[[note-1]]')).toBe('note-1'));
  test('extracts comma-separated ids from one marker', () => expect(refIds('A[[x, y]]')).toBe('x, y'));
  test('joins ids from multiple markers with commas', () => expect(refIds('A[[x]] B[[y]]')).toBe('x,y'));
  test('returns empty string when there are no markers', () => expect(refIds('Hello')).toBe(''));
  test('returns empty string for empty input', () => expect(refIds('')).toBe(''));
});

// ── resolveRefLinks ──────────────────────────────────────────────────────────

describe('resolveRefLinks', () => {
  let warnSpy;
  beforeEach(() => {
    Element.prototype.scrollIntoView = jest.fn();
    Element.prototype.focus = jest.fn();
    // eslint-disable-next-line no-console
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    document.body.innerHTML = '';
    global.fetch = undefined;
  });

  test('resolves a local ref by data-id and data-label', async () => {
    document.body.innerHTML = `
      <div class="disclaimers"><ul>
        <li data-id="note-local-a" data-label="*">Asterisk</li>
      </ul></div>
      <div id="root"><sup><a data-ref="note-local-a"></a></sup></div>
    `;
    await resolveRefLinks(document.getElementById('root'));
    const a = document.querySelector('#root a');
    expect(a.textContent).toBe('*');
    expect(a.className).toBe('footnote');
    expect(a.getAttribute('href')).toBe('#legal-asterisk');
  });

  test('resolves a local ref in a detached fragment main', async () => {
    const main = document.createElement('main');
    main.innerHTML = `
      <div id="root">${footnoteSup('monthly-fee-charged', '/products/dtd')}</div>
      <div class="disclaimers">
        <div><div><p>2</p></div><div><p>Monthly fee timing</p></div><div><p>monthly-fee-charged</p></div></div>
      </div>
    `;
    global.fetch = jest.fn();
    await resolveRefLinks(main.querySelector('#root'));
    const a = main.querySelector('#root a');
    expect(a.textContent).toBe('2');
    expect(a.getAttribute('href')).toBe('#legal-2');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('resolves a detached fragment ref against the page when the fragment has no legal list', async () => {
    document.body.innerHTML = `
      <div class="disclaimers">
        <div><div><p>38</p></div><div><p>App rating</p></div><div><p>mobile-app-rating</p></div></div>
      </div>
    `;
    const main = document.createElement('main');
    main.innerHTML = `<div id="root">${footnoteSup('mobile-app-rating')}</div>`;
    global.fetch = jest.fn();
    await resolveRefLinks(main.querySelector('#root'));
    const link = main.querySelector('#root a');
    expect(link.textContent).toBe('38');
    expect(link.getAttribute('href')).toBe('#legal-38');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test("prefers a detached fragment's own legal list over the page's", async () => {
    document.body.innerHTML = `
      <div class="disclaimers">
        <div><div><p>9</p></div><div><p>Page note</p></div><div><p>monthly-fee-charged</p></div></div>
      </div>
    `;
    const main = document.createElement('main');
    main.innerHTML = `
      <div id="root">${footnoteSup('monthly-fee-charged')}</div>
      <div class="disclaimers">
        <div><div><p>2</p></div><div><p>Popup note</p></div><div><p>monthly-fee-charged</p></div></div>
      </div>
    `;
    await resolveRefLinks(main.querySelector('#root'));
    expect(main.querySelector('#root a').textContent).toBe('2');
  });

  test('does not fall back to the page when a detached fragment has its own legal list', async () => {
    document.body.innerHTML = `
      <div class="disclaimers">
        <div><div><p>17</p></div><div><p>Page note</p></div><div><p>low-cost-commitment</p></div></div>
      </div>
    `;
    const main = document.createElement('main');
    main.innerHTML = `
      <div id="root">${footnoteSup('monthly-fee-charged, low-cost-commitment')}</div>
      <div class="disclaimers">
        <div><div><p>2</p></div><div><p>Popup note</p></div><div><p>monthly-fee-charged</p></div></div>
      </div>
    `;
    global.fetch = jest.fn();
    await resolveRefLinks(main.querySelector('#root'));
    expect([...main.querySelectorAll('#root a')].map((a) => a.textContent)).toEqual(['2']);
  });

  test('removes the sup when all refs cannot be resolved', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      text: () => Promise.resolve(''),
    });
    document.body.innerHTML = `
      <div id="root">
        <sup><a data-ref="no-such-id-z99" data-page="/no-such-page-z99"></a></sup>
      </div>
    `;
    await resolveRefLinks(document.getElementById('root'));
    expect(document.getElementById('root').querySelector('sup')).toBeNull();
    expect(warnSpy).toHaveBeenCalled();
  });

  test('resolves a remote ref via fetch', async () => {
    const remoteHtml = `<div class="disclaimers">
      <div><div>RemoteLabel</div><div>desc</div><div>remote-ref-x9</div></div>
    </div>`;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      text: () => Promise.resolve(remoteHtml),
    });
    document.body.innerHTML = `
      <div id="root">
        <sup><a data-ref="remote-ref-x9" data-page="/remote-pg-x9"></a></sup>
      </div>
    `;
    await resolveRefLinks(document.getElementById('root'));
    const a = document.querySelector('#root a');
    expect(a.textContent).toBe('RemoteLabel');
    expect(a.getAttribute('href')).toBe('/remote-pg-x9#legal-remotelabel');
    expect(a.target).toBe('_blank');
    expect(a.rel).toBe('noopener');
    expect(a.hasAttribute('data-ref')).toBe(false);
    expect(a.hasAttribute('data-page')).toBe(false);
  });

  test('drops a remote ref whose label is a number', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      text: async () => `<div class="disclaimers">
        <div><div>1</div><div>Remote fee terms</div><div>remote-numbered</div></div>
      </div>`,
    });
    document.body.innerHTML = `<div id="root">
      <p>$12.95${footnoteSup('remote-numbered', '/remote-numbered-page')}</p>
      <p>Waiver${footnoteSup('remote-numbered, local-17', '/remote-numbered-page')}</p>
    </div>
    <div class="disclaimers"><ul><li data-id="local-17" data-label="17">Local note</li></ul></div>`;
    await resolveRefLinks(document.getElementById('root'));
    const [price, waiver] = document.querySelectorAll('#root p');
    expect(price.querySelector('sup')).toBeNull();
    expect(waiver.querySelector('sup').textContent).toBe('17');
    expect(waiver.querySelector('a').getAttribute('href')).toBe('#legal-17');
    expect(warnSpy).toHaveBeenCalled();
  });

  test('prefers a local mapping without fetching the remote page', async () => {
    global.fetch = jest.fn();
    document.body.innerHTML = `
      <div class="disclaimers"><ul>
        <li data-id="local-first" data-label="2">Local note</li>
      </ul></div>
      <div id="root">${footnoteSup('local-first', '/other-offer')}</div>
    `;
    await resolveRefLinks(document.getElementById('root'));
    const a = document.querySelector('#root a');
    expect(a.getAttribute('href')).toBe('#legal-2');
    expect(a.target).toBe('');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('keeps remote offer badge symbols unlinked and shares the remote lookup', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      text: async () => `<div class="disclaimers">
        <div><div>†</div><div>Offer terms</div><div>plain-offer, linked-offer</div></div>
      </div>`,
    });
    document.body.innerHTML = `<div id="root">
      <p id="badge">${footnoteSup('plain-offer', '/plain-offer-page', { plain: true })}</p>
      <p id="headline">${footnoteSup('linked-offer', '/plain-offer-page')}</p>
    </div>`;
    await resolveRefLinks(document.getElementById('root'));
    expect(document.querySelector('#badge a')).toBeNull();
    expect(document.querySelector('#badge sup').textContent).toBe('†');
    expect(document.querySelector('#badge sup').className).toBe('footnote-plain');
    expect(document.querySelector('#headline a').getAttribute('href')).toBe('/plain-offer-page#legal-dagger');
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  test('does not intercept a remote link when a local disclaimer has the same label', () => {
    document.body.innerHTML = `
      <div class="disclaimers"><details><summary>Legal</summary><ul>
        <li data-label="†" id="legal-dagger">Different local terms</li>
      </ul></details></div>
      <a class="footnote" data-label="†" href="/another-offer#legal-dagger" target="_blank">†</a>
    `;
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    document.querySelector('a').dispatchEvent(click);
    expect(click.defaultPrevented).toBe(false);
    expect(document.querySelector('details').open).toBe(false);
  });

  test('sorts numeric labels within a sup', async () => {
    document.body.innerHTML = `
      <div class="disclaimers"><ul>
        <li data-id="id-num-3" data-label="3">Three</li>
        <li data-id="id-num-2" data-label="2">Two</li>
      </ul></div>
      <div id="root"><sup>
        <a data-ref="id-num-3"></a><a data-ref="id-num-2"></a>
      </sup></div>
    `;
    await resolveRefLinks(document.getElementById('root'));
    const links = [...document.querySelectorAll('#root sup a')];
    expect(links.map((a) => a.textContent)).toEqual(['2', '3']);
  });

  test('warns and removes anchor when ref has no page and is not local', async () => {
    document.body.innerHTML = `
      <div id="root"><sup><a data-ref="orphan-ref-no-page"></a></sup></div>
    `;
    await resolveRefLinks(document.getElementById('root'));
    expect(warnSpy).toHaveBeenCalled();
    // anchor removed, sup also removed because empty
    expect(document.getElementById('root').querySelector('a[data-ref]')).toBeNull();
  });
});

// ── revealLegalHash ──────────────────────────────────────────────────────────

describe('revealLegalHash', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = jest.fn();
    Element.prototype.focus = jest.fn();
    window.history.pushState({}, '', '/');
  });

  afterEach(() => {
    document.body.innerHTML = '';
    window.history.pushState({}, '', '/');
  });

  test('opens the details element when hash matches a legal id', () => {
    document.body.innerHTML = `
      <div class="disclaimers">
        <details><summary>Legal</summary>
          <li id="legal-hash-test-1">Note</li>
        </details>
      </div>
    `;
    window.history.pushState({}, '', '/#legal-hash-test-1');
    revealLegalHash();
    expect(document.querySelector('details').open).toBe(true);
  });

  test('does nothing when hash does not start with legal-', () => {
    document.body.innerHTML = `
      <div class="disclaimers">
        <details><li id="other-anchor-id">Note</li></details>
      </div>
    `;
    window.history.pushState({}, '', '/#other-anchor-id');
    revealLegalHash();
    expect(document.querySelector('details').open).toBe(false);
  });

  test('uses legacy ?legal= query param when present', () => {
    document.body.innerHTML = `
      <div class="disclaimers">
        <details><summary>Legal</summary>
          <li id="legal-legacy-param-2">Note</li>
        </details>
      </div>
    `;
    window.history.pushState({}, '', '/?legal=legacy-param-2');
    revealLegalHash();
    expect(document.querySelector('details').open).toBe(true);
  });

  test('does nothing when the element is not inside .disclaimers', () => {
    document.body.innerHTML = `
      <div>
        <details><li id="legal-outside">Note</li></details>
      </div>
    `;
    window.history.pushState({}, '', '/#legal-outside');
    revealLegalHash();
    // element exists but not inside .disclaimers → reveal not called
    expect(document.querySelector('details').open).toBe(false);
  });
});

// ── linkFootnotes ─────────────────────────────────────────────────────────────

describe('linkFootnotes', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = jest.fn();
    Element.prototype.focus = jest.fn();
    window.history.pushState({}, '', '/');
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('leaves [[id]] markers in product cards for the block to resolve', () => {
    document.body.innerHTML = '<div class="disclaimers"><ul><li data-label="1" data-id="a">A</li></ul></div><div id="root"><p>Fee[[a]]</p><div class="cards product"><p>Seniors[[b]]</p></div></div>';
    linkFootnotes(document.getElementById('root'));
    expect(document.querySelector('#root > p sup a.footnote').textContent).toBe('1');
    expect(document.querySelector('.cards.product p').textContent).toBe('Seniors[[b]]');
  });

  test('expandAuthoredRefs falls back to the given record page', () => {
    document.body.innerHTML = '<div id="root"><p>Seniors[[b,c]]</p></div>';
    expect(expandAuthoredRefs(document.getElementById('root'), '/products/day')).toBe(1);
    const refs = [...document.querySelectorAll('#root a[data-ref]')];
    expect(refs.map((a) => [a.dataset.ref, a.dataset.page])).toEqual([['b', '/products/day'], ['c', '/products/day']]);
  });

  test('wraps a matching sup text with a footnote link', () => {
    document.body.innerHTML = `
      <div class="disclaimers">
        <ul><li data-label="*">Asterisk</li></ul>
      </div>
      <div id="root"><p>Fee <sup>*</sup></p></div>
    `;
    linkFootnotes(document.getElementById('root'));
    const a = document.querySelector('#root sup a');
    expect(a).not.toBeNull();
    expect(a.className).toBe('footnote');
    expect(a.getAttribute('href')).toBe('#legal-asterisk');
  });

  test('does nothing when there are no disclaimer labels', () => {
    document.body.innerHTML = '<div id="root"><p>Fee <sup>*</sup></p></div>';
    linkFootnotes(document.getElementById('root'));
    expect(document.querySelector('#root sup a')).toBeNull();
  });

  test('skips a sup that is the first child of its paragraph (note-style)', () => {
    document.body.innerHTML = `
      <div class="disclaimers">
        <ul><li data-label="*">Asterisk</li></ul>
      </div>
      <div id="root"><p><sup>*</sup> A note paragraph</p></div>
    `;
    linkFootnotes(document.getElementById('root'));
    expect(document.querySelector('#root sup a')).toBeNull();
  });

  test('opens other-page legal links in a new tab', () => {
    document.body.innerHTML = `
      <div class="disclaimers">
        <ul><li data-label="*">Asterisk</li></ul>
      </div>
      <div id="root">
        <a href="/other-page#legal-asterisk"><sup>*</sup></a>
      </div>
    `;
    linkFootnotes(document.getElementById('root'));
    const a = document.querySelector('#root a');
    expect(a.target).toBe('_blank');
    expect(a.rel).toBe('noopener');
  });

  test('skips sup inside .disclaimers', () => {
    document.body.innerHTML = `
      <div class="disclaimers" id="root">
        <ul>
          <li data-label="*">Asterisk</li>
          <li><p>Some text <sup>*</sup></p></li>
        </ul>
      </div>
    `;
    linkFootnotes(document.getElementById('root'));
    // sup inside .disclaimers is skipped
    const disclaimerSup = document.querySelector('.disclaimers li:last-child sup');
    expect(disclaimerSup.querySelector('a')).toBeNull();
  });

  test('uses the existing reveal handler for authored links inside legal copy', () => {
    document.body.innerHTML = `
      <div class="disclaimers" id="root"><details open><summary>Legal</summary><ul>
        <li id="legal-ddagger" data-label="‡" tabindex="-1">Trademark terms</li>
        <li data-label="6"><p>Interac <a href="#legal-ddagger"><sup>‡</sup></a></p></li>
      </ul></details></div>
    `;
    linkFootnotes(document.getElementById('root'));
    const link = document.querySelector('a');
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    link.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
    expect(document.activeElement.id).toBe('legal-ddagger');
  });

  test('supports authored anchors inside superscripts before disclaimer decoration', () => {
    document.body.innerHTML = `
      <div class="disclaimers" id="root">
        <div><div>*</div><div>Other terms</div></div>
        <div><div>6</div><div><p>Text <sup><a href="#legal-asterisk">*</a></sup></p></div></div>
      </div>
    `;
    linkFootnotes(document.getElementById('root'));
    const link = document.querySelector('a');
    document.getElementById('root').innerHTML = `
      <details><summary>Legal</summary><ul>
        <li id="legal-asterisk" data-label="*" tabindex="-1">Other terms</li>
        <li id="source"></li>
      </ul></details>
    `;
    document.getElementById('source').append(link);
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    link.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(document.querySelector('details').open).toBe(true);
    expect(document.activeElement.id).toBe('legal-asterisk');
    expect(link.textContent).toBe('*');
  });

  test('leaves authored links without a valid disclaimer destination unchanged', () => {
    document.body.innerHTML = `
      <div id="legal-not-a-disclaimer" data-label="‡">Not legal copy</div>
      <div class="disclaimers" id="root"><ul><li data-label="6">
        <a href="#legal-missing"><sup>‡</sup></a>
        <a href="#legal-not-a-disclaimer"><sup>‡</sup></a>
      </li></ul></div>
    `;
    linkFootnotes(document.getElementById('root'));
    document.querySelectorAll('a').forEach((a) => {
      expect(a.classList.contains('footnote')).toBe(false);
      expect(a.hasAttribute('data-label')).toBe(false);
      const event = new MouseEvent('click', { bubbles: true, cancelable: true });
      a.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    });
  });

  test('keeps legal-copy links to other pages remote despite a matching local label', () => {
    document.body.innerHTML = `
      <div class="disclaimers" id="root"><ul>
        <li id="legal-ddagger" data-label="‡">Local trademark terms</li>
        <li><p>Interac <a href="/other-page#legal-ddagger"><sup>‡</sup></a></p></li>
      </ul></div>
    `;
    linkFootnotes(document.getElementById('root'));
    const link = document.querySelector('a');
    expect(link.target).toBe('_blank');
    expect(link.rel).toBe('noopener');
    expect(link.classList.contains('footnote')).toBe(false);
    expect(link.hasAttribute('data-label')).toBe(false);
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    link.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });
});

// ── document click handler for .footnote links ────────────────────────────────

describe('document click handler for .footnote links', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = jest.fn();
    Element.prototype.focus = jest.fn();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('prevents default and reveals the disclaimer on .footnote click', () => {
    document.body.innerHTML = `
      <div class="disclaimers">
        <details><summary>Legal</summary>
          <li data-label="*">Asterisk note</li>
        </details>
      </div>
      <p><a class="footnote" data-label="*" href="#legal-asterisk">*</a></p>
    `;
    const link = document.querySelector('a.footnote');
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    link.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(document.querySelector('details').open).toBe(true);
  });

  test('does nothing for a regular non-footnote link click', () => {
    document.body.innerHTML = '<p><a href="#">regular link</a></p>';
    const link = document.querySelector('a');
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    link.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  test('does nothing when the matching disclaimer li does not exist', () => {
    document.body.innerHTML = `
      <div class="disclaimers">
        <details><summary>Legal</summary></details>
      </div>
      <p><a class="footnote" data-label="missing" href="#legal-missing">?</a></p>
    `;
    const link = document.querySelector('a.footnote');
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    link.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });
});
