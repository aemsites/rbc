import { toClassName } from '../../scripts/aem.js';
import { createElement, watchStuck } from '../../utils/dom.js';

let count = 0;
let sectionsWired = false;
let clickedTop = null;

const groups = new Map();

const keysIn = (text) => (text || '').split(',').map((k) => k.trim()).filter(Boolean);

// a strip not yet decorated still counts, read from its rows, so the first decision is already the
// final one rather than flipping as strips further down the page decorate
function sectionItems(block) {
  const links = [...block.querySelectorAll('[data-opens]')];
  if (links.length) {
    return links.map((el) => ({
      el, tab: el.dataset.opens, activatedBy: keysIn(el.dataset.activatedBy),
    }));
  }
  return [...block.children].map((row) => {
    const [label, activatedBy] = [...row.children];
    const link = label?.querySelector('a[href^="#"]');
    if (!link) return null;
    const tab = decodeURIComponent(link.hash.slice(1));
    const keys = keysIn(activatedBy?.textContent).filter((k) => k !== 'scroll');
    return { el: null, tab, activatedBy: keys.length ? keys : [tab] };
  }).filter(Boolean);
}

// the tab a key selects within one strip; null when the key belongs to another strip
function resolve(items, key) {
  if (!key) return 'default';
  if (items.some((i) => i.tab === key)) return key;
  return items.find((i) => i.activatedBy.includes(key))?.tab ?? null;
}

// strips sharing keys (a nested strip and its parent) act as one; others keep their own selection
function linkedGroups() {
  const strips = [...document.querySelectorAll('.tabs.sections')];
  strips.forEach((block) => { if (!groups.has(block)) groups.set(block, { block }); });
  const sets = strips.map((block) => {
    const items = sectionItems(block);
    const keys = items.flatMap((i) => [i.tab, ...i.activatedBy]).filter((k) => k !== 'default');
    return { blocks: [block], items, keys: new Set(keys) };
  });
  for (let i = 0; i < sets.length; i += 1) {
    for (let j = sets.length - 1; j > i; j -= 1) {
      if ([...sets[j].keys].some((k) => sets[i].keys.has(k))) {
        const [merged] = sets.splice(j, 1);
        sets[i].blocks.push(...merged.blocks);
        sets[i].items.push(...merged.items);
        merged.keys.forEach((k) => sets[i].keys.add(k));
        j = sets.length;
      }
    }
  }
  return sets;
}

// each set of strips governs only the sections tagged with its keys, so several can share a page
function updateSections() {
  const key = decodeURIComponent(window.location.hash.slice(1)) || document.body.dataset.preselect;
  const sets = linkedGroups();
  sets.forEach((set) => {
    const previous = set.blocks.map((b) => groups.get(b).current).find(Boolean);
    set.current = resolve(set.items, key) ?? previous ?? 'default';
    set.blocks.forEach((b) => { groups.get(b).current = set.current; });
  });
  const revealed = [];
  document.querySelectorAll('[data-tab]').forEach((section) => {
    const allowed = section.dataset.tab.split(',').map((t) => t.trim()).filter(Boolean);
    const owner = sets.find((g) => allowed.some((t) => g.keys.has(t)));
    const hidden = !allowed.includes(owner ? owner.current : 'default');
    if (!hidden && section.classList.contains('tab-hidden')) revealed.push(section);
    section.classList.toggle('tab-hidden', hidden);
  });
  // a tab keyed `scroll` brings content it reveals above the strip into view
  if (clickedTop !== null) {
    revealed.find((s) => s.getBoundingClientRect().bottom <= clickedTop)?.scrollIntoView({ behavior: 'smooth' });
    clickedTop = null;
  }
  sets.forEach(({ items, current }) => items.forEach(({ el, tab: own, activatedBy }) => {
    el?.setAttribute('aria-selected', String(own === current || activatedBy.includes(current)));
  }));
  document.querySelectorAll('.tabs.sections.nested').forEach((nested) => {
    nested.hidden = !nested.querySelector('[aria-selected="true"]');
  });
}

// sticky: once the strip scrolls past the top it is fixed there; the wrapper keeps its height
function stickStrip(block) {
  const wrapper = block.parentElement;
  watchStuck(wrapper, (above) => {
    const stuck = above && block.offsetParent !== null;
    wrapper.style.minHeight = stuck ? `${block.offsetHeight}px` : '';
    block.classList.toggle('tabs-stuck', stuck);
  });
}

