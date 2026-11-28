// the site's own rule, bundled in, so the page and the worker agree on who owns a slot
// eslint-disable-next-line import/no-relative-packages
import { ownedSlot } from '../../utils/pzn-slots.js';

// only Canada personalizes; a second market needs the path from the request
export const CONFIG_PATH = '/ca/pzn-config.json';
// publishing the sheet purges its edge copy, so each isolate only keeps it briefly
const CONFIG_TTL_MS = 10000;

// how RBC's systems work rather than what a test does, so these live here and not in the sheet

export const SETTINGS = {
  budgetMs: 1000,
  sessionTtl: 1800,
  // the pure-prospect test shows a non-personalized creative, so RBC runs it without consent
  pureProspectWithoutConsent: true,
};

/**
 * The decision's time budget: the worker's `PZN_BUDGET_MS` when set, else the default. It's how
 * long a first visit can be held, so anything past 5 s is taken as a typo.
 */
export function budgetMs(env) {
  const ms = Number(env.PZN_BUDGET_MS);
  return ms > 0 && ms <= 5000 ? ms : SETTINGS.budgetMs;
}

// first match wins: Quebec opts out, everyone else opts in (RBC's Consent.pm)
export const CONSENT = [
  { country: '*', region: 'QC', allow: false },
  { country: '*', region: '*', allow: true },
];

// which Rules Engine question a page asks; every page that isn't the homepage is a banking page
const FAMILIES = {
  homepage: { mapper: 'homepage', decisionLogic: 'HqHFUELLCdXm|AGrQuIjdEunH|BeIHCgQcdhxs' },
  pba: { mapper: 'pba', decisionLogic: 'AGrQuIjdEunH|pIXOKGSsEcqf' },
};
const familyOf = (path) => (/^\/ca\/(?:en|fr)\/personal$/.test(path) ? FAMILIES.homepage : FAMILIES.pba);

// rows on these slots run RBC's prospect chain instead of filling a section
export const PROSPECT_TEST = 'prospect-test';
// the visitor's prospect-test arm as a trait, which RBC's per-segment banner agents target
export const PROSPECT_TEST_TRAIT = 'ct-pba-prospect-test';
export const PROSPECT_ENGINE = 'prospect-engine';

export const canonicalPath = (pathname) => pathname.replace(/(.)\/$/, '$1');

export const list = (value) => String(value || '').split(',').map((v) => v.trim()).filter(Boolean);

/** `B: student, C: student-offer` → Map { B => 'student', C => 'student-offer' } */
export function parseArms(value) {
  return new Map(list(value).map((pair) => {
    const [arm, ...rest] = pair.split(':');
    return [arm.trim(), rest.join(':').trim()];
  }).filter(([arm, target]) => arm && target));
}

const SIGNAL_SOURCES = ['path', 'utm_campaign'];
// the Prospect Engine only has `studentInd` and `newcomerInd`; any trait sets `campaignInd`
const SIGNAL_SEGMENTS = ['student', 'newcomer'];

/**
 * The `signals` tab, RBC's prospect-signals.json: URL keywords that become Prospect Engine
 * indicator flags, `source | keyword | kind | value`; rows the engine can't use are dropped.
 */
function parseSignals(rows = []) {
  return rows.map((row) => Object.fromEntries(['source', 'keyword', 'kind', 'value']
    .map((key) => [key, String(row[key] || '').trim().toLowerCase()])))
    .filter(({
      source, keyword, kind, value,
    }) => SIGNAL_SOURCES.includes(source) && keyword
      && (kind === 'trait' || (kind === 'segment' && SIGNAL_SEGMENTS.includes(value))));
}

/**
 * The `pzn-config` sheet: one row per test, `page | slot | agent`, in priority order; `page`
 * may list several comma-separated paths that share the test.
 * Optional `audience` and `variants` columns cover agents whose targeting and arm names
 * don't carry that yet; a `<PZN_ENV>-agent` column overrides `agent` for that deployment.
 * A `signals` tab holds the Prospect Engine URL signals; without it there are none.
 * @returns {{pages: Map<string, object>, signals: object[]}} each page's family, test rows and
 *   prospect chain, and the URL signals
 */
export function parseConfig(json, env = {}) {
  // EDS serves a one-tab sheet flat (`data: [...]`) or, in DA's own format, as tab `data`
  const sheet = (Array.isArray(json?.data) && json.data)
    || json?.data?.data || json?.[json?.[':names']?.[0]]?.data || [];
  const pages = new Map();
  // asked on every page of the family, so a profile remembered from another page still has them
  const extraKeys = new Map(Object.keys(FAMILIES).map((name) => [name, new Set()]));
  sheet.forEach((row) => {
    const agent = String((env.PZN_ENV && row[`${env.PZN_ENV}-agent`]) || row.agent || '').trim();
    if (!agent) return;
    const keys = list(String(row['decision-keys'] || '').replace(/\|/g, ','));
    const test = {
      slot: String(row.slot || 'hero').trim(),
      agent,
      audiences: list(row.audience),
      arms: parseArms(row.variants),
    };
    // one row can serve several pages, e.g. a page and its French counterpart
    list(row.page).map(canonicalPath).forEach((path) => {
      if (!pages.has(path)) {
        pages.set(path, {
          path,
          family: familyOf(path),
          rows: [],
          prospectTest: null,
          prospectEngine: null,
          owned: new Set(),
        });
      }
      const page = pages.get(path);
      keys.forEach((key) => extraKeys.get(page.family.mapper).add(key));
      page.owned.add(ownedSlot(test.slot));
      if (test.slot === PROSPECT_TEST) page.prospectTest = test;
      else if (test.slot === PROSPECT_ENGINE) page.prospectEngine = test;
      else page.rows.push(test);
    });
  });
  pages.forEach((page) => {
    const base = page.family.decisionLogic.split('|');
    page.decisionLogic = [...new Set([...base, ...extraKeys.get(page.family.mapper)])].join('|');
  });
  return { pages, signals: parseSignals(json?.signals?.data) };
}

let memo = null;

/**
 * Loads the sheet, memoized per isolate unless `fresh`; null means personalize nothing.
 * `headers` are the origin headers pages use, so EDS tags the sheet for purging on publish.
 */
export async function loadConfig(origin, env, { fresh = false, headers = {} } = {}) {
  const memoized = memo && memo.origin === origin && Date.now() - memo.at < CONFIG_TTL_MS;
  if (!fresh && memoized) return memo.value;
  let value = null;
  try {
    const res = await fetch(`${origin}${CONFIG_PATH}`, {
      headers,
      cf: fresh ? undefined : { cacheEverything: true, cacheTtl: 60 },
    });
    if (res.ok) value = parseConfig(await res.json(), env);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(`pzn config unreadable: ${err.message}`);
  }
  memo = { origin, at: Date.now(), value };
  return value;
}
