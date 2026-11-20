// RBC's GA4 events for server-side personalization, built the same way on every page from the
// worker's `window.pzn` decision, so a newly personalized page needs no code here.

const TIMED_OUT = (status) => ['timeout', 'budget'].includes(status);
const FAILED = (status) => TIMED_OUT(status) || status === 'exception' || /^http_/.test(status || '');

// the Prospect Engine's model keys for what the profile carries
const PE_KEYS = { segment: 'xieyqfbtfmAZ', att1: 'xVDyzSDAiclQ', att2: 'WgneDCQtAOzb' };

/** Queued until GTM has pushed the page context, the same way the account selector does. */
function push(event) {
  window.dataLayer = window.dataLayer || [];
  if (window.rbcDataLayerReady) window.dataLayer.push(event);
  else (window.rbcDataLayerQueue = window.rbcDataLayerQueue || []).push(event);
}

const track = (details) => push({ event: 'track', details: `track - server-side - ${details}` });
const error = (details) => push({ event: 'error_generic', details: `error_generic - server-side - ${details}` });

const statusOf = (arm) => (!arm || arm === 'A' ? 'control' : 'treatment');

function impression({ agent, arm, item = [] }) {
  const [policy, agentName, armName] = item;
  push({
    event: 'experience_impression',
    exp_variant_string: `conductrics-${agent}-${arm}`,
    conductrics_agent_code: agent,
    conductrics_variation_code: arm,
    conductrics_selection_policy: policy || 'f',
    conductrics_agent_name: agentName || agent,
    conductrics_variation_name: armName || arm,
  });
}

function diagnostics({
  consent, ga, rules, rulesInvalid, pe, profile, strategy, experiments,
}) {
  if (consent.code === 'G02') error('cdn geo region indeterminate - personalization suppressed');
  else if (['C01', 'C02', 'G01'].includes(consent.code)) error('error consent preferences not found');
  else if (consent.code === '0') track(`personalization ${consent.has ? 'granted' : 'prohibited'}`);

  if (consent.has && ga === 'GA01') error('error extracting ga client id');
  else if (consent.has && ga === '0') track('retrieved ga client id');

  if (TIMED_OUT(rules)) error('rules engine fetch call timed out');
  else if (FAILED(rules)) error('rules engine error fetching data');
  else if (rules === 'null') track('rules engine returned null');
  if (rulesInvalid || profile.invalid) error('rules engine returned unexpected model output');

  if (TIMED_OUT(pe)) error('prospect engine fetch call timed out');
  else if (pe === 'no_segment') track('prospect engine returned no segment');
  else if (pe === 'private_ip') track('prospect engine skipped - private ip');
  else if (pe && pe !== 'ok') error(`prospect engine no response - ${pe}`);

  const calls = [...strategy, ...experiments];
  if (calls.some((e) => TIMED_OUT(e.status))) error('conductrics fetch call timed out');
  else if (calls.some((e) => FAILED(e.status))) error('conductrics error fetching data');
}

/** Every model value the decision used, as RBC names it: `[source, key, value]`. */
function modelValues(profile) {
  if (profile.source === 'pe') {
    return Object.entries(PE_KEYS)
      .filter(([field]) => profile[field])
      .map(([field, key]) => ['pe', key, profile[field]]);
  }
  // nested answers (e.g. nba_investments) report each of their own values
  return Object.entries(profile.model || {}).flatMap(([key, value]) => (
    value && typeof value === 'object'
      ? Object.entries(value).map(([field, v]) => ['ucp', `${key}.${field}`, v])
      : [['ucp', key, value]]
  )).filter(([, , value]) => ['string', 'number'].includes(typeof value) && value !== '');
}

function profileEvents(profile, status) {
  if (profile.kind === 'generic') {
    track('no personalization use-case');
    return;
  }
  if (!['client', 'prospect'].includes(profile.kind) || profile.invalid) return;
  const client = profile.kind === 'client';
  const fromEngine = profile.source === 'pe';
  const suffix = (client && '-c') || (fromEngine && '-p') || '';
  const traits = {
    visitorSegment: profile.segment && `${profile.segment}${suffix}`,
    cltSeg: (client || profile.cltSeg) && 1,
    segmentSource: (client && 'direct') || (!fromEngine && profile.cookieSource) || 'prospect',
    xVDyzSDAiclQ: profile.att1,
    WgneDCQtAOzb: profile.att2,
    pIXOKGSsEcqf: profile.pixo,
  };
  push({
    event: 'conductrics_traits',
    conductrics_traits: Object.fromEntries(Object.entries(traits).filter(([, value]) => value)),
  });
  modelValues(profile).forEach(([source, key, value]) => push({
    event: 'model_result',
    details: `model_result - ${profile.kind} - ${source} - ${key}`,
    model_output: String(value),
    model_status: status,
  }));
}

/** Fires once per page, from the decision the edge worker made for it. */
export default function reportDecision(pzn = window.pzn) {
  if (!pzn) return;
  const {
    consent = {}, profile = {}, strategy = [], experiments = [],
  } = pzn;
  diagnostics({
    ...pzn, consent, profile, strategy, experiments,
  });
  strategy.filter((s) => !FAILED(s.status)).forEach(impression);
  if (consent.has) {
    // the highest-priority experiment the page asked decides control or treatment
    profileEvents(profile, statusOf(experiments.find((e) => !FAILED(e.status))?.arm));
    experiments.forEach((e) => {
      if (e.status === 'no_selection') track(`conductrics returned no selection - ${e.agent}`);
      else if (!FAILED(e.status)) impression(e);
    });
  }
  // lets Conductrics Express re-evaluate its view-state agents now the edge decision is known
  window.dispatchEvent(new CustomEvent('ConductricsStateChange', { detail: 'vs-B0tPAW0Jq6' }));
}
