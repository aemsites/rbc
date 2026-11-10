import { createElement } from '../../utils/dom.js';
import { previewVariants } from '../../utils/pzn-preview.js';

// the preview worker answers for the sheet's `stage-agent` column (RBC's DEV agents)
const WORKER = 'https://rbc-pzn-stage.aem-poc-lab.workers.dev';
const AGENT_COLUMN = 'stage-agent';
const STATE = 'pzn-preview-state';
const STAGE_TAB = 'pzn-stage';

// the extra model value the homepage variants are named after, e.g. nba-cards-{pid}
const DETAILS = {
  nba_cards: { label: 'Card product code', value: 'IAV' },
  mortgageCategory: { label: 'Mortgage category', value: 'MMC_1' },
};

// RBC's cookie names a confirmed prospect; the Prospect Engine's guess is a potential one
const GROUPS = [
  ['', 'Existing clients'],
  ['prospect_', 'Confirmed prospects'],
  ['potential_', 'Potential prospects'],
];
const groupOf = (audience) => (/^(prospect|potential)_/.exec(audience) || [''])[0];
const audienceLabel = (audience) => audience.slice(groupOf(audience).length).replace(/_/g, ' ');

const TEMPLATE = `
  <link rel="stylesheet" href="${window.hlx?.codeBasePath || ''}/tools/pzn-preview/pzn-preview.css">
  <aside class="pzn" aria-label="Personalization preview">
    <header>
      <h1>Personalization</h1>
      <div>
        <button type="button" name="minimize" aria-label="Minimize">–</button>
        <button type="button" name="close" aria-label="Close">×</button>
      </div>
    </header>
    <p class="pzn-current"></p>
    <p class="pzn-status" role="status" aria-live="polite">Loading…</p>
    <form class="pzn-form" hidden>
      <fieldset>
        <legend>Visitor</legend>
        <label>Audience <select name="audience"></select></label>
        <label class="pzn-detail" hidden><span></span> <input name="detail"></label>
        <label>Variant <select name="variant"></select></label>
        <label class="pzn-inline"><input type="checkbox" name="quebec"> Quebec visitor (no consent)</label>
        <label class="pzn-ip" hidden>IP address <input name="ip" inputmode="decimal" autocomplete="off" spellcheck="false"></label>
        <p class="pzn-hint pzn-ip" hidden>Asks the Prospect Engine for this address, skipping the prospect test and gate.</p>
        <p class="pzn-hint">A variant stands in for its agent's pick, so consent and audience rules still apply; unpublished fragments work.</p>
      </fieldset>
      <div class="pzn-actions">
        <button type="submit">Preview on stage</button>
        <button type="button" name="reset">Reset</button>
        <button type="button" name="copy">Copy link</button>
      </div>
      <p class="pzn-hint">Opens this page on the stage worker, the real delivery path, as this visitor. The link carries the visitor, so a copied one decides again when opened.</p>
    </form>
    <section class="pzn-result" hidden>
      <h2>Decision</h2>
      <dl></dl>
    </section>
    <details class="pzn-agents" open hidden>
      <summary>Agents on this page</summary>
      <p class="pzn-hint">From <code>/pzn-config</code>, asked as each audience would be. <em>Not attached</em>: add the agent to Conductrics' Server-Side API deploy target. <em>Not targeted</em>: its targeting doesn't match this audience's traits.</p>
      <div class="pzn-actions">
        <button type="button" name="check-all">Check all audiences</button>
      </div>
      <table>
        <thead><tr><th>Slot</th><th>Audience</th><th>Agent</th><th>Result</th></tr></thead>
        <tbody></tbody>
      </table>
    </details>
    <details class="pzn-express" hidden>
      <summary>Client-side (Express) preview</summary>
      <p class="pzn-hint">For experiences Conductrics' browser script decides on this page. Shows a slot's fragment in this tab; unpublished fragments work.</p>
      <label>Fragment <select name="express-fragment"></select></label>
      <div class="pzn-actions">
        <a class="pzn-button pzn-express-show" href="#">Preview here</a>
        <button type="button" name="express-clear">Clear</button>
      </div>
      <details class="pzn-express-arm">
        <summary>Check a Conductrics arm</summary>
        <p class="pzn-hint">Forces an arm through Conductrics' own preview, to check it shows the right fragment. Agent IDs and arms are in Conductrics.</p>
        <div class="pzn-express-fields">
          <label>Agent ID <input name="express-agent" autocomplete="off" spellcheck="false" placeholder="a-…"></label>
          <label>Arm <input name="express-arm" autocomplete="off" spellcheck="false" placeholder="B"></label>
        </div>
        <div class="pzn-actions">
          <a class="pzn-button pzn-express-preview" href="#">Force arm</a>
        </div>
      </details>
      <p class="pzn-hint pzn-express-status"></p>
    </details>
  </aside>
  <button type="button" class="pzn-pill" name="expand"></button>`;

