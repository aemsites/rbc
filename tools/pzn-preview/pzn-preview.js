import { createElement } from '../../utils/dom.js';
import { previewVariants } from '../../utils/pzn-preview.js';
import { ownedSlot } from '../../utils/pzn-slots.js';
import { marketRoot } from '../../utils/locale.js';

// each site previews on the stage worker that fronts its content, answering for the sheet's
// `stage-agent` column (RBC's DEV agents); RBC's sites sync this code, so it picks by host
const WORKERS = [
  [/--crw0-nonprod--rbc\./, 'https://dxp-qa.sterbcroyalbank.com'],
  [/--rbc--aemsites\.|^localhost$/, 'https://rbc-pzn-stage.aem-poc-lab.workers.dev'],
];
// RBC's prod site (crw0) has none: production workers ignore test parameters by design
const WORKER = WORKERS.find(([host]) => host.test(window.location.hostname))?.[1];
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
        <button type="button" name="theme"></button>
        <button type="button" name="minimize" aria-label="Minimize">–</button>
        <button type="button" name="close" aria-label="Close">×</button>
      </div>
    </header>
    <p class="pzn-current"></p>
    <p class="pzn-status" role="status" aria-live="polite" data-tone="busy">Loading…</p>
    <div class="pzn-tabs" role="tablist" aria-label="Preview with" hidden>
      <button type="button" role="tab" id="pzn-tab-server" aria-controls="pzn-server" data-tab="server" hidden>Server side</button>
      <button type="button" role="tab" id="pzn-tab-static" aria-controls="pzn-static" data-tab="static" hidden>Static</button>
      <button type="button" role="tab" id="pzn-tab-express" aria-controls="pzn-express" data-tab="express" hidden>Express</button>
    </div>
    <label class="pzn-date">Preview date <input type="date" name="preview-date"></label>
    <p class="pzn-hint pzn-date-hint">Shows offer countdowns as on this day; empty is today. Used by Static and Server side.</p>
    <div class="pzn-server" id="pzn-server" role="tabpanel" aria-labelledby="pzn-tab-server" hidden>
      <form class="pzn-form">
        <fieldset>
          <legend>Visitor</legend>
          <label>Audience <select name="audience"></select></label>
          <label class="pzn-detail" hidden><span></span> <input name="detail"></label>
          <label>Variant <select name="variant"></select></label>
          <p class="pzn-hint">A variant stands in for its agent's pick, so consent and audience rules still apply; unpublished fragments work.</p>
          <div class="pzn-row">
            <label class="pzn-inline"><input type="checkbox" name="quebec"> Quebec visitor (no consent)</label>
            <label class="pzn-ip" hidden>IP address <input name="ip" inputmode="decimal" autocomplete="off" spellcheck="false" placeholder="e.g. 142.245.193.4"></label>
          </div>
          <p class="pzn-hint pzn-ip" hidden>Asks the Prospect Engine for this address, skipping the prospect test and gate.</p>
        </fieldset>
        <div class="pzn-actions pzn-primary">
          <button type="submit">Preview on stage</button>
          <button type="button" name="reset">Reset</button>
          <button type="button" name="copy" aria-live="polite">Copy link</button>
        </div>
        <p class="pzn-hint">Opens the page on the stage worker in another tab, as this visitor. A copied link decides again when opened.</p>
      </form>
      <section class="pzn-result" hidden>
        <h2>Decision</h2>
        <p class="pzn-who"></p>
        <div class="pzn-budget">
          <div class="pzn-budget-bar"></div>
          <p class="pzn-budget-total"></p>
        </div>
        <ul class="pzn-calls"></ul>
        <dl></dl>
        <div class="pzn-actions">
          <button type="button" name="copy-decision" aria-live="polite">Copy for bug report</button>
        </div>
      </section>
      <details class="pzn-agents" hidden>
        <summary>Agents on this page</summary>
        <p class="pzn-hint">From <code>/ca/pzn-config</code>, asked as each audience would be. <em>Not attached</em>: add the agent to Conductrics' Server-Side API deploy target. <em>Not targeted</em>: its targeting doesn't match this audience's traits.</p>
        <div class="pzn-actions">
          <button type="button" name="check-all">Check all audiences</button>
        </div>
        <table>
          <thead><tr><th>Slot</th><th>Audience</th><th>Agent</th><th>Result</th></tr></thead>
          <tbody></tbody>
        </table>
      </details>
    </div>
    <div class="pzn-static" id="pzn-static" role="tabpanel" aria-labelledby="pzn-tab-static" hidden>
      <p class="pzn-hint">Loads fragments straight into this page, with no worker and no decision, whether the worker or Express would fill the slot. Works on branch URLs with code changes and with unpublished fragments; audience and consent don't apply.</p>
      <div class="pzn-static-slots"></div>
      <div class="pzn-actions">
        <a class="pzn-button pzn-static-show" href="#">Show here</a>
        <button type="button" name="static-clear">Clear</button>
      </div>
    </div>
    <div class="pzn-express" id="pzn-express" role="tabpanel" aria-labelledby="pzn-tab-express" hidden>
      <p class="pzn-hint">For experiences Conductrics' browser script decides, such as the savings-accounts hero. Forces an arm through Conductrics' own preview, to check it fires the right fragment. Agent IDs and arms are in Conductrics; RBC's agents only run on <code>main</code>'s <code>.page</code> and RBC's hosts.</p>
      <div class="pzn-express-fields">
        <label>Agent ID <input name="express-agent" autocomplete="off" spellcheck="false" placeholder="a-…"></label>
        <label>Arm <input name="express-arm" autocomplete="off" spellcheck="false" placeholder="B"></label>
      </div>
      <div class="pzn-actions">
        <a class="pzn-button pzn-express-preview" href="#">Force arm</a>
        <button type="button" name="express-clear">Clear</button>
      </div>
      <p class="pzn-hint pzn-express-status"></p>
    </div>
    <details class="pzn-slots" open hidden>
      <summary>Slots on this page</summary>
      <ul class="pzn-slot-list"></ul>
      <p class="pzn-hint pzn-unslotted" hidden></p>
    </details>
  </aside>
  <button type="button" class="pzn-pill" name="expand"></button>`;

// rows on these slots steer RBC's prospect chain; they don't fill a section
const RESERVED = ['prospect-test', 'prospect-engine'];

// only section tabs can be preselected; the worker reads their rows like tabs.js does
const SECTION_TABS = 'main .tabs.sections';

// the worker only asks agents for slots the page has, so the panel offers no others
const onPage = (slot) => RESERVED.includes(slot)
  || (slot === 'tab' ? Boolean(document.querySelector(SECTION_TABS))
    : [...document.querySelectorAll('main [data-pzn-slot]')].some((s) => s.dataset.pznSlot.trim() === slot));

const canonical = (value) => String(value || '').trim().replace(/(.)\/$/, '$1');
const path = canonical(window.location.pathname);
const homepage = /^\/ca\/(?:en|fr)\/personal$/.test(path);

let host;
let root;
let rows = [];

let lastDecision = '';

const find = (name) => root.querySelector(`.pzn-${name}`);
// the day offer countdowns are shown as of (`?countdown-date`, utils/offers.js); empty is today
const previewDate = () => root.querySelector('[name="preview-date"]')?.value || '';
const field = () => find('form').elements;
/** The panel's message line; `tone` is busy or error, or nothing for plain information. */
const status = (message, tone = '') => {
  find('status').textContent = message;
  if (tone) find('status').dataset.tone = tone;
  else delete find('status').dataset.tone;
};

const CHECK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg>';

/** Copies text and briefly turns the button into a checked "Copied", keeping its width. */
async function copy(button, text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch (err) {
    status(`Couldn't copy: ${err.message}`, 'error');
    return;
  }
  button.dataset.label ??= button.textContent;
  button.style.minWidth = `${button.offsetWidth}px`;
  button.innerHTML = `${CHECK}Copied`;
  button.dataset.copied = '';
  clearTimeout(button.copiedTimer);
  button.copiedTimer = setTimeout(() => {
    button.textContent = button.dataset.label;
    delete button.dataset.copied;
  }, 2000);
}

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
    ...(previewDate() ? [['countdown-date', previewDate()]] : []),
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
  const url = `${marketRoot()}/pzn-config.json`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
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

