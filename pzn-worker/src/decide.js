import consentFor from './consent.js';
import { parseTraits, signalsFor, cookieTraits } from './traits.js';
import {
  MAPPERS, prospect, conductricsTraits, modelTraits,
} from './mappers.js';
import { SETTINGS, CONSENT, PROSPECT_TEST_TRAIT } from './config.js';
import { gaClientId } from './session.js';
import {
  rulesEngine, prospectEngine, conductrics, FAILED,
} from './clients.js';

const PROSPECT = { kind: 'prospect', lob: 'prospect', audience: null };
const PASS = ['next', 'engine', 'stop'];

// keeps the cookie small: the keys the page asked for, plus the detail key an answer names
// (`HqHFUELLCdXm: nba_cards` → `nba_cards`)
const slim = (profile, decisionLogic) => {
  if (!profile?.model) return profile;
  const asked = decisionLogic.split('|');
  const keys = new Set([...asked, ...asked.map((k) => profile.model[k])]);
  const model = Object.fromEntries(Object.entries(profile.model).filter(([k]) => keys.has(k)));
  return { ...profile, model };
};

// a variant that needs a model value this visitor doesn't have, e.g. {pid}, shows the default
const fill = (template, vars = {}) => {
  let missing = false;
  const value = template.replace(/\{(\w+)\}/g, (_, name) => {
    if (vars[name] === undefined) missing = true;
    return vars[name] ?? '';
  });
  return missing ? null : value;
};

// an arm named after its fragment (`hisa`) is its own variant; `default`/`control` is the default
const CONTROL = /^(default|control)$/;
const variantFor = (test, arm, item = []) => {
  const mapped = test.arms.get(arm);
  if (mapped) return mapped;
  const name = String(item[2] || '').trim().toLowerCase();
  return /^[a-z0-9][a-z0-9{}-]*$/.test(name) && !CONTROL.test(name) ? name : null;
};

/** A testing override by its `pzn-` name, or the older name RBC's testing plan uses. */
export function testParam(url, name, legacy) {
  return url.searchParams.get(`pzn-${name}`) ?? (legacy ? url.searchParams.get(legacy) : null);
}

// Conductrics' own base64 "agent:arm" preview override, which its server-side API ignores;
// repeat the parameter to force several agents, e.g. both steps of a strategy
function previewArms(url, jar) {
  const raws = url.searchParams.getAll('c-conductrics-preview');
  if (!raws.length && jar['c-conductrics-preview']) raws.push(jar['c-conductrics-preview']);
  return Object.fromEntries(raws.map((raw) => {
    try {
      return atob(decodeURIComponent(raw)).split(':');
    } catch {
      return [];
    }
  }).filter(([agent, arm]) => agent && arm));
}

/**
 * Decides what one request shows. Pure apart from the injected clients' fetches.
 * @returns {Promise<object>} consent, profile, strategy and experiment outcomes, the variant per
 *   slot, and what to remember in the session cookie
 */
