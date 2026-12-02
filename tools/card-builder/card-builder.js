/* eslint-disable no-console -- Author-visible errors also need developer diagnostics. */
import '../nx/nx.js';
import { createElement } from '../../utils/dom.js';
import {
  blockTable, cardsBlock, citingParts, legalLists, legalOptions, legalRow,
} from './block.js';

const root = document.body;
const find = (name) => root.querySelector(`.cb-${name}`);
const state = {
  context: null,
  token: '',
  actions: null,
  api: null,
  products: [],
  lists: [],
  cards: [],
  sources: new Map(),
  sourceError: '',
};
// card controls ask for a re-render (changed) or a rebuilt card list (rebuild)
const changed = () => document.dispatchEvent(new Event('cb-change'));
const rebuild = () => document.dispatchEvent(new Event('cb-rebuild'));
const strip = (text) => String(text || '').replace(/\[\[[^\]]+\]\]/g, '').trim();

function status(message) {
  find('status').textContent = message;
}

function showError(message = '') {
  find('error').textContent = message;
  find('error').hidden = !message;
}

async function daSource(path) {
  if (!state.sources.has(path)) {
    const { org, repo } = state.context;
    state.sources.set(path, fetch(`https://admin.da.live/source/${org}/${repo}${path}.html`, {
      headers: { Authorization: `Bearer ${state.token}` },
      cache: 'no-store',
    }).then((resp) => {
      if (!resp.ok) throw new Error(`DA returned ${resp.status} for ${path}`);
      return resp.text();
    }));
  }
  return state.sources.get(path);
}

async function send(html) {
  showError();
  try {
    await state.actions.sendHTML(html);
    status('Sent to the editor.');
    // the editor gives no other sign that the insert happened
    state.actions.closeLibrary?.();
  } catch (error) {
    console.error('Card builder: insertion failed', error);
    showError(`Could not insert: ${error.message}`);
  }
}

const VARIANTS = [
  { label: 'Full card', value: '' },
  { label: 'Compact', value: 'compact' },
  { label: 'Picture', value: 'picture' },
];

// styles the site only uses for some products, so they're offered only where they render as meant
const FITS = {
  picture: {
    fits: (p) => Boolean(p.image),
    why: 'Picture cards are built around a product image, which only savings, foreign currency and youth accounts have.',
  },
  'yellow-eyebrow': {
    fits: (p) => ['student', 'youth'].includes(p.persona),
    why: 'The yellow category band is only for student and youth accounts.',
  },
};

function selectedList() {
  return state.lists[Number(find('tab').value) || 0]?.html || '';
}

const isCategory = () => root.querySelector('[name="source"]:checked').value === 'category';

function settings() {
  return {
    variant: find('variant').value,
    modifiers: [...find('modifiers').querySelectorAll(':checked')].map((input) => input.value),
    cta: find('cta').value,
    category: isCategory() ? find('category').value : '',
    cards: state.cards.map((card) => ({
      ...card,
      keys: card.custom ? card.order.filter((key) => card.picked.has(key)) : null,
    })),
  };
}

function highlightOptions(product) {
  const options = product.highlights.map((h) => ({ key: h.key, text: strip(h.text) }));
  if (product.rateFallbackValue) {
    options.push({ key: 'rate', text: `${strip(product.rateLabel)}: ${product.rateFallbackValue}` });
  }
  return options;
}

function textField(card, field, label, { only = '', placeholder = '' } = {}) {
  const control = createElement('input', { class: 'nx-input', type: 'text', placeholder });
  control.value = card[field] || '';
  control.addEventListener('input', () => {
    card[field] = control.value;
    changed();
  });
  return createElement('label', { class: `nx-form-field ${only}`.trim() }, [label, control]);
}

function move(list, item, step) {
  const from = list.indexOf(item);
  const to = from + step;
  if (to < 0 || to >= list.length) return;
  list.splice(from, 1);
  list.splice(to, 0, item);
}

function iconButton(label, icon, onClick) {
  const btn = createElement('button', {
    type: 'button',
    class: `nx-action-btn-icon nx-btn-sm cb-icon cb-icon-${icon}`,
    'aria-label': label,
    title: label,
  });
  btn.addEventListener('click', onClick);
  return btn;
}

