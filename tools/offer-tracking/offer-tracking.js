/* eslint-disable no-console -- Author-visible errors also need developer diagnostics. */
import '../nx/nx.js';
import { createElement } from '../../utils/dom.js';
import {
  catalogOrigin, languageForPath, loadProducts, matchingItems, offerValue,
} from './products.js';

const root = document.querySelector('.rbc-picker');
const find = (name) => root.querySelector(`.picker-${name}`);
const controls = ['search', 'language', 'category', 'persona'];
const state = {
  products: [],
  selected: null,
  actions: null,
  catalogOrigin: null,
  loading: false,
  loaded: false,
  inserting: false,
  request: null,
};

function showError(message = '', retry = false) {
  find('error').textContent = message;
  find('error').hidden = !message;
  find('retry').hidden = !retry;
}

function options() {
  return {
    language: find('language').value,
    mode: 'offers',
    query: find('search').value,
    category: find('category').value,
    persona: find('persona').value,
  };
}

function addDetail(list, label, value) {
  if (typeof value !== 'string' || !value) return;
  list.append(createElement('dt', {}, label), createElement('dd', {}, value));
}

function isManualOffer() {
  return root.querySelector('[name="offer-source"]:checked').value === 'manual';
}

function currentSelection() {
  return isManualOffer() ? {
    offer: { offerName: find('offer-name').value, offerId: find('offer-id').value },
  } : state.selected;
}

function renderDetails() {
  const content = find('detail-content');
  const button = find('insert');
  const selection = find('selection');
  const manual = isManualOffer();
  const selected = currentSelection();
  find('manual').hidden = !manual;
  ['results', 'search-label', 'filters'].forEach((name) => { find(name).hidden = manual; });
  ['offer-name', 'offer-id'].forEach((name) => {
    find(name).disabled = !manual || !state.actions || state.inserting;
  });
  root.querySelectorAll('[name="offer-source"]').forEach((input) => {
    input.disabled = state.inserting;
  });
  button.disabled = !selected || !state.actions || (!manual && state.loading) || state.inserting;
  selection.classList.remove('picker-invalid');
  if (state.inserting) {
    selection.textContent = 'Sending selection to the editor...';
  } else if (manual && !state.actions) {
    selection.textContent = 'Cannot insert: editor connection unavailable.';
  } else if (!manual && state.loading) {
    selection.textContent = 'Connecting or loading records...';
  } else if (!manual && !state.loaded) {
    selection.textContent = 'Catalog unavailable. Enter an offer manually or retry loading.';
  } else if (!selected) {
    selection.textContent = 'Select an offer to enable Insert.';
  }
  if (manual && !selected.offer.offerName && !selected.offer.offerId) {
    button.disabled = true;
    if (state.actions) selection.textContent = 'Enter Offer Name and Offer ID to enable Insert.';
    content.replaceChildren(createElement('p', {}, 'Enter the offer name and ID to preview the analytics value.'));
    return;
  }
  if (!selected) {
    content.replaceChildren(createElement('p', {}, 'Select an offer to review its details.'));
    return;
  }
  const { product, offer } = selected;
  const details = createElement('dl');
  if (product) {
    addDetail(details, 'Product', product.name || product.shortName || product.path);
    addDetail(details, 'Short name', product.shortName);
    addDetail(details, 'Path', product.path);
    addDetail(details, 'Product code', product.productCode);
    addDetail(details, 'Category', product.categoryLabel || product.category);
    addDetail(details, 'Persona', product.persona);
    addDetail(details, 'Variant of', product.variantOf);
    addDetail(details, 'Tagline', product.tagline);
  }
  [offer].forEach((entry) => {
    addDetail(details, 'Offer Name', entry.offerName);
    addDetail(details, 'Offer ID', entry.offerId);
    addDetail(details, 'Offer headline', entry.offerHeadline);
    addDetail(details, 'Offer badge', entry.offerBadge);
    addDetail(details, 'Start date', entry.offerStartDate);
    addDetail(details, 'End date', entry.offerEndDate);
    addDetail(details, 'Conditions', entry.offerConditions);
    addDetail(details, 'Offer details URL', entry.offerDetailsUrl);
  });
  content.replaceChildren(details);
  try {
    if (offer?.error) throw new Error(offer.error);
    const output = offerValue(offer);
    content.append(
      createElement('h3', {}, 'Exact analytics value (Name:ID)'),
      createElement('pre', {}, output),
    );
    if (state.actions && (manual || !state.loading) && !state.inserting) {
      selection.replaceChildren(
        'Ready to insert offer ID: ',
        createElement('code', {}, output),
      );
    }
  } catch (error) {
    button.disabled = true;
    selection.textContent = `Cannot insert: ${error.message}`;
    selection.classList.add('picker-invalid');
    content.append(createElement('p', { class: 'picker-invalid' }, error.message));
  }
}

