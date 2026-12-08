import decorate, { readBundle } from '../../../blocks/bundle-selector/bundle-selector.js';

const RECORDS = {
  'signature-no-limit': {
    name: 'RBC Signature No Limit Banking account', productPage: '/snl', applyUrl: '/apply-snl', fees: [{ displayValue: '$16.95', footnotes: '' }],
  },
  'vip-banking': {
    name: 'RBC VIP Banking account', productPage: '/vip', applyUrl: '/apply-vip', fees: [{ displayValue: '$30', footnotes: '' }],
  },
};

jest.mock('../../../utils/products.js', () => ({
  getProduct: jest.fn(async (ref) => RECORDS[ref.split('/').pop()]),
  monthlyFees: jest.fn((p) => ({ regular: p.fees[0].displayValue, rebate: p.name.includes('VIP') ? '$17.05' : '$4', rebateFootnotes: '' })),
  rebateFootnotes: jest.fn((p, own) => own),
}));
jest.mock('../../../utils/footnotes.js', () => ({ footnoteSup: jest.fn(() => ''), resolveRefLinks: jest.fn() }));

const BLOCK = `<div class="bundle-selector">
  <div><div><picture><img src="/cards.png" alt=""></picture><p><em><u>Get up to $1,000 in value</u></em></p><p>Get up to $600 with an eligible account.</p></div>
       <div><h3>Open an Eligible Chequing Account and Credit Card</h3><p>Chequing Accounts</p></div></div>
  <div><div><p><a href="/ca/en/products/signature-no-limit">/ca/en/products/signature-no-limit</a></p></div><div><p><a href="/bundle-snl">Open Bundle Online</a></p></div><div><p><strong>$85/year</strong> with RBC Signature No Limit Banking</p></div></div>
  <div><div><p><a href="/ca/en/products/vip-banking">/ca/en/products/vip-banking</a></p></div><div><p><a href="/bundle-vip">Open Bundle Online</a></p></div><div><p><strong>$0/year</strong> with RBC VIP Banking</p></div></div>
  <div><div><p><strong>RBC Cash Back Preferred World Elite Mastercard</strong></p><p><img src="/card.png" alt=""></p><p>Annual Fee <s>$120/year</s></p></div></div>
  <div><div><p>New RBC clients can open both products together.</p></div></div>
</div>`;

const setup = () => {
  document.body.innerHTML = BLOCK;
  return document.querySelector('.bundle-selector');
};

test('reads the intro, the accounts, the card and the note', () => {
  const {
    intro, accounts, card, note,
  } = readBundle(setup());
  expect(intro).toHaveLength(2);
  expect(accounts.map((a) => a.ref)).toEqual(['/ca/en/products/signature-no-limit', '/ca/en/products/vip-banking']);
  expect(accounts[1].cta.getAttribute('href')).toBe('/bundle-vip');
  expect(card.textContent).toContain('Cash Back Preferred');
  expect(note.textContent).toContain('New RBC clients');
});

test('switching account updates the card fee and the bundle link', async () => {
  const block = setup();
  await decorate(block);
  const [snl, vip] = block.querySelectorAll('button.bundle-selector-choice');
  expect(snl.textContent).toContain('RBC Signature No Limit Banking account');
  expect(snl.textContent).toContain('$16.95');
  expect(snl.getAttribute('aria-pressed')).toBe('true');
  const fees = [...block.querySelectorAll('.bundle-selector-card-fee')];
  const cta = block.querySelector('.button-wrapper a');
  expect(fees.map((f) => f.style.display)).toEqual(['', 'none']);
  expect(cta.getAttribute('href')).toContain('/bundle-snl');

  vip.click();
  expect(vip.getAttribute('aria-pressed')).toBe('true');
  expect(snl.getAttribute('aria-pressed')).toBe('false');
  expect(fees.map((f) => f.style.display)).toEqual(['none', '']);
  expect(cta.getAttribute('href')).toContain('/bundle-vip');
  expect(block.querySelector('.bundle-selector-offer .offer-label').textContent).toBe('Get up to $1,000 in value');
  expect(block.querySelector('.bundle-selector-note').textContent).toContain('New RBC clients');
});

