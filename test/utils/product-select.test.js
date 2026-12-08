import { announceProduct, swapOnProductSelect } from '../../utils/product-select.js';

const alternate = (href) => {
  const el = document.createElement('p');
  el.innerHTML = `<a href="${href}">Open</a>`;
  return el;
};

test('shows the first alternate, then the one matching the announced apply link', () => {
  const snl = alternate('https://apply.test/?pid1=004');
  const vip = alternate('https://apply.test/?pid1=020');
  swapOnProductSelect([snl, vip]);
  expect([snl.style.display, vip.style.display]).toEqual(['', 'none']);
  announceProduct('https://apply.test/?pid1=020');
  expect([snl.style.display, vip.style.display]).toEqual(['none', '']);
  announceProduct('https://apply.test/?pid1=999');
  expect([snl.style.display, vip.style.display]).toEqual(['none', '']);
});

test('leaves a single element alone', () => {
  const only = alternate('https://apply.test/?pid1=004');
  swapOnProductSelect([only]);
  expect(only.style.display).toBe('');
});
