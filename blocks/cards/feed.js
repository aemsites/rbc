import { createElement } from '../../utils/dom.js';

const EMBEDDED = '_embedded';
const text = (html) => new DOMParser().parseFromString(html || '', 'text/html').body.textContent.trim();

function card(post) {
  const alt = post[EMBEDDED]?.['wp:featuredmedia']?.[0]?.alt_text || '';
  const image = post.featured_img && createElement('img', { src: post.featured_img, alt, loading: 'lazy' });
  const title = createElement('h3', null, createElement('a', { href: post.link }, text(post.title?.rendered)));
  return createElement('div', null, [image && createElement('div', null, image), createElement('div', null, title)]);
}

// the block's link is the WordPress endpoint; its posts become the cards
export default async function loadFeed(block) {
  const url = block.querySelector('a')?.href;
  let posts = [];
  try {
    const resp = await fetch(url, { signal: AbortSignal.timeout(2000) });
    if (resp.ok) posts = await resp.json();
  } catch {
    posts = [];
  }
  block.replaceChildren(...(Array.isArray(posts) ? posts.filter((p) => p.link).map(card) : []));
}
