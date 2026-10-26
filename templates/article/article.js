import { getMetadata, toClassName } from '../../scripts/aem.js';
import { createElement } from '../../utils/dom.js';
import fetchLocalPlaceholders, { SHEETS } from '../../utils/placeholders.js';
import { fetchTaxonomy, resolveTopic } from '../../utils/taxonomy.js';

const TOPIC_BASE = 'https://www.rbcroyalbank.com/en-ca/my-money-matters/topic/';
// calibrated against the stated read times on the source articles
const WORDS_PER_MINUTE = 185;
const DESKTOP = window.matchMedia('(width >= 900px)');
const OFF = ['off', 'false', 'no', 'none'];

const list = (value) => value.split(',').map((v) => v.trim()).filter(Boolean);

// French labels for when the placeholders sheet has none; the sheet always wins
const FRENCH = {
  published: 'Publié le',
  minRead: 'min de lecture',
  by: 'Par',
  shareThisArticle: 'Partager cet article',
  topics: 'Sujets :',
  onThisPage: 'Sur cette page',
  shareOn: 'Partager sur',
  opensInNewWindow: 's’ouvre dans une nouvelle fenêtre',
  shareEmailBody: 'Cet article de RBC pourrait vous intéresser :',
  email: 'Courriel',
  copyUrl: 'Copier l’URL',
  copied: 'Copié',
  linkCopied: 'Lien copié dans le presse-papiers',
};

// Chinese labels; {date}, {minutes} and {author} place the value inside the label, as the
// source's "阅读时长 9 分钟" needs
const SIMPLIFIED_CHINESE = {
  published: '发布于 {date}',
  minRead: '阅读时长 {minutes} 分钟',
  by: '作者：{author}',
  shareThisArticle: '分享本文',
  topics: '主题：',
  onThisPage: '本页内容',
  shareOn: '分享至',
  opensInNewWindow: '在新窗口中打开',
  shareEmailBody: '您可能会对这篇 RBC 文章感兴趣：',
  email: '电子邮件',
  copyUrl: '复制网址',
  copied: '已复制',
  linkCopied: '链接已复制到剪贴板',
};

const TRADITIONAL_CHINESE = {
  published: '發佈日期：{date}',
  minRead: '閱讀全文需時 {minutes} 分鐘',
  by: '作者：{author}',
  shareThisArticle: '分享本文',
  topics: '主題：',
  onThisPage: '本頁內容',
  shareOn: '分享至',
  opensInNewWindow: '在新視窗中開啟',
  shareEmailBody: '您可能會對這篇 RBC 文章感興趣：',
  email: '電子郵件',
  copyUrl: '複製網址',
  copied: '已複製',
  linkCopied: '連結已複製到剪貼簿',
};

const LABEL_DEFAULTS = { fr: FRENCH, 'zh-hans': SIMPLIFIED_CHINESE, 'zh-hant': TRADITIONAL_CHINESE };
const labelDefaults = () => {
  const lang = (document.documentElement.lang || '').toLowerCase();
  const key = Object.keys(LABEL_DEFAULTS).find((k) => lang.startsWith(k));
  return key ? LABEL_DEFAULTS[key] : {};
};

// puts the value in the label's {slot}, or after the label when it has none
const fill = (label, slot, value) => (label.includes(`{${slot}}`)
  ? label.replace(`{${slot}}`, value)
  : `${label} ${value}`);

// topics are tagger keys resolved against the taxonomy sheet. Unknown values keep the old
// derived link on English pages, where the label slug matches the topic page
function topicLink(taxonomy, value, cls) {
  const { label, url } = resolveTopic(taxonomy, value);
  const href = url || (SHEETS[getMetadata('lang')] ? null : `${TOPIC_BASE}${toClassName(label)}/`);
  return href ? createElement('a', { class: cls, href }, label) : createElement('span', { class: cls }, label);
}

