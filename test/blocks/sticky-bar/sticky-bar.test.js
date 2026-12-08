import decorate from '../../../blocks/sticky-bar/sticky-bar.js';

jest.mock('../../../utils/placeholders.js', () => ({
  __esModule: true,
  default: jest.fn().mockResolvedValue({ onThisPage: 'Sur cette page' }),
}));

function build(cls, cells) {
  const section = document.createElement('div');
  section.innerHTML = `<div class="sticky-bar-wrapper"><div class="sticky-bar ${cls}"><div>${cells.map((c) => `<div>${c}</div>`).join('')}</div></div></div>`;
  document.body.append(section);
  return section.querySelector('.sticky-bar');
}

afterEach(() => { document.body.innerHTML = ''; });

test('offer mode splits lead, offer line and button', async () => {
  const block = build('offer', ['<p><strong>RBC Signature No Limit Banking</strong></p><p>Monthly Fee: $16.95</p>', '+ Get up to $600', '<strong><a href="https://x.test/apply">Open Now</a></strong>']);
  await decorate(block);
  const parts = [...block.querySelectorAll('.sticky-bar-offer > div')].map((d) => d.className);
  expect(parts).toEqual(['sticky-bar-lead', 'sticky-bar-copy', 'sticky-bar-action']);
});

test('links mode builds a labelled nav of in-page links', async () => {
  const block = build('', ['<a href="#one">One</a>', '<a href="#two">Two</a>']);
  await decorate(block);
  const nav = block.querySelector('nav.sticky-bar-nav');
  expect(nav.getAttribute('aria-label')).toBe('Sur cette page');
  expect([...nav.querySelectorAll('li > a')].map((a) => a.hash)).toEqual(['#one', '#two']);
});

test('offer mode keeps one bar per account row and shows the first', async () => {
  const section = document.createElement('div');
  section.innerHTML = '<div class="sticky-bar-wrapper"><div class="sticky-bar offer">'
    + '<div><div>SNL</div><div>+ $600</div><div><a href="https://x.test/?pid1=004">Open Now</a></div></div>'
    + '<div><div>VIP</div><div>+ $600</div><div><a href="https://x.test/?pid1=020">Open Now</a></div></div></div></div>';
  document.body.append(section);
  const block = section.querySelector('.sticky-bar');
  await decorate(block);
  const bars = [...block.querySelectorAll('.sticky-bar-offer')];
  expect(bars).toHaveLength(2);
  expect(bars.map((b) => b.style.display)).toEqual(['', 'none']);
});

test.each([
  ['one cell, one link per line', '<div><div><p><a href="#a">A</a></p><p><a href="#b">B</a></p><p><a href="#c">C</a></p></div></div>'],
  ['one cell, a list', '<div><div><ul><li><a href="#a">A</a></li><li><a href="#b">B</a></li><li><a href="#c">C</a></li></ul></div></div>'],
  ['one link per row', '<div><div><a href="#a">A</a></div></div><div><div><a href="#b">B</a></div></div><div><div><a href="#c">C</a></div></div>'],
])('links mode reads links authored as %s', async (_, rows) => {
  const section = document.createElement('div');
  section.innerHTML = `<div class="sticky-bar-wrapper"><div class="sticky-bar">${rows}</div></div>`;
  document.body.append(section);
  const block = section.querySelector('.sticky-bar');
  await decorate(block);
  expect([...block.querySelectorAll('nav li > a')].map((a) => a.hash)).toEqual(['#a', '#b', '#c']);
});

test('links mode follows the sticky title as it resizes while stuck', async () => {
  let resized;
  window.ResizeObserver = class {
    constructor(cb) { resized = cb; }

    observe() {}
  };
  document.body.innerHTML = '<main><div class="section sticky-title is-stuck"></div><div><div class="sticky-bar"><div><div><ul><li><a href="#a">A</a></li></ul></div></div></div></div></main>';
  const title = document.querySelector('.sticky-title');
  let bottom = 120;
  title.getBoundingClientRect = () => ({ bottom, top: 0 });
  const block = document.querySelector('.sticky-bar');
  block.parentElement.getBoundingClientRect = () => ({ top: -10, width: 100, height: 40 });
  Object.defineProperty(block.parentElement, 'offsetParent', { get: () => document.body, configurable: true });
  await decorate(block);
  expect(block.style.top).toBe('120px');
  bottom = 96;
  resized();
  expect(block.style.top).toBe('96px');
  delete window.ResizeObserver;
});
