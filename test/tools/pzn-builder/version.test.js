import {
  contentHtml, versionHtml, insertHtml, sectionFromDa, onBase,
} from '../../../tools/pzn-builder/version.js';

const BASE = '<body><main><div><div class="hero"><div><div><p>Limited-Time Offer</p><h2>Get up to $600</h2>'
  + '<p><em>:timer:March 1, 2027.</em></p></div></div></div>'
  + '<div class="section-metadata"><div><div><p>promo</p></div><div><p>offer:promo_1</p></div></div></div></div></main></body>';

test('typed content becomes paragraphs or bullets, escaped, with legal markers kept', () => {
  expect(contentHtml({ text: 'One\n\nTwo[[seniors-rebate]]' })).toBe('<p>One</p><p>Two[[seniors-rebate]]</p>');
  expect(contentHtml({ text: 'a <b>\nb', bullets: true })).toBe('<ul><li>a &#60;b&#62;</li><li>b</li></ul>');
  expect(contentHtml({ text: '  ' })).toBe('');
});

test('a version is its content plus extends, an eyebrow if given, and checklist for bullets', () => {
  const { content, metadata } = versionHtml({
    base: '/fragments/pzn/pba-hero/prospect-pba', eyebrow: ' Special offer ', text: 'No minimum balance', bullets: true,
  });
  expect(content).toBe('<ul><li>No minimum balance</li></ul>');
  expect(metadata).toBe('<div class="section-metadata">'
    + '<div><div><p>extends</p></div><div><p>/fragments/pzn/pba-hero/prospect-pba</p></div></div>'
    + '<div><div><p>eyebrow</p></div><div><p>Special offer</p></div></div>'
    + '<div><div><p>style</p></div><div><p>checklist</p></div></div></div>');
  expect(versionHtml({ base: '/b', eyebrow: '', text: 'Line' }).metadata).not.toMatch(/eyebrow|checklist/);
});

test('insert sends the content, then the section metadata table', () => {
  expect(insertHtml({ base: '/b', text: 'Hi' })).toBe('<p>Hi</p>'
    + '<table border="1"><tr><td colspan="2">section-metadata</td></tr><tr><td><p>extends</p></td><td><p>/b</p></td></tr></table>');
});

test('a version is built on its base as the worker builds it: eyebrow, then content under the headline', () => {
  const version = sectionFromDa('<main><div><ul><li>No minimum balance</li></ul><div class="section-metadata">'
    + '<div><div><p>extends</p></div><div><p>/b</p></div></div><div><div><p>eyebrow</p></div><div><p>Flexibility</p></div></div>'
    + '<div><div><p>Style</p></div><div><p>checklist</p></div></div></div></div></main>');
  expect(version.dataset).toMatchObject({ extends: '/b', eyebrow: 'Flexibility' });
  const built = onBase(BASE, version);
  expect(built.querySelector('.hero').textContent.replace(/\s+/g, ' ').trim()).toBe('FlexibilityGet up to $600No minimum balanceMarch 1, 2027.');
  expect(built.querySelector('h2').nextElementSibling.tagName).toBe('UL');
  expect(built.querySelector('.icon-timer')).not.toBeNull();
  expect(built.className).toBe('checklist');
  expect(built.dataset.promo).toBe('offer:promo_1');
});