// rows on these slots steer RBC's prospect chain; they don't fill a section
const RESERVED = ['prospect-test', 'prospect-engine'];

// the worker only asks agents for slots the page has, so the panel offers no others
const onPage = (slot) => RESERVED.includes(slot)
  || (slot === 'tab' ? Boolean(document.querySelector('main .tabs'))
    : [...document.querySelectorAll('main [data-pzn-slot]')].some((s) => s.dataset.pznSlot.trim() === slot));

const canonical = (value) => String(value || '').trim().replace(/(.)\/$/, '$1');
const path = canonical(window.location.pathname);
const homepage = /^(\/fr)?\/personal$/.test(path);

let host;
let root;
let rows = [];

const find = (name) => root.querySelector(`.pzn-${name}`);
const field = () => find('form').elements;
const status = (message) => { find('status').textContent = message; };

function readState() {
  try {
    return JSON.parse(sessionStorage.getItem(STATE)) || {};
  } catch {
    return {};
  }
}

function saveState(state) {
  try {
    sessionStorage.setItem(STATE, JSON.stringify(state));
  } catch {
    // the form just won't remember its visitor after the reload
  }
}

/** The query the worker reads to pretend to be this audience, as the testing plan describes. */
function visitorQuery(audience, detail) {
  if (!audience) return {};
  const segment = audienceLabel(audience).replace(/ /g, '-');
  if (groupOf(audience) === 'potential_') return { segment: `${segment}-p` };
  if (groupOf(audience) === 'prospect_') return { segment };
  if (!homepage) return { segment: `${segment}-c` };
  const value = detail || DETAILS[audience]?.value;
  const models = {
    nba_cards: `HqHFUELLCdXm:nba_cards,nba_cards:${value}`,
    nba_investments: 'HqHFUELLCdXm:nba_investments,BeIHCgQcdhxs:fs',
    mortgageCategory: `HqHFUELLCdXm:mortgageCategory,mortgageCategory:${value}`,
  };
  return { model: models[audience] || `HqHFUELLCdXm:default,AGrQuIjdEunH:${segment}` };
}

function visitor() {
  const {
    audience, detail, variant, quebec, ip,
  } = field();
  return {
    audience: audience.value,
    detail: detail.value.trim(),
    variant: variant.value,
    quebec: quebec.checked,
    ip: ip.value.trim(),
  };
}

// the model values a variant name can use, as the worker's mappers set them
function templateVars(audience, detail) {
  const value = detail.toLowerCase();
  return {
    segment: audienceLabel(audience).replace(/ /g, '-'),
    pid: value.slice(0, 3),
    mmc: value.replace(/_/g, '-'),
  };
}

/** `B: student, C: {segment}-offer` → [['B', 'student'], ['C', 'student-offer']]. */
function armsOf(row, vars) {
  return row.variants.split(',').map((pair) => {
    const [arm, ...rest] = pair.split(':');
    const name = rest.join(':').trim().replace(/\{(\w+)\}/g, (_, key) => vars[key] || `{${key}}`);
    return [arm.trim(), name];
  }).filter(([arm, name]) => arm && name);
}

const hasEngine = () => rows.some((row) => row.slot === 'prospect-engine');