// section attributes the slots carry that aren't variants
const NOT_VARIANTS = ['slot', 'fragments', 'decided', 'applied', 'missing'];

/** The page's slots: explicit `pzn-<variant>` rows, a `pzn-fragments` folder, or both. */
function pageSlots() {
  return [...document.querySelectorAll('main [data-pzn-slot]')].map((el) => {
    const variants = Object.fromEntries([...el.attributes]
      .map((attr) => [/^data-pzn-(.+)$/.exec(attr.name)?.[1], attr.value.trim()])
      .filter(([variant]) => variant && !NOT_VARIANTS.includes(variant)));
    const folder = el.dataset.pznFragments?.trim().replace(/\/$/, '');
    return {
      name: el.dataset.pznSlot.trim(), el, variants, folder,
    };
  });
}

// the prospect chain's actions that hand over to the next step rather than name a banner
const NOT_BANNERS = ['next', 'engine'];

/**
 * The variants a slot can show: its own `pzn-<variant>` rows and, for a folder, every name the
 * sheet's rows for it (or the prospect test's banners) can produce, e.g. `senior-feature-driven`.
 */
function variantsFor({ name, variants, folder }) {
  const named = Object.keys(variants);
  if (!folder) return named;
  const fromSheet = rows.filter((row) => [name, 'prospect-test'].includes(row.slot) && row.variants)
    .flatMap((row) => (row.audiences.length ? row.audiences : ['']).flatMap((audience) => armsOf(
      row,
      templateVars(audience, DETAILS[audience]?.value || ''),
    ).map(([, variant]) => variant)))
    .filter((variant) => !NOT_BANNERS.includes(variant) && !variant.includes('{'));
  return [...new Set([...named, ...fromSheet])];
}

