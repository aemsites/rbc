const EVENT = 'product-select';
const absolute = (href) => new URL(href, window.location.href).href;

/**
 * Tells the page which account the visitor picked: its apply link and its product record.
 * @param {string} href The picked account's apply link
 * @param {string} [product] The picked account's record path, e.g. /ca/en/products/vip-banking
 */
export function announceProduct(href, product = '') {
  if (!href) return;
  document.dispatchEvent(new CustomEvent(EVENT, { detail: { href: absolute(href), product } }));
}

/**
 * Shows the one alternate that matches the picked account (by a link to its apply link, or by
 * `data-product`) and hides the rest. Alternates stay as they are when none matches.
 * @param {Element[]} alternates One element per account
 */
export function swapOnProductSelect(alternates) {
  if (alternates.length < 2) return;
  const show = (shown) => alternates.forEach((el) => { el.style.display = el === shown ? '' : 'none'; });
  show(alternates[0]);
  document.addEventListener(EVENT, ({ detail }) => {
    const match = alternates.find((el) => (detail.product && el.dataset.product === detail.product)
      || [...el.querySelectorAll('a[href]')].some((a) => a.href === detail.href));
    if (match) show(match);
  });
}
