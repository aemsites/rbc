import { createElement } from '../../utils/dom.js';

const params = new URLSearchParams(window.location.search);
const WORKER = params.get('worker') || 'https://rbc-pzn-preview.aem-poc-lab.workers.dev';
const AGENT_COLUMN = `${params.get('env') || 'stage'}-agent`;
const canonical = (value) => String(value || '').trim().replace(/(.)\/$/, '$1');
const path = canonical(new URL(params.get('referrer') || window.location.href).pathname);
const homepage = /^(\/fr)?\/personal$/.test(path);

// the extra model value the homepage variants are named after, e.g. nba-cards-{pid}
const DETAILS = {
  nba_cards: { label: 'Card product code', value: 'IAV' },
  mortgageCategory: { label: 'Mortgage category', value: 'MMC_1' },
};

const form = document.querySelector('.pzn-form');
const field = form.elements;
const find = (name) => document.querySelector(`.pzn-${name}`);
let vid = crypto.randomUUID();
let rows = [];

document.documentElement.dataset.theme = params.get('theme') || 'light';

/** The query the worker reads to pretend to be this audience, as the testing plan describes. */
function visitorQuery(audience, detail) {
  if (!audience) return {};
  const prospect = /^prospect_(.+)$/.exec(audience);
  if (prospect) return { segment: `${prospect[1].replace(/_/g, '-')}-p` };
  if (!homepage) return { segment: `${audience}-c` };
  const value = detail || DETAILS[audience]?.value;
  const models = {
    nba_cards: `HqHFUELLCdXm:nba_cards,nba_cards:${value}`,
    nba_investments: 'HqHFUELLCdXm:nba_investments,BeIHCgQcdhxs:fs',
    mortgageCategory: `HqHFUELLCdXm:mortgageCategory,mortgageCategory:${value}`,
  };
  return { model: models[audience] || `HqHFUELLCdXm:default,AGrQuIjdEunH:${audience}` };
}

function previewUrl({ audience = field.audience.value, withVariants = true } = {}) {
  const url = new URL(path, WORKER);
  const query = { vid, ...visitorQuery(audience, field.detail.value.trim()) };
  if (field.quebec.checked) query.consentregion = 'QC';
  Object.entries(query).forEach(([key, value]) => url.searchParams.set(key, value));
  if (withVariants) {
    form.querySelectorAll('[data-slot]').forEach((input) => {
      if (input.value.trim()) url.searchParams.append('pzn-variant', `${input.dataset.slot}:${input.value.trim()}`);
    });
  }
  return url;
}

async function traceOf(url) {
  const res = await fetch(url, { cache: 'no-store' });
  const header = res.headers.get('x-pzn-trace');
  if (!header) throw new Error(`No trace from ${url.host} (${res.status})`);
  return JSON.parse(header);
}

async function loadRows() {
  const res = await fetch('/pzn-config.json', { cache: 'no-store' });
  if (!res.ok) throw new Error(`/pzn-config.json returned ${res.status}`);
  const json = await res.json();
  const sheet = Array.isArray(json.data) ? json.data : json.data?.data || [];
  return sheet.filter((row) => canonical(row.page) === path).map((row) => ({
    slot: String(row.slot || 'hero').trim(),
    audience: String(row.audience || '').trim(),
    agent: String(row[AGENT_COLUMN] || row.agent || '').trim(),
    variants: String(row.variants || '').trim(),
  }));
}

/** Each `pzn-slot` section's explicit variant rows and, on tab pages, the tab keys. */
async function loadSlots() {
  const res = await fetch(`${path}.plain.html`, { cache: 'no-store' });
  if (!res.ok) return new Map();
  const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
  const slots = new Map();
  doc.querySelectorAll('[data-pzn-slot]').forEach((section) => {
    const names = [...section.attributes]
      .map((attr) => /^data-pzn-(.+)$/.exec(attr.name)?.[1])
      .filter((name) => name && !['slot', 'fragments', 'decided', 'applied'].includes(name));
    slots.set(section.dataset.pznSlot.trim(), names);
  });
  const tabs = [...doc.querySelectorAll('.tabs.sections a[href^="#"]')]
    .map((link) => decodeURIComponent(link.getAttribute('href').slice(1)));
  if (tabs.length) slots.set('tab', tabs);
  return slots;
}

const sheetVariants = (slot) => rows
  .filter((row) => row.slot === slot)
  .flatMap((row) => row.variants.split(',').map((pair) => pair.split(':').slice(1).join(':').trim()))
  .filter(Boolean);

function renderVisitor() {
  const audiences = [...new Set(rows.map((row) => row.audience).filter(Boolean))];
  field.audience.append(
    createElement('option', { value: '' }, 'Unknown visitor (prospect chain)'),
    ...audiences.map((audience) => createElement('option', { value: audience }, audience)),
  );
  field.audience.addEventListener('change', () => {
    const detail = DETAILS[field.audience.value];
    find('detail').hidden = !homepage || !detail;
    find('detail').querySelector('span').textContent = detail?.label || '';
    field.detail.value = detail?.value || '';
  });
}