// what a decision put in a slot, the way the worker resolves it (`fragmentPath`)
function slotOutcome({ name, variants, folder }, trace) {
  const variant = trace.variants?.[name] || trace.variants?.['*'];
  if (!variant) return ['default', ''];
  const fragment = variants[variant] || (folder ? `${folder}/${variant}` : '');
  if (!fragment || trace.missing?.includes(fragment)) {
    return [`no ${variant} fragment, shows default`, 'pzn-warn', fragment];
  }
  return [`→ ${variant}`, 'pzn-good', fragment];
}

/**
 * Scrolls the window to a slot and rings it for a moment. The ring is its own box over the page:
 * styling the slot itself would sit under a carousel's transformed slides, and scrollIntoView
 * would also scroll the carousel's overflow-hidden track and leave it shifted.
 */
function point(el) {
  const onScreen = (node) => {
    const { left, right } = node.getBoundingClientRect();
    return right > 0 && left < window.innerWidth;
  };
  // a carousel slide waiting off to the side gets the box that holds it ringed instead
  let target = el;
  while (target.parentElement && !onScreen(target)) target = target.parentElement;
  const rect = target.getBoundingClientRect();
  const left = Math.max(0, rect.left);
  const ring = createElement('div', { 'aria-hidden': 'true' });
  Object.assign(ring.style, {
    position: 'absolute',
    zIndex: 2147482999,
    top: `${rect.top + window.scrollY}px`,
    left: `${left + window.scrollX}px`,
    width: `${Math.min(rect.right, document.documentElement.clientWidth) - left}px`,
    height: `${rect.height}px`,
    boxSizing: 'border-box',
    border: '3px solid #ffd200',
    boxShadow: '0 0 0 3px rgb(0 0 0 / 35%)',
    pointerEvents: 'none',
  });
  document.body.append(ring);
  const smooth = window.matchMedia('(prefers-reduced-motion: no-preference)').matches;
  window.scrollTo({
    top: window.scrollY + rect.top - Math.max(0, (window.innerHeight - rect.height) / 2),
    behavior: smooth ? 'smooth' : 'auto',
  });
  const frames = [{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }];
  const fade = ring.animate(frames, { duration: 2400 });
  fade.onfinish = () => ring.remove();
}