function decorateSectionTabs(block, tablist) {
  [...block.children].forEach((row) => {
    const [label, activatedBy] = [...row.children];
    const link = label.querySelector('a[href^="#"]');
    if (!link) return;
    link.className = 'tabs-tab';
    link.setAttribute('role', 'tab');
    link.dataset.opens = decodeURIComponent(link.hash.slice(1));
    const keys = (activatedBy?.textContent || '').split(',').map((k) => k.trim()).filter(Boolean);
    if (keys.includes('scroll')) link.dataset.scroll = '';
    link.dataset.activatedBy = keys.filter((k) => k !== 'scroll').join(',') || link.dataset.opens;
    const icon = label.querySelector('.icon');
    if (icon) link.prepend(icon, ' ');
    // tiles: pictures in the label cell are the tile's thumbnails, above its text
    const art = [...label.querySelectorAll('img')].map((img) => img.closest('picture') || img);
    if (art.length) {
      const text = createElement('span', {}, [...link.childNodes]);
      link.replaceChildren(createElement('span', { class: 'tabs-tab-art' }, art), text);
    }
    link.addEventListener('click', () => { clickedTop = 'scroll' in link.dataset ? link.getBoundingClientRect().top : null; });
    tablist.append(link);
  });
  block.replaceChildren(tablist);
  if (!groups.has(block)) groups.set(block, { block });
  document.documentElement.classList.add('tab-js');
  if (block.classList.contains('sticky')) stickStrip(block);
  if (!sectionsWired) {
    sectionsWired = true;
    window.addEventListener('hashchange', updateSections);
    document.addEventListener('pzn:preselect', updateSections);
  }
  updateSections();
}

function decoratePanelTabs(block, tablist) {
  count += 1;
  const numbered = block.classList.contains('numbered');
  const tabs = [...block.children].map((child) => child.firstElementChild);
  tabs.forEach((tab, i) => {
    const id = `${count}-${toClassName(tab.textContent)}`;
    const tabpanel = block.children[i];
    tabpanel.className = 'tabs-panel';
    tabpanel.id = `tabpanel-${id}`;
    const heading = tabpanel.querySelector('h2, h3, h4, h5, h6');
    if (heading && numbered) {
      const number = document.createElement('span');
      number.className = 'tabs-number';
      number.textContent = i + 1;
      heading.prepend(number, ' ');
    }
    const image = tabpanel.children[1]?.lastElementChild;
    if (image?.matches('p:has(> picture:only-child, > img:only-child)')) image.className = 'tabs-panel-image';
    if (block.classList.contains('vertical')) {
      tabpanel.querySelectorAll(':scope > div > blockquote').forEach((quote) => {
        quote.classList.add('offer-box');
        if (quote.children.length > 1 && quote.firstElementChild.matches('p')) {
          quote.firstElementChild.classList.add('offer-label');
        }
      });
    }
    tabpanel.setAttribute('aria-hidden', !!i);
    tabpanel.setAttribute('aria-labelledby', `tab-${id}`);
    tabpanel.setAttribute('role', 'tabpanel');

    const button = document.createElement('button');
    button.className = 'tabs-tab';
    button.id = `tab-${id}`;
    button.append(...tab.childNodes);
    button.setAttribute('aria-controls', `tabpanel-${id}`);
    button.setAttribute('aria-selected', !i);
    button.setAttribute('role', 'tab');
    button.setAttribute('type', 'button');
    button.addEventListener('click', () => {
      block.querySelectorAll('[role=tabpanel]').forEach((panel) => panel.setAttribute('aria-hidden', true));
      tablist.querySelectorAll('.tabs-tab').forEach((btn) => btn.setAttribute('aria-selected', false));
      tabpanel.setAttribute('aria-hidden', false);
      button.setAttribute('aria-selected', true);
    });
    tablist.append(button);
    tab.remove();
  });
  block.prepend(tablist);
}

export default function decorate(block) {
  const tablist = document.createElement('div');
  tablist.className = 'tabs-list';
  tablist.setAttribute('role', 'tablist');
  if (block.classList.contains('sections')) decorateSectionTabs(block, tablist);
  else decoratePanelTabs(block, tablist);
}