function formatDate(value) {
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00` : value;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return value;
  const lang = document.documentElement.lang || 'en-CA';
  return new Intl.DateTimeFormat(lang, { dateStyle: 'long' }).format(date);
}

function readTime(sections) {
  const authored = parseInt(getMetadata('read-time'), 10);
  if (authored > 0) return authored;
  const words = sections.reduce((n, s) => n + s.textContent.split(/\s+/).filter(Boolean).length, 0);
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

function buildDateLine(sections, ph) {
  const parts = [];
  const date = getMetadata('publication-date');
  if (date) parts.push(fill(ph.published || 'Published', 'date', formatDate(date)));
  const minutes = readTime(sections);
  const minRead = ph.minRead || 'Min Read';
  parts.push(minRead.includes('{minutes}') ? minRead.replace('{minutes}', minutes) : `${minutes} ${minRead}`);
  return createElement('p', { class: 'article-date' }, parts.join(' • '));
}

function pageUrl() {
  const canonical = document.querySelector('link[rel="canonical"]')?.href;
  const url = new URL(canonical || window.location.href);
  url.hash = '';
  url.search = '';
  return url.href;
}

function buildShare(ph) {
  const url = pageUrl();
  const title = document.querySelector('main h1')?.textContent.trim() || document.title;
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  const newWindow = ph.opensInNewWindow || 'opens in a new window';
  const links = [
    ['x', 'X', `https://x.com/intent/tweet?text=${t}&url=${u}`],
    ['facebook', 'Facebook', `https://www.facebook.com/sharer.php?u=${u}`],
    ['linkedin', 'LinkedIn', `https://www.linkedin.com/sharing/share-offsite/?url=${u}`],
  // data-external: these already open a new window and say so, so the site's external
  // link decoration (which appends an icon) leaves them alone
  ].map(([key, label, href]) => createElement('li', {}, createElement('a', {
    class: `article-share-${key}`, href, target: '_blank', rel: 'noopener', 'data-external': '', 'aria-label': `${ph.shareOn || 'Share on'} ${label} (${newWindow})`,
  }, label)));

  const body = `${ph.shareEmailBody || 'I thought you might be interested in this article from RBC:'} ${url}`;
  links.push(createElement('li', {}, createElement('a', {
    class: 'article-share-email', href: `mailto:?subject=${t}&body=${encodeURIComponent(body)}`,
  }, ph.email || 'Email')));

  const copyLabel = ph.copyUrl || 'Copy URL';
  const copy = createElement('button', { type: 'button', class: 'article-share-copy' }, copyLabel);
  const status = createElement('span', { class: 'article-share-status', role: 'status' });
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(url);
      copy.textContent = ph.copied || 'Copied';
      status.textContent = ph.linkCopied || 'Link copied to clipboard';
      setTimeout(() => { copy.textContent = copyLabel; status.textContent = ''; }, 2000);
    } catch { /* clipboard blocked; the address bar still has the link */ }
  });
  links.push(createElement('li', {}, [copy, status]));

  return createElement('ul', { class: 'article-share', 'aria-label': ph.shareThisArticle || 'Share This Article' }, links);
}