/** A query string that keeps `:` and `,` readable, e.g. `pzn-variant=*:prospect,tab:student`. */
function readableQuery(entries) {
  const encode = (value) => encodeURIComponent(value).replace(/%3A/gi, ':').replace(/%2C/gi, ',');
  return entries.map(([key, value]) => `${encode(key)}=${encode(value)}`).join('&');
}

/**
 * The stage worker URL for this visitor; `pzn-ip` makes the worker ask the Prospect Engine, and a
 * variant (`agent:arm`) stands in for that agent's pick through Conductrics' preview override.
 */
function workerUrl({
  audience, detail, quebec, ip, variant,
}) {
  const entries = [
    ['pzn-vid', readState().vid || crypto.randomUUID()],
    ...Object.entries(visitorQuery(audience, detail)).map(([key, value]) => [`pzn-${key}`, value]),
    ...(quebec ? [['pzn-region', 'QC']] : []),
    ...(ip && !audience && hasEngine() ? [['pzn-ip', ip]] : []),
    ...(variant ? [['c-conductrics-preview', btoa(variant)]] : []),
  ];
  return `${WORKER}${path}?${readableQuery(entries)}`;
}

/**
 * Whether the worker could ask this row's agent for this visitor: rows without an audience serve
 * everyone; an unknown visitor goes through the prospect chain, and with an IP may come out of
 * the Prospect Engine as a potential prospect.
 */
function servesVisitor(row, audience, ip) {
  if (RESERVED.includes(row.slot)) return !audience;
  if (!row.audiences.length || row.audiences.includes(audience)) return true;
  return !audience && Boolean(ip) && hasEngine()
    && row.audiences.some((a) => groupOf(a) === 'potential_');
}

/**
 * The agents on this page that serve this visitor, grouped by row, each arm valued `agent:arm`. A
 * pick stands in for that agent's choice; the worker's own rules (consent, the Prospect Engine's
 * answer) still decide whether it applies.
 */
function renderVariants(selected) {
  const {
    audience, detail, variant, ip,
  } = field();
  const groups = rows.filter((row) => onPage(row.slot) && row.agent && row.variants
    && servesVisitor(row, audience.value, ip.value.trim())).map((row) => {
    // a row's own audience fills its {segment}; the visitor's, if the row serves several
    const who = [audience.value].find((a) => row.audiences.includes(a))
      || (row.audiences.length === 1 && row.audiences[0]) || '';
    const arms = armsOf(row, templateVars(who, detail.value.trim() || DETAILS[who]?.value || ''));
    const label = `${row.slot} · ${row.audiences.join(', ') || 'everyone'}`;
    return { label, options: arms.map(([arm, name]) => [`${row.agent}:${arm}`, `${arm}: ${name}`]) };
  }).filter((group) => group.options.length);
  const values = groups.flatMap((group) => group.options.map(([value]) => value));
  variant.replaceChildren(
    createElement('option', { value: '' }, 'As Conductrics decides'),
    ...groups.map(({ label, options }) => createElement('optgroup', { label }, options
      .map(([value, text]) => createElement('option', { value }, text)))),
  );
  variant.value = values.includes(selected) ? selected : '';
}

async function traceOf(url) {
  // RBC's tag manager wraps fetch and calls .split on the first argument, so pass a string
  const res = await fetch(url, { cache: 'no-store' });
  const header = res.headers.get('x-pzn-trace');
  if (!header) throw new Error(`No trace from the stage worker (${res.status})`);
  return JSON.parse(header);
}

async function loadRows() {
  const res = await fetch('/pzn-config.json', { cache: 'no-store' });
  if (!res.ok) throw new Error(`/pzn-config.json returned ${res.status}`);
  const json = await res.json();
  const sheet = Array.isArray(json.data) ? json.data : json.data?.data || [];
  // a row's `page` can list several paths, e.g. a page and its French counterpart
  const pagesOf = (row) => String(row.page || '').split(',').map(canonical);
  return sheet.filter((row) => pagesOf(row).includes(path)).map((row) => ({
    slot: String(row.slot || 'hero').trim(),
    // a row can serve several audiences, e.g. confirmed and potential prospects alike
    audiences: String(row.audience || '').split(',').map((a) => a.trim()).filter(Boolean),
    agent: String(row[AGENT_COLUMN] || row.agent || '').trim(),
    variants: String(row.variants || '').trim(),
  }));
}

