import { createElement, labelKind } from '../../utils/dom.js';

export default function decorate(block) {
  const cols = [...block.firstElementChild.children];
  block.classList.add(`columns-${cols.length}-cols`);
  block.style.setProperty('--columns-count', cols.length);

  // authored width ratio, e.g. columns (70-30); ignored unless it matches the column count
  const ratio = [...block.classList].find((c) => /^\d+(-\d+)+$/.test(c));
  if (ratio) {
    const parts = ratio.split('-');
    if (parts.length === cols.length) {
      block.style.setProperty('--columns-ratio', parts.map((n) => `${n}fr`).join(' '));
    }
  }

  // random: a column of images shows one of them, picked per page load
  if (block.classList.contains('random')) {
    block.querySelectorAll(':scope > div > div').forEach((col) => {
      const imgs = [...col.querySelectorAll('img')];
      const keep = imgs[Math.floor(Math.random() * imgs.length)];
      imgs.filter((img) => img !== keep).forEach((img) => (img.closest('p, picture') || img).remove());
    });
  }

  // setup image columns
  [...block.children].forEach((row) => {
    [...row.children].forEach((col) => {
      const pic = col.querySelector('picture, img');
      if (pic) {
        const picWrapper = pic.closest('div');
        if (picWrapper && picWrapper.children.length === 1) {
          // picture is only content in column
          picWrapper.classList.add('columns-img-col');
        }
      }
    });
  });

  block.querySelectorAll('p > .icon:only-child').forEach((icon) => {
    if (!icon.parentElement.textContent.replace(icon.textContent, '').trim()) icon.parentElement.classList.add('columns-icon');
  });

  // steps: each column is a step box; a label opening it is the step's pill, and a joiner sits
  // between boxes (a lone line of text after a column, e.g. "+", or "+" by default)
  if (block.classList.contains('steps')) {
    block.style.setProperty('--columns-ratio', cols.map(() => 'minmax(0, 1fr)').join(' auto '));
    [...block.children].forEach((row) => {
      [...row.children].forEach((col, i) => {
        col.classList.add('columns-step');
        const first = col.querySelector(':scope > p');
        const kind = first && first === col.firstElementChild && labelKind(first);
        if (kind) first.classList.add('label', `label-${kind === 'plain' ? 'promo' : kind}`, 'columns-step-label');
        if (i) col.before(createElement('span', { class: 'columns-step-join', 'aria-hidden': 'true' }, block.dataset.join || '+'));
      });
    });
  }

  // a label above a heading or link line; a promotional one followed by copy heads an offer box,
  // up to the next heading, button or icon line
  const ends = 'h2, h3, h4, h5, h6, .button-wrapper, p:has(> .icon:first-child)';
  block.querySelectorAll('p').forEach((p) => {
    if (p.classList.contains('columns-step-label')) return;
    const kind = labelKind(p);
    if (!kind) return;
    const next = p.nextElementSibling;
    const link = next?.querySelector('a');
    const aboveLink = link && next.textContent.trim() === link.textContent.trim();
    if (next?.matches('h2, h3, h4, h5, h6') || aboveLink) {
      p.classList.add('label', `label-${kind}`);
    } else if (kind === 'promo' && next && !next.matches(ends)) {
      const box = createElement('div', { class: 'offer-box' });
      p.before(box);
      p.className = 'offer-label';
      let sibling = p;
      while (sibling && (sibling === p || !sibling.matches(ends))) {
        const following = sibling.nextElementSibling;
        box.append(sibling);
        sibling = following;
      }
    }
  });

  if (block.classList.contains('mobile-app')) {
    block.querySelectorAll(':scope > div > div').forEach((col) => {
      const rating = col.querySelector(':scope > p:has(> strong):has(> picture, > img)');
      if (!rating) return;
      const icon = rating.previousElementSibling;
      const description = rating.nextElementSibling;
      const summary = createElement('div', { class: 'columns-app-summary' });
      const body = createElement('div');
      const detail = createElement('span', { class: 'columns-app-rating-detail' });
      const score = rating.querySelector(':scope > strong');
      // a marker authored right after the score belongs beside it, bold or not
      const markers = [];
      let next = score.nextSibling;
      while (next && (next.nodeType === Node.TEXT_NODE ? !next.textContent.trim() : next.matches('sup'))) {
        const following = next.nextSibling;
        if (next.nodeType !== Node.TEXT_NODE) markers.push(next);
        next = following;
      }
      if (markers.length) {
        const value = createElement('span', { class: 'columns-app-rating-score' });
        score.before(value);
        value.append(score, ...markers);
      }
      [...rating.childNodes].filter((node) => !node.matches?.('.columns-app-rating-score') && node !== score)
        .forEach((node) => detail.append(node));
      rating.append(detail);
      rating.classList.add('columns-app-rating');
      rating.before(summary);
      if (icon?.matches('p:has(> :is(picture, img):only-child)') && !icon.textContent.trim()) {
        icon.classList.add('columns-app-icon');
        summary.append(icon);
      }
      body.append(rating);
      if (description?.matches('p') && !description.querySelector('a, strong, picture, img')) {
        body.append(description);
      }
      summary.append(body);
    });
  }

  // logos: DA saves each logo in its own paragraph; gather each run into one so they form a grid
  if (block.classList.contains('logos') || block.classList.contains('mobile-app')) {
    const isLogo = (el) => el?.matches('p') && el.querySelector(
      block.classList.contains('mobile-app') ? 'a > picture, a > img' : 'picture, img',
    ) && !el.textContent.trim();
    const isEmpty = (el) => el?.matches('p') && !el.childElementCount && !el.textContent.trim();
    block.querySelectorAll(':scope > div > div > p').forEach((p) => {
      if (!block.contains(p) || !isLogo(p)) return;
      let next = p.nextElementSibling;
      while (isEmpty(next) || isLogo(next)) {
        const following = next.nextElementSibling;
        p.append(...next.childNodes);
        next.remove();
        next = following;
      }
    });
  }

  // offer: what follows the account name in the first column is its fee, boxed in white
  if (block.classList.contains('offer')) {
    block.querySelectorAll(':scope > div > div:first-child > :is(h2, h3, h4)').forEach((heading) => {
      const lines = [];
      for (let el = heading.nextElementSibling; el; el = el.nextElementSibling) lines.push(el);
      if (!lines.length) return;
      const fee = createElement('div', { class: 'columns-fee' });
      heading.after(fee);
      fee.append(...lines);
    });
  }

  if (block.classList.contains('checklist')) {
    block.querySelectorAll('li > :is(h1, h2, h3, h4, h5, h6)').forEach((heading) => {
      const owner = heading.closest('.block');
      if (owner && owner !== block) return;
      const title = createElement('span', {
        class: ['columns-checklist-title', heading.tagName.toLowerCase()],
        id: heading.getAttribute('id'),
      }, [...heading.childNodes]);
      heading.replaceWith(title);
    });
  }

  // slide-in: the first column enters from the left, the rest from the right, once in view
  if (block.classList.contains('slide-in')) {
    block.classList.add('slide-in-ready');
    new IntersectionObserver(([entry], observer) => {
      if (!entry.isIntersecting) return;
      block.classList.add('in-view');
      observer.disconnect();
    }, { threshold: 0.25 }).observe(block);
  }
}