// fragments live in the site's DA content; a folder opens its listing, a fragment its editor
const DA = 'https://da.live';
const DA_SITE = '/aemsites/rbc';
const daLink = (text, href) => createElement('a', { href, target: '_blank', rel: 'noopener' }, text);
const between = (nodes, separator) => nodes.flatMap((node, i) => (i ? [separator, node] : [node]));

/** A slot's fragments and folder, each linked to DA. */
function slotAbout({ variants, folder }) {
  const parts = [
    ...(Object.keys(variants).length ? [between(Object.entries(variants)
      .map(([variant, fragment]) => daLink(variant, `${DA}/edit#${DA_SITE}${fragment}`)), ', ')] : []),
    ...(folder ? [['folder ', daLink(folder, `${DA}/#${DA_SITE}${folder}`)]] : []),
  ];
  return parts.length ? between(parts, ' · ').flat() : 'no fragments named';
}

/** The page's slots, what can fill each and, after a preview, what the decision put there. */
function renderSlots(trace) {
  // the worker preselects a tab for a sheet `tab` row, or a Help me choose visitor on pages
  // that have that tab (decide.js), as tabs.js matches keys
  const helpMeChoose = [...document.querySelectorAll(`${SECTION_TABS} [data-opens]`)]
    .some((el) => [el.dataset.opens, ...(el.dataset.activatedBy || '').split(',')].includes('help-me-choose'));
  const tabs = (rows.some((row) => row.slot === 'tab') || helpMeChoose)
    && document.querySelector(SECTION_TABS);
  const tabNames = [...new Set([...document.querySelectorAll(`${SECTION_TABS} [data-opens]`)]
    .map((el) => el.dataset.opens))];
  const slots = [
    ...pageSlots().map((slot) => ({
      ...slot,
      about: slotAbout(slot),
      outcome: () => slotOutcome(slot, trace),
    })),
    ...(tabs ? [{
      name: 'tab',
      el: tabs,
      about: `tabs ${tabNames.join(', ')}`,
      outcome: () => {
        if (trace.tab) return [`→ ${trace.tab}`, 'pzn-good'];
        const asked = trace.variants?.tab;
        return asked ? [`no tab for "${asked}", shows default`, 'pzn-warn'] : ['default', ''];
      },
    }] : []),
  ];
  find('slot-list').replaceChildren(...slots.map((slot) => {
    const [text, tone, title] = trace ? slot.outcome() : [];
    const name = createElement('button', { type: 'button', title: 'Show on the page' }, slot.name);
    name.addEventListener('click', () => point(slot.el));
    return createElement('li', {}, [
      name,
      createElement('span', { class: `pzn-slot-outcome ${tone || ''}`, ...(title && { title }) }, text || ''),
      createElement('span', { class: 'pzn-slot-about' }, slot.about),
    ]);
  }));
  const unslotted = [...new Set(rows.map((row) => row.slot))]
    .filter((slot) => !onPage(slot));
  const warn = find('unslotted');
  warn.hidden = !unslotted.length;
  warn.textContent = `/ca/pzn-config has rows for ${unslotted.join(', ')}, but this page has no such slot, so they never apply.`;
  find('slots').hidden = !slots.length && !unslotted.length;
}

// the worker's `consent` is RBC's result code, which reads `0` with or without consent
function consentOf(trace) {
  if (typeof trace.consented !== 'boolean') return trace.consent;
  return `${trace.consented ? 'given' : 'not given'}${trace.region ? ` · region ${trace.region}` : ''}`;
}