// highlights the link for the last heading scrolled past the top third of the viewport
function trackActive(nav, headings) {
  const links = [...nav.querySelectorAll('a')];
  let frame;
  const update = () => {
    frame = null;
    const line = window.innerHeight / 3;
    let index = 0;
    headings.forEach((h, i) => {
      // sections stay hidden until loaded; their headings report a top of 0
      if (h.getClientRects().length && h.getBoundingClientRect().top < line) index = i;
    });
    links.forEach((a, i) => (i === index ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current')));
  };
  window.addEventListener('scroll', () => { frame = frame || requestAnimationFrame(update); }, { passive: true });
  update();
}

function buildToc(sections, ph) {
  // callouts (TLDR, CTAs) are asides, not chapters of the article
  const headings = sections.filter((s) => !s.classList.contains('callout'))
    .flatMap((s) => [...s.querySelectorAll(':scope > .default-content-wrapper > h2')]);
  if (headings.length < 2) return null;

  const items = headings.map((h) => {
    h.id = h.id || toClassName(h.textContent);
    return createElement('li', {}, createElement('a', { href: `#${h.id}` }, h.textContent.trim()));
  });
  const label = ph.onThisPage || 'On this page';
  const details = createElement('details', {}, [
    createElement('summary', {}, label),
    createElement('ul', {}, items),
  ]);
  // always expanded beside the article, a collapsed jump menu above it on mobile
  const sync = () => { details.open = DESKTOP.matches; };
  DESKTOP.addEventListener('change', sync);
  sync();
  details.addEventListener('click', (e) => {
    if (e.target.closest('a') && !DESKTOP.matches) details.open = false;
  });

  const nav = createElement('nav', { class: 'article-toc', 'aria-label': label }, details);
  trackActive(nav, headings);
  return nav;
}

function decorateHeader(header, sections, ph, taxonomy, options) {
  const content = header.querySelector('.default-content-wrapper') || header.firstElementChild;
  const h1 = header.querySelector('h1');
  if (!content || !h1) return null;
  header.classList.add('article-header');

  const category = getMetadata('category');
  if (options.category && category) h1.before(topicLink(taxonomy, category, 'article-category'));

  const author = getMetadata('author');
  if (options.byline && author) {
    h1.after(createElement('p', { class: 'article-byline' }, fill(ph.by || 'By', 'author', author)));
  }

  const picture = content.querySelector('picture');
  const image = picture?.closest('p') || picture;
  image?.classList.add('article-image');
  const text = createElement('div', { class: 'article-header-text' });
  text.append(...[...content.children].filter((el) => el !== image));
  content.prepend(text);

  const meta = createElement('div', { class: 'article-meta' }, buildDateLine(sections, ph));
  header.append(meta);
  return meta;
}

// a paragraph that is wholly bold and states "x = y" is a formula, which the articles centre
function markFormulas(sections) {
  sections.forEach((section) => {
    // FAQ answers too: the accordion keeps these paragraphs when it decorates
    section.querySelectorAll(':scope > .default-content-wrapper > p, .accordion p').forEach((p) => {
      const strong = p.firstElementChild;
      if (p.children.length !== 1 || strong.tagName !== 'STRONG') return;
      const text = p.textContent.trim();
      if (text === strong.textContent.trim() && / = /.test(text)) p.classList.add('article-formula');
    });
  });
}

// a section holding only a fragment (e.g. the branch finder) is shared page content that
// follows the article at full width; the fragment block later swaps it for its own sections
function isAfterArticle(section) {
  return section.children.length === 1 && !!section.querySelector(':scope > .fragment-wrapper');
}

function buildEnd(ph, taxonomy) {
  const children = [
    createElement('p', { class: 'article-end-title' }, createElement('strong', {}, ph.shareThisArticle || 'Share This Article')),
    buildShare(ph),
  ];
  const topics = list(getMetadata('topics'));
  if (topics.length) {
    children.push(createElement('div', { class: 'article-topics' }, [
      createElement('p', {}, ph.topics || 'Topics:'),
      ...topics.map((t) => topicLink(taxonomy, t, 'article-topic')),
    ]));
  }
  const end = createElement('div', { class: 'section article-end' }, createElement('div', {}, children));
  // hidden like the authored sections until loadSections reaches it, or it would show under
  // the title and then be pushed down the page as the body loads in (layout shift)
  end.dataset.sectionStatus = 'initialized';
  end.style.display = 'none';
  return end;
}

/**
 * Shared article layout: header details, share links, an "on this page" rail and the
 * closing share/topics strip. Everything here is derived from metadata and headings, so
 * authors only write the article.
 * @param {Element} main the main element
 * @param {object} [options] what this flavour of article shows
 */
export async function decorateArticle(main, options = {}) {
  const opts = {
    category: true, byline: true, endShare: true, shareInRail: true, ...options,
  };
  const tagged = getMetadata('topics') || (opts.category && getMetadata('category'));
  const [placeholders, taxonomy] = await Promise.all([
    fetchLocalPlaceholders(),
    tagged ? fetchTaxonomy() : [],
  ]);
  const ph = { ...labelDefaults(), ...placeholders };
  const all = [...main.querySelectorAll(':scope > .section')];
  const header = all.find((s) => s.querySelector('h1'));
  if (!header) return;
  const sections = all.slice(all.indexOf(header) + 1);
  while (sections.length && isAfterArticle(sections.at(-1))) sections.pop().classList.add('article-after');

  const meta = decorateHeader(header, sections, ph, taxonomy, opts);
  sections.forEach((s) => s.classList.add('article-body'));
  markFormulas(sections);

  if (opts.endShare) {
    const end = buildEnd(ph, taxonomy);
    end.classList.add('article-body');
    (sections.at(-1) || header).after(end);
    sections.push(end);
  }

  const toc = OFF.includes(getMetadata('toc').toLowerCase()) ? null : buildToc(sections, ph);
  if (!toc) {
    main.classList.add('article-single');
    meta?.append(buildShare(ph));
    return;
  }

  const railContent = [toc];
  if (opts.shareInRail) railContent.unshift(buildShare(ph));
  else meta?.append(buildShare(ph));
  const rail = createElement('aside', { class: 'section article-rail' }, createElement('div', {}, railContent));
  const first = all.indexOf(header) + 2;
  rail.style.setProperty('--rail-row', first);
  rail.style.setProperty('--rail-span', sections.length);
  // the jump menu reads first on mobile, right under the title
  header.after(rail);
  main.classList.add('article-has-rail');
  // the rail shows with the title: shown sooner, the title would load in above it and push it down
  if (header.dataset.sectionStatus !== 'loaded') {
    rail.style.display = 'none';
    new MutationObserver((_, observer) => {
      if (header.dataset.sectionStatus !== 'loaded') return;
      rail.style.display = null;
      observer.disconnect();
    }).observe(header, { attributes: true, attributeFilter: ['data-section-status'] });
  }
}

export default async function decorate(main) {
  await decorateArticle(main);
}
