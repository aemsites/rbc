/* eslint-disable no-console -- Author-visible errors also need developer diagnostics. */
import '../nx/nx.js';
import { legalLists } from '../card-builder/block.js';
import { marketRoot } from '../../utils/locale.js';
import {
  insertHtml, versionHtml, sectionFromDa, onBase,
} from './version.js';

const find = (name) => document.querySelector(`.pb-${name}`);
const state = {
  context: null, token: '', actions: null, sources: new Map(), mode: 'builder',
};

const status = (message) => { find('status').textContent = message; };
function showError(message = '') {
  find('error').textContent = message;
  find('error').hidden = !message;
}

function daSource(path, fresh = false) {
  if (fresh) state.sources.delete(path);
  if (!state.sources.has(path)) {
    const { org, repo } = state.context;
    state.sources.set(path, fetch(`https://admin.da.live/source/${org}/${repo}${path}.html`, {
      headers: { Authorization: `Bearer ${state.token}` },
      cache: 'no-store',
    }).then((resp) => {
      if (!resp.ok) throw new Error(`Experience Workspace returned ${resp.status} for ${path}`);
      return resp.text();
    }));
  }
  return state.sources.get(path);
}

const version = () => ({
  base: find('base').value || '',
  eyebrow: find('eyebrow').value,
  text: find('text').value,
  bullets: find('bullets').querySelector('input').checked,
});

// the builder's version, or the open document as saved, put on its base
async function versionOnBase() {
  if (state.mode === 'document') {
    const section = sectionFromDa(await daSource(state.context.path, true));
    const base = section?.dataset.extends;
    if (!base) throw new Error('This document has no extends row in its section metadata.');
    return onBase(await daSource(base), section);
  }
  const { base } = version();
  if (!base.startsWith('/')) throw new Error('Choose the fragment this version builds on.');
  const { content, metadata } = versionHtml(version());
  return onBase(await daSource(base), sectionFromDa(`<main><div>${content}${metadata}</div></main>`));
}

async function render() {
  showError();
  const api = find('frame').contentWindow?.pznBuilder;
  if (!api) return;
  try {
    status('Rendering...');
    const section = await versionOnBase();
    if (!section) throw new Error('The base fragment has no content.');
    const page = find('page').value.trim();
    const legal = page.startsWith('/') ? legalLists(await daSource(page).catch(() => ''))[0]?.html || '' : '';
    await api.render(section.outerHTML, legal);
    status(state.mode === 'document' ? 'Showing this document as saved.' : 'Showing the version below.');
  } catch (error) {
    console.error('Version builder: preview failed', error);
    status('Preview unavailable.');
    showError(error.message);
  }
  const { base, eyebrow, text } = version();
  find('insert').disabled = !base.startsWith('/') || !(eyebrow.trim() || text.trim());
}

let timer;
function schedule(mode = 'builder') {
  state.mode = mode;
  clearTimeout(timer);
  timer = setTimeout(render, 300);
}

async function daList(folder) {
  const { org, repo } = state.context;
  const resp = await fetch(`https://admin.da.live/list/${org}/${repo}${folder}`, {
    headers: { Authorization: `Bearer ${state.token}` },
  }).catch(() => null);
  return resp?.ok ? resp.json() : [];
}

async function sheetPages() {
  const { org, repo } = state.context;
  const resp = await fetch(`https://admin.da.live/source/${org}/${repo}${marketRoot(state.context.path)}/pzn-config.json`, {
    headers: { Authorization: `Bearer ${state.token}` },
  }).catch(() => null);
  const sheet = resp?.ok ? await resp.json().catch(() => ({})) : {};
  const rows = Array.isArray(sheet.data) ? sheet.data : sheet.data?.data || [];
  return [...new Set(rows.flatMap((r) => String(r.page || '').split(',').map((p) => p.trim())))]
    .filter((p) => p.startsWith('/'));
}

// a base is a full hero: it has a hero block and doesn't build on another one itself
async function isBase(path) {
  const source = await daSource(path).catch(() => '');
  return /class="hero[\s"]/.test(source) && !/<p>\s*extends\s*<\/p>/i.test(source);
}

