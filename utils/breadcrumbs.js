import { getMetadata } from '../scripts/aem.js';
import { localeRoot } from './locale.js';

let labels;

/**
 * Paths of the pages above this one, below its line of business (e.g. `/ca/en/personal`),
 * which the breadcrumb's root crumb stands for. Null outside a line of business.
 * @param {string} [pathname]
 * @returns {string[]|null}
 */
export function ancestors(pathname = window.location.pathname) {
  const root = localeRoot(pathname);
  if (!pathname.startsWith(`${root}/`)) return null;
  const [lob, ...rest] = pathname.slice(root.length + 1).replace(/\/$/, '').split('/');
  if (!rest.length) return null;
  return rest.slice(0, -1).map((_, i) => `${root}/${[lob, ...rest.slice(0, i + 1)].join('/')}`);
}

/**
 * Whether the page shows a breadcrumb: an authored trail, or a path below a line of business.
 * @returns {boolean}
 */
export function hasBreadcrumb() {
  const meta = getMetadata('breadcrumb');
  if (meta === 'none') return false;
  return Boolean(meta || ancestors());
}

/**
 * Each indexed page's breadcrumb label: its `breadcrumb-title`, else its H1.
 * @returns {Promise<Object<string, string>>}
 */
export function pageLabels() {
  labels = labels || fetch(`${localeRoot()}/query-index.json`)
    .then((resp) => (resp.ok ? resp.json() : {}))
    .then(({ data = [] }) => Object.fromEntries(data
      .map((row) => [row.path, row['breadcrumb-title'] || row.h1])
      .filter(([, label]) => label)))
    .catch(() => ({}));
  return labels;
}

/**
 * The crumbs above this page: its authored `breadcrumb` trail, else the indexed pages on its path.
 * @returns {Promise<{label: string, url: string}[]>}
 */
export async function parentCrumbs() {
  const meta = getMetadata('breadcrumb');
  if (meta) {
    return meta.split(',')
      .map((crumb) => crumb.split('|').map((part) => part.trim()))
      .filter(([label, url]) => label && url)
      .map(([label, url]) => ({ label, url }));
  }
  const known = await pageLabels();
  return (ancestors() || []).filter((url) => known[url])
    .map((url) => ({ label: known[url], url }));
}
