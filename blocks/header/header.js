import { getMetadata } from '../../scripts/aem.js';
import { decorateIcons } from '../../scripts/scripts.js';
import { loadFragment } from '../fragment/fragment.js';
import { createElement as el } from '../../utils/dom.js';
import fetchLocalPlaceholders from '../../utils/placeholders.js';
import { chromeRoot } from '../../utils/locale.js';
import wireSuggest from '../../utils/search-suggest.js';
import { hasBreadcrumb, parentCrumbs } from '../../utils/breadcrumbs.js';

const ph = {
  currentLob: 'Personal',
  searchAction: 'https://www.rbcroyalbank.com/search-public/index.html',
  headerSearchLabel: 'Ask your question',
  searchToggle: 'Search RBC',
  closeSearch: 'Close search',
  selectLanguage: 'Select language',
  menu: 'Menu',
  closeMenu: 'Close menu',
  lobLabel: 'Lines of business',
  megaLabel: 'Products and solutions',
  sectionLabel: 'Section',
  languageLabel: 'Language',
  promotions: 'Promotions',
  breadcrumbLabel: 'Breadcrumb',
  youAreIn: 'You are in',
};

const LANGUAGES = [
  { hreflang: 'en-ca', label: 'Canada - EN', lang: 'en-CA' },
  { hreflang: 'fr-ca', label: 'Canada - FR', lang: 'fr-CA' },
  { hreflang: 'zh-hans', label: '简体中文', lang: 'zh-Hans' },
  { hreflang: 'zh-hant', label: '繁體中文', lang: 'zh-Hant' },
  { key: 'alternate-zh', label: '简体中文', lang: 'zh-Hans' },
  { key: 'alternate-us', label: 'U.S. - EN', lang: 'en-US' },
];

async function loadNavFragment(path) {
  const fragment = await loadFragment(path);
  // Navigation keeps external links opening in a new tab, but without the icon.
  fragment?.querySelectorAll('.icon-external, .icon-pdf').forEach((icon) => icon.remove());
  return fragment;
}

function closeAll(root) {
  root.querySelectorAll('[aria-expanded="true"]').forEach((btn) => {
    btn.setAttribute('aria-expanded', 'false');
  });
}

function wireDropdowns(root) {
  root.querySelectorAll('.nav-dd > button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') === 'true';
      closeAll(root);
      btn.setAttribute('aria-expanded', open ? 'false' : 'true');
    });
  });

  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const open = root.querySelector('[aria-expanded="true"]');
    if (!open) return;
    closeAll(root);
    open.focus();
  });

  document.addEventListener('click', (e) => {
    if (!root.contains(e.target)) closeAll(root);
  });
}

function dropdown(label, panel) {
  const li = el('li', { class: 'nav-dd nav-item' });
  const btn = el('button', { class: 'nav-action', 'aria-expanded': 'false' }, label);
  panel.classList.add('nav-dd-panel');
  li.append(btn, panel);
  return li;
}

function buildLanguage() {
  const pageLang = document.documentElement.lang;
  const links = new Map([...document.head.querySelectorAll('link[rel="alternate"][hreflang]')]
    .map((link) => [link.getAttribute('hreflang').toLowerCase(), link.getAttribute('href')]));
  const alternates = LANGUAGES
    .map((l) => ({ ...l, href: l.key ? getMetadata(l.key) : links.get(l.hreflang) }))
    .filter((l) => l.href && l.lang !== pageLang);
  if (!alternates.length) return null;

  const ul = el('ul', { class: 'nav-language-list' });
  const currentLabel = LANGUAGES.find((l) => l.lang === pageLang);
  if (currentLabel) {
    const current = el('li', { class: 'nav-language-current' });
    current.append(el('span', null, currentLabel.label));
    current.setAttribute('aria-current', 'true');
    ul.append(current);
  }

  alternates.forEach(({
    href, label, lang, key,
  }) => {
    let destination = href;
    // Keep translations on the current host; leave SEO links and custom fallbacks intact.
    if (!key && /^https:\/\/www\.rbcroyalbank\.com(?:\/|$)/i.test(href)) {
      const url = new URL(href);
      destination = `${url.pathname}${url.search}${url.hash}`;
    }
    const a = el('a', { href: destination, hreflang: lang, lang }, label);
    const li = el('li');
    li.append(a);
    ul.append(li);
  });

  const wrapper = el('div', { class: 'nav-language' });
  const toggle = el('button', {
    class: 'nav-language-toggle',
    type: 'button',
    'aria-label': ph.selectLanguage,
    'aria-expanded': 'false',
  }, (document.documentElement.lang || 'en').slice(0, 2).toUpperCase());
  toggle.addEventListener('click', () => {
    toggle.setAttribute('aria-expanded', toggle.getAttribute('aria-expanded') === 'true' ? 'false' : 'true');
  });
  wrapper.append(toggle, ul);
  return wrapper;
}

