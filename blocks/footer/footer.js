import { getMetadata } from '../../scripts/aem.js';
import { loadFragment } from '../fragment/fragment.js';
import { createElement as el } from '../../utils/dom.js';
import { chromeRoot } from '../../utils/locale.js';

const SOCIAL_NAMES = {
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
};

function nameSocialLinks(p) {
  p.querySelectorAll('a:has(> .icon)').forEach((a) => {
    if (a.title || a.textContent.trim()) return;
    const icon = [...a.querySelector('.icon').classList].find((c) => c.startsWith('icon-')).slice(5);
    const name = SOCIAL_NAMES[icon] || icon.charAt(0).toUpperCase() + icon.slice(1);
    a.title = name;
    a.setAttribute('aria-label', name);
  });
}

function buildColumns(fragment) {
  const columns = el('div', { class: 'footer-columns' });
  fragment.querySelectorAll(':scope > .section').forEach((section) => {
    const content = section.querySelector(':scope > div') || section;
    if (!content.querySelector('h2, h3')) return;
    const col = el('div', { class: 'footer-col' });
    col.append(...content.children);
    col.querySelectorAll('li').forEach((li) => {
      const hasText = [...li.childNodes]
        .some((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
      if (hasText) {
        li.classList.add('footer-inline-links');
      }
    });
    columns.append(col);
  });
  return columns.children.length ? columns : null;
}

function buildBar(fragment) {
  const source = el('div');
  fragment.querySelectorAll(':scope > .section > div').forEach((group) => {
    source.append(...group.children);
  });

  const left = el('div', { class: 'footer-bar-left' });
  const right = el('div', { class: 'footer-bar-right' });
  source.querySelectorAll('p').forEach((p) => {
    if (p.querySelector('a[href="#skip-nav"]')) {
      p.className = 'footer-totop';
      p.querySelector('a').addEventListener('click', (e) => {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      right.append(p);
    } else if (p.querySelector('.icon')) {
      p.className = 'footer-social';
      nameSocialLinks(p);
      right.append(p);
    } else if (p.querySelector('a')) {
      p.className = 'footer-legal';
      left.append(p);
    } else {
      p.className = 'footer-copyright';
      p.textContent = p.textContent.replace(/(©\s*\d{4})-\d{4}/, `$1-${new Date().getFullYear()}`);
      left.append(p);
    }
  });

  if (!left.children.length && !right.children.length) return null;
  return el('div', { class: 'footer-bar' }, [left, right]);
}

function band(name, child) {
  const wrap = el('div', { class: name });
  wrap.append(el('div', { class: 'footer-inner' }, child));
  return wrap;
}

// the footer keeps external links opening in a new tab, but without the icon
async function loadFooterFragment(path) {
  const fragment = await loadFragment(path);
  fragment?.querySelectorAll('.icon-external, .icon-pdf').forEach((icon) => icon.remove());
  return fragment;
}

export default async function decorate(block) {
  const sectionMeta = getMetadata('footer');
  if (sectionMeta === 'none') {
    block.closest('footer')?.remove();
    return;
  }
  block.textContent = '';

  // campaign pages keep only the bottom copyright/legal bar, like header: campaign
  if (sectionMeta && sectionMeta !== 'campaign') {
    const fragment = await loadFooterFragment(new URL(sectionMeta, window.location).pathname);
    const columns = fragment && buildColumns(fragment);
    if (columns) block.append(band('footer-columns-band', columns));
  }

  const barPath = getMetadata('grey-footer');
  const barFragment = await loadFooterFragment(barPath
    ? new URL(barPath, window.location).pathname
    : `${chromeRoot()}/footer`);
  const bar = barFragment && buildBar(barFragment);
  if (bar) block.append(band('footer-bar-band', bar));
}
