import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import decorate from '../../../blocks/hero/hero.js';
import { getProduct } from '../../../utils/products.js';
import { createOptimizedPicture } from '../../../scripts/aem.js';

jest.mock('../../../utils/products.js', () => ({ getProduct: jest.fn() }));

describe('hero overlap spacing', () => {
  const css = readFileSync(resolve(__dirname, '../../../blocks/hero/hero.css'), 'utf8');
  const selector = css.match(/(main > \.section\.hero-container:has\([^{]+\))\s*\{\s*--hero-overlap/)[1];
  const hero = '<div class="section hero-container"></div>';
  const overlap = '<div class="section overlap"></div>';

  test.each([
    ['overlap right after', `${hero}${overlap}`, true],
    ['hidden tab heroes between', `${hero}<div class="section tab-hidden"></div><div class="section tab-hidden"></div>${overlap}`, true],
    ['empty pzn slot between', `${hero}<div class="section tab-hidden"></div><div class="section" data-pzn-slot="prospect-bar"></div>${overlap}`, true],
    ['filled pzn slot between', `${hero}<div class="section" data-pzn-slot="prospect-bar"><div>Bar</div></div>${overlap}`, false],
    ['visible section between', `${hero}<div class="section"></div>${overlap}`, false],
  ])('leaves room for the overlap box: %s', (_, html, matches) => {
    document.body.innerHTML = `<main>${html}</main>`;
    expect(document.querySelectorAll(selector).length > 0).toBe(matches);
    document.body.innerHTML = '';
  });
});

describe('hero inline-link styles', () => {
  const css = readFileSync(resolve(__dirname, '../../../blocks/hero/hero.css'), 'utf8');

  test.each([
    ['<p><strong>Interest rate:</strong> <a href="/rates">Tiered</a></p>', true],
    ['<p>Read <strong><a href="/details">these details</a></strong> first.</p>', true],
    ['<p><a href="/apply" class="button">Open Account</a></p>', false],
    ['<p class="button-wrapper"><a href="/apply">Open Account</a></p>', false],
    ['<p class="link-wrapper"><a href="/more">Learn more</a></p>', false],
    ['<p><a href="/more" class="link">Learn more</a></p>', false],
    ['<p>Interest<sup><a href="#legal-1" class="footnote">1</a></sup></p>', false],
  ])('underlines hero copy without changing controls: %s', (html, underlined) => {
    const rule = css.match(/([^{}]+)\{\s*text-decoration:\s*underline;\s*\}/);
    expect(rule).not.toBeNull();
    const block = document.createElement('div');
    block.className = 'hero';
    block.innerHTML = `<div class="hero-copy">${html}</div>`;
    expect(block.querySelectorAll(rule[1].trim()).length > 0).toBe(underlined);
    block.className = 'cards';
    expect(block.querySelectorAll(rule[1].trim())).toHaveLength(0);
    block.className = 'header';
    expect(block.querySelectorAll(rule[1].trim())).toHaveLength(0);
  });
});

describe('hero heading-footnote styles', () => {
  const css = readFileSync(resolve(__dirname, '../../../blocks/hero/hero.css'), 'utf8');

  test.each([
    ['<h2>Earn points<sup><a href="#legal-1" class="footnote">1</a></sup></h2>', true],
    ['<h2>Save on fees<sup><a href="#legal-2" class="footnote">2</a></sup></h2>', true],
    ['<p>Offer details<sup><a href="#legal-1" class="footnote">1</a></sup></p>', false],
    ['<h3>Other heading<sup><a href="#legal-1" class="footnote">1</a></sup></h3>', false],
    ['<h2>Get $600<a href="/offer#legal-dagger"><sup>†</sup></a></h2>', true],
    ['<h2><a href="/offer">Offer</a></h2>', false],
  ])('inherits heading color without underline only for H2 legal links: %s', (html, inherits) => {
    const rule = css.match(/(\.hero \.hero-copy h2 :is\(a\.footnote, a:has\(> sup\)\))\s*\{\s*color:\s*inherit;\s*text-decoration:\s*none;\s*\}/);
    expect(rule).not.toBeNull();
    const block = document.createElement('div');
    block.className = 'hero';
    block.innerHTML = `<div class="hero-copy">${html}</div>`;
    expect(block.querySelectorAll(rule[1]).length > 0).toBe(inherits);
    block.className = 'cards';
    expect(block.querySelectorAll(rule[1])).toHaveLength(0);
  });
});

// ── global mocks ──────────────────────────────────────────────────────────────

beforeAll(() => {
  // jsdom doesn't implement media element playback
  HTMLMediaElement.prototype.play = jest.fn().mockResolvedValue(undefined);
  HTMLMediaElement.prototype.pause = jest.fn();
});

afterEach(() => {
  jest.clearAllMocks();
  // Ensure matchMedia is reset to non-reduced-motion (default in jest.setup.js)
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  });
});