function rowInput(item, field, label, placeholder) {
  const input = createElement('input', {
    class: 'nx-input', type: 'text', 'aria-label': label, placeholder,
  });
  input.value = item[field];
  input.addEventListener('input', () => {
    item[field] = input.value;
    changed();
  });
  return input;
}

function legalPicker(onPick, label) {
  const options = legalOptions(selectedList()).map((o) => ({
    label: `${o.label}  ${o.text.length > 80 ? `${o.text.slice(0, 80)}…` : o.text}`,
    value: o.ids[0] || `#${o.label}`,
    short: o.label,
    action: true,
  }));
  const picker = createElement('nx-picker', {
    variant: 'field', 'check-position': 'start', 'aria-label': label,
  });
  picker.items = options;
  picker.placeholder = options.length ? 'Add legal at the cursor' : 'No legal list on this page';
  picker.addEventListener('change', (e) => {
    const option = options.find(({ value }) => value === e.detail.value);
    if (option) onPick(option);
  });
  return picker;
}

const legalChip = ({ ref, label }) => createElement('sup', {
  class: 'cb-chip', contenteditable: 'false', 'data-ref': ref,
}, label);

const readSegments = (editor) => [...editor.childNodes].map((node) => (node.dataset?.ref
  ? { ref: node.dataset.ref, label: node.textContent }
  : { text: node.textContent }));

// one line of text with legal chips placed at the cursor; edits write back into segments
function richField(segments, label) {
  const editor = createElement('div', {
    class: 'nx-input cb-rich', contenteditable: 'plaintext-only', role: 'textbox', 'aria-label': label,
  });
  editor.append(...segments.map((s) => (s.ref ? legalChip(s) : document.createTextNode(s.text))));
  let caret = null;
  const save = () => {
    const selection = window.getSelection();
    if (selection.rangeCount && editor.contains(selection.anchorNode)) {
      caret = selection.getRangeAt(0).cloneRange();
    }
  };
  const sync = () => {
    segments.splice(0, segments.length, ...readSegments(editor));
    changed();
  };
  ['keyup', 'mouseup', 'focus'].forEach((type) => editor.addEventListener(type, save));
  editor.addEventListener('input', () => {
    save();
    sync();
  });
  editor.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') e.preventDefault();
  });
  const insert = (option) => {
    const chip = legalChip({ ref: option.value, label: option.short });
    if (caret) {
      caret.collapse(false);
      caret.insertNode(chip);
      caret.setStartAfter(chip);
      caret.collapse(true);
    } else {
      editor.append(chip);
    }
    sync();
  };
  return createElement('div', { class: 'cb-rich-field' }, [editor, legalPicker(insert, `Add legal to ${label}`)]);
}

function rowsField(card, key, {
  legend, noun, blank, cells,
}) {
  card[key] = card[key] || [];
  const rows = card[key].map((item, i) => createElement('li', {}, [
    ...cells(item, i),
    iconButton(`Remove ${noun} ${i + 1}`, 'remove', () => {
      card[key].splice(i, 1);
      rebuild();
    }),
  ]));
  const add = createElement('button', { type: 'button', class: 'nx-action-btn nx-btn-sm' }, `Add ${noun}`);
  add.addEventListener('click', () => {
    card[key].push(blank());
    rebuild();
  });
  return createElement('fieldset', { class: 'cb-rows cb-full' }, [
    createElement('legend', {}, legend),
    ...(rows.length ? [createElement('ol', {}, rows)] : []),
    add,
  ]);
}

const linksField = (card) => rowsField(card, 'links', {
  legend: 'Links (replace the card\'s buttons)',
  noun: 'link',
  blank: () => ({ label: '', url: '' }),
  cells: (link, i) => [
    rowInput(link, 'label', `Link ${i + 1} label`, 'Label'),
    rowInput(link, 'url', `Link ${i + 1} URL`, 'https:// or /path'),
  ],
});

const richRows = (card, key, legend, noun) => rowsField(card, key, {
  legend,
  noun,
  blank: () => [],
  cells: (segments, i) => [richField(segments, `${noun} ${i + 1}`)],
});