/**
 * The heroes the worker can show: what the slots of the pages in /ca/pzn-config name, and what's in
 * their slot folders. Each remembers its page, so the preview numbers legal from that page's list.
 */
async function listBases() {
  const { org, repo, path } = state.context;
  const pages = await sheetPages();
  const sources = await Promise.all(pages.map((page) => daSource(page).catch(() => '')));
  const named = new Map();
  const folders = new Map();
  pages.forEach((page, i) => {
    [...sources[i].matchAll(/<p>pzn-([a-z0-9-]+)<\/p><\/div><div><p>(\/[^<\s]+?)\/?<\/p>/g)]
      .forEach(([, key, value]) => {
        const into = key === 'fragments' ? folders : named;
        if (!into.has(value)) into.set(value, page);
      });
  });
  const listed = await Promise.all([...folders].map(async ([folder, page]) => (await daList(folder))
    .filter((item) => item.ext === 'html')
    .map((item) => [item.path.replace(`/${org}/${repo}`, '').replace(/\.html$/, ''), page])));
  // a slot that names a hero beats a folder that merely holds it
  state.pages = new Map([...listed.flat(), ...named]);
  state.pages.delete(path);
  const keep = await Promise.all([...state.pages.keys()].map(isBase));
  const french = (p) => (p.startsWith('/ca/fr/') ? 1 : 0);
  const bases = [...state.pages.keys()].filter((_, i) => keep[i])
    .sort((a, b) => french(a) - french(b) || a.localeCompare(b));
  // grouped by folder path, so French heroes don't merge into their English namesakes
  const groups = Map.groupBy(bases, (p) => p.slice(0, p.lastIndexOf('/')));
  const picker = find('base');
  picker.items = [...groups].flatMap(([section, paths]) => [
    { section },
    ...paths.map((p) => ({ label: p.split('/').pop(), value: p })),
  ]);
  picker.placeholder = bases.length ? 'Choose the base hero...' : 'No heroes on the pages in /ca/pzn-config';
  const folder = path.slice(0, path.lastIndexOf('/'));
  const near = bases.filter((p) => p.startsWith(`${folder}/`));
  picker.value = near.find((p) => p.endsWith('/prospect-pba')) || near[0]
    || bases.find((p) => p.endsWith('/prospect-pba')) || '';
}

// the legal page follows the base until the author types their own
function followBase() {
  if (state.pageEdited || !find('base').value) return;
  find('page').value = state.pages.get(find('base').value) || '';
  schedule();
}

async function insert() {
  showError();
  try {
    await state.actions.sendHTML(insertHtml(version()));
    status('Sent to the editor.');
    state.actions.closeLibrary?.();
  } catch (error) {
    console.error('Version builder: insertion failed', error);
    showError(`Could not insert: ${error.message}`);
  }
}

async function init() {
  try {
    // eslint-disable-next-line import/no-unresolved
    const sdk = import('https://da.live/nx/utils/sdk.js').then((module) => module.default);
    const { context, token, actions } = await Promise.race([sdk, new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Open this tool from your library in Experience Workspace to connect to the editor.')), 10000);
    })]);
    if (typeof actions?.sendHTML !== 'function') throw new Error('The editor does not provide the insert action.');
    state.context = { ...context, path: context.path.replace(/\.html$/, '') };
    state.token = token;
    state.actions = actions;
    await listBases();
    followBase();
    const params = new URLSearchParams({
      path: find('page').value, lang: state.context.path.startsWith('/ca/fr/') ? 'fr' : 'en',
    });
    find('frame').addEventListener('load', () => schedule(), { once: true });
    find('frame').src = `./preview.html?${params}`;
    find('document').disabled = false;
  } catch (error) {
    console.error('Version builder: initialization failed', error);
    status('Editor connection unavailable.');
    showError(error.message);
  }
}

find('settings').addEventListener('input', () => schedule());
find('settings').addEventListener('change', () => schedule());
find('base').addEventListener('change', () => {
  state.pageEdited = false;
  followBase();
});
find('page').addEventListener('input', () => { state.pageEdited = true; });
find('document').addEventListener('click', () => schedule('document'));
find('insert').addEventListener('click', insert);
init();