function buildSearch() {
  const form = el('form', { class: 'nav-search-form' });
  form.method = 'get';
  form.action = ph.searchAction;

  const type = el('input', { type: 'hidden', name: 'type', value: '0' });

  const label = el('label', { class: 'nav-search-label' }, ph.headerSearchLabel);
  label.htmlFor = 'nav-search-input';

  const input = el('input', {
    type: 'search',
    id: 'nav-search-input',
    name: 'question',
    placeholder: ph.headerSearchLabel,
    autocomplete: 'off',
  });

  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', 'nav-search-suggest');

  const suggest = el('ul', { class: 'nav-search-suggest', role: 'listbox', id: 'nav-search-suggest' });
  suggest.hidden = true;

  const searchBrand = el('span', { class: 'nav-search-brand' });
  const field = el('div', { class: 'nav-search-field' }, [input, suggest]);
  const close = el('button', {
    class: 'nav-search-close',
    type: 'button',
    'aria-label': ph.closeSearch,
  });
  form.append(type, label, searchBrand, field, close);

  const closeSuggest = wireSuggest(input, suggest, 'nav-search');

  const wrapper = el('div', { class: 'nav-search' });
  const toggle = el('button', {
    class: 'nav-search-toggle',
    type: 'button',
    'aria-label': ph.searchToggle,
    'aria-expanded': 'false',
  });
  const setOpen = (open) => {
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      input.focus();
    } else {
      closeSuggest();
      input.value = '';
      toggle.focus();
    }
  };
  const scrim = el('div', { class: 'nav-search-scrim' });
  scrim.addEventListener('click', () => setOpen(false));
  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
  close.addEventListener('click', () => setOpen(false));
  form.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setOpen(false);
  });
  wrapper.append(toggle, form, scrim);
  return wrapper;
}

function megaItem(li) {
  const a = li.querySelector('a');
  if (!a) return;
  const icon = li.querySelector('span.icon');
  const pill = li.querySelector('strong');

  const rest = li.cloneNode(true);
  rest.querySelectorAll('a, strong, span.icon').forEach((n) => n.remove());
  const desc = rest.textContent.replace(/\s+/g, ' ').trim();

  const text = el('span', { class: 'nav-dd-text' });
  if (pill) {
    pill.className = 'nav-dd-pill';
    text.append(pill);
  }
  const title = el('span', { class: 'nav-dd-title' });
  title.append(...a.childNodes);
  text.append(title);
  if (desc) text.append(el('span', { class: 'nav-dd-desc' }, desc));

  a.classList.add('nav-action');
  a.replaceChildren(...(icon ? [icon, text] : [text]));
  li.replaceChildren(a);
}

function megaList(list) {
  list.classList.add('nav-dd-links');
  [...list.children].forEach(megaItem);
  return list;
}

function sectionPanel(section, heading) {
  const panel = el('div');
  const cols = el('div', { class: 'nav-dd-cols' });
  let col = null;
  let rows = 0;
  let callout = null;

  [...section.querySelectorAll(':scope > div')].forEach((wrapper) => {
    [...wrapper.children].forEach((child) => {
      if (child === heading) return;
      if (child.tagName === 'H3') {
        col = el('div', { class: 'nav-dd-col' });
        col.append(child);
        cols.append(col);
        return;
      }
      // an h4 stacks another titled group in the column the last h3 started
      if (child.tagName === 'H4' && col) {
        const title = el('h3');
        title.append(...child.childNodes);
        col.classList.add('nav-dd-col-stacked');
        col.append(title);
        return;
      }
      if (child.tagName === 'P') {
        if (!callout) callout = el('div', { class: 'nav-dd-callout' });
        callout.append(child);
        return;
      }
      if (child.tagName !== 'UL') return;
      if (!cols.children.length && !col) {
        megaList(child).classList.add('nav-dd-featured');
        panel.append(child);
        return;
      }
      if (!col || col.lastElementChild.tagName === 'UL') {
        col = el('div', { class: 'nav-dd-col' });
        col.append(el('h3'));
        cols.append(col);
      }
      col.append(megaList(child));
      rows = Math.max(rows, child.children.length);
    });
  });

  if (cols.children.length) {
    cols.style.setProperty('--cols', cols.children.length);
    cols.style.setProperty('--rows', rows + 1);
    panel.append(cols);
  }
  if (callout) panel.append(callout);
  return panel;
}