function highlightsField(card, product) {
  const options = highlightOptions(product);
  const useRecord = createElement('input', { type: 'checkbox' });
  useRecord.checked = !card.custom;
  useRecord.addEventListener('change', () => {
    card.custom = !useRecord.checked;
    if (card.custom && !card.order) {
      const defaults = options.filter((o) => product.highlights.find((h) => h.key === o.key)?.default === 'true');
      card.order = options.map((o) => o.key);
      card.picked = new Set((defaults.length ? defaults : options).map((o) => o.key));
      if (product.rateFallbackValue) card.picked.add('rate');
    }
    rebuild();
  });
  const field = createElement('fieldset', { class: 'cb-highlights cb-not-compact' }, [
    createElement('legend', {}, 'Highlights'),
    createElement('label', { class: 'nx-checkbox' }, [useRecord, 'Use the product record\'s highlights']),
  ]);
  if (!card.custom) return field;
  const list = createElement('ol', {}, card.order.map((key) => {
    const option = options.find((o) => o.key === key);
    const box = createElement('input', { type: 'checkbox' });
    box.checked = card.picked.has(key);
    box.addEventListener('change', () => {
      if (box.checked) card.picked.add(key);
      else card.picked.delete(key);
      rebuild();
    });
    return createElement('li', {}, [
      createElement('label', { class: 'nx-checkbox' }, [box, option?.text || key]),
      iconButton(`Move "${option?.text || key}" up`, 'up', () => {
        move(card.order, key, -1);
        rebuild();
      }),
    ]);
  }));
  field.append(list);
  if (product.rateFallbackValue && !card.picked.has('rate')) {
    field.append(createElement('p', { class: 'cb-warning' }, 'The rate line is hidden on this card.'));
  }
  return field;
}

function cardItem(card) {
  const product = state.products.find((p) => p.path === card.path);
  const offer = product.offerBadge ? (() => {
    const box = createElement('input', { type: 'checkbox' });
    box.checked = Boolean(card.noOffer);
    box.addEventListener('change', () => {
      card.noOffer = box.checked;
      changed();
    });
    return createElement('label', { class: 'nx-checkbox cb-full' }, [box, `Hide offer (${strip(product.offerBadge)})`]);
  })() : '';
  const item = createElement('li', { class: 'cb-card' }, [
    createElement('div', { class: 'cb-card-head' }, [
      createElement('strong', {}, product.name || card.path),
      iconButton(`Insert only a link to ${product.name}, for other product blocks`, 'link', () => send(`<a href="${card.path}">${card.path}</a>`)),
      iconButton(`Move ${product.name} up`, 'up', () => {
        move(state.cards, card, -1);
        rebuild();
      }),
      iconButton(`Move ${product.name} down`, 'down', () => {
        move(state.cards, card, 1);
        rebuild();
      }),
      iconButton(`Remove ${product.name}`, 'remove', () => {
        state.cards.splice(state.cards.indexOf(card), 1);
        rebuild();
      }),
    ]),
    offer,
    highlightsField(card, product),
    createElement('details', card.open ? { open: '' } : {}, [
      createElement('summary', {}, 'Customize'),
      textField(card, 'name', 'Name', { placeholder: product.name }),
      textField(card, 'eyebrow', 'Category label', {
        only: 'cb-full', placeholder: product.categoryLabel || product.category,
      }),
      textField(card, 'tagline', 'Tagline', { only: 'cb-full', placeholder: product.tagline }),
      richRows(card, 'list', 'Highlights text (replaces highlights)', 'highlight'),
      richRows(card, 'notes', 'Lines under the price', 'line'),
      textField(card, 'image', 'Image URL'),
      linksField(card),
    ]),
  ]);
  const details = item.querySelector('details');
  details.addEventListener('toggle', () => { card.open = details.open; });
  return item;
}

function renderCards() {
  find('cards').replaceChildren(...state.cards.map(cardItem));
  changed();
}

function legalItem(kind, ...children) {
  return createElement('li', { class: `cb-legal-${kind}` }, children);
}

function copyButton(row) {
  const btn = createElement('button', { type: 'button', class: 'nx-action-btn nx-btn-sm' }, 'Copy legal text');
  btn.addEventListener('click', async () => {
    const item = new ClipboardItem({
      'text/html': new Blob([row.html], { type: 'text/html' }),
      'text/plain': new Blob([row.text], { type: 'text/plain' }),
    });
    await navigator.clipboard.write([item]);
    btn.textContent = 'Copied';
  });
  return btn;
}