export default async function decide({
  page, env, testing, budget, signals = [],
  jar, url, geo, ip, userAgent, isBot, session, vid, slots: slotsPromise,
}) {
  const out = {
    stages: budget.stages,
    strategy: [],
    experiments: [],
    slots: {},
    arms: { ...(session?.arms || {}) },
  };
  if (isBot) return { ...out, skipped: 'bot' };

  const forcedArms = testing ? previewArms(url, jar) : {};
  // `?pzn-ip` asks the Prospect Engine as that address, so the chain's agents are skipped
  const toEngine = testing && url.searchParams.has('pzn-ip');
  const preview = Object.keys(forcedArms).length > 0 || toEngine;
  const qa = url.searchParams.get('qa') === 'true' || url.searchParams.get('c-conductrics-qa') === 'true';
  const loc = new URL(page.path, env.CANONICAL_ORIGIN || url.origin).href;
  const { family } = page;
  const mapper = MAPPERS[family.mapper];
  const mapperKey = family.mapper;

  /** Arms for several agents: forced, then remembered, then one Conductrics call for the rest. */
  async function armsFor(agents, profile) {
    const result = {};
    const missing = agents.filter((agent) => {
      if (forcedArms[agent]) result[agent] = { arm: forcedArms[agent], status: 'preview' };
      else if (out.arms[agent]) result[agent] = { arm: out.arms[agent][0], item: out.arms[agent].slice(1), status: 'cached' };
      else return true;
      return false;
    });
    if (!missing.length) return result;
    // everything known about the visitor, so each agent's own targeting decides eligibility
    const testArm = page.prospectTest
      && out.strategy.find((s) => s.agent === page.prospectTest.agent)?.arm;
    const traits = [...new Set([
      ...conductricsTraits(profile), ...modelTraits(profile), ...cookieTraits(jar),
      ...(testArm ? [`${PROSPECT_TEST_TRAIT}:${testArm}`] : []),
    ])];
    const res = await conductrics(env, budget, {
      vid, agents: missing, traits, qa, loc,
    });
    if (res.raw) out.conductrics = [...(out.conductrics || []), ...res.raw];
    missing.forEach((agent) => {
      const arm = res.sels?.[agent];
      const item = res.items?.[agent] || {};
      const noSelection = res.status === 'ok' ? 'no_selection' : res.status;
      result[agent] = {
        arm: arm || 'A',
        item: [item.p, item.a_name, item.c_name],
        status: arm ? res.status : noSelection,
      };
      if (arm) out.arms[agent] = [arm, item.p, item.a_name, item.c_name];
    });
    return result;
  }

  /** One step of RBC's prospect chain: the agent's arm, recorded, and what it asks for. */
  async function step(test, consented, profile = null) {
    const { [test.agent]: picked } = await armsFor([test.agent], profile);
    const variant = variantFor(test, picked.arm, picked.item);
    const action = (variant === 'engine' && 'engine') || variant || 'next';
    out.strategy.push({
      agent: test.agent, arm: picked.arm, item: picked.item, status: picked.status, action,
    });
    return consented || (action !== 'next' && action !== 'engine') ? action : 'stop';
  }

  /**
   * RBC's chain for visitors nobody knows: the pure-prospect test may show a prospect banner; the
   * gate (or an `engine` arm) sends them on to the Prospect Engine, whose segment picks that
   * banner's per-segment version.
   */
  async function runStrategy({ consented }) {
    if (!page.prospectTest && !page.prospectEngine) return PROSPECT;
    let action = toEngine && consented && page.prospectEngine ? 'engine' : null;
    if (!action) action = page.prospectTest ? await step(page.prospectTest, consented) : 'next';
    const banner = PASS.includes(action) ? undefined : action;
    if (banner) action = consented ? 'next' : 'stop';
    if (action === 'next' && consented && page.prospectEngine) {
      action = await step(page.prospectEngine, consented);
    }
    if (action === 'engine' && consented) {
      const pe = await prospectEngine(env, budget, { ip, signals: signalsFor(url, signals) });
      out.pe = pe.status;
      // calls skipped before the network (no IP, private IP) still belong in the trace
      if (!budget.stages.some((s) => s.name === 'prospect-engine')) {
        budget.stages.push({ name: 'prospect-engine', status: pe.status, ms: 0 });
      }
      const seg = pe.data?.xieyqfbtfmAZ;
      const found = (seg && prospect(seg, {
        source: 'pe', att1: pe.data.xVDyzSDAiclQ, att2: pe.data.WgneDCQtAOzb, pe: pe.data,
      })) || PROSPECT;
      return banner ? { ...found, banner } : found;
    }
    return banner ? { ...PROSPECT, banner } : PROSPECT;
  }

  const overrideRegion = testing && testParam(url, 'region', 'consentregion');
  out.consent = overrideRegion
    ? {
      has: overrideRegion.toUpperCase() !== 'QC', code: '0', source: 'debug', region: overrideRegion.toUpperCase(),
    }
    : consentFor(jar, geo, CONSENT);

  const traits = parseTraits(jar);

  if (!out.consent.has) {
    // the pure-prospect test shows a non-personalized creative, so RBC runs it without consent
    if (SETTINGS.pureProspectWithoutConsent && !traits.helpMeChoose) {
      const result = await runStrategy({ consented: false });
      if (result.banner) out.slots['*'] = result.banner;
    }
    return out;
  }

  {
    const clientId = gaClientId(jar);
    out.ga = clientId ? '0' : 'GA01';
    const forced = testing && testParam(url, 'segment', 'segment');
    // a stand-in Rules Engine answer, e.g. `HqHFUELLCdXm:nba_cards,nba_cards:IAV`
    const model = testing && testParam(url, 'model', 'model');
    let profile = !forced && !model && !preview ? session?.profiles?.[mapperKey] : null;
    if (profile) {
      out.profileSource = 'session';
      out.strategy = (profile.strategy || []).map((s) => ({ ...s, status: 'cached' }));
    } else if (forced) {
      const [, seg, type] = /^(.+?)(?:-(c|p))?$/.exec(forced.toLowerCase());
      profile = mapper.fromTraits({
        segment: seg, type: type === 'c' ? 'client' : 'prospect', origin: type === 'p' ? 'pe' : undefined, pixo: 'pba',
      }) || PROSPECT;
      out.profileSource = 'forced';
    } else if (model) {
      const data = Object.fromEntries(model.split(',').map((pair) => {
        const [key, ...rest] = pair.split(':');
        return [key.trim(), rest.join(':').trim()];
      }));
      out.rules = 'ok';
      profile = mapper.fromRules(data) || PROSPECT;
      out.profileSource = 'forced';
    } else {
      profile = traits.helpMeChoose ? { kind: 'help', lob: 'prospect' } : mapper.fromTraits(traits);
      if (profile) out.profileSource = 'traits';
      if (!profile && clientId) {
        const rules = await rulesEngine(env, budget, {
          gaClientId: clientId, decisionLogic: page.decisionLogic, userAgent,
        });
        out.rules = rules.status;
        profile = mapper.fromRules(rules.data);
        if (profile) out.profileSource = 'rules';
        else if (rules.status === 'ok') out.rulesInvalid = true;
      }
      if (!profile) {
        profile = await runStrategy({ consented: true });
        profile = { ...profile, strategy: out.strategy.map(({ status, ...s }) => s) };
        out.profileSource = 'strategy';
      }
    }
    // potential prospects stay in the pure-prospect test, as RBC targets it
    if (profile.audience?.startsWith('potential_') && !profile.banner && page.prospectTest && !toEngine
      && !out.strategy.some((s) => s.agent === page.prospectTest.agent)) {
      const action = await step(page.prospectTest, true, profile);
      if (!PASS.includes(action)) profile = { ...profile, banner: action };
    }
    // a past client stays marked as one after browsing moves them into a prospect experiment
    out.profile = traits.cltSeg ? { ...profile, cltSeg: true } : profile;
  }

  const { profile } = out;
  if (profile.kind === 'help') out.slots.tab = 'help-me-choose';
  if (profile.banner) out.slots['*'] = profile.banner;

  if (!profile.invalid && !['generic', 'help'].includes(profile.kind)) {
    const present = await slotsPromise;
    const tests = page.rows.filter((test) => present.has(test.slot)
      && (!test.audiences.length || test.audiences.includes(profile.audience)));
    const agents = [...new Set(tests.map((t) => t.agent))];
    const picked = agents.length ? await armsFor(agents, profile) : {};
    tests.forEach((test) => {
      const { arm, item, status } = picked[test.agent];
      out.experiments.push({
        slot: test.slot, agent: test.agent, arm, item, status,
      });
      const variant = variantFor(test, arm, item);
      const filled = variant && fill(variant, profile.vars);
      if (filled && !out.slots[test.slot]) out.slots[test.slot] = filled;
    });
  }

  // the profile is kept when every lookup that shaped it answered; a page's own experiments
  // that timed out are just asked again on the next page
  const lookupFailed = budget.stages.some((s) => FAILED(s.status) && !s.name.startsWith('conductrics'))
    || out.strategy.some((s) => FAILED(s.status));
  out.persist = !preview && !lookupFailed;
  out.profiles = { ...(session?.profiles || {}), [mapperKey]: slim(profile, page.decisionLogic) };
  return out;
}