function renderVisitor(state) {
  const {
    audience, detail, quebec, ip,
  } = field();
  const audiences = [...new Set(rows.flatMap((row) => row.audiences))];
  audience.append(
    createElement('option', { value: '' }, 'Unknown visitor (prospect chain)'),
    ...GROUPS.flatMap(([prefix, label]) => {
      const names = audiences.filter((name) => groupOf(name) === prefix);
      return names.length ? [createElement('optgroup', { label }, names
        .map((name) => createElement('option', { value: name }, audienceLabel(name))))] : [];
    }),
  );
  const showDetail = () => {
    const extra = DETAILS[audience.value];
    find('detail').hidden = !homepage || !extra;
    find('detail').querySelector('span').textContent = extra?.label || '';
    return extra;
  };
  // a known audience never reaches the Prospect Engine, so an IP only applies to unknown visitors
  const showIp = () => root.querySelectorAll('.pzn-ip').forEach((el) => {
    el.hidden = Boolean(audience.value) || !hasEngine();
  });
  audience.addEventListener('change', () => {
    detail.value = showDetail()?.value || '';
    showIp();
    renderVariants();
  });
  detail.addEventListener('input', () => renderVariants(field().variant.value));
  ip.addEventListener('input', () => renderVariants(field().variant.value));
  audience.value = audiences.includes(state.audience) ? state.audience : '';
  showDetail();
  showIp();
  detail.value = state.detail || DETAILS[audience.value]?.value || '';
  quebec.checked = Boolean(state.quebec);
  ip.value = state.ip || '';
  renderVariants(state.variant);
}

function renderAgents() {
  find('agents').querySelector('tbody').append(...rows.map((row, i) => createElement('tr', {}, [
    createElement('td', {}, row.slot),
    // breaks long audiences at their underscores, not mid-word
    createElement('td', {}, row.audiences.join(', ').replace(/_/g, '_\u200b') || '—'),
    createElement('td', {}, createElement('code', {}, row.agent)),
    onPage(row.slot)
      ? createElement('td', { 'data-row': i }, '')
      : createElement('td', { class: 'pzn-muted' }, 'slot not on this page'),
  ])));
  find('agents').hidden = false;
}

// the worker's `consent` is RBC's result code, which reads `0` with or without consent
function consentOf(trace) {
  if (typeof trace.consented !== 'boolean') return trace.consent;
  return `${trace.consented ? 'given' : 'not given'}${trace.region ? ` · region ${trace.region}` : ''}`;
}

function renderTrace(trace) {
  if (!trace) return;
  const entries = [
    ['Visitor', `${trace.profile || '—'} (${trace.profileSource || 'none'})`],
    ['Consent', consentOf(trace)],
    ['Calls', (trace.stages || []).map(({ name, status: result, ms }) => `${name}: ${result} (${ms} ms)`).join('\n')],
    ['Strategy', (trace.strategy || []).join('\n')],
    ['Experiments', (trace.experiments || []).join('\n')],
    ['Skipped', trace.skipped],
    ['Error', trace.error],
  ].filter(([, value]) => value);
  find('result').querySelector('dl').replaceChildren(...entries.flatMap(([term, value]) => [
    createElement('dt', {}, term),
    createElement('dd', {}, value),
  ]));
  find('result').hidden = false;
}

function renderCurrent() {
  const params = new URLSearchParams(window.location.search);
  const variants = [...previewVariants(params)];
  const summary = variants.map(([slot, name]) => `${slot}: ${name}`).join(', ');
  root.querySelector('.pzn-pill').textContent = params.has('pzn-variant')
    ? `Personalization · ${summary || 'defaults'}`
    : 'Personalization';
  if (!params.has('pzn-variant')) {
    find('current').textContent = 'Showing the page as authored.';
    return;
  }
  find('current').textContent = variants.length
    ? `Previewing ${summary}`
    : 'Previewing the defaults: no variant for this visitor.';
  const missing = [...document.querySelectorAll('[data-pzn-missing]')].map((s) => s.dataset.pznMissing);
  if (missing.length) find('current').append(createElement('strong', {}, ` Missing: ${missing.join(', ')}`));
}

