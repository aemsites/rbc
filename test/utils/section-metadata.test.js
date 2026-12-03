import applySectionMetadata from '../../utils/section-metadata.js';

const row = (key, value) => `<div><div><p>${key}</p></div><div>${value}</div></div>`;
const render = (sections) => {
  document.body.innerHTML = `<main>${sections}</main>`;
  const main = document.querySelector('main');
  applySectionMetadata(main);
  return main;
};

test('turns Style into classes and other keys into data attributes, then removes the table', () => {
  const main = render(`<div><h2>Offer</h2><div class="section-metadata">${
    row('Style', '<p>overlap, Shadow</p>')
  }${row('Background', '<p>linear-gradient(135deg, #006ac3 0%, #003168 100%)</p>')
  }${row('tab', '<p>default, new-to-rbc</p>')
  }${row('pzn-slot', '<p>hero</p>')}</div></div>`);
  const section = main.firstElementChild;
  expect([...section.classList]).toEqual(['overlap', 'shadow']);
  expect(section.dataset.background).toBe('linear-gradient(135deg, #006ac3 0%, #003168 100%)');
  expect(section.dataset.tab).toBe('default, new-to-rbc');
  expect(section.dataset.pznSlot).toBe('hero');
  expect(main.querySelector('.section-metadata')).toBeNull();
  expect(section.querySelector('h2')).not.toBeNull();
});

test('reads link and image values as URLs and unwrapped cells as text', () => {
  const main = render(`<div><div class="section-metadata">${
    row('pzn-fragments', '<p><a href="/ca/en/fragments/pzn/hero">/ca/en/fragments/pzn/hero</a></p>')
  }${row('background', '<picture><img src="/media_1.png"></picture>')
  }<div><div>width</div><div>m</div></div></div></div>`);
  const section = main.firstElementChild;
  expect(section.dataset.pznFragments).toBe('/ca/en/fragments/pzn/hero');
  expect(section.dataset.background).toBe('/media_1.png');
  expect(section.dataset.width).toBe('m');
});

test('only reads tables that sit directly in a section', () => {
  const main = render('<div><div class="cards"><div class="section-metadata"><div><div>style</div><div>dark</div></div></div></div></div>');
  expect(main.firstElementChild.classList.contains('dark')).toBe(false);
  expect(main.querySelector('.section-metadata')).not.toBeNull();
});

test('leaves rendered sections without a table untouched', () => {
  const html = '<div class="callout" data-background="#f5f8f9"><p>Copy</p></div>';
  expect(render(html).innerHTML).toBe(html);
});

test('sets Id as the section id, so in-page links can jump to it', () => {
  const main = render(`<div><h2>FAQ</h2><div class="section-metadata">${row('Id', '<p>faqs</p>')}</div></div>`);
  expect(main.firstElementChild.id).toBe('faqs');
  expect(main.firstElementChild.dataset.id).toBeUndefined();
});
