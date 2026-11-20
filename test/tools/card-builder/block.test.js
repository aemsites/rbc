import {
  cardsBlock, blockTable, legalLists, legalRow, legalOptions, citingParts,
} from '../../../tools/card-builder/block.js';

const parse = (html) => new DOMParser().parseFromString(html, 'text/html').body.firstElementChild;

describe('cardsBlock', () => {
  test('writes one row per product with only the cells it needs', () => {
    const block = parse(cardsBlock({
      variant: 'compact',
      modifiers: ['no-label'],
      cards: [{ path: '/products/a' }, { path: '/products/b', keys: ['x', 'rate'], noOffer: true }],
    }));
    expect(block.className).toBe('cards product compact no-label');
    const [a, b] = block.children;
    expect(a.children).toHaveLength(1);
    expect(a.innerHTML).toBe('<div><p><a href="/products/a">/products/a</a></p></div>');
    expect(b.children[1].textContent).toBe('x, rate, no-offer');
  });

  test('places overrides around the link the way the block reads them', () => {
    const block = parse(cardsBlock({
      cards: [{
        path: '/fr/products/a',
        eyebrow: 'For students[[student-age]]',
        name: 'Name <b>',
        image: 'https://example.com/a.jpg',
        tagline: 'Tagline',
        list: [
          [{ text: 'One <b>' }],
          [{ text: ' ' }],
          [{ text: 'Unlimited' }, { ref: 'a-id', label: '1' }, { ref: 'b-id', label: '2' }, { text: ' e-Transfers' }, { ref: '#†', label: '†' }],
        ],
        links: [
          { label: 'See Details', url: '/details' },
          { label: 'Open Account', url: 'https://apply.example.com' },
          { label: '', url: '/no-label' },
        ],
        notes: [[{ text: 'Note one' }], [], [{ text: 'Note two' }, { ref: 'n-id', label: '3' }]],
      }],
    }));
    const cell = block.firstElementChild.firstElementChild;
    expect([...cell.children].map((el) => el.tagName)).toEqual(['P', 'P', 'H3', 'P', 'P', 'UL', 'P', 'P']);
    expect(cell.children[0].textContent).toBe('For students[[student-age]]');
    expect(cell.querySelectorAll('li')[1].innerHTML).toBe('Unlimited[[a-id, b-id]] e-Transfers<sup>†</sup>');
    expect(cell.children[2].innerHTML).toBe('Name &lt;b&gt;');
    expect(cell.querySelector('img').getAttribute('src')).toBe('https://example.com/a.jpg');
    expect(cell.querySelectorAll('li')[0].innerHTML).toBe('One &lt;b&gt;');
    expect(cell.querySelectorAll('li')).toHaveLength(2);
    expect(cell.children[6].querySelector('a').getAttribute('href')).toBe('/details');
    expect(block.firstElementChild.children[1].textContent).toBe('');
    expect([...block.firstElementChild.children[2].children].map((p) => p.textContent))
      .toEqual(['Note one', 'Note two[[n-id]]']);
  });

  test('drops unsafe link and image urls', () => {
    const cell = parse(cardsBlock({
      cards: [{ path: '/products/a', image: 'data:image/png,x', links: [{ label: 'Go', url: 'data:text/html,x' }] }],
    })).firstElementChild.firstElementChild;
    expect(cell.querySelector('img')).toBeNull();
    expect(cell.querySelectorAll('a')).toHaveLength(1);
  });

  test('writes a category row instead of products, and the cta row last', () => {
    const block = parse(cardsBlock({ category: 'savings', cta: 'Apply Now', cards: [{ path: '/products/a' }] }));
    expect([...block.children].map((row) => row.textContent)).toEqual(['categorysavings', 'ctaApply Now']);
  });
});

test('blockTable matches the table the DA library inserts', () => {
  const table = parse(blockTable(cardsBlock({
    variant: 'compact',
    cards: [{ path: '/products/a', notes: [[{ text: 'n' }]] }, { path: '/products/b' }],
  })));
  const rows = [...table.querySelectorAll('tr')];
  expect(rows[0].textContent).toBe('cards (product, compact)');
  expect(rows[0].firstElementChild.getAttribute('colspan')).toBe('3');
  expect(rows[1].children).toHaveLength(3);
  expect(rows[2].firstElementChild.getAttribute('colspan')).toBe('3');
});

const source = `<body><main>
  <div><div class="cards product"></div></div>
  <div><div class="disclaimers"><div><div><p>1</p></div><div><p>First <a href="/x">legal</a></p></div><div><p>a-id, b-id</p></div></div></div>
    <div class="section-metadata"><div><div><p>Tab</p></div><div><p>default, canadian</p></div></div></div></div>
  <div><div class="disclaimers"><div><div><p>†</p></div><div><p>Dagger</p></div><div><p>c-id</p></div></div></div>
    <div class="section-metadata"><div><div><p>tab</p></div><div><p>foreign</p></div></div></div></div>
</main></body>`;

test('legalLists returns each legal list with its section tab', () => {
  expect(legalLists(source).map(({ tab }) => tab)).toEqual(['default, canadian', 'foreign']);
  expect(legalLists(source)[1].html).toContain('Dagger');
  expect(legalLists('<main><div><p>none</p></div></main>')).toEqual([]);
});

test('legalOptions lists a legal list\'s rows with their ids', () => {
  const [first] = legalLists(source);
  expect(legalOptions(first.html)).toEqual([{ label: '1', text: 'First legal', ids: ['a-id', 'b-id'] }]);
  expect(legalOptions('')).toEqual([]);
  expect(legalOptions('<div class="disclaimers"><div><div><p>Heading</p></div></div></div>')).toEqual([]);
});

test('legalRow finds the row that lists an id', () => {
  expect(legalRow(source, 'b-id')).toEqual({ label: '1', html: '<p>First <a href="/x">legal</a></p>', text: 'First legal' });
  expect(legalRow(source, 'missing')).toBeNull();
});

test('citingParts names each part of a record that cites an id', () => {
  const product = {
    highlights: [{ key: 'h', text: 'Debits[[debit, x]]: 1' }, { key: 'k', text: 'Other[[y]]' }],
    fees: [{ label: 'Monthly fee', footnotes: 'x' }],
    offerBadge: 'Get $600[[x]]',
    rateLabel: 'Rate[[z]]',
  };
  expect(citingParts(product, 'x')).toEqual(['highlight "Debits: 1"', 'fee "Monthly fee"', 'offer badge']);
  expect(citingParts(product, 'z')).toEqual(['rate']);
  expect(citingParts(product, 'nope')).toEqual([]);
});