function buildSectionNav(fragment) {
  const ul = el('ul', { class: 'nav-section-list nav-list' });

  fragment.querySelectorAll(':scope > .section:not(.mobile)').forEach((section) => {
    const heading = section.querySelector('h2');
    if (!heading) {
      const link = section.querySelector('a');
      if (!link) return;
      const li = el('li', { class: 'nav-section-overview nav-item' });
      link.classList.add('nav-action');
      li.append(link);
      ul.append(li);
      return;
    }
    ul.append(dropdown(heading.textContent, sectionPanel(section, heading)));
  });

  if (!ul.children.length) return null;
  const nav = el('nav', { class: 'nav-section' });
  nav.setAttribute('aria-label', ph.sectionLabel);
  nav.append(ul);
  return nav;
}

/**
 * Wire a vertical tab list: click or arrow keys select a tab and show its panel.
 * @param {Element} list the role="tablist" element
 * @param {Element} panels the element holding the tab panels
 */
function wireTabs(list, panels) {
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  const select = (tab, focus) => {
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      panels.querySelector(`[id="${t.getAttribute('aria-controls')}"]`).hidden = !on;
    });
    if (focus) tab.focus();
  };
  list.addEventListener('click', (e) => {
    const tab = e.target.closest('[role="tab"]');
    if (tab) select(tab);
  });
  list.addEventListener('keydown', (e) => {
    const at = tabs.indexOf(document.activeElement);
    if (at < 0) return;
    const next = {
      ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: tabs.length - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    select(tabs[(next + tabs.length) % tabs.length], true);
  });
}

/**
 * Build the "more" menu from its nav document: the h2 names the control, each h3 is a tab
 * (bold text in it is a badge), and the h4 + list pairs under an h3 are that tab's columns.
 * @param {Element} fragment the loaded nav document
 * @param {string} id prefix for the tab and panel ids
 * @returns {{item: Element, mobile: Element[]}|null} the desktop item and mobile list items
 */
function buildMoreMenu(fragment, id) {
  const label = fragment.querySelector('h2')?.textContent.trim();
  const groups = [];
  fragment.querySelectorAll('h3, h4, ul').forEach((node) => {
    if (node.closest('li')) return;
    if (node.tagName === 'H3') {
      const badge = node.querySelector('strong');
      badge?.remove();
      const title = node.textContent.trim();
      groups.push({ title, badge: badge?.textContent.trim(), columns: [] });
    } else if (node.tagName === 'H4') {
      groups.at(-1)?.columns.push({ heading: node.textContent.trim(), list: null });
    } else {
      const column = groups.at(-1)?.columns.at(-1);
      if (column && !column.list) column.list = node;
    }
  });
  const tabbed = groups.filter((g) => g.title && g.columns.some((c) => c.list));
  if (!label || !tabbed.length) return null;

  const tablist = el('div', { class: 'nav-more-tabs', role: 'tablist', 'aria-orientation': 'vertical' });
  const panels = el('div', { class: 'nav-more-panels' });
  const mobile = tabbed.map((group, i) => {
    const tab = el('button', {
      class: 'nav-more-tab',
      type: 'button',
      role: 'tab',
      id: `${id}-tab-${i}`,
      'aria-controls': `${id}-panel-${i}`,
    }, group.title);
    if (group.badge) tab.append(' ', el('span', { class: 'nav-dd-pill' }, group.badge));
    tablist.append(tab);

    const columns = group.columns.filter((c) => c.list);
    const cols = el('div', { class: 'nav-dd-cols' });
    cols.style.setProperty('--cols', columns.length);
    cols.style.setProperty('--rows', Math.max(...columns.map((c) => c.list.children.length)) + 1);
    const branches = columns.map(({ heading, list }) => {
      const copy = list.cloneNode(true);
      cols.append(el('div', { class: 'nav-dd-col' }, [el('h3', null, heading), megaList(list)]));
      return el('li', null, [el('p', null, heading), copy]);
    });
    panels.append(el('div', {
      class: 'nav-more-panel',
      role: 'tabpanel',
      id: `${id}-panel-${i}`,
      'aria-labelledby': tab.id,
    }, cols));
    return el('li', null, [el('p', null, group.title), el('ul', null, branches)]);
  });

  const item = dropdown('', el('div', null, [tablist, panels]));
  item.classList.add('nav-more');
  const toggle = item.querySelector(':scope > button');
  toggle.classList.add('nav-more-toggle');
  toggle.setAttribute('aria-label', label);
  wireTabs(tablist, panels);
  tablist.querySelector('[role="tab"]').click();
  return { item, mobile };
}