function highlight(text) {
  const span = createElement('span');
  const query = find('search').value.trim();
  if (!query) {
    span.textContent = text;
    return span;
  }
  const regex = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  let start = 0;
  [...text.matchAll(regex)].forEach((match) => {
    span.append(text.slice(start, match.index), createElement('mark', {}, match[0]));
    start = match.index + match[0].length;
  });
  span.append(text.slice(start));
  return span;
}

function select(item) {
  state.selected = item;
  find('list').querySelectorAll('button').forEach((button) => {
    const selected = button.dataset.key === item.key;
    button.setAttribute('aria-pressed', selected);
    button.tabIndex = selected ? 0 : -1;
  });
  renderDetails();
}

function renderResults() {
  const items = matchingItems(state.products, options());
  if (!items.some((item) => item.key === state.selected?.key)) state.selected = null;
  const list = find('list');
  list.replaceChildren(...items.map((item, index) => {
    const { product, offer } = item;
    const selected = state.selected?.key === item.key;
    const tabbable = state.selected ? selected : index === 0;
    const title = offer ? offer.offerName || offer.offerHeadline || offer.offerBadge || 'Incomplete offer'
      : product.shortName || product.name || product.path;
    const button = createElement('button', {
      type: 'button',
      'data-key': item.key,
      'aria-pressed': selected,
      tabindex: tabbable ? 0 : -1,
    }, [
      highlight(typeof title === 'string' ? title : 'Incomplete offer'),
      createElement('small', {}, product.name || product.path),
      createElement('small', {}, `${product.path}${product.persona ? ` · ${product.persona}` : ''}`),
      ...(offer?.error ? [createElement('small', { class: 'picker-invalid' }, `Cannot insert: ${offer.error}`)] : []),
    ]);
    button.addEventListener('click', () => select(item));
    return createElement('li', {}, button);
  }));
  if (!items.length) list.append(createElement('li', { class: 'picker-empty' }, 'No matching records. Try another search, filter, or language.'));
  find('status').textContent = `${items.length} offer associations shown in ${find('language').value === 'fr' ? 'French' : 'English'}.`;
  renderDetails();
}

const allOption = (field) => ({ label: `All ${field === 'category' ? 'categories' : 'personas'}`, value: '' });

function updateFilters() {
  const products = state.products.filter((product) => product.language === find('language').value);
  ['category', 'persona'].forEach((field) => {
    const control = find(field);
    const selected = control.value;
    const values = [...new Set(products.map((product) => product[field]).filter(Boolean))].sort();
    control.items = [
      allOption(field),
      ...values.map((value) => ({ label: value, value })),
    ];
    control.value = values.includes(selected) ? selected : '';
  });
}

function setLoading(loading) {
  state.loading = loading;
  find('results').setAttribute('aria-busy', loading);
  controls.forEach((name) => { find(name).disabled = loading || !state.loaded; });
  find('clear').disabled = loading || !state.loaded;
  find('retry').disabled = loading || !state.actions;
  renderDetails();
}