// where Conductrics' browser script keeps the arms its preview forces, for the rest of the tab
const EXPRESS_SELS = 'c-conductrics-sels';

function expressForced() {
  try {
    return sessionStorage.getItem(EXPRESS_SELS) || '';
  } catch {
    return '';
  }
}

/** This tab's URL with `key` set to `value`, other params kept. */
function hereWith(key, value) {
  const params = [...new URLSearchParams(window.location.search)].filter(([k]) => k !== key);
  return `${window.location.pathname}?${readableQuery([...params, [key, value]])}${window.location.hash}`;
}

// section attributes the slots carry that aren't variants
const NOT_VARIANTS = ['slot', 'fragments', 'decided', 'applied', 'missing'];

/** Each slot's variants on this page, from its `pzn-<variant>` metadata, as `slot:variant`. */
function slotFragments() {
  return [...document.querySelectorAll('main [data-pzn-slot]')].flatMap((section) => {
    const slot = section.dataset.pznSlot.trim();
    return [...section.attributes]
      .map((attr) => /^data-pzn-(.+)$/.exec(attr.name)?.[1])
      .filter((variant) => variant && !NOT_VARIANTS.includes(variant))
      .map((variant) => `${slot}:${variant}`);
  });
}

function showExpressStatus() {
  if (!host?.isConnected) return;
  const forced = expressForced();
  const shown = [...document.querySelectorAll('main [data-pzn-slot][data-pzn-applied]')]
    .map((s) => `${s.dataset.pznSlot}: ${s.dataset.pznApplied.split('/').pop()}`);
  find('express-status').textContent = forced
    ? `Forcing ${forced}. ${shown.length ? `Showing ${shown.join(', ')}.` : 'No slot shows a variant yet.'}`
    : 'No arm forced.';
}

/**
 * Conductrics' browser-side preview, for pages whose slots name their fragments: Express can only
 * fill those (`utils/pzn.js`); slots that name a folder are the worker's.
 */
function renderExpress() {
  if (!slotFragments().length) return;
  const fragment = root.querySelector('[name="express-fragment"]');
  const show = find('express-show');
  const agent = root.querySelector('[name="express-agent"]');
  const arm = root.querySelector('[name="express-arm"]');
  const force = find('express-preview');
  const shown = new URLSearchParams(window.location.search).get('pzn-variant') || '';
  fragment.append(
    createElement('option', { value: '' }, 'Choose a fragment'),
    ...slotFragments().map((value) => createElement('option', { value }, value.replace(':', ' · '))),
  );
  fragment.value = slotFragments().includes(shown) ? shown : '';
  const [forcedAgent = '', forcedArm = ''] = expressForced().split(':');
  agent.value = forcedAgent;
  arm.value = forcedArm;
  const update = () => {
    show.href = fragment.value ? hereWith('pzn-variant', fragment.value) : '#';
    const [a, b] = [agent.value.trim(), arm.value.trim().toUpperCase()];
    force.href = a && b ? hereWith('c-conductrics-preview', btoa(`${a}:${b}`)) : '#';
  };
  fragment.addEventListener('change', update);
  [agent, arm].forEach((input) => input.addEventListener('input', update));
  [show, force].forEach((link) => link.addEventListener('click', (event) => {
    if (link.getAttribute('href') === '#') event.preventDefault();
  }));
  root.querySelector('[name="express-clear"]').addEventListener('click', () => {
    try {
      sessionStorage.removeItem(EXPRESS_SELS);
    } catch {
      // nothing forced to clear
    }
    const url = new URL(window.location.href);
    ['c-conductrics-preview', 'pzn-variant'].forEach((key) => url.searchParams.delete(key));
    window.location.assign(url);
  });
  update();
  find('express').hidden = false;
  find('express').open = !rows.length || Boolean(expressForced() || shown);
  find('express-arm').open = Boolean(expressForced());
  showExpressStatus();
  // Express decides after the page loads, so the slots settle a little later
  window.addEventListener('pzn:fragment', () => setTimeout(showExpressStatus, 1000));
  setTimeout(showExpressStatus, 2500);
}

