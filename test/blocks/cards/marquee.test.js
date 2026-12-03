import decorateMarquee from '../../../blocks/cards/marquee.js';

const build = (count) => {
  document.body.innerHTML = `<div class="cards logos marquee"><ul>${
    Array.from({ length: count }, (_, i) => `<li><div class="cards-card-image"><img src="/logo-${i}.svg" alt="Logo ${i}"></div></li>`).join('')
  }</ul></div>`;
  return document.querySelector('.cards');
};

test('repeats the cards once, hidden from assistive tech, and adds a pause toggle', async () => {
  const block = build(3);
  await decorateMarquee(block);
  const items = [...block.querySelectorAll('.cards-marquee-viewport > ul > li')];
  expect(items).toHaveLength(6);
  expect(items.slice(3).every((li) => li.getAttribute('aria-hidden') === 'true')).toBe(true);
  expect(items.slice(0, 3).some((li) => li.hasAttribute('aria-hidden'))).toBe(false);
  expect(block.querySelector('ul').style.getPropertyValue('--marquee-items')).toBe('3');

  const button = block.querySelector('.cards-marquee-toggle');
  expect(button.getAttribute('aria-label')).toBe('Pause');
  button.click();
  expect(block.classList.contains('cards-marquee-paused')).toBe(true);
  expect(button.getAttribute('aria-pressed')).toBe('true');
  expect(button.getAttribute('aria-label')).toBe('Play');
});

test('takes copies of links out of the tab order', async () => {
  document.body.innerHTML = '<div class="cards logos marquee"><ul><li><a href="/a">A</a></li><li><a href="/b">B</a></li></ul></div>';
  const block = document.querySelector('.cards');
  await decorateMarquee(block);
  const links = [...block.querySelectorAll('a')];
  expect(links.filter((a) => a.getAttribute('tabindex') === '-1')).toHaveLength(2);
});

test('leaves a single card alone', async () => {
  const block = build(1);
  await decorateMarquee(block);
  expect(block.querySelector('.cards-marquee-viewport')).toBeNull();
  expect(block.querySelector('.cards-marquee-toggle')).toBeNull();
});