function buildNestedNav(source, name, label) {
  const list = source?.querySelector('ul');
  if (!list) return null;
  const ul = el('ul', { class: `nav-${name}-list nav-list` });

  [...list.children].forEach((li) => {
    const sub = li.querySelector(':scope > ul');
    if (!sub) {
      const link = li.querySelector('a');
      if (!link) return;
      link.classList.add('nav-action');
      li.replaceChildren(link);
      li.className = `nav-${name}-link nav-item`;
      ul.append(li);
      return;
    }
    const trigger = li.querySelector(':scope > p, :scope > a');
    const item = dropdown(trigger ? trigger.textContent : '', megaList(sub));
    item.querySelector('.nav-dd-panel').classList.add(`nav-${name}-panel`);
    ul.append(item);
  });

  if (!ul.children.length) return null;
  const nav = el('nav', { class: `nav-${name}` });
  nav.setAttribute('aria-label', label);
  nav.append(ul);
  return nav;
}

function drawerTabs(contact, language) {
  if (!contact && !language) return null;
  const tabs = el('div', { class: 'nav-tabs' });
  const strip = el('div', { class: 'nav-tabs-strip', role: 'tablist' });
  const panels = el('div', { class: 'nav-tabs-panels' });

  const add = (id, label, content) => {
    if (!content) return;
    const selected = !strip.children.length;
    const tab = el('button', {
      class: 'nav-tab',
      type: 'button',
      role: 'tab',
      id: `nav-tab-${id}`,
      'aria-controls': `nav-panel-${id}`,
      'aria-selected': String(selected),
    }, label);
    const panel = el('div', {
      class: 'nav-tab-panel',
      role: 'tabpanel',
      id: `nav-panel-${id}`,
      'aria-labelledby': `nav-tab-${id}`,
    });
    panel.hidden = !selected;
    panel.append(content);
    strip.append(tab);
    panels.append(panel);
  };

  const heading = contact?.querySelector('h1, h2, h3, h4, h5, h6');
  const contactLabel = heading?.textContent.trim();
  heading?.remove();
  add('contact', contactLabel, contact);
  add('language', ph.languageLabel, language);

  strip.addEventListener('click', (e) => {
    const tab = e.target.closest('.nav-tab');
    if (!tab) return;
    [...strip.children].forEach((t) => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      panels.querySelector(`#${t.getAttribute('aria-controls')}`).hidden = !on;
    });
  });

  tabs.append(strip, panels);
  return tabs;
}

function mobileList(list) {
  const ul = el('ul', { class: 'nav-mobile-list' });
  const currentPath = window.location.pathname.replace(/\/$/, '');
  [...list.children].forEach((li) => {
    const sub = li.querySelector(':scope > ul');
    if (!sub) {
      const link = li.querySelector('a');
      if (link) {
        const href = link.getAttribute('href');
        if (href && !href.startsWith('#')) {
          if (link.origin === window.location.origin
            && !link.hash
            && link.pathname.replace(/\/$/, '') === currentPath) {
            link.setAttribute('aria-current', 'page');
          }
        }
        ul.append(el('li', { class: 'nav-mobile-link' }, link));
      }
      return;
    }
    const trigger = li.querySelector(':scope > p, :scope > a');
    const own = [...li.childNodes]
      .filter((node) => node.nodeType === 3)
      .map((node) => node.textContent);
    const label = (trigger ? trigger.textContent : own.join(' ')).trim();
    const item = el('li', { class: 'nav-mobile-branch' });
    const btn = el('button', { type: 'button', 'aria-expanded': 'false' }, label);
    item.append(btn, el('div', { class: 'nav-mobile-panel' }, mobileList(sub)));
    ul.append(item);
  });
  return ul;
}