/** Opens this visitor on the stage worker and shows its decision here. */
async function preview(event) {
  event.preventDefault();
  const who = visitor();
  const url = workerUrl(who);
  saveState({ ...readState(), ...who });
  // opened in the click, so no popup blocker stops it; named, so every preview reuses one tab
  window.open(url, STAGE_TAB);
  status('Deciding…');
  try {
    renderTrace(await traceOf(url));
    status('');
  } catch (err) {
    status(err.message);
  }
}

// Conductrics logs a request-wide miss only when the agents aren't on the deploy target
const NOT_ATTACHED = 'not attached';
const NOT_TARGETED = 'not targeted';

// `slot:agent:arm:status` from experiments, `agent:arm:action` from the prospect chain
function outcomes(trace) {
  const found = new Map();
  const unattached = (trace.conductrics || [])
    .some((entry) => entry.log?.some((message) => /associations/.test(message)));
  (trace.experiments || []).forEach((entry) => {
    const [slot, agent, arm, result] = entry.split(':');
    const missed = unattached ? NOT_ATTACHED : NOT_TARGETED;
    found.set(`${slot}:${agent}`, result === 'no_selection' ? missed : `${arm} (${result})`);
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
  const audiences = ['', ...new Set(rows.flatMap((row) => row.audiences))];
  const checkOne = async (audience) => {
    status(`Checking ${audience || 'unknown visitor'}…`);
    const found = outcomes(await traceOf(workerUrl({ audience })));
    rows.forEach((row, i) => {
      const cell = find('agents').querySelector(`[data-row="${i}"]`);
      const result = (row.audiences.includes(audience) || !row.audiences.length)
        && found.get(`${row.slot}:${row.agent}`);
      if (!cell || !result) return;
      cell.textContent = result;
      cell.className = { [NOT_ATTACHED]: 'pzn-bad', [NOT_TARGETED]: 'pzn-warn' }[result] || 'pzn-good';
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

async function render() {
  const state = readState();
  if (!state.vid) saveState({ ...state, vid: crypto.randomUUID() });
  renderCurrent();
  rows = await loadRows();
  renderExpress();
  if (!rows.length) {
    status('This page has no rows in /pzn-config, so the stage worker doesn\'t personalize it.');
    return;
  }
  renderVisitor(state);
  renderAgents();
  find('form').hidden = false;
  status('');

  find('form').addEventListener('submit', preview);
  field().reset.addEventListener('click', () => {
    saveState({ vid: crypto.randomUUID() });
    const url = new URL(window.location.href);
    url.searchParams.delete('pzn-variant');
    window.location.assign(url);
  });
  field().copy.addEventListener('click', async () => {
    await navigator.clipboard.writeText(workerUrl(visitor()));
    status('Stage link copied');
  });
  root.querySelector('[name="check-all"]').addEventListener('click', checkAll);
}

// minimized, the panel is a pill that keeps the preview one click away
function minimize(on) {
  host.toggleAttribute('data-minimized', on);
  saveState({ ...readState(), minimized: on });
}

/** Shows or hides the panel, expanding it if minimized; returns whether it's now open. */
export default function toggle() {
  if (host?.isConnected && host.hasAttribute('data-minimized')) {
    minimize(false);
    return true;
  }
  if (host?.isConnected) {
    host.remove();
    return false;
  }
  host = createElement('div', { id: 'pzn-preview' });
  root = host.attachShadow({ mode: 'open' });
  root.innerHTML = TEMPLATE;
  if (readState().minimized) host.setAttribute('data-minimized', '');
  root.querySelector('[name="minimize"]').addEventListener('click', () => minimize(true));
  root.querySelector('[name="expand"]').addEventListener('click', () => minimize(false));
  root.querySelector('[name="close"]').addEventListener('click', () => {
    host.remove();
    try {
      sessionStorage.removeItem('pzn-preview-open');
    } catch {
      // nothing to forget
    }
  });
  document.body.append(host);
  render().catch((err) => status(err.message));
  return true;
}