async function refresh() {
  state.request?.abort();
  const request = new AbortController();
  state.request = request;
  const timeout = setTimeout(() => request.abort(new Error('Product index request timed out.')), 15000);
  state.selected = null;
  state.products = [];
  state.loaded = false;
  find('list').replaceChildren();
  find('warnings').hidden = true;
  showError();
  setLoading(true);
  find('status').textContent = 'Loading products and offers...';
  try {
    const { products, warnings } = await loadProducts(state.catalogOrigin, fetch, request.signal);
    if (request !== state.request) return;
    state.products = products;
    state.loaded = true;
    updateFilters();
    find('warnings').hidden = !warnings.length;
    find('warnings').querySelector('ul').replaceChildren(...warnings.map((warning) => createElement('li', {}, warning)));
    renderResults();
  } catch (error) {
    if (request !== state.request) return;
    console.error('RBC picker: index loading failed', error);
    showError(error.message, true);
    find('status').textContent = 'Products could not be loaded.';
  } finally {
    clearTimeout(timeout);
    if (request === state.request) setLoading(false);
  }
}

async function insert() {
  const selected = currentSelection();
  if (!selected || !state.actions || state.inserting || find('insert').disabled) return;
  showError();
  state.inserting = true;
  renderDetails();
  try {
    await state.actions.sendText(offerValue(selected.offer));
    // The SDK sends a message without an editor acknowledgement.
    find('status').textContent = 'Insertion sent to the editor.';
    // the editor gives no other sign that the insert happened
    state.actions.closeLibrary?.();
  } catch (error) {
    console.error('RBC picker: insertion failed', error);
    showError(`Could not insert the selection: ${error.message}`);
  } finally {
    state.inserting = false;
    renderDetails();
  }
}

async function init() {
  let timeout;
  setLoading(true);
  try {
    // eslint-disable-next-line import/no-unresolved
    const sdk = import('https://da.live/nx/utils/sdk.js').then((module) => module.default);
    const { context, actions } = await Promise.race([
      sdk,
      new Promise((resolve, reject) => {
        timeout = setTimeout(() => reject(new Error('Open this tool from your DA library to connect to the editor.')), 10000);
      }),
    ]);
    state.catalogOrigin = catalogOrigin(context);
    if (['sendHTML', 'sendText'].some((name) => typeof actions?.[name] !== 'function')) {
      throw new Error('The editor does not provide the required insertion actions.');
    }
    state.actions = actions;
    find('language').value = languageForPath(context.path);
    await refresh();
  } catch (error) {
    console.error('RBC picker: initialization failed', error);
    find('status').textContent = 'Editor connection unavailable.';
    find('selection').textContent = 'Cannot insert: editor connection unavailable.';
    showError(error.message);
  } finally {
    clearTimeout(timeout);
  }
}

function resetFilters() {
  ['search', 'category', 'persona'].forEach((name) => { find(name).value = ''; });
  renderResults();
}

find('language').items = [
  { label: 'English', value: 'en' },
  { label: 'French', value: 'fr' },
  { label: 'Simplified Chinese', value: 'sc' },
  { label: 'Traditional Chinese', value: 'tc' },
];
['category', 'persona'].forEach((field) => {
  find(field).items = [allOption(field)];
  find(field).value = '';
});
controls.forEach((name) => find(name).addEventListener(name === 'search' ? 'input' : 'change', () => {
  if (name === 'language') {
    state.selected = null;
    updateFilters();
  }
  renderResults();
}));
find('clear').addEventListener('click', () => {
  resetFilters();
  find('search').focus();
});
find('retry').addEventListener('click', refresh);
find('insert').addEventListener('click', () => insert());
root.querySelectorAll('[name="offer-source"]').forEach((input) => {
  input.addEventListener('change', renderDetails);
});
['offer-name', 'offer-id'].forEach((name) => {
  find(name).addEventListener('input', renderDetails);
});
new ResizeObserver(() => {
  root.style.setProperty('--picker-action-height', `${find('actionbar').offsetHeight}px`);
}).observe(find('actionbar'));
find('list').addEventListener('keydown', (event) => {
  if (event.key === 'Tab' && !event.shiftKey && !find('insert').disabled) {
    event.preventDefault();
    find('insert').focus();
    return;
  }
  if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
  const buttons = [...find('list').querySelectorAll('button')];
  if (!buttons.length) return;
  event.preventDefault();
  const index = buttons.indexOf(document.activeElement);
  const next = event.key === 'ArrowDown' ? (index + 1) % buttons.length
    : (index <= 0 ? buttons.length : index) - 1;
  buttons[next].focus();
  buttons[next].click();
});
init();