// ── helpers ────────────────────────────────────────────────────────────────────

/**
 * Build a hero block.
 * @param {...(string|Element)[]} rows  each arg is an array of cell contents
 */
function makeBlock(...rows) {
  const block = document.createElement('div');
  rows.forEach((cells) => {
    const row = document.createElement('div');
    cells.forEach((content) => {
      const cell = document.createElement('div');
      if (typeof content === 'string') {
        cell.innerHTML = content;
      } else {
        cell.append(content);
      }
      row.append(cell);
    });
    block.append(row);
  });
  return block;
}

// ── smoke tests ────────────────────────────────────────────────────────────────

describe('hero decorate', () => {
  test('smoke: block with heading and paragraph does not throw', () => {
    const block = makeBlock(['<h1>Test heading</h1><p>Some text</p>']);
    expect(() => decorate(block)).not.toThrow();
  });

  test('block with picture in second cell gets a hero-media element', () => {
    const picture = document.createElement('picture');
    const block = document.createElement('div');
    const row = document.createElement('div');
    const textCell = document.createElement('div');
    textCell.innerHTML = '<h1>Test heading</h1>';
    const mediaCell = document.createElement('div');
    mediaCell.append(picture);
    row.append(textCell, mediaCell);
    block.append(row);

    decorate(block);

    expect(block.querySelector('.hero-media')).toBeTruthy();
  });

  // ── normalizeImage ──────────────────────────────────────────────────────────

  test('normalizeImage: img inside picture sets loading=eager and fetchPriority=high', () => {
    const img = document.createElement('img');
    img.src = 'test.jpg';
    img.alt = 'Test';
    const picture = document.createElement('picture');
    picture.append(img);
    const block = makeBlock([picture]);
    decorate(block);
    expect(img.loading).toBe('eager');
    expect(img.fetchPriority).toBe('high');
  });

  test('normalizeImage: bare img (not in picture) is replaced via createOptimizedPicture', () => {
    // Override mock to return a proper picture with an img
    createOptimizedPicture.mockImplementationOnce(() => {
      const pic = document.createElement('picture');
      pic.append(document.createElement('img'));
      return pic;
    });

    const img = document.createElement('img');
    img.src = 'hero.jpg';
    img.alt = 'Hero';
    const block = makeBlock([img]);
    decorate(block);
    expect(createOptimizedPicture).toHaveBeenCalledWith(expect.stringContaining('hero.jpg'), 'Hero', true);
    // img should be replaced with the returned picture
    expect(block.querySelector('img')).not.toBe(img);
  });

  test('normalizeImage: block with no img returns without error', () => {
    const block = makeBlock(['<h1>No image</h1>']);
    expect(() => decorate(block)).not.toThrow();
  });

  // ── arrange ─────────────────────────────────────────────────────────────────

  test('arrange: single cell gets hero-copy class', () => {
    const block = makeBlock(['<h1>Heading</h1><p>Body</p>']);
    decorate(block);
    expect(block.querySelector('.hero-copy')).not.toBeNull();
  });

  test('arrange: picture in single-column layout → hero-backdrop class on block', () => {
    const picture = document.createElement('picture');
    const img = document.createElement('img');
    img.src = 'bg.jpg';
    picture.append(img);
    const cell = document.createElement('div');
    // picture must come before heading so arrange picks it up first
    cell.append(picture);
    const h1 = document.createElement('h1');
    h1.textContent = 'Heading';
    cell.append(h1);
    const row = document.createElement('div');
    row.append(cell);
    const block = document.createElement('div');
    block.append(row);

    decorate(block);

    expect(block.classList.contains('hero-backdrop')).toBe(true);
    // picture is prepended to block
    expect(block.firstElementChild.tagName).toBe('PICTURE');
  });

  test('arrange: split class with picture → hero-media div (not hero-backdrop)', () => {
    const picture = document.createElement('picture');
    const img = document.createElement('img');
    img.src = 'bg.jpg';
    picture.append(img);
    const cell = document.createElement('div');
    cell.append(picture);
    cell.append(Object.assign(document.createElement('h1'), { textContent: 'Heading' }));
    const row = document.createElement('div');
    row.append(cell);
    const block = document.createElement('div');
    block.classList.add('split');
    block.append(row);

    decorate(block);

    expect(block.querySelector('.hero-media')).not.toBeNull();
    expect(block.classList.contains('hero-backdrop')).toBe(false);
  });

  test('arrange: multi-column without split gets hero-columns class', () => {
    const picture = document.createElement('picture');
    picture.append(document.createElement('img'));
    const block = document.createElement('div');
    const row = document.createElement('div');
    const textCell = document.createElement('div');
    textCell.innerHTML = '<h1>Heading</h1>';
    const picCell = document.createElement('div');
    picCell.append(picture);
    row.append(textCell, picCell);
    block.append(row);

    decorate(block);

    expect(block.classList.contains('hero-columns')).toBe(true);
    expect(block.querySelector('.hero-media')).not.toBeNull();
  });

  test('arrange: extra cells are merged into the first cell', () => {
    const block = makeBlock([
      '<h1>Main</h1>',
      '<p>Extra cell A</p>',
      '<p>Extra cell B</p>',
    ]);
    decorate(block);
    // All content should be in a single hero-copy div
    const copy = block.querySelector('.hero-copy');
    expect(copy).not.toBeNull();
    expect(copy.querySelector('h1')).not.toBeNull();
    expect(copy.textContent).toContain('Extra cell A');
    expect(copy.textContent).toContain('Extra cell B');
  });

  test('arrange: empty block does not throw', () => {
    const block = document.createElement('div');
    expect(() => decorate(block)).not.toThrow();
  });

  // ── introVideo ──────────────────────────────────────────────────────────────

  test('introVideo: mp4 link triggers hero-intro class and video element', () => {
    const block = makeBlock(['<h1>Hero</h1><p><a href="intro.mp4">Watch video</a></p>']);
    decorate(block);
    expect(block.classList.contains('hero-intro')).toBe(true);
    expect(block.querySelector('video')).not.toBeNull();
  });

  test('introVideo: video src matches the mp4 link href', () => {
    const block = makeBlock(['<h1>Hero</h1><p><a href="https://cdn.example.com/video.mp4">Watch</a></p>']);
    decorate(block);
    const video = block.querySelector('video');
    expect(video.getAttribute('src')).toBe('https://cdn.example.com/video.mp4');
  });

  test('introVideo: video is muted', () => {
    const block = makeBlock(['<h1>Hero</h1><p><a href="video.mp4">Watch</a></p>']);
    decorate(block);
    const video = block.querySelector('video');
    expect(video.muted).toBe(true);
  });

  test('introVideo: skip button is created inside hero-video layer', () => {
    const block = makeBlock(['<h1>Hero</h1><p><a href="video.mp4">Watch</a></p>']);
    decorate(block);
    const skip = block.querySelector('.hero-video-skip');
    expect(skip).not.toBeNull();
    expect(skip.textContent).toBe('Skip video');
  });

  test('introVideo: play button is created in the content area', () => {
    const block = makeBlock(['<h1>Hero</h1><p><a href="video.mp4">Watch video</a></p>']);
    decorate(block);
    expect(block.querySelector('.hero-video-play')).not.toBeNull();
  });

  test('introVideo: play button label comes from the link text', () => {
    const block = makeBlock(['<h1>Hero</h1><p><a href="video.mp4">Play the intro</a></p>']);
    decorate(block);
    const play = block.querySelector('.hero-video-play');
    expect(play.textContent).toContain('Play the intro');
  });

  test('introVideo: no mp4 link → no hero-intro class', () => {
    const block = makeBlock(['<h1>Hero</h1><p>No video here</p>']);
    decorate(block);
    expect(block.classList.contains('hero-intro')).toBe(false);
  });

  test('introVideo: with captions (.vtt) a track element is created', () => {
    const block = makeBlock([
      '<h1>Hero</h1><p><a href="video.mp4">Watch</a></p><p><a href="captions.vtt">Captions</a></p>',
    ]);
    decorate(block);
    expect(block.querySelector('track')).not.toBeNull();
    const track = block.querySelector('track');
    expect(track.getAttribute('kind')).toBe('captions');
    expect(track.getAttribute('src')).toContain('captions.vtt');
  });

  test('introVideo: video is placed in a .hero-video div', () => {
    const block = makeBlock(['<h1>Hero</h1><p><a href="video.mp4">Watch</a></p>']);
    decorate(block);
    expect(block.querySelector('.hero-video video')).not.toBeNull();
  });

  test('introVideo: skip click ends the video (removes video-playing class)', () => {
    // Ensure auto-start is not suppressed
    const block = makeBlock(['<h1>Hero</h1><p><a href="video.mp4">Watch</a></p>']);
    decorate(block);
    // Auto-start: show(true) is called → video-playing added
    expect(block.classList.contains('video-playing')).toBe(true);
    // Click skip to end
    block.querySelector('.hero-video-skip').click();
    expect(block.classList.contains('video-playing')).toBe(false);
  });

  test('introVideo: play button click calls show(true) (adds video-playing)', () => {
    // Suppress auto-start by setting prefers-reduced-motion to true
    window.matchMedia = (query) => ({
      matches: query.includes('reduce'),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    });

    const block = makeBlock(['<h1>Hero</h1><p><a href="video.mp4">Watch</a></p>']);
    decorate(block);
    // With prefers-reduced-motion: reduce, auto-start returns early → not playing
    expect(block.classList.contains('video-playing')).toBe(false);
    block.querySelector('.hero-video-play').click();
    expect(block.classList.contains('video-playing')).toBe(true);
  });

  test('introVideo: play button appended to existing button-wrapper when present', () => {
    const block = makeBlock([
      '<h1>Hero</h1><p><a href="video.mp4">Watch</a></p><p class="button-wrapper"><a href="/more">More</a></p>',
    ]);
    decorate(block);
    // The play button should be in the existing button-wrapper, not a new one
    const bw = block.querySelector('.button-wrapper');
    expect(bw.querySelector('.hero-video-play')).not.toBeNull();
    // The mp4 source paragraph should be removed
    const links = [...block.querySelectorAll('a')];
    expect(links.some((a) => a.href.endsWith('.mp4'))).toBe(false);
  });

  // ── offerBox ─────────────────────────────────────────────────────────────────

  test('offerBox: creates .hero-offer when picture follows heading', () => {
    // Block: background picture (first) + heading + offer picture + offer text + CTA
    const cell = document.createElement('div');
    const bgPicture = document.createElement('picture');
    bgPicture.append(document.createElement('img'));
    const h2 = document.createElement('h2');
    h2.textContent = 'Offer Heading';
    const offerPicP = document.createElement('p');
    offerPicP.append(document.createElement('picture'));
    const offerText = document.createElement('p');
    offerText.textContent = 'Offer description';
    const ctaP = document.createElement('p');
    ctaP.innerHTML = '<a href="#">Learn More</a>';
    cell.append(bgPicture, h2, offerPicP, offerText, ctaP);
    const row = document.createElement('div');
    row.append(cell);
    const block = document.createElement('div');
    block.append(row);

    decorate(block);

    expect(block.querySelector('.hero-offer')).not.toBeNull();
  });

  test('offerBox: no offer box when no picture after heading', () => {
    const block = makeBlock(['<h2>Heading</h2><p>Text only</p>']);
    decorate(block);
    expect(block.querySelector('.hero-offer')).toBeNull();
  });

  // ── decorate epilogue ─────────────────────────────────────────────────────

  test('hero-note: p > em:only-child gets hero-note class', () => {
    const block = makeBlock(['<h1>Heading</h1><p><em>Note text</em></p>']);
    decorate(block);
    const note = block.querySelector('.hero-note');
    expect(note).not.toBeNull();
    expect(note.querySelector('em').textContent).toBe('Note text');
  });

  test('hero-tagline: p:has(> em) without link gets hero-tagline class', () => {
    const block = makeBlock(['<h1>Heading</h1><p>Text with <em>emphasis</em></p>']);
    decorate(block);
    // This p has an em child (not only-child since there's text) and no link → tagline
    const tagline = block.querySelector('.hero-tagline');
    expect(tagline).not.toBeNull();
  });

  test('hero-tagline: p:has(> em) with a link does not get hero-tagline class', () => {
    const block = makeBlock(['<h1>Heading</h1><p>Text <em>em</em> <a href="#">link</a></p>']);
    decorate(block);
    expect(block.querySelector('.hero-tagline')).toBeNull();
  });

  test('hero-eyebrow: plain p directly before heading gets hero-eyebrow class', () => {
    const block = makeBlock(['<p>Eyebrow Text</p><h1>Main Heading</h1>']);
    decorate(block);
    expect(block.querySelector('.hero-eyebrow')).not.toBeNull();
    expect(block.querySelector('.hero-eyebrow').textContent).toBe('Eyebrow Text');
  });

  test('hero-eyebrow: p with a link before heading does not get hero-eyebrow', () => {
    const block = makeBlock(['<p><a href="#">Link</a></p><h1>Main Heading</h1>']);
    decorate(block);
    expect(block.querySelector('.hero-eyebrow')).toBeNull();
  });

  test('hero-eyebrow: p with picture before heading does not get hero-eyebrow', () => {
    const block = makeBlock(['<p><picture></picture></p><h1>Main Heading</h1>']);
    decorate(block);
    expect(block.querySelector('.hero-eyebrow')).toBeNull();
  });

  test('in the offer\'s last week the countdown copy replaces the date line, keeping its clock', () => {
    jest.useFakeTimers().setSystemTime(new Date('2027-02-27T12:00:00-05:00'));
    const section = document.createElement('div');
    section.className = 'section';
    Object.assign(section.dataset, { offerEnds: '2027-03-01', countdown: 'Only {days} left before offer ends {date}.' });
    const block = makeBlock(['<h2>Get up to $600</h2><p><em><span class="icon icon-timer"></span>March 1, 2027. Conditions apply.</em></p>']);
    section.append(block);
    decorate(block);
    const note = block.querySelector('.hero-note');
    expect(note.textContent.trim()).toBe('Only 3 days left before offer ends March 1, 2027.');
    expect(note.querySelector('.icon-timer')).not.toBeNull();

    jest.setSystemTime(new Date('2027-02-20T12:00:00-05:00'));
    const early = makeBlock(['<h2>Get up to $600</h2><p><em>March 1, 2027. Conditions apply.</em></p>']);
    section.replaceChildren(early);
    decorate(early);
    expect(early.querySelector('.hero-note').textContent).toBe('March 1, 2027. Conditions apply.');
    jest.useRealTimers();
  });

  test('a product gives the end date: the date line waits for its record, then counts down', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2027-02-27T12:00:00-05:00'));
    let found;
    getProduct.mockReturnValue(new Promise((r) => { found = r; }));
    const section = document.createElement('div');
    section.className = 'section';
    Object.assign(section.dataset, { product: '/products/signature-no-limit', countdown: 'Only {days} left before {date}.' });
    const block = makeBlock(['<h2>Get up to $600</h2><p><em>{date}. Conditions apply.</em></p>']);
    section.append(block);
    decorate(block);
    const note = block.querySelector('.hero-note');
    expect(note.classList.contains('hero-note-pending')).toBe(true);
    found({ offerEndDate: '2027-03-01' });
    await jest.runAllTimersAsync();
    expect(getProduct).toHaveBeenCalledWith('/products/signature-no-limit');
    expect(note.textContent).toBe('Only 3 days left before March 1, 2027.');
    expect(note.classList.contains('hero-note-pending')).toBe(false);
    jest.useRealTimers();
  });

  test('{date} in the date line is the end date written out, outside the countdown too', () => {
    jest.useFakeTimers().setSystemTime(new Date('2027-02-01T12:00:00-05:00'));
    const section = document.createElement('div');
    section.className = 'section';
    section.dataset.offerEnds = '2027-03-01';
    const block = makeBlock(['<h2>Get up to $600</h2><p><em>Offer ends {date}. Conditions apply.</em></p>']);
    section.append(block);
    decorate(block);
    expect(block.querySelector('.hero-note').textContent).toBe('Offer ends March 1, 2027. Conditions apply.');
    jest.useRealTimers();
  });

  test('no heading → no eyebrow processing (no throw)', () => {
    const block = makeBlock(['<p>Just a paragraph</p>']);
    expect(() => decorate(block)).not.toThrow();
  });
});