function wireAccordion(nav) {
  nav.querySelectorAll('button[aria-expanded]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') === 'true';
      [...btn.closest('ul').children].forEach((li) => {
        li.querySelector(':scope > button[aria-expanded]')?.setAttribute('aria-expanded', 'false');
      });
      btn.setAttribute('aria-expanded', open ? 'false' : 'true');
    });
  });
}

function buildMobileNav(source, label, extras = []) {
  const list = source?.querySelector('ul') || (extras.length ? el('ul') : null);
  if (!list) return null;
  list.append(...extras);
  const ul = mobileList(list);
  if (!ul.children.length) return null;
  const nav = el('nav', { class: 'nav-mobile' });
  nav.setAttribute('aria-label', label);
  nav.append(ul);
  let panel = nav.querySelector('[aria-current="page"]')?.closest('.nav-mobile-panel');
  while (panel) {
    panel.previousElementSibling.setAttribute('aria-expanded', 'true');
    panel = panel.parentElement.closest('.nav-mobile-panel');
  }
  wireAccordion(nav);
  return nav;
}

function wireDrawer(nav, drawer, hamburger, mega, main, tabs) {
  const narrow = window.matchMedia('(width < 769px)');
  const tools = main.querySelector('.tools');

  const top = el('div', { class: 'nav-drawer-top' });
  const close = el('button', {
    class: 'nav-drawer-close',
    type: 'button',
    'aria-label': ph.closeMenu,
  });
  top.append(close);
  drawer.prepend(top);

  drawer.setAttribute('role', 'dialog');
  drawer.setAttribute('aria-modal', 'true');
  drawer.setAttribute('aria-label', ph.menu);

  const search = main.querySelector('.nav-search');
  const languageList = nav.querySelector('.nav-language-list');
  const languagePanel = tabs?.querySelector('#nav-panel-language');
  const languageDetails = nav.querySelector('.nav-language');
  const place = () => {
    if (languageList && languagePanel) {
      if (narrow.matches) languagePanel.append(languageList);
      else languageDetails.append(languageList);
    }
    if (mega) {
      if (narrow.matches) drawer.append(mega);
      else main.insertBefore(mega, tools);
    }
    if (search) {
      if (narrow.matches) top.append(search);
      else tools.prepend(search);
    }
  };
  narrow.addEventListener('change', place);
  place();

  const scrim = el('div', { class: 'nav-scrim' });
  scrim.hidden = true;
  nav.append(scrim);

  const setOpen = (open) => {
    hamburger.setAttribute('aria-expanded', open ? 'true' : 'false');
    nav.classList.toggle('nav-open', open);
    scrim.hidden = !open;
    document.body.classList.toggle('nav-drawer-open', open);
    (open ? close : hamburger).focus();
  };

  hamburger.addEventListener('click', () => setOpen(!nav.classList.contains('nav-open')));
  close.addEventListener('click', () => setOpen(false));
  scrim.addEventListener('click', () => setOpen(false));
  nav.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('nav-open')) setOpen(false);
  });

  // the drawer covers the page, so keep Tab inside it while it is open
  const FOCUSABLE = 'a[href], button:not(:disabled), input, summary, [tabindex]:not([tabindex="-1"])';
  drawer.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || !nav.classList.contains('nav-open')) return;
    const items = [...drawer.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  narrow.addEventListener('change', () => {
    if (!narrow.matches) setOpen(false);
  });
}

