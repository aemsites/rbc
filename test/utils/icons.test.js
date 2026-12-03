import convertIconCodes from '../../utils/icons.js';

const render = (html) => {
  document.body.innerHTML = `<main>${html}</main>`;
  const main = document.querySelector('main');
  convertIconCodes(main);
  return main;
};

test('turns icon codes into icon spans and keeps the surrounding text', () => {
  const main = render('<p><em>:timer: Offer ends March 1, 2027.</em></p>');
  expect(main.innerHTML).toBe('<p><em><span class="icon icon-timer"></span> Offer ends March 1, 2027.</em></p>');
});

test('converts every code in a text node, including adjacent ones', () => {
  const main = render('<p>:mobile::desktop: Bank on :customer-service:</p>');
  expect([...main.querySelectorAll('.icon')].map((s) => s.className)).toEqual([
    'icon icon-mobile', 'icon icon-desktop', 'icon icon-customer-service',
  ]);
  expect(main.textContent).toBe(' Bank on ');
});

test('converts codes inside links', () => {
  const main = render('<p><a href="/x">:atm: Find an ATM</a></p>');
  expect(main.querySelector('a > .icon-atm')).not.toBeNull();
});

test('leaves text without codes, times and code samples alone', () => {
  const html = '<p>Open 9:30 to 17:00:00</p><p>Ratio 1:2:</p><pre>:timer:</pre><code>:mobile:</code>';
  expect(render(html).innerHTML).toBe(html);
});

test('leaves icons that are already spans as they are', () => {
  const html = '<p><span class="icon icon-timer"></span> Ends soon</p>';
  expect(render(html).innerHTML).toBe(html);
});