async function droppedItem({ id, page }) {
  const records = state.products.filter((p) => p.productPage === page);
  const parts = [...new Set(records.flatMap((p) => citingParts(p, id)))];
  const names = records.map((p) => p.name).join(', ') || page;
  const row = page ? legalRow(await daSource(page).catch(() => ''), id) : null;
  return legalItem(
    'error',
    createElement('p', {}, [
      createElement('strong', {}, 'Missing legal: '),
      `${names}${parts.length ? ` (${parts.join(', ')})` : ''} cites `,
      createElement('code', {}, id),
      ', and this page doesn\'t list it, so the superscript is dropped.',
    ]),
    row ? createElement('blockquote', {}, `${row.label} ${row.text}`) : createElement('p', {}, `${page || 'The product page'} doesn't list it either, so check the id.`),
    ...(row ? [copyButton(row), createElement('p', {}, `Add it to this page's legal list, with ${id} in the row's third cell.`)] : []),
  );
}

async function renderLegal({ dropped, plain, linked }) {
  const items = [];
  if (state.sourceError) {
    items.push(legalItem('error', createElement('p', {}, `Couldn't read this page from DA, so its legal list is unknown: ${state.sourceError}`)));
  } else if (!state.lists.length) {
    items.push(legalItem('warning', createElement('p', {}, 'This page has no legal list, so superscripts that need one are dropped. On a fragment they resolve on the page that includes it.')));
  }
  const unique = (list, key) => [...new Map(list.map((item) => [key(item), item])).values()];
  items.push(...await Promise.all(unique(dropped, (r) => `${r.id}|${r.page}`).map(droppedItem)));
  unique(linked, (r) => `${r.label}|${r.page}`).forEach(({ label, page }) => {
    items.push(legalItem('info', createElement('p', {}, `${label} links to the legal on ${page} in a new tab, as on live.`)));
  });
  if (plain.length) {
    items.push(legalItem('info', createElement('p', {}, 'Offer symbols show as plain text from the offer page, as on live.')));
  }
  if (!items.length) items.push(legalItem('ok', createElement('p', {}, 'Every superscript resolves on this page.')));
  find('legal-list').replaceChildren(...items);
}

const inCategory = (category) => state.products
  .filter((p) => p.category === category && !p.variantOf);
const activeStyles = () => [find('variant').value, ...settings().modifiers].filter((s) => FITS[s]);
const fitsActive = (p) => activeStyles().every((s) => FITS[s].fits(p));

function chosenProducts() {
  if (isCategory()) return inCategory(find('category').value);
  return state.cards.map((card) => state.products.find((p) => p.path === card.path));
}

function fillProducts() {
  const title = (slug) => (slug ? slug[0].toUpperCase() + slug.slice(1).replace(/-/g, ' ') : 'Other');
  const picked = new Set(state.cards.map((card) => card.path));
  const available = state.products.filter((p) => fitsActive(p) && !picked.has(p.path));
  const groups = Map.groupBy(available, (p) => (p.persona === 'student' ? 'Student' : title(p.category)));
  const rank = (section) => {
    const i = ['Chequing', 'Savings', 'Student'].indexOf(section);
    return i < 0 ? 99 : i;
  };
  const sorted = [...groups].sort(([a], [b]) => rank(a) - rank(b));
  find('add').items = sorted.flatMap(([section, products]) => [
    { section },
    ...products.map((p) => ({
      label: p.name, value: p.path, description: section !== 'Student' && p.variantOf ? p.persona : undefined,
    })),
  ]);
  find('add').placeholder = 'Choose a product...';
  const categories = [...new Set(state.products.map((p) => p.category).filter(Boolean))].sort()
    .filter((c) => inCategory(c).every(fitsActive));
  find('category').items = categories.map((value) => ({ label: value, value }));
  if (!categories.includes(find('category').value)) [find('category').value] = categories;
}

function syncStyles() {
  const chosen = chosenProducts();
  const allowed = (style) => chosen.every(FITS[style].fits);
  find('variant').items = VARIANTS.filter(({ value }) => !FITS[value] || allowed(value));
  if (FITS[find('variant').value] && !allowed(find('variant').value)) find('variant').value = '';
  root.dataset.variant = find('variant').value;
  const yellow = find('modifiers').querySelector('[value="yellow-eyebrow"]');
  yellow.disabled = !allowed('yellow-eyebrow');
  if (yellow.disabled) yellow.checked = false;
  const notes = Object.keys(FITS).filter((style) => !allowed(style))
    .map((style) => FITS[style].why);
  find('style-hint').textContent = notes.join(' ');
  find('style-hint').hidden = !notes.length;
  if (state.products.length) fillProducts();
}