async function buildBreadcrumbs(parents, root) {
  if (!parents) return null;

  const here = window.location.pathname.replace(/\/$/, '');
  const leaf = getMetadata('breadcrumb-title')
    || document.querySelector('main h1')?.textContent.trim()
    || document.title;

  // an authored trail names its own root
  const trail = [...(getMetadata('breadcrumb') || !root ? [] : [root]), ...await parents]
    .filter(({ url }) => new URL(url, window.location).pathname.replace(/\/$/, '') !== here);
  trail.push({ label: leaf, url: window.location.href });

  const list = el('ol', { class: 'nav-breadcrumb-list' });
  if (trail.length > 3) {
    list.append(el('li', {
      class: 'nav-breadcrumb-collapsed',
      'aria-hidden': 'true',
    }, '…'));
  }
  trail.forEach(({ label, url }, i) => {
    const last = i === trail.length - 1;
    list.append(last
      ? el('li', { 'aria-current': 'page' }, label)
      : el('li', {}, el('a', { href: url }, label)));
  });

  const crumbs = el('nav', { class: 'nav-breadcrumb', 'aria-label': ph.breadcrumbLabel }, list);

  const showEdges = () => {
    const scrollable = list.scrollWidth - list.clientWidth;
    crumbs.classList.toggle('nav-breadcrumb-more-start', list.scrollLeft > 1);
    crumbs.classList.toggle('nav-breadcrumb-more-end', list.scrollLeft < scrollable - 1);
  };
  list.addEventListener('scroll', showEdges, { passive: true });
  window.addEventListener('resize', showEdges);
  requestAnimationFrame(showEdges);

  return crumbs;
}