// the worker gives all of a page's outside calls one second between them
const BUDGET_MS = 1000;
const CALLS = { rules: 'Rules Engine', 'prospect-engine': 'Prospect Engine', conductrics: 'Conductrics' };
const failed = (result) => /^(budget|timeout|exception|http_)/.test(result);

/** The calls a decision made, as one bar sized to the worker's budget, and a line per call. */
function renderCalls(stages) {
  const total = stages.reduce((sum, { ms }) => sum + ms, 0);
  const bar = find('result').querySelector('.pzn-budget-bar');
  bar.replaceChildren(...stages.filter(({ ms }) => ms > 0).map(({ name, status: result, ms }) => {
    const segment = createElement('span', { title: `${CALLS[name] || name}: ${result}, ${ms} ms` });
    segment.style.width = `${Math.min(100, (ms / BUDGET_MS) * 100)}%`;
    if (failed(result)) segment.dataset.failed = '';
    return segment;
  }));
  find('result').querySelector('.pzn-budget').hidden = !stages.length;
  find('result').querySelector('.pzn-budget-total').textContent = `${total} ms of the ${BUDGET_MS / 1000} s budget`;
  find('result').querySelector('.pzn-calls').replaceChildren(...stages.map(({ name, status: result, ms }) => createElement(
    'li',
    failed(result) ? { 'data-failed': '' } : {},
    [
      createElement('span', {}, CALLS[name] || name),
      createElement('span', {}, result),
      createElement('span', {}, `${ms} ms`),
    ],
  )));
}

// where the worker got the visitor's profile, in words
const SOURCES = {
  forced: 'as set in this panel',
  rules: 'from the Rules Engine',
  traits: 'from the traits cookie',
  session: 'remembered from this session',
  strategy: 'through the prospect chain',
};