test('shows a single account as a summary, not a toggle', async () => {
  document.body.innerHTML = '<div class="bundle-selector"><div><div><p><a href="/ca/en/products/vip-banking">/ca/en/products/vip-banking</a></p></div><div><p><a href="/bundle-vip">Open Bundle</a></p></div></div></div>';
  const block = document.querySelector('.bundle-selector');
  await decorate(block);
  expect(block.querySelector('button')).toBeNull();
  expect(block.querySelector('div.bundle-selector-choice').textContent).toContain('RBC VIP Banking account');
  expect(block.querySelector('.button-wrapper a').textContent).toBe('Open Bundle');
});

test('an account row can name the account and show a thumbnail', async () => {
  document.body.innerHTML = `<div class="bundle-selector">
    <div><div><p><a href="/ca/en/products/signature-no-limit">/ca/en/products/signature-no-limit</a></p><p><picture><img src="/thumb.png" alt=""></picture></p><p>RBC Signature No Limit Banking Account</p></div><div><p><a href="/bundle-snl">Open Bundle Online</a></p></div></div>
  </div>`;
  const block = document.querySelector('.bundle-selector');
  await decorate(block);
  const name = block.querySelector('.bundle-selector-name');
  expect(name.querySelector('img').getAttribute('src')).toBe('/thumb.png');
  expect(name.textContent).toBe('RBC Signature No Limit Banking Account');
  expect(block.querySelector('button.bundle-selector-choice')).toBeNull();
});

test('a single account and the authored card share the price layout', async () => {
  document.body.innerHTML = `<div class="bundle-selector">
    <div><div><p>Intro</p></div><div><h3>Student bundle</h3></div></div>
    <div><div><p><a href="/ca/en/products/signature-no-limit">/ca/en/products/signature-no-limit</a></p><p><img src="/thumb.png" alt=""></p><h3>RBC Advantage Banking Account for students</h3></div><div><a href="/bundle">Open Bundle Online</a></div></div>
    <div><div><p><strong>Plus get a featured credit card</strong></p><p><img src="/ion.png" alt=""> RBC ION+ Visa Credit Card</p><p>$0<sup>5</sup> <strong>/year</strong></p></div></div>
  </div>`;
  const block = document.querySelector('.bundle-selector');
  await decorate(block);
  const account = block.querySelector('div.bundle-selector-choice .bundle-selector-price');
  expect(account.querySelector('.bundle-selector-amount').textContent).toBe('$16.95');
  expect(account.querySelector('strong').textContent).toBe('/month');
  const card = block.querySelector('.bundle-selector-card');
  expect(card.querySelector('.bundle-selector-name').textContent.trim()).toBe('RBC ION+ Visa Credit Card');
  const price = card.querySelector('.bundle-selector-price');
  expect(price.querySelector('.bundle-selector-amount').textContent).toBe('$0');
  expect(price.textContent.replace(/\s+/g, ' ').trim()).toBe('$05 /year');
});

test('two pictures stack under a pill naming the selected account, and the fee row splits amounts', async () => {
  document.body.innerHTML = BLOCK.replace('<picture><img src="/cards.png" alt=""></picture>', '<p><picture><img src="/chequing.png" alt=""></picture></p><p><picture><img src="/mastercard.png" alt=""></picture></p>');
  const block = document.querySelector('.bundle-selector');
  await decorate(block);
  const art = block.querySelector('.bundle-selector-art.bundle-selector-stack');
  expect([...art.querySelectorAll('img')].map((i) => i.getAttribute('src'))).toEqual(['/mastercard.png', '/chequing.png']);
  const pill = art.querySelector('.bundle-selector-pill');
  expect(pill.textContent).toBe('RBC Signature No Limit Banking account');
  block.querySelectorAll('button.bundle-selector-choice')[1].click();
  expect(pill.textContent).toBe('RBC VIP Banking account');
  const row = block.querySelector('.bundle-selector-fee-row');
  expect(block.querySelector('.bundle-selector-fee-label').textContent.trim()).toBe('Annual Fee');
  expect([...row.querySelectorAll('.bundle-selector-amount')].map((a) => a.textContent)).toEqual(['$120', '$85', '$0']);
});