function renderSlots(slots) {
  [...slots].forEach(([slot, names]) => {
    const all = [...new Set([...names, ...sheetVariants(slot)])];
    const fixed = all.filter((name) => !name.includes('{'));
    const patterns = all.filter((name) => name.includes('{'));
    const id = `pzn-slot-${slot}`;
    find('slots').append(createElement('label', { class: 'pzn-slot' }, [
      slot,
      createElement('input', {
        'data-slot': slot, list: `${id}-list`, placeholder: 'Conductrics decides',
      }),
      createElement('datalist', { id: `${id}-list` }, fixed.map((name) => createElement('option', { value: name }))),
      patterns.length ? createElement('small', {}, `Patterns: ${patterns.join(', ')}`) : null,
    ]));
  });
}

function renderAgents() {
  find('agents').querySelector('tbody').append(...rows.map((row, i) => createElement('tr', {}, [
    createElement('td', {}, row.slot),
    createElement('td', {}, row.audience || '—'),
    createElement('td', {}, createElement('code', {}, row.agent)),
    createElement('td', {}, row.variants || '—'),
    createElement('td', { 'data-row': i }, ''),
  ])));
  find('agents').hidden = false;
}

function renderTrace(trace) {
  const list = find('result').querySelector('dl');
  const entries = [
    ['Visitor', `${trace.profile || '—'} (${trace.profileSource || 'none'})`],
    ['Consent', trace.consent],
    ['Strategy', (trace.strategy || []).join('\n')],
    ['Experiments', (trace.experiments || []).join('\n')],
    ['Variants', Object.entries(trace.variants || {}).map(([slot, name]) => `${slot}: ${name}`).join('\n')],
    ['Tab', trace.tab],
    ['Missing fragments', (trace.missing || []).join('\n')],
    ['Skipped', trace.skipped],
    ['Error', trace.error],
    ['Time', trace.totalMs !== undefined && `${trace.totalMs} ms`],
  ].filter(([, value]) => value);
  list.replaceChildren(...entries.flatMap(([term, value]) => [
    createElement('dt', {}, term),
    createElement('dd', {}, value),
  ]));
  find('result').hidden = false;
}

const status = (message) => { find('status').textContent = message; };

async function check() {
  status('Checking…');
  try {
    renderTrace(await traceOf(previewUrl()));
    status('');
  } catch (err) {
    status(err.message);
  }
}

// `slot:agent:arm:status` from experiments, `agent:arm:action` from the prospect chain
function outcomes(trace) {
  const found = new Map();
  (trace.experiments || []).forEach((entry) => {
    const [slot, agent, arm, result] = entry.split(':');
    found.set(`${slot}:${agent}`, result === 'no_selection' ? 'no selection' : `${arm} (${result})`);
  });
  (trace.strategy || []).forEach((entry) => {
    const [agent, arm, action] = entry.split(':');
    ['prospect-test', 'prospect-engine'].forEach((slot) => found.set(`${slot}:${agent}`, `${arm} → ${action}`));
  });
  return found;
}

// one audience at a time, since RBC's engine endpoints refuse bursts
async function checkAll() {
  const cells = find('agents').querySelectorAll('[data-row]');
  cells.forEach((cell) => { cell.textContent = '…'; cell.className = ''; });
  const audiences = ['', ...new Set(rows.map((row) => row.audience).filter(Boolean))];
  const checkOne = async (audience) => {
    status(`Checking ${audience || 'unknown visitor'}…`);
    const found = outcomes(await traceOf(previewUrl({ audience, withVariants: false })));
    rows.forEach((row, i) => {
      const result = (row.audience === audience || !row.audience) && found.get(`${row.slot}:${row.agent}`);
      if (!result) return;
      cells[i].textContent = result;
      cells[i].className = result === 'no selection' ? 'pzn-bad' : 'pzn-good';
    });
  };
  try {
    const run = (done, audience) => done.then(() => checkOne(audience));
    await audiences.reduce(run, Promise.resolve());
    cells.forEach((cell) => { if (cell.textContent === '…') cell.textContent = 'not asked'; });
    status('');
  } catch (err) {
    status(err.message);
  }
}

async function init() {
  find('page').textContent = `${path} on ${new URL(WORKER).host}`;
  const [loadedRows, slots] = await Promise.all([loadRows(), loadSlots()]);
  rows = loadedRows;
  if (!rows.length) {
    status('This page has no rows in /pzn-config, so the worker leaves it alone.');
    return;
  }
  renderVisitor();
  renderSlots(slots);
  renderAgents();
  form.hidden = false;
  status('');

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    window.open(previewUrl(), '_blank');
    check();
  });
  field.check.addEventListener('click', check);
  field.copy.addEventListener('click', async () => {
    await navigator.clipboard.writeText(previewUrl().href);
    status('Link copied');
  });
  field.reset.addEventListener('click', () => {
    vid = crypto.randomUUID();
    status('New visitor: Conductrics will pick arms again');
  });
  find('agents').querySelector('[name="check-all"]').addEventListener('click', checkAll);
}

init().catch((err) => status(err.message));