export default async function decorate(block) {
  if (getMetadata('header') === 'none') {
    block.closest('header')?.remove();
    return;
  }

  const sectionPath = getMetadata('section-nav');

  const placeholders = fetchLocalPlaceholders();
  const parents = hasBreadcrumb() ? parentCrumbs() : null;

  const navMeta = getMetadata('nav');
  const fragment = await loadNavFragment(navMeta
    ? new URL(navMeta, window.location).pathname : `${chromeRoot()}/nav`);
  if (!fragment) return;

  // a blank translation keeps the English default rather than blanking the label
  const translated = Object.entries(await placeholders).filter(([, text]) => text);
  Object.assign(ph, Object.fromEntries(translated));

  const pick = (name) => fragment.querySelector(`.${name}`);
  const campaign = getMetadata('header') === 'campaign';
  const lobLink = [...(pick('lob')?.querySelectorAll('a') || [])]
    .find((a) => a.textContent.trim() === ph.currentLob);
  const root = lobLink && { label: lobLink.textContent.trim(), url: lobLink.getAttribute('href') };

  const nav = el('nav');
  nav.id = 'nav';

  const brand = pick('brand');
  const language = buildLanguage();

  if (campaign) {
    const main = el('div', { class: 'nav-main' });
    if (brand) main.append(brand);
    if (language) main.append(language);
    nav.append(main);
    nav.classList.add('nav-campaign');
    block.replaceChildren(...[nav, await buildBreadcrumbs(parents, root)].filter(Boolean));
    return;
  }

  const utilityBand = el('div', { class: 'nav-utility-band' });
  const lob = buildNestedNav(pick('lob'), 'lob', ph.lobLabel);
  if (lob) {
    const currentLob = [...lob.querySelectorAll('a')]
      .find((a) => a.textContent.trim() === ph.currentLob);
    currentLob?.setAttribute('aria-current', 'page');
    const toggle = el('button', {
      class: 'nav-lob-toggle',
      type: 'button',
      'aria-expanded': 'false',
    });
    toggle.append(el('span', { class: 'nav-lob-toggle-prefix' }, ph.youAreIn), el('span', { class: 'current-lob' }, ph.currentLob));
    toggle.addEventListener('click', () => {
      toggle.setAttribute('aria-expanded', toggle.getAttribute('aria-expanded') === 'true' ? 'false' : 'true');
    });
    lob.prepend(toggle);
    if (currentLob) {
      lob.append(el('a', {
        class: 'nav-mobile-root',
        href: currentLob.getAttribute('href'),
      }, currentLob.textContent));
    }
    utilityBand.append(lob);
  }
  const utility = pick('utility');
  utility?.querySelectorAll('ul').forEach((list) => list.classList.add('nav-list'));
  utility?.querySelectorAll('li').forEach((item) => item.classList.add('nav-item'));
  utility?.querySelectorAll('a').forEach((link) => link.classList.add('nav-action'));
  if (utility) utilityBand.append(utility);
  // Live order: AdChoices, Promotions, language, Contact Us.
  const utilityItems = utility?.querySelectorAll('ul > li') || [];
  const contactItem = utilityItems.length > 1 ? utilityItems[utilityItems.length - 1] : null;
  contactItem?.querySelector('a')?.classList.add('nav-utility-contact');
  if (language && contactItem) {
    contactItem.before(el('li', { class: 'nav-item nav-item-language' }, language));
  } else if (language) {
    utilityBand.append(language);
  }

  const main = el('div', { class: 'nav-main' });
  if (brand) main.append(brand);
  // a page with a more-nav menu also gets the main menu's plain links (Advice) in its section nav
  const morePath = getMetadata('more-nav');
  const mainLinks = morePath ? [...(pick('mega')?.querySelector('ul')?.children || [])]
    .filter((li) => !li.querySelector('ul'))
    .map((li) => li.querySelector('a')?.cloneNode(true))
    .filter(Boolean) : [];
  // header: no-main-menu leaves Product / Solution / Advice to a page whose section nav covers them
  const mega = getMetadata('header') === 'no-main-menu' ? null : buildNestedNav(pick('mega'), 'mega', ph.megaLabel);
  if (mega) main.append(mega);

  const tools = pick('tools') || el('div', { class: 'tools' });
  tools.prepend(buildSearch());
  const shield = brand?.querySelector('.icon');
  if (shield) tools.querySelector('.nav-search-brand')?.append(shield.cloneNode(true));
  // a cloned span carries no inlined svg, so the copy needs decorating in its own right
  decorateIcons(tools);
  main.append(tools);

  const hamburger = el('button', { class: 'nav-hamburger', type: 'button' });
  hamburger.append(el('span', { class: 'nav-hamburger-label' }, ph.menu));
  hamburger.setAttribute('aria-expanded', 'false');
  hamburger.setAttribute('aria-controls', 'nav-drawer');
  main.append(hamburger);

  const promo = [...utilityBand.querySelectorAll('a')]
    .find((a) => a.textContent.trim() === ph.promotions);
  promo?.classList.add('nav-utility-promo');

  const contact = pick('contact');
  const tabs = drawerTabs(contact, language && document.createDocumentFragment());

  const drawer = el('div', { class: 'nav-drawer' });
  drawer.id = 'nav-drawer';
  drawer.append(utilityBand);
  if (tabs) drawer.append(tabs);

  const adChoices = utility?.querySelector('a .icon-adchoices')?.closest('li');
  if (adChoices) {
    const utilityList = adChoices.parentElement;
    const nextItem = adChoices.nextSibling;
    const adLast = el('div', { class: 'utility nav-utility-last' }, el('ul', { class: 'nav-list' }));
    const narrow = window.matchMedia('(width < 769px)');
    const placeAdChoices = () => {
      if (narrow.matches) {
        adLast.firstElementChild.append(adChoices);
        drawer.append(adLast);
      } else {
        utilityList.insertBefore(adChoices, nextItem);
        adLast.remove();
      }
    };
    narrow.addEventListener('change', placeAdChoices);
    placeAdChoices();
  }
  nav.append(main, drawer);

  if (sectionPath) {
    const [sectionFragment, moreFragment] = await Promise.all([
      loadNavFragment(new URL(sectionPath, window.location).pathname),
      morePath && loadNavFragment(new URL(morePath, window.location).pathname),
    ]);
    const sectionNav = sectionFragment && buildSectionNav(sectionFragment);
    const more = moreFragment && buildMoreMenu(moreFragment, 'nav-more');
    const sectionList = sectionNav?.querySelector('.nav-section-list');
    mainLinks.forEach((a) => {
      a.classList.add('nav-action');
      sectionList?.append(el('li', { class: 'nav-section-link nav-item' }, a.cloneNode(true)));
    });
    if (more) sectionList?.append(more.item);
    if (sectionNav) drawer.append(sectionNav);
    const extras = [...mainLinks.map((a) => el('li', null, a)), ...(more?.mobile || [])];
    const mobileNav = buildMobileNav(sectionFragment?.querySelector('.mobile'), ph.megaLabel, extras);
    if (mobileNav) drawer.append(mobileNav);
  }

  wireDrawer(nav, drawer, hamburger, mega, main, tabs);
  wireDropdowns(nav);
  block.replaceChildren(...[nav, await buildBreadcrumbs(parents, root)].filter(Boolean));
}