async function update() {
  syncStyles();
  const html = cardsBlock(settings());
  const ready = isCategory() ? Boolean(find('category').value) : state.cards.length > 0;
  find('insert').disabled = !ready || !state.actions;
  find('table').innerHTML = blockTable(html);
  if (!state.api) return;
  try {
    const result = await state.api.render(ready ? html : '', selectedList());
    await renderLegal(result);
    status(ready ? 'Preview is up to date.' : 'Add a product to see the preview.');
  } catch (error) {
    console.error('Card builder: preview failed', error);
    showError(`Preview failed: ${error.message}`);
  }
}

let timer;
function schedule() {
  clearTimeout(timer);
  timer = setTimeout(update, 250);
}

async function loadDestination() {
  const { path } = state.context;
  state.sources.delete(path);
  state.sourceError = '';
  const source = await daSource(path).catch((error) => {
    console.error('Card builder: reading the page from DA failed', error);
    state.sourceError = error.message;
    return '';
  });
  state.lists = legalLists(source);
  find('tab-field').hidden = state.lists.length < 2;
  find('tab').items = state.lists.map((list, i) => ({ label: list.tab || `List ${i + 1}`, value: String(i) }));
  find('tab').value = '0';
}

function loadPreview() {
  state.api = null;
  find('add').items = [];
  find('add').placeholder = 'Loading products...';
  status('Loading the preview...');
  const params = new URLSearchParams({ path: state.context.path, lang: find('language').value });
  find('preview').addEventListener('load', async () => {
    state.api = find('preview').contentWindow.cardBuilder;
    state.products = await state.api.products();
    fillProducts();
    renderCards();
  }, { once: true });
  find('preview').src = `./preview.html?${params}`;
}

async function init() {
  try {
    // eslint-disable-next-line import/no-unresolved
    const sdk = import('https://da.live/nx/utils/sdk.js').then((module) => module.default);
    const { context, token, actions } = await Promise.race([sdk, new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Open this tool from your DA library to connect to the editor.')), 10000);
    })]);
    if (typeof actions?.sendHTML !== 'function') throw new Error('The editor does not provide the insert action.');
    state.context = { ...context, path: context.path.replace(/\.html$/, '') };
    state.token = token;
    state.actions = actions;
    find('language').value = state.context.path.startsWith('/ca/fr/') ? 'fr' : 'en';
    await loadDestination();
    loadPreview();
  } catch (error) {
    console.error('Card builder: initialization failed', error);
    status('Editor connection unavailable.');
    showError(error.message);
  }
}

document.addEventListener('cb-change', schedule);
document.addEventListener('cb-rebuild', renderCards);
find('add').addEventListener('change', () => {
  const { value } = find('add');
  if (!value) return;
  state.cards.push({ path: value });
  find('add').value = '';
  renderCards();
});
find('language').addEventListener('change', () => {
  state.cards = [];
  renderCards();
  loadPreview();
});
root.querySelectorAll('[name="source"]').forEach((input) => input.addEventListener('change', () => {
  find('category-field').hidden = !isCategory();
  find('products').hidden = isCategory();
  // switching to customize a category starts from its cards
  if (!isCategory() && !state.cards.length) {
    state.cards = inCategory(find('category').value).map((p) => ({ path: p.path }));
  }
  renderCards();
}));
find('variant').addEventListener('change', schedule);
find('tab').addEventListener('change', renderCards);
find('category').addEventListener('change', schedule);
find('cta').addEventListener('input', schedule);
find('modifiers').addEventListener('change', schedule);
find('recheck').addEventListener('click', async () => {
  await loadDestination();
  renderCards();
});
find('insert').addEventListener('click', () => send(blockTable(cardsBlock(settings()))));
find('language').items = [{ label: 'English', value: 'en' }, { label: 'French', value: 'fr' }];
find('category').value = 'chequing';
find('variant').items = VARIANTS;
find('variant').value = '';
init();