function renderTrace(trace) {
  if (!trace) return;
  find('result').querySelector('.pzn-who').replaceChildren(
    createElement('strong', {}, trace.profile || 'No profile'),
    ` ${SOURCES[trace.profileSource] || trace.profileSource || ''}`,
    createElement('span', {}, `Consent ${consentOf(trace) || 'unknown'}`),
  );
  renderCalls(trace.stages || []);
  renderSlots(trace);
  const entries = [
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
  find('current').toggleAttribute('data-previewing', params.has('pzn-variant'));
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

/** This tab's URL with each key set to its value (or dropped when empty), other params kept. */
function hereWith(changes) {
  const params = [...new URLSearchParams(window.location.search)].filter(([k]) => !(k in changes));
  const set = Object.entries(changes).filter(([, value]) => value);
  return `${window.location.pathname}?${readableQuery([...params, ...set])}${window.location.hash}`;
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

// what `?pzn-variant` shows in this tab, shaped like a worker trace so the slots list can read it
function shownTrace() {
  const shown = previewVariants(new URLSearchParams(window.location.search));
  if (!shown.size) return undefined;
  const key = shown.get('tab');
  const tab = key && [...document.querySelectorAll(`${SECTION_TABS} [data-opens]`)]
    .find((el) => el.dataset.opens === key || (el.dataset.activatedBy || '').split(',').includes(key));
  return {
    variants: Object.fromEntries(shown),
    missing: [...document.querySelectorAll('main [data-pzn-missing]')].map((s) => s.dataset.pznMissing),
    ...(tab && { tab: tab.dataset.opens }),
  };
}

// a link stays inert until its fields make a URL
function inert(link) {
  link.addEventListener('click', (event) => {
    if (link.getAttribute('href') === '#') event.preventDefault();
  });
}

/** Static: puts fragments in this tab through `?pzn-variant` (`utils/pzn-preview.js`). */
function renderStatic() {
  const tabs = [...new Set([...document.querySelectorAll(`${SECTION_TABS} [data-opens]`)]
    .map((el) => el.dataset.opens))];
  const pickers = [
    ...pageSlots().map((slot) => [slot.name, variantsFor(slot)]),
    ...(tabs.length ? [['tab', tabs]] : []),
  ].filter(([, options]) => options.length);
  if (!pickers.length) return false;
  const show = find('static-show');
  const shown = previewVariants(new URLSearchParams(window.location.search));
  const selects = pickers.map(([slot, options]) => {
    const select = createElement('select', { 'data-slot': slot }, [
      createElement('option', { value: '' }, 'Default'),
      ...options.map((option) => createElement('option', { value: option }, option)),
    ]);
    const current = shown.get(slot) || (slot !== 'tab' && shown.get('*'));
    select.value = options.includes(current) ? current : '';
    return select;
  });
  find('static-slots').replaceChildren(...selects.map((select) => createElement(
    'label',
    {},
    [select.dataset.slot, select],
  )));
  const picked = () => selects.filter((s) => s.value).map((s) => `${s.dataset.slot}:${s.value}`).join(',');
  const update = () => {
    show.href = picked() || previewDate()
      ? hereWith({ 'pzn-variant': picked(), 'countdown-date': previewDate() }) : '#';
  };
  selects.forEach((select) => select.addEventListener('change', update));
  root.querySelector('[name="preview-date"]').addEventListener('change', update);
  inert(show);
  root.querySelector('[name="static-clear"]').addEventListener('click', () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('pzn-variant');
    window.location.assign(url);
  });
  update();
  return true;
}

/**
 * Express: forces a Conductrics arm for experiences its browser script decides on this page. It
 * can only fill slots the sheet doesn't give the worker, through their `pzn-<variant>` rows or
 * `pzn-fragments` folder (`utils/pzn.js`).
 */
function renderExpress() {
  const owned = new Set(rows.map((row) => ownedSlot(row.slot)));
  if (!pageSlots().some((slot) => !owned.has(slot.name)
    && (slot.folder || Object.keys(slot.variants).length))) return false;
  const agent = root.querySelector('[name="express-agent"]');
  const arm = root.querySelector('[name="express-arm"]');
  const force = find('express-preview');
  const [forcedAgent = '', forcedArm = ''] = expressForced().split(':');
  agent.value = forcedAgent;
  arm.value = forcedArm;
  const update = () => {
    const [a, b] = [agent.value.trim(), arm.value.trim().toUpperCase()];
    force.href = a && b ? hereWith({ 'c-conductrics-preview': btoa(`${a}:${b}`) }) : '#';
  };
  [agent, arm].forEach((input) => input.addEventListener('input', update));
  inert(force);
  root.querySelector('[name="express-clear"]').addEventListener('click', () => {
    try {
      sessionStorage.removeItem(EXPRESS_SELS);
    } catch {
      // nothing forced to clear
    }
    const url = new URL(window.location.href);
    url.searchParams.delete('c-conductrics-preview');
    window.location.assign(url);
  });
  update();
  showExpressStatus();
  // Express decides after the page loads, so the slots settle a little later
  window.addEventListener('pzn:fragment', () => setTimeout(showExpressStatus, 1000));
  setTimeout(showExpressStatus, 2500);
  return true;
}

/** Shows the tabs this page can use and opens the remembered one, else the first. */
function renderTabs(available, remembered) {
  const tabs = [...root.querySelectorAll('[role="tab"]')];
  const select = (name) => {
    tabs.forEach((tab) => {
      const on = tab.dataset.tab === name;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      find(tab.dataset.tab).hidden = !on;
    });
    saveState({ ...readState(), tab: name });
  };
  tabs.forEach((tab) => {
    tab.hidden = !available.includes(tab.dataset.tab);
    tab.addEventListener('click', () => select(tab.dataset.tab));
  });
  find('tabs').addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const shown = tabs.filter((tab) => !tab.hidden);
    const next = shown[(shown.indexOf(root.activeElement) + step + shown.length) % shown.length];
    next.focus();
    select(next.dataset.tab);
  });
  find('tabs').hidden = !available.length;
  if (available.length) select(available.includes(remembered) ? remembered : available[0]);
}

