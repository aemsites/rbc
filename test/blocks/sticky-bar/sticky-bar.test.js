import decorate from '../../../blocks/sticky-bar/sticky-bar.js';

let observed;
beforeEach(() => {
  observed = [];
  window.IntersectionObserver = class {
    constructor(callback) { this.callback = callback; }

    observe(target) { observed.push({ target, callback: this.callback }); }
  };
});

test('turns in-page links into a nav and marks the section in view as current', () => {
  document.body.innerHTML = `<div class="sticky-bar-wrapper"><div class="sticky-bar">
    <div><div><p><a href="#explore">Explore</a></p></div><div><p><a href="#faqs">FAQs</a></p></div></div>
  </div></div><div id="explore"></div><div id="faqs"></div>`;
  const block = document.querySelector('.sticky-bar');
  decorate(block);
  const links = [...block.querySelectorAll('nav ul > li > a')];
  expect(links.map((a) => a.textContent)).toEqual(['Explore', 'FAQs']);
  expect(block.querySelector('nav').getAttribute('aria-label')).toBe('On this page');
  expect(observed.map((o) => o.target.id)).toEqual(['explore', 'faqs']);
  observed[1].callback([{ target: document.getElementById('faqs'), isIntersecting: true }]);
  expect(links[1].getAttribute('aria-current')).toBe('location');
  expect(links[0].hasAttribute('aria-current')).toBe(false);
});

test('builds the offer bar from copy, offer and button cells', () => {
  document.body.innerHTML = `<div class="sticky-bar-wrapper"><div class="sticky-bar offer"><div>
    <div><p>RBC Signature No Limit Banking</p><p>Monthly Fee: $16.95</p></div>
    <div><p>+ Get up to $600</p></div>
    <div><p><strong><a href="/open">Open Now</a></strong></p></div>
  </div></div></div>`;
  const block = document.querySelector('.sticky-bar');
  decorate(block);
  const parts = [...block.querySelectorAll('.sticky-bar-offer > div')];
  expect(parts.map((p) => p.className)).toEqual(['sticky-bar-copy sticky-bar-lead', 'sticky-bar-copy', 'sticky-bar-action']);
  expect(parts[2].querySelector('a').getAttribute('href')).toBe('/open');
});

test('leaves a links bar without in-page links alone', () => {
  document.body.innerHTML = '<div class="sticky-bar-wrapper"><div class="sticky-bar"><div><div><p>No links</p></div></div></div></div>';
  const block = document.querySelector('.sticky-bar');
  decorate(block);
  expect(block.querySelector('nav')).toBeNull();
  expect(block.classList.contains('sticky-bar-stuck')).toBe(false);
});