/** Opens this visitor on the stage worker and shows its decision here. */
async function preview(event) {
  event.preventDefault();
  const who = visitor();
  const url = workerUrl(who);
  saveState({ ...readState(), ...who });
  // opened in the click, so no popup blocker stops it; named, so every preview reuses one tab
  window.open(url, STAGE_TAB);
  find('current').textContent = 'Previewing on stage, in another tab.';
  find('current').setAttribute('data-previewing', '');
  status('Deciding…', 'busy');
  try {
    const trace = await traceOf(url);
    // `at` is when each origin fetch finished, so the report spells out its unit
    const at = Object.fromEntries(Object.entries(trace.at || {}).map(([k, ms]) => [k, `${ms} ms`]));
    const report = trace.at ? { ...trace, at } : trace;
    lastDecision = `Stage URL: ${url}\nDecision:\n${JSON.stringify(report, null, 2)}`;
    renderTrace(trace);
    status('');
  } catch (err) {
    status(err.message, 'error');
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
  const spinner = () => createElement('span', { class: 'pzn-spinner', role: 'img', 'aria-label': 'Checking' });
  cells.forEach((cell) => { cell.replaceChildren(spinner()); cell.className = ''; });
  const audiences = ['', ...new Set(rows.flatMap((row) => row.audiences))];
  const checkOne = async (audience) => {
    status(`Checking ${audience || 'unknown visitor'}…`, 'busy');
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
    cells.forEach((cell) => { if (cell.querySelector('.pzn-spinner')) cell.textContent = 'not asked'; });
    status('');
  } catch (err) {
    status(err.message, 'error');
  }
}

async function render() {
  const state = readState();
  if (!state.vid) saveState({ ...state, vid: crypto.randomUUID() });
  renderCurrent();
  rows = await loadRows();
  renderSlots(shownTrace());
  const server = Boolean(WORKER && rows.length);
  const available = [
    server && 'server',
    renderStatic() && 'static',
    renderExpress() && 'express',
  ].filter(Boolean);
  renderTabs(available, state.tab);
  // a page outside the sheet just has no Server side tab; a site without a worker needs saying
  status(WORKER ? '' : 'This site has no stage worker, so the panel can\'t preview its decisions. Preview on RBC\'s non-prod site.');
  if (!server) return;
  renderVisitor(state);
  renderAgents();

  find('form').addEventListener('submit', preview);
  field().reset.addEventListener('click', () => {
    saveState({ vid: crypto.randomUUID(), tab: readState().tab });
    window.location.reload();
  });
  field().copy.addEventListener('click', (event) => copy(event.currentTarget, workerUrl(visitor())));
  root.querySelector('[name="check-all"]').addEventListener('click', checkAll);
  root.querySelector('[name="copy-decision"]').addEventListener('click', (event) => copy(event.currentTarget, lastDecision));
}

const THEME = 'pzn-preview-theme';
const ICONS = {
  light: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  dark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>',
};

// follows the system until picked; the button shows the theme a click switches to
function setTheme(theme) {
  const current = theme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  if (theme) host.dataset.theme = theme;
  const next = current === 'dark' ? 'light' : 'dark';
  const button = root.querySelector('[name="theme"]');
  button.innerHTML = ICONS[next];
  button.setAttribute('aria-label', `Switch to ${next} theme`);
  button.title = `Switch to ${next} theme`;
  button.onclick = () => {
    try {
      localStorage.setItem(THEME, next);
    } catch {
      // the pick lasts until the panel closes
    }
    setTheme(next);
  };
}

function savedTheme() {
  try {
    return localStorage.getItem(THEME);
  } catch {
    return null;
  }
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
  const date = root.querySelector('[name="preview-date"]');
  date.value = new URLSearchParams(window.location.search).get('countdown-date') || readState().previewDate || '';
  date.addEventListener('change', () => saveState({ ...readState(), previewDate: date.value }));
  setTheme(savedTheme());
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
  render().catch((err) => status(err.message, 'error'));
  return true;
}
